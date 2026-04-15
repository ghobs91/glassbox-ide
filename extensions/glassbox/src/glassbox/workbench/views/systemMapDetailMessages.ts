// ---------------------------------------------------------------------------
// System Map Detail Webview Message Protocol
// ---------------------------------------------------------------------------
// Typed messages exchanged between the extension host and the node detail /
// impact analysis webview. The host sends ToMapDetailMessage; the webview
// sends FromMapDetailMessage.
// ---------------------------------------------------------------------------

import type {
	ArchitectureEdge,
	ArchitectureNode,
	DependencyImpact,
	ID,
	TrustBoundary,
} from '../../domain/models.ts';
import type { CallGraphNode, DataFlowPath } from '../../domain/providers.ts';

// ---------------------------------------------------------------------------
// Host → Webview
// ---------------------------------------------------------------------------

export type ToMapDetailMessage =
	| {
		readonly type: 'loadNode';
		readonly node: ArchitectureNode;
		readonly connectedEdges: readonly ArchitectureEdge[];
		readonly trustBoundaries: readonly TrustBoundary[];
	}
	| {
		readonly type: 'impactAnalysis';
		readonly nodeId: ID;
		readonly impacts: readonly DependencyImpact[];
	}
	| {
		readonly type: 'callGraph';
		readonly nodeId: ID;
		readonly callGraph: readonly CallGraphNode[];
	}
	| {
		readonly type: 'dataFlow';
		readonly nodeId: ID;
		readonly paths: readonly DataFlowPath[];
	}
	| { readonly type: 'loading' }
	| { readonly type: 'unload' };

// ---------------------------------------------------------------------------
// Webview → Host
// ---------------------------------------------------------------------------

export type FromMapDetailMessage =
	| { readonly type: 'openFile'; readonly filePath: string }
	| { readonly type: 'showImpact'; readonly nodeId: ID }
	| { readonly type: 'showCallGraph'; readonly nodeId: ID }
	| { readonly type: 'showDataFlow'; readonly nodeId: ID }
	| { readonly type: 'navigateToNode'; readonly nodeId: ID }
	| { readonly type: 'ready' };

// ---------------------------------------------------------------------------
// Type guards
// ---------------------------------------------------------------------------

const TO_DETAIL_MAP_TYPES: ReadonlySet<string> = new Set([
	'loadNode', 'impactAnalysis', 'callGraph', 'dataFlow', 'loading', 'unload',
]);

const FROM_DETAIL_MAP_TYPES: ReadonlySet<string> = new Set([
	'openFile', 'showImpact', 'showCallGraph', 'showDataFlow',
	'navigateToNode', 'ready',
]);

export function isToMapDetailMessage(value: unknown): value is ToMapDetailMessage {
	return value !== null && typeof value === 'object' && 'type' in value
		&& TO_DETAIL_MAP_TYPES.has((value as { type: string }).type);
}

export function isFromMapDetailMessage(value: unknown): value is FromMapDetailMessage {
	return value !== null && typeof value === 'object' && 'type' in value
		&& FROM_DETAIL_MAP_TYPES.has((value as { type: string }).type);
}
