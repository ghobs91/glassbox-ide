// ---------------------------------------------------------------------------
// MockCodeAnalysisProvider
// ---------------------------------------------------------------------------
// Returns synthetic call graphs, data flow, and system map data.
// ---------------------------------------------------------------------------

import {
	ArchitectureEdgeKind,
	ArchitectureNodeKind,
	type DependencyImpact,
	type FilePath,
	type SystemMap,
} from '../../domain/models.ts';
import type {
	CallGraphNode,
	DataFlowPath,
	ICodeAnalysisProvider,
} from '../../domain/providers.ts';

export class MockCodeAnalysisProvider implements ICodeAnalysisProvider {
	readonly providerId = 'mock-code-analysis';

	private latencyMs: number;

	constructor(options?: { latencyMs?: number }) {
		this.latencyMs = options?.latencyMs ?? 100;
	}

	async getCallGraph(filePath: FilePath): Promise<CallGraphNode[]> {
		await this.simulateLatency();
		return [
			{
				functionRef: `${filePath}::main`,
				filePath,
				callees: [`${filePath}::init`, `${filePath}::run`],
				callers: [],
			},
			{
				functionRef: `${filePath}::init`,
				filePath,
				callees: [],
				callers: [`${filePath}::main`],
			},
			{
				functionRef: `${filePath}::run`,
				filePath,
				callees: [],
				callers: [`${filePath}::main`],
			},
		];
	}

	async getDataFlow(filePath: FilePath, _functionRef?: string): Promise<DataFlowPath[]> {
		await this.simulateLatency();
		return [
			{
				source: `${filePath}::readInput`,
				sink: `${filePath}::processData`,
				through: [`${filePath}::validate`],
				tainted: false,
			},
		];
	}

	async getDependencyImpact(changedFiles: FilePath[]): Promise<DependencyImpact[]> {
		await this.simulateLatency();
		return changedFiles.map(file => ({
			packageName: 'internal',
			currentVersion: 'workspace',
			breakingChanges: [],
			securityAdvisories: [],
			affectedFiles: [file],
		}));
	}

	async deriveSystemMap(_rootPath: string): Promise<SystemMap> {
		await this.simulateLatency();
		return {
			nodes: [
				{ id: 'node-1', kind: ArchitectureNodeKind.Module, label: 'Core Module', filePath: 'src/core/index.ts', metadata: {} },
				{ id: 'node-2', kind: ArchitectureNodeKind.Service, label: 'API Service', filePath: 'src/api/server.ts', metadata: {} },
				{ id: 'node-3', kind: ArchitectureNodeKind.ExternalDependency, label: 'Database', metadata: { type: 'postgresql' } },
				{ id: 'node-4', kind: ArchitectureNodeKind.File, label: 'config.ts', filePath: 'src/config.ts', metadata: {} },
			],
			edges: [
				{ id: 'edge-1', kind: ArchitectureEdgeKind.Import, sourceNodeId: 'node-2', targetNodeId: 'node-1', metadata: {} },
				{ id: 'edge-2', kind: ArchitectureEdgeKind.DataFlow, sourceNodeId: 'node-2', targetNodeId: 'node-3', label: 'queries', metadata: {} },
				{ id: 'edge-3', kind: ArchitectureEdgeKind.Import, sourceNodeId: 'node-1', targetNodeId: 'node-4', metadata: {} },
			],
			trustBoundaries: [
				{
					id: 'tb-1',
					label: 'Internal Services',
					description: 'Services within the application trust boundary.',
					containedNodeIds: ['node-1', 'node-2', 'node-4'],
				},
			],
		};
	}

	async healthCheck(): Promise<boolean> {
		return true;
	}

	private simulateLatency(): Promise<void> {
		return new Promise(resolve => setTimeout(resolve, this.latencyMs));
	}
}
