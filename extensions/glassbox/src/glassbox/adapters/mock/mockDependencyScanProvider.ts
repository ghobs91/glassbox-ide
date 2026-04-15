// ---------------------------------------------------------------------------
// MockDependencyScanProvider
// ---------------------------------------------------------------------------
// Returns synthetic dependency vulnerability and license data.
// ---------------------------------------------------------------------------

import type { DependencyImpact, FilePath } from '../../domain/models.ts';
import type {
	DependencyVulnerability,
	IDependencyScanProvider,
	LicenseIssue,
} from '../../domain/providers.ts';

export class MockDependencyScanProvider implements IDependencyScanProvider {
	readonly providerId = 'mock-dependency-scan';

	private latencyMs: number;

	constructor(options?: { latencyMs?: number }) {
		this.latencyMs = options?.latencyMs ?? 100;
	}

	async scanVulnerabilities(): Promise<DependencyVulnerability[]> {
		await this.simulateLatency();
		return [
			{
				packageName: 'lodash',
				installedVersion: '4.17.20',
				cveId: 'CVE-2021-23337',
				severity: 'HIGH',
				description: 'Prototype pollution in lodash (mock finding).',
				fixedInVersion: '4.17.21',
			},
			{
				packageName: 'express',
				installedVersion: '4.17.1',
				cveId: 'CVE-2022-24999',
				severity: 'MEDIUM',
				description: 'Open redirect vulnerability in express (mock finding).',
				fixedInVersion: '4.18.2',
			},
		];
	}

	async scanLicenses(): Promise<LicenseIssue[]> {
		await this.simulateLatency();
		return [
			{
				packageName: 'mock-gpl-package',
				license: 'GPL-3.0',
				concern: 'Copyleft license may be incompatible with project license (mock finding).',
			},
		];
	}

	async assessUpdateRisk(
		packageName: string,
		fromVersion: string,
		toVersion: string,
	): Promise<DependencyImpact> {
		await this.simulateLatency();
		return {
			packageName,
			currentVersion: fromVersion,
			targetVersion: toVersion,
			breakingChanges: [
				`[Mock] ${packageName}: API surface changes between ${fromVersion} and ${toVersion}.`,
			],
			securityAdvisories: [],
			affectedFiles: ['package.json'] as FilePath[],
		};
	}

	async healthCheck(): Promise<boolean> {
		return true;
	}

	private simulateLatency(): Promise<void> {
		return new Promise(resolve => setTimeout(resolve, this.latencyMs));
	}
}
