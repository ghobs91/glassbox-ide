// ---------------------------------------------------------------------------
// Transparency Detail Webview HTML Generator
// ---------------------------------------------------------------------------
// Generates the HTML for the Transparency Detail pane (EditorPane showing
// a single CodeExplanation). Renders: summary, affected files/functions,
// assumptions, side effects, scope boundaries, tests, security checks,
// data flow, execution path, dependency impact, and trust explanation.
// ---------------------------------------------------------------------------

/**
 * Generate the HTML document for the transparency detail webview.
 *
 * @param nonce - Per-session random nonce. Must be alphanumeric/base64.
 */
export function getTransparencyDetailWebviewHtml(nonce: string): string {
	if (!/^[A-Za-z0-9+/=_-]+$/.test(nonce)) {
		throw new Error('Invalid nonce: must be alphanumeric/base64 characters only');
	}

	return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy"
    content="default-src 'none';
             style-src 'nonce-${nonce}';
             script-src 'nonce-${nonce}';">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Explanation Detail</title>
  <style nonce="${nonce}">
    :root {
      --bg: var(--vscode-editor-background, #1e1e1e);
      --fg: var(--vscode-editor-foreground, #d4d4d4);
      --border: var(--vscode-panel-border, #3c3c3c);
      --accent: var(--vscode-textLink-foreground, #3794ff);
      --badge-bg: var(--vscode-badge-background, #4d4d4d);
      --badge-fg: var(--vscode-badge-foreground, #ffffff);
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: var(--vscode-font-family, sans-serif); font-size: 13px; color: var(--fg); background: var(--bg); padding: 16px; }
    .loading { text-align: center; padding: 40px; opacity: 0.6; }
    .toolbar { display: flex; align-items: center; gap: 8px; margin-bottom: 16px; border-bottom: 1px solid var(--border); padding-bottom: 12px; }
    .badge { display: inline-block; padding: 2px 8px; border-radius: 10px; font-size: 11px; font-weight: 600; background: var(--badge-bg); color: var(--badge-fg); }
    .badge-diff { background: #0e639c; }
    .badge-selection { background: #6a9955; }
    .badge-function { background: #dcdcaa; color: #1e1e1e; }
    .badge-file { background: #ce9178; color: #1e1e1e; }
    h2 { font-size: 16px; font-weight: 600; flex: 1; }
    button { background: var(--vscode-button-background, #0e639c); color: var(--vscode-button-foreground, #fff); border: none; padding: 6px 12px; border-radius: 3px; cursor: pointer; font-size: 12px; }
    button:hover { opacity: 0.9; }
    button.secondary { background: var(--vscode-button-secondaryBackground, #3a3d41); color: var(--vscode-button-secondaryForeground, #d4d4d4); }
    .summary { font-size: 14px; line-height: 1.5; margin-bottom: 16px; padding: 12px; border: 1px solid var(--border); border-radius: 4px; }
    .section { margin-bottom: 16px; }
    .section-title { font-weight: 600; font-size: 13px; margin-bottom: 8px; padding-bottom: 4px; border-bottom: 1px solid var(--border); }
    .section-content { padding-left: 8px; }
    .list-item { padding: 4px 0; font-size: 12px; }
    .list-item::before { content: "• "; opacity: 0.5; }
    .file-link { color: var(--accent); cursor: pointer; text-decoration: underline; }
    .file-link:hover { opacity: 0.8; }
    .pre-block { background: var(--vscode-textBlockQuote-background, #2a2a2a); padding: 10px 12px; border-radius: 4px; border-left: 3px solid var(--accent); font-family: var(--vscode-editor-font-family, monospace); font-size: 12px; white-space: pre-wrap; word-break: break-word; margin-top: 4px; }
    .metadata-grid { display: grid; grid-template-columns: auto 1fr; gap: 4px 16px; margin-bottom: 16px; }
    .meta-label { font-weight: 600; font-size: 12px; opacity: 0.7; }
    .meta-value { font-size: 12px; }
    .empty { opacity: 0.5; font-style: italic; }
    .action-bar { display: flex; gap: 8px; margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--border); }
    /* Avoids inline style CSP violation */
    #detail { display: none; }
  </style>
</head>
<body>
  <div class="loading" id="loading">Loading explanation…</div>
  <div id="detail">
    <div class="toolbar">
      <span class="badge" id="kind-badge"></span>
      <h2 id="explanation-summary"></h2>
    </div>

    <div class="metadata-grid">
      <span class="meta-label">Kind</span>
      <span class="meta-value" id="field-kind"></span>
      <span class="meta-label">Spec Link</span>
      <span class="meta-value" id="field-spec-link"></span>
      <span class="meta-label">Created</span>
      <span class="meta-value" id="field-created"></span>
    </div>

    <div class="summary" id="explanation-summary-block"></div>

    <div class="section" id="section-affected-files">
      <div class="section-title">📁 Affected Files</div>
      <div class="section-content" id="affected-files"></div>
    </div>

    <div class="section" id="section-affected-functions">
      <div class="section-title">⚡ Affected Functions</div>
      <div class="section-content" id="affected-functions"></div>
    </div>

    <div class="section" id="section-assumptions">
      <div class="section-title">💡 Assumptions</div>
      <div class="section-content" id="assumptions"></div>
    </div>

    <div class="section" id="section-side-effects">
      <div class="section-title">⚠️ Side Effects</div>
      <div class="section-content" id="side-effects"></div>
    </div>

    <div class="section" id="section-scope-boundary">
      <div class="section-title">🔒 Scope Boundaries</div>
      <div class="section-content" id="scope-boundary"></div>
    </div>

    <div class="section" id="section-tests-added">
      <div class="section-title">✅ Tests Added</div>
      <div class="section-content" id="tests-added"></div>
    </div>

    <div class="section" id="section-tests-suggested">
      <div class="section-title">📋 Tests Suggested</div>
      <div class="section-content" id="tests-suggested"></div>
    </div>

    <div class="section" id="section-security-checks">
      <div class="section-title">🔐 Security Checks</div>
      <div class="section-content" id="security-checks"></div>
    </div>

    <div class="section" id="section-data-flow">
      <div class="section-title">🔀 Data Flow</div>
      <div class="section-content" id="data-flow"></div>
    </div>

    <div class="section" id="section-execution-path">
      <div class="section-title">🛤️ Execution Path</div>
      <div class="section-content" id="execution-path"></div>
    </div>

    <div class="section" id="section-dependency-impact">
      <div class="section-title">📦 Dependency Impact</div>
      <div class="section-content" id="dependency-impact"></div>
    </div>

    <div class="section" id="section-trust-explanation">
      <div class="section-title">🤝 Trust Explanation</div>
      <div class="section-content" id="trust-explanation"></div>
    </div>

    <div class="action-bar">
      <button id="btn-copy-summary">Copy Summary</button>
      <button id="btn-refresh" class="secondary">Refresh</button>
      <button id="btn-link-spec" class="secondary">Link to Spec…</button>
    </div>
  </div>

  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    let currentExplanation = null;

    function escapeHtml(str) {
      const div = document.createElement('div');
      div.textContent = str;
      return div.innerHTML;
    }

    function renderList(containerId, items, sectionId) {
      const el = document.getElementById(containerId);
      const section = document.getElementById(sectionId);
      if (!items || items.length === 0) {
        section.style.display = 'none';
        return;
      }
      section.style.display = '';
      el.innerHTML = items.map(function(item) {
        return '<div class="list-item">' + escapeHtml(item) + '</div>';
      }).join('');
    }

    function renderFiles(files) {
      const el = document.getElementById('affected-files');
      const section = document.getElementById('section-affected-files');
      if (!files || files.length === 0) {
        section.style.display = 'none';
        return;
      }
      section.style.display = '';
      el.innerHTML = files.map(function(f) {
        return '<div class="list-item"><span class="file-link" data-file="' + escapeHtml(f) + '">' + escapeHtml(f) + '</span></div>';
      }).join('');
    }

    function renderPreBlock(containerId, text, sectionId) {
      const el = document.getElementById(containerId);
      const section = document.getElementById(sectionId);
      if (!text) {
        section.style.display = 'none';
        return;
      }
      section.style.display = '';
      el.innerHTML = '<div class="pre-block">' + escapeHtml(text) + '</div>';
    }

    function renderExplanation(exp) {
      currentExplanation = exp;block
      document.getElementById('loading').style.display = 'none';
      document.getElementById('detail').style.display = 'block';

      var kindBadge = document.getElementById('kind-badge');
      kindBadge.textContent = exp.kind;
      kindBadge.className = 'badge badge-' + exp.kind;

      document.getElementById('explanation-summary').textContent = exp.summary;
      document.getElementById('explanation-summary-block').textContent = exp.summary;
      document.getElementById('field-kind').textContent = exp.kind;
      document.getElementById('field-spec-link').textContent = exp.specItemDriving || '—';
      document.getElementById('field-created').textContent = exp.createdAt || '—';

      renderFiles(exp.affectedFiles);
      renderList('affected-functions', exp.affectedFunctions, 'section-affected-functions');
      renderList('assumptions', exp.assumptions, 'section-assumptions');
      renderList('side-effects', exp.sideEffects, 'section-side-effects');
      renderList('scope-boundary', exp.scopeBoundary, 'section-scope-boundary');
      renderList('tests-added', exp.testsAdded, 'section-tests-added');
      renderList('tests-suggested', exp.testsSuggested, 'section-tests-suggested');
      renderList('security-checks', exp.securityChecks, 'section-security-checks');
      renderPreBlock('data-flow', exp.dataFlow, 'section-data-flow');
      renderPreBlock('execution-path', exp.executionPath, 'section-execution-path');
      renderPreBlock('dependency-impact', exp.dependencyImpact, 'section-dependency-impact');
      renderPreBlock('trust-explanation', exp.trustExplanation, 'section-trust-explanation');
    }

    // ── Host messages ──────────────────────────────────────────────────────
    window.addEventListener('message', function(event) {
      var msg = event.data;
      if (!msg || !msg.type) return;
      switch (msg.type) {
        case 'loadExplanation':
          renderExplanation(msg.explanation);
          break;
        case 'explanationUpdated':
          renderExplanation(msg.explanation);
          break;
        case 'loading':
          document.getElementById('loading').style.display = '';
          document.getElementById('detail').style.display = 'none';
          break;
        case 'unload':
          document.getElementById('loading').style.display = 'none';
          document.getElementById('detail').style.display = 'none';
          break;
      }
    });

    // ── User actions ───────────────────────────────────────────────────────
    document.getElementById('btn-copy-summary').addEventListener('click', function() {
      if (currentExplanation) {
        vscode.postMessage({ type: 'copyToClipboard', text: currentExplanation.summary });
      }
    });

    document.getElementById('btn-refresh').addEventListener('click', function() {
      if (currentExplanation) {
        vscode.postMessage({ type: 'requestRefresh', explanationId: currentExplanation.id });
      }
    });

    document.getElementById('btn-link-spec').addEventListener('click', function() {
      if (currentExplanation) {
        vscode.postMessage({ type: 'linkToSpec', explanationId: currentExplanation.id, specId: '' });
      }
    });

    document.getElementById('detail').addEventListener('click', function(e) {
      var link = e.target.closest('.file-link');
      if (link && link.dataset.file) {
        vscode.postMessage({ type: 'openFile', filePath: link.dataset.file });
      }
    });

    // ── Init ───────────────────────────────────────────────────────────────
    vscode.postMessage({ type: 'ready' });
  </script>
</body>
</html>`;
}
