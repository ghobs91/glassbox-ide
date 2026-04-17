// ---------------------------------------------------------------------------
// Transparency Panel Controller
// ---------------------------------------------------------------------------
// Wires the Transparency Panel webview (Live Console tab) to the
// TransparencyService and store. Handles explanation requests, filtering,
// and log management.
// ---------------------------------------------------------------------------

import type { TransparencyService } from '../../services/transparencyService.ts';
import type { GlassboxStore } from '../../state/store.ts';
import { TransparencyLogViewModel } from '../viewModels/transparencyLogViewModel.ts';
import { getTransparencyPanelWebviewHtml } from '../views/transparencyPanelWebview.ts';
import { getAgentQueueWebviewHtml } from '../views/agentQueueWebview.ts';
import { createTabbedWebviewHtml } from '../views/tabbedWebviewFactory.ts';
import { isFromPanelMessage, type FromPanelMessage, type ToPanelMessage } from '../views/transparencyPanelMessages.ts';
import { WebviewController } from './webviewController.ts';

/**
 * Combined Transparency + Agent Queue controller ("Agent Console").
 *
 * Serves a tabbed webview with "Transparency" and "Queue" tabs.
 * Transparency messages from the first tab are handled by this controller;
 * the Agent Queue tab is self-contained.
 */
export class TransparencyPanelController extends WebviewController {
	private readonly viewModel: TransparencyLogViewModel;

	constructor(
		private readonly transparencyService: TransparencyService,
		private readonly store: GlassboxStore,
	) {
		super();
		this.viewModel = new TransparencyLogViewModel(store);
	}

	protected getHtml(nonce: string): string {
		return createTabbedWebviewHtml(nonce,
			{ label: 'Transparency', prefix: 'tp-', getHtml: getTransparencyPanelWebviewHtml },
			{ label: 'Queue', prefix: 'aq-', getHtml: getAgentQueueWebviewHtml },
		);
	}

	protected onReady(): void {
		this.viewModel.activate();
		this.disposables.push(this.viewModel.onDidChange(() => this.pushState()));
		this.pushState();
	}

	protected onMessage(msg: unknown): void {
		if (!isFromPanelMessage(msg)) return;
		const message = msg as FromPanelMessage;

		switch (message.type) {
			case 'requestExplainDiff':
				void this.handleExplainDiff();
				break;
			case 'requestExplainSelection':
				void this.handleExplainSelection(message);
				break;
			case 'clearLog':
				this.transparencyService.clearLog();
				void this.postMessage({ type: 'logCleared' } satisfies ToPanelMessage);
				break;
			case 'applyFilter':
				this.viewModel.setFilter(message.criteria);
				this.pushFilteredState();
				break;
			case 'clearFilter':
				this.viewModel.clearFilter();
				this.pushState();
				break;
			case 'openExplanation':
			case 'openFile':
				// Delegate to workbench
				break;
			default:
				break;
		}
	}

	private async handleExplainDiff(): Promise<void> {
		const explanation = await this.transparencyService.explainDiff();
		void this.postMessage({
			type: 'explanationAdded',
			entry: explanation,
		} satisfies ToPanelMessage);
	}

	private async handleExplainSelection(
		message: FromPanelMessage & { type: 'requestExplainSelection' },
	): Promise<void> {
		const explanation = await this.transparencyService.explainSelection(
			message.filePath,
			message.lineRange,
			message.code,
		);
		void this.postMessage({
			type: 'explanationAdded',
			entry: explanation,
		} satisfies ToPanelMessage);
	}

	private pushState(): void {
		const groups = this.viewModel.getGroups();
		const totalCount = this.viewModel.getCount();
		const filteredCount = this.viewModel.getFilteredCount();
		void this.postMessage({
			type: 'panelState',
			groups,
			totalCount,
			filteredCount,
		} satisfies ToPanelMessage);
	}

	private pushFilteredState(): void {
		const groups = this.viewModel.getGroups();
		const filteredCount = this.viewModel.getFilteredCount();
		void this.postMessage({
			type: 'filterResult',
			groups,
			filteredCount,
		} satisfies ToPanelMessage);
	}

	override dispose(): void {
		this.viewModel.dispose();
		super.dispose();
	}
}
