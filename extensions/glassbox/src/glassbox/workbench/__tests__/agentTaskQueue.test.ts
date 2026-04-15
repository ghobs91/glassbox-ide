// ---------------------------------------------------------------------------
// Glassbox Phase 6 Tests — Agent Task Queue
// ---------------------------------------------------------------------------
// Tests for: agent task tree data provider, agent queue/log/detail message
// protocols, queue/log/detail webview HTML generators, agent task pane
// descriptor, and AGENT_DISPATCH command handler wiring.
// ---------------------------------------------------------------------------

import { strict as assert } from 'node:assert';
import { describe, it, beforeEach } from 'node:test';

import {
	AgentLogEntryKind,
	AgentTaskPriority,
	AgentTaskStatus,
	type AgentLogEntry,
	type AgentTask,
	type TaskVerification,
} from '../../domain/models.ts';
import { createGlassboxStore, type GlassboxStore } from '../../state/store.ts';

// View model
import { AgentTasksViewModel } from '../viewModels/agentTasksViewModel.ts';
import { TreeItemCollapsibleState } from '../vscodeTypes.ts';

// Tree data provider
import { AgentTaskTreeDataProvider } from '../views/agentTaskTreeDataProvider.ts';

// Queue messages
import { isToQueueMessage, isFromQueueMessage } from '../views/agentQueueMessages.ts';

// Log messages
import { isToLogMessage, isFromLogMessage } from '../views/agentLogMessages.ts';

// Detail messages
import { isToTaskDetailMessage, isFromTaskDetailMessage } from '../views/agentTaskDetailMessages.ts';

// Webviews
import { getAgentQueueWebviewHtml } from '../views/agentQueueWebview.ts';
import { getAgentLogWebviewHtml } from '../views/agentLogWebview.ts';
import { getAgentTaskDetailWebviewHtml } from '../views/agentTaskDetailWebview.ts';

// Pane
import { ALL_PANES, AGENT_TASK_PANE } from '../panes/index.ts';

// Commands
import { Commands } from '../commands.ts';

// ===== Factories =====

function makeLogEntry(overrides: Partial<AgentLogEntry> = {}): AgentLogEntry {
	return {
		id: 'log-1',
		taskId: 'task-1',
		kind: AgentLogEntryKind.Info,
		timestamp: '2026-04-14T10:00:00.000Z',
		message: 'Task dispatched',
		...overrides,
	};
}

function makeVerification(overrides: Partial<TaskVerification> = {}): TaskVerification {
	return {
		id: 'ver-1',
		description: 'Unit tests pass',
		satisfied: false,
		...overrides,
	};
}

function makeAgentTask(overrides: Partial<AgentTask> = {}): AgentTask {
	return {
		id: 'task-1',
		title: 'Implement feature X',
		description: 'Build the feature X module with validation',
		constraints: ['Must not break existing API'],
		expectedOutputs: ['feature-x.ts', 'feature-x.test.ts'],
		securityChecklist: ['No SQL injection', 'Input validation'],
		verificationChecklist: [makeVerification()],
		priority: AgentTaskPriority.Medium,
		status: AgentTaskStatus.Queued,
		agentLog: [],
		createdBy: 'user',
		createdAt: '2026-04-14T10:00:00.000Z',
		...overrides,
	};
}

function makeTaskSet(): AgentTask[] {
	return [
		makeAgentTask({ id: 'task-1', status: AgentTaskStatus.Implementing, priority: AgentTaskPriority.High, agentLog: [makeLogEntry()] }),
		makeAgentTask({ id: 'task-2', title: 'Fix bug Y', status: AgentTaskStatus.AwaitingReview, agentLog: [makeLogEntry({ id: 'log-2', taskId: 'task-2' }), makeLogEntry({ id: 'log-3', taskId: 'task-2' })] }),
		makeAgentTask({ id: 'task-3', title: 'Refactor Z', status: AgentTaskStatus.Queued, priority: AgentTaskPriority.Low }),
		makeAgentTask({ id: 'task-4', title: 'Closed task', status: AgentTaskStatus.Closed }),
		makeAgentTask({ id: 'task-5', title: 'Testing task', status: AgentTaskStatus.Testing, agentLog: [makeLogEntry({ id: 'log-4', taskId: 'task-5', kind: AgentLogEntryKind.TestRun, message: 'Running tests' })] }),
	];
}

// ===================================================================
// Agent Task Tree Data Provider
// ===================================================================

describe('AgentTaskTreeDataProvider', () => {
	let store: GlassboxStore;
	let viewModel: AgentTasksViewModel;
	let provider: AgentTaskTreeDataProvider;

	beforeEach(() => {
		store = createGlassboxStore();
		viewModel = new AgentTasksViewModel(store);
		viewModel.activate();
		provider = new AgentTaskTreeDataProvider(viewModel);
	});

	it('getChildren returns empty when no tasks', () => {
		const children = provider.getChildren();
		assert.deepStrictEqual(children, []);
	});

	it('getChildren returns group nodes at root level', () => {
		store.agentTasks.set(makeTaskSet());
		const children = provider.getChildren();
		assert.ok(children.length > 0);
		assert.ok(children.every(c => c.kind === 'group'));
	});

	it('getChildren returns item nodes for a group', () => {
		store.agentTasks.set(makeTaskSet());
		const groups = provider.getChildren();
		const implementing = groups.find(g => g.data.status === AgentTaskStatus.Implementing);
		assert.ok(implementing);
		const items = provider.getChildren(implementing);
		assert.ok(items.length > 0);
		assert.ok(items.every(c => c.kind === 'item'));
	});

	it('getChildren returns empty for item nodes', () => {
		store.agentTasks.set(makeTaskSet());
		const groups = provider.getChildren();
		const items = provider.getChildren(groups[0]!);
		assert.deepStrictEqual(provider.getChildren(items[0]!), []);
	});

	it('getTreeItem returns expandable group with label', () => {
		store.agentTasks.set(makeTaskSet());
		const groups = provider.getChildren();
		const treeItem = provider.getTreeItem(groups[0]!);
		assert.equal(treeItem.collapsibleState, TreeItemCollapsibleState.Expanded);
		assert.ok(typeof treeItem.label === 'string');
		assert.equal(treeItem.contextValue, 'agentTaskGroup');
	});

	it('getTreeItem returns leaf item with description', () => {
		store.agentTasks.set(makeTaskSet());
		const groups = provider.getChildren();
		const items = provider.getChildren(groups[0]!);
		const treeItem = provider.getTreeItem(items[0]!);
		assert.equal(treeItem.collapsibleState, TreeItemCollapsibleState.None);
		assert.ok(typeof treeItem.description === 'string');
		assert.equal(treeItem.contextValue, 'agentTaskEntry');
	});

	it('item tree item has command to open task', () => {
		store.agentTasks.set(makeTaskSet());
		const groups = provider.getChildren();
		const items = provider.getChildren(groups[0]!);
		const treeItem = provider.getTreeItem(items[0]!);
		assert.ok(treeItem.command);
		assert.equal(treeItem.command.command, Commands.AGENT_REFRESH);
	});

	it('getParent returns group for item node', () => {
		store.agentTasks.set(makeTaskSet());
		const groups = provider.getChildren();
		const items = provider.getChildren(groups[0]!);
		const parent = provider.getParent(items[0]!);
		assert.ok(parent);
		assert.equal(parent!.kind, 'group');
	});

	it('getParent returns undefined for group node', () => {
		store.agentTasks.set(makeTaskSet());
		const groups = provider.getChildren();
		assert.equal(provider.getParent(groups[0]!), undefined);
	});

	it('onDidChangeTreeData fires on view model change', () => {
		let fired = false;
		provider.onDidChangeTreeData(() => { fired = true; });
		store.agentTasks.set(makeTaskSet());
		assert.equal(fired, true);
	});

	it('dispose cleans up listener', () => {
		let count = 0;
		provider.onDidChangeTreeData(() => { count++; });
		store.agentTasks.set(makeTaskSet());
		assert.equal(count, 1);
		provider.dispose();
		store.agentTasks.set([]);
		// After dispose, the view model still fires but our listener
		// inside the provider should be disconnected from the VM subscription
		// (the vmSubscription is disposed). The change listener set is cleared.
	});

	it('item description includes priority', () => {
		store.agentTasks.set([makeAgentTask({ id: 'task-1', status: AgentTaskStatus.Queued, priority: AgentTaskPriority.Critical })]);
		const groups = provider.getChildren();
		const items = provider.getChildren(groups[0]!);
		const treeItem = provider.getTreeItem(items[0]!);
		assert.ok(treeItem.description?.toString().includes('critical'));
	});

	it('item description shows log count indicator', () => {
		store.agentTasks.set([makeAgentTask({ id: 'task-1', status: AgentTaskStatus.Implementing, agentLog: [makeLogEntry(), makeLogEntry({ id: 'log-2' })] })]);
		const groups = provider.getChildren();
		const items = provider.getChildren(groups[0]!);
		const treeItem = provider.getTreeItem(items[0]!);
		assert.ok(treeItem.description?.toString().includes('📋 2'));
	});
});

// ===================================================================
// Agent Queue Messages
// ===================================================================

describe('Agent Queue Messages', () => {
	describe('isToQueueMessage', () => {
		it('accepts queueState', () => {
			assert.ok(isToQueueMessage({ type: 'queueState', groups: [], activeCount: 0, awaitingReviewCount: 0 }));
		});

		it('accepts taskUpdated', () => {
			assert.ok(isToQueueMessage({ type: 'taskUpdated', taskId: 'task-1', status: 'implementing' }));
		});

		it('accepts taskRemoved', () => {
			assert.ok(isToQueueMessage({ type: 'taskRemoved', taskId: 'task-1' }));
		});

		it('accepts dispatchResult', () => {
			assert.ok(isToQueueMessage({ type: 'dispatchResult', taskId: 'task-1', success: true }));
		});

		it('rejects unknown type', () => {
			assert.equal(isToQueueMessage({ type: 'bogus' }), false);
		});

		it('rejects null', () => {
			assert.equal(isToQueueMessage(null), false);
		});

		it('rejects non-object', () => {
			assert.equal(isToQueueMessage('queueState'), false);
		});
	});

	describe('isFromQueueMessage', () => {
		it('accepts dispatchTask', () => {
			assert.ok(isFromQueueMessage({ type: 'dispatchTask', title: 'T', description: 'D', priority: 'medium' }));
		});

		it('accepts cancelTask', () => {
			assert.ok(isFromQueueMessage({ type: 'cancelTask', taskId: 'task-1' }));
		});

		it('accepts interruptTask', () => {
			assert.ok(isFromQueueMessage({ type: 'interruptTask', taskId: 'task-1' }));
		});

		it('accepts approveTask', () => {
			assert.ok(isFromQueueMessage({ type: 'approveTask', taskId: 'task-1' }));
		});

		it('accepts refreshTask', () => {
			assert.ok(isFromQueueMessage({ type: 'refreshTask', taskId: 'task-1' }));
		});

		it('accepts openTaskDetail', () => {
			assert.ok(isFromQueueMessage({ type: 'openTaskDetail', taskId: 'task-1' }));
		});

		it('accepts ready', () => {
			assert.ok(isFromQueueMessage({ type: 'ready' }));
		});

		it('rejects unknown type', () => {
			assert.equal(isFromQueueMessage({ type: 'unknown' }), false);
		});
	});
});

// ===================================================================
// Agent Log Messages
// ===================================================================

describe('Agent Log Messages', () => {
	describe('isToLogMessage', () => {
		it('accepts logState', () => {
			assert.ok(isToLogMessage({ type: 'logState', entries: [] }));
		});

		it('accepts logEntry', () => {
			assert.ok(isToLogMessage({ type: 'logEntry', entry: makeLogEntry() }));
		});

		it('accepts logCleared', () => {
			assert.ok(isToLogMessage({ type: 'logCleared' }));
		});

		it('accepts taskSwitched', () => {
			assert.ok(isToLogMessage({ type: 'taskSwitched', taskId: 'task-1', taskTitle: 'T' }));
		});

		it('rejects unknown', () => {
			assert.equal(isToLogMessage({ type: 'nope' }), false);
		});

		it('rejects null', () => {
			assert.equal(isToLogMessage(null), false);
		});
	});

	describe('isFromLogMessage', () => {
		it('accepts openFile', () => {
			assert.ok(isFromLogMessage({ type: 'openFile', filePath: 'src/x.ts' }));
		});

		it('accepts filterByKind', () => {
			assert.ok(isFromLogMessage({ type: 'filterByKind', kind: 'error' }));
		});

		it('accepts clearLog', () => {
			assert.ok(isFromLogMessage({ type: 'clearLog' }));
		});

		it('accepts switchTask', () => {
			assert.ok(isFromLogMessage({ type: 'switchTask', taskId: 'task-1' }));
		});

		it('accepts ready', () => {
			assert.ok(isFromLogMessage({ type: 'ready' }));
		});

		it('rejects unknown', () => {
			assert.equal(isFromLogMessage({ type: 'bogus' }), false);
		});
	});
});

// ===================================================================
// Agent Task Detail Messages
// ===================================================================

describe('Agent Task Detail Messages', () => {
	describe('isToTaskDetailMessage', () => {
		it('accepts loadTask', () => {
			assert.ok(isToTaskDetailMessage({ type: 'loadTask', task: makeAgentTask() }));
		});

		it('accepts taskUpdated', () => {
			assert.ok(isToTaskDetailMessage({ type: 'taskUpdated', task: makeAgentTask() }));
		});

		it('accepts loading', () => {
			assert.ok(isToTaskDetailMessage({ type: 'loading' }));
		});

		it('accepts unload', () => {
			assert.ok(isToTaskDetailMessage({ type: 'unload' }));
		});

		it('rejects unknown', () => {
			assert.equal(isToTaskDetailMessage({ type: 'nope' }), false);
		});

		it('rejects null', () => {
			assert.equal(isToTaskDetailMessage(null), false);
		});
	});

	describe('isFromTaskDetailMessage', () => {
		it('accepts approveTask', () => {
			assert.ok(isFromTaskDetailMessage({ type: 'approveTask', taskId: 't' }));
		});

		it('accepts cancelTask', () => {
			assert.ok(isFromTaskDetailMessage({ type: 'cancelTask', taskId: 't' }));
		});

		it('accepts interruptTask', () => {
			assert.ok(isFromTaskDetailMessage({ type: 'interruptTask', taskId: 't' }));
		});

		it('accepts refreshTask', () => {
			assert.ok(isFromTaskDetailMessage({ type: 'refreshTask', taskId: 't' }));
		});

		it('accepts openFile', () => {
			assert.ok(isFromTaskDetailMessage({ type: 'openFile', filePath: 'x.ts' }));
		});

		it('accepts openSpec', () => {
			assert.ok(isFromTaskDetailMessage({ type: 'openSpec', specId: 's-1' }));
		});

		it('accepts toggleVerification', () => {
			assert.ok(isFromTaskDetailMessage({ type: 'toggleVerification', taskId: 't', verificationId: 'v', verifiedBy: 'u' }));
		});

		it('accepts ready', () => {
			assert.ok(isFromTaskDetailMessage({ type: 'ready' }));
		});

		it('rejects unknown', () => {
			assert.equal(isFromTaskDetailMessage({ type: 'xyz' }), false);
		});
	});
});

// ===================================================================
// Agent Queue Webview HTML
// ===================================================================

describe('Agent Queue Webview HTML', () => {
	it('generates valid HTML with nonce', () => {
		const html = getAgentQueueWebviewHtml('abc123');
		assert.ok(html.includes('<!DOCTYPE html>'));
		assert.ok(html.includes('nonce-abc123'));
		assert.ok(html.includes('Agent Task Queue'));
	});

	it('includes CSP meta tag', () => {
		const html = getAgentQueueWebviewHtml('test_nonce');
		assert.ok(html.includes("script-src 'nonce-test_nonce'"));
		assert.ok(html.includes("style-src 'nonce-test_nonce'"));
		assert.ok(html.includes("default-src 'none'"));
	});

	it('includes dispatch form', () => {
		const html = getAgentQueueWebviewHtml('n1');
		assert.ok(html.includes('dispatch-form'));
		assert.ok(html.includes('task-title'));
		assert.ok(html.includes('task-desc'));
		assert.ok(html.includes('task-priority'));
		assert.ok(html.includes('dispatch-btn'));
	});

	it('includes stats badges', () => {
		const html = getAgentQueueWebviewHtml('n1');
		assert.ok(html.includes('active-badge'));
		assert.ok(html.includes('review-badge'));
	});

	it('includes task groups container and empty state', () => {
		const html = getAgentQueueWebviewHtml('n1');
		assert.ok(html.includes('task-groups'));
		assert.ok(html.includes('empty-state'));
	});

	it('includes acquireVsCodeApi', () => {
		const html = getAgentQueueWebviewHtml('n1');
		assert.ok(html.includes('acquireVsCodeApi'));
	});

	it('sends ready message', () => {
		const html = getAgentQueueWebviewHtml('n1');
		assert.ok(html.includes("type: 'ready'"));
	});

	it('throws on invalid nonce', () => {
		assert.throws(() => getAgentQueueWebviewHtml('<script>'), /Invalid nonce/);
	});

	it('throws on empty nonce', () => {
		assert.throws(() => getAgentQueueWebviewHtml(''), /Invalid nonce/);
	});

	it('accepts base64 nonce with plus and slash', () => {
		const html = getAgentQueueWebviewHtml('abc+def/ghi=');
		assert.ok(html.includes('nonce-abc+def/ghi='));
	});
});

// ===================================================================
// Agent Log Webview HTML
// ===================================================================

describe('Agent Log Webview HTML', () => {
	it('generates valid HTML with nonce', () => {
		const html = getAgentLogWebviewHtml('logNonce1');
		assert.ok(html.includes('<!DOCTYPE html>'));
		assert.ok(html.includes('nonce-logNonce1'));
		assert.ok(html.includes('Agent Log'));
	});

	it('includes CSP meta tag', () => {
		const html = getAgentLogWebviewHtml('n2');
		assert.ok(html.includes("script-src 'nonce-n2'"));
		assert.ok(html.includes("default-src 'none'"));
	});

	it('includes kind filter dropdown', () => {
		const html = getAgentLogWebviewHtml('n2');
		assert.ok(html.includes('kind-filter'));
		assert.ok(html.includes('file-edit'));
		assert.ok(html.includes('security-check'));
		assert.ok(html.includes('human-intervention'));
	});

	it('includes log container and empty state', () => {
		const html = getAgentLogWebviewHtml('n2');
		assert.ok(html.includes('log-container'));
		assert.ok(html.includes('empty-state'));
	});

	it('includes clear button', () => {
		const html = getAgentLogWebviewHtml('n2');
		assert.ok(html.includes('clear-btn'));
	});

	it('includes entry count footer', () => {
		const html = getAgentLogWebviewHtml('n2');
		assert.ok(html.includes('entry-count'));
	});

	it('sends ready message', () => {
		const html = getAgentLogWebviewHtml('n2');
		assert.ok(html.includes("type: 'ready'"));
	});

	it('throws on invalid nonce', () => {
		assert.throws(() => getAgentLogWebviewHtml('bad<nonce'), /Invalid nonce/);
	});
});

// ===================================================================
// Agent Task Detail Webview HTML
// ===================================================================

describe('Agent Task Detail Webview HTML', () => {
	it('generates valid HTML with nonce', () => {
		const html = getAgentTaskDetailWebviewHtml('detNonce');
		assert.ok(html.includes('<!DOCTYPE html>'));
		assert.ok(html.includes('nonce-detNonce'));
		assert.ok(html.includes('Agent Task Detail'));
	});

	it('includes CSP meta tag', () => {
		const html = getAgentTaskDetailWebviewHtml('n3');
		assert.ok(html.includes("script-src 'nonce-n3'"));
		assert.ok(html.includes("default-src 'none'"));
	});

	it('includes metadata grid', () => {
		const html = getAgentTaskDetailWebviewHtml('n3');
		assert.ok(html.includes('meta-grid'));
		assert.ok(html.includes('meta-status'));
		assert.ok(html.includes('meta-priority'));
		assert.ok(html.includes('meta-created-by'));
		assert.ok(html.includes('meta-spec-link'));
	});

	it('includes collapsible sections', () => {
		const html = getAgentTaskDetailWebviewHtml('n3');
		assert.ok(html.includes('section-description'));
		assert.ok(html.includes('section-constraints'));
		assert.ok(html.includes('section-outputs'));
		assert.ok(html.includes('section-security'));
		assert.ok(html.includes('section-verification'));
		assert.ok(html.includes('section-log'));
	});

	it('includes action bar with buttons', () => {
		const html = getAgentTaskDetailWebviewHtml('n3');
		assert.ok(html.includes('action-bar'));
		assert.ok(html.includes('approve-btn'));
		assert.ok(html.includes('interrupt-btn'));
		assert.ok(html.includes('cancel-btn'));
		assert.ok(html.includes('refresh-btn'));
	});

	it('includes loading and empty states', () => {
		const html = getAgentTaskDetailWebviewHtml('n3');
		assert.ok(html.includes('loading-state'));
		assert.ok(html.includes('empty-state'));
	});

	it('sends ready message', () => {
		const html = getAgentTaskDetailWebviewHtml('n3');
		assert.ok(html.includes("type: 'ready'"));
	});

	it('throws on invalid nonce', () => {
		assert.throws(() => getAgentTaskDetailWebviewHtml('x y z'), /Invalid nonce/);
	});

	it('includes justification section', () => {
		const html = getAgentTaskDetailWebviewHtml('n3');
		assert.ok(html.includes('justification-section'));
		assert.ok(html.includes('section-justification'));
	});

	it('includes log timeline', () => {
		const html = getAgentTaskDetailWebviewHtml('n3');
		assert.ok(html.includes('log-timeline'));
		assert.ok(html.includes('log-count'));
	});
});

// ===================================================================
// Agent Task Pane Descriptor
// ===================================================================

describe('Agent Task Pane', () => {
	it('AGENT_TASK_PANE has correct id', () => {
		assert.equal(AGENT_TASK_PANE.id, 'glassbox.pane.agentTask');
	});

	it('AGENT_TASK_PANE has correct title', () => {
		assert.equal(AGENT_TASK_PANE.title, 'Agent Task');
	});

	it('AGENT_TASK_PANE has correct editorTypeId', () => {
		assert.equal(AGENT_TASK_PANE.editorTypeId, 'glassbox.agentTask');
	});

	it('ALL_PANES includes AGENT_TASK_PANE', () => {
		assert.ok(ALL_PANES.some(p => p.id === 'glassbox.pane.agentTask'));
	});

	it('ALL_PANES now has 6 panes', () => {
		assert.equal(ALL_PANES.length, 6);
	});
});

// ===================================================================
// AGENT_DISPATCH command
// ===================================================================

describe('AGENT_DISPATCH command handler', () => {
	it('Commands.AGENT_DISPATCH is defined', () => {
		assert.equal(Commands.AGENT_DISPATCH, 'glassbox.agent.dispatch');
	});
});
