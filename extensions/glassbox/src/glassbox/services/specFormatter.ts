// ---------------------------------------------------------------------------
// Spec Formatter
// ---------------------------------------------------------------------------
// Converts a Spec to Markdown. Used by the spec editor display, copy-to-
// clipboard, and spec export. Pure function — no VS Code dependency.
// ---------------------------------------------------------------------------

import {
	SpecType,
	type Spec,
} from '../domain/models.ts';

const TYPE_LABELS: Record<SpecType, string> = {
	[SpecType.Feature]: 'FEATURE',
	[SpecType.Security]: 'SECURITY',
	[SpecType.BreakingChange]: 'BREAKING CHANGE',
	[SpecType.DependencyUpdate]: 'DEPENDENCY UPDATE',
};

const PRIORITY_LABELS = {
	must: 'Must Have',
	should: 'Should Have',
	could: 'Could Have',
	wont: 'Will Not Have',
} as const;

// ---------------------------------------------------------------------------

function formatDate(iso: string): string {
	const d = new Date(iso);
	if (isNaN(d.getTime())) return iso;
	return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

// ---------------------------------------------------------------------------

export function formatSpecAsMarkdown(spec: Spec): string {
	const typeLabel = TYPE_LABELS[spec.type];
	const lines: string[] = [];

	// ── Header ───────────────────────────────────────────────────────────────
	lines.push(`# [${typeLabel}] ${spec.title}`);
	lines.push('');
	lines.push(
		`**Status:** ${spec.status}  |  **Owner:** ${spec.owner}  |  **Created:** ${formatDate(spec.createdAt)}`,
	);
	lines.push('');

	// ── Description ──────────────────────────────────────────────────────────
	if (spec.description.trim()) {
		lines.push('## Description');
		lines.push('');
		lines.push(spec.description.trim());
		lines.push('');
	}

	// ── Requirements ─────────────────────────────────────────────────────────
	if (spec.requirements.length > 0) {
		lines.push('## Requirements');
		for (const priority of ['must', 'should', 'could', 'wont'] as const) {
			const reqs = spec.requirements.filter(r => r.priority === priority);
			if (reqs.length === 0) continue;
			lines.push('');
			lines.push(`### ${PRIORITY_LABELS[priority]}`);
			for (const req of reqs) {
				lines.push(`- [ ] ${req.description}`);
			}
		}
		lines.push('');
	}

	// ── Acceptance Criteria ───────────────────────────────────────────────────
	if (spec.acceptanceCriteria.length > 0) {
		lines.push('## Acceptance Criteria');
		lines.push('');
		for (const ac of spec.acceptanceCriteria) {
			const box = ac.verified ? '[x]' : '[ ]';
			lines.push(`- ${box} ${ac.description}`);
		}
		lines.push('');
	}

	// ── Architectural Constraints ─────────────────────────────────────────────
	if (spec.architecturalConstraints.length > 0) {
		lines.push('## Architectural Constraints');
		lines.push('');
		for (const c of spec.architecturalConstraints) {
			lines.push(`- ${c.description}`);
		}
		lines.push('');
	}

	// ── Security Constraints ──────────────────────────────────────────────────
	if (spec.securityConstraints.length > 0) {
		lines.push('## Security Constraints');
		lines.push('');
		for (const c of spec.securityConstraints) {
			lines.push(`- ${c.description}`);
		}
		lines.push('');
	}

	// ── Non-Functional Requirements ───────────────────────────────────────────
	if (spec.nonfunctionalRequirements.length > 0) {
		lines.push('## Non-Functional Requirements');
		lines.push('');
		for (const c of spec.nonfunctionalRequirements) {
			lines.push(`- ${c.description}`);
		}
		lines.push('');
	}

	// ── Test Plan ─────────────────────────────────────────────────────────────
	const hasUnitTests = spec.testPlan.unitTests.length > 0;
	const hasIntegrationTests = spec.testPlan.integrationTests.length > 0;
	const hasManualSteps = spec.testPlan.manualSteps.length > 0;

	if (hasUnitTests || hasIntegrationTests || hasManualSteps) {
		lines.push('## Test Plan');
		if (hasUnitTests) {
			lines.push('');
			lines.push('### Unit Tests');
			for (const t of spec.testPlan.unitTests) {
				lines.push(`- [ ] ${t}`);
			}
		}
		if (hasIntegrationTests) {
			lines.push('');
			lines.push('### Integration Tests');
			for (const t of spec.testPlan.integrationTests) {
				lines.push(`- [ ] ${t}`);
			}
		}
		if (hasManualSteps) {
			lines.push('');
			lines.push('### Manual Steps');
			for (const s of spec.testPlan.manualSteps) {
				lines.push(`- [ ] ${s}`);
			}
		}
		lines.push('');
	}

	// ── Linked Files ──────────────────────────────────────────────────────────
	if (spec.linkedFiles.length > 0) {
		lines.push('## Linked Files');
		lines.push('');
		for (const f of spec.linkedFiles) {
			lines.push(`- \`${f}\``);
		}
		lines.push('');
	}

	return lines.join('\n').trimEnd();
}

// ---------------------------------------------------------------------------
// Spec → plain-text title card (one-liner for UI labels)
// ---------------------------------------------------------------------------

export function formatSpecTitle(spec: Spec): string {
	return `[${TYPE_LABELS[spec.type]}] ${spec.title}`;
}
