// ---------------------------------------------------------------------------
// Agent Queue Webview Message Protocol
// ---------------------------------------------------------------------------
// Typed messages exchanged between the extension host and the agent queue
// dashboard webview (sidebar panel). The host sends ToQueueMessage; the
// webview sends FromQueueMessage.
// ---------------------------------------------------------------------------

import type { AgentTaskPriority, AgentTaskStatus, ID } from '../../domain/models.ts';
import type { AgentTaskGroup } from '../viewModels/agentTasksViewModel.ts';

// ---------------------------------------------------------------------------
// Host → Webview
// ---------------------------------------------------------------------------

export type ToQueueMessage =
	| {
		readonly type: 'queueState';
		readonly groups: readonly AgentTaskGroup[];
		readonly activeCount: number;
		readonly awaitingReviewCount: number;
	}
	| { readonly type: 'taskUpdated'; readonly taskId: ID; readonly status: AgentTaskStatus }
	| { readonly type: 'taskRemoved'; readonly taskId: ID }
	| { readonly type: 'dispatchResult'; readonly taskId: ID; readonly success: boolean; readonly error?: string };

// ---------------------------------------------------------------------------
// Webview → Host
// ---------------------------------------------------------------------------

export type FromQueueMessage =
	| { readonly type: 'dispatchTask'; readonly title: string; readonly description: string; readonly priority: AgentTaskPriority; readonly specLink?: ID }
	| { readonly type: 'cancelTask'; readonly taskId: ID }
	| { readonly type: 'interruptTask'; readonly taskId: ID }
	| { readonly type: 'approveTask'; readonly taskId: ID }
	| { readonly type: 'refreshTask'; readonly taskId: ID }
	| { readonly type: 'openTaskDetail'; readonly taskId: ID }
	| { readonly type: 'ready' };

// ---------------------------------------------------------------------------
// Type guards
// ---------------------------------------------------------------------------

const TO_QUEUE_TYPES: ReadonlySet<string> = new Set([
	'queueState', 'taskUpdated', 'taskRemoved', 'dispatchResult',
]);

const FROM_QUEUE_TYPES: ReadonlySet<string> = new Set([
	'dispatchTask', 'cancelTask', 'interruptTask', 'approveTask',
	'refreshTask', 'openTaskDetail', 'ready',
]);

export function isToQueueMessage(value: unknown): value is ToQueueMessage {
	return value !== null && typeof value === 'object' && 'type' in value
		&& TO_QUEUE_TYPES.has((value as { type: string }).type);
}

export function isFromQueueMessage(value: unknown): value is FromQueueMessage {
	return value !== null && typeof value === 'object' && 'type' in value
		&& FROM_QUEUE_TYPES.has((value as { type: string }).type);
}
