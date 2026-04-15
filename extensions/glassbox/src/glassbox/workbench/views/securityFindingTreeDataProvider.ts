// ---------------------------------------------------------------------------
// Security Finding Tree Data Provider
// ---------------------------------------------------------------------------
// Implements VS Code's TreeDataProvider<SecurityTreeNode> using the
// SecuritySummaryViewModel. Groups findings by severity; items are leaf
// nodes that open the security detail pane on click.
// ---------------------------------------------------------------------------

import {
	TreeItemCollapsibleState,
	type Disposable,
	type Event,
	type TreeDataProvider,
	type TreeItem,
} from '../vscodeTypes.ts';
import { type FindingGroup, type FindingTreeItem, SecuritySummaryViewModel } from '../viewModels/securitySummaryViewModel.ts';
import { Commands } from '../commands.ts';

// ---------------------------------------------------------------------------
// Node discriminated union
// ---------------------------------------------------------------------------

export type SecurityGroupNode = { readonly kind: 'group'; readonly data: FindingGroup };
export type SecurityItemNode = { readonly kind: 'item'; readonly data: FindingTreeItem };
export type SecurityTreeNode = SecurityGroupNode | SecurityItemNode;

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

type TreeChangeListener = (element: SecurityTreeNode | undefined | null) => void;

export class SecurityFindingTreeDataProvider implements TreeDataProvider<SecurityTreeNode> {
	private readonly viewModel: SecuritySummaryViewModel;
	private readonly changeListeners = new Set<TreeChangeListener>();
	private readonly vmSubscription: Disposable;

	readonly onDidChangeTreeData: Event<SecurityTreeNode | undefined | null>;

	constructor(viewModel: SecuritySummaryViewModel) {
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

	getTreeItem(element: SecurityTreeNode): TreeItem {
		if (element.kind === 'group') {
			return this.groupTreeItem(element.data);
		}
		return this.itemTreeItem(element.data);
	}

	getChildren(element?: SecurityTreeNode): SecurityTreeNode[] {
		if (!element) {
			return this.viewModel
				.getGroups()
				.map((g): SecurityGroupNode => ({ kind: 'group', data: g }));
		}

		if (element.kind === 'group') {
			return element.data.findings.map(
				(f): SecurityItemNode => ({ kind: 'item', data: f }),
			);
		}

		return [];
	}

	getParent(element: SecurityTreeNode): SecurityTreeNode | undefined {
		if (element.kind === 'item') {
			const groups = this.viewModel.getGroups();
			const parent = groups.find(g =>
				g.findings.some(f => f.id === element.data.id),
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

	private groupTreeItem(group: FindingGroup): TreeItem {
		return {
			label: group.label,
			description: String(group.count),
			tooltip: `${group.count} ${group.severity} finding(s)`,
			collapsibleState: group.count > 0
				? TreeItemCollapsibleState.Expanded
				: TreeItemCollapsibleState.None,
			contextValue: 'securityGroup',
		};
	}

	private itemTreeItem(item: FindingTreeItem): TreeItem {
		const blocking = item.isBlocking ? '🛑 ' : '';
		return {
			label: `${blocking}${item.category}`,
			description: item.status,
			tooltip: item.description,
			collapsibleState: TreeItemCollapsibleState.None,
			contextValue: item.isBlocking ? 'securityFindingBlocking' : 'securityFinding',
			command: {
				title: 'Open Finding',
				command: Commands.SECURITY_SCAN_FILE, // Opens detail view for this finding
				arguments: [item.id],
			},
		};
	}
}
