// ---------------------------------------------------------------------------
// Glassbox System Map Service
// ---------------------------------------------------------------------------
// Derives and maintains the live architecture graph (System Map) from
// code analysis providers. Updates the store's systemMap slice.
// ---------------------------------------------------------------------------

import type {
	ArchitectureEdge,
	ArchitectureNode,
	DependencyImpact,
	FilePath,
	ID,
	SystemMap,
} from '../domain/models.ts';
import type { ICodeAnalysisProvider } from '../domain/providers.ts';
import type { GlassboxStore } from '../state/store.ts';

export class SystemMapService {
	private readonly codeAnalysis: ICodeAnalysisProvider;
	private readonly store: GlassboxStore;

	constructor(codeAnalysis: ICodeAnalysisProvider, store: GlassboxStore) {
		this.codeAnalysis = codeAnalysis;
		this.store = store;
	}

	/** Derive the full system map from the code analysis provider and update the store. */
	async deriveSystemMap(rootPath: string): Promise<SystemMap> {
		const map = await this.codeAnalysis.deriveSystemMap(rootPath);
		this.store.systemMap.set(map);
		return map;
	}

	/** Get a node by ID from the current system map. */
	getNode(nodeId: ID): ArchitectureNode | undefined {
		return this.store.systemMap.get().nodes.find(n => n.id === nodeId);
	}

	/** Get all edges connected to a node (as source or target). */
	getConnectedEdges(nodeId: ID): ArchitectureEdge[] {
		return this.store.systemMap.get().edges.filter(
			e => e.sourceNodeId === nodeId || e.targetNodeId === nodeId,
		);
	}

	/** Get the dependency impact analysis for a set of changed files. */
	async getDependencyImpact(changedFiles: FilePath[]): Promise<DependencyImpact[]> {
		return this.codeAnalysis.getDependencyImpact(changedFiles);
	}

	/** Get the call graph rooted at a function reference. */
	async getCallGraph(functionRef: string) {
		return this.codeAnalysis.getCallGraph(functionRef);
	}

	/** Get the data flow paths for a variable/parameter. */
	async getDataFlow(variableRef: string) {
		return this.codeAnalysis.getDataFlow(variableRef);
	}

	/** Get the list of nodes that fall within a specific trust boundary. */
	getNodesInTrustBoundary(boundaryId: ID): ArchitectureNode[] {
		const map = this.store.systemMap.get();
		const boundary = map.trustBoundaries.find(b => b.id === boundaryId);
		if (!boundary) return [];

		const nodeIds = new Set(boundary.containedNodeIds);
		return map.nodes.filter(n => nodeIds.has(n.id));
	}

	/** Get nodes with no incoming edges (entry points / roots). */
	getRootNodes(): ArchitectureNode[] {
		const map = this.store.systemMap.get();
		const hasIncoming = new Set(map.edges.map(e => e.targetNodeId));
		return map.nodes.filter(n => !hasIncoming.has(n.id));
	}

	/** Get nodes with no outgoing edges (leaf dependencies). */
	getLeafNodes(): ArchitectureNode[] {
		const map = this.store.systemMap.get();
		const hasOutgoing = new Set(map.edges.map(e => e.sourceNodeId));
		return map.nodes.filter(n => !hasOutgoing.has(n.id));
	}
}
