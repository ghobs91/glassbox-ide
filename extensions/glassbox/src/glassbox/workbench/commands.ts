// ---------------------------------------------------------------------------
// Glassbox Command Definitions & Handlers
// ---------------------------------------------------------------------------
// All Glassbox command IDs live here as constants. Command handlers are
// pure functions that orchestrate services — they are testable without
// VS Code. The contributions module wires them to VS Code's command registry.
// ---------------------------------------------------------------------------

import type { CommandDescriptor } from './vscodeTypes.ts';
import type { SpecService } from '../services/specService.ts';
import type { SecurityService } from '../services/securityService.ts';
import type { AgentService } from '../services/agentService.ts';
import type { ReviewService } from '../services/reviewService.ts';
import type { SystemMapService } from '../services/systemMapService.ts';
import type { TransparencyService } from '../services/transparencyService.ts';
import type { AgentTask, ID, SecurityFinding } from '../domain/models.ts';
import { SpecStatus, AgentTaskStatus, RemediationStatus } from '../domain/models.ts';

// ===== Command ID Constants =====

export const Commands = {
	// Spec
	SPEC_CREATE: 'glassbox.spec.create',
	SPEC_OPEN: 'glassbox.spec.open',
	SPEC_DELETE: 'glassbox.spec.delete',
	SPEC_TRANSITION: 'glassbox.spec.transition',
	SPEC_REFRESH: 'glassbox.spec.refresh',

	// Security
	SECURITY_SCAN_WORKSPACE: 'glassbox.security.scanWorkspace',
	SECURITY_SCAN_FILE: 'glassbox.security.scanFile',
	SECURITY_ACKNOWLEDGE: 'glassbox.security.acknowledge',
	SECURITY_RESOLVE: 'glassbox.security.resolve',
	SECURITY_SET_BASELINE: 'glassbox.security.setBaseline',

	// Agent
	AGENT_DISPATCH: 'glassbox.agent.dispatch',
	AGENT_CANCEL: 'glassbox.agent.cancel',
	AGENT_INTERRUPT: 'glassbox.agent.interrupt',
	AGENT_APPROVE: 'glassbox.agent.approve',
	AGENT_REFRESH: 'glassbox.agent.refresh',

	// Review
	REVIEW_LOAD_DIFF: 'glassbox.review.loadDiff',
	REVIEW_TOGGLE_CHECK: 'glassbox.review.toggleCheck',
	REVIEW_SIGN_OFF: 'glassbox.review.signOff',
	REVIEW_CLEAR: 'glassbox.review.clear',

	// System Map
	SYSTEM_MAP_DERIVE: 'glassbox.systemMap.derive',
	SYSTEM_MAP_SHOW_IMPACT: 'glassbox.systemMap.showImpact',

	// Transparency
	TRANSPARENCY_EXPLAIN_DIFF: 'glassbox.transparency.explainDiff',
	TRANSPARENCY_EXPLAIN_SELECTION: 'glassbox.transparency.explainSelection',
	TRANSPARENCY_CLEAR: 'glassbox.transparency.clearLog',
} as const;

export type CommandId = (typeof Commands)[keyof typeof Commands];

// ===== Command Descriptors (for registration) =====

export const COMMAND_DESCRIPTORS: readonly CommandDescriptor[] = [
	// Spec
	{ id: Commands.SPEC_CREATE, title: 'Create Spec', category: 'Glassbox: Spec' },
	{ id: Commands.SPEC_OPEN, title: 'Open Spec', category: 'Glassbox: Spec' },
	{ id: Commands.SPEC_DELETE, title: 'Delete Spec', category: 'Glassbox: Spec' },
	{ id: Commands.SPEC_TRANSITION, title: 'Transition Spec Status', category: 'Glassbox: Spec' },
	{ id: Commands.SPEC_REFRESH, title: 'Refresh Specs', category: 'Glassbox: Spec' },
	// Security
	{ id: Commands.SECURITY_SCAN_WORKSPACE, title: 'Scan Workspace', category: 'Glassbox: Security', keybinding: 'ctrl+shift+s' },
	{ id: Commands.SECURITY_SCAN_FILE, title: 'Scan Current File', category: 'Glassbox: Security' },
	{ id: Commands.SECURITY_ACKNOWLEDGE, title: 'Acknowledge Finding', category: 'Glassbox: Security' },
	{ id: Commands.SECURITY_RESOLVE, title: 'Resolve Finding', category: 'Glassbox: Security' },
	{ id: Commands.SECURITY_SET_BASELINE, title: 'Set Security Baseline', category: 'Glassbox: Security' },
	// Agent
	{ id: Commands.AGENT_DISPATCH, title: 'Dispatch Task', category: 'Glassbox: Agent' },
	{ id: Commands.AGENT_CANCEL, title: 'Cancel Task', category: 'Glassbox: Agent' },
	{ id: Commands.AGENT_INTERRUPT, title: 'Interrupt Task', category: 'Glassbox: Agent' },
	{ id: Commands.AGENT_APPROVE, title: 'Approve Task', category: 'Glassbox: Agent' },
	{ id: Commands.AGENT_REFRESH, title: 'Refresh Task Status', category: 'Glassbox: Agent' },
	// Review
	{ id: Commands.REVIEW_LOAD_DIFF, title: 'Load Diff', category: 'Glassbox: Review' },
	{ id: Commands.REVIEW_TOGGLE_CHECK, title: 'Toggle Checklist Item', category: 'Glassbox: Review' },
	{ id: Commands.REVIEW_SIGN_OFF, title: 'Sign Off Review', category: 'Glassbox: Review' },
	{ id: Commands.REVIEW_CLEAR, title: 'Clear Review', category: 'Glassbox: Review' },
	// System Map
	{ id: Commands.SYSTEM_MAP_DERIVE, title: 'Derive System Map', category: 'Glassbox: Architecture', keybinding: 'ctrl+shift+m' },
	{ id: Commands.SYSTEM_MAP_SHOW_IMPACT, title: 'Show Dependency Impact', category: 'Glassbox: Architecture' },
	// Transparency
	{ id: Commands.TRANSPARENCY_EXPLAIN_DIFF, title: 'Explain Current Diff', category: 'Glassbox: Transparency' },
	{ id: Commands.TRANSPARENCY_EXPLAIN_SELECTION, title: 'Explain Selection', category: 'Glassbox: Transparency' },
	{ id: Commands.TRANSPARENCY_CLEAR, title: 'Clear Transparency Log', category: 'Glassbox: Transparency' },
];

// ===== Command Handler Context =====

export interface CommandServices {
	readonly spec: SpecService;
	readonly security: SecurityService;
	readonly agent: AgentService;
	readonly review: ReviewService;
	readonly systemMap: SystemMapService;
	readonly transparency: TransparencyService;
	readonly getSecurityFindings: () => SecurityFinding[];
}

// ===== Command Handlers =====
// Pure functions — no VS Code API dependency. Each returns a Promise so
// the caller (VS Code command palette) can await completion.

export function createCommandHandlers(ctx: CommandServices) {
	return {
		// --- Spec ---
		[Commands.SPEC_REFRESH]: () => ctx.spec.loadAll(),

		[Commands.SPEC_OPEN]: (specId: ID) => ctx.spec.loadSpec(specId),

		[Commands.SPEC_DELETE]: (specId: ID) => ctx.spec.deleteSpec(specId),

		[Commands.SPEC_TRANSITION]: (specId: ID, newStatus: SpecStatus) =>
			ctx.spec.transitionStatus(specId, newStatus),

		// --- Security ---
		[Commands.SECURITY_SCAN_WORKSPACE]: () => ctx.security.scanWorkspace(),

		[Commands.SECURITY_SCAN_FILE]: (filePath: string) =>
			ctx.security.scanFile(filePath),

		[Commands.SECURITY_ACKNOWLEDGE]: (findingId: ID, owner: string) =>
			ctx.security.acknowledgeFinding(findingId, owner),

		[Commands.SECURITY_RESOLVE]: (findingId: ID) =>
			ctx.security.updateFindingStatus(findingId, RemediationStatus.Resolved),

		[Commands.SECURITY_SET_BASELINE]: () => {
			ctx.security.setBaseline(ctx.getSecurityFindings());
		},

		// --- Agent ---
		[Commands.AGENT_DISPATCH]: (task: AgentTask) => ctx.agent.dispatchTask(task),

		[Commands.AGENT_CANCEL]: (taskId: ID) => ctx.agent.cancelTask(taskId),

		[Commands.AGENT_INTERRUPT]: (taskId: ID) => ctx.agent.interruptTask(taskId),

		[Commands.AGENT_APPROVE]: (taskId: ID) => {
			ctx.agent.approveTask(taskId);
		},

		[Commands.AGENT_REFRESH]: (taskId: ID) => ctx.agent.refreshTaskStatus(taskId),

		// --- Review ---
		[Commands.REVIEW_LOAD_DIFF]: (ref1?: string, ref2?: string) =>
			ctx.review.loadDiff(ref1, ref2),

		[Commands.REVIEW_TOGGLE_CHECK]: (reviewItemId: ID, checklistItemId: ID, checkedBy: string) =>
			ctx.review.toggleChecklistItem(reviewItemId, checklistItemId, checkedBy),

		[Commands.REVIEW_SIGN_OFF]: (reviewItemId: ID, signoff: import('../domain/models.ts').ReviewSignoff) =>
			ctx.review.signOff(reviewItemId, signoff),

		[Commands.REVIEW_CLEAR]: () => ctx.review.clearReview(),

		// --- System Map ---
		[Commands.SYSTEM_MAP_DERIVE]: (rootPath: string) =>
			ctx.systemMap.deriveSystemMap(rootPath),

		[Commands.SYSTEM_MAP_SHOW_IMPACT]: (changedFiles: string[]) =>
			ctx.systemMap.getDependencyImpact(changedFiles),

		// --- Transparency ---
		[Commands.TRANSPARENCY_EXPLAIN_DIFF]: (ref1?: string, ref2?: string) =>
			ctx.transparency.explainDiff(ref1, ref2),

		[Commands.TRANSPARENCY_EXPLAIN_SELECTION]: (
			filePath: string,
			lineRange: { start: number; end: number },
			code: string,
		) => ctx.transparency.explainSelection(filePath, lineRange, code),

		[Commands.TRANSPARENCY_CLEAR]: () => ctx.transparency.clearLog(),
	};
}

export type CommandHandlers = ReturnType<typeof createCommandHandlers>;
