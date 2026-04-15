// ---------------------------------------------------------------------------
// Glassbox Security Service
// ---------------------------------------------------------------------------
// Orchestrates security scanning, finding management, risk delta tracking,
// and filtering through the provider and state store.
// ---------------------------------------------------------------------------

import {
	RemediationStatus,
	RiskTrend,
	Severity,
	type FilePath,
	type ID,
	type RiskDelta,
	type SecurityFilterCriteria,
	type SecurityFinding,
} from '../domain/models.ts';
import type { ISecurityScanProvider } from '../domain/providers.ts';
import type { GlassboxStore } from '../state/store.ts';

export class SecurityService {
	private readonly provider: ISecurityScanProvider;
	private readonly store: GlassboxStore;
	private baselineFindings: SecurityFinding[] = [];

	constructor(provider: ISecurityScanProvider, store: GlassboxStore) {
		this.provider = provider;
		this.store = store;
	}

	/** Run a full workspace scan and update the store. */
	async scanWorkspace(filePaths?: FilePath[]): Promise<SecurityFinding[]> {
		const findings = await this.provider.scan(filePaths);
		this.store.securityFindings.set(findings);
		this.updateRiskDelta(findings);
		return findings;
	}

	/** Scan a single file and merge findings into the store. */
	async scanFile(filePath: FilePath): Promise<SecurityFinding[]> {
		const newFindings = await this.provider.scanFile(filePath);
		this.mergeFindings(newFindings, filePath);
		return newFindings;
	}

	/** Scan a diff and merge findings for current-branch tracking. */
	async scanDiff(diff: string): Promise<SecurityFinding[]> {
		const findings = await this.provider.scanDiff(diff);
		const current = this.store.securityFindings.get();
		this.store.securityFindings.set([...current, ...findings]);
		this.updateRiskDelta(this.store.securityFindings.get());
		return findings;
	}

	/** Filter the current findings in the store. */
	filterFindings(criteria: SecurityFilterCriteria): SecurityFinding[] {
		const all = this.store.securityFindings.get();
		return this.provider.filterFindings(all, criteria);
	}

	/** Update the remediation status of a finding. */
	updateFindingStatus(findingId: ID, status: RemediationStatus): void {
		this.store.securityFindings.update(findings =>
			findings.map(f =>
				f.id === findingId
					? { ...f, remediationStatus: status, updatedAt: new Date().toISOString() }
					: f,
			),
		);
		this.updateRiskDelta(this.store.securityFindings.get());
	}

	/** Acknowledge a finding (mark it as reviewed but not necessarily fixed). */
	acknowledgeFinding(findingId: ID, owner: string): void {
		this.store.securityFindings.update(findings =>
			findings.map(f =>
				f.id === findingId
					? {
						...f,
						remediationStatus: RemediationStatus.Acknowledged,
						owner,
						updatedAt: new Date().toISOString(),
					}
					: f,
			),
		);
	}

	/** Set the baseline for risk delta calculations (call at session start). */
	setBaseline(findings: SecurityFinding[]): void {
		this.baselineFindings = [...findings];
	}

	/** Get current risk delta relative to baseline. */
	getRiskDelta(): RiskDelta {
		return this.store.riskDelta.get();
	}

	/** Check if any unresolved CRITICAL or HIGH findings exist (for security gates). */
	hasBlockingFindings(): boolean {
		const findings = this.store.securityFindings.get();
		return findings.some(
			f =>
				(f.severity === Severity.Critical || f.severity === Severity.High) &&
				f.remediationStatus !== RemediationStatus.Resolved &&
				f.remediationStatus !== RemediationStatus.FalsePositive &&
				f.remediationStatus !== RemediationStatus.Accepted,
		);
	}

	/** Get count of unresolved findings by severity. */
	getUnresolvedCounts(): Record<Severity, number> {
		const findings = this.store.securityFindings.get();
		const counts: Record<Severity, number> = {
			[Severity.Critical]: 0,
			[Severity.High]: 0,
			[Severity.Medium]: 0,
			[Severity.Low]: 0,
			[Severity.Info]: 0,
		};
		for (const f of findings) {
			if (
				f.remediationStatus !== RemediationStatus.Resolved &&
				f.remediationStatus !== RemediationStatus.FalsePositive
			) {
				counts[f.severity]++;
			}
		}
		return counts;
	}

	// --- Private ---

	private mergeFindings(newFindings: SecurityFinding[], filePath: FilePath): void {
		this.store.securityFindings.update(existing => {
			// Remove stale findings for this file, add fresh ones
			const withoutFile = existing.filter(
				f => !f.affectedFiles.includes(filePath),
			);
			return [...withoutFile, ...newFindings];
		});
		this.updateRiskDelta(this.store.securityFindings.get());
	}

	private updateRiskDelta(currentFindings: SecurityFinding[]): void {
		const baselineIds = new Set(this.baselineFindings.map(f => f.id));

		const newFindings = currentFindings.filter(f => !baselineIds.has(f.id));
		const resolvedCount = this.baselineFindings.filter(
			bf => !currentFindings.some(cf => cf.id === bf.id),
		).length;

		const countBySeverity = (severity: Severity) =>
			newFindings.filter(f => f.severity === severity).length;

		const newCritical = countBySeverity(Severity.Critical);
		const newHigh = countBySeverity(Severity.High);
		const newMedium = countBySeverity(Severity.Medium);
		const newLow = countBySeverity(Severity.Low);
		const newInfo = countBySeverity(Severity.Info);

		const totalNew = newCritical + newHigh + newMedium + newLow + newInfo;
		let trend: RiskTrend;
		if (totalNew > resolvedCount) {
			trend = RiskTrend.Increasing;
		} else if (totalNew < resolvedCount) {
			trend = RiskTrend.Improving;
		} else {
			trend = RiskTrend.Stable;
		}

		this.store.riskDelta.set({
			newCritical,
			newHigh,
			newMedium,
			newLow,
			newInfo,
			resolvedCount,
			trend,
			sessionStartedAt: this.store.riskDelta.get().sessionStartedAt,
		});
	}
}
