// ---------------------------------------------------------------------------
// WebviewController — Base Controller for Webview-Backed Views
// ---------------------------------------------------------------------------
// Abstract base class that wires up the common lifecycle for any Glassbox
// webview view: sets HTML content, subscribes to incoming messages, posts
// outgoing messages, and manages disposables.
//
// Concrete subclasses implement:
//   getHtml(nonce)        — returns the HTML content for the webview
//   onMessage(msg)        — handles messages from the webview
//   onReady()             — called when the webview sends the 'ready' signal
//   dispose()             — optional cleanup (call super.dispose())
// ---------------------------------------------------------------------------

import type { Disposable, Webview, WebviewView, WebviewViewResolveContext, CancellationToken, WebviewViewProvider } from '../vscodeTypes.ts';

/** Generate a random nonce suitable for CSP. */
export function generateNonce(): string {
	const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
	let nonce = '';
	for (let i = 0; i < 32; i++) {
		nonce += chars.charAt(Math.floor(Math.random() * chars.length));
	}
	return nonce;
}

export abstract class WebviewController implements WebviewViewProvider {
	protected view: WebviewView | null = null;
	protected readonly disposables: Disposable[] = [];

	/** Subclass returns the HTML for this webview. */
	protected abstract getHtml(nonce: string): string;

	/** Subclass handles a validated incoming message. */
	protected abstract onMessage(message: unknown): void;

	/** Called when the webview signals it is ready. */
	protected abstract onReady(): void;

	/** Post a typed message to the webview. Returns false if no view. */
	protected postMessage(message: unknown): Promise<boolean> {
		if (!this.view) {
			return Promise.resolve(false);
		}
		return this.view.webview.postMessage(message);
	}

	/** Whether the webview is currently visible. */
	protected get isVisible(): boolean {
		return this.view?.visible ?? false;
	}

	// --- WebviewViewProvider ---

	resolveWebviewView(
		webviewView: WebviewView,
		_context: WebviewViewResolveContext,
		_token: CancellationToken,
	): void {
		this.view = webviewView;

		const nonce = generateNonce();
		webviewView.webview.html = this.getHtml(nonce);

		// Listen for messages from the webview
		const messageSub = webviewView.webview.onDidReceiveMessage((msg: unknown) => {
			if (typeof msg === 'object' && msg !== null && 'type' in msg) {
				const typed = msg as { type: string };
				if (typed.type === 'ready') {
					this.onReady();
				} else {
					this.onMessage(msg);
				}
			}
		});
		this.disposables.push(messageSub);

		// Clean up on dispose
		const disposeSub = webviewView.onDidDispose(() => {
			this.view = null;
		});
		this.disposables.push(disposeSub);
	}

	dispose(): void {
		for (const d of this.disposables) {
			d.dispose();
		}
		this.disposables.length = 0;
		this.view = null;
	}
}
