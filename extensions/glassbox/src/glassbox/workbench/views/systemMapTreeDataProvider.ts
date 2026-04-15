// ---------------------------------------------------------------------------
// System Map Tree Data Provider
// ---------------------------------------------------------------------------
// Implements VS Code's TreeDataProvider<SystemMapTreeNode> using the
// SystemMapViewModel. Groups architecture nodes by kind (Module, Service,
// File, ExternalDependency, Database, API); leaf nodes show connection
// count and optional file path. A second root group shows trust boundaries.
// ---------------------------------------------------------------------------

import {
	TreeItemCollapsibleState,
	type Disposable,
	type Event,
	type TreeDataProvider,
	type TreeItem,
} from '../vscodeTypes.ts';
import {
	type SystemMapTreeNode as VMTreeNode,
	type TrustBoundaryTreeItem,
	SystemMapViewModel,
} from '../viewModels/systemMapViewModel.ts';
import { ArchitectureNodeKind } from '../../domain/models.ts';
import { Commands } from '../commands.ts';

// ---------------------------------------------------------------------------
// Node discriminated union
// ---------------------------------------------------------------------------

export type SystemMapKindGroupNode = {
	readonly kind: 'kindGroup';
	readonly nodeKind: ArchitectureNodeKind;
	readonly label: string;
	readonly children: VMTreeNode[];
};

export type SystemMapBoundaryGroupNode = {
	readonly kind: 'boundaryGroup';
	readonly data: TrustBoundaryTreeItem;
};

export type SystemMapNodeItemNode = {
	readonly kind: 'nodeItem';
	readonly data: VMTreeNode;
};

export type SystemMapBoundaryItemNode = {
	readonly kind: 'boundaryItem';
	readonly data: TrustBoundaryTreeItem;
};

export type SystemMapTreeNode =
	| SystemMapKindGroupNode
	| SystemMapBoundaryGroupNode
	| SystemMapNodeItemNode
	| SystemMapBoundaryItemNode;

// ---------------------------------------------------------------------------
// Kind display metadata
// ---------------------------------------------------------------------------

const KIND_LABELS: Record<ArchitectureNodeKind, string> = {
	[ArchitectureNodeKind.Module]: 'Modules',
	[ArchitectureNodeKind.Service]: 'Services',
	[ArchitectureNodeKind.File]: 'Files',
	[ArchitectureNodeKind.ExternalDependency]: 'External Dependencies',
	[ArchitectureNodeKind.Database]: 'Databases',
	[ArchitectureNodeKind.API]: 'APIs',
};

const KIND_ICONS: Record<ArchitectureNodeKind, string> = {
	[ArchitectureNodeKind.Module]: '📦',
	[ArchitectureNodeKind.Service]: '⚙️',
	[ArchitectureNodeKind.File]: '📄',
	[ArchitectureNodeKind.ExternalDependency]: '🔗',
	[ArchitectureNodeKind.Database]: '🗄️',
	[ArchitectureNodeKind.API]: '🌐',
};

// Ordering for kind groups in the tree
const KIND_ORDER: readonly ArchitectureNodeKind[] = [
	ArchitectureNodeKind.Module,
	ArchitectureNodeKind.Service,
	ArchitectureNodeKind.API,
	ArchitectureNodeKind.Database,
	ArchitectureNodeKind.File,
	ArchitectureNodeKind.ExternalDependency,
];

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

type TreeChangeListener = (element: SystemMapTreeNode | undefined | null) => void;

export class SystemMapTreeDataProvider implements TreeDataProvider<SystemMapTreeNode> {
	private readonly viewModel: SystemMapViewModel;
	private readonly changeListeners = new Set<TreeChangeListener>();
	private readonly vmSubscription: Disposable;

	readonly onDidChangeTreeData: Event<SystemMapTreeNode | undefined | null>;

	constructor(viewModel: SystemMapViewModel) {
		this.viewModel = viewModel;

		this.onDidChangeTreeData = (
			listener: TreeChangeListener,
			_thisArgs?: unknown,
			disposables?: Disposable[],
		): Disposable => {
			this.changeListeners.add(listener);
			const d: Disposable = { dispose: () => { this.changeListeners.delete(listener); } };
			disposables?.push(d);
			return d;
		};

		this.vmSubscription = this.viewModel.onDidChange(() => {
			for (const listener of this.changeListeners) {
				listener(undefined);
			}
		});
	}

	// ── TreeDataProvider implementation ────────────────────────────────────

	getTreeItem(element: SystemMapTreeNode): TreeItem {
		switch (element.kind) {
			case 'kindGroup': return this.kindGroupTreeItem(element);
			case 'boundaryGroup': return this.boundaryGroupTreeItem();
			case 'nodeItem': return this.nodeItemTreeItem(element.data);
			case 'boundaryItem': return this.boundaryItemTreeItem(element.data);
		}
	}

	getChildren(element?: SystemMapTreeNode): SystemMapTreeNode[] {
		if (!element) {
			return this.getRootNodes();
		}

		if (element.kind === 'kindGroup') {
			return element.children.map(
				(n): SystemMapNodeItemNode => ({ kind: 'nodeItem', data: n }),
			);
		}

		if (element.kind === 'boundaryGroup') {
			return this.viewModel.getTrustBoundaries().map(
				(b): SystemMapBoundaryItemNode => ({ kind: 'boundaryItem', data: b }),
			);
		}

		return [];
	}

	getParent(_element: SystemMapTreeNode): SystemMapTreeNode | undefined {
		// Flat two-level tree — returning undefined is acceptable
		return undefined;
	}

	dispose(): void {
		this.vmSubscription.dispose();
		this.changeListeners.clear();
	}

	// ── Private helpers ───────────────────────────────────────────────────

	private getRootNodes(): SystemMapTreeNode[] {
		const nodesByKind = this.viewModel.getNodesByKind();
		const roots: SystemMapTreeNode[] = [];

		for (const nk of KIND_ORDER) {
			const children = nodesByKind.get(nk);
			if (children && children.length > 0) {
				roots.push({
					kind: 'kindGroup',
					nodeKind: nk,
					label: KIND_LABELS[nk],
					children,
				});
			}
		}

		const boundaries = this.viewModel.getTrustBoundaries();
		if (boundaries.length > 0) {
			roots.push({
				kind: 'boundaryGroup',
				data: boundaries[0]!, // placeholder — the group itself is virtual
			});
		}

		return roots;
	}

	private kindGroupTreeItem(group: SystemMapKindGroupNode): TreeItem {
		return {
			label: `${KIND_ICONS[group.nodeKind]} ${group.label}`,
			description: String(group.children.length),
			collapsibleState: TreeItemCollapsibleState.Expanded,
			contextValue: 'systemMapKindGroup',
		};
	}

	private boundaryGroupTreeItem(): TreeItem {
		const boundaries = this.viewModel.getTrustBoundaries();
		return {
			label: '🔒 Trust Boundaries',
			description: String(boundaries.length),
			collapsibleState: TreeItemCollapsibleState.Expanded,
			contextValue: 'systemMapBoundaryGroup',
		};
	}

	private nodeItemTreeItem(node: VMTreeNode): TreeItem {
		const icon = KIND_ICONS[node.kind];
		const desc = node.connectionCount > 0
			? `${node.connectionCount} connection(s)`
			: 'isolated';
		return {
			label: `${icon} ${node.label}`,
			description: desc,
			tooltip: node.filePath
				? `${node.label} (${node.kind}) — ${node.filePath}`
				: `${node.label} (${node.kind})`,
			collapsibleState: TreeItemCollapsibleState.None,
			contextValue: 'systemMapNode',
			command: {
				title: 'Show Impact',
				command: Commands.SYSTEM_MAP_SHOW_IMPACT,
				arguments: [node.id],
			},
		};
	}

	private boundaryItemTreeItem(boundary: TrustBoundaryTreeItem): TreeItem {
		return {
			label: `🔒 ${boundary.label}`,
			description: `${boundary.nodeCount} node(s)`,
			tooltip: boundary.description,
			collapsibleState: TreeItemCollapsibleState.None,
			contextValue: 'systemMapBoundary',
		};
	}
}
