// ---------------------------------------------------------------------------
// Glassbox Phase 7 Tests — System Map
// ---------------------------------------------------------------------------
// Tests for: system map tree data provider, system map / detail message
// protocols, map / detail webview HTML generators, and
// SYSTEM_MAP_SHOW_IMPACT command handler wiring.
// ---------------------------------------------------------------------------

import { strict as assert } from 'node:assert';
import { describe, it, beforeEach } from 'node:test';

import {
	ArchitectureNodeKind,
	ArchitectureEdgeKind,
	type ArchitectureNode,
	type ArchitectureEdge,
	type TrustBoundary,
	type SystemMap,
} from '../../domain/models.ts';
import { createGlassboxStore, type GlassboxStore } from '../../state/store.ts';

// View model
import { SystemMapViewModel } from '../viewModels/systemMapViewModel.ts';
import { TreeItemCollapsibleState } from '../vscodeTypes.ts';

// Tree data provider
import { SystemMapTreeDataProvider, type SystemMapTreeNode } from '../views/systemMapTreeDataProvider.ts';

// Map messages
import { isToMapMessage, isFromMapMessage } from '../views/systemMapMessages.ts';

// Detail messages
import { isToMapDetailMessage, isFromMapDetailMessage } from '../views/systemMapDetailMessages.ts';

// Webviews
import { getSystemMapWebviewHtml } from '../views/systemMapWebview.ts';
import { getSystemMapDetailWebviewHtml } from '../views/systemMapDetailWebview.ts';

// Pane
import { ALL_PANES, SYSTEM_MAP_PANE } from '../panes/index.ts';

// Commands
import { Commands, createCommandHandlers } from '../commands.ts';

// ===== Factories =====

function makeNode(overrides: Partial<ArchitectureNode> = {}): ArchitectureNode {
	return {
		id: 'node-1',
		kind: ArchitectureNodeKind.Module,
		label: 'Core Module',
		metadata: {},
		...overrides,
	};
}

function makeEdge(overrides: Partial<ArchitectureEdge> = {}): ArchitectureEdge {
	return {
		id: 'edge-1',
		kind: ArchitectureEdgeKind.Import,
		sourceNodeId: 'node-1',
		targetNodeId: 'node-2',
		metadata: {},
		...overrides,
	};
}

function makeBoundary(overrides: Partial<TrustBoundary> = {}): TrustBoundary {
	return {
		id: 'boundary-1',
		label: 'Internal Services',
		description: 'Trusted internal service boundary',
		containedNodeIds: ['node-1', 'node-2'],
		...overrides,
	};
}

function makeSystemMap(): SystemMap {
	return {
		nodes: [
			makeNode({ id: 'node-1', kind: ArchitectureNodeKind.Module, label: 'Core Module' }),
			makeNode({ id: 'node-2', kind: ArchitectureNodeKind.Service, label: 'API Service' }),
			makeNode({ id: 'node-3', kind: ArchitectureNodeKind.ExternalDependency, label: 'Redis' }),
			makeNode({ id: 'node-4', kind: ArchitectureNodeKind.File, label: 'config.ts', filePath: 'src/config.ts' }),
			makeNode({ id: 'node-5', kind: ArchitectureNodeKind.Database, label: 'PostgreSQL' }),
			makeNode({ id: 'node-6', kind: ArchitectureNodeKind.API, label: 'REST API' }),
		],
		edges: [
			makeEdge({ id: 'edge-1', kind: ArchitectureEdgeKind.Import, sourceNodeId: 'node-1', targetNodeId: 'node-4' }),
			makeEdge({ id: 'edge-2', kind: ArchitectureEdgeKind.Call, sourceNodeId: 'node-2', targetNodeId: 'node-1' }),
			makeEdge({ id: 'edge-3', kind: ArchitectureEdgeKind.DataFlow, sourceNodeId: 'node-2', targetNodeId: 'node-5' }),
			makeEdge({ id: 'edge-4', kind: ArchitectureEdgeKind.TrustBoundary, sourceNodeId: 'node-6', targetNodeId: 'node-3' }),
		],
		trustBoundaries: [
			makeBoundary({ id: 'boundary-1', containedNodeIds: ['node-1', 'node-2', 'node-4'] }),
			makeBoundary({ id: 'boundary-2', label: 'External', description: 'External services', containedNodeIds: ['node-3'] }),
		],
	};
}

// ===== SystemMapTreeDataProvider =====

describe('SystemMapTreeDataProvider', () => {
	let store: GlassboxStore;
	let vm: SystemMapViewModel;
	let provider: SystemMapTreeDataProvider;

	beforeEach(() => {
		store = createGlassboxStore();
		vm = new SystemMapViewModel(store);
		vm.activate();
		provider = new SystemMapTreeDataProvider(vm);
	});

	it('returns empty children for empty map', () => {
		const roots = provider.getChildren();
		assert.equal(roots.length, 0);
	});

	it('returns kind groups as root nodes', () => {
		store.systemMap.set(makeSystemMap());
		const roots = provider.getChildren();
		// 6 distinct kinds + 1 boundary group = 7 groups
		assert.ok(roots.length > 0);
		const kindGroups = roots.filter(r => r.kind === 'kindGroup');
		assert.equal(kindGroups.length, 6); // Module, Service, API, Database, File, ExternalDependency
	});

	it('returns boundary group when trust boundaries exist', () => {
		store.systemMap.set(makeSystemMap());
		const roots = provider.getChildren();
		const boundaryGroups = roots.filter(r => r.kind === 'boundaryGroup');
		assert.equal(boundaryGroups.length, 1);
	});

	it('returns node items as children of a kind group', () => {
		store.systemMap.set(makeSystemMap());
		const roots = provider.getChildren();
		const moduleGroup = roots.find(
			r => r.kind === 'kindGroup' && r.nodeKind === ArchitectureNodeKind.Module,
		);
		assert.ok(moduleGroup);
		const children = provider.getChildren(moduleGroup);
		assert.equal(children.length, 1);
		assert.equal(children[0]!.kind, 'nodeItem');
	});

	it('returns boundary items as children of boundary group', () => {
		store.systemMap.set(makeSystemMap());
		const roots = provider.getChildren();
		const boundaryGroup = roots.find(r => r.kind === 'boundaryGroup');
		assert.ok(boundaryGroup);
		const children = provider.getChildren(boundaryGroup);
		assert.equal(children.length, 2);
		assert.equal(children[0]!.kind, 'boundaryItem');
	});

	it('getTreeItem returns Expanded for kind groups', () => {
		store.systemMap.set(makeSystemMap());
		const roots = provider.getChildren();
		const kindGroup = roots.find(r => r.kind === 'kindGroup');
		assert.ok(kindGroup);
		const treeItem = provider.getTreeItem(kindGroup);
		assert.equal(treeItem.collapsibleState, TreeItemCollapsibleState.Expanded);
	});

	it('getTreeItem returns None for node items', () => {
		store.systemMap.set(makeSystemMap());
		const roots = provider.getChildren();
		const kindGroup = roots.find(r => r.kind === 'kindGroup');
		assert.ok(kindGroup);
		const children = provider.getChildren(kindGroup);
		const treeItem = provider.getTreeItem(children[0]!);
		assert.equal(treeItem.collapsibleState, TreeItemCollapsibleState.None);
	});

	it('node item has SYSTEM_MAP_SHOW_IMPACT command', () => {
		store.systemMap.set(makeSystemMap());
		const roots = provider.getChildren();
		const kindGroup = roots.find(r => r.kind === 'kindGroup');
		assert.ok(kindGroup);
		const children = provider.getChildren(kindGroup);
		const treeItem = provider.getTreeItem(children[0]!);
		assert.ok(treeItem.command);
		assert.equal(treeItem.command.command, Commands.SYSTEM_MAP_SHOW_IMPACT);
	});

	it('node item shows connection count in description', () => {
		store.systemMap.set(makeSystemMap());
		const roots = provider.getChildren();
		// node-1 has 2 edges (edge-1 source, edge-2 target) = 2 connections
		const moduleGroup = roots.find(
			r => r.kind === 'kindGroup' && r.nodeKind === ArchitectureNodeKind.Module,
		);
		assert.ok(moduleGroup);
		const children = provider.getChildren(moduleGroup);
		const treeItem = provider.getTreeItem(children[0]!);
		assert.ok(typeof treeItem.description === 'string');
		assert.ok(treeItem.description.includes('connection'));
	});

	it('boundary item has contextValue systemMapBoundary', () => {
		store.systemMap.set(makeSystemMap());
		const roots = provider.getChildren();
		const boundaryGroup = roots.find(r => r.kind === 'boundaryGroup');
		assert.ok(boundaryGroup);
		const children = provider.getChildren(boundaryGroup);
		const treeItem = provider.getTreeItem(children[0]!);
		assert.equal(treeItem.contextValue, 'systemMapBoundary');
	});

	it('fires onDidChangeTreeData when store updates', () => {
		let fired = false;
		provider.onDidChangeTreeData(() => { fired = true; });
		store.systemMap.set(makeSystemMap());
		assert.ok(fired);
	});

	it('dispose cleans up subscriptions', () => {
		let fireCount = 0;
		provider.onDidChangeTreeData(() => { fireCount++; });
		store.systemMap.set(makeSystemMap());
		assert.equal(fireCount, 1);
		provider.dispose();
		store.systemMap.set({ nodes: [], edges: [], trustBoundaries: [] });
		assert.equal(fireCount, 1); // should not fire after dispose
	});

	it('getParent returns undefined', () => {
		store.systemMap.set(makeSystemMap());
		const roots = provider.getChildren();
		assert.equal(provider.getParent(roots[0]!), undefined);
	});
});

// ===== System Map Messages =====

describe('System Map Messages', () => {
	it('isToMapMessage accepts mapState', () => {
		assert.ok(isToMapMessage({
			type: 'mapState',
			nodes: [],
			edges: [],
			trustBoundaries: [],
			summary: { nodeCount: 0, edgeCount: 0, trustBoundaryCount: 0, moduleCount: 0, externalDepCount: 0 },
		}));
	});

	it('isToMapMessage accepts nodeHighlighted', () => {
		assert.ok(isToMapMessage({ type: 'nodeHighlighted', nodeId: 'n1' }));
	});

	it('isToMapMessage accepts impactResult', () => {
		assert.ok(isToMapMessage({ type: 'impactResult', nodeId: 'n1', affectedNodeIds: ['n2'] }));
	});

	it('isToMapMessage accepts loading', () => {
		assert.ok(isToMapMessage({ type: 'loading' }));
	});

	it('isToMapMessage accepts cleared', () => {
		assert.ok(isToMapMessage({ type: 'cleared' }));
	});

	it('isToMapMessage rejects unknown type', () => {
		assert.ok(!isToMapMessage({ type: 'bogus' }));
	});

	it('isToMapMessage rejects null', () => {
		assert.ok(!isToMapMessage(null));
	});

	it('isToMapMessage rejects non-object', () => {
		assert.ok(!isToMapMessage('mapState'));
	});

	it('isFromMapMessage accepts selectNode', () => {
		assert.ok(isFromMapMessage({ type: 'selectNode', nodeId: 'n1' }));
	});

	it('isFromMapMessage accepts openFile', () => {
		assert.ok(isFromMapMessage({ type: 'openFile', filePath: '/a.ts' }));
	});

	it('isFromMapMessage accepts showImpact', () => {
		assert.ok(isFromMapMessage({ type: 'showImpact', nodeId: 'n1' }));
	});

	it('isFromMapMessage accepts deriveMap', () => {
		assert.ok(isFromMapMessage({ type: 'deriveMap', rootPath: '.' }));
	});

	it('isFromMapMessage accepts filterByKind', () => {
		assert.ok(isFromMapMessage({ type: 'filterByKind', kind: 'module' }));
	});

	it('isFromMapMessage accepts filterByEdgeKind', () => {
		assert.ok(isFromMapMessage({ type: 'filterByEdgeKind', kind: 'import' }));
	});

	it('isFromMapMessage accepts focusTrustBoundary', () => {
		assert.ok(isFromMapMessage({ type: 'focusTrustBoundary', boundaryId: 'b1' }));
	});

	it('isFromMapMessage accepts ready', () => {
		assert.ok(isFromMapMessage({ type: 'ready' }));
	});

	it('isFromMapMessage rejects unknown type', () => {
		assert.ok(!isFromMapMessage({ type: 'bogus' }));
	});
});

// ===== System Map Detail Messages =====

describe('System Map Detail Messages', () => {
	it('isToMapDetailMessage accepts loadNode', () => {
		assert.ok(isToMapDetailMessage({
			type: 'loadNode',
			node: makeNode(),
			connectedEdges: [],
			trustBoundaries: [],
		}));
	});

	it('isToMapDetailMessage accepts impactAnalysis', () => {
		assert.ok(isToMapDetailMessage({ type: 'impactAnalysis', nodeId: 'n1', impacts: [] }));
	});

	it('isToMapDetailMessage accepts callGraph', () => {
		assert.ok(isToMapDetailMessage({ type: 'callGraph', nodeId: 'n1', callGraph: [] }));
	});

	it('isToMapDetailMessage accepts dataFlow', () => {
		assert.ok(isToMapDetailMessage({ type: 'dataFlow', nodeId: 'n1', paths: [] }));
	});

	it('isToMapDetailMessage accepts loading', () => {
		assert.ok(isToMapDetailMessage({ type: 'loading' }));
	});

	it('isToMapDetailMessage accepts unload', () => {
		assert.ok(isToMapDetailMessage({ type: 'unload' }));
	});

	it('isToMapDetailMessage rejects unknown type', () => {
		assert.ok(!isToMapDetailMessage({ type: 'bogus' }));
	});

	it('isToMapDetailMessage rejects null', () => {
		assert.ok(!isToMapDetailMessage(null));
	});

	it('isFromMapDetailMessage accepts openFile', () => {
		assert.ok(isFromMapDetailMessage({ type: 'openFile', filePath: '/a.ts' }));
	});

	it('isFromMapDetailMessage accepts showImpact', () => {
		assert.ok(isFromMapDetailMessage({ type: 'showImpact', nodeId: 'n1' }));
	});

	it('isFromMapDetailMessage accepts showCallGraph', () => {
		assert.ok(isFromMapDetailMessage({ type: 'showCallGraph', nodeId: 'n1' }));
	});

	it('isFromMapDetailMessage accepts showDataFlow', () => {
		assert.ok(isFromMapDetailMessage({ type: 'showDataFlow', nodeId: 'n1' }));
	});

	it('isFromMapDetailMessage accepts navigateToNode', () => {
		assert.ok(isFromMapDetailMessage({ type: 'navigateToNode', nodeId: 'n1' }));
	});

	it('isFromMapDetailMessage accepts ready', () => {
		assert.ok(isFromMapDetailMessage({ type: 'ready' }));
	});

	it('isFromMapDetailMessage rejects unknown type', () => {
		assert.ok(!isFromMapDetailMessage({ type: 'bogus' }));
	});
});

// ===== System Map Webview HTML =====

describe('System Map Webview HTML', () => {
	it('returns valid HTML with nonce', () => {
		const html = getSystemMapWebviewHtml('abc123');
		assert.ok(html.includes('<!DOCTYPE html>'));
		assert.ok(html.includes('nonce-abc123'));
	});

	it('contains CSP meta tag', () => {
		const html = getSystemMapWebviewHtml('test456');
		assert.ok(html.includes('Content-Security-Policy'));
		assert.ok(html.includes("script-src 'nonce-test456'"));
	});

	it('contains derive map button', () => {
		const html = getSystemMapWebviewHtml('nonce1');
		assert.ok(html.includes('btn-derive'));
		assert.ok(html.includes('Derive Map'));
	});

	it('contains node kind filter', () => {
		const html = getSystemMapWebviewHtml('nonce1');
		assert.ok(html.includes('filter-kind'));
		assert.ok(html.includes('module'));
		assert.ok(html.includes('service'));
	});

	it('contains edge kind filter', () => {
		const html = getSystemMapWebviewHtml('nonce1');
		assert.ok(html.includes('filter-edge-kind'));
		assert.ok(html.includes('import'));
		assert.ok(html.includes('data-flow'));
	});

	it('contains summary stats bar', () => {
		const html = getSystemMapWebviewHtml('nonce1');
		assert.ok(html.includes('stat-nodes'));
		assert.ok(html.includes('stat-edges'));
		assert.ok(html.includes('stat-boundaries'));
	});

	it('contains empty state message', () => {
		const html = getSystemMapWebviewHtml('nonce1');
		assert.ok(html.includes('No system map derived'));
	});

	it('contains detail panel', () => {
		const html = getSystemMapWebviewHtml('nonce1');
		assert.ok(html.includes('detail-panel'));
		assert.ok(html.includes('Show Impact'));
	});

	it('contains legend', () => {
		const html = getSystemMapWebviewHtml('nonce1');
		assert.ok(html.includes('legend'));
		assert.ok(html.includes('Import'));
		assert.ok(html.includes('Data Flow'));
	});

	it('throws on invalid nonce', () => {
		assert.throws(() => getSystemMapWebviewHtml('<script>alert(1)</script>'), /Invalid nonce/);
	});

	it('posts ready message on init', () => {
		const html = getSystemMapWebviewHtml('nonce1');
		assert.ok(html.includes("{ type: 'ready' }"));
	});

	it('contains acquireVsCodeApi call', () => {
		const html = getSystemMapWebviewHtml('nonce1');
		assert.ok(html.includes('acquireVsCodeApi'));
	});
});

// ===== System Map Detail Webview HTML =====

describe('System Map Detail Webview HTML', () => {
	it('returns valid HTML with nonce', () => {
		const html = getSystemMapDetailWebviewHtml('abc789');
		assert.ok(html.includes('<!DOCTYPE html>'));
		assert.ok(html.includes('nonce-abc789'));
	});

	it('contains CSP meta tag', () => {
		const html = getSystemMapDetailWebviewHtml('test789');
		assert.ok(html.includes('Content-Security-Policy'));
		assert.ok(html.includes("script-src 'nonce-test789'"));
	});

	it('contains node metadata grid', () => {
		const html = getSystemMapDetailWebviewHtml('nonce1');
		assert.ok(html.includes('meta-id'));
		assert.ok(html.includes('meta-kind'));
		assert.ok(html.includes('meta-file'));
	});

	it('contains connected edges section', () => {
		const html = getSystemMapDetailWebviewHtml('nonce1');
		assert.ok(html.includes('Connected Edges'));
		assert.ok(html.includes('edges-content'));
	});

	it('contains trust boundaries section', () => {
		const html = getSystemMapDetailWebviewHtml('nonce1');
		assert.ok(html.includes('Trust Boundaries'));
		assert.ok(html.includes('boundaries-content'));
	});

	it('contains impact analysis section', () => {
		const html = getSystemMapDetailWebviewHtml('nonce1');
		assert.ok(html.includes('Dependency Impact'));
		assert.ok(html.includes('impact-content'));
	});

	it('contains call graph section', () => {
		const html = getSystemMapDetailWebviewHtml('nonce1');
		assert.ok(html.includes('Call Graph'));
		assert.ok(html.includes('callgraph-content'));
	});

	it('contains data flow section', () => {
		const html = getSystemMapDetailWebviewHtml('nonce1');
		assert.ok(html.includes('Data Flow'));
		assert.ok(html.includes('dataflow-content'));
	});

	it('contains action buttons', () => {
		const html = getSystemMapDetailWebviewHtml('nonce1');
		assert.ok(html.includes('btn-impact'));
		assert.ok(html.includes('btn-callgraph'));
		assert.ok(html.includes('btn-dataflow'));
		assert.ok(html.includes('btn-open-file'));
	});

	it('throws on invalid nonce', () => {
		assert.throws(() => getSystemMapDetailWebviewHtml('<script>'), /Invalid nonce/);
	});

	it('posts ready message on init', () => {
		const html = getSystemMapDetailWebviewHtml('nonce1');
		assert.ok(html.includes("{ type: 'ready' }"));
	});
});

// ===== System Map Pane =====

describe('System Map Pane', () => {
	it('SYSTEM_MAP_PANE has correct id', () => {
		assert.equal(SYSTEM_MAP_PANE.id, 'glassbox.pane.systemMap');
	});

	it('SYSTEM_MAP_PANE has correct title', () => {
		assert.equal(SYSTEM_MAP_PANE.title, 'System Map');
	});

	it('SYSTEM_MAP_PANE has correct editorTypeId', () => {
		assert.equal(SYSTEM_MAP_PANE.editorTypeId, 'glassbox.systemMap');
	});

	it('SYSTEM_MAP_PANE is included in ALL_PANES', () => {
		assert.ok(ALL_PANES.some(p => p.id === SYSTEM_MAP_PANE.id));
	});
});

// ===== SYSTEM_MAP_SHOW_IMPACT command =====

describe('SYSTEM_MAP_SHOW_IMPACT command', () => {
	it('command descriptor exists', () => {
		assert.ok(Commands.SYSTEM_MAP_SHOW_IMPACT);
		assert.equal(Commands.SYSTEM_MAP_SHOW_IMPACT, 'glassbox.systemMap.showImpact');
	});

	it('handler delegates to systemMap.getDependencyImpact', async () => {
		let calledWith: string[] | undefined;
		const ctx = {
			spec: {} as any,
			security: {} as any,
			agent: {} as any,
			review: {} as any,
			systemMap: {
				deriveSystemMap: async () => ({ nodes: [], edges: [], trustBoundaries: [] }),
				getDependencyImpact: async (files: string[]) => {
					calledWith = files;
					return [];
				},
			} as any,
			transparency: {} as any,
			getSecurityFindings: () => [],
		};
		const handlers = createCommandHandlers(ctx);
		await handlers[Commands.SYSTEM_MAP_SHOW_IMPACT](['src/foo.ts']);
		assert.deepEqual(calledWith, ['src/foo.ts']);
	});
});

// ===== Kind ordering in TreeDataProvider =====

describe('SystemMapTreeDataProvider kind ordering', () => {
	let store: GlassboxStore;
	let vm: SystemMapViewModel;
	let provider: SystemMapTreeDataProvider;

	beforeEach(() => {
		store = createGlassboxStore();
		vm = new SystemMapViewModel(store);
		vm.activate();
		provider = new SystemMapTreeDataProvider(vm);
	});

	it('orders Module before ExternalDependency', () => {
		store.systemMap.set(makeSystemMap());
		const roots = provider.getChildren();
		const kindGroups = roots.filter((r): r is Extract<SystemMapTreeNode, { kind: 'kindGroup' }> => r.kind === 'kindGroup');
		const kindOrder = kindGroups.map(g => g.nodeKind);
		const moduleIdx = kindOrder.indexOf(ArchitectureNodeKind.Module);
		const extIdx = kindOrder.indexOf(ArchitectureNodeKind.ExternalDependency);
		assert.ok(moduleIdx < extIdx, 'Module should appear before ExternalDependency');
	});

	it('orders Service before File', () => {
		store.systemMap.set(makeSystemMap());
		const roots = provider.getChildren();
		const kindGroups = roots.filter((r): r is Extract<SystemMapTreeNode, { kind: 'kindGroup' }> => r.kind === 'kindGroup');
		const kindOrder = kindGroups.map(g => g.nodeKind);
		const serviceIdx = kindOrder.indexOf(ArchitectureNodeKind.Service);
		const fileIdx = kindOrder.indexOf(ArchitectureNodeKind.File);
		assert.ok(serviceIdx < fileIdx, 'Service should appear before File');
	});

	it('boundary group appears last', () => {
		store.systemMap.set(makeSystemMap());
		const roots = provider.getChildren();
		const lastRoot = roots[roots.length - 1]!;
		assert.equal(lastRoot.kind, 'boundaryGroup');
	});
});
