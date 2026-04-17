// ---------------------------------------------------------------------------
// Tabbed Webview Factory
// ---------------------------------------------------------------------------
// Utility to combine two webview HTML documents into a single tabbed layout.
// Each tab's content is prefixed to avoid ID collisions.
// ---------------------------------------------------------------------------

interface TabDefinition {
	label: string;
	prefix: string;
	getHtml: (nonce: string) => string;
}

/**
 * Create a combined tabbed webview from two webview HTML generators.
 *
 * Each generator's output is parsed to extract styles, body content, and script
 * content. IDs are prefixed to avoid collisions. A shared tab bar switches
 * between the two panels.
 */
export function createTabbedWebviewHtml(nonce: string, tab1: TabDefinition, tab2: TabDefinition): string {
	if (!/^[A-Za-z0-9+/=_-]+$/.test(nonce)) {
		throw new Error('Invalid nonce: must be alphanumeric/base64 characters only');
	}

	const parts1 = extractParts(tab1.getHtml(nonce));
	const parts2 = extractParts(tab2.getHtml(nonce));

	const prefixedStyles1 = prefixCssIds(parts1.styles, tab1.prefix);
	const prefixedStyles2 = prefixCssIds(parts2.styles, tab2.prefix);

	const prefixedBody1 = prefixHtmlIds(parts1.bodyContent, tab1.prefix);
	const prefixedBody2 = prefixHtmlIds(parts2.bodyContent, tab2.prefix);

	const prefixedScript1 = prefixScriptIds(stripAcquireVsCodeApi(parts1.script), tab1.prefix);
	const prefixedScript2 = prefixScriptIds(stripAcquireVsCodeApi(parts2.script), tab2.prefix);

	return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy"
    content="default-src 'none';
             style-src 'nonce-${nonce}';
             script-src 'nonce-${nonce}';">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style nonce="${nonce}">
    /* ── Tab bar ────────────────────────────────────────────── */
    .tabbed-bar {
      display: flex;
      background: var(--vscode-sideBarSectionHeader-background, #2d2d2d);
      border-bottom: 1px solid var(--vscode-input-border, #3c3c3c);
      flex-shrink: 0;
    }
    .tabbed-bar button {
      flex: 1;
      padding: 6px 12px;
      border: none;
      border-bottom: 2px solid transparent;
      background: transparent;
      color: var(--vscode-editor-foreground, #d4d4d4);
      font-family: var(--vscode-font-family, sans-serif);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      opacity: 0.6;
    }
    .tabbed-bar button:hover { opacity: 0.8; }
    .tabbed-bar button.active {
      opacity: 1;
      border-bottom-color: var(--vscode-textLink-foreground, #3794ff);
    }
    .tabbed-panel { display: none; flex-direction: column; flex: 1; overflow: hidden; }
    .tabbed-panel.active { display: flex; }
    .tabbed-root { display: flex; flex-direction: column; height: 100vh; }

    /* ── Tab 1 styles ───────────────────────────────────────── */
    ${prefixedStyles1}

    /* ── Tab 2 styles ───────────────────────────────────────── */
    ${prefixedStyles2}
  </style>
</head>
<body>
  <div class="tabbed-root">
    <div class="tabbed-bar">
      <button class="active" data-tab="tab1">${escapeHtml(tab1.label)}</button>
      <button data-tab="tab2">${escapeHtml(tab2.label)}</button>
    </div>
    <div class="tabbed-panel active" id="tabbed-panel-tab1">
      ${prefixedBody1}
    </div>
    <div class="tabbed-panel" id="tabbed-panel-tab2">
      ${prefixedBody2}
    </div>
  </div>
  <script nonce="${nonce}">
    // Shared VS Code API instance
    const vscode = acquireVsCodeApi();

    // Tab switching
    (function() {
      const buttons = document.querySelectorAll('.tabbed-bar button');
      const panels = document.querySelectorAll('.tabbed-panel');
      buttons.forEach(function(btn) {
        btn.addEventListener('click', function() {
          const tabId = btn.getAttribute('data-tab');
          buttons.forEach(function(b) { b.classList.remove('active'); });
          panels.forEach(function(p) { p.classList.remove('active'); });
          btn.classList.add('active');
          var panel = document.getElementById('tabbed-panel-' + tabId);
          if (panel) { panel.classList.add('active'); }
          vscode.postMessage({ type: 'tabSwitch', tab: tabId });
        });
      });

      // Handle tab switch from host
      window.addEventListener('message', function(event) {
        var msg = event.data;
        if (msg && msg.type === 'switchToTab') {
          var tabId = msg.tab;
          buttons.forEach(function(b) {
            b.classList.toggle('active', b.getAttribute('data-tab') === tabId);
          });
          panels.forEach(function(p) { p.classList.remove('active'); });
          var panel = document.getElementById('tabbed-panel-' + tabId);
          if (panel) { panel.classList.add('active'); }
        }
      });
    })();

    // ── Tab 1 script ─────────────────────────────────────────
    ${prefixedScript1}

    // ── Tab 2 script ─────────────────────────────────────────
    ${prefixedScript2}
  </script>
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function escapeHtml(str: string): string {
	return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

interface HtmlParts {
	styles: string;
	bodyContent: string;
	script: string;
}

function extractParts(html: string): HtmlParts {
	const styleMatch = html.match(/<style[^>]*>([\s\S]*?)<\/style>/);
	const scriptMatch = html.match(/<script[^>]*>([\s\S]*?)<\/script>/);
	const bodyMatch = html.match(/<body[^>]*>([\s\S]*)<\/body>/);

	let bodyContent = bodyMatch?.[1] ?? '';
	// Remove script tags from body content (we handle scripts separately)
	bodyContent = bodyContent.replace(/<script[\s\S]*?<\/script>/g, '').trim();

	return {
		styles: styleMatch?.[1] ?? '',
		bodyContent,
		script: scriptMatch?.[1] ?? '',
	};
}

/**
 * Returns true if a string looks like a CSS hex color value (3, 4, 6, or 8
 * hex characters).
 */
function isHexColor(s: string): boolean {
	if (s.length !== 3 && s.length !== 4 && s.length !== 6 && s.length !== 8) {
		return false;
	}
	return /^[0-9a-f]+$/i.test(s);
}

/**
 * Prefix CSS ID selectors (#identifier) but skip hex color values.
 */
function prefixCssIds(css: string, prefix: string): string {
	return css.replace(/#([a-zA-Z_][\w-]*)/g, (match, id) => {
		if (isHexColor(id)) {
			return match;
		}
		return `#${prefix}${id}`;
	});
}

/**
 * Prefix id="..." and for="..." attributes in HTML.
 */
function prefixHtmlIds(html: string, prefix: string): string {
	let result = html;
	result = result.replace(/\bid="([^"]+)"/g, `id="${prefix}$1"`);
	result = result.replace(/\bfor="([^"]+)"/g, `for="${prefix}$1"`);
	result = result.replace(/data-section="([^"]+)"/g, `data-section="${prefix}$1"`);
	return result;
}

/**
 * Prefix getElementById and querySelector('#id') calls in JavaScript.
 */
function prefixScriptIds(script: string, prefix: string): string {
	let result = script;
	result = result.replace(/getElementById\('([^']+)'\)/g, `getElementById('${prefix}$1')`);
	result = result.replace(/getElementById\("([^"]+)"\)/g, `getElementById("${prefix}$1")`);
	result = result.replace(/querySelector\('#([^']+)'\)/g, `querySelector('#${prefix}$1')`);
	result = result.replace(/querySelector\("#([^"]+)"\)/g, `querySelector("#${prefix}$1")`);
	return result;
}

/**
 * Remove acquireVsCodeApi() calls from a script block.
 * The combined webview calls it once at the top level.
 */
function stripAcquireVsCodeApi(script: string): string {
	// Handle: const vscode = acquireVsCodeApi();
	// Handle: var vscode = acquireVsCodeApi();
	// Handle: let vscode = acquireVsCodeApi();
	return script.replace(/(?:const|let|var)\s+vscode\s*=\s*acquireVsCodeApi\(\)\s*;?\n?/g, '');
}
