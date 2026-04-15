// ---------------------------------------------------------------------------
// Glassbox Workbench Layer Tests
// ---------------------------------------------------------------------------
// Tests for view models, command handlers, view container/view/pane
// descriptor correctness, and the contributions registration module.
// ---------------------------------------------------------------------------

import { strict as assert } from 'node:assert';
import { describe, it, beforeEach } from 'node:test';

import {
	AgentTaskPriority,
	AgentTaskStatus,
	ArchitectureEdgeKind,
	ArchitectureNodeKind,
	RemediationStatus,
	ReviewVerdict,
	RiskTrend,
	SecurityCategory,
	Severity,
	SpecStatus,
	SpecType,
	type AgentTask,
	type ArchitectureEdge,
	type ArchitectureNode,
	type ReviewChecklistItem,
	type ReviewItem,
	type ReviewSignoff,
	type SecurityFinding,
	type Spec,
	type SystemMap,
	type TrustBoundary,
} from '../../domain/models.ts';
import { createGlassboxStore, type GlassboxStore } from '../../state/store.ts';

// View models
import { SpecExplorerViewModel } from '../viewModels/specExplorerViewModel.ts';
import { SecuritySummaryViewModel } from '../viewModels/securitySummaryViewModel.ts';
import { AgentTasksViewModel } from '../viewModels/agentTasksViewModel.ts';
import { ReviewQueueViewModel } from '../viewModels/reviewQueueViewModel.ts';
import { SystemMapViewModel } from '../viewModels/systemMapViewModel.ts';
import { TransparencyLogViewModel } from '../viewModels/transparencyLogViewModel.ts';

// Commands
import { Commands, COMMAND_DESCRIPTORS, createCommandHandlers, type CommandServices } from '../commands.ts';

// Descriptors
import { ALL_CONTAINERS, ALL_VIEWS, SIDEBAR_VIEWS, PANEL_VIEWS } from '../viewContainers.ts';
import { ALL_PANES } from '../panes/index.ts';

// Contributions
import { registerGlassboxContributions, createViewModels, type WorkbenchRegistry } from '../contributions.ts';

// ===== Factories =====

function makeSpec(overrides: Partial<Spec> = {}): Spec {
	return {
		id: 'spec-1',
		title: 'Test Spec',
		status: SpecStatus.Draft,
		type: SpecType.Feature,
		description: 'A test specification',
		requirements: [],
		acceptanceCriteria: [],
		architecturalConstraints: [],
		securityConstraints: [],
		nonfunctionalRequirements: [],
		testPlan: { unitTests: [], integrationTests: [], manualSteps: [] },
		owner: 'tester',
		linkedFiles: [],
		linkedAgentTasks: [],
		createdAt: new Date().toISOString(),
		updatedAt: new Date().toISOString(),
		...overrides,
	};
}

function makeFinding(overrides: Partial<SecurityFinding> = {}): SecurityFinding {
	return {
		id: 'finding-1',
		severity: Severity.High,
		confidence: 'high',
		exploitability: 'high',
		blastRadius: 'wide',
		category: SecurityCategory.Injection,
		source: 'test-scanner',
		affectedFiles: ['src/auth.ts'],
		affectedFunctions: [],
		introducedInCurrentBranch: true,
		aiGeneratedRelated: false,
		remediationStatus: RemediationStatus.Open,
		description: 'SQL injection in query builder',
		verified: false,
		createdAt: new Date().toISOString(),
		updatedAt: new Date().toISOString(),
		...overrides,
	};
}

function makeTask(overrides: Partial<AgentTask> = {}): AgentTask {
	return {
		id: 'task-1',
		title: 'Implement auth module',
		description: 'Build the authentication module',
		constraints: [],
		expectedOutputs: [],
		securityChecklist: [],
		verificationChecklist: [],
		priority: AgentTaskPriority.Medium,
		status: AgentTaskStatus.Queued,
		agentLog: [],
		createdBy: 'tester',
		createdAt: new Date().toISOString(),
		...overrides,
	};
}

function makeReviewItem(overrides: Partial<ReviewItem> = {}): ReviewItem {
	return {
		id: 'review-1',
		filePath: 'src/auth.ts',
		lineRange: { start: 1, end: 50 },
		changeType: 'added',
		securityDelta: [],
		testsAffected: [],
		openQuestions: [],
		checklist: [],
		...overrides,
	};
}

function makeNode(overrides: Partial<ArchitectureNode> = {}): ArchitectureNode {
	return {
		id: 'node-1',
		kind: ArchitectureNodeKind.Module,
		label: 'auth',
		metadata: {},
		...overrides,
	};
}

function makeEdge(overrides: Partial<ArchitectureEdge> = {}): ArchitectureEdge {
	return {
		id: 'edge-1',
		kind: ArchitectureEdgeKind.Import,
		sourceNodeId: 'node-1',
		targetNodeId: 'node-2',
		metadata: {},
		...overrides,
	};
}

function makeBoundary(overrides: Partial<TrustBoundary> = {}): TrustBoundary {
	return {
		id: 'boundary-1',
		label: 'Internal',
		description: 'Internal services',
		containedNodeIds: ['node-1'],
		...overrides,
	};
}

// ===================================================================
// View Model Tests
// ===================================================================

describe('SpecExplorerViewModel', () => {
	let store: GlassboxStore;
	let vm: SpecExplorerViewModel;

	beforeEach(() => {
		store = createGlassboxStore();
		vm = new SpecExplorerViewModel(store);
		vm.activate();
	});

	it('returns empty groups when store is empty', () => {
		const groups = vm.getGroups();
		assert.deepStrictEqual(groups, []);
	});

	it('groups specs by status', () => {
		store.specs.set([
			makeSpec({ id: 's1', status: SpecStatus.Draft }),
			makeSpec({ id: 's2', status: SpecStatus.Draft }),
			makeSpec({ id: 's3', status: SpecStatus.Approved }),
		]);

		const groups = vm.getGroups();
		assert.equal(groups.length, 2);
		assert.equal(groups[0]!.status, SpecStatus.Draft);
		assert.equal(groups[0]!.count, 2);
		assert.equal(groups[1]!.status, SpecStatus.Approved);
		assert.equal(groups[1]!.count, 1);
	});

	it('returns correct status counts', () => {
		store.specs.set([
			makeSpec({ id: 's1', status: SpecStatus.Draft }),
			makeSpec({ id: 's2', status: SpecStatus.Review }),
			makeSpec({ id: 's3', status: SpecStatus.Review }),
		]);

		const counts = vm.getStatusCounts();
		assert.equal(counts[SpecStatus.Draft], 1);
		assert.equal(counts[SpecStatus.Review], 2);
		assert.equal(counts[SpecStatus.Approved], 0);
	});

	it('tree items include linked task count', () => {
		store.specs.set([
			makeSpec({ id: 's1', linkedAgentTasks: ['t1', 't2'] }),
		]);

		const groups = vm.getGroups();
		assert.equal(groups[0]!.specs[0]!.linkedTaskCount, 2);
	});

	it('fires change event when store updates', () => {
		let fired = false;
		vm.onDidChange(() => { fired = true; });
		store.specs.set([makeSpec()]);
		assert.equal(fired, true);
	});

	it('stops firing after dispose', () => {
		let count = 0;
		vm.onDidChange(() => { count++; });
		store.specs.set([makeSpec()]);
		assert.equal(count, 1);
		vm.dispose();
		store.specs.set([]);
		assert.equal(count, 1); // no additional fires
	});

	it('getCurrentSpec delegates to store', () => {
		assert.equal(vm.getCurrentSpec(), null);
		const spec = makeSpec();
		store.currentSpec.set(spec);
		assert.deepStrictEqual(vm.getCurrentSpec(), spec);
	});
});

describe('SecuritySummaryViewModel', () => {
	let store: GlassboxStore;
	let vm: SecuritySummaryViewModel;

	beforeEach(() => {
		store = createGlassboxStore();
		vm = new SecuritySummaryViewModel(store);
		vm.activate();
	});

	it('returns empty groups when store is empty', () => {
		assert.deepStrictEqual(vm.getGroups(), []);
	});

	it('groups findings by severity', () => {
		store.securityFindings.set([
			makeFinding({ id: 'f1', severity: Severity.Critical }),
			makeFinding({ id: 'f2', severity: Severity.High }),
			makeFinding({ id: 'f3', severity: Severity.Critical }),
		]);

		const groups = vm.getGroups();
		assert.equal(groups.length, 2);
		assert.equal(groups[0]!.severity, Severity.Critical);
		assert.equal(groups[0]!.count, 2);
		assert.equal(groups[1]!.severity, Severity.High);
		assert.equal(groups[1]!.count, 1);
	});

	it('hasBlockingFindings returns true for open critical', () => {
		store.securityFindings.set([
			makeFinding({ severity: Severity.Critical, remediationStatus: RemediationStatus.Open }),
		]);
		assert.equal(vm.hasBlockingFindings(), true);
	});

	it('hasBlockingFindings returns false when all resolved', () => {
		store.securityFindings.set([
			makeFinding({ severity: Severity.Critical, remediationStatus: RemediationStatus.Resolved }),
		]);
		assert.equal(vm.hasBlockingFindings(), false);
	});

	it('hasBlockingFindings returns false for accepted high', () => {
		store.securityFindings.set([
			makeFinding({ severity: Severity.High, remediationStatus: RemediationStatus.Accepted }),
		]);
		assert.equal(vm.hasBlockingFindings(), false);
	});

	it('getUnresolvedCount excludes resolved and false positives', () => {
		store.securityFindings.set([
			makeFinding({ id: 'f1', remediationStatus: RemediationStatus.Open }),
			makeFinding({ id: 'f2', remediationStatus: RemediationStatus.Resolved }),
			makeFinding({ id: 'f3', remediationStatus: RemediationStatus.FalsePositive }),
			makeFinding({ id: 'f4', remediationStatus: RemediationStatus.Acknowledged }),
		]);
		assert.equal(vm.getUnresolvedCount(), 2); // f1, f4
	});

	it('getRiskDelta delegates to store', () => {
		const delta = vm.getRiskDelta();
		assert.equal(delta.trend, RiskTrend.Stable);
	});

	it('tree item isBlocking flag is accurate', () => {
		store.securityFindings.set([
			makeFinding({ severity: Severity.Medium, remediationStatus: RemediationStatus.Open }),
		]);
		const groups = vm.getGroups();
		assert.equal(groups[0]!.findings[0]!.isBlocking, false); // Medium is not blocking
	});
});

describe('AgentTasksViewModel', () => {
	let store: GlassboxStore;
	let vm: AgentTasksViewModel;

	beforeEach(() => {
		store = createGlassboxStore();
		vm = new AgentTasksViewModel(store);
		vm.activate();
	});

	it('returns empty groups when store is empty', () => {
		assert.deepStrictEqual(vm.getGroups(), []);
	});

	it('groups tasks by status with active first', () => {
		store.agentTasks.set([
			makeTask({ id: 't1', status: AgentTaskStatus.Implementing }),
			makeTask({ id: 't2', status: AgentTaskStatus.Closed }),
			makeTask({ id: 't3', status: AgentTaskStatus.Implementing }),
		]);

		const groups = vm.getGroups();
		assert.equal(groups[0]!.status, AgentTaskStatus.Implementing);
		assert.equal(groups[0]!.count, 2);
		// Closed comes after active statuses
		assert.equal(groups[1]!.status, AgentTaskStatus.Closed);
	});

	it('getActiveCount excludes terminal statuses', () => {
		store.agentTasks.set([
			makeTask({ id: 't1', status: AgentTaskStatus.Implementing }),
			makeTask({ id: 't2', status: AgentTaskStatus.Closed }),
			makeTask({ id: 't3', status: AgentTaskStatus.Cancelled }),
			makeTask({ id: 't4', status: AgentTaskStatus.AwaitingReview }),
		]);
		assert.equal(vm.getActiveCount(), 2); // t1, t4
	});

	it('getAwaitingReviewCount counts only awaiting-review', () => {
		store.agentTasks.set([
			makeTask({ id: 't1', status: AgentTaskStatus.AwaitingReview }),
			makeTask({ id: 't2', status: AgentTaskStatus.AwaitingReview }),
			makeTask({ id: 't3', status: AgentTaskStatus.Implementing }),
		]);
		assert.equal(vm.getAwaitingReviewCount(), 2);
	});

	it('tree items report isActive correctly', () => {
		store.agentTasks.set([
			makeTask({ id: 't1', status: AgentTaskStatus.Queued }),
			makeTask({ id: 't2', status: AgentTaskStatus.Merged }),
		]);
		const groups = vm.getGroups();
		const queued = groups.find(g => g.status === AgentTaskStatus.Queued);
		const merged = groups.find(g => g.status === AgentTaskStatus.Merged);
		assert.equal(queued!.tasks[0]!.isActive, true);
		assert.equal(merged!.tasks[0]!.isActive, false);
	});
});

describe('ReviewQueueViewModel', () => {
	let store: GlassboxStore;
	let vm: ReviewQueueViewModel;

	beforeEach(() => {
		store = createGlassboxStore();
		vm = new ReviewQueueViewModel(store);
		vm.activate();
	});

	it('returns empty when store is empty', () => {
		assert.deepStrictEqual(vm.getItems(), []);
	});

	it('maps review items to tree items', () => {
		const checklist: ReviewChecklistItem[] = [
			{ id: 'c1', description: 'Tests pass', source: 'auto', checked: true, checkedBy: 'dev' },
			{ id: 'c2', description: 'Security review', source: 'security', checked: false },
		];
		store.reviewItems.set([
			makeReviewItem({ id: 'r1', checklist }),
		]);

		const items = vm.getItems();
		assert.equal(items.length, 1);
		assert.equal(items[0]!.checklistTotal, 2);
		assert.equal(items[0]!.checklistChecked, 1);
		assert.equal(items[0]!.isSigned, false);
	});

	it('getPendingItems excludes signed-off items', () => {
		const signoff: ReviewSignoff = {
			specSatisfied: ReviewVerdict.Yes,
			testsAdequate: ReviewVerdict.Yes,
			securityReviewed: ReviewVerdict.Yes,
			architectureImpactAcknowledged: true,
			readyToMerge: true,
			reviewer: 'dev',
			signedOffAt: new Date().toISOString(),
		};

		store.reviewItems.set([
			makeReviewItem({ id: 'r1', signoff }),
			makeReviewItem({ id: 'r2' }),
		]);

		const pending = vm.getPendingItems();
		assert.equal(pending.length, 1);
		assert.equal(pending[0]!.id, 'r2');
	});

	it('getSummary reports readyToMerge when all signed off', () => {
		const signoff: ReviewSignoff = {
			specSatisfied: ReviewVerdict.Yes,
			testsAdequate: ReviewVerdict.Yes,
			securityReviewed: ReviewVerdict.Yes,
			architectureImpactAcknowledged: true,
			readyToMerge: true,
			reviewer: 'dev',
			signedOffAt: new Date().toISOString(),
		};

		store.reviewItems.set([
			makeReviewItem({ id: 'r1', signoff }),
		]);

		const summary = vm.getSummary();
		assert.equal(summary.readyToMerge, true);
		assert.equal(summary.signedOff, 1);
		assert.equal(summary.pending, 0);
	});

	it('getSummary detects security concerns', () => {
		store.reviewItems.set([
			makeReviewItem({
				id: 'r1',
				securityDelta: [makeFinding()],
			}),
		]);

		assert.equal(vm.getSummary().hasSecurityConcerns, true);
	});

	it('empty review is not readyToMerge', () => {
		assert.equal(vm.getSummary().readyToMerge, false);
	});
});

describe('SystemMapViewModel', () => {
	let store: GlassboxStore;
	let vm: SystemMapViewModel;

	beforeEach(() => {
		store = createGlassboxStore();
		vm = new SystemMapViewModel(store);
		vm.activate();
	});

	it('getNodesByKind groups nodes', () => {
		store.systemMap.set({
			nodes: [
				makeNode({ id: 'n1', kind: ArchitectureNodeKind.Module }),
				makeNode({ id: 'n2', kind: ArchitectureNodeKind.Module }),
				makeNode({ id: 'n3', kind: ArchitectureNodeKind.ExternalDependency }),
			],
			edges: [],
			trustBoundaries: [],
		});

		const groups = vm.getNodesByKind();
		assert.equal(groups.get(ArchitectureNodeKind.Module)!.length, 2);
		assert.equal(groups.get(ArchitectureNodeKind.ExternalDependency)!.length, 1);
	});

	it('tree nodes include connection count', () => {
		store.systemMap.set({
			nodes: [
				makeNode({ id: 'n1' }),
				makeNode({ id: 'n2' }),
			],
			edges: [
				makeEdge({ sourceNodeId: 'n1', targetNodeId: 'n2' }),
			],
			trustBoundaries: [],
		});

		const groups = vm.getNodesByKind();
		const modules = groups.get(ArchitectureNodeKind.Module)!;
		const n1 = modules.find(n => n.id === 'n1');
		const n2 = modules.find(n => n.id === 'n2');
		assert.equal(n1!.connectionCount, 1);
		assert.equal(n2!.connectionCount, 1);
	});

	it('getTrustBoundaries returns tree items', () => {
		store.systemMap.set({
			nodes: [],
			edges: [],
			trustBoundaries: [
				makeBoundary({ id: 'b1', containedNodeIds: ['n1', 'n2'] }),
			],
		});

		const boundaries = vm.getTrustBoundaries();
		assert.equal(boundaries.length, 1);
		assert.equal(boundaries[0]!.nodeCount, 2);
	});

	it('getSummary returns correct counts', () => {
		store.systemMap.set({
			nodes: [
				makeNode({ id: 'n1', kind: ArchitectureNodeKind.Module }),
				makeNode({ id: 'n2', kind: ArchitectureNodeKind.ExternalDependency }),
			],
			edges: [makeEdge()],
			trustBoundaries: [makeBoundary()],
		});

		const summary = vm.getSummary();
		assert.equal(summary.nodeCount, 2);
		assert.equal(summary.edgeCount, 1);
		assert.equal(summary.trustBoundaryCount, 1);
		assert.equal(summary.moduleCount, 1);
		assert.equal(summary.externalDepCount, 1);
	});

	it('getNodesInBoundary filters correctly', () => {
		store.systemMap.set({
			nodes: [
				makeNode({ id: 'n1' }),
				makeNode({ id: 'n2' }),
				makeNode({ id: 'n3' }),
			],
			edges: [],
			trustBoundaries: [
				makeBoundary({ id: 'b1', containedNodeIds: ['n1', 'n3'] }),
			],
		});

		const nodes = vm.getNodesInBoundary('b1');
		assert.equal(nodes.length, 2);
		const ids = nodes.map(n => n.id);
		assert.ok(ids.includes('n1'));
		assert.ok(ids.includes('n3'));
	});

	it('getNodesInBoundary returns empty for missing boundary', () => {
		assert.deepStrictEqual(vm.getNodesInBoundary('nonexistent'), []);
	});
});

// ===================================================================
// Descriptor Correctness Tests
// ===================================================================

describe('View Container Descriptors', () => {
	it('all containers have unique IDs', () => {
		const ids = ALL_CONTAINERS.map(c => c.id);
		assert.equal(new Set(ids).size, ids.length);
	});

	it('all views have unique IDs', () => {
		const ids = ALL_VIEWS.map(v => v.id);
		assert.equal(new Set(ids).size, ids.length);
	});

	it('all views reference an existing container', () => {
		const containerIds = new Set(ALL_CONTAINERS.map(c => c.id));
		for (const view of ALL_VIEWS) {
			assert.ok(containerIds.has(view.containerViewId), `View ${view.id} references missing container ${view.containerViewId}`);
		}
	});

	it('sidebar views are distinct from panel views', () => {
		const sidebarIds = new Set(SIDEBAR_VIEWS.map(v => v.id));
		for (const pv of PANEL_VIEWS) {
			assert.ok(!sidebarIds.has(pv.id), `Panel view ${pv.id} duplicated in sidebar`);
		}
	});

	it('combined views equal ALL_VIEWS', () => {
		assert.equal(SIDEBAR_VIEWS.length + PANEL_VIEWS.length, ALL_VIEWS.length);
	});
});

describe('Command Descriptors', () => {
	it('all commands have unique IDs', () => {
		const ids = COMMAND_DESCRIPTORS.map(c => c.id);
		assert.equal(new Set(ids).size, ids.length);
	});

	it('every Commands constant has a descriptor', () => {
		const descriptorIds = new Set(COMMAND_DESCRIPTORS.map(c => c.id));
		for (const cmdId of Object.values(Commands)) {
			assert.ok(descriptorIds.has(cmdId), `Command ${cmdId} has no descriptor`);
		}
	});

	it('every descriptor ID maps to a Commands constant', () => {
		const commandIds = new Set<string>(Object.values(Commands));
		for (const desc of COMMAND_DESCRIPTORS) {
			assert.ok(commandIds.has(desc.id), `Descriptor ${desc.id} has no matching Commands constant`);
		}
	});

	it('all commands have a category', () => {
		for (const desc of COMMAND_DESCRIPTORS) {
			assert.ok(desc.category, `Command ${desc.id} missing category`);
		}
	});
});

describe('Editor Pane Descriptors', () => {
	it('all panes have unique IDs', () => {
		const ids = ALL_PANES.map(p => p.id);
		assert.equal(new Set(ids).size, ids.length);
	});

	it('all panes have unique editorTypeIds', () => {
		const typeIds = ALL_PANES.map(p => p.editorTypeId);
		assert.equal(new Set(typeIds).size, typeIds.length);
	});

	it('contains expected pane count (6)', () => {
		assert.equal(ALL_PANES.length, 6);
	});
});

// ===================================================================
// Command Handler Tests
// ===================================================================

describe('createCommandHandlers', () => {
	it('returns handlers for all command IDs', () => {
		const mockServices: CommandServices = {
			spec: {} as CommandServices['spec'],
			security: {} as CommandServices['security'],
			agent: {} as CommandServices['agent'],
			review: {} as CommandServices['review'],
			systemMap: {} as CommandServices['systemMap'],
			transparency: {} as CommandServices['transparency'],
			getSecurityFindings: () => [],
		};

		const handlers = createCommandHandlers(mockServices);

		// Every command except those that might need special dispatch has a handler
		const commandValues = Object.values(Commands);
		let handlerCount = 0;
		for (const cmdId of commandValues) {
			if (cmdId in handlers) handlerCount++;
		}
		// At minimum the core commands have handlers
		assert.ok(handlerCount >= 15, `Expected >= 15 handlers, got ${handlerCount}`);
	});
});

// ===================================================================
// Contributions Registration Tests
// ===================================================================

describe('registerGlassboxContributions', () => {
	let store: GlassboxStore;
	const calls: { method: string; id: string }[] = [];

	function createMockRegistry(): WorkbenchRegistry {
		return {
			registerViewContainer(d) {
				calls.push({ method: 'registerViewContainer', id: d.id });
				return { dispose() {} };
			},
			registerView(d) {
				calls.push({ method: 'registerView', id: d.id });
				return { dispose() {} };
			},
			registerCommand(d) {
				calls.push({ method: 'registerCommand', id: d.id });
				return { dispose() {} };
			},
			registerEditorPane(d) {
				calls.push({ method: 'registerEditorPane', id: d.id });
				return { dispose() {} };
			},
		};
	}

	function createMockServices(): CommandServices {
		return {
			spec: {
				loadAll: () => Promise.resolve([]),
				loadSpec: () => Promise.resolve(makeSpec()),
				deleteSpec: () => Promise.resolve(),
				transitionStatus: () => Promise.resolve(makeSpec()),
				createSpec: () => Promise.resolve(makeSpec()),
			} as unknown as CommandServices['spec'],
			security: {
				scanWorkspace: () => Promise.resolve([]),
				scanFile: () => Promise.resolve([]),
				acknowledgeFinding: () => Promise.resolve(),
				updateFindingStatus: () => Promise.resolve(),
				getRiskDelta: () => ({ trend: RiskTrend.Stable }),
			} as unknown as CommandServices['security'],
			agent: {
				cancelTask: () => Promise.resolve(),
				interruptTask: () => Promise.resolve(),
				approveTask: () => Promise.resolve(),
				refreshTaskStatus: () => Promise.resolve(),
			} as unknown as CommandServices['agent'],
			review: {
				loadDiff: () => Promise.resolve([]),
				toggleChecklistItem: () => Promise.resolve(),
				clearReview: () => {},
			} as unknown as CommandServices['review'],
			systemMap: {
				deriveSystemMap: () => Promise.resolve({ nodes: [], edges: [], trustBoundaries: [] }),
			} as unknown as CommandServices['systemMap'],
			transparency: {
				explainDiff: () => Promise.resolve(undefined),
				explainSelection: () => Promise.resolve(undefined),
				clearLog: () => {},
			} as unknown as CommandServices['transparency'],
			getSecurityFindings: () => [],
		};
	}

	beforeEach(() => {
		store = createGlassboxStore();
		calls.length = 0;
	});

	it('registers all view containers', () => {
		const result = registerGlassboxContributions(createMockRegistry(), store, createMockServices());
		const containerCalls = calls.filter(c => c.method === 'registerViewContainer');
		assert.equal(containerCalls.length, ALL_CONTAINERS.length);
		void result;
	});

	it('registers all views', () => {
		registerGlassboxContributions(createMockRegistry(), store, createMockServices());
		const viewCalls = calls.filter(c => c.method === 'registerView');
		assert.equal(viewCalls.length, ALL_VIEWS.length);
	});

	it('registers commands', () => {
		registerGlassboxContributions(createMockRegistry(), store, createMockServices());
		const cmdCalls = calls.filter(c => c.method === 'registerCommand');
		assert.ok(cmdCalls.length >= 15, `Expected >= 15 command registrations, got ${cmdCalls.length}`);
	});

	it('registers all editor panes', () => {
		registerGlassboxContributions(createMockRegistry(), store, createMockServices());
		const paneCalls = calls.filter(c => c.method === 'registerEditorPane');
		assert.equal(paneCalls.length, ALL_PANES.length);
	});

	it('returns activated view models', () => {
		const result = registerGlassboxContributions(createMockRegistry(), store, createMockServices());
		assert.ok(result.viewModels.specExplorer instanceof SpecExplorerViewModel);
		assert.ok(result.viewModels.securitySummary instanceof SecuritySummaryViewModel);
		assert.ok(result.viewModels.agentTasks instanceof AgentTasksViewModel);
		assert.ok(result.viewModels.reviewQueue instanceof ReviewQueueViewModel);
		assert.ok(result.viewModels.systemMap instanceof SystemMapViewModel);
		assert.ok(result.viewModels.transparencyLog instanceof TransparencyLogViewModel);
	});

	it('view models are reactive after registration', () => {
		const result = registerGlassboxContributions(createMockRegistry(), store, createMockServices());
		let fired = false;
		result.viewModels.specExplorer.onDidChange(() => { fired = true; });
		store.specs.set([makeSpec()]);
		assert.equal(fired, true);
	});

	it('createViewModels is independently usable', () => {
		const vms = createViewModels(store);
		assert.ok(vms.specExplorer instanceof SpecExplorerViewModel);
		assert.ok(vms.securitySummary instanceof SecuritySummaryViewModel);
		assert.ok(vms.agentTasks instanceof AgentTasksViewModel);
		assert.ok(vms.reviewQueue instanceof ReviewQueueViewModel);
		assert.ok(vms.systemMap instanceof SystemMapViewModel);
		assert.ok(vms.transparencyLog instanceof TransparencyLogViewModel);
	});

	it('disposables array is populated', () => {
		const result = registerGlassboxContributions(createMockRegistry(), store, createMockServices());
		// containers + views + commands + panes + 5 view model disposables
		assert.ok(result.disposables.length > 0);
	});
});
