// ---------------------------------------------------------------------------
// Semgrep SAST Provider
// ---------------------------------------------------------------------------
// Implements ISecurityScanProvider by invoking the local `semgrep` binary
// and parsing its JSON output into SecurityFinding[].
// ---------------------------------------------------------------------------

import { execFile as execFileCb } from 'node:child_process';
import { promisify } from 'node:util';
import {
	RemediationStatus,
	SecurityCategory,
	Severity,
	type FilePath,
	type SecurityFilterCriteria,
	type SecurityFinding,
} from '../../domain/models.ts';
import type { ISecurityScanProvider } from '../../domain/providers.ts';

const execFile = promisify(execFileCb);

export interface SemgrepProviderConfig {
	/** Path to semgrep binary. Default: 'semgrep' (on PATH). */
	readonly binary?: string;
	/** Semgrep config string (e.g. 'auto', 'p/owasp-top-ten'). Default: 'auto'. */
	readonly config?: string;
	/** Working directory for semgrep. Default: process.cwd(). */
	readonly cwd?: string;
	/** Timeout in milliseconds. Default: 120000 (2min). */
	readonly timeoutMs?: number;
}

/** Minimal shape of a Semgrep JSON result. */
interface SemgrepJsonOutput {
	readonly results: SemgrepResult[];
	readonly errors: readonly unknown[];
}

interface SemgrepResult {
	readonly check_id: string;
	readonly path: string;
	readonly start: { readonly line: number; readonly col: number };
	readonly end: { readonly line: number; readonly col: number };
	readonly extra: {
		readonly message: string;
		readonly severity: string;
		readonly metadata?: {
			readonly cwe?: string | readonly string[];
			readonly owasp?: string | readonly string[];
			readonly confidence?: string;
			readonly impact?: string;
			readonly category?: string;
		};
		readonly fix?: string;
	};
}

const SEMGREP_SEVERITY_MAP: Record<string, Severity> = {
	'ERROR': Severity.High,
	'WARNING': Severity.Medium,
	'INFO': Severity.Low,
};

const CATEGORY_MAP: Record<string, SecurityCategory> = {
	'injection': SecurityCategory.Injection,
	'auth': SecurityCategory.BrokenAuth,
	'secrets': SecurityCategory.SecretsExposure,
	'xss': SecurityCategory.XSS,
	'ssrf': SecurityCategory.SSRF,
	'deserialization': SecurityCategory.InsecureDeserialization,
	'path-traversal': SecurityCategory.PathTraversal,
	'crypto': SecurityCategory.CryptographicFailures,
	'misconfiguration': SecurityCategory.SecurityMisconfiguration,
};

let idCounter = 0;

export class SemgrepScanProvider implements ISecurityScanProvider {
	readonly providerId = 'semgrep';

	private readonly binary: string;
	private readonly config: string;
	private readonly cwd: string;
	private readonly timeoutMs: number;
	/** Injectable for testing. */
	private readonly execFn: typeof execFile;

	constructor(config?: SemgrepProviderConfig, execFn?: typeof execFile) {
		this.binary = config?.binary ?? 'semgrep';
		this.config = config?.config ?? 'auto';
		this.cwd = config?.cwd ?? process.cwd();
		this.timeoutMs = config?.timeoutMs ?? 120_000;
		this.execFn = execFn ?? execFile;
	}

	async scan(filePaths?: FilePath[]): Promise<SecurityFinding[]> {
		const args = ['--json', '--config', this.config];
		if (filePaths?.length) {
			args.push(...filePaths);
		} else {
			args.push('.');
		}

		const output = await this.runSemgrep(args);
		return output.results.map(r => this.toFinding(r));
	}

	async scanFile(filePath: FilePath): Promise<SecurityFinding[]> {
		return this.scan([filePath]);
	}

	async scanDiff(diff: string): Promise<SecurityFinding[]> {
		// Semgrep doesn't natively scan a diff string. Extract file paths from
		// the diff headers and scan those files.
		const filePaths = this.extractFilePathsFromDiff(diff);
		if (filePaths.length === 0) return [];
		return this.scan(filePaths);
	}

	filterFindings(findings: SecurityFinding[], criteria: SecurityFilterCriteria): SecurityFinding[] {
		let filtered = findings;
		if (criteria.severities?.length) {
			filtered = filtered.filter(f => criteria.severities!.includes(f.severity));
		}
		if (criteria.categories?.length) {
			filtered = filtered.filter(f => criteria.categories!.includes(f.category));
		}
		if (criteria.currentBranchOnly) {
			filtered = filtered.filter(f => f.introducedInCurrentBranch);
		}
		if (criteria.aiGeneratedOnly) {
			filtered = filtered.filter(f => f.aiGeneratedRelated);
		}
		if (criteria.unresolvedOnly) {
			filtered = filtered.filter(
				f => f.remediationStatus === RemediationStatus.Open || f.remediationStatus === RemediationStatus.Acknowledged,
			);
		}
		if (criteria.filePaths?.length) {
			const pathSet = new Set(criteria.filePaths);
			filtered = filtered.filter(f => f.affectedFiles.some(af => pathSet.has(af)));
		}
		return filtered;
	}

	async healthCheck(): Promise<boolean> {
		try {
			await this.execFn(this.binary, ['--version'], { timeout: 10_000 });
			return true;
		} catch {
			return false;
		}
	}

	// --------------------------------------------------------------- private

	private async runSemgrep(args: string[]): Promise<SemgrepJsonOutput> {
		try {
			const { stdout } = await this.execFn(this.binary, args, {
				cwd: this.cwd,
				timeout: this.timeoutMs,
				maxBuffer: 10 * 1024 * 1024, // 10 MB
			});
			return JSON.parse(stdout) as SemgrepJsonOutput;
		} catch (err: unknown) {
			// Semgrep exits with code 1 when it finds results — still has valid JSON on stdout
			if (err && typeof err === 'object' && 'stdout' in err && typeof (err as { stdout: unknown }).stdout === 'string') {
				try {
					return JSON.parse((err as { stdout: string }).stdout) as SemgrepJsonOutput;
				} catch {
					// fall through
				}
			}
			throw new Error(`Semgrep execution failed: ${err instanceof Error ? err.message : String(err)}`);
		}
	}

	private toFinding(result: SemgrepResult): SecurityFinding {
		const now = new Date().toISOString();
		const cweRaw = result.extra.metadata?.cwe;
		const cwe = Array.isArray(cweRaw) ? cweRaw[0] : cweRaw;
		const owaspRaw = result.extra.metadata?.owasp;
		const owasp = Array.isArray(owaspRaw) ? owaspRaw[0] : owaspRaw;

		return {
			id: `semgrep-${++idCounter}`,
			severity: SEMGREP_SEVERITY_MAP[result.extra.severity] ?? Severity.Medium,
			confidence: (result.extra.metadata?.confidence?.toLowerCase() as 'high' | 'medium' | 'low') ?? 'medium',
			exploitability: (result.extra.metadata?.impact?.toLowerCase() as 'high' | 'medium' | 'low') ?? 'medium',
			blastRadius: 'contained',
			category: this.mapCategory(result.check_id, result.extra.metadata?.category),
			source: `semgrep:${result.check_id}`,
			cwe: cwe as string | undefined,
			owaspCategory: owasp as string | undefined,
			affectedFiles: [result.path],
			affectedFunctions: [],
			introducedInCurrentBranch: false,
			aiGeneratedRelated: false,
			remediationStatus: RemediationStatus.Open,
			description: result.extra.message,
			suggestedFix: result.extra.fix,
			verified: false,
			createdAt: now,
			updatedAt: now,
		};
	}

	private mapCategory(checkId: string, rawCategory?: string): SecurityCategory {
		if (rawCategory) {
			const key = rawCategory.toLowerCase();
			if (key in CATEGORY_MAP) return CATEGORY_MAP[key]!;
		}
		// Infer from check_id
		const lower = checkId.toLowerCase();
		for (const [keyword, cat] of Object.entries(CATEGORY_MAP)) {
			if (lower.includes(keyword)) return cat;
		}
		return SecurityCategory.SecurityMisconfiguration;
	}

	private extractFilePathsFromDiff(diff: string): FilePath[] {
		const paths: FilePath[] = [];
		for (const line of diff.split('\n')) {
			// Match "--- a/path" or "+++ b/path" diff headers
			const match = /^(?:\+\+\+|---)\s+[ab]\/(.+)$/.exec(line);
			if (match?.[1] && match[1] !== '/dev/null') {
				paths.push(match[1]);
			}
		}
		return [...new Set(paths)];
	}
}
