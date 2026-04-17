// ---------------------------------------------------------------------------
// Security Dashboard Controller
// ---------------------------------------------------------------------------
// Wires the Security Dashboard webview (Live Console panel) to the
// SecurityService and GlassboxStore. Handles incoming scan requests,
// filter commands, and finding status changes. Pushes state updates
// when findings or risk delta change.
// ---------------------------------------------------------------------------

import type { SecurityService } from '../../services/securityService.ts';
import type { GlassboxStore } from '../../state/store.ts';
import { SecuritySummaryViewModel } from '../viewModels/securitySummaryViewModel.ts';
import { getSecurityDashboardWebviewHtml } from '../views/securityDashboardWebview.ts';
import { isFromDashboardMessage, type FromDashboardMessage, type ToDashboardMessage } from '../views/securityDashboardMessages.ts';
import { WebviewController } from './webviewController.ts';
import { computeRiskHotspots } from '../security/riskHotspots.ts';
import { RemediationStatus } from '../../domain/models.ts';

export class SecurityDashboardController extends WebviewController {
	private readonly viewModel: SecuritySummaryViewModel;
	private openFindingHandler?: (findingId: string) => void;
	private autoFixHandler?: (findingId: string) => Promise<{ filesChanged: string[] }>;

	constructor(
		private readonly securityService: SecurityService,
		private readonly store: GlassboxStore,
	) {
		super();
		this.viewModel = new SecuritySummaryViewModel(store);
	}

	/** Register a callback to open affected files for a finding in the editor. */
	setOpenFindingHandler(handler: (findingId: string) => void): void {
		this.openFindingHandler = handler;
	}

	/** Register a callback that generates and applies a fix for a finding. */
	setAutoFixHandler(handler: (findingId: string) => Promise<{ filesChanged: string[] }>): void {
		this.autoFixHandler = handler;
	}

	protected getHtml(nonce: string): string {
		return getSecurityDashboardWebviewHtml(nonce);
	}

	protected onReady(): void {
		// Activate the view model and subscribe to changes
		this.viewModel.activate();
		this.disposables.push(this.viewModel.onDidChange(() => this.pushState()));

		// Push initial state
		this.pushState();
	}

	protected onMessage(msg: unknown): void {
		if (!isFromDashboardMessage(msg)) return;
		const message = msg as FromDashboardMessage;

		switch (message.type) {
			case 'requestScan':
				void this.handleScan();
				break;
			case 'requestScanFile':
				void this.handleScanFile(message.filePath);
				break;
			case 'applyFilter':
				this.handleFilter(message);
				break;
			case 'clearFilter':
				this.pushState();
				break;
			case 'acknowledgeFinding':
				this.securityService.acknowledgeFinding(message.findingId, 'user');
				break;
			case 'resolveFinding':
				this.securityService.updateFindingStatus(message.findingId, RemediationStatus.Resolved);
				break;
			case 'autoFixFinding':
				void this.handleAutoFix(message.findingId);
				break;
			case 'setBaseline':
				this.securityService.setBaseline(this.store.securityFindings.get());
				break;
			case 'openFinding':
				this.openFindingHandler?.(message.findingId);
				break;
			default:
				break;
		}
	}

	private async handleScan(): Promise<void> {
		void this.postMessage({ type: 'scanStarted' } satisfies ToDashboardMessage);
		const findings = await this.securityService.scanWorkspace();
		void this.postMessage({
			type: 'scanComplete',
			findingCount: findings.length,
		} satisfies ToDashboardMessage);
	}

	private async handleScanFile(filePath: string): Promise<void> {
		void this.postMessage({ type: 'scanStarted' } satisfies ToDashboardMessage);
		const findings = await this.securityService.scanFile(filePath);
		void this.postMessage({
			type: 'scanComplete',
			findingCount: findings.length,
		} satisfies ToDashboardMessage);
	}

	private async handleAutoFix(findingId: string): Promise<void> {
		void this.postMessage({ type: 'fixStarted', findingId } satisfies ToDashboardMessage);
		if (!this.autoFixHandler) {
			void this.postMessage({ type: 'fixFailed', findingId, reason: 'No auto-fix handler configured.' } satisfies ToDashboardMessage);
			return;
		}
		try {
			const result = await this.autoFixHandler(findingId);
			this.securityService.updateFindingStatus(findingId, RemediationStatus.Resolved);
			void this.postMessage({ type: 'fixApplied', findingId, filesChanged: result.filesChanged } satisfies ToDashboardMessage);
		} catch (err) {
			const reason = err instanceof Error ? err.message : 'Unknown error during auto-fix.';
			void this.postMessage({ type: 'fixFailed', findingId, reason } satisfies ToDashboardMessage);
		}
	}

	private handleFilter(message: FromDashboardMessage & { type: 'applyFilter' }): void {
		const filtered = this.securityService.filterFindings(message.criteria);
		// Re-group the filtered findings via the view model's grouping logic
		const groups = this.viewModel.getGroups();
		void this.postMessage({ type: 'filterResult', groups } satisfies ToDashboardMessage);
	}

	private pushState(): void {
		const groups = this.viewModel.getGroups();
		const riskDelta = this.store.riskDelta.get();
		const hotspots = computeRiskHotspots(this.store.securityFindings.get());
		const unresolvedCount = this.viewModel.getUnresolvedCount();
		const hasBlocking = this.viewModel.hasBlockingFindings();

		void this.postMessage({
			type: 'dashboardState',
			groups,
			riskDelta,
			hotspots,
			unresolvedCount,
			hasBlocking,
		} satisfies ToDashboardMessage);
	}

	override dispose(): void {
		this.viewModel.dispose();
		super.dispose();
	}
}
