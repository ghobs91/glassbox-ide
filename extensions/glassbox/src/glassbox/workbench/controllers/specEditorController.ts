// ---------------------------------------------------------------------------
// Spec Editor Controller
// ---------------------------------------------------------------------------
// Wires the Spec Editor webview (editor pane) to the SpecService and store.
// Handles save, validation, status transition, and requirement management.
// ---------------------------------------------------------------------------

import type { SpecService } from '../../services/specService.ts';
import type { GlassboxStore } from '../../state/store.ts';
import { getSpecEditorWebviewHtml } from '../views/specEditorWebview.ts';
import { isFromWebviewMessage, type FromWebviewMessage, type ToWebviewMessage } from '../views/specEditorMessages.ts';
import { validateSpec } from '../specs/specValidator.ts';
import { WebviewController } from './webviewController.ts';

export class SpecEditorController extends WebviewController {
	constructor(
		private readonly specService: SpecService,
		private readonly store: GlassboxStore,
	) {
		super();
	}

	protected getHtml(nonce: string): string {
		return getSpecEditorWebviewHtml(nonce);
	}

	protected onReady(): void {
		// Subscribe to currentSpec changes
		const sub = this.store.currentSpec.subscribe((spec) => {
			if (spec) {
				void this.postMessage({ type: 'loadSpec', spec } satisfies ToWebviewMessage);
			} else {
				void this.postMessage({ type: 'unload' } satisfies ToWebviewMessage);
			}
		});
		this.disposables.push(sub);

		// Push initial state
		const current = this.store.currentSpec.get();
		if (current) {
			void this.postMessage({ type: 'loadSpec', spec: current } satisfies ToWebviewMessage);
		}
	}

	protected onMessage(msg: unknown): void {
		if (!isFromWebviewMessage(msg)) return;
		const message = msg as FromWebviewMessage;

		switch (message.type) {
			case 'save':
				void this.handleSave(message);
				break;
			case 'requestValidation':
				this.handleValidation(message.specId);
				break;
			case 'requestTransition':
				void this.handleTransition(message.specId, message.newStatus as import('../../domain/models.ts').SpecStatus);
				break;
			case 'requestRefresh':
				void this.handleRefresh(message.specId);
				break;
			case 'addRequirement':
			case 'removeRequirement':
			case 'updateRequirement':
			case 'addAcceptanceCriterion':
			case 'removeAcceptanceCriterion':
			case 'toggleCriterionVerified':
				// These are handled as spec updates
				void this.handleSpecUpdate(message);
				break;
			default:
				break;
		}
	}

	private async handleSave(message: FromWebviewMessage & { type: 'save' }): Promise<void> {
		try {
			const updated = await this.specService.updateSpec(message.specId, message.updates);
			void this.postMessage({
				type: 'saveConfirmed',
				specId: updated.id,
				updatedAt: updated.updatedAt,
			} satisfies ToWebviewMessage);
		} catch (err) {
			void this.postMessage({
				type: 'saveError',
				specId: message.specId,
				message: err instanceof Error ? err.message : 'Save failed',
			} satisfies ToWebviewMessage);
		}
	}

	private handleValidation(specId: string): void {
		const spec = this.store.specs.get().find(s => s.id === specId);
		if (!spec) return;
		const result = validateSpec(spec);
		void this.postMessage({ type: 'validationResult', result } satisfies ToWebviewMessage);
	}

	private async handleTransition(specId: string, newStatus: import('../../domain/models.ts').SpecStatus): Promise<void> {
		try {
			await this.specService.transitionStatus(specId, newStatus);
			void this.postMessage({
				type: 'statusChanged',
				newStatus,
				specId,
			} satisfies ToWebviewMessage);
		} catch {
			// Transition failed — spec stays in current state
		}
	}

	private async handleRefresh(specId: string): Promise<void> {
		void this.postMessage({ type: 'loading' } satisfies ToWebviewMessage);
		const spec = await this.specService.loadSpec(specId);
		if (spec) {
			void this.postMessage({ type: 'loadSpec', spec } satisfies ToWebviewMessage);
		}
	}

	private async handleSpecUpdate(message: FromWebviewMessage): Promise<void> {
		// For requirement/criterion updates, we delegate to the spec service
		// then reload the spec to reflect changes
		const specId = (message as { specId: string }).specId;
		const spec = await this.specService.loadSpec(specId);
		if (spec) {
			void this.postMessage({ type: 'loadSpec', spec } satisfies ToWebviewMessage);
		}
	}
}
