// ---------------------------------------------------------------------------
// System Map View Model
// ---------------------------------------------------------------------------
// Transforms the system map state into tree-view-ready data for the
// sidebar navigator, including module grouping and trust boundary display.
// ---------------------------------------------------------------------------

import {
	ArchitectureNodeKind,
	type ArchitectureNode,
	type ID,
	type TrustBoundary,
} from '../../domain/models.ts';
import type { GlassboxStore } from '../../state/store.ts';
import type { Disposable } from '../vscodeTypes.ts';

export interface SystemMapTreeNode {
	readonly id: ID;
	readonly label: string;
	readonly kind: ArchitectureNodeKind;
	readonly filePath?: string;
	readonly connectionCount: number;
}

export interface TrustBoundaryTreeItem {
	readonly id: ID;
	readonly label: string;
	readonly description: string;
	readonly nodeCount: number;
}

export interface SystemMapSummary {
	readonly nodeCount: number;
	readonly edgeCount: number;
	readonly trustBoundaryCount: number;
	readonly moduleCount: number;
	readonly externalDepCount: number;
}

type ChangeListener = () => void;

export class SystemMapViewModel {
	private readonly store: GlassboxStore;
	private readonly listeners = new Set<ChangeListener>();
	private subscription: Disposable | null = null;

	constructor(store: GlassboxStore) {
		this.store = store;
	}

	activate(): void {
		this.subscription = this.store.systemMap.subscribe(() => {
			for (const l of this.listeners) l();
		});
	}

	dispose(): void {
		this.subscription?.dispose();
		this.subscription = null;
		this.listeners.clear();
	}

	onDidChange(listener: ChangeListener): Disposable {
		this.listeners.add(listener);
		return { dispose: () => { this.listeners.delete(listener); } };
	}

	/** Get all nodes grouped by kind. */
	getNodesByKind(): Map<ArchitectureNodeKind, SystemMapTreeNode[]> {
		const map = this.store.systemMap.get();
		const edges = map.edges;
		const groups = new Map<ArchitectureNodeKind, SystemMapTreeNode[]>();

		for (const node of map.nodes) {
			const connectionCount = edges.filter(
				e => e.sourceNodeId === node.id || e.targetNodeId === node.id,
			).length;

			const item: SystemMapTreeNode = {
				id: node.id,
				label: node.label,
				kind: node.kind,
				filePath: node.filePath,
				connectionCount,
			};

			const existing = groups.get(node.kind);
			if (existing) {
				existing.push(item);
			} else {
				groups.set(node.kind, [item]);
			}
		}

		return groups;
	}

	/** Get trust boundaries as tree items. */
	getTrustBoundaries(): TrustBoundaryTreeItem[] {
		return this.store.systemMap.get().trustBoundaries.map(b => ({
			id: b.id,
			label: b.label,
			description: b.description,
			nodeCount: b.containedNodeIds.length,
		}));
	}

	/** Get a summary of the current system map. */
	getSummary(): SystemMapSummary {
		const map = this.store.systemMap.get();
		return {
			nodeCount: map.nodes.length,
			edgeCount: map.edges.length,
			trustBoundaryCount: map.trustBoundaries.length,
			moduleCount: map.nodes.filter(n => n.kind === ArchitectureNodeKind.Module).length,
			externalDepCount: map.nodes.filter(n => n.kind === ArchitectureNodeKind.ExternalDependency).length,
		};
	}

	/** Get nodes within a specific trust boundary. */
	getNodesInBoundary(boundaryId: ID): SystemMapTreeNode[] {
		const map = this.store.systemMap.get();
		const boundary = map.trustBoundaries.find(b => b.id === boundaryId);
		if (!boundary) return [];

		const nodeIds = new Set(boundary.containedNodeIds);
		const edges = map.edges;

		return map.nodes
			.filter(n => nodeIds.has(n.id))
			.map(n => ({
				id: n.id,
				label: n.label,
				kind: n.kind,
				filePath: n.filePath,
				connectionCount: edges.filter(
					e => e.sourceNodeId === n.id || e.targetNodeId === n.id,
				).length,
			}));
	}
}
