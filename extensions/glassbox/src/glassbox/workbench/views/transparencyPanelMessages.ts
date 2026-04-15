// ---------------------------------------------------------------------------
// Transparency Panel Webview Message Protocol
// ---------------------------------------------------------------------------
// Typed messages exchanged between the extension host and the transparency
// panel (Live Console tab). The host sends ToPanelMessage; the webview
// sends FromPanelMessage.
// ---------------------------------------------------------------------------

import type { CodeExplanation, FilePath, ID } from '../../domain/models.ts';
import type { ExplanationGroup, TransparencyFilter } from '../viewModels/transparencyLogViewModel.ts';

// ---------------------------------------------------------------------------
// Host → Webview
// ---------------------------------------------------------------------------

export type ToPanelMessage =
	| {
		readonly type: 'panelState';
		readonly groups: readonly ExplanationGroup[];
		readonly totalCount: number;
		readonly filteredCount: number;
	}
	| { readonly type: 'explanationAdded'; readonly entry: CodeExplanation }
	| { readonly type: 'logCleared' }
	| { readonly type: 'filterResult'; readonly groups: readonly ExplanationGroup[]; readonly filteredCount: number };

// ---------------------------------------------------------------------------
// Webview → Host
// ---------------------------------------------------------------------------

export type FromPanelMessage =
	| { readonly type: 'requestExplainDiff' }
	| { readonly type: 'requestExplainSelection'; readonly filePath: FilePath; readonly lineRange: { start: number; end: number }; readonly code: string }
	| { readonly type: 'openExplanation'; readonly explanationId: ID }
	| { readonly type: 'clearLog' }
	| { readonly type: 'applyFilter'; readonly criteria: TransparencyFilter }
	| { readonly type: 'clearFilter' }
	| { readonly type: 'openFile'; readonly filePath: FilePath }
	| { readonly type: 'ready' };

// ---------------------------------------------------------------------------
// Type guards
// ---------------------------------------------------------------------------

const TO_PANEL_TYPES: ReadonlySet<string> = new Set([
	'panelState', 'explanationAdded', 'logCleared', 'filterResult',
]);

const FROM_PANEL_TYPES: ReadonlySet<string> = new Set([
	'requestExplainDiff', 'requestExplainSelection', 'openExplanation',
	'clearLog', 'applyFilter', 'clearFilter', 'openFile', 'ready',
]);

export function isToPanelMessage(value: unknown): value is ToPanelMessage {
	return value !== null && typeof value === 'object' && 'type' in value
		&& TO_PANEL_TYPES.has((value as { type: string }).type);
}

export function isFromPanelMessage(value: unknown): value is FromPanelMessage {
	return value !== null && typeof value === 'object' && 'type' in value
		&& FROM_PANEL_TYPES.has((value as { type: string }).type);
}
