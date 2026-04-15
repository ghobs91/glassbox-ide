// ---------------------------------------------------------------------------
// Transparency Log Tree Data Provider
// ---------------------------------------------------------------------------
// Implements VS Code's TreeDataProvider<TransparencyTreeNode> using the
// TransparencyLogViewModel. Groups explanations by kind (diff, selection,
// function, file); items are leaf nodes that open the transparency detail
// pane on click.
// ---------------------------------------------------------------------------

import {
	TreeItemCollapsibleState,
	type Disposable,
	type Event,
	type TreeDataProvider,
	type TreeItem,
} from '../vscodeTypes.ts';
import {
	type ExplanationGroup,
	type ExplanationListItem,
	TransparencyLogViewModel,
} from '../viewModels/transparencyLogViewModel.ts';
import { Commands } from '../commands.ts';

// ---------------------------------------------------------------------------
// Node discriminated union
// ---------------------------------------------------------------------------

export type TransparencyGroupNode = { readonly kind: 'group'; readonly data: ExplanationGroup };
export type TransparencyItemNode = { readonly kind: 'item'; readonly data: ExplanationListItem };
export type TransparencyTreeNode = TransparencyGroupNode | TransparencyItemNode;

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

type TreeChangeListener = (element: TransparencyTreeNode | undefined | null) => void;

export class TransparencyLogTreeDataProvider implements TreeDataProvider<TransparencyTreeNode> {
	private readonly viewModel: TransparencyLogViewModel;
	private readonly changeListeners = new Set<TreeChangeListener>();
	private readonly vmSubscription: Disposable;

	readonly onDidChangeTreeData: Event<TransparencyTreeNode | undefined | null>;

	constructor(viewModel: TransparencyLogViewModel) {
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

	getTreeItem(element: TransparencyTreeNode): TreeItem {
		if (element.kind === 'group') {
			return this.groupTreeItem(element.data);
		}
		return this.itemTreeItem(element.data);
	}

	getChildren(element?: TransparencyTreeNode): TransparencyTreeNode[] {
		if (!element) {
			return this.viewModel
				.getGroups()
				.map((g): TransparencyGroupNode => ({ kind: 'group', data: g }));
		}

		if (element.kind === 'group') {
			return element.data.entries.map(
				(e): TransparencyItemNode => ({ kind: 'item', data: e }),
			);
		}

		return [];
	}

	getParent(element: TransparencyTreeNode): TransparencyTreeNode | undefined {
		if (element.kind === 'item') {
			const groups = this.viewModel.getGroups();
			const parent = groups.find(g =>
				g.entries.some(e => e.id === element.data.id),
			);
			return parent ? { kind: 'group', data: parent } : undefined;
		}
		return undefined;
	}

	// ── Disposal ────────────────────────────────────────────────────────────

	dispose(): void {
		this.vmSubscription.dispose();
		this.changeListeners.clear();
	}

	// ── Private helpers ─────────────────────────────────────────────────────

	private kindIcon(kind: ExplanationGroup['kind']): string {
		const icons: Record<ExplanationGroup['kind'], string> = {
			diff: '📝',
			selection: '🔍',
			function: '⚡',
			file: '📄',
		};
		return icons[kind];
	}

	private groupTreeItem(group: ExplanationGroup): TreeItem {
		return {
			label: group.label,
			description: String(group.count),
			tooltip: `${group.count} ${group.kind} explanation(s)`,
			collapsibleState: group.count > 0
				? TreeItemCollapsibleState.Expanded
				: TreeItemCollapsibleState.None,
			contextValue: 'transparencyGroup',
		};
	}

	private itemTreeItem(item: ExplanationListItem): TreeItem {
		const icon = this.kindIcon(item.kind);
		const indicators: string[] = [];
		if (item.hasDataFlow) indicators.push('🔀');
		if (item.hasExecutionPath) indicators.push('🛤️');
		const suffix = indicators.length > 0 ? ` ${indicators.join('')}` : '';
		return {
			label: `${icon} ${item.summary}${suffix}`,
			description: `${item.fileCount} file(s)`,
			tooltip: `${item.kind} explanation — ${item.fileCount} file(s), ${item.functionCount} function(s)`,
			collapsibleState: TreeItemCollapsibleState.None,
			contextValue: 'transparencyEntry',
			command: {
				title: 'View Explanation',
				command: Commands.TRANSPARENCY_EXPLAIN_DIFF, // Opens detail view
				arguments: [item.id],
			},
		};
	}
}
