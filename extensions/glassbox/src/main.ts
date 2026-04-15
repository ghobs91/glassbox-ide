/*---------------------------------------------------------------------------------------------
 *  Glassbox IDE — Built-in Extension Entry Point
 *
 *  Activates the Glassbox workbench: registers webview providers, tree data
 *  providers, commands, and wires up the sidebar + panel surfaces.
 *--------------------------------------------------------------------------------------------*/

import * as vscode from 'vscode';

// HTML generators from the Glassbox core (pure functions, no VS Code deps)
import { getSecurityDashboardWebviewHtml } from './glassbox/workbench/views/securityDashboardWebview.ts';
import { getTransparencyPanelWebviewHtml } from './glassbox/workbench/views/transparencyPanelWebview.ts';
import { getSystemMapWebviewHtml } from './glassbox/workbench/views/systemMapWebview.ts';
import { getReviewDeskWebviewHtml } from './glassbox/workbench/views/reviewDeskWebview.ts';
import { getAgentQueueWebviewHtml } from './glassbox/workbench/views/agentQueueWebview.ts';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function generateNonce(): string {
	const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
	let result = '';
	const bytes = new Uint8Array(32);
	crypto.getRandomValues(bytes);
	for (const b of bytes) { result += chars[b % chars.length]; }
	return result;
}

// ---------------------------------------------------------------------------
// Webview Provider Factory
// ---------------------------------------------------------------------------

function createWebviewProvider(
	htmlFn: (nonce: string) => string,
): vscode.WebviewViewProvider {
	return {
		resolveWebviewView(
			webviewView: vscode.WebviewView,
			_context: vscode.WebviewViewResolveContext,
			_token: vscode.CancellationToken,
		): void {
			webviewView.webview.options = { enableScripts: true };
			const nonce = generateNonce();
			webviewView.webview.html = htmlFn(nonce);
		},
	};
}

// ---------------------------------------------------------------------------
// Tree Data Providers
// ---------------------------------------------------------------------------

interface GlassboxTreeItem {
	label: string;
	description?: string;
	icon: string;
	children?: GlassboxTreeItem[];
}

class GlassboxTreeProvider implements vscode.TreeDataProvider<GlassboxTreeItem> {
	private items: GlassboxTreeItem[];

	constructor(items: GlassboxTreeItem[]) {
		this.items = items;
	}

	getTreeItem(element: GlassboxTreeItem): vscode.TreeItem {
		const item = new vscode.TreeItem(
			element.label,
			element.children
				? vscode.TreeItemCollapsibleState.Expanded
				: vscode.TreeItemCollapsibleState.None,
		);
		item.description = element.description;
		item.iconPath = new vscode.ThemeIcon(element.icon);
		return item;
	}

	getChildren(element?: GlassboxTreeItem): GlassboxTreeItem[] {
		if (!element) { return this.items; }
		return element.children ?? [];
	}
}

// ---------------------------------------------------------------------------
// Activate
// ---------------------------------------------------------------------------

export function activate(context: vscode.ExtensionContext): void {

	// --- Sidebar Tree Views ---

	const specTree = new GlassboxTreeProvider([
		{
			label: 'Getting Started',
			description: 'no specs yet',
			icon: 'notebook',
			children: [
				{ label: 'Create your first spec', description: 'Cmd+Shift+P → New Spec', icon: 'add' },
				{ label: 'Specs define what to build', icon: 'info' },
				{ label: 'AI agents work from specs', icon: 'robot' },
			],
		},
	]);

	const securityTree = new GlassboxTreeProvider([
		{
			label: 'Security Posture',
			description: 'no scan yet',
			icon: 'shield',
			children: [
				{ label: 'Run a scan to see findings', description: 'Cmd+Shift+P → Security Scan', icon: 'search' },
				{ label: '0 critical', icon: 'circle-large-outline' },
				{ label: '0 high', icon: 'circle-large-outline' },
				{ label: '0 medium', icon: 'circle-large-outline' },
			],
		},
	]);

	const agentTree = new GlassboxTreeProvider([
		{
			label: 'Agent Queue',
			description: 'idle',
			icon: 'robot',
			children: [
				{ label: 'No active tasks', icon: 'circle-large-outline' },
				{ label: 'Dispatch a task to get started', description: 'Cmd+Shift+P → Dispatch', icon: 'play' },
			],
		},
	]);

	context.subscriptions.push(
		vscode.window.registerTreeDataProvider('glassbox.specExplorer', specTree),
		vscode.window.registerTreeDataProvider('glassbox.securitySummary', securityTree),
		vscode.window.registerTreeDataProvider('glassbox.agentTasks', agentTree),
	);

	// --- Panel Webview Views ---

	context.subscriptions.push(
		vscode.window.registerWebviewViewProvider(
			'glassbox.securityDashboard',
			createWebviewProvider(getSecurityDashboardWebviewHtml),
		),
		vscode.window.registerWebviewViewProvider(
			'glassbox.transparencyPanel',
			createWebviewProvider(getTransparencyPanelWebviewHtml),
		),
		vscode.window.registerWebviewViewProvider(
			'glassbox.systemMap',
			createWebviewProvider(getSystemMapWebviewHtml),
		),
		vscode.window.registerWebviewViewProvider(
			'glassbox.reviewDesk',
			createWebviewProvider(getReviewDeskWebviewHtml),
		),
		vscode.window.registerWebviewViewProvider(
			'glassbox.agentQueue',
			createWebviewProvider(getAgentQueueWebviewHtml),
		),
	);

	// --- Commands ---

	context.subscriptions.push(
		vscode.commands.registerCommand('glassbox.runSecurityScan', () => {
			vscode.window.showInformationMessage('Glassbox: Security scan triggered');
		}),
		vscode.commands.registerCommand('glassbox.openSpec', () => {
			vscode.window.showInformationMessage('Glassbox: Open Spec');
		}),
		vscode.commands.registerCommand('glassbox.newSpec', () => {
			vscode.window.showInformationMessage('Glassbox: New Spec');
		}),
		vscode.commands.registerCommand('glassbox.dispatchAgentTask', () => {
			vscode.window.showInformationMessage('Glassbox: Dispatch Agent Task');
		}),
		vscode.commands.registerCommand('glassbox.openReviewDesk', () => {
			vscode.commands.executeCommand('glassbox.reviewDesk.focus');
		}),
		vscode.commands.registerCommand('glassbox.showSystemMap', () => {
			vscode.commands.executeCommand('glassbox.systemMap.focus');
		}),
		vscode.commands.registerCommand('glassbox.showTransparencyPanel', () => {
			vscode.commands.executeCommand('glassbox.transparencyPanel.focus');
		}),
	);

	// --- Status Bar ---

	const statusItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 50);
	statusItem.text = '$(shield) Glassbox';
	statusItem.tooltip = 'Glassbox IDE — Transparent AI Development';
	statusItem.command = 'glassbox.runSecurityScan';
	statusItem.show();
	context.subscriptions.push(statusItem);

	// --- Set default layout: show Glassbox sidebar, move panel right ---

	vscode.commands.executeCommand('workbench.action.movePanelToSidePanel');
	vscode.commands.executeCommand('glassbox-sidebar.focus');

	console.log('Glassbox IDE extension activated');
}

export function deactivate(): void {
	// nothing to clean up
}
