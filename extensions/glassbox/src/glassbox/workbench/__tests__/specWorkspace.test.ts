// ---------------------------------------------------------------------------
// Glassbox Phase 3 Tests — Spec Workspace
// ---------------------------------------------------------------------------
// Tests for: spec templates, spec validator, spec formatter,
// spec tree data provider, webview message protocol, webview HTML generator.
// ---------------------------------------------------------------------------

import { strict as assert } from 'node:assert';
import { describe, it, beforeEach } from 'node:test';

import {
	SpecStatus,
	SpecType,
	type AcceptanceCriterion,
	type Constraint,
	type Requirement,
	type Spec,
} from '../../domain/models.ts';
import { createGlassboxStore, type GlassboxStore } from '../../state/store.ts';

// Templates
import {
	SPEC_TEMPLATE_FACTORIES,
	createSpecFromTemplate,
	createFeatureSpecTemplate,
	createSecuritySpecTemplate,
	createBreakingChangeTemplate,
	createDependencyUpdateTemplate,
} from '../specs/specTemplates.ts';

// Validator
import {
	validateSpec,
	getFieldIssues,
	hasErrors,
	hasWarnings,
} from '../specs/specValidator.ts';

// Formatter
import { formatSpecAsMarkdown, formatSpecTitle } from '../../services/specFormatter.ts';

// Tree data provider
import { SpecTreeDataProvider } from '../views/specTreeDataProvider.ts';
import { SpecExplorerViewModel } from '../viewModels/specExplorerViewModel.ts';
import { TreeItemCollapsibleState } from '../vscodeTypes.ts';

// Webview messages
import {
	isFromWebviewMessage,
	isToWebviewMessage,
} from '../views/specEditorMessages.ts';

// Webview HTML
import { getSpecEditorWebviewHtml } from '../views/specEditorWebview.ts';

// ===== Shared helpers =====

function makeFullSpec(overrides: Partial<Spec> = {}): Spec {
	const now = new Date().toISOString();
	return {
		id: 'spec-1',
		title: 'Add OAuth2 login',
		status: SpecStatus.Draft,
		type: SpecType.Feature,
		description: 'Enable users to log in using their Google or GitHub OAuth2 account.',
		requirements: [
			{ id: 'r1', description: 'User can click "Sign in with Google"', priority: 'must' },
			{ id: 'r2', description: 'User can click "Sign in with GitHub"', priority: 'should' },
		],
		acceptanceCriteria: [
			{ id: 'a1', description: 'Happy path: user arrives at dashboard after login', verified: false },
			{ id: 'a2', description: 'Error case: rejected token shows friendly error', verified: true },
		],
		architecturalConstraints: [
			{ id: 'arch-1', kind: 'architectural', description: 'Must work with existing session middleware' },
		],
		securityConstraints: [
			{ id: 'sec-1', kind: 'security', description: 'Never store raw tokens; use short-lived JWT' },
		],
		nonfunctionalRequirements: [
			{ id: 'nfr-1', kind: 'nonfunctional', description: 'Login must complete within 3 seconds on 3G' },
		],
		testPlan: {
			unitTests: ['Unit test token validation logic'],
			integrationTests: ['Integration test auth callback with mock OAuth2 provider'],
			manualSteps: ['Manually sign in with a real Google account'],
		},
		owner: 'alice',
		linkedFiles: ['src/auth/oauth.ts'],
		linkedAgentTasks: [],
		createdAt: now,
		updatedAt: now,
		...overrides,
	};
}

function makeMinimalSpec(overrides: Partial<Spec> = {}): Spec {
	const now = new Date().toISOString();
	return {
		id: 'spec-min',
		title: '',
		status: SpecStatus.Draft,
		type: SpecType.Feature,
		description: '',
		requirements: [],
		acceptanceCriteria: [],
		architecturalConstraints: [],
		securityConstraints: [],
		nonfunctionalRequirements: [],
		testPlan: { unitTests: [], integrationTests: [], manualSteps: [] },
		owner: '',
		linkedFiles: [],
		linkedAgentTasks: [],
		createdAt: now,
		updatedAt: now,
		...overrides,
	};
}

// ===================================================================
// Spec Templates
// ===================================================================

describe('Spec Templates', () => {
	it('createSpecFromTemplate factory exists for every SpecType', () => {
		for (const type of Object.values(SpecType)) {
			const tmpl = createSpecFromTemplate(type, `Test ${type}`, 'dev');
			assert.equal(tmpl.type, type);
			assert.equal(tmpl.status, SpecStatus.Draft);
			assert.equal(tmpl.owner, 'dev');
		}
	});

	it('SPEC_TEMPLATE_FACTORIES covers all SpecTypes', () => {
		const types = Object.values(SpecType);
		assert.equal(Object.keys(SPEC_TEMPLATE_FACTORIES).length, types.length);
		for (const t of types) {
			assert.ok(SPEC_TEMPLATE_FACTORIES[t], `Missing factory for ${t}`);
		}
	});

	it('Feature template has security constraints pre-filled', () => {
		const tmpl = createFeatureSpecTemplate('My Feature', 'bob');
		assert.ok(tmpl.securityConstraints.length >= 1);
	});

	it('Security template has security and architectural constraints', () => {
		const tmpl = createSecuritySpecTemplate('Harden auth', 'bob');
		assert.ok(tmpl.securityConstraints.length >= 2);
		assert.ok(tmpl.architecturalConstraints.length >= 1);
	});

	it('Breaking change template has migration-related requirements', () => {
		const tmpl = createBreakingChangeTemplate('Remove deprecated API', 'bob');
		const hasMigration = tmpl.requirements.some(r =>
			r.description.toLowerCase().includes('migration'),
		);
		assert.ok(hasMigration);
	});

	it('Dependency update template has OSV check in security constraints', () => {
		const tmpl = createDependencyUpdateTemplate('Upgrade lodash', 'bob');
		const hasOSV = tmpl.securityConstraints.some(c =>
			c.description.toLowerCase().includes('osv'),
		);
		assert.ok(hasOSV);
	});

	it('templates start in Draft status', () => {
		for (const type of Object.values(SpecType)) {
			const tmpl = createSpecFromTemplate(type, 'T', 'dev');
			assert.equal(tmpl.status, SpecStatus.Draft);
		}
	});

	it('templates have at least one acceptance criterion', () => {
		for (const type of Object.values(SpecType)) {
			const tmpl = createSpecFromTemplate(type, 'T', 'dev');
			assert.ok(tmpl.acceptanceCriteria.length >= 1, `${type} template missing acceptance criteria`);
		}
	});

	it('template requirement IDs are unique within each template', () => {
		for (const type of Object.values(SpecType)) {
			const tmpl = createSpecFromTemplate(type, 'T', 'dev');
			const ids = tmpl.requirements.map(r => r.id);
			assert.equal(new Set(ids).size, ids.length, `${type} has duplicate requirement IDs`);
		}
	});
});

// ===================================================================
// Spec Validator
// ===================================================================

describe('Spec Validator — valid spec', () => {
	it('full spec passes with no errors', () => {
		const result = validateSpec(makeFullSpec());
		assert.equal(result.isValid, true);
		assert.equal(hasErrors(result), false);
	});

	it('completeness score is > 80 for a full spec', () => {
		const result = validateSpec(makeFullSpec());
		assert.ok(result.completenessScore > 80, `Expected score > 80, got ${result.completenessScore}`);
	});

	it('Draft → Review transition allowed on valid spec', () => {
		const result = validateSpec(makeFullSpec({ status: SpecStatus.Draft }));
		assert.ok(result.canTransitionTo.includes(SpecStatus.Review));
	});
});

describe('Spec Validator — required field errors', () => {
	it('flags missing title as error', () => {
		const result = validateSpec(makeMinimalSpec({ title: '' }));
		const issues = getFieldIssues(result, 'title');
		assert.ok(issues.some(i => i.severity === 'error'));
	});

	it('flags missing description as error', () => {
		const result = validateSpec(makeMinimalSpec({ description: '' }));
		assert.ok(result.issues.some(i => i.field === 'description' && i.severity === 'error'));
	});

	it('flags missing owner as error', () => {
		const result = validateSpec(makeMinimalSpec({ owner: '' }));
		assert.ok(result.issues.some(i => i.field === 'owner' && i.severity === 'error'));
	});

	it('flags empty requirements list as error', () => {
		const result = validateSpec(makeMinimalSpec());
		assert.ok(result.issues.some(i => i.field === 'requirements' && i.severity === 'error'));
	});

	it('flags empty acceptance criteria as error', () => {
		const result = validateSpec(makeMinimalSpec());
		assert.ok(result.issues.some(i => i.field === 'acceptanceCriteria' && i.severity === 'error'));
	});

	it('flags requirement with empty description as error', () => {
		const spec = makeMinimalSpec({
			title: 'T',
			description: 'Sufficient description here to pass',
			owner: 'dev',
			requirements: [{ id: 'r1', description: '', priority: 'must' }],
		});
		const result = validateSpec(spec);
		assert.ok(result.issues.some(i => i.field === 'requirements' && i.severity === 'error'));
	});
});

describe('Spec Validator — security constraint rules', () => {
	it('Feature spec without security constraints is an error', () => {
		const result = validateSpec(makeFullSpec({ securityConstraints: [] }));
		assert.ok(result.issues.some(i => i.field === 'securityConstraints' && i.severity === 'error'));
	});

	it('Security spec without security constraints is an error', () => {
		const spec = makeFullSpec({ type: SpecType.Security, securityConstraints: [] });
		const result = validateSpec(spec);
		assert.ok(result.issues.some(i => i.field === 'securityConstraints' && i.severity === 'error'));
	});

	it('BreakingChange without security constraints is not an error', () => {
		const spec = makeFullSpec({ type: SpecType.BreakingChange, securityConstraints: [] });
		const result = validateSpec(spec);
		assert.ok(!result.issues.some(i => i.field === 'securityConstraints' && i.severity === 'error'));
	});

	it('DependencyUpdate without security constraints is not an error', () => {
		const spec = makeFullSpec({ type: SpecType.DependencyUpdate, securityConstraints: [] });
		const result = validateSpec(spec);
		assert.ok(!result.issues.some(i => i.field === 'securityConstraints' && i.severity === 'error'));
	});
});

describe('Spec Validator — warnings and info', () => {
	it('brief description produces a warning not an error', () => {
		const spec = makeFullSpec({ description: 'Short' });
		const result = validateSpec(spec);
		assert.ok(result.issues.some(i => i.field === 'description' && i.severity === 'warning'));
		assert.ok(!result.issues.some(i => i.field === 'description' && i.severity === 'error'));
	});

	it('missing unit tests produces a warning', () => {
		const spec = makeFullSpec({
			testPlan: { unitTests: [], integrationTests: [], manualSteps: ['Do it manually'] },
		});
		const result = validateSpec(spec);
		assert.ok(result.issues.some(i => i.field === 'testPlan' && i.severity === 'warning'));
	});

	it('no architectural constraints produces a warning', () => {
		const result = validateSpec(makeFullSpec({ architecturalConstraints: [] }));
		assert.ok(hasWarnings(result));
	});
});

describe('Spec Validator — transitions', () => {
	it('invalid spec cannot transition forward', () => {
		const result = validateSpec(makeMinimalSpec()); // has errors
		assert.equal(result.isValid, false);
		// Can only regress (Draft has no regression), so no transitions
		assert.deepStrictEqual(result.canTransitionTo, []);
	});

	it('Review status can regress to Draft even with errors', () => {
		const spec = makeMinimalSpec({ status: SpecStatus.Review });
		const result = validateSpec(spec);
		// Review → Draft is a regression and should always be permitted
		assert.ok(result.canTransitionTo.includes(SpecStatus.Draft));
	});

	it('Approved spec can transition to Implemented when valid', () => {
		const result = validateSpec(makeFullSpec({ status: SpecStatus.Approved }));
		assert.ok(result.canTransitionTo.includes(SpecStatus.Implemented));
	});

	it('Closed spec has no transitions', () => {
		const result = validateSpec(makeFullSpec({ status: SpecStatus.Closed }));
		assert.deepStrictEqual(result.canTransitionTo, []);
	});
});

// ===================================================================
// Spec Formatter
// ===================================================================

describe('Spec Formatter', () => {
	it('includes spec title in heading', () => {
		const md = formatSpecAsMarkdown(makeFullSpec());
		assert.ok(md.includes('Add OAuth2 login'));
	});

	it('includes type label in heading', () => {
		const md = formatSpecAsMarkdown(makeFullSpec({ type: SpecType.Feature }));
		assert.ok(md.includes('[FEATURE]'));
	});

	it('includes BREAKING CHANGE label', () => {
		const md = formatSpecAsMarkdown(makeFullSpec({ type: SpecType.BreakingChange }));
		assert.ok(md.includes('[BREAKING CHANGE]'));
	});

	it('includes DEPENDENCY UPDATE label', () => {
		const md = formatSpecAsMarkdown(makeFullSpec({ type: SpecType.DependencyUpdate }));
		assert.ok(md.includes('[DEPENDENCY UPDATE]'));
	});

	it('outputs requirements grouped by priority', () => {
		const md = formatSpecAsMarkdown(makeFullSpec());
		assert.ok(md.includes('### Must Have'));
		assert.ok(md.includes('### Should Have'));
	});

	it('marks verified acceptance criteria with [x]', () => {
		const spec = makeFullSpec({
			acceptanceCriteria: [
				{ id: 'a1', description: 'Done', verified: true },
				{ id: 'a2', description: 'Pending', verified: false },
			],
		});
		const md = formatSpecAsMarkdown(spec);
		assert.ok(md.includes('- [x] Done'));
		assert.ok(md.includes('- [ ] Pending'));
	});

	it('includes linked files section when present', () => {
		const md = formatSpecAsMarkdown(makeFullSpec());
		assert.ok(md.includes('## Linked Files'));
		assert.ok(md.includes('`src/auth/oauth.ts`'));
	});

	it('omits empty sections', () => {
		const spec = makeFullSpec({ linkedFiles: [], nonfunctionalRequirements: [] });
		const md = formatSpecAsMarkdown(spec);
		assert.ok(!md.includes('## Linked Files'));
		assert.ok(!md.includes('## Non-Functional Requirements'));
	});

	it('formatSpecTitle returns type prefix + title', () => {
		const title = formatSpecTitle(makeFullSpec());
		assert.ok(title.startsWith('[FEATURE]'));
		assert.ok(title.includes('Add OAuth2 login'));
	});
});

// ===================================================================
// Spec Tree Data Provider
// ===================================================================

describe('SpecTreeDataProvider', () => {
	let store: GlassboxStore;
	let viewModel: SpecExplorerViewModel;
	let provider: SpecTreeDataProvider;

	beforeEach(() => {
		store = createGlassboxStore();
		viewModel = new SpecExplorerViewModel(store);
		viewModel.activate();
		provider = new SpecTreeDataProvider(viewModel);
	});

	it('getChildren at root returns empty when store is empty', async () => {
		const children = await provider.getChildren();
		assert.deepStrictEqual(children, []);
	});

	it('getChildren at root returns group nodes', async () => {
		store.specs.set([makeFullSpec({ id: 's1', status: SpecStatus.Draft })]);
		const children = await provider.getChildren();
		assert.equal(children.length, 1);
		assert.equal(children[0]!.kind, 'group');
	});

	it('getChildren of a group returns item nodes', async () => {
		store.specs.set([
			makeFullSpec({ id: 's1', status: SpecStatus.Draft }),
			makeFullSpec({ id: 's2', status: SpecStatus.Draft }),
		]);
		const groups = await provider.getChildren();
		const items = await provider.getChildren(groups[0]);
		assert.equal(items.length, 2);
		assert.ok(items.every(i => i.kind === 'item'));
	});

	it('getChildren of an item returns empty', async () => {
		store.specs.set([makeFullSpec()]);
		const groups = await provider.getChildren();
		const items = await provider.getChildren(groups[0]);
		const children = await provider.getChildren(items[0]);
		assert.deepStrictEqual(children, []);
	});

	it('getTreeItem for a group has collapsed state when empty', () => {
		const treeItem = provider.getTreeItem({
			kind: 'group',
			data: { status: SpecStatus.Draft, label: '📝 Draft', count: 0, specs: [] },
		});
		assert.equal(treeItem.collapsibleState, TreeItemCollapsibleState.None);
	});

	it('getTreeItem for a group is expanded when non-empty', () => {
		const treeItem = provider.getTreeItem({
			kind: 'group',
			data: {
				status: SpecStatus.Draft,
				label: '📝 Draft',
				count: 1,
				specs: [{ id: 's1', title: 'T', status: SpecStatus.Draft, type: SpecType.Feature, owner: 'dev', linkedTaskCount: 0 }],
			},
		});
		assert.equal(treeItem.collapsibleState, TreeItemCollapsibleState.Expanded);
	});

	it('getTreeItem for an item has SPEC_OPEN command', () => {
		const treeItem = provider.getTreeItem({
			kind: 'item',
			data: { id: 's1', title: 'My Spec', status: SpecStatus.Draft, type: SpecType.Feature, owner: 'dev', linkedTaskCount: 2 },
		});
		assert.equal(treeItem.command?.command, 'glassbox.spec.open');
		assert.deepStrictEqual(treeItem.command?.arguments, ['s1']);
	});

	it('fires onDidChangeTreeData when store changes', () => {
		let fired = false;
		provider.onDidChangeTreeData(() => { fired = true; });
		store.specs.set([makeFullSpec()]);
		assert.equal(fired, true);
	});

	it('getParent of an item returns the correct group', async () => {
		store.specs.set([makeFullSpec({ id: 's1', status: SpecStatus.Draft })]);
		const groups = await provider.getChildren();
		const items = await provider.getChildren(groups[0]);
		const parent = await provider.getParent!(items[0]!);
		assert.equal(parent?.kind, 'group');
	});

	it('getParent of a group returns undefined', async () => {
		store.specs.set([makeFullSpec()]);
		const groups = await provider.getChildren();
		const parent = await provider.getParent!(groups[0]!);
		assert.equal(parent, undefined);
	});
});

// ===================================================================
// Webview Message Protocol
// ===================================================================

describe('Webview Message Protocol — type guards', () => {
	it('identifies valid ToWebviewMessage types', () => {
		assert.ok(isToWebviewMessage({ type: 'loadSpec', spec: {} }));
		assert.ok(isToWebviewMessage({ type: 'loading' }));
		assert.ok(isToWebviewMessage({ type: 'validationResult', result: {} }));
		assert.ok(isToWebviewMessage({ type: 'statusChanged', newStatus: 'draft', specId: '1' }));
		assert.ok(isToWebviewMessage({ type: 'saveConfirmed', specId: '1', updatedAt: '' }));
		assert.ok(isToWebviewMessage({ type: 'saveError', specId: '1', message: 'oops' }));
		assert.ok(isToWebviewMessage({ type: 'unload' }));
	});

	it('rejects non-ToWebviewMessage types', () => {
		assert.ok(!isToWebviewMessage({ type: 'save' }));
		assert.ok(!isToWebviewMessage({ type: 'ready' }));
		assert.ok(!isToWebviewMessage(null));
		assert.ok(!isToWebviewMessage('loadSpec'));
		assert.ok(!isToWebviewMessage({}));
	});

	it('identifies valid FromWebviewMessage types', () => {
		assert.ok(isFromWebviewMessage({ type: 'ready' }));
		assert.ok(isFromWebviewMessage({ type: 'save', specId: '1', updates: {} }));
		assert.ok(isFromWebviewMessage({ type: 'requestValidation', specId: '1' }));
		assert.ok(isFromWebviewMessage({ type: 'requestTransition', specId: '1', newStatus: 'review' }));
		assert.ok(isFromWebviewMessage({ type: 'addRequirement', specId: '1', description: 'x', priority: 'must' }));
		assert.ok(isFromWebviewMessage({ type: 'removeRequirement', specId: '1', requirementId: 'r1' }));
		assert.ok(isFromWebviewMessage({ type: 'toggleCriterionVerified', specId: '1', criterionId: 'a1' }));
	});

	it('rejects non-FromWebviewMessage types', () => {
		assert.ok(!isFromWebviewMessage({ type: 'loadSpec' }));
		assert.ok(!isFromWebviewMessage({ type: 'loading' }));
		assert.ok(!isFromWebviewMessage(null));
		assert.ok(!isFromWebviewMessage(undefined));
	});
});

// ===================================================================
// Spec Editor Webview HTML Generator
// ===================================================================

describe('getSpecEditorWebviewHtml', () => {
	it('generates valid HTML with the nonce embedded', () => {
		const nonce = 'abc123XYZ';
		const html = getSpecEditorWebviewHtml(nonce);
		assert.ok(html.includes(`nonce-${nonce}`));
		assert.ok(html.includes(`nonce="${nonce}"`));
	});

	it('CSP contains default-src none', () => {
		const html = getSpecEditorWebviewHtml('testnonce123');
		assert.ok(html.includes("default-src 'none'"));
	});

	it('has acquireVsCodeApi call in script', () => {
		const html = getSpecEditorWebviewHtml('testnonce123');
		assert.ok(html.includes('acquireVsCodeApi'));
	});

	it('has all required message type handlers', () => {
		const html = getSpecEditorWebviewHtml('testnonce123');
		assert.ok(html.includes("case 'loadSpec'"));
		assert.ok(html.includes("case 'validationResult'"));
		assert.ok(html.includes("case 'statusChanged'"));
		assert.ok(html.includes("case 'saveConfirmed'"));
	});

	it('signals ready on mount', () => {
		const html = getSpecEditorWebviewHtml('testnonce123');
		assert.ok(html.includes("type: 'ready'"));
	});

	it('rejects nonce with special characters', () => {
		assert.throws(
			() => getSpecEditorWebviewHtml('<script>'),
			/Invalid nonce/,
		);
	});

	it('rejects empty nonce', () => {
		assert.throws(
			() => getSpecEditorWebviewHtml(''),
			/Invalid nonce/,
		);
	});

	it('escapeHtml function present in output', () => {
		const html = getSpecEditorWebviewHtml('testnonce123');
		assert.ok(html.includes('escapeHtml'));
	});

	it('contains no inline event handlers (no onclick= etc)', () => {
		const html = getSpecEditorWebviewHtml('testnonce123');
		// All event listeners must be added via addEventListener, not inline
		assert.ok(!html.match(/\s(onclick|onload|onerror|onsubmit)=/));
	});
});
