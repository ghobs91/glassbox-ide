// ---------------------------------------------------------------------------
// Agent Task Detail Webview Message Protocol
// ---------------------------------------------------------------------------
// Typed messages exchanged between the extension host and the agent task
// detail editor pane. The host sends ToDetailMessage; the webview sends
// FromDetailMessage.
// ---------------------------------------------------------------------------

import type { AgentTask, ID } from '../../domain/models.ts';

// ---------------------------------------------------------------------------
// Host → Webview
// ---------------------------------------------------------------------------

export type ToTaskDetailMessage =
	| { readonly type: 'loadTask'; readonly task: AgentTask }
	| { readonly type: 'taskUpdated'; readonly task: AgentTask }
	| { readonly type: 'loading' }
	| { readonly type: 'unload' };

// ---------------------------------------------------------------------------
// Webview → Host
// ---------------------------------------------------------------------------

export type FromTaskDetailMessage =
	| { readonly type: 'approveTask'; readonly taskId: ID }
	| { readonly type: 'cancelTask'; readonly taskId: ID }
	| { readonly type: 'interruptTask'; readonly taskId: ID }
	| { readonly type: 'refreshTask'; readonly taskId: ID }
	| { readonly type: 'openFile'; readonly filePath: string }
	| { readonly type: 'openSpec'; readonly specId: ID }
	| { readonly type: 'toggleVerification'; readonly taskId: ID; readonly verificationId: ID; readonly verifiedBy: string }
	| { readonly type: 'ready' };

// ---------------------------------------------------------------------------
// Type guards
// ---------------------------------------------------------------------------

const TO_TASK_DETAIL_TYPES: ReadonlySet<string> = new Set([
	'loadTask', 'taskUpdated', 'loading', 'unload',
]);

const FROM_TASK_DETAIL_TYPES: ReadonlySet<string> = new Set([
	'approveTask', 'cancelTask', 'interruptTask', 'refreshTask',
	'openFile', 'openSpec', 'toggleVerification', 'ready',
]);

export function isToTaskDetailMessage(value: unknown): value is ToTaskDetailMessage {
	return value !== null && typeof value === 'object' && 'type' in value
		&& TO_TASK_DETAIL_TYPES.has((value as { type: string }).type);
}

export function isFromTaskDetailMessage(value: unknown): value is FromTaskDetailMessage {
	return value !== null && typeof value === 'object' && 'type' in value
		&& FROM_TASK_DETAIL_TYPES.has((value as { type: string }).type);
}
