// ---------------------------------------------------------------------------
// Agent Task Tree Data Provider
// ---------------------------------------------------------------------------
// Implements VS Code's TreeDataProvider<AgentTaskTreeNode> using the
// AgentTasksViewModel. Groups tasks by status (active first); leaf nodes
// open the agent task detail pane on click.
// ---------------------------------------------------------------------------

import {
	TreeItemCollapsibleState,
	type Disposable,
	type Event,
	type TreeDataProvider,
	type TreeItem,
} from '../vscodeTypes.ts';
import {
	type AgentTaskGroup,
	type AgentTaskTreeItem,
	AgentTasksViewModel,
} from '../viewModels/agentTasksViewModel.ts';
import { Commands } from '../commands.ts';

// ---------------------------------------------------------------------------
// Node discriminated union
// ---------------------------------------------------------------------------

export type AgentTaskGroupNode = { readonly kind: 'group'; readonly data: AgentTaskGroup };
export type AgentTaskItemNode = { readonly kind: 'item'; readonly data: AgentTaskTreeItem };
export type AgentTaskTreeNode = AgentTaskGroupNode | AgentTaskItemNode;

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

type TreeChangeListener = (element: AgentTaskTreeNode | undefined | null) => void;

export class AgentTaskTreeDataProvider implements TreeDataProvider<AgentTaskTreeNode> {
	private readonly viewModel: AgentTasksViewModel;
	private readonly changeListeners = new Set<TreeChangeListener>();
	private readonly vmSubscription: Disposable;

	readonly onDidChangeTreeData: Event<AgentTaskTreeNode | undefined | null>;

	constructor(viewModel: AgentTasksViewModel) {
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

	getTreeItem(element: AgentTaskTreeNode): TreeItem {
		if (element.kind === 'group') {
			return this.groupTreeItem(element.data);
		}
		return this.itemTreeItem(element.data);
	}

	getChildren(element?: AgentTaskTreeNode): AgentTaskTreeNode[] {
		if (!element) {
			return this.viewModel
				.getGroups()
				.map((g): AgentTaskGroupNode => ({ kind: 'group', data: g }));
		}

		if (element.kind === 'group') {
			return element.data.tasks.map(
				(t): AgentTaskItemNode => ({ kind: 'item', data: t }),
			);
		}

		return [];
	}

	getParent(element: AgentTaskTreeNode): AgentTaskTreeNode | undefined {
		if (element.kind === 'item') {
			const groups = this.viewModel.getGroups();
			const parent = groups.find(g =>
				g.tasks.some(t => t.id === element.data.id),
			);
			return parent ? { kind: 'group', data: parent } : undefined;
		}
		return undefined;
	}

	dispose(): void {
		this.vmSubscription.dispose();
		this.changeListeners.clear();
	}

	// ── Private helpers ───────────────────────────────────────────────────

	private groupTreeItem(group: AgentTaskGroup): TreeItem {
		return {
			label: group.label,
			collapsibleState: TreeItemCollapsibleState.Expanded,
			contextValue: 'agentTaskGroup',
		};
	}

	private itemTreeItem(task: AgentTaskTreeItem): TreeItem {
		const indicators: string[] = [];
		if (task.logEntryCount > 0) indicators.push(`📋 ${task.logEntryCount}`);
		if (task.isActive) indicators.push('🔄');

		const description = [task.priority, ...indicators].join(' · ');

		return {
			label: task.title,
			description,
			collapsibleState: TreeItemCollapsibleState.None,
			contextValue: 'agentTaskEntry',
			command: {
				command: Commands.AGENT_REFRESH,
				title: 'Open Task',
				arguments: [task.id],
			},
		};
	}
}
