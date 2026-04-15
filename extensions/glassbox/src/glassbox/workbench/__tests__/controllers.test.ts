// ---------------------------------------------------------------------------
// Webview Controller Tests
// ---------------------------------------------------------------------------
// Tests for the abstract WebviewController base and all 6 concrete surface
// controllers. Validates: resolveWebviewView lifecycle, message dispatch,
// state push via postMessage, dispose cleanup.
// ---------------------------------------------------------------------------

import { strict as assert } from 'node:assert';
import { describe, it, beforeEach } from 'node:test';

import type { Disposable, WebviewView, WebviewViewResolveContext, CancellationToken } from '../vscodeTypes.ts';
import { WebviewController, generateNonce } from '../controllers/webviewController.ts';
import { SecurityDashboardController } from '../controllers/securityDashboardController.ts';
import { SpecEditorController } from '../controllers/specEditorController.ts';
import { SystemMapController } from '../controllers/systemMapController.ts';
import { ReviewDeskController } from '../controllers/reviewDeskController.ts';
import { AgentQueueController } from '../controllers/agentQueueController.ts';
import { TransparencyPanelController } from '../controllers/transparencyPanelController.ts';
import { createGlassboxStore, type GlassboxStore } from '../../state/store.ts';
import type { SecurityService } from '../../services/securityService.ts';
import type { SpecService } from '../../services/specService.ts';
import type { SystemMapService } from '../../services/systemMapService.ts';
import type { ReviewService } from '../../services/reviewService.ts';
import type { AgentService } from '../../services/agentService.ts';
import type { TransparencyService } from '../../services/transparencyService.ts';
import {
	SpecStatus,
	SpecType,
	Severity,
	SecurityCategory,
	RemediationStatus,
	AgentTaskStatus,
	AgentTaskPriority,
	ArchitectureNodeKind,
	ArchitectureEdgeKind,
	type Spec,
	type SecurityFinding,
	type AgentTask,
	type SystemMap,
	type ReviewItem,
} from '../../domain/models.ts';

// ===== Mock Helpers =====

/** Messages posted to the webview via postMessage. */
type PostedMessage = unknown;

interface MockWebviewView {
	webview: {
		html: string;
		options: Record<string, unknown>;
		cspSource: string;
		postMessage: (msg: unknown) => Promise<boolean>;
		onDidReceiveMessage: (listener: (e: unknown) => void) => Disposable;
	};
	viewType: string;
	visible: boolean;
	onDidDispose: (listener: () => void) => Disposable;
	onDidChangeVisibility: (listener: () => void) => Disposable;
	title?: string;
	description?: string;
	show: () => void;
}

function createMockWebviewView(): {
	view: MockWebviewView;
	posted: PostedMessage[];
	fireMessage: (msg: unknown) => void;
	fireDispose: () => void;
} {
	const posted: PostedMessage[] = [];
	let messageListener: ((e: unknown) => void) | null = null;
	let disposeListener: (() => void) | null = null;

	const view: MockWebviewView = {
		webview: {
			html: '',
			options: {},
			cspSource: 'https://test.csp',
			postMessage: async (msg: unknown) => {
				posted.push(msg);
				return true;
			},
			onDidReceiveMessage: (listener: (e: unknown) => void) => {
				messageListener = listener;
				return { dispose: () => { messageListener = null; } };
			},
		},
		viewType: 'glassbox.test',
		visible: true,
		onDidDispose: (listener: () => void) => {
			disposeListener = listener;
			return { dispose: () => { disposeListener = null; } };
		},
		onDidChangeVisibility: (_listener: () => void) => {
			return { dispose: () => {} };
		},
		show: () => {},
	};

	return {
		view,
		posted,
		fireMessage: (msg: unknown) => messageListener?.(msg),
		fireDispose: () => disposeListener?.(),
	};
}

const mockContext: WebviewViewResolveContext = { state: undefined };
const mockToken: CancellationToken = {
	isCancellationRequested: false,
	onCancellationRequested: () => ({ dispose: () => {} }),
};

function resolve(ctrl: WebviewController, mock: ReturnType<typeof createMockWebviewView>): void {
	ctrl.resolveWebviewView(mock.view as unknown as WebviewView, mockContext, mockToken);
}

function stubSecurityService(): SecurityService {
	return {
		scan: async () => [],
		scanFile: async () => [],
		clearFindings: () => {},
		getProviders: () => [],
	} as unknown as SecurityService;
}

function stubSpecService(): SpecService {
	return {
		getSpec: () => undefined,
		saveSpec: async () => {},
		createSpec: async () => ({} as Spec),
		deleteSpec: async () => {},
		transitionStatus: async () => {},
	} as unknown as SpecService;
}

function stubSystemMapService(): SystemMapService {
	return {
		deriveMap: async () => ({
			nodes: [],
			edges: [],
			trustBoundaries: [],
		}) as SystemMap,
		getDependencyImpact: async () => ({}),
	} as unknown as SystemMapService;
}

function stubReviewService(): ReviewService {
	return {
		loadDiff: async () => ({
			id: 'diff-1',
			filePath: 'test.ts',
			lineRange: { start: 1, end: 10 },
			changeType: 'added' as const,
			securityDelta: [],
			testsAffected: [],
			openQuestions: [],
			checklist: [],
		}) as ReviewItem,
		clearQueue: () => {},
	} as unknown as ReviewService;
}

function stubAgentService(): AgentService {
	return {
		dispatchTask: async (task: AgentTask) => task,
		cancelTask: async () => {},
		interruptTask: async () => {},
		approveTask: async () => {},
		getTask: () => undefined,
	} as unknown as AgentService;
}

function stubTransparencyService(): TransparencyService {
	return {
		explainDiff: async () => ({
			id: 'entry-1',
			kind: 'diff-explanation',
			summary: 'Test',
			timestamp: new Date().toISOString(),
		}),
		explainSelection: async () => ({
			id: 'entry-2',
			kind: 'selection-explanation',
			summary: 'Test',
			timestamp: new Date().toISOString(),
		}),
		clearLog: () => {},
	} as unknown as TransparencyService;
}

function makeFinding(overrides: Partial<SecurityFinding> = {}): SecurityFinding {
	return {
		id: 'finding-1',
		severity: Severity.High,
		confidence: 'high' as const,
		exploitability: 'high' as const,
		blastRadius: 'wide' as const,
		category: SecurityCategory.Injection,
		source: 'test-scanner',
		affectedFiles: ['src/app.ts'],
		affectedFunctions: [],
		introducedInCurrentBranch: true,
		aiGeneratedRelated: false,
		remediationStatus: RemediationStatus.Open,
		description: 'Test finding',
		verified: false,
		createdAt: new Date().toISOString(),
		updatedAt: new Date().toISOString(),
		...overrides,
	};
}

function makeSpec(overrides: Partial<Spec> = {}): Spec {
	return {
		id: 'spec-1',
		title: 'Test Spec',
		status: SpecStatus.Draft,
		type: SpecType.Feature,
		description: 'A test spec',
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

// ===== Test: generateNonce =====

describe('generateNonce', () => {
	it('produces a 32-character alphanumeric string', () => {
		const nonce = generateNonce();
		assert.equal(nonce.length, 32);
		assert.match(nonce, /^[A-Za-z0-9]+$/);
	});

	it('generates different nonces on successive calls', () => {
		const a = generateNonce();
		const b = generateNonce();
		assert.notEqual(a, b);
	});
});

// ===== Test: WebviewController base =====

describe('WebviewController', () => {
	class TestController extends WebviewController {
		public readyCalled = false;
		public lastMessage: unknown = null;
		public htmlCalled = false;

		protected getHtml(nonce: string): string {
			this.htmlCalled = true;
			return `<html nonce="${nonce}"></html>`;
		}

		protected onMessage(msg: unknown): void {
			this.lastMessage = msg;
		}

		protected onReady(): void {
			this.readyCalled = true;
		}

		// Expose for testing
		public sendMessage(msg: unknown): Promise<boolean> {
			return this.postMessage(msg);
		}

		public getIsVisible(): boolean {
			return this.isVisible;
		}
	}

	let ctrl: TestController;
	let mock: ReturnType<typeof createMockWebviewView>;

	beforeEach(() => {
		ctrl = new TestController();
		mock = createMockWebviewView();
	});

	it('resolveWebviewView sets html on the webview', () => {
		resolve(ctrl, mock);
		assert.equal(ctrl.htmlCalled, true);
		assert.ok(mock.view.webview.html.includes('<html'));
	});

	it('dispatches ready message to onReady', () => {
		resolve(ctrl, mock);
		mock.fireMessage({ type: 'ready' });
		assert.equal(ctrl.readyCalled, true);
	});

	it('dispatches non-ready messages to onMessage', () => {
		resolve(ctrl, mock);
		mock.fireMessage({ type: 'custom', data: 42 });
		assert.deepEqual(ctrl.lastMessage, { type: 'custom', data: 42 });
		assert.equal(ctrl.readyCalled, false);
	});

	it('postMessage returns false when no view', async () => {
		const result = await ctrl.sendMessage({ type: 'test' });
		assert.equal(result, false);
	});

	it('postMessage sends to webview after resolve', async () => {
		resolve(ctrl, mock);
		await ctrl.sendMessage({ type: 'hello' });
		assert.equal(mock.posted.length, 1);
		assert.deepEqual(mock.posted[0], { type: 'hello' });
	});

	it('isVisible reflects view state', () => {
		assert.equal(ctrl.getIsVisible(), false);
		resolve(ctrl, mock);
		assert.equal(ctrl.getIsVisible(), true);
	});

	it('dispose clears all disposables and nullifies view', () => {
		resolve(ctrl, mock);
		assert.equal(ctrl.getIsVisible(), true);
		ctrl.dispose();
		assert.equal(ctrl.getIsVisible(), false);
	});

	it('onDidDispose from webview nullifies the view reference', () => {
		resolve(ctrl, mock);
		assert.equal(ctrl.getIsVisible(), true);
		mock.fireDispose();
		assert.equal(ctrl.getIsVisible(), false);
	});
});

// ===== Test: SecurityDashboardController =====

describe('SecurityDashboardController', () => {
	let store: GlassboxStore;
	let ctrl: SecurityDashboardController;
	let mock: ReturnType<typeof createMockWebviewView>;

	beforeEach(() => {
		store = createGlassboxStore();
		ctrl = new SecurityDashboardController(stubSecurityService(), store);
		mock = createMockWebviewView();
	});

	it('pushes state on ready', () => {
		resolve(ctrl, mock);
		mock.fireMessage({ type: 'ready' });
		assert.ok(mock.posted.length > 0);
		const msg = mock.posted[0] as { type: string };
		assert.equal(msg.type, 'dashboardState');
	});

	it('reflects findings in pushed state', () => {
		store.securityFindings.set([makeFinding()]);
		resolve(ctrl, mock);
		mock.fireMessage({ type: 'ready' });
		const msg = mock.posted[0] as { type: string; unresolvedCount: number };
		assert.equal(msg.type, 'dashboardState');
		assert.ok(msg.unresolvedCount >= 1);
	});

	it('disposes cleanly', () => {
		resolve(ctrl, mock);
		mock.fireMessage({ type: 'ready' });
		ctrl.dispose();
		// Should not throw
	});
});

// ===== Test: SpecEditorController =====

describe('SpecEditorController', () => {
	let store: GlassboxStore;
	let ctrl: SpecEditorController;
	let mock: ReturnType<typeof createMockWebviewView>;

	beforeEach(() => {
		store = createGlassboxStore();
		ctrl = new SpecEditorController(stubSpecService(), store);
		mock = createMockWebviewView();
	});

	it('does not push state on ready when no current spec', () => {
		resolve(ctrl, mock);
		mock.fireMessage({ type: 'ready' });
		assert.equal(mock.posted.length, 0, 'no messages when spec is null');
	});

	it('sends loadSpec when a spec is set before ready', () => {
		const spec = makeSpec();
		store.currentSpec.set(spec);
		resolve(ctrl, mock);
		mock.fireMessage({ type: 'ready' });
		const loadMsg = mock.posted.find(
			(m) => (m as { type: string }).type === 'loadSpec',
		) as { type: string; spec: Spec } | undefined;
		assert.ok(loadMsg, 'should have posted loadSpec');
		assert.equal(loadMsg!.spec.id, 'spec-1');
	});

	it('disposes cleanly', () => {
		resolve(ctrl, mock);
		mock.fireMessage({ type: 'ready' });
		ctrl.dispose();
	});
});

// ===== Test: SystemMapController =====

describe('SystemMapController', () => {
	let store: GlassboxStore;
	let ctrl: SystemMapController;
	let mock: ReturnType<typeof createMockWebviewView>;

	beforeEach(() => {
		store = createGlassboxStore();
		ctrl = new SystemMapController(stubSystemMapService(), store);
		mock = createMockWebviewView();
	});

	it('pushes empty mapState on ready', () => {
		resolve(ctrl, mock);
		mock.fireMessage({ type: 'ready' });
		assert.ok(mock.posted.length > 0);
		const msg = mock.posted[0] as { type: string };
		assert.equal(msg.type, 'mapState');
	});

	it('pushes updated state when system map changes', () => {
		const map: SystemMap = {
			nodes: [{
				id: 'n1',
				kind: ArchitectureNodeKind.Module,
				label: 'test',
				metadata: {},
			}],
			edges: [{
				id: 'e1',
				sourceNodeId: 'n1',
				targetNodeId: 'n1',
				kind: ArchitectureEdgeKind.Import,
				metadata: {},
			}],
			trustBoundaries: [],
		};
		store.systemMap.set(map);
		resolve(ctrl, mock);
		mock.fireMessage({ type: 'ready' });
		const msg = mock.posted[0] as { type: string; nodes: unknown[] };
		assert.equal(msg.type, 'mapState');
		assert.equal(msg.nodes.length, 1);
	});

	it('disposes cleanly', () => {
		resolve(ctrl, mock);
		mock.fireMessage({ type: 'ready' });
		ctrl.dispose();
	});
});

// ===== Test: ReviewDeskController =====

describe('ReviewDeskController', () => {
	let store: GlassboxStore;
	let ctrl: ReviewDeskController;
	let mock: ReturnType<typeof createMockWebviewView>;

	beforeEach(() => {
		store = createGlassboxStore();
		ctrl = new ReviewDeskController(stubReviewService(), store);
		mock = createMockWebviewView();
	});

	it('pushes reviewState on ready', () => {
		resolve(ctrl, mock);
		mock.fireMessage({ type: 'ready' });
		assert.ok(mock.posted.length > 0);
		const msg = mock.posted[0] as { type: string };
		assert.equal(msg.type, 'reviewState');
	});

	it('disposes cleanly', () => {
		resolve(ctrl, mock);
		mock.fireMessage({ type: 'ready' });
		ctrl.dispose();
	});
});

// ===== Test: AgentQueueController =====

describe('AgentQueueController', () => {
	let store: GlassboxStore;
	let ctrl: AgentQueueController;
	let mock: ReturnType<typeof createMockWebviewView>;

	beforeEach(() => {
		store = createGlassboxStore();
		ctrl = new AgentQueueController(stubAgentService(), store);
		mock = createMockWebviewView();
	});

	it('pushes queueState on ready', () => {
		resolve(ctrl, mock);
		mock.fireMessage({ type: 'ready' });
		assert.ok(mock.posted.length > 0);
		const msg = mock.posted[0] as { type: string };
		assert.equal(msg.type, 'queueState');
	});

	it('pushes state reflecting tasks in store', () => {
		const task: AgentTask = {
			id: 'task-1',
			title: 'Test Task',
			description: 'test',
			priority: AgentTaskPriority.Medium,
			status: AgentTaskStatus.Queued,
			createdAt: new Date().toISOString(),
			createdBy: 'tester',
			constraints: [],
			expectedOutputs: [],
			securityChecklist: [],
			verificationChecklist: [],
			agentLog: [],
		};
		store.agentTasks.set([task]);
		resolve(ctrl, mock);
		mock.fireMessage({ type: 'ready' });
		const msg = mock.posted[0] as { type: string; activeCount: number };
		assert.equal(msg.type, 'queueState');
	});

	it('disposes cleanly', () => {
		resolve(ctrl, mock);
		mock.fireMessage({ type: 'ready' });
		ctrl.dispose();
	});
});

// ===== Test: TransparencyPanelController =====

describe('TransparencyPanelController', () => {
	let store: GlassboxStore;
	let ctrl: TransparencyPanelController;
	let mock: ReturnType<typeof createMockWebviewView>;

	beforeEach(() => {
		store = createGlassboxStore();
		ctrl = new TransparencyPanelController(stubTransparencyService(), store);
		mock = createMockWebviewView();
	});

	it('pushes panelState on ready', () => {
		resolve(ctrl, mock);
		mock.fireMessage({ type: 'ready' });
		assert.ok(mock.posted.length > 0);
		const msg = mock.posted[0] as { type: string };
		assert.equal(msg.type, 'panelState');
	});

	it('disposes cleanly', () => {
		resolve(ctrl, mock);
		mock.fireMessage({ type: 'ready' });
		ctrl.dispose();
	});
});

// ===== Test: Barrel Export =====

describe('controllers barrel export', () => {
	it('re-exports all controllers and generateNonce', async () => {
		const mod = await import('../controllers/index.ts');
		assert.ok(mod.WebviewController);
		assert.ok(mod.generateNonce);
		assert.ok(mod.SecurityDashboardController);
		assert.ok(mod.SpecEditorController);
		assert.ok(mod.SystemMapController);
		assert.ok(mod.ReviewDeskController);
		assert.ok(mod.AgentQueueController);
		assert.ok(mod.TransparencyPanelController);
	});
});
