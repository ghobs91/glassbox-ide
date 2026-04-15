// ---------------------------------------------------------------------------
// Glassbox Phase 4 Tests — Security Console MVP
// ---------------------------------------------------------------------------
// Tests for: security finding tree data provider, risk hotspot computation,
// dashboard/detail message protocols, dashboard/detail webview HTML,
// SET_BASELINE command fix.
// ---------------------------------------------------------------------------

import { strict as assert } from 'node:assert';
import { describe, it, beforeEach } from 'node:test';

import {
	Severity,
	SecurityCategory,
	RemediationStatus,
	RiskTrend,
	type SecurityFinding,
	type RiskDelta,
} from '../../domain/models.ts';
import { createGlassboxStore, type GlassboxStore } from '../../state/store.ts';

// Tree data provider
import { SecurityFindingTreeDataProvider } from '../views/securityFindingTreeDataProvider.ts';
import { SecuritySummaryViewModel } from '../viewModels/securitySummaryViewModel.ts';
import { TreeItemCollapsibleState } from '../vscodeTypes.ts';

// Risk hotspots
import { computeRiskHotspots, getTopHotspots } from '../security/riskHotspots.ts';

// Dashboard messages
import {
	isToDashboardMessage,
	isFromDashboardMessage,
} from '../views/securityDashboardMessages.ts';

// Detail messages
import {
	isToDetailMessage,
	isFromDetailMessage,
} from '../views/securityDetailMessages.ts';

// Dashboard webview
import { getSecurityDashboardWebviewHtml } from '../views/securityDashboardWebview.ts';

// Detail webview
import { getSecurityDetailWebviewHtml } from '../views/securityDetailWebview.ts';

// Command handler (for SET_BASELINE fix)
import { Commands, createCommandHandlers, type CommandServices } from '../commands.ts';

// ===== Helpers =====

function makeFinding(overrides: Partial<SecurityFinding> = {}): SecurityFinding {
	const now = new Date().toISOString();
	return {
		id: 'f-1',
		severity: Severity.High,
		confidence: 'high',
		exploitability: 'high',
		blastRadius: 'moderate',
		category: SecurityCategory.Injection,
		source: 'mock-scanner',
		cwe: 'CWE-89',
		owaspCategory: 'A03:2021',
		affectedFiles: ['src/db.ts'],
		affectedFunctions: ['executeQuery'],
		introducedInCurrentBranch: false,
		aiGeneratedRelated: false,
		remediationStatus: RemediationStatus.Open,
		description: 'SQL injection via unsanitized user input',
		suggestedFix: 'Use parameterized queries',
		verified: false,
		createdAt: now,
		updatedAt: now,
		...overrides,
	};
}

function makeFindings(): SecurityFinding[] {
	return [
		makeFinding({ id: 'f-1', severity: Severity.Critical, category: SecurityCategory.SecretsExposure, affectedFiles: ['src/config.ts'] }),
		makeFinding({ id: 'f-2', severity: Severity.High, category: SecurityCategory.Injection, affectedFiles: ['src/db.ts', 'src/api.ts'] }),
		makeFinding({ id: 'f-3', severity: Severity.Medium, category: SecurityCategory.XSS, affectedFiles: ['src/ui.ts'] }),
		makeFinding({ id: 'f-4', severity: Severity.Low, category: SecurityCategory.SecurityMisconfiguration, affectedFiles: ['src/config.ts'], remediationStatus: RemediationStatus.Resolved }),
		makeFinding({ id: 'f-5', severity: Severity.High, category: SecurityCategory.BrokenAuth, affectedFiles: ['src/auth.ts', 'src/api.ts'] }),
	];
}

// ===================================================================
// Security Finding Tree Data Provider
// ===================================================================

describe('SecurityFindingTreeDataProvider', () => {
	let store: GlassboxStore;
	let viewModel: SecuritySummaryViewModel;
	let provider: SecurityFindingTreeDataProvider;

	beforeEach(() => {
		store = createGlassboxStore();
		viewModel = new SecuritySummaryViewModel(store);
		viewModel.activate();
		provider = new SecurityFindingTreeDataProvider(viewModel);
	});

	it('getChildren at root returns empty when store is empty', () => {
		const children = provider.getChildren();
		assert.deepStrictEqual(children, []);
	});

	it('getChildren at root returns severity group nodes', () => {
		store.securityFindings.set(makeFindings());
		const groups = provider.getChildren();
		assert.ok(groups.length > 0);
		assert.ok(groups.every(g => g.kind === 'group'));
	});

	it('groups are ordered Critical → Info', () => {
		store.securityFindings.set(makeFindings());
		const groups = provider.getChildren();
		const severities = groups.map(g => g.kind === 'group' ? g.data.severity : '');
		// Critical comes before High, High before Medium
		const critIdx = severities.indexOf(Severity.Critical);
		const highIdx = severities.indexOf(Severity.High);
		const medIdx = severities.indexOf(Severity.Medium);
		assert.ok(critIdx < highIdx);
		assert.ok(highIdx < medIdx);
	});

	it('getChildren of a group returns finding item nodes', () => {
		store.securityFindings.set(makeFindings());
		const groups = provider.getChildren();
		const highGroup = groups.find(g => g.kind === 'group' && g.data.severity === Severity.High);
		assert.ok(highGroup);
		const items = provider.getChildren(highGroup);
		assert.ok(items.length === 2); // f-2 and f-5
		assert.ok(items.every(i => i.kind === 'item'));
	});

	it('getChildren of an item returns empty', () => {
		store.securityFindings.set(makeFindings());
		const groups = provider.getChildren();
		const items = provider.getChildren(groups[0]!);
		const leaf = provider.getChildren(items[0]!);
		assert.deepStrictEqual(leaf, []);
	});

	it('getTreeItem for a group has correct collapsible state', () => {
		store.securityFindings.set(makeFindings());
		const groups = provider.getChildren();
		const treeItem = provider.getTreeItem(groups[0]!);
		assert.equal(treeItem.collapsibleState, TreeItemCollapsibleState.Expanded);
	});

	it('getTreeItem for a blocking finding shows blocking context', () => {
		store.securityFindings.set([makeFinding({ id: 'f-1', severity: Severity.Critical })]);
		const groups = provider.getChildren();
		const items = provider.getChildren(groups[0]!);
		const treeItem = provider.getTreeItem(items[0]!);
		assert.equal(treeItem.contextValue, 'securityFindingBlocking');
	});

	it('getTreeItem for a resolved finding is not blocking', () => {
		store.securityFindings.set([makeFinding({
			id: 'f-1',
			severity: Severity.Critical,
			remediationStatus: RemediationStatus.Resolved,
		})]);
		const groups = provider.getChildren();
		const items = provider.getChildren(groups[0]!);
		const treeItem = provider.getTreeItem(items[0]!);
		assert.equal(treeItem.contextValue, 'securityFinding');
	});

	it('fires onDidChangeTreeData when store changes', () => {
		let fired = false;
		provider.onDidChangeTreeData(() => { fired = true; });
		store.securityFindings.set(makeFindings());
		assert.equal(fired, true);
	});

	it('getParent of an item returns the correct group', () => {
		store.securityFindings.set(makeFindings());
		const groups = provider.getChildren();
		const items = provider.getChildren(groups[0]!);
		const parent = provider.getParent(items[0]!);
		assert.equal(parent?.kind, 'group');
	});

	it('getParent of a group returns undefined', () => {
		store.securityFindings.set(makeFindings());
		const groups = provider.getChildren();
		assert.equal(provider.getParent(groups[0]!), undefined);
	});
});

// ===================================================================
// Risk Hotspot Computation
// ===================================================================

describe('computeRiskHotspots', () => {
	it('returns empty for empty findings', () => {
		assert.deepStrictEqual(computeRiskHotspots([]), []);
	});

	it('aggregates findings per file', () => {
		const findings = makeFindings();
		const hotspots = computeRiskHotspots(findings);
		// src/api.ts appears in f-2 and f-5
		const apiHotspot = hotspots.find(h => h.filePath === 'src/api.ts');
		assert.ok(apiHotspot);
		assert.equal(apiHotspot.findingCount, 2);
	});

	it('tracks max severity per file', () => {
		const findings = [
			makeFinding({ id: 'f1', severity: Severity.Low, affectedFiles: ['src/a.ts'] }),
			makeFinding({ id: 'f2', severity: Severity.Critical, affectedFiles: ['src/a.ts'] }),
		];
		const hotspots = computeRiskHotspots(findings);
		assert.equal(hotspots[0]!.maxSeverity, Severity.Critical);
	});

	it('collects unique categories per file', () => {
		const findings = [
			makeFinding({ id: 'f1', category: SecurityCategory.Injection, affectedFiles: ['src/a.ts'] }),
			makeFinding({ id: 'f2', category: SecurityCategory.XSS, affectedFiles: ['src/a.ts'] }),
			makeFinding({ id: 'f3', category: SecurityCategory.Injection, affectedFiles: ['src/a.ts'] }),
		];
		const hotspots = computeRiskHotspots(findings);
		assert.equal(hotspots[0]!.categories.length, 2); // Injection and XSS
	});

	it('sorts by severity then count', () => {
		const findings = [
			makeFinding({ id: 'f1', severity: Severity.Low, affectedFiles: ['src/many.ts'] }),
			makeFinding({ id: 'f2', severity: Severity.Low, affectedFiles: ['src/many.ts'] }),
			makeFinding({ id: 'f3', severity: Severity.Low, affectedFiles: ['src/many.ts'] }),
			makeFinding({ id: 'f4', severity: Severity.Critical, affectedFiles: ['src/one.ts'] }),
		];
		const hotspots = computeRiskHotspots(findings);
		assert.equal(hotspots[0]!.filePath, 'src/one.ts'); // Critical first even with 1 finding
		assert.equal(hotspots[1]!.filePath, 'src/many.ts');
	});

	it('getTopHotspots limits results', () => {
		const findings = makeFindings();
		const top = getTopHotspots(findings, 2);
		assert.equal(top.length, 2);
	});
});

// ===================================================================
// Dashboard Message Protocol
// ===================================================================

describe('Security Dashboard Messages — type guards', () => {
	it('identifies valid ToDashboardMessage types', () => {
		assert.ok(isToDashboardMessage({ type: 'dashboardState', groups: [], riskDelta: {}, hotspots: [], unresolvedCount: 0, hasBlocking: false }));
		assert.ok(isToDashboardMessage({ type: 'scanStarted' }));
		assert.ok(isToDashboardMessage({ type: 'scanComplete', findingCount: 5 }));
		assert.ok(isToDashboardMessage({ type: 'findingUpdated', finding: {} }));
		assert.ok(isToDashboardMessage({ type: 'filterResult', groups: [] }));
	});

	it('rejects non-ToDashboardMessage types', () => {
		assert.ok(!isToDashboardMessage({ type: 'requestScan' }));
		assert.ok(!isToDashboardMessage({ type: 'ready' }));
		assert.ok(!isToDashboardMessage(null));
		assert.ok(!isToDashboardMessage({}));
	});

	it('identifies valid FromDashboardMessage types', () => {
		assert.ok(isFromDashboardMessage({ type: 'requestScan' }));
		assert.ok(isFromDashboardMessage({ type: 'requestScanFile', filePath: 'x.ts' }));
		assert.ok(isFromDashboardMessage({ type: 'applyFilter', criteria: {} }));
		assert.ok(isFromDashboardMessage({ type: 'clearFilter' }));
		assert.ok(isFromDashboardMessage({ type: 'openFinding', findingId: 'f1' }));
		assert.ok(isFromDashboardMessage({ type: 'acknowledgeFinding', findingId: 'f1' }));
		assert.ok(isFromDashboardMessage({ type: 'resolveFinding', findingId: 'f1' }));
		assert.ok(isFromDashboardMessage({ type: 'setBaseline' }));
		assert.ok(isFromDashboardMessage({ type: 'ready' }));
	});

	it('rejects non-FromDashboardMessage types', () => {
		assert.ok(!isFromDashboardMessage({ type: 'dashboardState' }));
		assert.ok(!isFromDashboardMessage(null));
		assert.ok(!isFromDashboardMessage(undefined));
	});
});

// ===================================================================
// Security Detail Messages
// ===================================================================

describe('Security Detail Messages — type guards', () => {
	it('identifies valid ToDetailMessage types', () => {
		assert.ok(isToDetailMessage({ type: 'loadFinding', finding: {} }));
		assert.ok(isToDetailMessage({ type: 'findingUpdated', finding: {} }));
		assert.ok(isToDetailMessage({ type: 'loading' }));
		assert.ok(isToDetailMessage({ type: 'unload' }));
	});

	it('rejects non-ToDetailMessage types', () => {
		assert.ok(!isToDetailMessage({ type: 'acknowledge' }));
		assert.ok(!isToDetailMessage({ type: 'ready' }));
		assert.ok(!isToDetailMessage(null));
	});

	it('identifies valid FromDetailMessage types', () => {
		assert.ok(isFromDetailMessage({ type: 'acknowledge', findingId: 'f1' }));
		assert.ok(isFromDetailMessage({ type: 'resolve', findingId: 'f1' }));
		assert.ok(isFromDetailMessage({ type: 'markFalsePositive', findingId: 'f1' }));
		assert.ok(isFromDetailMessage({ type: 'openFile', filePath: 'x.ts' }));
		assert.ok(isFromDetailMessage({ type: 'requestRefresh', findingId: 'f1' }));
		assert.ok(isFromDetailMessage({ type: 'ready' }));
	});

	it('rejects non-FromDetailMessage types', () => {
		assert.ok(!isFromDetailMessage({ type: 'loadFinding' }));
		assert.ok(!isFromDetailMessage(null));
		assert.ok(!isFromDetailMessage('ready'));
	});
});

// ===================================================================
// Security Dashboard Webview HTML
// ===================================================================

describe('getSecurityDashboardWebviewHtml', () => {
	it('embeds nonce in CSP and style/script tags', () => {
		const nonce = 'dashNonce123';
		const html = getSecurityDashboardWebviewHtml(nonce);
		assert.ok(html.includes(`nonce-${nonce}`));
		assert.ok(html.includes(`nonce="${nonce}"`));
	});

	it('CSP has default-src none', () => {
		const html = getSecurityDashboardWebviewHtml('testN');
		assert.ok(html.includes("default-src 'none'"));
	});

	it('has acquireVsCodeApi', () => {
		const html = getSecurityDashboardWebviewHtml('testN');
		assert.ok(html.includes('acquireVsCodeApi'));
	});

	it('handles dashboardState message', () => {
		const html = getSecurityDashboardWebviewHtml('testN');
		assert.ok(html.includes("case 'dashboardState'"));
	});

	it('handles scanStarted and scanComplete messages', () => {
		const html = getSecurityDashboardWebviewHtml('testN');
		assert.ok(html.includes("case 'scanStarted'"));
		assert.ok(html.includes("case 'scanComplete'"));
	});

	it('has risk delta cards', () => {
		const html = getSecurityDashboardWebviewHtml('testN');
		assert.ok(html.includes('delta-critical'));
		assert.ok(html.includes('delta-resolved'));
	});

	it('has filter controls', () => {
		const html = getSecurityDashboardWebviewHtml('testN');
		assert.ok(html.includes('filter-severity'));
		assert.ok(html.includes('filter-unresolved'));
	});

	it('signals ready on mount', () => {
		const html = getSecurityDashboardWebviewHtml('testN');
		assert.ok(html.includes("type: 'ready'"));
	});

	it('rejects nonce with special characters', () => {
		assert.throws(() => getSecurityDashboardWebviewHtml('<script>'), /Invalid nonce/);
	});

	it('has escapeHtml function', () => {
		const html = getSecurityDashboardWebviewHtml('testN');
		assert.ok(html.includes('escapeHtml'));
	});

	it('contains no inline event handlers', () => {
		const html = getSecurityDashboardWebviewHtml('testN');
		assert.ok(!html.match(/\s(onclick|onload|onerror|onsubmit)=/));
	});
});

// ===================================================================
// Security Detail Webview HTML
// ===================================================================

describe('getSecurityDetailWebviewHtml', () => {
	it('embeds nonce in CSP and tags', () => {
		const nonce = 'detailNonce456';
		const html = getSecurityDetailWebviewHtml(nonce);
		assert.ok(html.includes(`nonce-${nonce}`));
		assert.ok(html.includes(`nonce="${nonce}"`));
	});

	it('CSP has default-src none', () => {
		const html = getSecurityDetailWebviewHtml('testN');
		assert.ok(html.includes("default-src 'none'"));
	});

	it('handles loadFinding message', () => {
		const html = getSecurityDetailWebviewHtml('testN');
		assert.ok(html.includes("case 'loadFinding'"));
	});

	it('handles findingUpdated message', () => {
		const html = getSecurityDetailWebviewHtml('testN');
		assert.ok(html.includes("case 'findingUpdated'"));
	});

	it('has metadata fields', () => {
		const html = getSecurityDetailWebviewHtml('testN');
		assert.ok(html.includes('field-category'));
		assert.ok(html.includes('field-cwe'));
		assert.ok(html.includes('field-exploitability'));
		assert.ok(html.includes('field-blast-radius'));
	});

	it('has action buttons for acknowledge/resolve/false-positive', () => {
		const html = getSecurityDetailWebviewHtml('testN');
		assert.ok(html.includes("type: 'acknowledge'"));
		assert.ok(html.includes("type: 'resolve'"));
		assert.ok(html.includes("type: 'markFalsePositive'"));
	});

	it('signals ready on mount', () => {
		const html = getSecurityDetailWebviewHtml('testN');
		assert.ok(html.includes("type: 'ready'"));
	});

	it('rejects nonce with special characters', () => {
		assert.throws(() => getSecurityDetailWebviewHtml('"alert(1)"'), /Invalid nonce/);
	});

	it('rejects empty nonce', () => {
		assert.throws(() => getSecurityDetailWebviewHtml(''), /Invalid nonce/);
	});

	it('contains no inline event handlers', () => {
		const html = getSecurityDetailWebviewHtml('testN');
		assert.ok(!html.match(/\s(onclick|onload|onerror|onsubmit)=/));
	});
});

// ===================================================================
// SET_BASELINE Command Fix
// ===================================================================

describe('SECURITY_SET_BASELINE command handler', () => {
	it('calls securityService.setBaseline with current findings', () => {
		let baselineCalled = false;
		let receivedFindings: SecurityFinding[] = [];
		const currentFindings = makeFindings();

		const mockServices: CommandServices = {
			spec: {} as CommandServices['spec'],
			security: {
				setBaseline(findings: SecurityFinding[]) {
					baselineCalled = true;
					receivedFindings = findings;
				},
				getRiskDelta: () => ({ trend: RiskTrend.Stable }),
			} as unknown as CommandServices['security'],
			agent: {} as CommandServices['agent'],
			review: {} as CommandServices['review'],
			systemMap: {} as CommandServices['systemMap'],
			transparency: {} as CommandServices['transparency'],
			getSecurityFindings: () => currentFindings,
		};

		const handlers = createCommandHandlers(mockServices);
		handlers[Commands.SECURITY_SET_BASELINE]();

		assert.equal(baselineCalled, true);
		assert.equal(receivedFindings.length, currentFindings.length);
		assert.equal(receivedFindings[0]!.id, 'f-1');
	});
});
