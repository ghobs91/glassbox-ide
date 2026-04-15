// ---------------------------------------------------------------------------
// Transparency Detail Webview Message Protocol
// ---------------------------------------------------------------------------
// Typed messages exchanged between the extension host and the transparency
// detail pane (EditorPane showing a single CodeExplanation).
// ---------------------------------------------------------------------------

import type { CodeExplanation, FilePath, ID } from '../../domain/models.ts';

// ---------------------------------------------------------------------------
// Host → Webview
// ---------------------------------------------------------------------------

export type ToExplanationMessage =
	| { readonly type: 'loadExplanation'; readonly explanation: CodeExplanation }
	| { readonly type: 'explanationUpdated'; readonly explanation: CodeExplanation }
	| { readonly type: 'loading' }
	| { readonly type: 'unload' };

// ---------------------------------------------------------------------------
// Webview → Host
// ---------------------------------------------------------------------------

export type FromExplanationMessage =
	| { readonly type: 'openFile'; readonly filePath: FilePath; readonly lineRange?: { start: number; end: number } }
	| { readonly type: 'requestRefresh'; readonly explanationId: ID }
	| { readonly type: 'copyToClipboard'; readonly text: string }
	| { readonly type: 'linkToSpec'; readonly explanationId: ID; readonly specId: ID }
	| { readonly type: 'ready' };

// ---------------------------------------------------------------------------
// Type guards
// ---------------------------------------------------------------------------

const TO_EXPLANATION_TYPES: ReadonlySet<string> = new Set([
	'loadExplanation', 'explanationUpdated', 'loading', 'unload',
]);

const FROM_EXPLANATION_TYPES: ReadonlySet<string> = new Set([
	'openFile', 'requestRefresh', 'copyToClipboard', 'linkToSpec', 'ready',
]);

export function isToExplanationMessage(value: unknown): value is ToExplanationMessage {
	return value !== null && typeof value === 'object' && 'type' in value
		&& TO_EXPLANATION_TYPES.has((value as { type: string }).type);
}

export function isFromExplanationMessage(value: unknown): value is FromExplanationMessage {
	return value !== null && typeof value === 'object' && 'type' in value
		&& FROM_EXPLANATION_TYPES.has((value as { type: string }).type);
}
