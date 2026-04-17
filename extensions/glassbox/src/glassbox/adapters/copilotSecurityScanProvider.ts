// ---------------------------------------------------------------------------
// CopilotSecurityScanProvider
// ---------------------------------------------------------------------------
// Uses GitHub Copilot API to perform real security analysis of workspace files.
// Falls back to vscode.lm API if available, otherwise calls the REST API directly.
// ---------------------------------------------------------------------------

import * as vscode from 'vscode';
import {
	RemediationStatus,
	SecurityCategory,
	Severity,
	type FilePath,
	type SecurityFilterCriteria,
	type SecurityFinding,
} from '../domain/models.ts';
import type { ISecurityScanProvider } from '../domain/providers.ts';
import { copilotChat } from './copilotHelper.ts';

let findingCounter = 0;
function nextId(): string {
	return `copilot-finding-${++findingCounter}`;
}

const CATEGORY_MAP: Record<string, SecurityCategory> = {
	'injection': SecurityCategory.Injection,
	'sql-injection': SecurityCategory.Injection,
	'xss': SecurityCategory.XSS,
	'cross-site-scripting': SecurityCategory.XSS,
	'secrets-exposure': SecurityCategory.SecretsExposure,
	'hardcoded-secret': SecurityCategory.SecretsExposure,
	'hardcoded-credentials': SecurityCategory.SecretsExposure,
	'path-traversal': SecurityCategory.PathTraversal,
	'insecure-deserialization': SecurityCategory.InsecureDeserialization,
	'ssrf': SecurityCategory.SSRF,
	'broken-auth': SecurityCategory.BrokenAuth,
	'broken-access-control': SecurityCategory.BrokenAccessControl,
	'unsafe-dependencies': SecurityCategory.UnsafeDependencies,
	'cryptographic-failures': SecurityCategory.CryptographicFailures,
	'security-misconfiguration': SecurityCategory.SecurityMisconfiguration,
	'data-exposure': SecurityCategory.DataExposure,
};

const SEVERITY_MAP: Record<string, Severity> = {
	'critical': Severity.Critical,
	'high': Severity.High,
	'medium': Severity.Medium,
	'low': Severity.Low,
	'info': Severity.Info,
};

function parseCategory(raw: string): SecurityCategory {
	const key = raw.toLowerCase().replace(/[\s_]+/g, '-');
	return CATEGORY_MAP[key] ?? SecurityCategory.SecurityMisconfiguration;
}

function parseSeverity(raw: string): Severity {
	return SEVERITY_MAP[raw.toLowerCase()] ?? Severity.Medium;
}

interface RawFinding {
	severity: string;
	category: string;
	description: string;
	cwe?: string;
	owaspCategory?: string;
	affectedFunction?: string;
	suggestedFix?: string;
	confidence?: string;
	line?: number;
}

export class CopilotSecurityScanProvider implements ISecurityScanProvider {
	readonly providerId = 'copilot-security-scan';

	async scan(filePaths?: FilePath[]): Promise<SecurityFinding[]> {
		const files = filePaths ?? await this.discoverFiles();
		if (files.length === 0) { return []; }

		// Read file contents (limit to first 15 files to stay within token limits)
		const fileContents: { path: string; content: string }[] = [];
		const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? '';

		for (const file of files.slice(0, 15)) {
			const filePath = file.startsWith('/') ? file : `${workspaceRoot}/${file}`;
			const uri = vscode.Uri.file(filePath);
			try {
				const bytes = await vscode.workspace.fs.readFile(uri);
				const content = new TextDecoder().decode(bytes);
				// Skip very large files (>50KB)
				if (content.length <= 50_000) {
					fileContents.push({ path: file, content });
				}
			} catch {
				// skip unreadable files
			}
		}

		if (fileContents.length === 0) { return []; }

		const prompt = this.buildScanPrompt(fileContents);
		const responseText = await copilotChat(prompt);
		return this.parseResponse(responseText, fileContents.map(f => f.path));
	}

	async scanFile(filePath: FilePath): Promise<SecurityFinding[]> {
		return this.scan([filePath]);
	}

	async scanDiff(diff: string): Promise<SecurityFinding[]> {
		const prompt =
			'You are a security engineer performing a code review.\n' +
			'Analyze the following diff for security vulnerabilities.\n' +
			'Return a JSON array of findings. Each finding must have:\n' +
			'  severity (critical/high/medium/low/info),\n' +
			'  category (e.g. injection, xss, secrets-exposure, path-traversal, etc.),\n' +
			'  description (one sentence explaining the vulnerability),\n' +
			'  cwe (CWE ID if applicable),\n' +
			'  suggestedFix (brief remediation advice)\n' +
			'If no vulnerabilities found, return an empty array: []\n' +
			'Return ONLY valid JSON, no explanation.\n\n' +
			'--- DIFF ---\n' +
			diff;

		const responseText = await copilotChat(prompt);
		return this.parseResponse(responseText, []);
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
		return filtered;
	}

	async healthCheck(): Promise<boolean> {
		try {
			const models = await vscode.lm.selectChatModels();
			if (models.length > 0) { return true; }
			// Try direct API auth check
			const session = await vscode.authentication.getSession('github', ['read:user'], { silent: true });
			return !!session;
		} catch {
			return false;
		}
	}

	// -----------------------------------------------------------------------
	// Private
	// -----------------------------------------------------------------------

	private async discoverFiles(): Promise<FilePath[]> {
		const uris = await vscode.workspace.findFiles(
			'**/*.{ts,js,py,go,rb,java,php,cs,jsx,tsx}',
			'{**/node_modules/**,**/dist/**,**/out/**,**/.git/**,**/test/**,**/__tests__/**}',
			20,
		);
		return uris.map(u => vscode.workspace.asRelativePath(u));
	}

	private buildScanPrompt(files: { path: string; content: string }[]): string {
		let prompt =
			'You are a senior security engineer performing static application security testing (SAST).\n' +
			'Analyze the following source files for real security vulnerabilities.\n\n' +
			'Rules:\n' +
			'- Only report genuine security issues, not code style or performance issues.\n' +
			'- For each vulnerability found, provide: severity, category, description, cwe, owaspCategory, affectedFunction, suggestedFix, confidence.\n' +
			'- severity must be one of: critical, high, medium, low, info\n' +
			'- category must be one of: injection, xss, secrets-exposure, path-traversal, insecure-deserialization, ssrf, broken-auth, broken-access-control, unsafe-dependencies, cryptographic-failures, security-misconfiguration, data-exposure\n' +
			'- confidence must be one of: high, medium, low\n' +
			'- If a file has no vulnerabilities, skip it.\n' +
			'- Return ONLY a JSON array. No markdown fences, no explanation.\n' +
			'- Each finding must include a "file" field with the file path.\n\n';

		for (const file of files) {
			prompt += `--- ${file.path} ---\n${file.content}\n\n`;
		}

		prompt += 'Return the JSON array of findings now:';
		return prompt;
	}

	private parseResponse(responseText: string, scannedFiles: string[]): SecurityFinding[] {
		// Strip markdown fences if present
		let json = responseText.replace(/^```[\w]*\n?/, '').replace(/\n?```\s*$/, '').trim();

		// Try to extract JSON array if wrapped in other text
		const arrayMatch = json.match(/\[[\s\S]*\]/);
		if (arrayMatch) {
			json = arrayMatch[0];
		}

		let rawFindings: RawFinding[];
		try {
			rawFindings = JSON.parse(json);
		} catch {
			// If parse fails, return empty
			return [];
		}

		if (!Array.isArray(rawFindings)) { return []; }

		const now = new Date().toISOString();
		return rawFindings.map((raw: RawFinding & { file?: string }) => ({
			id: nextId(),
			severity: parseSeverity(raw.severity),
			confidence: (raw.confidence as 'high' | 'medium' | 'low') ?? 'medium',
			exploitability: raw.severity === 'critical' || raw.severity === 'high' ? 'high' as const : 'medium' as const,
			blastRadius: raw.severity === 'critical' ? 'wide' as const : 'contained' as const,
			category: parseCategory(raw.category),
			source: 'copilot-sast',
			cwe: raw.cwe,
			owaspCategory: raw.owaspCategory,
			affectedFiles: raw.file ? [raw.file] : scannedFiles.slice(0, 1),
			affectedFunctions: raw.affectedFunction ? [`${raw.file ?? scannedFiles[0]}::${raw.affectedFunction}`] : [],
			introducedInCurrentBranch: false,
			aiGeneratedRelated: false,
			remediationStatus: RemediationStatus.Open,
			description: raw.description,
			suggestedFix: raw.suggestedFix,
			verified: false,
			createdAt: now,
			updatedAt: now,
		}));
	}
}
