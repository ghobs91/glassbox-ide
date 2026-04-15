// ---------------------------------------------------------------------------
// Security Detail Messages
// ---------------------------------------------------------------------------
// Typed message protocol between the extension host and the security
// detail webview (EditorPane showing a single finding's full detail).
// ---------------------------------------------------------------------------

import type { SecurityFinding } from '../../domain/models.ts';

// ---------------------------------------------------------------------------
// Host → Webview
// ---------------------------------------------------------------------------

export type ToDetailMessage =
	| { readonly type: 'loadFinding'; readonly finding: SecurityFinding }
	| { readonly type: 'findingUpdated'; readonly finding: SecurityFinding }
	| { readonly type: 'loading' }
	| { readonly type: 'unload' };

// ---------------------------------------------------------------------------
// Webview → Host
// ---------------------------------------------------------------------------

export type FromDetailMessage =
	| { readonly type: 'acknowledge'; readonly findingId: string }
	| { readonly type: 'resolve'; readonly findingId: string }
	| { readonly type: 'markFalsePositive'; readonly findingId: string }
	| { readonly type: 'openFile'; readonly filePath: string }
	| { readonly type: 'requestRefresh'; readonly findingId: string }
	| { readonly type: 'ready' };

// ---------------------------------------------------------------------------
// Type guards
// ---------------------------------------------------------------------------

const TO_TYPES = new Set<string>(['loadFinding', 'findingUpdated', 'loading', 'unload']);
const FROM_TYPES = new Set<string>(['acknowledge', 'resolve', 'markFalsePositive', 'openFile', 'requestRefresh', 'ready']);

export function isToDetailMessage(msg: unknown): msg is ToDetailMessage {
	return typeof msg === 'object' && msg !== null && 'type' in msg && TO_TYPES.has((msg as { type: string }).type);
}

export function isFromDetailMessage(msg: unknown): msg is FromDetailMessage {
	return typeof msg === 'object' && msg !== null && 'type' in msg && FROM_TYPES.has((msg as { type: string }).type);
}
