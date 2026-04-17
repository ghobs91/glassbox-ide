// ---------------------------------------------------------------------------
// System Map Controller
// ---------------------------------------------------------------------------
// Wires the System Map webview (editor pane) to the SystemMapService and store.
// Handles derive/filter/impact commands and pushes graph state updates.
// ---------------------------------------------------------------------------

import type { SystemMapService } from '../../services/systemMapService.ts';
import type { GlassboxStore } from '../../state/store.ts';
import { SystemMapViewModel } from '../viewModels/systemMapViewModel.ts';
import { getSystemMapWebviewHtml } from '../views/systemMapWebview.ts';
import { getReviewDeskWebviewHtml } from '../views/reviewDeskWebview.ts';
import { createTabbedWebviewHtml } from '../views/tabbedWebviewFactory.ts';
import { isFromMapMessage, type FromMapMessage, type ToMapMessage } from '../views/systemMapMessages.ts';
import { WebviewController } from './webviewController.ts';

/**
 * Combined Review Desk + System Map controller.
 *
 * Serves a tabbed webview with "Review" and "Map" tabs. System Map messages
 * from the Map tab are handled by this controller; the Review Desk tab is
 * self-contained (no host-side message handling needed).
 */
export class SystemMapController extends WebviewController {
	private readonly viewModel: SystemMapViewModel;

	constructor(
		private readonly systemMapService: SystemMapService,
		private readonly store: GlassboxStore,
	) {
		super();
		this.viewModel = new SystemMapViewModel(store);
	}

	protected getHtml(nonce: string): string {
		return createTabbedWebviewHtml(nonce,
			{ label: 'Review', prefix: 'rd-', getHtml: getReviewDeskWebviewHtml },
			{ label: 'Map', prefix: 'sm-', getHtml: getSystemMapWebviewHtml },
		);
	}

	protected onReady(): void {
		this.viewModel.activate();
		this.disposables.push(this.viewModel.onDidChange(() => this.pushState()));
		this.pushState();
	}

	protected onMessage(msg: unknown): void {
		if (!isFromMapMessage(msg)) return;
		const message = msg as FromMapMessage;

		switch (message.type) {
			case 'deriveMap':
				void this.handleDerive(message.rootPath);
				break;
			case 'showImpact':
				void this.handleImpact(message.nodeId);
				break;
			case 'selectNode':
				void this.postMessage({
					type: 'nodeHighlighted',
					nodeId: message.nodeId,
				} satisfies ToMapMessage);
				break;
			case 'filterByKind':
			case 'filterByEdgeKind':
			case 'focusTrustBoundary':
				// Filtering is handled client-side in the webview
				break;
			case 'openFile':
				// Delegate to workbench file opening
				break;
			default:
				break;
		}
	}

	private async handleDerive(rootPath: string): Promise<void> {
		void this.postMessage({ type: 'loading' } satisfies ToMapMessage);
		await this.systemMapService.deriveSystemMap(rootPath);
		this.pushState();
	}

	private async handleImpact(nodeId: string): Promise<void> {
		const node = this.systemMapService.getNode(nodeId);
		if (!node) return;
		if (!node.filePath) return;
		const impacts = await this.systemMapService.getDependencyImpact([node.filePath]);
		const affectedNodeIds = impacts.flatMap(i => i.affectedFiles).map(f => {
			// Map file paths back to node IDs
			const map = this.store.systemMap.get();
			const matchNode = map.nodes.find(n => n.filePath === f);
			return matchNode?.id;
		}).filter((id): id is string => id !== undefined);

		void this.postMessage({
			type: 'impactResult',
			nodeId,
			affectedNodeIds,
		} satisfies ToMapMessage);
	}

	private pushState(): void {
		const map = this.store.systemMap.get();
		const summary = this.viewModel.getSummary();
		void this.postMessage({
			type: 'mapState',
			nodes: map.nodes,
			edges: map.edges,
			trustBoundaries: map.trustBoundaries,
			summary,
		} satisfies ToMapMessage);
	}

	override dispose(): void {
		this.viewModel.dispose();
		super.dispose();
	}
}
