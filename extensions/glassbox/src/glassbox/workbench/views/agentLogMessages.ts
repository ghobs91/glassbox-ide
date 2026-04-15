// ---------------------------------------------------------------------------
// Agent Log Webview Message Protocol
// ---------------------------------------------------------------------------
// Typed messages exchanged between the extension host and the agent log
// panel (Live Console — Action Trace). The host sends ToLogMessage; the
// webview sends FromLogMessage.
// ---------------------------------------------------------------------------

import type { AgentLogEntry, AgentLogEntryKind, ID } from '../../domain/models.ts';

// ---------------------------------------------------------------------------
// Host → Webview
// ---------------------------------------------------------------------------

export type ToLogMessage =
	| {
		readonly type: 'logState';
		readonly entries: readonly AgentLogEntry[];
		readonly taskId?: ID;
		readonly taskTitle?: string;
	}
	| { readonly type: 'logEntry'; readonly entry: AgentLogEntry }
	| { readonly type: 'logCleared' }
	| { readonly type: 'taskSwitched'; readonly taskId: ID; readonly taskTitle: string };

// ---------------------------------------------------------------------------
// Webview → Host
// ---------------------------------------------------------------------------

export type FromLogMessage =
	| { readonly type: 'openFile'; readonly filePath: string }
	| { readonly type: 'filterByKind'; readonly kind: AgentLogEntryKind | 'all' }
	| { readonly type: 'clearLog' }
	| { readonly type: 'switchTask'; readonly taskId: ID }
	| { readonly type: 'ready' };

// ---------------------------------------------------------------------------
// Type guards
// ---------------------------------------------------------------------------

const TO_LOG_TYPES: ReadonlySet<string> = new Set([
	'logState', 'logEntry', 'logCleared', 'taskSwitched',
]);

const FROM_LOG_TYPES: ReadonlySet<string> = new Set([
	'openFile', 'filterByKind', 'clearLog', 'switchTask', 'ready',
]);

export function isToLogMessage(value: unknown): value is ToLogMessage {
	return value !== null && typeof value === 'object' && 'type' in value
		&& TO_LOG_TYPES.has((value as { type: string }).type);
}

export function isFromLogMessage(value: unknown): value is FromLogMessage {
	return value !== null && typeof value === 'object' && 'type' in value
		&& FROM_LOG_TYPES.has((value as { type: string }).type);
}
