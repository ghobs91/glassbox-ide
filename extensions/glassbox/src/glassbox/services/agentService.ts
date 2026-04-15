// ---------------------------------------------------------------------------
// Glassbox Agent Service
// ---------------------------------------------------------------------------
// Orchestrates AI agent task dispatch, lifecycle management, and log
// tracking through the agent orchestrator provider and state store.
// ---------------------------------------------------------------------------

import {
	AgentTaskStatus,
	type AgentTask,
	type ID,
} from '../domain/models.ts';
import type { AgentTaskResult, IAgentOrchestrator, Disposable } from '../domain/providers.ts';
import type { GlassboxStore } from '../state/store.ts';

export class AgentService {
	private readonly orchestrator: IAgentOrchestrator;
	private readonly store: GlassboxStore;
	private readonly subscriptions: Disposable[] = [];

	constructor(orchestrator: IAgentOrchestrator, store: GlassboxStore) {
		this.orchestrator = orchestrator;
		this.store = store;
	}

	/** Dispatch a task and start tracking it in the store. */
	async dispatchTask(task: AgentTask): Promise<AgentTask> {
		const dispatched = await this.orchestrator.dispatchTask(task);

		this.store.agentTasks.update(tasks => [...tasks, dispatched]);

		// Subscribe to updates for this task
		const sub = this.orchestrator.onTaskUpdate(dispatched.id, result => {
			this.applyTaskResult(dispatched.id, result);
		});
		this.subscriptions.push(sub);

		return dispatched;
	}

	/** Get current task status from the orchestrator and update the store. */
	async refreshTaskStatus(taskId: ID): Promise<AgentTaskResult> {
		const result = await this.orchestrator.getTaskStatus(taskId);
		this.applyTaskResult(taskId, result);
		return result;
	}

	/** Interrupt a running task. */
	async interruptTask(taskId: ID): Promise<AgentTaskResult> {
		const result = await this.orchestrator.interruptTask(taskId);
		this.applyTaskResult(taskId, result);
		return result;
	}

	/** Cancel a task entirely. */
	async cancelTask(taskId: ID): Promise<void> {
		await this.orchestrator.cancelTask(taskId);
		this.updateTaskStatus(taskId, AgentTaskStatus.Cancelled);
	}

	/** Get tasks filtered by status. */
	getTasksByStatus(status: AgentTaskStatus): AgentTask[] {
		return this.store.agentTasks.get().filter(t => t.status === status);
	}

	/** Get active tasks (not in a terminal state). */
	getActiveTasks(): AgentTask[] {
		const terminal = new Set([
			AgentTaskStatus.Closed,
			AgentTaskStatus.Cancelled,
			AgentTaskStatus.Merged,
		]);
		return this.store.agentTasks.get().filter(t => !terminal.has(t.status));
	}

	/** Get a single task by ID. */
	getTask(taskId: ID): AgentTask | undefined {
		return this.store.agentTasks.get().find(t => t.id === taskId);
	}

	/** Approve a task that is awaiting review. */
	approveTask(taskId: ID): void {
		const task = this.getTask(taskId);
		if (!task) {
			throw new Error(`Task not found: ${taskId}`);
		}
		if (task.status !== AgentTaskStatus.AwaitingReview) {
			throw new Error(
				`Cannot approve task in status ${task.status}. Must be ${AgentTaskStatus.AwaitingReview}.`,
			);
		}
		this.updateTaskStatus(taskId, AgentTaskStatus.Approved);
	}

	/** Clean up all orchestrator subscriptions. */
	dispose(): void {
		for (const sub of this.subscriptions) {
			sub.dispose();
		}
		this.subscriptions.length = 0;
	}

	// --- Private ---

	private applyTaskResult(taskId: ID, result: AgentTaskResult): void {
		this.store.agentTasks.update(tasks =>
			tasks.map(t =>
				t.id === taskId
					? {
						...t,
						status: result.status,
						agentLog: [...t.agentLog, ...result.log],
						completedAt: this.isTerminal(result.status)
							? new Date().toISOString()
							: t.completedAt,
					}
					: t,
			),
		);
	}

	private updateTaskStatus(taskId: ID, status: AgentTaskStatus): void {
		this.store.agentTasks.update(tasks =>
			tasks.map(t =>
				t.id === taskId
					? {
						...t,
						status,
						completedAt: this.isTerminal(status) ? new Date().toISOString() : t.completedAt,
					}
					: t,
			),
		);
	}

	private isTerminal(status: AgentTaskStatus): boolean {
		return [
			AgentTaskStatus.Closed,
			AgentTaskStatus.Cancelled,
			AgentTaskStatus.Merged,
		].includes(status);
	}
}
