// ---------------------------------------------------------------------------
// System Map Webview Message Protocol
// ---------------------------------------------------------------------------
// Typed messages exchanged between the extension host and the System Map
// graph visualization webview (editor pane). The host sends ToMapMessage;
// the webview sends FromMapMessage.
// ---------------------------------------------------------------------------

import type {
	ArchitectureEdge,
	ArchitectureEdgeKind,
	ArchitectureNode,
	ArchitectureNodeKind,
	ID,
	TrustBoundary,
} from '../../domain/models.ts';
import type { SystemMapSummary } from '../viewModels/systemMapViewModel.ts';

// ---------------------------------------------------------------------------
// Host → Webview
// ---------------------------------------------------------------------------

export type ToMapMessage =
	| {
		readonly type: 'mapState';
		readonly nodes: readonly ArchitectureNode[];
		readonly edges: readonly ArchitectureEdge[];
		readonly trustBoundaries: readonly TrustBoundary[];
		readonly summary: SystemMapSummary;
	}
	| { readonly type: 'nodeHighlighted'; readonly nodeId: ID }
	| { readonly type: 'impactResult'; readonly nodeId: ID; readonly affectedNodeIds: readonly ID[] }
	| { readonly type: 'loading' }
	| { readonly type: 'cleared' };

// ---------------------------------------------------------------------------
// Webview → Host
// ---------------------------------------------------------------------------

export type FromMapMessage =
	| { readonly type: 'selectNode'; readonly nodeId: ID }
	| { readonly type: 'openFile'; readonly filePath: string }
	| { readonly type: 'showImpact'; readonly nodeId: ID }
	| { readonly type: 'deriveMap'; readonly rootPath: string }
	| { readonly type: 'filterByKind'; readonly kind: ArchitectureNodeKind | 'all' }
	| { readonly type: 'filterByEdgeKind'; readonly kind: ArchitectureEdgeKind | 'all' }
	| { readonly type: 'focusTrustBoundary'; readonly boundaryId: ID }
	| { readonly type: 'ready' };

// ---------------------------------------------------------------------------
// Type guards
// ---------------------------------------------------------------------------

const TO_MAP_TYPES: ReadonlySet<string> = new Set([
	'mapState', 'nodeHighlighted', 'impactResult', 'loading', 'cleared',
]);

const FROM_MAP_TYPES: ReadonlySet<string> = new Set([
	'selectNode', 'openFile', 'showImpact', 'deriveMap',
	'filterByKind', 'filterByEdgeKind', 'focusTrustBoundary', 'ready',
]);

export function isToMapMessage(value: unknown): value is ToMapMessage {
	return value !== null && typeof value === 'object' && 'type' in value
		&& TO_MAP_TYPES.has((value as { type: string }).type);
}

export function isFromMapMessage(value: unknown): value is FromMapMessage {
	return value !== null && typeof value === 'object' && 'type' in value
		&& FROM_MAP_TYPES.has((value as { type: string }).type);
}
