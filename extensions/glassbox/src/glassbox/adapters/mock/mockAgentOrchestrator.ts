// ---------------------------------------------------------------------------
// MockAgentOrchestrator
// ---------------------------------------------------------------------------
// Simulates agent task dispatch, execution, and interruption.
// ---------------------------------------------------------------------------

import {
	AgentLogEntryKind,
	AgentTaskStatus,
	type AgentLogEntry,
	type AgentTask,
	type ID,
} from '../../domain/models.ts';
import type {
	AgentTaskResult,
	Disposable,
	IAgentOrchestrator,
} from '../../domain/providers.ts';

export class MockAgentOrchestrator implements IAgentOrchestrator {
	readonly providerId = 'mock-agent';

	private tasks: Map<ID, AgentTask> = new Map();
	private listeners: Map<ID, Array<(result: AgentTaskResult) => void>> = new Map();
	private latencyMs: number;

	constructor(options?: { latencyMs?: number }) {
		this.latencyMs = options?.latencyMs ?? 300;
	}

	async dispatchTask(task: AgentTask): Promise<AgentTask> {
		await this.simulateLatency();
		const now = new Date().toISOString();

		const dispatched: AgentTask = {
			...task,
			status: AgentTaskStatus.Dispatched,
			agentLog: [
				...task.agentLog,
				{
					id: `log-${Date.now()}`,
					taskId: task.id,
					kind: AgentLogEntryKind.Info,
					timestamp: now,
					message: `[MockAgent] Task "${task.title}" dispatched for processing.`,
				},
			],
		};

		this.tasks.set(task.id, dispatched);

		// Simulate async progress
		this.simulateProgress(task.id);

		return dispatched;
	}

	async getTaskStatus(taskId: ID): Promise<AgentTaskResult> {
		await this.simulateLatency();
		const task = this.tasks.get(taskId);
		if (!task) {
			throw new Error(`Task not found: ${taskId}`);
		}
		return {
			taskId,
			status: task.status,
			log: task.agentLog,
			producedFiles: [],
		};
	}

	async interruptTask(taskId: ID): Promise<AgentTaskResult> {
		await this.simulateLatency();
		const task = this.tasks.get(taskId);
		if (!task) {
			throw new Error(`Task not found: ${taskId}`);
		}
		const now = new Date().toISOString();
		const interrupted: AgentTask = {
			...task,
			status: AgentTaskStatus.Blocked,
			agentLog: [
				...task.agentLog,
				{
					id: `log-${Date.now()}`,
					taskId,
					kind: AgentLogEntryKind.HumanIntervention,
					timestamp: now,
					message: '[MockAgent] Task interrupted by human operator.',
				},
			],
		};
		this.tasks.set(taskId, interrupted);
		this.notifyListeners(taskId, interrupted);

		return {
			taskId,
			status: interrupted.status,
			log: interrupted.agentLog,
			producedFiles: [],
		};
	}

	async cancelTask(taskId: ID): Promise<void> {
		await this.simulateLatency();
		const task = this.tasks.get(taskId);
		if (!task) {
			throw new Error(`Task not found: ${taskId}`);
		}
		const now = new Date().toISOString();
		const cancelled: AgentTask = {
			...task,
			status: AgentTaskStatus.Cancelled,
			agentLog: [
				...task.agentLog,
				{
					id: `log-${Date.now()}`,
					taskId,
					kind: AgentLogEntryKind.Info,
					timestamp: now,
					message: '[MockAgent] Task cancelled.',
				},
			],
		};
		this.tasks.set(taskId, cancelled);
		this.notifyListeners(taskId, cancelled);
	}

	onTaskUpdate(taskId: ID, listener: (result: AgentTaskResult) => void): Disposable {
		const existing = this.listeners.get(taskId) ?? [];
		existing.push(listener);
		this.listeners.set(taskId, existing);
		return {
			dispose: () => {
				const list = this.listeners.get(taskId);
				if (list) {
					const idx = list.indexOf(listener);
					if (idx >= 0) {
						list.splice(idx, 1);
					}
				}
			},
		};
	}

	async healthCheck(): Promise<boolean> {
		return true;
	}

	private notifyListeners(taskId: ID, task: AgentTask): void {
		const taskListeners = this.listeners.get(taskId);
		if (taskListeners) {
			const result: AgentTaskResult = {
				taskId,
				status: task.status,
				log: task.agentLog,
				producedFiles: [],
			};
			for (const listener of taskListeners) {
				listener(result);
			}
		}
	}

	private simulateProgress(taskId: ID): void {
		const stages: Array<{ status: AgentTaskStatus; message: string; delayMs: number }> = [
			{ status: AgentTaskStatus.Analyzing, message: '[MockAgent] Analyzing task requirements...', delayMs: 500 },
			{ status: AgentTaskStatus.Implementing, message: '[MockAgent] Implementing changes...', delayMs: 1000 },
			{ status: AgentTaskStatus.Testing, message: '[MockAgent] Running verification checks...', delayMs: 500 },
			{ status: AgentTaskStatus.AwaitingReview, message: '[MockAgent] Implementation complete. Awaiting human review.', delayMs: 200 },
		];

		let cumulative = 0;
		for (const stage of stages) {
			cumulative += stage.delayMs;
			setTimeout(() => {
				const task = this.tasks.get(taskId);
				if (!task || task.status === AgentTaskStatus.Blocked || task.status === AgentTaskStatus.Cancelled) {
					return; // Task was interrupted or cancelled
				}
				const now = new Date().toISOString();
				const logEntry: AgentLogEntry = {
					id: `log-${Date.now()}`,
					taskId,
					kind: AgentLogEntryKind.Action,
					timestamp: now,
					message: stage.message,
				};
				const updated: AgentTask = {
					...task,
					status: stage.status,
					agentLog: [...task.agentLog, logEntry],
				};
				this.tasks.set(taskId, updated);
				this.notifyListeners(taskId, updated);
			}, cumulative);
		}
	}

	private simulateLatency(): Promise<void> {
		return new Promise(resolve => setTimeout(resolve, this.latencyMs));
	}
}
