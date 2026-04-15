// ---------------------------------------------------------------------------
// Review Desk Controller
// ---------------------------------------------------------------------------
// Wires the Review Desk webview (editor pane) to the ReviewService and store.
// Handles diff loading, checklist toggling, sign-off, and verdict setting.
// ---------------------------------------------------------------------------

import type { ReviewService } from '../../services/reviewService.ts';
import type { GlassboxStore } from '../../state/store.ts';
import { ReviewQueueViewModel } from '../viewModels/reviewQueueViewModel.ts';
import { getReviewDeskWebviewHtml } from '../views/reviewDeskWebview.ts';
import { isFromReviewMessage, type FromReviewMessage, type ToReviewMessage } from '../views/reviewDeskMessages.ts';
import { WebviewController } from './webviewController.ts';

export class ReviewDeskController extends WebviewController {
	private readonly viewModel: ReviewQueueViewModel;

	constructor(
		private readonly reviewService: ReviewService,
		private readonly store: GlassboxStore,
	) {
		super();
		this.viewModel = new ReviewQueueViewModel(store);
	}

	protected getHtml(nonce: string): string {
		return getReviewDeskWebviewHtml(nonce);
	}

	protected onReady(): void {
		this.viewModel.activate();
		this.disposables.push(this.viewModel.onDidChange(() => this.pushState()));
		this.pushState();
	}

	protected onMessage(msg: unknown): void {
		if (!isFromReviewMessage(msg)) return;
		const message = msg as FromReviewMessage;

		switch (message.type) {
			case 'loadDiff':
				void this.handleLoadDiff(message.ref1, message.ref2);
				break;
			case 'toggleChecklistItem':
				this.reviewService.toggleChecklistItem(
					message.reviewItemId,
					message.checklistItemId,
					message.checkedBy,
				);
				break;
			case 'addChecklistItem':
				this.reviewService.addChecklistItem(message.reviewItemId, {
					id: crypto.randomUUID(),
					description: message.description,
					source: message.source,
					checked: false,
				});
				break;
			case 'signOff':
				this.reviewService.signOff(message.reviewItemId, message.signoff);
				break;
			case 'setVerdict':
				this.handleSetVerdict(message);
				break;
			case 'requestClear':
				this.reviewService.clearReview();
				void this.postMessage({ type: 'cleared' } satisfies ToReviewMessage);
				break;
			case 'selectFile':
			case 'openFile':
				// Delegate to workbench file opening
				break;
			default:
				break;
		}
	}

	private async handleLoadDiff(ref1?: string, ref2?: string): Promise<void> {
		void this.postMessage({ type: 'loading' } satisfies ToReviewMessage);
		const diffs = await this.reviewService.loadDiff(ref1, ref2);
		const summary = this.viewModel.getSummary();
		const reviewItems = this.store.reviewItems.get();
		const firstItem = reviewItems[0];
		void this.postMessage({
			type: 'reviewState',
			diffs,
			summary,
			checklist: firstItem?.checklist ?? [],
			signoff: firstItem?.signoff,
		} satisfies ToReviewMessage);
	}

	private handleSetVerdict(message: FromReviewMessage & { type: 'setVerdict' }): void {
		// Update the review item's verdict field in the store
		const items = this.store.reviewItems.get();
		const updated = items.map(item => {
			if (item.id !== message.reviewItemId) return item;
			return { ...item, [message.field]: message.verdict };
		});
		this.store.reviewItems.set(updated);
	}

	private pushState(): void {
		const summary = this.viewModel.getSummary();
		const reviewItems = this.store.reviewItems.get();
		const firstItem = reviewItems[0];
		void this.postMessage({
			type: 'reviewState',
			diffs: [],
			summary,
			checklist: firstItem?.checklist ?? [],
			signoff: firstItem?.signoff,
		} satisfies ToReviewMessage);
	}

	override dispose(): void {
		this.viewModel.dispose();
		super.dispose();
	}
}
