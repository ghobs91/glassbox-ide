// ---------------------------------------------------------------------------
// Spec Validator
// ---------------------------------------------------------------------------
// Pure validation logic — no VS Code or Node.js imports.
// Returns a structured result with issues, a completeness score (0-100),
// and which status transitions are currently permitted.
// ---------------------------------------------------------------------------

import {
	SpecStatus,
	SpecType,
	type ID,
	type Spec,
} from '../../domain/models.ts';

export type ValidationSeverity = 'error' | 'warning' | 'info';

export interface ValidationIssue {
	readonly field: string;
	readonly message: string;
	readonly severity: ValidationSeverity;
}

export interface SpecValidationResult {
	readonly specId: ID;
	/** True when there are no error-level issues. */
	readonly isValid: boolean;
	/** 0–100. Based on which meaningful fields are populated. */
	readonly completenessScore: number;
	/** Status values this spec can legally transition to right now. */
	readonly canTransitionTo: SpecStatus[];
	readonly issues: ValidationIssue[];
}

// ---------------------------------------------------------------------------
// Status transition graph
// ---------------------------------------------------------------------------

const VALID_TRANSITIONS: Record<SpecStatus, SpecStatus[]> = {
	[SpecStatus.Draft]: [SpecStatus.Review],
	[SpecStatus.Review]: [SpecStatus.Approved, SpecStatus.Draft],
	[SpecStatus.Approved]: [SpecStatus.Implemented, SpecStatus.Review],
	[SpecStatus.Implemented]: [SpecStatus.Verified, SpecStatus.Approved],
	[SpecStatus.Verified]: [SpecStatus.Closed, SpecStatus.Implemented],
	[SpecStatus.Closed]: [],
};

// Ordinal position in the forward lifecycle (lower = earlier)
function statusOrdinal(s: SpecStatus): number {
	const order: SpecStatus[] = [
		SpecStatus.Draft,
		SpecStatus.Review,
		SpecStatus.Approved,
		SpecStatus.Implemented,
		SpecStatus.Verified,
		SpecStatus.Closed,
	];
	return order.indexOf(s);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function present(s: string): boolean {
	return s.trim().length > 0;
}

function meaningful(s: string): boolean {
	return s.trim().length >= 20;
}

// ---------------------------------------------------------------------------
// Main validator
// ---------------------------------------------------------------------------

export function validateSpec(spec: Spec): SpecValidationResult {
	const issues: ValidationIssue[] = [];
	let score = 0;

	// ── Title (10 pts) ──────────────────────────────────────────────────────
	if (!present(spec.title)) {
		issues.push({ field: 'title', message: 'Title is required', severity: 'error' });
	} else {
		score += 10;
	}

	// ── Description (15 pts) ─────────────────────────────────────────────────
	if (!present(spec.description)) {
		issues.push({ field: 'description', message: 'Description is required', severity: 'error' });
	} else if (!meaningful(spec.description)) {
		issues.push({ field: 'description', message: 'Description is too brief (minimum 20 characters)', severity: 'warning' });
		score += 5;
	} else {
		score += 15;
	}

	// ── Owner (5 pts) ─────────────────────────────────────────────────────────
	if (!present(spec.owner)) {
		issues.push({ field: 'owner', message: 'Owner is required', severity: 'error' });
	} else {
		score += 5;
	}

	// ── Requirements (20 pts) ─────────────────────────────────────────────────
	if (spec.requirements.length === 0) {
		issues.push({ field: 'requirements', message: 'At least one requirement is required', severity: 'error' });
	} else {
		score += 10;
		const empty = spec.requirements.filter(r => !present(r.description));
		if (empty.length > 0) {
			issues.push({
				field: 'requirements',
				message: `${empty.length} requirement(s) have empty descriptions`,
				severity: 'error',
			});
		} else {
			score += 10;
		}
	}

	// ── Acceptance Criteria (20 pts) ──────────────────────────────────────────
	if (spec.acceptanceCriteria.length === 0) {
		issues.push({ field: 'acceptanceCriteria', message: 'At least one acceptance criterion is required', severity: 'error' });
	} else {
		score += 10;
		const empty = spec.acceptanceCriteria.filter(a => !present(a.description));
		if (empty.length > 0) {
			issues.push({
				field: 'acceptanceCriteria',
				message: `${empty.length} acceptance criteria have empty descriptions`,
				severity: 'error',
			});
		} else {
			score += 10;
		}
	}

	// ── Security Constraints (10 pts) — required for Feature + Security types ─
	const needsSecurityConstraints = spec.type === SpecType.Feature || spec.type === SpecType.Security;
	if (needsSecurityConstraints) {
		if (spec.securityConstraints.length === 0) {
			issues.push({
				field: 'securityConstraints',
				message: 'Security constraints are required for Feature and Security specs',
				severity: 'error',
			});
		} else {
			score += 10;
		}
	} else {
		score += 10; // not applicable → full credit
	}

	// ── Test Plan (15 pts) ────────────────────────────────────────────────────
	const hasUnit = spec.testPlan.unitTests.some(present);
	const hasIntegration = spec.testPlan.integrationTests.some(present);
	const hasManual = spec.testPlan.manualSteps.some(present);
	const hasAnyTest = hasUnit || hasIntegration || hasManual;

	if (!hasAnyTest) {
		issues.push({ field: 'testPlan', message: 'Test plan must have at least one entry', severity: 'error' });
	} else {
		score += 10;
		if (!hasUnit) {
			issues.push({ field: 'testPlan', message: 'No unit tests defined', severity: 'warning' });
		} else {
			score += 5;
		}
	}

	// ── Soft checks (warnings / info — no score impact) ──────────────────────
	if (spec.architecturalConstraints.length === 0) {
		issues.push({
			field: 'architecturalConstraints',
			message: 'No architectural constraints defined',
			severity: 'warning',
		});
	}

	if (spec.nonfunctionalRequirements.length === 0) {
		issues.push({
			field: 'nonfunctionalRequirements',
			message: 'No non-functional requirements defined',
			severity: 'warning',
		});
	}

	if (!hasIntegration) {
		issues.push({ field: 'testPlan', message: 'No integration tests defined', severity: 'info' });
	}

	// ── Determine allowed transitions ─────────────────────────────────────────
	const noErrors = !issues.some(i => i.severity === 'error');
	const possibleNext = VALID_TRANSITIONS[spec.status] ?? [];

	const canTransitionTo = possibleNext.filter(s => {
		// Can always regress (move to an earlier status)
		if (statusOrdinal(s) <= statusOrdinal(spec.status)) return true;
		// Can only advance if spec is valid
		return noErrors;
	});

	return {
		specId: spec.id,
		isValid: noErrors,
		completenessScore: Math.min(100, Math.round((score / 95) * 100)), // max pts = 95
		canTransitionTo,
		issues,
	};
}

// ---------------------------------------------------------------------------
// Convenience: check a single field
// ---------------------------------------------------------------------------

export function getFieldIssues(result: SpecValidationResult, field: string): ValidationIssue[] {
	return result.issues.filter(i => i.field === field);
}

export function hasErrors(result: SpecValidationResult): boolean {
	return result.issues.some(i => i.severity === 'error');
}

export function hasWarnings(result: SpecValidationResult): boolean {
	return result.issues.some(i => i.severity === 'warning');
}
