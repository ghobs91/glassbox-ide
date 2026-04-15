// ---------------------------------------------------------------------------
// Transparency Panel Webview HTML Generator
// ---------------------------------------------------------------------------
// Generates the HTML for the Transparency Panel (Live Console tab).
// Renders: reasoning chain log, explanation groups by kind, filter controls,
// data flow indicators, summary stats, and explain action buttons.
// ---------------------------------------------------------------------------

/**
 * Generate the HTML document for the transparency panel webview.
 *
 * @param nonce - Per-session random nonce. Must be alphanumeric/base64.
 */
export function getTransparencyPanelWebviewHtml(nonce: string): string {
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
  <title>Transparency Panel</title>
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
    body { font-family: var(--vscode-font-family, sans-serif); font-size: 13px; color: var(--fg); background: var(--bg); padding: 12px; }
    .header { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; }
    .header h2 { flex: 1; font-size: 15px; font-weight: 600; }
    .stats { display: flex; gap: 16px; margin-bottom: 16px; padding: 8px 12px; border: 1px solid var(--border); border-radius: 4px; }
    .stat-item { display: flex; flex-direction: column; align-items: center; }
    .stat-value { font-size: 20px; font-weight: 700; }
    .stat-label { font-size: 11px; opacity: 0.7; }
    .actions { display: flex; gap: 8px; margin-bottom: 16px; }
    button { background: var(--vscode-button-background, #0e639c); color: var(--vscode-button-foreground, #fff); border: none; padding: 6px 12px; border-radius: 3px; cursor: pointer; font-size: 12px; }
    button:hover { opacity: 0.9; }
    button.secondary { background: var(--vscode-button-secondaryBackground, #3a3d41); color: var(--vscode-button-secondaryForeground, #d4d4d4); }
    .filter-bar { display: flex; gap: 8px; align-items: center; margin-bottom: 16px; padding: 8px; border: 1px solid var(--border); border-radius: 4px; }
    .filter-bar label { font-size: 11px; opacity: 0.7; }
    select, input[type="text"] { background: var(--vscode-input-background, #3c3c3c); color: var(--vscode-input-foreground, #d4d4d4); border: 1px solid var(--vscode-input-border, #555); padding: 4px 8px; border-radius: 3px; font-size: 12px; }
    .group { margin-bottom: 16px; }
    .group-header { font-weight: 600; padding: 6px 0; border-bottom: 1px solid var(--border); margin-bottom: 8px; }
    .entry { padding: 8px 12px; border: 1px solid var(--border); border-radius: 4px; margin-bottom: 6px; cursor: pointer; }
    .entry:hover { border-color: var(--accent); }
    .entry-header { display: flex; align-items: center; gap: 8px; }
    .entry-summary { flex: 1; font-weight: 500; }
    .badge { display: inline-block; padding: 1px 6px; border-radius: 10px; font-size: 10px; background: var(--badge-bg); color: var(--badge-fg); }
    .entry-meta { font-size: 11px; opacity: 0.6; margin-top: 4px; }
    .data-flow-indicator { color: #4ec9b0; }
    .exec-path-indicator { color: #dcdcaa; }
    .empty-state { text-align: center; padding: 40px 20px; opacity: 0.6; }
    .empty-state p { margin-bottom: 12px; }
  </style>
</head>
<body>
  <div class="header">
    <h2>🔍 Transparency — Reasoning Chain</h2>
  </div>

  <div class="stats" id="stats">
    <div class="stat-item">
      <span class="stat-value" id="stat-total">0</span>
      <span class="stat-label">Total</span>
    </div>
    <div class="stat-item">
      <span class="stat-value" id="stat-filtered">0</span>
      <span class="stat-label">Filtered</span>
    </div>
    <div class="stat-item">
      <span class="stat-value" id="stat-diff">0</span>
      <span class="stat-label">Diffs</span>
    </div>
    <div class="stat-item">
      <span class="stat-value" id="stat-selection">0</span>
      <span class="stat-label">Selections</span>
    </div>
  </div>

  <div class="actions">
    <button id="btn-explain-diff">Explain Current Diff</button>
    <button id="btn-clear" class="secondary">Clear Log</button>
  </div>

  <div class="filter-bar">
    <label for="filter-kind">Kind:</label>
    <select id="filter-kind">
      <option value="">All</option>
      <option value="diff">Diff</option>
      <option value="selection">Selection</option>
      <option value="function">Function</option>
      <option value="file">File</option>
    </select>
    <label for="filter-search">Search:</label>
    <input type="text" id="filter-search" placeholder="Filter by text…" />
  </div>

  <div id="content">
    <div class="empty-state" id="empty-state">
      <p>No explanations yet.</p>
      <p>Use "Explain Current Diff" or "Explain Selection" to generate AI reasoning chains.</p>
    </div>
    <div id="groups"></div>
  </div>

  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();

    function escapeHtml(str) {
      const div = document.createElement('div');
      div.textContent = str;
      return div.innerHTML;
    }

    // ── State ──────────────────────────────────────────────────────────────
    let currentGroups = [];
    let totalCount = 0;
    let filteredCount = 0;

    // ── Render ─────────────────────────────────────────────────────────────
    function render() {
      document.getElementById('stat-total').textContent = String(totalCount);
      document.getElementById('stat-filtered').textContent = String(filteredCount);

      let diffCount = 0;
      let selCount = 0;
      for (const g of currentGroups) {
        if (g.kind === 'diff') diffCount = g.count;
        if (g.kind === 'selection') selCount = g.count;
      }
      document.getElementById('stat-diff').textContent = String(diffCount);
      document.getElementById('stat-selection').textContent = String(selCount);

      const groupsEl = document.getElementById('groups');
      const emptyEl = document.getElementById('empty-state');

      if (currentGroups.length === 0) {
        emptyEl.style.display = '';
        groupsEl.innerHTML = '';
        return;
      }

      emptyEl.style.display = 'none';
      let html = '';
      for (const group of currentGroups) {
        html += '<div class="group">';
        html += '<div class="group-header">' + escapeHtml(group.label) + '</div>';
        for (const entry of group.entries) {
          const indicators = [];
          if (entry.hasDataFlow) indicators.push('<span class="data-flow-indicator" title="Has data flow">🔀</span>');
          if (entry.hasExecutionPath) indicators.push('<span class="exec-path-indicator" title="Has execution path">🛤️</span>');
          html += '<div class="entry" data-id="' + escapeHtml(entry.id) + '">';
          html += '  <div class="entry-header">';
          html += '    <span class="badge">' + escapeHtml(entry.kind) + '</span>';
          html += '    <span class="entry-summary">' + escapeHtml(entry.summary) + '</span>';
          html += '    ' + indicators.join(' ');
          html += '  </div>';
          html += '  <div class="entry-meta">';
          html += '    ' + escapeHtml(String(entry.fileCount)) + ' file(s), ';
          html += '    ' + escapeHtml(String(entry.functionCount)) + ' function(s)';
          html += '  </div>';
          html += '</div>';
        }
        html += '</div>';
      }
      groupsEl.innerHTML = html;
    }

    // ── Host messages ──────────────────────────────────────────────────────
    window.addEventListener('message', function(event) {
      const msg = event.data;
      if (!msg || !msg.type) return;
      switch (msg.type) {
        case 'panelState':
          currentGroups = msg.groups || [];
          totalCount = msg.totalCount || 0;
          filteredCount = msg.filteredCount || 0;
          render();
          break;
        case 'explanationAdded':
          totalCount++;
          filteredCount++;
          render();
          break;
        case 'logCleared':
          currentGroups = [];
          totalCount = 0;
          filteredCount = 0;
          render();
          break;
        case 'filterResult':
          currentGroups = msg.groups || [];
          filteredCount = msg.filteredCount || 0;
          render();
          break;
      }
    });

    // ── User actions ───────────────────────────────────────────────────────
    document.getElementById('btn-explain-diff').addEventListener('click', function() {
      vscode.postMessage({ type: 'requestExplainDiff' });
    });

    document.getElementById('btn-clear').addEventListener('click', function() {
      vscode.postMessage({ type: 'clearLog' });
    });

    document.getElementById('filter-kind').addEventListener('change', function() {
      const kind = this.value || undefined;
      const search = document.getElementById('filter-search').value || undefined;
      if (!kind && !search) {
        vscode.postMessage({ type: 'clearFilter' });
      } else {
        vscode.postMessage({ type: 'applyFilter', criteria: { kind: kind, search: search } });
      }
    });

    document.getElementById('filter-search').addEventListener('input', function() {
      const search = this.value || undefined;
      const kind = document.getElementById('filter-kind').value || undefined;
      if (!kind && !search) {
        vscode.postMessage({ type: 'clearFilter' });
      } else {
        vscode.postMessage({ type: 'applyFilter', criteria: { kind: kind, search: search } });
      }
    });

    document.getElementById('groups').addEventListener('click', function(e) {
      const entryEl = e.target.closest('.entry');
      if (entryEl && entryEl.dataset.id) {
        vscode.postMessage({ type: 'openExplanation', explanationId: entryEl.dataset.id });
      }
    });

    // ── Init ───────────────────────────────────────────────────────────────
    vscode.postMessage({ type: 'ready' });
  </script>
</body>
</html>`;
}
