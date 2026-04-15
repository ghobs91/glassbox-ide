// ---------------------------------------------------------------------------
// Spec Tree Data Provider
// ---------------------------------------------------------------------------
// Implements VS Code's TreeDataProvider<SpecTreeNode> interface using the
// SpecExplorerViewModel. Groups specs by status; items are leaf nodes that
// open the spec editor on click.
// ---------------------------------------------------------------------------

import {
	TreeItemCollapsibleState,
	type Disposable,
	type Event,
	type TreeDataProvider,
	type TreeItem,
} from '../vscodeTypes.ts';
import { type SpecTreeGroup, type SpecTreeItem, SpecExplorerViewModel } from '../viewModels/specExplorerViewModel.ts';
import { Commands } from '../commands.ts';

// ---------------------------------------------------------------------------
// Node discriminated union
// ---------------------------------------------------------------------------

export type SpecGroupNode = { readonly kind: 'group'; readonly data: SpecTreeGroup };
export type SpecItemNode = { readonly kind: 'item'; readonly data: SpecTreeItem };
export type SpecTreeNode = SpecGroupNode | SpecItemNode;

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

type TreeChangeListener = (element: SpecTreeNode | undefined | null) => void;

export class SpecTreeDataProvider implements TreeDataProvider<SpecTreeNode> {
	private readonly viewModel: SpecExplorerViewModel;
	private readonly changeListeners = new Set<TreeChangeListener>();
	private readonly vmSubscription: Disposable;

	readonly onDidChangeTreeData: Event<SpecTreeNode | undefined | null>;

	constructor(viewModel: SpecExplorerViewModel) {
		this.viewModel = viewModel;

		// Wire VS Code's Event<T> pattern to the view model's change notifications.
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

		// Re-fire when the view model detects store changes.
		this.vmSubscription = this.viewModel.onDidChange(() => {
			for (const listener of this.changeListeners) {
				listener(undefined); // undefined = refresh from root
			}
		});
	}

	// ── TreeDataProvider implementation ────────────────────────────────────

	getTreeItem(element: SpecTreeNode): TreeItem {
		if (element.kind === 'group') {
			return this.groupTreeItem(element.data);
		}
		return this.itemTreeItem(element.data);
	}

	getChildren(element?: SpecTreeNode): SpecTreeNode[] {
		if (!element) {
			// Root level: return status groups (skip empty groups)
			return this.viewModel
				.getGroups()
				.map((g): SpecGroupNode => ({ kind: 'group', data: g }));
		}

		if (element.kind === 'group') {
			return element.data.specs.map((s): SpecItemNode => ({ kind: 'item', data: s }));
		}

		return []; // Items are leaf nodes
	}

	getParent(element: SpecTreeNode): SpecTreeNode | undefined {
		if (element.kind === 'item') {
			const groups = this.viewModel.getGroups();
			const parent = groups.find(g => g.specs.some(s => s.id === element.data.id));
			return parent ? { kind: 'group', data: parent } : undefined;
		}
		return undefined; // Groups have no parent
	}

	// ── Disposal ────────────────────────────────────────────────────────────

	dispose(): void {
		this.vmSubscription.dispose();
		this.changeListeners.clear();
	}

	// ── Private helpers ─────────────────────────────────────────────────────

	private groupTreeItem(group: SpecTreeGroup): TreeItem {
		return {
			label: group.label,
			description: String(group.count),
			tooltip: `${group.count} spec(s)`,
			collapsibleState: group.count > 0
				? TreeItemCollapsibleState.Expanded
				: TreeItemCollapsibleState.None,
			contextValue: 'specGroup',
		};
	}

	private itemTreeItem(item: SpecTreeItem): TreeItem {
		const taskSuffix = item.linkedTaskCount > 0
			? ` · ${item.linkedTaskCount} task${item.linkedTaskCount === 1 ? '' : 's'}`
			: '';
		return {
			label: item.title,
			description: item.owner,
			tooltip: `${item.type}${taskSuffix}`,
			collapsibleState: TreeItemCollapsibleState.None,
			contextValue: 'specItem',
			command: {
				title: 'Open Spec',
				command: Commands.SPEC_OPEN,
				arguments: [item.id],
			},
		};
	}
}
