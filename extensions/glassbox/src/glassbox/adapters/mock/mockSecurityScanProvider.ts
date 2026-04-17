// ---------------------------------------------------------------------------
// MockSecurityScanProvider
// ---------------------------------------------------------------------------
// Returns synthetic security findings for development and testing.
// ---------------------------------------------------------------------------

import {
	RemediationStatus,
	SecurityCategory,
	Severity,
	type FilePath,
	type SecurityFilterCriteria,
	type SecurityFinding,
} from '../../domain/models.ts';
import type { ISecurityScanProvider } from '../../domain/providers.ts';

let findingCounter = 0;

function nextId(): string {
	return `mock-finding-${++findingCounter}`;
}

function mockFinding(overrides: Partial<SecurityFinding> = {}): SecurityFinding {
	const now = new Date().toISOString();
	return {
		id: nextId(),
		severity: Severity.Medium,
		confidence: 'medium',
		exploitability: 'medium',
		blastRadius: 'contained',
		category: SecurityCategory.Injection,
		source: 'mock-scanner',
		affectedFiles: ['src/example.ts'],
		affectedFunctions: ['src/example.ts::processInput'],
		introducedInCurrentBranch: true,
		aiGeneratedRelated: false,
		remediationStatus: RemediationStatus.Open,
		description: 'Mock security finding for development purposes.',
		verified: false,
		createdAt: now,
		updatedAt: now,
		...overrides,
	};
}

export class MockSecurityScanProvider implements ISecurityScanProvider {
	readonly providerId = 'mock-security-scan';

	private latencyMs: number;
	private workspaceFiles: FilePath[];

	constructor(options?: { latencyMs?: number; workspaceFiles?: FilePath[] }) {
		this.latencyMs = options?.latencyMs ?? 150;
		this.workspaceFiles = options?.workspaceFiles ?? ['src/example.ts'];
	}

	/** Update the workspace file list (call after file discovery). */
	setWorkspaceFiles(files: FilePath[]): void {
		if (files.length > 0) {
			this.workspaceFiles = files;
		}
	}

	private pick(index: number): FilePath {
		return this.workspaceFiles[index % this.workspaceFiles.length]!;
	}

	async scan(_filePaths?: FilePath[]): Promise<SecurityFinding[]> {
		await this.simulateLatency();
		return [
			mockFinding({
				severity: Severity.High,
				category: SecurityCategory.Injection,
				description: 'Potential SQL injection in database query construction.',
				suggestedFix: 'Use parameterized queries instead of string concatenation.',
				cwe: 'CWE-89',
				owaspCategory: 'A03:2021',
				affectedFiles: [this.pick(0)],
				affectedFunctions: [`${this.pick(0)}::queryDatabase`],
			}),
			mockFinding({
				severity: Severity.Critical,
				category: SecurityCategory.SecretsExposure,
				description: 'API key appears to be hardcoded in source file.',
				suggestedFix: 'Move secret to environment variable or secret manager.',
				cwe: 'CWE-798',
				owaspCategory: 'A07:2021',
				affectedFiles: [this.pick(1)],
				affectedFunctions: [`${this.pick(1)}::getApiKey`],
			}),
			mockFinding({
				severity: Severity.Medium,
				category: SecurityCategory.XSS,
				description: 'User input rendered without sanitization in template.',
				suggestedFix: 'Apply context-appropriate output encoding.',
				cwe: 'CWE-79',
				owaspCategory: 'A03:2021',
				affectedFiles: [this.pick(2)],
				affectedFunctions: [`${this.pick(2)}::renderTemplate`],
			}),
			mockFinding({
				severity: Severity.Low,
				category: SecurityCategory.SecurityMisconfiguration,
				description: 'Debug mode enabled in configuration file.',
				suggestedFix: 'Set debug mode to false for production builds.',
				cwe: 'CWE-489',
				owaspCategory: 'A05:2021',
				affectedFiles: [this.pick(3)],
				affectedFunctions: [`${this.pick(3)}::loadConfig`],
			}),
		];
	}

	async scanFile(filePath: FilePath): Promise<SecurityFinding[]> {
		await this.simulateLatency();
		return [
			mockFinding({
				affectedFiles: [filePath],
				description: `Mock finding for file: ${filePath}`,
			}),
		];
	}

	async scanDiff(_diff: string): Promise<SecurityFinding[]> {
		await this.simulateLatency();
		return [
			mockFinding({
				introducedInCurrentBranch: true,
				description: 'Mock finding introduced by current changes.',
			}),
		];
	}

	filterFindings(
		findings: SecurityFinding[],
		criteria: SecurityFilterCriteria,
	): SecurityFinding[] {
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
				f => f.remediationStatus === RemediationStatus.Open ||
					f.remediationStatus === RemediationStatus.InProgress,
			);
		}
		if (criteria.filePaths?.length) {
			filtered = filtered.filter(f =>
				f.affectedFiles.some(af => criteria.filePaths!.includes(af)),
			);
		}

		return filtered;
	}

	async healthCheck(): Promise<boolean> {
		return true;
	}

	private simulateLatency(): Promise<void> {
		return new Promise(resolve => setTimeout(resolve, this.latencyMs));
	}
}
