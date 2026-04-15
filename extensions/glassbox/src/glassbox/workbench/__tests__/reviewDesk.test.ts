// ---------------------------------------------------------------------------
// Glassbox Phase 8 Tests — Review Desk
// ---------------------------------------------------------------------------
// Tests for: review tree data provider, review desk / detail message
// protocols, desk / detail webview HTML generators, REVIEW_SIGN_OFF
// command handler wiring, and barrel exports.
// ---------------------------------------------------------------------------

import { strict as assert } from 'node:assert';
import { describe, it, beforeEach } from 'node:test';

import {
	ReviewVerdict,
	type ReviewItem,
	type ReviewChecklistItem,
	type ReviewSignoff,
	type SecurityFinding,
	Severity,
	SecurityCategory,
	RemediationStatus,
} from '../../domain/models.ts';
import type { GitDiff, GitDiffHunk } from '../../domain/providers.ts';
import { createGlassboxStore, type GlassboxStore } from '../../state/store.ts';

// View model
import { ReviewQueueViewModel, type ReviewTreeItem, type ReviewSummary } from '../viewModels/reviewQueueViewModel.ts';
import { TreeItemCollapsibleState } from '../vscodeTypes.ts';

// Tree data provider
import { ReviewTreeDataProvider, type ReviewTreeNode, type ReviewGroupNode, type ReviewItemNode } from '../views/reviewTreeDataProvider.ts';

// Desk messages
import { isToReviewMessage, isFromReviewMessage } from '../views/reviewDeskMessages.ts';

// Detail messages
import { isToReviewDetailMessage, isFromReviewDetailMessage } from '../views/reviewDetailMessages.ts';

// Webviews
import { getReviewDeskWebviewHtml } from '../views/reviewDeskWebview.ts';
import { getReviewDetailWebviewHtml } from '../views/reviewDetailWebview.ts';

// Pane
import { ALL_PANES, REVIEW_DESK_PANE } from '../panes/index.ts';

// Commands
import { Commands, createCommandHandlers } from '../commands.ts';

// ===== Factories =====

function makeChecklistItem(overrides: Partial<ReviewChecklistItem> = {}): ReviewChecklistItem {
	return {
		id: 'chk-1',
		description: 'Verify edge cases',
		source: 'auto',
		checked: false,
		...overrides,
	};
}

function makeSignoff(overrides: Partial<ReviewSignoff> = {}): ReviewSignoff {
	return {
		specSatisfied: ReviewVerdict.Yes,
		testsAdequate: ReviewVerdict.Yes,
		securityReviewed: ReviewVerdict.Yes,
		architectureImpactAcknowledged: true,
		readyToMerge: true,
		reviewer: 'reviewer-1',
		signedOffAt: '2026-04-14T00:00:00.000Z',
		...overrides,
	};
}

function makeFinding(overrides: Partial<SecurityFinding> = {}): SecurityFinding {
	return {
		id: 'finding-1',
		severity: Severity.High,
		confidence: 'high',
		exploitability: 'high',
		blastRadius: 'moderate',
		category: SecurityCategory.Injection,
		source: 'semgrep',
		affectedFiles: ['src/app.ts'],
		affectedFunctions: [],
		introducedInCurrentBranch: true,
		aiGeneratedRelated: false,
		remediationStatus: RemediationStatus.Open,
		description: 'SQL injection risk',
		verified: false,
		createdAt: '2026-04-14T00:00:00.000Z',
		updatedAt: '2026-04-14T00:00:00.000Z',
		...overrides,
	};
}

function makeReviewItem(overrides: Partial<ReviewItem> = {}): ReviewItem {
	return {
		id: 'review-1',
		filePath: 'src/app.ts',
		lineRange: { start: 1, end: 50 },
		changeType: 'modified',
		securityDelta: [],
		testsAffected: ['tests/app.test.ts'],
		openQuestions: [],
		checklist: [makeChecklistItem()],
		...overrides,
	};
}

function makeDiff(overrides: Partial<GitDiff> = {}): GitDiff {
	return {
		filePath: 'src/app.ts',
		isBinary: false,
		hunks: [{
			oldStart: 1,
			oldLines: 5,
			newStart: 1,
			newLines: 7,
			content: ' line1\n-line2\n+line2-mod\n+line2-new\n line3',
		}],
		...overrides,
	};
}

// ===== ReviewTreeDataProvider =====

describe('ReviewTreeDataProvider', () => {
	let store: GlassboxStore;
	let vm: ReviewQueueViewModel;
	let provider: ReviewTreeDataProvider;

	beforeEach(() => {
		store = createGlassboxStore();
		vm = new ReviewQueueViewModel(store);
		vm.activate();
		provider = new ReviewTreeDataProvider(vm);
	});

	it('returns empty children for empty store', () => {
		const roots = provider.getChildren();
		assert.equal(roots.length, 0);
	});

	it('groups items by change type', () => {
		store.reviewItems.set([
			makeReviewItem({ id: 'r1', changeType: 'modified' }),
			makeReviewItem({ id: 'r2', changeType: 'added', filePath: 'src/new.ts' }),
			makeReviewItem({ id: 'r3', changeType: 'deleted', filePath: 'src/old.ts' }),
		]);

		const roots = provider.getChildren();
		assert.equal(roots.length, 3);
		assert.equal(roots[0]!.kind, 'group');
		// Order: modified, added, deleted
		assert.equal((roots[0] as ReviewGroupNode).changeType, 'modified');
		assert.equal((roots[1] as ReviewGroupNode).changeType, 'added');
		assert.equal((roots[2] as ReviewGroupNode).changeType, 'deleted');
	});

	it('returns group children as item nodes', () => {
		store.reviewItems.set([
			makeReviewItem({ id: 'r1', changeType: 'modified' }),
			makeReviewItem({ id: 'r2', changeType: 'modified', filePath: 'src/b.ts' }),
		]);

		const roots = provider.getChildren();
		assert.equal(roots.length, 1);
		const children = provider.getChildren(roots[0]);
		assert.equal(children.length, 2);
		assert.equal(children[0]!.kind, 'item');
		assert.equal(children[1]!.kind, 'item');
	});

	it('returns empty for leaf item children', () => {
		store.reviewItems.set([makeReviewItem()]);
		const roots = provider.getChildren();
		const children = provider.getChildren(roots[0]);
		const leaf = children[0];
		assert.equal(provider.getChildren(leaf).length, 0);
	});

	it('produces group tree item with expanded state', () => {
		store.reviewItems.set([makeReviewItem()]);
		const roots = provider.getChildren();
		const treeItem = provider.getTreeItem(roots[0]!);
		assert.ok(treeItem.label?.toString().includes('Modified'));
		assert.equal(treeItem.collapsibleState, TreeItemCollapsibleState.Expanded);
		assert.equal(treeItem.contextValue, 'reviewGroup');
	});

	it('produces item tree item with checklist progress', () => {
		store.reviewItems.set([makeReviewItem({
			checklist: [
				makeChecklistItem({ id: 'c1', checked: true }),
				makeChecklistItem({ id: 'c2', checked: false }),
			],
		})]);

		const roots = provider.getChildren();
		const children = provider.getChildren(roots[0]!);
		const treeItem = provider.getTreeItem(children[0]!);
		assert.ok(treeItem.description?.toString().includes('1/2'));
		assert.equal(treeItem.collapsibleState, TreeItemCollapsibleState.None);
	});

	it('shows security badge for items with security delta', () => {
		store.reviewItems.set([makeReviewItem({
			securityDelta: [makeFinding()],
		})]);

		const roots = provider.getChildren();
		const children = provider.getChildren(roots[0]!);
		const treeItem = provider.getTreeItem(children[0]!);
		assert.ok(treeItem.label?.toString().includes('🔒'));
		assert.equal(treeItem.contextValue, 'reviewItemSecurity');
	});

	it('shows signed badge for signed-off items', () => {
		store.reviewItems.set([makeReviewItem({
			signoff: makeSignoff(),
		})]);

		const roots = provider.getChildren();
		const children = provider.getChildren(roots[0]!);
		const treeItem = provider.getTreeItem(children[0]!);
		assert.ok(treeItem.label?.toString().includes('✅'));
		assert.equal(treeItem.contextValue, 'reviewItemSigned');
	});

	it('item tree item carries REVIEW_LOAD_DIFF command', () => {
		store.reviewItems.set([makeReviewItem()]);
		const roots = provider.getChildren();
		const children = provider.getChildren(roots[0]!);
		const treeItem = provider.getTreeItem(children[0]!);
		assert.equal(treeItem.command?.command, Commands.REVIEW_LOAD_DIFF);
	});

	it('getParent returns group for item node', () => {
		store.reviewItems.set([makeReviewItem()]);
		const roots = provider.getChildren();
		const children = provider.getChildren(roots[0]);
		const parent = provider.getParent(children[0]!);
		assert.ok(parent);
		assert.equal(parent!.kind, 'group');
	});

	it('getParent returns undefined for group node', () => {
		store.reviewItems.set([makeReviewItem()]);
		const roots = provider.getChildren();
		assert.equal(provider.getParent(roots[0]!), undefined);
	});

	it('emits change events on view model change', () => {
		let changed = false;
		provider.onDidChangeTreeData(() => { changed = true; });
		store.reviewItems.set([makeReviewItem()]);
		assert.ok(changed);
	});

	it('dispose clears listeners', () => {
		let changed = false;
		provider.onDidChangeTreeData(() => { changed = true; });
		provider.dispose();
		store.reviewItems.set([makeReviewItem()]);
		assert.ok(!changed);
	});

	it('skips empty change type groups', () => {
		store.reviewItems.set([
			makeReviewItem({ id: 'r1', changeType: 'added' }),
		]);
		const roots = provider.getChildren();
		assert.equal(roots.length, 1);
		assert.equal((roots[0] as ReviewGroupNode).changeType, 'added');
	});
});

// ===== ReviewTreeDataProvider change type ordering =====

describe('ReviewTreeDataProvider change type ordering', () => {
	let store: GlassboxStore;
	let vm: ReviewQueueViewModel;
	let provider: ReviewTreeDataProvider;

	beforeEach(() => {
		store = createGlassboxStore();
		vm = new ReviewQueueViewModel(store);
		vm.activate();
		provider = new ReviewTreeDataProvider(vm);
	});

	it('orders groups as modified → added → deleted', () => {
		store.reviewItems.set([
			makeReviewItem({ id: 'r1', changeType: 'deleted', filePath: 'src/z.ts' }),
			makeReviewItem({ id: 'r2', changeType: 'added', filePath: 'src/y.ts' }),
			makeReviewItem({ id: 'r3', changeType: 'modified', filePath: 'src/x.ts' }),
		]);

		const roots = provider.getChildren();
		const types = roots.map(r => (r as ReviewGroupNode).changeType);
		assert.deepEqual(types, ['modified', 'added', 'deleted']);
	});

	it('handles single change type', () => {
		store.reviewItems.set([
			makeReviewItem({ id: 'r1', changeType: 'deleted' }),
		]);
		const roots = provider.getChildren();
		assert.equal(roots.length, 1);
		assert.equal((roots[0] as ReviewGroupNode).changeType, 'deleted');
	});
});

// ===== Review Desk Messages =====

describe('Review Desk Messages', () => {
	it('isToReviewMessage accepts reviewState', () => {
		assert.ok(isToReviewMessage({
			type: 'reviewState', diffs: [], summary: { totalItems: 0, signedOff: 0, pending: 0, readyToMerge: false, hasSecurityConcerns: false }, checklist: [],
		}));
	});

	it('isToReviewMessage accepts diffLoaded', () => {
		assert.ok(isToReviewMessage({ type: 'diffLoaded', diff: makeDiff() }));
	});

	it('isToReviewMessage accepts checklistUpdated', () => {
		assert.ok(isToReviewMessage({ type: 'checklistUpdated', checklist: [] }));
	});

	it('isToReviewMessage accepts signoffUpdated', () => {
		assert.ok(isToReviewMessage({ type: 'signoffUpdated', signoff: makeSignoff() }));
	});

	it('isToReviewMessage accepts loading', () => {
		assert.ok(isToReviewMessage({ type: 'loading' }));
	});

	it('isToReviewMessage accepts cleared', () => {
		assert.ok(isToReviewMessage({ type: 'cleared' }));
	});

	it('isToReviewMessage rejects unknown', () => {
		assert.ok(!isToReviewMessage({ type: 'unknown' }));
	});

	it('isToReviewMessage rejects non-object', () => {
		assert.ok(!isToReviewMessage('string'));
		assert.ok(!isToReviewMessage(null));
		assert.ok(!isToReviewMessage(42));
	});

	it('isFromReviewMessage accepts loadDiff', () => {
		assert.ok(isFromReviewMessage({ type: 'loadDiff' }));
	});

	it('isFromReviewMessage accepts selectFile', () => {
		assert.ok(isFromReviewMessage({ type: 'selectFile', filePath: 'a.ts' }));
	});

	it('isFromReviewMessage accepts toggleChecklistItem', () => {
		assert.ok(isFromReviewMessage({ type: 'toggleChecklistItem', reviewItemId: 'r1', checklistItemId: 'c1', checkedBy: 'user' }));
	});

	it('isFromReviewMessage accepts addChecklistItem', () => {
		assert.ok(isFromReviewMessage({ type: 'addChecklistItem', reviewItemId: 'r1', description: 'test', source: 'manual' }));
	});

	it('isFromReviewMessage accepts signOff', () => {
		assert.ok(isFromReviewMessage({ type: 'signOff', reviewItemId: 'r1', signoff: makeSignoff() }));
	});

	it('isFromReviewMessage accepts openFile', () => {
		assert.ok(isFromReviewMessage({ type: 'openFile', filePath: 'a.ts' }));
	});

	it('isFromReviewMessage accepts requestClear', () => {
		assert.ok(isFromReviewMessage({ type: 'requestClear' }));
	});

	it('isFromReviewMessage accepts setVerdict', () => {
		assert.ok(isFromReviewMessage({ type: 'setVerdict', reviewItemId: 'r1', field: 'specSatisfied', verdict: ReviewVerdict.Yes }));
	});

	it('isFromReviewMessage accepts ready', () => {
		assert.ok(isFromReviewMessage({ type: 'ready' }));
	});

	it('isFromReviewMessage rejects unknown', () => {
		assert.ok(!isFromReviewMessage({ type: 'unknown' }));
	});
});

// ===== Review Detail Messages =====

describe('Review Detail Messages', () => {
	it('isToReviewDetailMessage accepts loadItem', () => {
		assert.ok(isToReviewDetailMessage({
			type: 'loadItem', id: 'r1', filePath: 'a.ts', changeType: 'modified',
			hunks: [], checklist: [], securityDelta: [], testsAffected: [], openQuestions: [],
		}));
	});

	it('isToReviewDetailMessage accepts checklistUpdated', () => {
		assert.ok(isToReviewDetailMessage({ type: 'checklistUpdated', checklist: [] }));
	});

	it('isToReviewDetailMessage accepts signoffUpdated', () => {
		assert.ok(isToReviewDetailMessage({ type: 'signoffUpdated', signoff: makeSignoff() }));
	});

	it('isToReviewDetailMessage accepts loading', () => {
		assert.ok(isToReviewDetailMessage({ type: 'loading' }));
	});

	it('isToReviewDetailMessage accepts unload', () => {
		assert.ok(isToReviewDetailMessage({ type: 'unload' }));
	});

	it('isToReviewDetailMessage rejects unknown', () => {
		assert.ok(!isToReviewDetailMessage({ type: 'unknown' }));
	});

	it('isToReviewDetailMessage rejects non-object', () => {
		assert.ok(!isToReviewDetailMessage(null));
		assert.ok(!isToReviewDetailMessage(42));
	});

	it('isFromReviewDetailMessage accepts toggleChecklistItem', () => {
		assert.ok(isFromReviewDetailMessage({ type: 'toggleChecklistItem', reviewItemId: 'r1', checklistItemId: 'c1', checkedBy: 'user' }));
	});

	it('isFromReviewDetailMessage accepts addChecklistItem', () => {
		assert.ok(isFromReviewDetailMessage({ type: 'addChecklistItem', reviewItemId: 'r1', description: 'test', source: 'manual' }));
	});

	it('isFromReviewDetailMessage accepts signOff', () => {
		assert.ok(isFromReviewDetailMessage({ type: 'signOff', reviewItemId: 'r1', signoff: makeSignoff() }));
	});

	it('isFromReviewDetailMessage accepts setVerdict', () => {
		assert.ok(isFromReviewDetailMessage({ type: 'setVerdict', reviewItemId: 'r1', field: 'testsAdequate', verdict: ReviewVerdict.Partial }));
	});

	it('isFromReviewDetailMessage accepts openFile', () => {
		assert.ok(isFromReviewDetailMessage({ type: 'openFile', filePath: 'a.ts' }));
	});

	it('isFromReviewDetailMessage accepts openSpec', () => {
		assert.ok(isFromReviewDetailMessage({ type: 'openSpec', specId: 'spec-1' }));
	});

	it('isFromReviewDetailMessage accepts openFinding', () => {
		assert.ok(isFromReviewDetailMessage({ type: 'openFinding', findingId: 'f-1' }));
	});

	it('isFromReviewDetailMessage accepts ready', () => {
		assert.ok(isFromReviewDetailMessage({ type: 'ready' }));
	});

	it('isFromReviewDetailMessage rejects unknown', () => {
		assert.ok(!isFromReviewDetailMessage({ type: 'bogus' }));
	});
});

// ===== Review Desk Webview HTML =====

describe('Review Desk Webview HTML', () => {
	const nonce = 'testNonce123';

	it('returns a string starting with <!DOCTYPE html>', () => {
		const html = getReviewDeskWebviewHtml(nonce);
		assert.ok(html.startsWith('<!DOCTYPE html>'));
	});

	it('embeds the nonce in CSP meta tag', () => {
		const html = getReviewDeskWebviewHtml(nonce);
		assert.ok(html.includes(`script-src 'nonce-${nonce}'`));
		assert.ok(html.includes(`style-src 'nonce-${nonce}'`));
	});

	it('embeds the nonce in style tag', () => {
		const html = getReviewDeskWebviewHtml(nonce);
		assert.ok(html.includes(`<style nonce="${nonce}">`));
	});

	it('embeds the nonce in script tag', () => {
		const html = getReviewDeskWebviewHtml(nonce);
		assert.ok(html.includes(`<script nonce="${nonce}">`));
	});

	it('includes load diff button', () => {
		const html = getReviewDeskWebviewHtml(nonce);
		assert.ok(html.includes('Load Diff'));
	});

	it('includes file list container', () => {
		const html = getReviewDeskWebviewHtml(nonce);
		assert.ok(html.includes('id="file-list"'));
	});

	it('includes diff area', () => {
		const html = getReviewDeskWebviewHtml(nonce);
		assert.ok(html.includes('id="diff-area"'));
	});

	it('includes checklist section', () => {
		const html = getReviewDeskWebviewHtml(nonce);
		assert.ok(html.includes('id="checklist-section"'));
	});

	it('includes signoff section', () => {
		const html = getReviewDeskWebviewHtml(nonce);
		assert.ok(html.includes('id="signoff-section"'));
	});

	it('includes verdict selectors', () => {
		const html = getReviewDeskWebviewHtml(nonce);
		assert.ok(html.includes('id="verdict-spec"'));
		assert.ok(html.includes('id="verdict-tests"'));
		assert.ok(html.includes('id="verdict-security"'));
	});

	it('includes merge status element', () => {
		const html = getReviewDeskWebviewHtml(nonce);
		assert.ok(html.includes('id="merge-status"'));
	});

	it('throws for invalid nonce', () => {
		assert.throws(() => getReviewDeskWebviewHtml('<script>'), /Invalid nonce/);
	});

	it('includes acquireVsCodeApi call', () => {
		const html = getReviewDeskWebviewHtml(nonce);
		assert.ok(html.includes('acquireVsCodeApi()'));
	});

	it('posts ready message', () => {
		const html = getReviewDeskWebviewHtml(nonce);
		assert.ok(html.includes("type: 'ready'"));
	});
});

// ===== Review Detail Webview HTML =====

describe('Review Detail Webview HTML', () => {
	const nonce = 'detailNonce456';

	it('returns a string starting with <!DOCTYPE html>', () => {
		const html = getReviewDetailWebviewHtml(nonce);
		assert.ok(html.startsWith('<!DOCTYPE html>'));
	});

	it('embeds the nonce in CSP meta tag', () => {
		const html = getReviewDetailWebviewHtml(nonce);
		assert.ok(html.includes(`script-src 'nonce-${nonce}'`));
	});

	it('embeds the nonce in style and script tags', () => {
		const html = getReviewDetailWebviewHtml(nonce);
		assert.ok(html.includes(`<style nonce="${nonce}">`));
		assert.ok(html.includes(`<script nonce="${nonce}">`));
	});

	it('includes empty state', () => {
		const html = getReviewDetailWebviewHtml(nonce);
		assert.ok(html.includes('id="empty-state"'));
	});

	it('includes diff section', () => {
		const html = getReviewDetailWebviewHtml(nonce);
		assert.ok(html.includes('id="diff-section"'));
	});

	it('includes checklist section', () => {
		const html = getReviewDetailWebviewHtml(nonce);
		assert.ok(html.includes('id="checklist-section"'));
	});

	it('includes security section', () => {
		const html = getReviewDetailWebviewHtml(nonce);
		assert.ok(html.includes('id="security-section"'));
	});

	it('includes tests section', () => {
		const html = getReviewDetailWebviewHtml(nonce);
		assert.ok(html.includes('id="tests-section"'));
	});

	it('includes questions section', () => {
		const html = getReviewDetailWebviewHtml(nonce);
		assert.ok(html.includes('id="questions-section"'));
	});

	it('includes signoff section', () => {
		const html = getReviewDetailWebviewHtml(nonce);
		assert.ok(html.includes('id="signoff-section"'));
	});

	it('includes action bar', () => {
		const html = getReviewDetailWebviewHtml(nonce);
		assert.ok(html.includes('id="action-bar"'));
		assert.ok(html.includes('Open File'));
	});

	it('throws for invalid nonce', () => {
		assert.throws(() => getReviewDetailWebviewHtml('<img>'), /Invalid nonce/);
	});

	it('includes acquireVsCodeApi', () => {
		const html = getReviewDetailWebviewHtml(nonce);
		assert.ok(html.includes('acquireVsCodeApi()'));
	});
});

// ===== Review Desk Pane =====

describe('Review Desk Pane', () => {
	it('REVIEW_DESK_PANE has correct id', () => {
		assert.equal(REVIEW_DESK_PANE.id, 'glassbox.pane.reviewDesk');
	});

	it('REVIEW_DESK_PANE has correct editorTypeId', () => {
		assert.equal(REVIEW_DESK_PANE.editorTypeId, 'glassbox.reviewDesk');
	});

	it('ALL_PANES includes REVIEW_DESK_PANE', () => {
		assert.ok(ALL_PANES.some(p => p.id === REVIEW_DESK_PANE.id));
	});

	it('REVIEW_DESK_PANE has a title', () => {
		assert.equal(REVIEW_DESK_PANE.title, 'Review Desk');
	});
});

// ===== REVIEW_SIGN_OFF Command Handler =====

describe('REVIEW_SIGN_OFF command handler', () => {
	it('is registered in command handlers', () => {
		const signOffCalls: Array<{ reviewItemId: string; signoff: ReviewSignoff }> = [];
		const mockCtx = {
			spec: {} as any,
			security: {} as any,
			agent: {} as any,
			review: {
				loadDiff: async () => [],
				addReviewItem: () => {},
				getReviewItem: () => undefined,
				getItemsForSpec: () => [],
				toggleChecklistItem: () => {},
				addChecklistItem: () => {},
				signOff: (reviewItemId: string, signoff: ReviewSignoff) => {
					signOffCalls.push({ reviewItemId, signoff });
				},
				isReadyToMerge: () => false,
				getPendingItems: () => [],
				clearReview: () => {},
			} as any,
			systemMap: {} as any,
			transparency: {} as any,
			getSecurityFindings: () => [],
		};

		const handlers = createCommandHandlers(mockCtx);
		const handler = handlers[Commands.REVIEW_SIGN_OFF];
		assert.ok(handler, 'REVIEW_SIGN_OFF handler must exist');
	});

	it('delegates to review.signOff', () => {
		const signOffCalls: Array<{ reviewItemId: string; signoff: ReviewSignoff }> = [];
		const mockCtx = {
			spec: {} as any,
			security: {} as any,
			agent: {} as any,
			review: {
				loadDiff: async () => [],
				addReviewItem: () => {},
				getReviewItem: () => undefined,
				getItemsForSpec: () => [],
				toggleChecklistItem: () => {},
				addChecklistItem: () => {},
				signOff: (reviewItemId: string, signoff: ReviewSignoff) => {
					signOffCalls.push({ reviewItemId, signoff });
				},
				isReadyToMerge: () => false,
				getPendingItems: () => [],
				clearReview: () => {},
			} as any,
			systemMap: {} as any,
			transparency: {} as any,
			getSecurityFindings: () => [],
		};

		const handlers = createCommandHandlers(mockCtx);
		const signoff = makeSignoff();
		handlers[Commands.REVIEW_SIGN_OFF]('review-1', signoff);
		assert.equal(signOffCalls.length, 1);
		assert.equal(signOffCalls[0]!.reviewItemId, 'review-1');
		assert.deepEqual(signOffCalls[0]!.signoff, signoff);
	});
});

// ===== Barrel Exports =====

describe('Review Desk barrel exports', () => {
	it('views/index exports ReviewTreeDataProvider', async () => {
		const mod = await import('../views/index.ts');
		assert.ok(mod.ReviewTreeDataProvider);
	});

	it('views/index exports review desk message guards', async () => {
		const mod = await import('../views/index.ts');
		assert.equal(typeof mod.isToReviewMessage, 'function');
		assert.equal(typeof mod.isFromReviewMessage, 'function');
	});

	it('views/index exports review desk webview generator', async () => {
		const mod = await import('../views/index.ts');
		assert.equal(typeof mod.getReviewDeskWebviewHtml, 'function');
	});

	it('views/index exports review detail message guards', async () => {
		const mod = await import('../views/index.ts');
		assert.equal(typeof mod.isToReviewDetailMessage, 'function');
		assert.equal(typeof mod.isFromReviewDetailMessage, 'function');
	});

	it('views/index exports review detail webview generator', async () => {
		const mod = await import('../views/index.ts');
		assert.equal(typeof mod.getReviewDetailWebviewHtml, 'function');
	});

	it('viewModels/index exports ReviewTreeItem and ReviewSummary types', async () => {
		const mod = await import('../viewModels/index.ts');
		assert.ok(mod.ReviewQueueViewModel);
	});
});
