// ---------------------------------------------------------------------------
// Agent Queue Controller
// ---------------------------------------------------------------------------
// Wires the Agent Queue webview (sidebar panel) to the AgentService and store.
// Handles task dispatch, cancellation, interruption, approval, and status.
// ---------------------------------------------------------------------------

import type { AgentService } from '../../services/agentService.ts';
import type { GlassboxStore } from '../../state/store.ts';
import { AgentTasksViewModel } from '../viewModels/agentTasksViewModel.ts';
import { getAgentQueueWebviewHtml } from '../views/agentQueueWebview.ts';
import { isFromQueueMessage, type FromQueueMessage, type ToQueueMessage } from '../views/agentQueueMessages.ts';
import { WebviewController } from './webviewController.ts';
import { AgentTaskStatus } from '../../domain/models.ts';

export class AgentQueueController extends WebviewController {
	private readonly viewModel: AgentTasksViewModel;

	constructor(
		private readonly agentService: AgentService,
		private readonly store: GlassboxStore,
	) {
		super();
		this.viewModel = new AgentTasksViewModel(store);
	}

	protected getHtml(nonce: string): string {
		return getAgentQueueWebviewHtml(nonce);
	}

	protected onReady(): void {
		this.viewModel.activate();
		this.disposables.push(this.viewModel.onDidChange(() => this.pushState()));
		this.pushState();
	}

	protected onMessage(msg: unknown): void {
		if (!isFromQueueMessage(msg)) return;
		const message = msg as FromQueueMessage;

		switch (message.type) {
			case 'dispatchTask':
				void this.handleDispatch(message);
				break;
			case 'cancelTask':
				void this.handleCancel(message.taskId);
				break;
			case 'interruptTask':
				void this.handleInterrupt(message.taskId);
				break;
			case 'approveTask':
				this.agentService.approveTask(message.taskId);
				break;
			case 'refreshTask':
				void this.handleRefresh(message.taskId);
				break;
			case 'openTaskDetail':
				// Delegate to editor pane opening
				break;
			default:
				break;
		}
	}

	private async handleDispatch(message: FromQueueMessage & { type: 'dispatchTask' }): Promise<void> {
		try {
			const task = await this.agentService.dispatchTask({
				id: crypto.randomUUID(),
				title: message.title,
				description: message.description,
				priority: message.priority,
				status: AgentTaskStatus.Queued,
				createdAt: new Date().toISOString(),
				createdBy: 'user',
				specLink: message.specLink,
				constraints: [],
				expectedOutputs: [],
				securityChecklist: [],
				verificationChecklist: [],
				agentLog: [],
			});
			void this.postMessage({
				type: 'dispatchResult',
				taskId: task.id,
				success: true,
			} satisfies ToQueueMessage);
		} catch (err) {
			void this.postMessage({
				type: 'dispatchResult',
				taskId: '',
				success: false,
				error: err instanceof Error ? err.message : 'Dispatch failed',
			} satisfies ToQueueMessage);
		}
	}

	private async handleCancel(taskId: string): Promise<void> {
		await this.agentService.cancelTask(taskId);
		void this.postMessage({
			type: 'taskUpdated',
			taskId,
			status: AgentTaskStatus.Cancelled,
		} satisfies ToQueueMessage);
	}

	private async handleInterrupt(taskId: string): Promise<void> {
		await this.agentService.interruptTask(taskId);
		const updated = this.agentService.getTask(taskId);
		if (updated) {
			void this.postMessage({
				type: 'taskUpdated',
				taskId,
				status: updated.status,
			} satisfies ToQueueMessage);
		}
	}

	private async handleRefresh(taskId: string): Promise<void> {
		const result = await this.agentService.refreshTaskStatus(taskId);
		void this.postMessage({
			type: 'taskUpdated',
			taskId,
			status: result.status,
		} satisfies ToQueueMessage);
	}

	private pushState(): void {
		const groups = this.viewModel.getGroups();
		const activeCount = this.viewModel.getActiveCount();
		const awaitingReviewCount = this.viewModel.getAwaitingReviewCount();
		void this.postMessage({
			type: 'queueState',
			groups,
			activeCount,
			awaitingReviewCount,
		} satisfies ToQueueMessage);
	}

	override dispose(): void {
		this.viewModel.dispose();
		super.dispose();
	}
}
