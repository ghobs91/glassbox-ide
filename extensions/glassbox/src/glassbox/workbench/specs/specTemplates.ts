// ---------------------------------------------------------------------------
// Spec Templates
// ---------------------------------------------------------------------------
// Factory functions for pre-populated spec scaffolds, one per SpecType.
// Templates provide sensible starting content so engineers focus on the
// domain-specific details rather than blank-page ceremony.
// ---------------------------------------------------------------------------

import {
	SpecStatus,
	SpecType,
	type AcceptanceCriterion,
	type Constraint,
	type Requirement,
	type Spec,
	type TestPlan,
} from '../../domain/models.ts';

// A new spec before the server assigns id, createdAt, updatedAt.
export type SpecDraft = Omit<Spec, 'id' | 'createdAt' | 'updatedAt'>;

// ---------------------------------------------------------------------------
// Feature Template
// ---------------------------------------------------------------------------

export function createFeatureSpecTemplate(title: string, owner: string): SpecDraft {
	const requirements: Requirement[] = [
		{ id: 'req-1', description: 'Describe the primary user-facing behaviour here', priority: 'must' },
		{ id: 'req-2', description: 'Describe secondary behaviour or edge cases', priority: 'should' },
	];

	const acceptanceCriteria: AcceptanceCriterion[] = [
		{ id: 'ac-1', description: 'Feature works as described in requirements for the happy path', verified: false },
		{ id: 'ac-2', description: 'Error cases are handled gracefully with user-visible feedback', verified: false },
	];

	const architecturalConstraints: Constraint[] = [
		{ id: 'arch-1', kind: 'architectural', description: 'List architectural constraints or notable dependencies' },
	];

	const securityConstraints: Constraint[] = [
		{ id: 'sec-1', kind: 'security', description: 'All inputs must be validated and sanitised before use' },
		{ id: 'sec-2', kind: 'security', description: 'Authentication required; authorise every data access point' },
	];

	const nonfunctionalRequirements: Constraint[] = [
		{ id: 'nfr-1', kind: 'nonfunctional', description: 'Define target latency, throughput, or reliability SLOs' },
	];

	const testPlan: TestPlan = {
		unitTests: ['Unit test the core business logic in isolation'],
		integrationTests: [],
		manualSteps: ['Manually verify the happy path end-to-end'],
	};

	return {
		title,
		status: SpecStatus.Draft,
		type: SpecType.Feature,
		description: '',
		requirements,
		acceptanceCriteria,
		architecturalConstraints,
		securityConstraints,
		nonfunctionalRequirements,
		testPlan,
		owner,
		linkedFiles: [],
		linkedAgentTasks: [],
	};
}

// ---------------------------------------------------------------------------
// Security Template
// ---------------------------------------------------------------------------

export function createSecuritySpecTemplate(title: string, owner: string): SpecDraft {
	const requirements: Requirement[] = [
		{ id: 'req-1', description: 'Describe the security control being implemented', priority: 'must' },
		{ id: 'req-2', description: 'Describe the threat or vulnerability being mitigated (reference CWE/CVE if applicable)', priority: 'must' },
	];

	const acceptanceCriteria: AcceptanceCriterion[] = [
		{ id: 'ac-1', description: 'Security scanner reports no new findings in the affected scope', verified: false },
		{ id: 'ac-2', description: 'All relevant OWASP controls are applied', verified: false },
		{ id: 'ac-3', description: 'Manual exploit attempt fails with appropriate error returned', verified: false },
	];

	const architecturalConstraints: Constraint[] = [
		{ id: 'arch-1', kind: 'architectural', description: 'Security control must not bypass or weaken existing auth layers' },
	];

	const securityConstraints: Constraint[] = [
		{ id: 'sec-1', kind: 'security', description: 'No secrets in source code; use SecretStorage or environment variables' },
		{ id: 'sec-2', kind: 'security', description: 'Principle of least privilege — request only the permissions needed' },
		{ id: 'sec-3', kind: 'security', description: 'Reference relevant CWE and OWASP Top 10 categories' },
	];

	const nonfunctionalRequirements: Constraint[] = [
		{ id: 'nfr-1', kind: 'nonfunctional', description: 'Security overhead must not degrade P99 latency by more than 5%' },
	];

	const testPlan: TestPlan = {
		unitTests: ['Unit test input sanitisation and validation logic'],
		integrationTests: ['Integration test the auth chain end-to-end'],
		manualSteps: [
			'Attempt the documented exploit — expect rejection',
			'Verify scanner is clean after implementation',
		],
	};

	return {
		title,
		status: SpecStatus.Draft,
		type: SpecType.Security,
		description: '',
		requirements,
		acceptanceCriteria,
		architecturalConstraints,
		securityConstraints,
		nonfunctionalRequirements,
		testPlan,
		owner,
		linkedFiles: [],
		linkedAgentTasks: [],
	};
}

// ---------------------------------------------------------------------------
// Breaking Change Template
// ---------------------------------------------------------------------------

export function createBreakingChangeTemplate(title: string, owner: string): SpecDraft {
	const requirements: Requirement[] = [
		{ id: 'req-1', description: 'Describe what is changing and why the change is necessary', priority: 'must' },
		{ id: 'req-2', description: 'Describe the migration path for existing consumers', priority: 'must' },
		{ id: 'req-3', description: 'Specify the deprecation timeline for the old interface', priority: 'should' },
	];

	const acceptanceCriteria: AcceptanceCriterion[] = [
		{ id: 'ac-1', description: 'All known consumers are migrated or have a documented migration path', verified: false },
		{ id: 'ac-2', description: 'Backward-compatibility shim provided for at least one release cycle', verified: false },
		{ id: 'ac-3', description: 'CHANGELOG entry clearly documents the breaking change', verified: false },
	];

	const architecturalConstraints: Constraint[] = [
		{ id: 'arch-1', kind: 'architectural', description: 'Breaking change must be isolated behind a versioned interface' },
		{ id: 'arch-2', kind: 'architectural', description: 'Old interface must remain functional until announced deprecation date' },
	];

	const securityConstraints: Constraint[] = [
		{ id: 'sec-1', kind: 'security', description: 'Evaluate whether the interface change introduces new attack surface' },
	];

	const nonfunctionalRequirements: Constraint[] = [
		{ id: 'nfr-1', kind: 'nonfunctional', description: 'Document the deprecation timeline and support window' },
	];

	const testPlan: TestPlan = {
		unitTests: ['Unit test the new interface contract in isolation'],
		integrationTests: ['Test with both old and new interface consumers simultaneously'],
		manualSteps: ['Walk through the migration guide manually from end to end'],
	};

	return {
		title,
		status: SpecStatus.Draft,
		type: SpecType.BreakingChange,
		description: '',
		requirements,
		acceptanceCriteria,
		architecturalConstraints,
		securityConstraints,
		nonfunctionalRequirements,
		testPlan,
		owner,
		linkedFiles: [],
		linkedAgentTasks: [],
	};
}

// ---------------------------------------------------------------------------
// Dependency Update Template
// ---------------------------------------------------------------------------

export function createDependencyUpdateTemplate(title: string, owner: string): SpecDraft {
	const requirements: Requirement[] = [
		{ id: 'req-1', description: 'Package name and version delta (e.g. foo 1.2.3 → 2.0.0)', priority: 'must' },
		{ id: 'req-2', description: 'Reason for update: security advisory / feature need / end-of-life', priority: 'must' },
	];

	const acceptanceCriteria: AcceptanceCriterion[] = [
		{ id: 'ac-1', description: 'Full test suite passes with the new version', verified: false },
		{ id: 'ac-2', description: 'Security scanner shows no new vulnerabilities from the update', verified: false },
		{ id: 'ac-3', description: 'No unexpected security advisories exist in the target version (OSV checked)', verified: false },
	];

	const architecturalConstraints: Constraint[] = [
		{ id: 'arch-1', kind: 'architectural', description: 'API surface visible to consumers must be unchanged unless this is also a breaking change' },
	];

	const securityConstraints: Constraint[] = [
		{ id: 'sec-1', kind: 'security', description: 'Verify no CVEs in the target version via OSV scan' },
		{ id: 'sec-2', kind: 'security', description: 'Review license change risk — flag if license becomes more restrictive' },
	];

	const nonfunctionalRequirements: Constraint[] = [
		{ id: 'nfr-1', kind: 'nonfunctional', description: 'Evaluate bundle size and build time impact' },
	];

	const testPlan: TestPlan = {
		unitTests: ['Run full unit test suite with the new dependency version'],
		integrationTests: ['Run full integration suite with the new dependency version'],
		manualSteps: [
			'Review changelog or release notes for behavioural differences',
			'Check build output for new deprecation warnings',
		],
	};

	return {
		title,
		status: SpecStatus.Draft,
		type: SpecType.DependencyUpdate,
		description: '',
		requirements,
		acceptanceCriteria,
		architecturalConstraints,
		securityConstraints,
		nonfunctionalRequirements,
		testPlan,
		owner,
		linkedFiles: [],
		linkedAgentTasks: [],
	};
}

// ---------------------------------------------------------------------------
// Dispatch table + convenience function
// ---------------------------------------------------------------------------

export type SpecTemplateFactory = (title: string, owner: string) => SpecDraft;

export const SPEC_TEMPLATE_FACTORIES: Record<SpecType, SpecTemplateFactory> = {
	[SpecType.Feature]: createFeatureSpecTemplate,
	[SpecType.Security]: createSecuritySpecTemplate,
	[SpecType.BreakingChange]: createBreakingChangeTemplate,
	[SpecType.DependencyUpdate]: createDependencyUpdateTemplate,
};

export function createSpecFromTemplate(type: SpecType, title: string, owner: string): SpecDraft {
	return SPEC_TEMPLATE_FACTORIES[type](title, owner);
}
