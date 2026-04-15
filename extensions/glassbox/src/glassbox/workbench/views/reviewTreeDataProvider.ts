// ---------------------------------------------------------------------------
// Review Tree Data Provider
// ---------------------------------------------------------------------------
// Implements VS Code's TreeDataProvider<ReviewTreeNode> using the
// ReviewQueueViewModel. Groups review items by change type (added, modified,
// deleted); items are leaf nodes that open the review desk pane on click.
// ---------------------------------------------------------------------------

import {
	TreeItemCollapsibleState,
	type Disposable,
	type Event,
	type TreeDataProvider,
	type TreeItem,
} from '../vscodeTypes.ts';
import { type ReviewTreeItem, type ReviewSummary, ReviewQueueViewModel } from '../viewModels/reviewQueueViewModel.ts';
import { Commands } from '../commands.ts';

// ---------------------------------------------------------------------------
// Node discriminated union
// ---------------------------------------------------------------------------

export type ReviewGroupNode = {
	readonly kind: 'group';
	readonly changeType: 'added' | 'modified' | 'deleted';
	readonly label: string;
	readonly children: ReviewTreeItem[];
};

export type ReviewItemNode = {
	readonly kind: 'item';
	readonly data: ReviewTreeItem;
};

export type ReviewTreeNode = ReviewGroupNode | ReviewItemNode;

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const CHANGE_TYPE_LABELS: Record<string, string> = {
	added: 'Added',
	modified: 'Modified',
	deleted: 'Deleted',
};

const CHANGE_TYPE_ICONS: Record<string, string> = {
	added: '➕',
	modified: '✏️',
	deleted: '🗑️',
};

const CHANGE_TYPE_ORDER: readonly string[] = ['modified', 'added', 'deleted'];

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

type TreeChangeListener = (element: ReviewTreeNode | undefined | null) => void;

export class ReviewTreeDataProvider implements TreeDataProvider<ReviewTreeNode> {
	private readonly viewModel: ReviewQueueViewModel;
	private readonly changeListeners = new Set<TreeChangeListener>();
	private readonly vmSubscription: Disposable;

	readonly onDidChangeTreeData: Event<ReviewTreeNode | undefined | null>;

	constructor(viewModel: ReviewQueueViewModel) {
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

	getTreeItem(element: ReviewTreeNode): TreeItem {
		if (element.kind === 'group') {
			return this.groupTreeItem(element);
		}
		return this.itemTreeItem(element.data);
	}

	getChildren(element?: ReviewTreeNode): ReviewTreeNode[] {
		if (!element) {
			return this.getRootGroups();
		}

		if (element.kind === 'group') {
			return element.children.map(
				(item): ReviewItemNode => ({ kind: 'item', data: item }),
			);
		}

		return [];
	}

	getParent(element: ReviewTreeNode): ReviewTreeNode | undefined {
		if (element.kind === 'item') {
			const roots = this.getRootGroups();
			return roots.find(g =>
				g.children.some(c => c.id === element.data.id),
			);
		}
		return undefined;
	}

	// ── Disposal ────────────────────────────────────────────────────────────

	dispose(): void {
		this.vmSubscription.dispose();
		this.changeListeners.clear();
	}

	// ── Private helpers ─────────────────────────────────────────────────────

	private getRootGroups(): ReviewGroupNode[] {
		const items = this.viewModel.getItems();
		const grouped = new Map<string, ReviewTreeItem[]>();

		for (const item of items) {
			const list = grouped.get(item.changeType);
			if (list) {
				list.push(item);
			} else {
				grouped.set(item.changeType, [item]);
			}
		}

		const groups: ReviewGroupNode[] = [];
		for (const ct of CHANGE_TYPE_ORDER) {
			const children = grouped.get(ct);
			if (children && children.length > 0) {
				groups.push({
					kind: 'group',
					changeType: ct as 'added' | 'modified' | 'deleted',
					label: CHANGE_TYPE_LABELS[ct] ?? ct,
					children,
				});
			}
		}

		return groups;
	}

	private groupTreeItem(group: ReviewGroupNode): TreeItem {
		const icon = CHANGE_TYPE_ICONS[group.changeType] ?? '📄';
		return {
			label: `${icon} ${group.label}`,
			description: String(group.children.length),
			tooltip: `${group.children.length} ${group.label.toLowerCase()} file(s)`,
			collapsibleState: group.children.length > 0
				? TreeItemCollapsibleState.Expanded
				: TreeItemCollapsibleState.None,
			contextValue: 'reviewGroup',
		};
	}

	private itemTreeItem(item: ReviewTreeItem): TreeItem {
		const securityBadge = item.hasSecurityDelta ? '🔒 ' : '';
		const signedBadge = item.isSigned ? '✅ ' : '';
		const progress = item.checklistTotal > 0
			? `${item.checklistChecked}/${item.checklistTotal}`
			: 'no checks';

		return {
			label: `${securityBadge}${signedBadge}${item.filePath}`,
			description: progress,
			tooltip: `${item.filePath} — ${item.changeType} — ${progress} checked${item.hasSecurityDelta ? ' — has security findings' : ''}${item.isSigned ? ' — signed off' : ''}`,
			collapsibleState: TreeItemCollapsibleState.None,
			contextValue: item.isSigned ? 'reviewItemSigned' : item.hasSecurityDelta ? 'reviewItemSecurity' : 'reviewItem',
			command: {
				title: 'Open Review',
				command: Commands.REVIEW_LOAD_DIFF,
				arguments: [item.id],
			},
		};
	}
}
