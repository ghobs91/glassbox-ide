// ---------------------------------------------------------------------------
// Glassbox Phase 5 Tests — Transparency Panel
// ---------------------------------------------------------------------------
// Tests for: transparency log view model, transparency log tree data
// provider, diff annotation model, panel/detail message protocols,
// panel/detail webview HTML.
// ---------------------------------------------------------------------------

import { strict as assert } from 'node:assert';
import { describe, it, beforeEach } from 'node:test';

import type { CodeExplanation } from '../../domain/models.ts';
import { createGlassboxStore, type GlassboxStore } from '../../state/store.ts';

// View model
import { TransparencyLogViewModel } from '../viewModels/transparencyLogViewModel.ts';
import { TreeItemCollapsibleState } from '../vscodeTypes.ts';

// Tree data provider
import { TransparencyLogTreeDataProvider } from '../views/transparencyLogTreeDataProvider.ts';

// Diff annotations
import { computeDiffAnnotations, getAnnotatedFiles } from '../transparency/diffAnnotationModel.ts';

// Panel messages
import { isToPanelMessage, isFromPanelMessage } from '../views/transparencyPanelMessages.ts';

// Detail messages
import { isToExplanationMessage, isFromExplanationMessage } from '../views/transparencyDetailMessages.ts';

// Webviews
import { getTransparencyPanelWebviewHtml } from '../views/transparencyPanelWebview.ts';
import { getTransparencyDetailWebviewHtml } from '../views/transparencyDetailWebview.ts';

// ===== Helpers =====

function makeExplanation(overrides: Partial<CodeExplanation> = {}): CodeExplanation {
	const now = new Date().toISOString();
	return {
		id: 'exp-1',
		kind: 'diff',
		summary: 'Added input validation to the query handler',
		specItemDriving: undefined,
		affectedFiles: ['src/handler.ts'],
		affectedFunctions: ['handleQuery'],
		assumptions: ['User input is untrusted'],
		sideEffects: ['Extra validation adds latency'],
		scopeBoundary: ['Changes isolated to query module'],
		testsAdded: ['handleQuery.test.ts'],
		testsSuggested: ['Edge case: empty input'],
		securityChecks: ['Input length check added'],
		executionPath: 'handleQuery → validateInput → executeQuery',
		dataFlow: 'req.body.query → validateInput() → db.execute()',
		dependencyImpact: undefined,
		trustExplanation: undefined,
		createdAt: now,
		...overrides,
	};
}

function makeExplanations(): CodeExplanation[] {
	return [
		makeExplanation({ id: 'exp-1', kind: 'diff', affectedFiles: ['src/handler.ts', 'src/db.ts'] }),
		makeExplanation({ id: 'exp-2', kind: 'selection', summary: 'Analyzed auth token refresh logic', affectedFiles: ['src/auth.ts'], affectedFunctions: ['refreshToken'] }),
		makeExplanation({ id: 'exp-3', kind: 'function', summary: 'Decomposed payment processing flow', affectedFiles: ['src/payments.ts', 'src/api.ts'], affectedFunctions: ['processPayment', 'callStripeApi'] }),
		makeExplanation({ id: 'exp-4', kind: 'diff', summary: 'Refactored config loading', affectedFiles: ['src/config.ts'], dataFlow: undefined, executionPath: undefined }),
		makeExplanation({ id: 'exp-5', kind: 'file', summary: 'Full file analysis of router module', affectedFiles: ['src/router.ts'] }),
	];
}

// ===================================================================
// Transparency Log View Model
// ===================================================================

describe('TransparencyLogViewModel', () => {
	let store: GlassboxStore;
	let viewModel: TransparencyLogViewModel;

	beforeEach(() => {
		store = createGlassboxStore();
		viewModel = new TransparencyLogViewModel(store);
		viewModel.activate();
	});

	it('getGroups returns empty when store is empty', () => {
		assert.deepStrictEqual(viewModel.getGroups(), []);
	});

	it('getGroups returns groups by kind', () => {
		store.transparencyLog.set(makeExplanations());
		const groups = viewModel.getGroups();
		assert.ok(groups.length > 0);
		const kinds = groups.map(g => g.kind);
		assert.ok(kinds.includes('diff'));
		assert.ok(kinds.includes('selection'));
	});

	it('groups are ordered: diff, selection, function, file', () => {
		store.transparencyLog.set(makeExplanations());
		const groups = viewModel.getGroups();
		const kinds = groups.map(g => g.kind);
		const diffIdx = kinds.indexOf('diff');
		const selIdx = kinds.indexOf('selection');
		const fnIdx = kinds.indexOf('function');
		const fileIdx = kinds.indexOf('file');
		assert.ok(diffIdx < selIdx);
		assert.ok(selIdx < fnIdx);
		assert.ok(fnIdx < fileIdx);
	});

	it('getChronological returns all entries newest first', () => {
		const explanations = makeExplanations();
		store.transparencyLog.set(explanations);
		const items = viewModel.getChronological();
		assert.equal(items.length, 5);
		// All have same timestamp in test, so order is stable
		assert.ok(items.every(i => typeof i.summary === 'string'));
	});

	it('getById returns correct explanation', () => {
		store.transparencyLog.set(makeExplanations());
		const exp = viewModel.getById('exp-2');
		assert.ok(exp);
		assert.equal(exp.kind, 'selection');
	});

	it('getById returns undefined for missing ID', () => {
		store.transparencyLog.set(makeExplanations());
		assert.equal(viewModel.getById('nonexistent'), undefined);
	});

	it('getCount returns total entries', () => {
		store.transparencyLog.set(makeExplanations());
		assert.equal(viewModel.getCount(), 5);
	});

	it('getForFile filters by affected file', () => {
		store.transparencyLog.set(makeExplanations());
		const items = viewModel.getForFile('src/db.ts');
		assert.equal(items.length, 1);
		assert.equal(items[0]!.id, 'exp-1');
	});

	it('getForSpec filters by specItemDriving', () => {
		store.transparencyLog.set([
			makeExplanation({ id: 'exp-1', specItemDriving: 'spec-42' }),
			makeExplanation({ id: 'exp-2', specItemDriving: undefined }),
		]);
		const items = viewModel.getForSpec('spec-42');
		assert.equal(items.length, 1);
	});

	it('setFilter narrows getGroups and getFilteredCount', () => {
		store.transparencyLog.set(makeExplanations());
		viewModel.setFilter({ kind: 'diff' });
		const groups = viewModel.getGroups();
		assert.equal(groups.length, 1);
		assert.equal(groups[0]!.kind, 'diff');
		assert.equal(viewModel.getFilteredCount(), 2); // exp-1 and exp-4
	});

	it('setFilter by search text', () => {
		store.transparencyLog.set(makeExplanations());
		viewModel.setFilter({ search: 'auth' });
		const items = viewModel.getChronological();
		assert.equal(items.length, 1); // only exp-2 mentions "auth" in summary
	});

	it('setFilter by filePath', () => {
		store.transparencyLog.set(makeExplanations());
		viewModel.setFilter({ filePath: 'src/api.ts' });
		assert.equal(viewModel.getFilteredCount(), 1); // exp-3
	});

	it('clearFilter restores all entries', () => {
		store.transparencyLog.set(makeExplanations());
		viewModel.setFilter({ kind: 'diff' });
		assert.equal(viewModel.getFilteredCount(), 2);
		viewModel.clearFilter();
		assert.equal(viewModel.getFilteredCount(), 5);
	});

	it('fires onDidChange when store changes', () => {
		let fired = false;
		viewModel.onDidChange(() => { fired = true; });
		store.transparencyLog.set(makeExplanations());
		assert.equal(fired, true);
	});

	it('fires onDidChange when filter changes', () => {
		store.transparencyLog.set(makeExplanations());
		let count = 0;
		viewModel.onDidChange(() => { count++; });
		viewModel.setFilter({ kind: 'diff' });
		assert.equal(count, 1);
		viewModel.clearFilter();
		assert.equal(count, 2);
	});

	it('list items track hasDataFlow and hasExecutionPath', () => {
		store.transparencyLog.set(makeExplanations());
		const items = viewModel.getChronological();
		const exp1 = items.find(i => i.id === 'exp-1');
		assert.ok(exp1);
		assert.equal(exp1.hasDataFlow, true);
		assert.equal(exp1.hasExecutionPath, true);

		const exp4 = items.find(i => i.id === 'exp-4');
		assert.ok(exp4);
		assert.equal(exp4.hasDataFlow, false);
		assert.equal(exp4.hasExecutionPath, false);
	});

	it('dispose stops receiving changes', () => {
		let count = 0;
		viewModel.onDidChange(() => { count++; });
		viewModel.dispose();
		store.transparencyLog.set(makeExplanations());
		assert.equal(count, 0);
	});
});

// ===================================================================
// Transparency Log Tree Data Provider
// ===================================================================

describe('TransparencyLogTreeDataProvider', () => {
	let store: GlassboxStore;
	let viewModel: TransparencyLogViewModel;
	let provider: TransparencyLogTreeDataProvider;

	beforeEach(() => {
		store = createGlassboxStore();
		viewModel = new TransparencyLogViewModel(store);
		viewModel.activate();
		provider = new TransparencyLogTreeDataProvider(viewModel);
	});

	it('getChildren at root returns empty when store is empty', () => {
		assert.deepStrictEqual(provider.getChildren(), []);
	});

	it('getChildren at root returns kind group nodes', () => {
		store.transparencyLog.set(makeExplanations());
		const groups = provider.getChildren();
		assert.ok(groups.length > 0);
		assert.ok(groups.every(g => g.kind === 'group'));
	});

	it('getChildren of a group returns entry item nodes', () => {
		store.transparencyLog.set(makeExplanations());
		const groups = provider.getChildren();
		const diffGroup = groups.find(g => g.kind === 'group' && g.data.kind === 'diff');
		assert.ok(diffGroup);
		const items = provider.getChildren(diffGroup);
		assert.equal(items.length, 2); // exp-1 and exp-4
		assert.ok(items.every(i => i.kind === 'item'));
	});

	it('getChildren of an item returns empty', () => {
		store.transparencyLog.set(makeExplanations());
		const groups = provider.getChildren();
		const items = provider.getChildren(groups[0]!);
		assert.deepStrictEqual(provider.getChildren(items[0]!), []);
	});

	it('getTreeItem for a group has Expanded collapsible state', () => {
		store.transparencyLog.set(makeExplanations());
		const groups = provider.getChildren();
		const treeItem = provider.getTreeItem(groups[0]!);
		assert.equal(treeItem.collapsibleState, TreeItemCollapsibleState.Expanded);
	});

	it('getTreeItem for an item has None collapsible state', () => {
		store.transparencyLog.set(makeExplanations());
		const groups = provider.getChildren();
		const items = provider.getChildren(groups[0]!);
		const treeItem = provider.getTreeItem(items[0]!);
		assert.equal(treeItem.collapsibleState, TreeItemCollapsibleState.None);
	});

	it('getTreeItem for an item has contextValue transparencyEntry', () => {
		store.transparencyLog.set(makeExplanations());
		const groups = provider.getChildren();
		const items = provider.getChildren(groups[0]!);
		const treeItem = provider.getTreeItem(items[0]!);
		assert.equal(treeItem.contextValue, 'transparencyEntry');
	});

	it('getParent of an item returns the correct group', () => {
		store.transparencyLog.set(makeExplanations());
		const groups = provider.getChildren();
		const items = provider.getChildren(groups[0]!);
		const parent = provider.getParent(items[0]!);
		assert.equal(parent?.kind, 'group');
	});

	it('getParent of a group returns undefined', () => {
		store.transparencyLog.set(makeExplanations());
		const groups = provider.getChildren();
		assert.equal(provider.getParent(groups[0]!), undefined);
	});

	it('fires onDidChangeTreeData when store changes', () => {
		let fired = false;
		provider.onDidChangeTreeData(() => { fired = true; });
		store.transparencyLog.set(makeExplanations());
		assert.equal(fired, true);
	});
});

// ===================================================================
// Diff Annotation Model
// ===================================================================

describe('computeDiffAnnotations', () => {
	it('returns empty for a file not in any explanation', () => {
		const annotations = computeDiffAnnotations('src/unrelated.ts', makeExplanations());
		assert.deepStrictEqual(annotations, []);
	});

	it('returns annotations for a file in the explanation', () => {
		const annotations = computeDiffAnnotations('src/handler.ts', [makeExplanation()]);
		assert.ok(annotations.length > 0);
	});

	it('produces assumption annotations', () => {
		const annotations = computeDiffAnnotations('src/handler.ts', [makeExplanation()]);
		const assumptions = annotations.filter(a => a.annotationKind === 'assumption');
		assert.equal(assumptions.length, 1);
		assert.ok(assumptions[0]!.inlineText.includes('💡'));
	});

	it('produces side effect annotations', () => {
		const annotations = computeDiffAnnotations('src/handler.ts', [makeExplanation()]);
		const sideEffects = annotations.filter(a => a.annotationKind === 'side-effect');
		assert.equal(sideEffects.length, 1);
		assert.ok(sideEffects[0]!.inlineText.includes('⚠️'));
	});

	it('produces security check annotations', () => {
		const annotations = computeDiffAnnotations('src/handler.ts', [makeExplanation()]);
		const security = annotations.filter(a => a.annotationKind === 'security');
		assert.equal(security.length, 1);
		assert.ok(security[0]!.inlineText.includes('🔐'));
	});

	it('produces scope boundary annotations', () => {
		const annotations = computeDiffAnnotations('src/handler.ts', [makeExplanation()]);
		const boundaries = annotations.filter(a => a.annotationKind === 'scope-boundary');
		assert.equal(boundaries.length, 1);
	});

	it('produces data flow annotations when dataFlow exists', () => {
		const annotations = computeDiffAnnotations('src/handler.ts', [makeExplanation()]);
		const dataFlow = annotations.filter(a => a.annotationKind === 'data-flow');
		assert.equal(dataFlow.length, 1);
		assert.ok(dataFlow[0]!.inlineText.includes('🔀'));
	});

	it('produces general annotation when no specific items exist', () => {
		const exp = makeExplanation({
			assumptions: [],
			sideEffects: [],
			securityChecks: [],
			scopeBoundary: [],
			dataFlow: undefined,
		});
		const annotations = computeDiffAnnotations('src/handler.ts', [exp]);
		assert.equal(annotations.length, 1);
		assert.equal(annotations[0]!.annotationKind, 'general');
	});

	it('includes explanationId on every annotation', () => {
		const annotations = computeDiffAnnotations('src/handler.ts', [makeExplanation()]);
		assert.ok(annotations.every(a => a.explanationId === 'exp-1'));
	});

	it('hoverContent includes source summary', () => {
		const annotations = computeDiffAnnotations('src/handler.ts', [makeExplanation()]);
		assert.ok(annotations[0]!.hoverContent.includes('Added input validation'));
	});

	it('truncates long inline text', () => {
		const exp = makeExplanation({
			assumptions: ['A'.repeat(200)],
		});
		const annotations = computeDiffAnnotations('src/handler.ts', [exp]);
		const assumption = annotations.find(a => a.annotationKind === 'assumption');
		assert.ok(assumption);
		assert.ok(assumption.inlineText.length < 70); // 60 chars + emoji prefix
		assert.ok(assumption.inlineText.endsWith('…'));
	});
});

describe('getAnnotatedFiles', () => {
	it('returns empty for no explanations', () => {
		assert.deepStrictEqual(getAnnotatedFiles([]), []);
	});

	it('returns unique sorted file paths', () => {
		const files = getAnnotatedFiles(makeExplanations());
		assert.ok(files.length > 0);
		// Should be sorted
		for (let i = 1; i < files.length; i++) {
			assert.ok(files[i]! >= files[i - 1]!);
		}
		// Should be unique
		assert.equal(files.length, new Set(files).size);
	});

	it('includes files from all explanations', () => {
		const files = getAnnotatedFiles(makeExplanations());
		assert.ok(files.includes('src/handler.ts'));
		assert.ok(files.includes('src/auth.ts'));
		assert.ok(files.includes('src/payments.ts'));
		assert.ok(files.includes('src/router.ts'));
	});
});

// ===================================================================
// Transparency Panel Message Protocol
// ===================================================================

describe('Transparency Panel Messages — type guards', () => {
	it('identifies valid ToPanelMessage types', () => {
		assert.ok(isToPanelMessage({ type: 'panelState', groups: [], totalCount: 0, filteredCount: 0 }));
		assert.ok(isToPanelMessage({ type: 'explanationAdded', entry: {} }));
		assert.ok(isToPanelMessage({ type: 'logCleared' }));
		assert.ok(isToPanelMessage({ type: 'filterResult', groups: [], filteredCount: 0 }));
	});

	it('rejects non-ToPanelMessage types', () => {
		assert.ok(!isToPanelMessage({ type: 'requestExplainDiff' }));
		assert.ok(!isToPanelMessage({ type: 'ready' }));
		assert.ok(!isToPanelMessage(null));
		assert.ok(!isToPanelMessage({}));
	});

	it('identifies valid FromPanelMessage types', () => {
		assert.ok(isFromPanelMessage({ type: 'requestExplainDiff' }));
		assert.ok(isFromPanelMessage({ type: 'requestExplainSelection', filePath: 'x.ts', lineRange: { start: 1, end: 5 }, code: 'x' }));
		assert.ok(isFromPanelMessage({ type: 'openExplanation', explanationId: 'e1' }));
		assert.ok(isFromPanelMessage({ type: 'clearLog' }));
		assert.ok(isFromPanelMessage({ type: 'applyFilter', criteria: {} }));
		assert.ok(isFromPanelMessage({ type: 'clearFilter' }));
		assert.ok(isFromPanelMessage({ type: 'openFile', filePath: 'x.ts' }));
		assert.ok(isFromPanelMessage({ type: 'ready' }));
	});

	it('rejects non-FromPanelMessage types', () => {
		assert.ok(!isFromPanelMessage({ type: 'panelState' }));
		assert.ok(!isFromPanelMessage(null));
		assert.ok(!isFromPanelMessage(undefined));
	});
});

// ===================================================================
// Transparency Detail Messages
// ===================================================================

describe('Transparency Detail Messages — type guards', () => {
	it('identifies valid ToExplanationMessage types', () => {
		assert.ok(isToExplanationMessage({ type: 'loadExplanation', explanation: {} }));
		assert.ok(isToExplanationMessage({ type: 'explanationUpdated', explanation: {} }));
		assert.ok(isToExplanationMessage({ type: 'loading' }));
		assert.ok(isToExplanationMessage({ type: 'unload' }));
	});

	it('rejects non-ToExplanationMessage types', () => {
		assert.ok(!isToExplanationMessage({ type: 'openFile' }));
		assert.ok(!isToExplanationMessage({ type: 'ready' }));
		assert.ok(!isToExplanationMessage(null));
	});

	it('identifies valid FromExplanationMessage types', () => {
		assert.ok(isFromExplanationMessage({ type: 'openFile', filePath: 'x.ts' }));
		assert.ok(isFromExplanationMessage({ type: 'requestRefresh', explanationId: 'e1' }));
		assert.ok(isFromExplanationMessage({ type: 'copyToClipboard', text: 'hello' }));
		assert.ok(isFromExplanationMessage({ type: 'linkToSpec', explanationId: 'e1', specId: 's1' }));
		assert.ok(isFromExplanationMessage({ type: 'ready' }));
	});

	it('rejects non-FromExplanationMessage types', () => {
		assert.ok(!isFromExplanationMessage({ type: 'loadExplanation' }));
		assert.ok(!isFromExplanationMessage(null));
		assert.ok(!isFromExplanationMessage('ready'));
	});
});

// ===================================================================
// Transparency Panel Webview HTML
// ===================================================================

describe('getTransparencyPanelWebviewHtml', () => {
	it('embeds nonce in CSP and style/script tags', () => {
		const nonce = 'panelNonce123';
		const html = getTransparencyPanelWebviewHtml(nonce);
		assert.ok(html.includes(`nonce-${nonce}`));
		assert.ok(html.includes(`nonce="${nonce}"`));
	});

	it('CSP has default-src none', () => {
		const html = getTransparencyPanelWebviewHtml('testN');
		assert.ok(html.includes("default-src 'none'"));
	});

	it('has acquireVsCodeApi', () => {
		const html = getTransparencyPanelWebviewHtml('testN');
		assert.ok(html.includes('acquireVsCodeApi'));
	});

	it('handles panelState message', () => {
		const html = getTransparencyPanelWebviewHtml('testN');
		assert.ok(html.includes("case 'panelState'"));
	});

	it('handles logCleared message', () => {
		const html = getTransparencyPanelWebviewHtml('testN');
		assert.ok(html.includes("case 'logCleared'"));
	});

	it('has filter controls', () => {
		const html = getTransparencyPanelWebviewHtml('testN');
		assert.ok(html.includes('filter-kind'));
		assert.ok(html.includes('filter-search'));
	});

	it('has explain diff button', () => {
		const html = getTransparencyPanelWebviewHtml('testN');
		assert.ok(html.includes('btn-explain-diff'));
	});

	it('signals ready on mount', () => {
		const html = getTransparencyPanelWebviewHtml('testN');
		assert.ok(html.includes("type: 'ready'"));
	});

	it('rejects nonce with special characters', () => {
		assert.throws(() => getTransparencyPanelWebviewHtml('<script>'), /Invalid nonce/);
	});

	it('has escapeHtml function', () => {
		const html = getTransparencyPanelWebviewHtml('testN');
		assert.ok(html.includes('escapeHtml'));
	});

	it('contains no inline event handlers', () => {
		const html = getTransparencyPanelWebviewHtml('testN');
		assert.ok(!html.match(/\s(onclick|onload|onerror|onsubmit)=/));
	});
});

// ===================================================================
// Transparency Detail Webview HTML
// ===================================================================

describe('getTransparencyDetailWebviewHtml', () => {
	it('embeds nonce in CSP and tags', () => {
		const nonce = 'detailNonce789';
		const html = getTransparencyDetailWebviewHtml(nonce);
		assert.ok(html.includes(`nonce-${nonce}`));
		assert.ok(html.includes(`nonce="${nonce}"`));
	});

	it('CSP has default-src none', () => {
		const html = getTransparencyDetailWebviewHtml('testN');
		assert.ok(html.includes("default-src 'none'"));
	});

	it('handles loadExplanation message', () => {
		const html = getTransparencyDetailWebviewHtml('testN');
		assert.ok(html.includes("case 'loadExplanation'"));
	});

	it('handles explanationUpdated message', () => {
		const html = getTransparencyDetailWebviewHtml('testN');
		assert.ok(html.includes("case 'explanationUpdated'"));
	});

	it('has metadata fields', () => {
		const html = getTransparencyDetailWebviewHtml('testN');
		assert.ok(html.includes('field-kind'));
		assert.ok(html.includes('field-spec-link'));
		assert.ok(html.includes('field-created'));
	});

	it('has sections for assumptions, side effects, security checks', () => {
		const html = getTransparencyDetailWebviewHtml('testN');
		assert.ok(html.includes('section-assumptions'));
		assert.ok(html.includes('section-side-effects'));
		assert.ok(html.includes('section-security-checks'));
	});

	it('has sections for data flow and execution path', () => {
		const html = getTransparencyDetailWebviewHtml('testN');
		assert.ok(html.includes('section-data-flow'));
		assert.ok(html.includes('section-execution-path'));
	});

	it('has action buttons', () => {
		const html = getTransparencyDetailWebviewHtml('testN');
		assert.ok(html.includes("type: 'copyToClipboard'"));
		assert.ok(html.includes("type: 'requestRefresh'"));
		assert.ok(html.includes("type: 'linkToSpec'"));
	});

	it('has file link support', () => {
		const html = getTransparencyDetailWebviewHtml('testN');
		assert.ok(html.includes("type: 'openFile'"));
		assert.ok(html.includes('file-link'));
	});

	it('signals ready on mount', () => {
		const html = getTransparencyDetailWebviewHtml('testN');
		assert.ok(html.includes("type: 'ready'"));
	});

	it('rejects nonce with special characters', () => {
		assert.throws(() => getTransparencyDetailWebviewHtml('"alert(1)"'), /Invalid nonce/);
	});

	it('rejects empty nonce', () => {
		assert.throws(() => getTransparencyDetailWebviewHtml(''), /Invalid nonce/);
	});

	it('contains no inline event handlers', () => {
		const html = getTransparencyDetailWebviewHtml('testN');
		assert.ok(!html.match(/\s(onclick|onload|onerror|onsubmit)=/));
	});
});
