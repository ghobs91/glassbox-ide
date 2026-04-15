// ---------------------------------------------------------------------------
// OSV Dependency Scan Provider
// ---------------------------------------------------------------------------
// Implements IDependencyScanProvider using the OSV.dev API to query for
// known vulnerabilities in project dependencies.
// ---------------------------------------------------------------------------

import type { DependencyImpact } from '../../domain/models.ts';
import type {
	DependencyVulnerability,
	IDependencyScanProvider,
	LicenseIssue,
} from '../../domain/providers.ts';

export interface OSVProviderConfig {
	/** OSV API base URL. Default: https://api.osv.dev */
	readonly apiBase?: string;
	/** Ecosystem to query (e.g. 'npm', 'PyPI', 'Go'). Default: 'npm'. */
	readonly ecosystem?: string;
}

/** Shape of a single OSV query request. */
interface OSVQueryRequest {
	readonly package: { readonly name: string; readonly ecosystem: string };
	readonly version: string;
}

/** Minimal shape of an OSV vulnerability response. */
interface OSVQueryResponse {
	readonly vulns?: OSVVulnerability[];
}

interface OSVVulnerability {
	readonly id: string;
	readonly summary?: string;
	readonly details?: string;
	readonly aliases?: readonly string[];
	readonly severity?: readonly { readonly type: string; readonly score: string }[];
	readonly affected?: readonly {
		readonly ranges?: readonly {
			readonly type: string;
			readonly events: readonly { readonly introduced?: string; readonly fixed?: string }[];
		}[];
	}[];
}

/** Shape of a batch query. */
interface OSVBatchRequest {
	readonly queries: OSVQueryRequest[];
}

interface OSVBatchResponse {
	readonly results: OSVQueryResponse[];
}

const DEFAULT_API_BASE = 'https://api.osv.dev';

/** Map CVSS scores to severity strings. */
function scoreToCVSS(vuln: OSVVulnerability): string {
	const cvss = vuln.severity?.find(s => s.type === 'CVSS_V3');
	if (!cvss) return 'MEDIUM';
	const score = parseFloat(cvss.score);
	if (score >= 9.0) return 'CRITICAL';
	if (score >= 7.0) return 'HIGH';
	if (score >= 4.0) return 'MEDIUM';
	return 'LOW';
}

function extractCVE(vuln: OSVVulnerability): string | undefined {
	return vuln.aliases?.find(a => a.startsWith('CVE-'));
}

function extractFixedVersion(vuln: OSVVulnerability): string | undefined {
	for (const affected of vuln.affected ?? []) {
		for (const range of affected.ranges ?? []) {
			for (const event of range.events) {
				if (event.fixed) return event.fixed;
			}
		}
	}
	return undefined;
}

export interface PackageLock {
	readonly name: string;
	readonly version: string;
}

export class OSVDependencyScanProvider implements IDependencyScanProvider {
	readonly providerId = 'osv';

	private readonly apiBase: string;
	private readonly ecosystem: string;
	private readonly fetchFn: typeof globalThis.fetch;

	/** Injectable dependency list. In production, read from package-lock.json / yarn.lock. */
	private packages: PackageLock[] = [];

	constructor(config?: OSVProviderConfig, fetchFn?: typeof globalThis.fetch) {
		this.apiBase = config?.apiBase ?? DEFAULT_API_BASE;
		this.ecosystem = config?.ecosystem ?? 'npm';
		this.fetchFn = fetchFn ?? globalThis.fetch.bind(globalThis);
	}

	/** Set the list of packages to scan. */
	setPackages(packages: PackageLock[]): void {
		this.packages = packages;
	}

	async scanVulnerabilities(): Promise<DependencyVulnerability[]> {
		if (this.packages.length === 0) return [];

		const batchReq: OSVBatchRequest = {
			queries: this.packages.map(p => ({
				package: { name: p.name, ecosystem: this.ecosystem },
				version: p.version,
			})),
		};

		const res = await this.fetchFn(`${this.apiBase}/v1/querybatch`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(batchReq),
		});

		if (!res.ok) {
			const text = await res.text().catch(() => '');
			throw new Error(`OSV API error ${res.status}: ${text}`);
		}

		const data = await res.json() as OSVBatchResponse;
		const vulnerabilities: DependencyVulnerability[] = [];

		for (let i = 0; i < data.results.length; i++) {
			const queryResult = data.results[i]!;
			const pkg = this.packages[i]!;
			for (const vuln of queryResult.vulns ?? []) {
				vulnerabilities.push({
					packageName: pkg.name,
					installedVersion: pkg.version,
					cveId: extractCVE(vuln),
					severity: scoreToCVSS(vuln),
					description: vuln.summary ?? vuln.details ?? vuln.id,
					fixedInVersion: extractFixedVersion(vuln),
				});
			}
		}

		return vulnerabilities;
	}

	async scanLicenses(): Promise<LicenseIssue[]> {
		// OSV does not track license information.
		// A real implementation would use a separate license database or npm registry metadata.
		return [];
	}

	async assessUpdateRisk(
		packageName: string,
		fromVersion: string,
		toVersion: string,
	): Promise<DependencyImpact> {
		// Query OSV for the target version to see if it introduces new vulns
		const res = await this.fetchFn(`${this.apiBase}/v1/query`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				package: { name: packageName, ecosystem: this.ecosystem },
				version: toVersion,
			}),
		});

		const securityAdvisories: string[] = [];
		if (res.ok) {
			const data = await res.json() as OSVQueryResponse;
			for (const vuln of data.vulns ?? []) {
				securityAdvisories.push(`${vuln.id}: ${vuln.summary ?? 'No summary'}`);
			}
		}

		return {
			packageName,
			currentVersion: fromVersion,
			targetVersion: toVersion,
			breakingChanges: [], // OSV cannot determine breaking changes
			securityAdvisories,
			affectedFiles: ['package.json'],
		};
	}

	async healthCheck(): Promise<boolean> {
		try {
			// A lightweight query to verify the API is reachable
			const res = await this.fetchFn(`${this.apiBase}/v1/query`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					package: { name: 'lodash', ecosystem: 'npm' },
					version: '4.17.21',
				}),
			});
			return res.ok;
		} catch {
			return false;
		}
	}
}
