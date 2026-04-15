// ---------------------------------------------------------------------------
// Glassbox Domain Model Tests
// ---------------------------------------------------------------------------
// Validates that domain model interfaces, enums, and the state store
// behave correctly. These tests run outside of VS Code — no IDE dependency.
// ---------------------------------------------------------------------------

import { strict as assert } from 'node:assert';
import { describe, it, beforeEach } from 'node:test';

import {
	AgentLogEntryKind,
	AgentTaskPriority,
	AgentTaskStatus,
	ArchitectureEdgeKind,
	ArchitectureNodeKind,
	LLMTaskType,
	ProviderStatus,
	RemediationStatus,
	RiskTrend,
	ReviewVerdict,
	SecurityCategory,
	Severity,
	SpecStatus,
	SpecType,
	type AcceptanceCriterion,
	type AgentLogEntry,
	type AgentTask,
	type ArchitectureEdge,
	type ArchitectureNode,
	type CodeExplanation,
	type Constraint,
	type GlassboxState,
	type LLMRequest,
	type LLMResponse,
	type Requirement,
	type ReviewChecklistItem,
	type ReviewItem,
	type ReviewSignoff,
	type RiskDelta,
	type SecurityFinding,
	type Spec,
	type SystemMap,
	type TaskVerification,
	type TestPlan,
	type TrustBoundary,
} from '../models.ts';

import { createGlassboxStore, createObservable, type GlassboxStore } from '../../state/store.ts';

// ===== Enum Value Tests =====

describe('Domain Enums', () => {
	it('SpecStatus has all expected values', () => {
		const expected = ['draft', 'review', 'approved', 'implemented', 'verified', 'closed'];
		const actual = Object.values(SpecStatus);
		assert.deepStrictEqual(actual.sort(), expected.sort());
	});

	it('SpecType has all expected values', () => {
		const expected = ['feature', 'security', 'breaking-change', 'dependency-update'];
		const actual = Object.values(SpecType);
		assert.deepStrictEqual(actual.sort(), expected.sort());
	});

	it('Severity has ordered values', () => {
		const values: string[] = Object.values(Severity);
		assert.ok(values.includes('CRITICAL'));
		assert.ok(values.includes('HIGH'));
		assert.ok(values.includes('MEDIUM'));
		assert.ok(values.includes('LOW'));
		assert.ok(values.includes('INFO'));
		assert.strictEqual(values.length, 5);
	});

	it('SecurityCategory covers OWASP-aligned categories', () => {
		const values: string[] = Object.values(SecurityCategory);
		assert.ok(values.includes('injection'));
		assert.ok(values.includes('broken-auth'));
		assert.ok(values.includes('xss'));
		assert.ok(values.includes('ssrf'));
		assert.ok(values.includes('secrets-exposure'));
		assert.ok(values.length >= 14, `Expected at least 14 categories, got ${values.length}`);
	});

	it('AgentTaskStatus has full lifecycle', () => {
		const values = Object.values(AgentTaskStatus);
		const expected = [
			'queued', 'dispatched', 'analyzing', 'implementing', 'testing',
			'awaiting-review', 'approved', 'merged', 'closed', 'blocked', 'cancelled',
		];
		assert.deepStrictEqual(values.sort(), expected.sort());
	});

	it('LLMTaskType has all routing types', () => {
		const values: string[] = Object.values(LLMTaskType);
		assert.ok(values.includes('spec-analysis'));
		assert.ok(values.includes('code-generation'));
		assert.ok(values.includes('code-explanation'));
		assert.ok(values.includes('security-analysis'));
		assert.ok(values.includes('review-summarization'));
		assert.ok(values.includes('architecture-analysis'));
	});
});

// ===== Interface Shape Tests =====
// These tests construct valid instances of each interface to verify
// the type contracts at runtime (useful for catching accidental changes).

describe('Domain Model Shapes', () => {
	it('Spec can be constructed with all required fields', () => {
		const spec: Spec = {
			id: 'spec-1',
			title: 'Test Spec',
			status: SpecStatus.Draft,
			type: SpecType.Feature,
			description: 'A test spec.',
			requirements: [{ id: 'r-1', description: 'Must do X', priority: 'must' }],
			acceptanceCriteria: [{ id: 'ac-1', description: 'X works', verified: false }],
			architecturalConstraints: [{ id: 'c-1', kind: 'architectural', description: 'Stateless' }],
			securityConstraints: [{ id: 'c-2', kind: 'security', description: 'No plaintext secrets' }],
			nonfunctionalRequirements: [{ id: 'c-3', kind: 'nonfunctional', description: '< 200ms' }],
			testPlan: { unitTests: ['test1'], integrationTests: [], manualSteps: [] },
			owner: 'engineer',
			linkedFiles: ['src/index.ts'],
			linkedAgentTasks: [],
			createdAt: '2025-01-01T00:00:00Z',
			updatedAt: '2025-01-01T00:00:00Z',
		};

		assert.strictEqual(spec.id, 'spec-1');
		assert.strictEqual(spec.status, SpecStatus.Draft);
		assert.strictEqual(spec.requirements.length, 1);
		assert.strictEqual(spec.acceptanceCriteria[0]!.verified, false);
	});

	it('SecurityFinding can be constructed with all required fields', () => {
		const finding: SecurityFinding = {
			id: 'f-1',
			severity: Severity.High,
			confidence: 'high',
			exploitability: 'medium',
			blastRadius: 'contained',
			category: SecurityCategory.Injection,
			source: 'semgrep',
			cwe: 'CWE-89',
			owaspCategory: 'A03:2021',
			affectedFiles: ['src/db.ts'],
			affectedFunctions: ['src/db.ts::query'],
			introducedInCurrentBranch: true,
			aiGeneratedRelated: false,
			remediationStatus: RemediationStatus.Open,
			description: 'SQL injection risk.',
			suggestedFix: 'Use parameterized queries.',
			verified: false,
			createdAt: '2025-01-01T00:00:00Z',
			updatedAt: '2025-01-01T00:00:00Z',
		};

		assert.strictEqual(finding.severity, Severity.High);
		assert.strictEqual(finding.category, SecurityCategory.Injection);
		assert.strictEqual(finding.introducedInCurrentBranch, true);
	});

	it('AgentTask can be constructed with full lifecycle fields', () => {
		const task: AgentTask = {
			id: 'task-1',
			title: 'Implement auth flow',
			specLink: 'spec-1',
			description: 'Implement the OAuth flow per spec.',
			constraints: ['Must be stateless'],
			expectedOutputs: ['src/auth/oauth.ts'],
			securityChecklist: ['No hardcoded secrets'],
			verificationChecklist: [
				{ id: 'v-1', description: 'OAuth flow works', satisfied: false },
			],
			priority: AgentTaskPriority.High,
			status: AgentTaskStatus.Queued,
			agentLog: [],
			createdBy: 'engineer',
			createdAt: '2025-01-01T00:00:00Z',
		};

		assert.strictEqual(task.status, AgentTaskStatus.Queued);
		assert.strictEqual(task.verificationChecklist.length, 1);
	});

	it('SystemMap can be constructed with nodes, edges, and trust boundaries', () => {
		const map: SystemMap = {
			nodes: [
				{ id: 'n-1', kind: ArchitectureNodeKind.Module, label: 'Core', metadata: {} },
				{ id: 'n-2', kind: ArchitectureNodeKind.ExternalDependency, label: 'DB', metadata: {} },
			],
			edges: [
				{ id: 'e-1', kind: ArchitectureEdgeKind.DataFlow, sourceNodeId: 'n-1', targetNodeId: 'n-2', metadata: {} },
			],
			trustBoundaries: [
				{ id: 'tb-1', label: 'Internal', description: 'App boundary', containedNodeIds: ['n-1'] },
			],
		};

		assert.strictEqual(map.nodes.length, 2);
		assert.strictEqual(map.edges.length, 1);
		assert.strictEqual(map.trustBoundaries.length, 1);
	});

	it('ReviewItem can be constructed with sign-off model', () => {
		const review: ReviewItem = {
			id: 'ri-1',
			linkedSpec: 'spec-1',
			filePath: 'src/auth.ts',
			lineRange: { start: 10, end: 50 },
			changeType: 'modified',
			architectureChangeSummary: 'Added auth middleware.',
			securityDelta: [],
			testsAffected: ['test/auth.test.ts'],
			openQuestions: ['Should we rate-limit login attempts?'],
			checklist: [
				{ id: 'cl-1', description: 'OAuth flow implemented', source: 'spec', checked: true, checkedBy: 'engineer' },
			],
			signoff: {
				specSatisfied: ReviewVerdict.Yes,
				testsAdequate: ReviewVerdict.Partial,
				securityReviewed: ReviewVerdict.Yes,
				architectureImpactAcknowledged: true,
				readyToMerge: false,
				reviewer: 'lead-engineer',
				signedOffAt: '2025-01-15T10:00:00Z',
				comments: 'Need more integration tests.',
			},
		};

		assert.strictEqual(review.signoff?.readyToMerge, false);
		assert.strictEqual(review.checklist[0]!.checked, true);
	});

	it('RiskDelta tracks session security changes', () => {
		const delta: RiskDelta = {
			newCritical: 0,
			newHigh: 2,
			newMedium: 1,
			newLow: 0,
			newInfo: 3,
			resolvedCount: 1,
			trend: RiskTrend.Increasing,
			sessionStartedAt: '2025-01-01T09:00:00Z',
		};

		assert.strictEqual(delta.trend, RiskTrend.Increasing);
		assert.strictEqual(delta.newHigh, 2);
	});

	it('LLMRequest and LLMResponse have correct shapes', () => {
		const request: LLMRequest = {
			taskType: LLMTaskType.CodeGeneration,
			prompt: 'Generate a function that validates email addresses.',
			context: 'TypeScript, strict mode',
			maxTokens: 1000,
			temperature: 0.2,
		};

		const response: LLMResponse = {
			content: 'function validateEmail(email: string): boolean { ... }',
			model: 'gpt-4o',
			provider: 'openai',
			tokenUsage: { prompt: 50, completion: 100, total: 150 },
			durationMs: 1200,
		};

		assert.strictEqual(request.taskType, LLMTaskType.CodeGeneration);
		assert.strictEqual(response.tokenUsage.total, 150);
	});
});

// ===== Observable State Store Tests =====

describe('Observable', () => {
	it('get() returns initial value', () => {
		const obs = createObservable(42);
		assert.strictEqual(obs.get(), 42);
	});

	it('set() updates value and notifies subscribers', () => {
		const obs = createObservable('hello');
		const received: string[] = [];
		obs.subscribe((value) => received.push(value));

		obs.set('world');

		assert.strictEqual(obs.get(), 'world');
		assert.deepStrictEqual(received, ['world']);
	});

	it('set() does not notify if value is unchanged (reference equality)', () => {
		const obs = createObservable(10);
		let notifyCount = 0;
		obs.subscribe(() => notifyCount++);

		obs.set(10);
		assert.strictEqual(notifyCount, 0);

		obs.set(20);
		assert.strictEqual(notifyCount, 1);
	});

	it('update() transforms the current value', () => {
		const obs = createObservable(5);
		obs.update(v => v * 2);
		assert.strictEqual(obs.get(), 10);
	});

	it('dispose() removes the subscription', () => {
		const obs = createObservable(0);
		let notified = false;
		const sub = obs.subscribe(() => { notified = true; });

		sub.dispose();
		obs.set(1);
		assert.strictEqual(notified, false);
	});

	it('multiple subscribers all receive updates', () => {
		const obs = createObservable(0);
		const a: number[] = [];
		const b: number[] = [];
		obs.subscribe(v => a.push(v));
		obs.subscribe(v => b.push(v));

		obs.set(1);
		obs.set(2);

		assert.deepStrictEqual(a, [1, 2]);
		assert.deepStrictEqual(b, [1, 2]);
	});

	it('subscriber receives previous value', () => {
		const obs = createObservable('a');
		const transitions: Array<[string, string]> = [];
		obs.subscribe((value, previous) => transitions.push([previous, value]));

		obs.set('b');
		obs.set('c');

		assert.deepStrictEqual(transitions, [['a', 'b'], ['b', 'c']]);
	});
});

describe('GlassboxStore', () => {
	let store: GlassboxStore;

	beforeEach(() => {
		store = createGlassboxStore();
	});

	it('initializes with null/empty state', () => {
		const snapshot = store.getSnapshot();
		assert.strictEqual(snapshot.currentSpec, null);
		assert.deepStrictEqual(snapshot.specs, []);
		assert.deepStrictEqual(snapshot.agentTasks, []);
		assert.deepStrictEqual(snapshot.securityFindings, []);
		assert.deepStrictEqual(snapshot.systemMap.nodes, []);
		assert.deepStrictEqual(snapshot.reviewItems, []);
		assert.deepStrictEqual(snapshot.transparencyLog, []);
	});

	it('can set and retrieve specs', () => {
		const spec: Spec = {
			id: 'spec-1',
			title: 'Test',
			status: SpecStatus.Draft,
			type: SpecType.Feature,
			description: '',
			requirements: [],
			acceptanceCriteria: [],
			architecturalConstraints: [],
			securityConstraints: [],
			nonfunctionalRequirements: [],
			testPlan: { unitTests: [], integrationTests: [], manualSteps: [] },
			owner: 'test',
			linkedFiles: [],
			linkedAgentTasks: [],
			createdAt: '2025-01-01T00:00:00Z',
			updatedAt: '2025-01-01T00:00:00Z',
		};

		store.specs.set([spec]);
		store.currentSpec.set(spec);

		assert.strictEqual(store.specs.get().length, 1);
		assert.strictEqual(store.currentSpec.get()?.id, 'spec-1');
	});

	it('can set and retrieve security findings', () => {
		const finding: SecurityFinding = {
			id: 'f-1',
			severity: Severity.Critical,
			confidence: 'high',
			exploitability: 'high',
			blastRadius: 'wide',
			category: SecurityCategory.SecretsExposure,
			source: 'test',
			affectedFiles: ['src/config.ts'],
			affectedFunctions: [],
			introducedInCurrentBranch: true,
			aiGeneratedRelated: false,
			remediationStatus: RemediationStatus.Open,
			description: 'Hardcoded API key',
			verified: false,
			createdAt: '2025-01-01T00:00:00Z',
			updatedAt: '2025-01-01T00:00:00Z',
		};

		store.securityFindings.set([finding]);
		assert.strictEqual(store.securityFindings.get().length, 1);
		assert.strictEqual(store.securityFindings.get()[0]!.severity, Severity.Critical);
	});

	it('reset() clears all state', () => {
		store.specs.set([{
			id: 's',
			title: 'T',
			status: SpecStatus.Draft,
			type: SpecType.Feature,
			description: '',
			requirements: [],
			acceptanceCriteria: [],
			architecturalConstraints: [],
			securityConstraints: [],
			nonfunctionalRequirements: [],
			testPlan: { unitTests: [], integrationTests: [], manualSteps: [] },
			owner: '',
			linkedFiles: [],
			linkedAgentTasks: [],
			createdAt: '',
			updatedAt: '',
		}]);

		assert.strictEqual(store.specs.get().length, 1);

		store.reset();

		assert.strictEqual(store.specs.get().length, 0);
		assert.strictEqual(store.currentSpec.get(), null);
	});

	it('subscribers are notified on state changes', () => {
		const received: number[] = [];
		store.securityFindings.subscribe(findings => received.push(findings.length));

		store.securityFindings.set([]);
		// Empty array is a different reference, but same logical state — depends on impl
		// With reference equality, [] !== [], so subscriber fires
		store.securityFindings.set([{
			id: 'f-1',
			severity: Severity.Low,
			confidence: 'low',
			exploitability: 'low',
			blastRadius: 'contained',
			category: SecurityCategory.SecurityMisconfiguration,
			source: 'test',
			affectedFiles: [],
			affectedFunctions: [],
			introducedInCurrentBranch: false,
			aiGeneratedRelated: false,
			remediationStatus: RemediationStatus.Open,
			description: 'test',
			verified: false,
			createdAt: '',
			updatedAt: '',
		}]);

		assert.ok(received.includes(1), 'Subscriber should have received update with 1 finding');
	});

	it('getSnapshot() returns a full state copy', () => {
		const snapshot = store.getSnapshot();
		assert.ok('currentSpec' in snapshot);
		assert.ok('specs' in snapshot);
		assert.ok('agentTasks' in snapshot);
		assert.ok('securityFindings' in snapshot);
		assert.ok('riskDelta' in snapshot);
		assert.ok('systemMap' in snapshot);
		assert.ok('reviewItems' in snapshot);
		assert.ok('transparencyLog' in snapshot);
		assert.ok('providerStatuses' in snapshot);
	});
});
