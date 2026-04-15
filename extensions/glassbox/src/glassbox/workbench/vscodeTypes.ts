// ---------------------------------------------------------------------------
// VS Code API Type Stubs
// ---------------------------------------------------------------------------
// Minimal type declarations for the VS Code internal/extension APIs that
// Glassbox's workbench layer depends on. These are interfaces only — no
// runtime dependency on VS Code.
//
// When the real fork is set up, these are replaced by imports from
// 'vscode' or 'vs/...' modules. Until then, they let us write, type-check,
// and test the workbench layer in isolation.
// ---------------------------------------------------------------------------

/** Disposable resource. */
export interface Disposable {
	dispose(): void;
}

/** Minimal URI representation. */
export interface Uri {
	readonly scheme: string;
	readonly authority: string;
	readonly path: string;
	readonly query: string;
	readonly fragment: string;
	readonly fsPath: string;
	toString(): string;
}

/** Event emitter pattern. */
export interface Event<T> {
	(listener: (e: T) => void, thisArgs?: unknown, disposables?: Disposable[]): Disposable;
}

/** Tree item collapse state. */
export enum TreeItemCollapsibleState {
	None = 0,
	Collapsed = 1,
	Expanded = 2,
}

/** Tree item for tree view providers. */
export interface TreeItem {
	readonly label: string;
	readonly description?: string;
	readonly tooltip?: string;
	readonly iconPath?: string | Uri;
	readonly collapsibleState?: TreeItemCollapsibleState;
	readonly contextValue?: string;
	readonly command?: Command;
}

/** Command reference. */
export interface Command {
	readonly title: string;
	readonly command: string;
	readonly arguments?: unknown[];
	readonly tooltip?: string;
}

/** Tree data provider for tree views. */
export interface TreeDataProvider<T> {
	readonly onDidChangeTreeData?: Event<T | undefined | null>;
	getTreeItem(element: T): TreeItem | Promise<TreeItem>;
	getChildren(element?: T): T[] | Promise<T[]>;
	getParent?(element: T): T | undefined | Promise<T | undefined>;
}

/** Where a view container can be placed. */
export enum ViewContainerLocation {
	Sidebar = 0,
	Panel = 1,
	AuxiliaryBar = 2,
}

/** Descriptor for registering a view container. */
export interface ViewContainerDescriptor {
	readonly id: string;
	readonly title: string;
	readonly icon: string;
	readonly order: number;
	readonly location: ViewContainerLocation;
}

/** Descriptor for registering a view inside a container. */
export interface ViewDescriptor {
	readonly id: string;
	readonly name: string;
	readonly containerViewId: string;
	readonly order: number;
	readonly canToggleVisibility?: boolean;
	readonly when?: string;
}

/** Command descriptor for registration. */
export interface CommandDescriptor {
	readonly id: string;
	readonly title: string;
	readonly category?: string;
	readonly icon?: string;
	readonly keybinding?: string;
	readonly when?: string;
}

/** Editor pane descriptor. */
export interface EditorPaneDescriptor {
	readonly id: string;
	readonly title: string;
	readonly editorTypeId: string;
}

/** Webview panel options. */
export interface WebviewOptions {
	readonly enableScripts?: boolean;
	readonly localResourceRoots?: Uri[];
	readonly retainContextWhenHidden?: boolean;
}

// ---------------------------------------------------------------------------
// Webview types — stubs for the real VS Code webview API
// ---------------------------------------------------------------------------

/** Webview instance that renders HTML content. */
export interface Webview {
	html: string;
	readonly options: WebviewOptions;
	readonly onDidReceiveMessage: Event<unknown>;
	postMessage(message: unknown): Promise<boolean>;
	readonly cspSource: string;
}

/** A webview-based view displayed in the sidebar or panel. */
export interface WebviewView {
	readonly viewType: string;
	readonly webview: Webview;
	readonly visible: boolean;
	readonly onDidDispose: Event<void>;
	readonly onDidChangeVisibility: Event<void>;
	title?: string;
	description?: string;
	show(preserveFocus?: boolean): void;
}

/** Resolution context passed when a WebviewView is being resolved. */
export interface WebviewViewResolveContext {
	readonly state: unknown;
}

/** Cancellation token for async operations. */
export interface CancellationToken {
	readonly isCancellationRequested: boolean;
	readonly onCancellationRequested: Event<void>;
}

/** Provider that creates/manages a webview-based view. */
export interface WebviewViewProvider {
	resolveWebviewView(
		webviewView: WebviewView,
		context: WebviewViewResolveContext,
		token: CancellationToken,
	): void | Promise<void>;
}
