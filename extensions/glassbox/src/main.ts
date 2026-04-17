/*---------------------------------------------------------------------------------------------
 *  Glassbox IDE — Built-in Extension Entry Point
 *
 *  Activates the Glassbox workbench: registers webview providers, tree data
 *  providers, commands, and wires up the sidebar + panel surfaces.
 *--------------------------------------------------------------------------------------------*/

import * as vscode from 'vscode';

// (Review Desk and Agent Queue HTML are now served via the combined controllers)

// Controllers (wire webview messages ↔ services)
import { SecurityDashboardController } from './glassbox/workbench/controllers/securityDashboardController.ts';
import { TransparencyPanelController } from './glassbox/workbench/controllers/transparencyPanelController.ts';
import { SystemMapController } from './glassbox/workbench/controllers/systemMapController.ts';

// Services & state
import { createGlassboxStore } from './glassbox/state/store.ts';
import { ProviderRegistry } from './glassbox/services/providerRegistry.ts';
import { SecurityService } from './glassbox/services/securityService.ts';
import { SystemMapService } from './glassbox/services/systemMapService.ts';
import { TransparencyService } from './glassbox/services/transparencyService.ts';
import { LLMRouter } from './glassbox/services/llmRouter.ts';

// Real providers
import { CopilotSecurityScanProvider } from './glassbox/adapters/copilotSecurityScanProvider.ts';
import { CopilotLLMProvider } from './glassbox/adapters/copilotLLMProvider.ts';
import { CopilotCodeAnalysisProvider } from './glassbox/adapters/copilotCodeAnalysisProvider.ts';
import { RealGitProvider } from './glassbox/adapters/realGitProvider.ts';
import { copilotChat } from './glassbox/adapters/copilotHelper.ts';

// ---------------------------------------------------------------------------
// Webview Provider Factory
// ---------------------------------------------------------------------------

/**
 * Wraps a WebviewController (which uses internal vscodeTypes) as a real
 * vscode.WebviewViewProvider, ensuring enableScripts is set.
 */
function wrapController(controller: { resolveWebviewView(v: unknown, c: unknown, t: unknown): void; dispose(): void }): vscode.WebviewViewProvider {
	return {
		resolveWebviewView(
			webviewView: vscode.WebviewView,
			context: vscode.WebviewViewResolveContext,
			token: vscode.CancellationToken,
		): void {
			webviewView.webview.options = { enableScripts: true };
			controller.resolveWebviewView(webviewView, context, token);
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

	// --- Bootstrap Services ---

	const store = createGlassboxStore();
	const registry = new ProviderRegistry();

	// Register real providers
	registry.registerLLMProvider(new CopilotLLMProvider());
	registry.registerSecurityScanProvider(new CopilotSecurityScanProvider());
	registry.registerCodeAnalysisProvider(new CopilotCodeAnalysisProvider());
	registry.registerGitProvider(new RealGitProvider());

	const llmRouter = new LLMRouter(registry);

	const securityService = new SecurityService(registry.getSecurityScanProvider(), store);
	const systemMapService = new SystemMapService(registry.getCodeAnalysisProvider(), store);
	const transparencyService = new TransparencyService(llmRouter, registry.getGitProvider(), store);

	// --- Controllers (webview ↔ service wiring) ---

	const securityController = new SecurityDashboardController(securityService, store);
	const transparencyController = new TransparencyPanelController(transparencyService, store);
	const systemMapController = new SystemMapController(systemMapService, store);

	// Wire opening affected files when a finding is selected
	securityController.setOpenFindingHandler((findingId: string) => {
		const finding = store.securityFindings.get().find(f => f.id === findingId);
		if (!finding || finding.affectedFiles.length === 0) { return; }
		const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? '';
		for (const file of finding.affectedFiles) {
			const filePath = file.startsWith('/') ? file : `${workspaceRoot}/${file}`;
			const uri = vscode.Uri.file(filePath);
			void vscode.window.showTextDocument(uri, { preview: false, preserveFocus: false });
		}
	});

	// Wire auto-fix: read affected files → ask Copilot to fix → apply workspace edit
	securityController.setAutoFixHandler(async (findingId: string): Promise<{ filesChanged: string[] }> => {
		const finding = store.securityFindings.get().find(f => f.id === findingId);
		if (!finding) { throw new Error('Finding not found.'); }
		if (finding.affectedFiles.length === 0) { throw new Error('No affected files to fix.'); }
		return runAutoFix(finding);
	});

	async function runAutoFix(
		finding: { description: string; category: string; cwe?: string; suggestedFix?: string; affectedFiles: string[] },
	): Promise<{ filesChanged: string[] }> {
		const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? '';
		const filesChanged: string[] = [];
		const edit = new vscode.WorkspaceEdit();

		// Read all affected file contents up front
		const fileEntries: { file: string; uri: vscode.Uri; content: string }[] = [];
		for (const file of finding.affectedFiles) {
			const filePath = file.startsWith('/') ? file : `${workspaceRoot}/${file}`;
			const uri = vscode.Uri.file(filePath);
			try {
				const bytes = await vscode.workspace.fs.readFile(uri);
				fileEntries.push({ file, uri, content: new TextDecoder().decode(bytes) });
			} catch {
				// skip unreadable files
			}
		}

		if (fileEntries.length === 0) {
			throw new Error('Could not read any affected files.');
		}

		// Build a single prompt covering all affected files
		let prompt =
			'You are a security engineer. Fix the following vulnerability in ALL the files below.\n' +
			'\n' +
			`Vulnerability: ${finding.description}\n` +
			`Category: ${finding.category}\n` +
			(finding.cwe ? `CWE: ${finding.cwe}\n` : '') +
			(finding.suggestedFix ? `Suggested approach: ${finding.suggestedFix}\n` : '') +
			'\n' +
			'Return the fixed content for each file, separated by a marker line:\n' +
			'===FILE: <filepath>===\n' +
			'followed by the complete fixed file content.\n' +
			'No markdown fences, no explanation. Only the markers and file contents.\n\n';

		for (const entry of fileEntries) {
			prompt += `--- ${entry.file} ---\n${entry.content}\n\n`;
		}

		const responseText = await copilotChat(prompt);

		// Parse the response: split by ===FILE: <path>=== markers
		const fileSections = responseText.split(/^===FILE:\s*/m).filter(s => s.trim());
		for (const section of fileSections) {
			const newlineIdx = section.indexOf('\n');
			if (newlineIdx === -1) { continue; }

			const header = section.slice(0, newlineIdx).replace(/===\s*$/, '').trim();
			let fixedContent = section.slice(newlineIdx + 1);

			// Strip markdown fences if present
			fixedContent = fixedContent.replace(/^```[\w]*\n?/, '').replace(/\n?```\s*$/, '').trimEnd();

			if (!fixedContent.trim()) { continue; }

			// Match header to a known file entry
			const entry = fileEntries.find(e => header.includes(e.file));
			if (!entry) { continue; }

			const doc = await vscode.workspace.openTextDocument(entry.uri);
			const fullRange = new vscode.Range(
				doc.positionAt(0),
				doc.positionAt(doc.getText().length),
			);
			edit.replace(entry.uri, fullRange, fixedContent);
			filesChanged.push(entry.file);
		}

		if (filesChanged.length === 0) {
			throw new Error('Could not generate fix for any affected file.');
		}

		const applied = await vscode.workspace.applyEdit(edit);
		if (!applied) { throw new Error('Failed to apply workspace edit.'); }

		for (const file of filesChanged) {
			const filePath = file.startsWith('/') ? file : `${workspaceRoot}/${file}`;
			const uri = vscode.Uri.file(filePath);
			void vscode.window.showTextDocument(uri, { preview: false, preserveFocus: false });
		}

		return { filesChanged };
	}

	context.subscriptions.push({ dispose: () => { securityController.dispose(); transparencyController.dispose(); systemMapController.dispose(); store.dispose(); } });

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

	context.subscriptions.push(
		vscode.window.registerTreeDataProvider('glassbox.specExplorer', specTree),
	);

	// --- Webview Views (controllers handle message wiring) ---

	context.subscriptions.push(
		vscode.window.registerWebviewViewProvider(
			'glassbox.securityDashboard',
			wrapController(securityController),
		),
		vscode.window.registerWebviewViewProvider(
			'glassbox.reviewDesk',
			wrapController(systemMapController),
		),
		vscode.window.registerWebviewViewProvider(
			'glassbox.agentConsole',
			wrapController(transparencyController),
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
			vscode.commands.executeCommand('glassbox.reviewDesk.focus');
		}),
		vscode.commands.registerCommand('glassbox.showTransparencyPanel', () => {
			vscode.commands.executeCommand('glassbox.agentConsole.focus');
		}),
	);

	// --- Status Bar ---

	const statusItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 50);
	statusItem.text = '$(shield) Glassbox';
	statusItem.tooltip = 'Glassbox IDE — Transparent AI Development';
	statusItem.command = 'glassbox.runSecurityScan';
	statusItem.show();
	context.subscriptions.push(statusItem);

	// --- Set default layout: show Glassbox sidebar + console, chat in editor ---

	// The Glassbox Console is registered in the secondary sidebar (auxiliary bar)
	// via package.json viewsContainers.secondarySidebar, so it shows there directly
	// without bringing along the default bottom panel tabs.
	vscode.commands.executeCommand('workbench.action.closePanel');
	vscode.commands.executeCommand('glassbox-panel.focus');
	vscode.commands.executeCommand('glassbox-sidebar.focus');

	// Open chat in the editor area so it's the default center view
	setTimeout(async () => {
		await vscode.commands.executeCommand('workbench.action.chat.open');
		await vscode.commands.executeCommand('workbench.action.chat.openInEditor');
	}, 1000);

	console.log('Glassbox IDE extension activated');
}

export function deactivate(): void {
	// nothing to clean up
}
