// ---------------------------------------------------------------------------
// Agent Tasks View Model
// ---------------------------------------------------------------------------
// Transforms agent task state into a status-grouped tree for the sidebar.
// ---------------------------------------------------------------------------

import {
	AgentTaskStatus,
	type AgentTask,
	type ID,
} from '../../domain/models.ts';
import type { GlassboxStore } from '../../state/store.ts';
import type { Disposable } from '../vscodeTypes.ts';

export interface AgentTaskGroup {
	readonly status: AgentTaskStatus;
	readonly label: string;
	readonly tasks: readonly AgentTaskTreeItem[];
	readonly count: number;
}

export interface AgentTaskTreeItem {
	readonly id: ID;
	readonly title: string;
	readonly status: AgentTaskStatus;
	readonly priority: string;
	readonly logEntryCount: number;
	readonly isActive: boolean;
}

type ChangeListener = () => void;

const TERMINAL_STATUSES = new Set([
	AgentTaskStatus.Closed,
	AgentTaskStatus.Cancelled,
	AgentTaskStatus.Merged,
]);

const STATUS_ORDER: AgentTaskStatus[] = [
	AgentTaskStatus.Implementing,
	AgentTaskStatus.Analyzing,
	AgentTaskStatus.Testing,
	AgentTaskStatus.AwaitingReview,
	AgentTaskStatus.Dispatched,
	AgentTaskStatus.Queued,
	AgentTaskStatus.Approved,
	AgentTaskStatus.Blocked,
	AgentTaskStatus.Merged,
	AgentTaskStatus.Closed,
	AgentTaskStatus.Cancelled,
];

export class AgentTasksViewModel {
	private readonly store: GlassboxStore;
	private readonly listeners = new Set<ChangeListener>();
	private subscription: Disposable | null = null;

	constructor(store: GlassboxStore) {
		this.store = store;
	}

	activate(): void {
		this.subscription = this.store.agentTasks.subscribe(() => {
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

	/** Get tasks grouped by status, active statuses first. */
	getGroups(): AgentTaskGroup[] {
		const tasks = this.store.agentTasks.get();

		return STATUS_ORDER.map(status => {
			const matching = tasks.filter(t => t.status === status);
			return {
				status,
				label: `${this.statusIcon(status)} ${this.statusLabel(status)} (${matching.length})`,
				count: matching.length,
				tasks: matching.map(t => this.toTreeItem(t)),
			};
		}).filter(g => g.count > 0);
	}

	/** Count of active (non-terminal) tasks. */
	getActiveCount(): number {
		return this.store.agentTasks.get().filter(
			t => !TERMINAL_STATUSES.has(t.status),
		).length;
	}

	/** Count of tasks awaiting human review. */
	getAwaitingReviewCount(): number {
		return this.store.agentTasks.get().filter(
			t => t.status === AgentTaskStatus.AwaitingReview,
		).length;
	}

	private toTreeItem(task: AgentTask): AgentTaskTreeItem {
		return {
			id: task.id,
			title: task.title,
			status: task.status,
			priority: task.priority,
			logEntryCount: task.agentLog.length,
			isActive: !TERMINAL_STATUSES.has(task.status),
		};
	}

	private statusIcon(status: AgentTaskStatus): string {
		const icons: Record<AgentTaskStatus, string> = {
			[AgentTaskStatus.Queued]: '⏳',
			[AgentTaskStatus.Dispatched]: '📤',
			[AgentTaskStatus.Analyzing]: '🔍',
			[AgentTaskStatus.Implementing]: '⚙️',
			[AgentTaskStatus.Testing]: '🧪',
			[AgentTaskStatus.AwaitingReview]: '👁',
			[AgentTaskStatus.Approved]: '✅',
			[AgentTaskStatus.Merged]: '🔀',
			[AgentTaskStatus.Closed]: '📦',
			[AgentTaskStatus.Blocked]: '🚫',
			[AgentTaskStatus.Cancelled]: '❌',
		};
		return icons[status];
	}

	private statusLabel(status: AgentTaskStatus): string {
		const labels: Record<AgentTaskStatus, string> = {
			[AgentTaskStatus.Queued]: 'Queued',
			[AgentTaskStatus.Dispatched]: 'Dispatched',
			[AgentTaskStatus.Analyzing]: 'Analyzing',
			[AgentTaskStatus.Implementing]: 'Implementing',
			[AgentTaskStatus.Testing]: 'Testing',
			[AgentTaskStatus.AwaitingReview]: 'Awaiting Review',
			[AgentTaskStatus.Approved]: 'Approved',
			[AgentTaskStatus.Merged]: 'Merged',
			[AgentTaskStatus.Closed]: 'Closed',
			[AgentTaskStatus.Blocked]: 'Blocked',
			[AgentTaskStatus.Cancelled]: 'Cancelled',
		};
		return labels[status];
	}
}
