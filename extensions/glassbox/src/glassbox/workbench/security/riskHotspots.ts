// ---------------------------------------------------------------------------
// Risk Hotspot Computation
// ---------------------------------------------------------------------------
// Derives RiskHotspot[] from SecurityFinding[] — identifies files with the
// highest concentration and severity of findings.
// ---------------------------------------------------------------------------

import {
	Severity,
	type RiskHotspot,
	type SecurityCategory,
	type SecurityFinding,
} from '../../domain/models.ts';

// ---------------------------------------------------------------------------
// Severity ordering (higher = worse)
// ---------------------------------------------------------------------------

const SEVERITY_RANK: Record<Severity, number> = {
	[Severity.Critical]: 4,
	[Severity.High]: 3,
	[Severity.Medium]: 2,
	[Severity.Low]: 1,
	[Severity.Info]: 0,
};

function maxSeverity(a: Severity, b: Severity): Severity {
	return SEVERITY_RANK[a] >= SEVERITY_RANK[b] ? a : b;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Compute risk hotspots from the given findings.
 *
 * A hotspot is a file path with at least one associated finding.
 * Hotspots are returned sorted by: max severity descending, then
 * finding count descending.
 */
export function computeRiskHotspots(findings: readonly SecurityFinding[]): RiskHotspot[] {
	const map = new Map<string, {
		findingCount: number;
		maxSeverity: Severity;
		categories: Set<SecurityCategory>;
	}>();

	for (const f of findings) {
		for (const fp of f.affectedFiles) {
			const existing = map.get(fp);
			if (existing) {
				existing.findingCount++;
				existing.maxSeverity = maxSeverity(existing.maxSeverity, f.severity);
				existing.categories.add(f.category);
			} else {
				map.set(fp, {
					findingCount: 1,
					maxSeverity: f.severity,
					categories: new Set([f.category]),
				});
			}
		}
	}

	const hotspots: RiskHotspot[] = [];
	for (const [filePath, data] of map) {
		hotspots.push({
			filePath,
			findingCount: data.findingCount,
			maxSeverity: data.maxSeverity,
			categories: [...data.categories],
		});
	}

	// Sort: worst severity first, then highest finding count
	hotspots.sort((a, b) => {
		const sevDiff = SEVERITY_RANK[b.maxSeverity] - SEVERITY_RANK[a.maxSeverity];
		if (sevDiff !== 0) return sevDiff;
		return b.findingCount - a.findingCount;
	});

	return hotspots;
}

/**
 * Return the top N risk hotspots.
 */
export function getTopHotspots(
	findings: readonly SecurityFinding[],
	limit: number,
): RiskHotspot[] {
	return computeRiskHotspots(findings).slice(0, limit);
}
