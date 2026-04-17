// ---------------------------------------------------------------------------
// Security Summary View Model
// ---------------------------------------------------------------------------
// Transforms security findings into a severity-grouped tree for the
// sidebar, and provides risk delta / blocking status for the panel.
// ---------------------------------------------------------------------------

import {
	RemediationStatus,
	Severity,
	type ID,
	type RiskDelta,
	type SecurityFinding,
} from '../../domain/models.ts';
import type { GlassboxStore } from '../../state/store.ts';
import type { Disposable } from '../vscodeTypes.ts';

export interface FindingGroup {
	readonly severity: Severity;
	readonly label: string;
	readonly findings: readonly FindingTreeItem[];
	readonly count: number;
}

export interface FindingTreeItem {
	readonly id: ID;
	readonly severity: Severity;
	readonly category: string;
	readonly description: string;
	readonly status: string;
	readonly fileCount: number;
	readonly isBlocking: boolean;
	readonly suggestedFix?: string;
	readonly cwe?: string;
	readonly affectedFiles: readonly string[];
}

type ChangeListener = () => void;

export class SecuritySummaryViewModel {
	private readonly store: GlassboxStore;
	private readonly listeners = new Set<ChangeListener>();
	private subscription: Disposable | null = null;

	constructor(store: GlassboxStore) {
		this.store = store;
	}

	activate(): void {
		this.subscription = this.store.securityFindings.subscribe(() => {
			for (const l of this.listeners) l();
		});
	}

	dispose(): void {
		this.subscription?.dispose();
		this.subscription = null;
		this.listeners.clear();
	}

	onDidChange(listener: ChangeListener): Disposable {
		this.listeners.add(listener);
		return { dispose: () => { this.listeners.delete(listener); } };
	}

	/** Get findings grouped by severity (Critical → Info). */
	getGroups(): FindingGroup[] {
		const findings = this.store.securityFindings.get();
		const order: Severity[] = [
			Severity.Critical,
			Severity.High,
			Severity.Medium,
			Severity.Low,
			Severity.Info,
		];

		return order.map(severity => {
			const matching = findings.filter(f => f.severity === severity);
			return {
				severity,
				label: `${this.severityIcon(severity)} ${severity} (${matching.length})`,
				count: matching.length,
				findings: matching.map(f => this.toTreeItem(f)),
			};
		}).filter(g => g.count > 0);
	}

	/** Get the current risk delta. */
	getRiskDelta(): RiskDelta {
		return this.store.riskDelta.get();
	}

	/** True if any unresolved CRITICAL or HIGH findings exist. */
	hasBlockingFindings(): boolean {
		return this.store.securityFindings.get().some(f =>
			(f.severity === Severity.Critical || f.severity === Severity.High) &&
			f.remediationStatus !== RemediationStatus.Resolved &&
			f.remediationStatus !== RemediationStatus.FalsePositive &&
			f.remediationStatus !== RemediationStatus.Accepted,
		);
	}

	/** Total count of unresolved findings. */
	getUnresolvedCount(): number {
		return this.store.securityFindings.get().filter(f =>
			f.remediationStatus !== RemediationStatus.Resolved &&
			f.remediationStatus !== RemediationStatus.FalsePositive,
		).length;
	}

	private toTreeItem(f: SecurityFinding): FindingTreeItem {
		return {
			id: f.id,
			severity: f.severity,
			category: f.category,
			description: f.description,
			status: f.remediationStatus,
			fileCount: f.affectedFiles.length,
			suggestedFix: f.suggestedFix,
			cwe: f.cwe,
			affectedFiles: f.affectedFiles,
			isBlocking:
				(f.severity === Severity.Critical || f.severity === Severity.High) &&
				f.remediationStatus !== RemediationStatus.Resolved &&
				f.remediationStatus !== RemediationStatus.FalsePositive &&
				f.remediationStatus !== RemediationStatus.Accepted,
		};
	}

	private severityIcon(severity: Severity): string {
		const icons: Record<Severity, string> = {
			[Severity.Critical]: '🔴',
			[Severity.High]: '🟠',
			[Severity.Medium]: '🟡',
			[Severity.Low]: '🔵',
			[Severity.Info]: '⚪',
		};
		return icons[severity];
	}
}
