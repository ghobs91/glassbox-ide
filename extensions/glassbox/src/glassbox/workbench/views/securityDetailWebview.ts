// ---------------------------------------------------------------------------
// Security Detail Webview HTML Generator
// ---------------------------------------------------------------------------
// Generates the self-contained HTML page rendered inside the
// SecurityDetailPane EditorPane. Shows full detail for a single
// SecurityFinding: severity, category, CWE, affected files, description,
// suggested fix, remediation controls.
// ---------------------------------------------------------------------------

/**
 * Generate the HTML document for the security detail webview.
 *
 * @param nonce - Per-session random nonce. Must be alphanumeric/base64.
 */
export function getSecurityDetailWebviewHtml(nonce: string): string {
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
  <title>Security Finding</title>
  <style nonce="${nonce}">
    :root {
      --bg: var(--vscode-editor-background, #1e1e1e);
      --fg: var(--vscode-editor-foreground, #d4d4d4);
      --border: var(--vscode-input-border, #3c3c3c);
      --btn-bg: var(--vscode-button-background, #0e639c);
      --btn-fg: var(--vscode-button-foreground, #ffffff);
      --btn-hover: var(--vscode-button-hoverBackground, #1177bb);
      --section-bg: var(--vscode-sideBarSectionHeader-background, #2d2d2d);
      --font: var(--vscode-font-family, 'Segoe UI', system-ui, sans-serif);
      --font-mono: var(--vscode-editor-font-family, 'Consolas', monospace);
      --error-fg: var(--vscode-inputValidation-errorForeground, #f48771);
      --warning-fg: var(--vscode-inputValidation-warningForeground, #cca700);
      --success-fg: var(--vscode-testing-iconPassed, #73c991);
      --badge-bg: var(--vscode-badge-background, #4d4d4d);
      --badge-fg: var(--vscode-badge-foreground, #cccccc);
    }

    * { box-sizing: border-box; }

    body {
      background: var(--bg); color: var(--fg);
      font-family: var(--font); font-size: 13px;
      margin: 0; padding: 0;
    }

    #root { display: flex; flex-direction: column; height: 100vh; }

    #toolbar {
      display: flex; align-items: center; gap: 8px;
      padding: 8px 16px; background: var(--section-bg);
      border-bottom: 1px solid var(--border); flex-shrink: 0;
    }

    #toolbar h1 { font-size: 14px; font-weight: 600; margin: 0; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

    .badge {
      font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 10px;
      text-transform: uppercase; letter-spacing: 0.04em;
    }
    .badge.critical { background: #6b1d1d; color: #ff4444; }
    .badge.high { background: #6b3d1d; color: var(--error-fg); }
    .badge.medium { background: #4d3d00; color: var(--warning-fg); }
    .badge.low { background: #1d3d4d; color: #4fc1ff; }
    .badge.info { background: var(--badge-bg); color: var(--badge-fg); }

    button {
      background: var(--btn-bg); color: var(--btn-fg); border: none;
      padding: 5px 12px; font-size: 12px; font-family: var(--font);
      border-radius: 2px; cursor: pointer; white-space: nowrap;
    }
    button:hover { background: var(--btn-hover); }
    button:disabled { opacity: 0.4; cursor: default; }
    button.secondary {
      background: transparent; border: 1px solid var(--border); color: var(--fg);
    }
    button.secondary:hover { background: var(--section-bg); }

    #loading { display: flex; align-items: center; justify-content: center; height: 100%; color: var(--badge-fg); }

    #content {
      flex: 1; overflow-y: auto; padding: 20px 24px;
      display: none; flex-direction: column; gap: 16px;
    }

    .field-label {
      font-size: 11px; font-weight: 600; text-transform: uppercase;
      letter-spacing: 0.06em; opacity: 0.7;
    }

    .field-value { font-size: 13px; line-height: 1.5; }

    .section { display: flex; flex-direction: column; gap: 4px; }

    .meta-grid {
      display: grid; grid-template-columns: auto 1fr; gap: 4px 16px;
      font-size: 12px;
    }
    .meta-grid dt { font-weight: 600; opacity: 0.7; }
    .meta-grid dd { margin: 0; }

    .file-link {
      font-family: var(--font-mono); font-size: 12px; padding: 2px 4px;
      cursor: pointer; border-radius: 2px;
    }
    .file-link:hover { background: var(--section-bg); }

    .suggested-fix {
      background: var(--section-bg); border: 1px solid var(--border);
      border-radius: 4px; padding: 12px; font-family: var(--font-mono);
      font-size: 12px; line-height: 1.5; white-space: pre-wrap;
    }

    .action-bar { display: flex; gap: 8px; flex-wrap: wrap; }

    .divider { height: 1px; background: var(--border); }
  </style>
</head>
<body>
  <div id="root">
    <div id="toolbar">
      <h1 id="finding-title">(loading…)</h1>
      <span id="severity-badge" class="badge">—</span>
      <span id="status-badge" class="badge" style="background:var(--badge-bg);color:var(--badge-fg)">—</span>
    </div>

    <div id="loading">Loading finding…</div>

    <div id="content">
      <!-- Metadata -->
      <div class="section">
        <dl class="meta-grid">
          <dt>Category</dt>      <dd id="field-category">—</dd>
          <dt>CWE</dt>           <dd id="field-cwe">—</dd>
          <dt>OWASP</dt>         <dd id="field-owasp">—</dd>
          <dt>Confidence</dt>    <dd id="field-confidence">—</dd>
          <dt>Exploitability</dt><dd id="field-exploitability">—</dd>
          <dt>Blast Radius</dt>  <dd id="field-blast-radius">—</dd>
          <dt>Source</dt>        <dd id="field-source">—</dd>
          <dt>Owner</dt>         <dd id="field-owner">—</dd>
          <dt>Linked Spec</dt>   <dd id="field-linked-spec">—</dd>
          <dt>Branch-new</dt>    <dd id="field-branch-new">—</dd>
          <dt>AI-related</dt>    <dd id="field-ai-related">—</dd>
          <dt>Verified</dt>      <dd id="field-verified">—</dd>
        </dl>
      </div>

      <div class="divider"></div>

      <!-- Description -->
      <div class="section">
        <span class="field-label">Description</span>
        <div class="field-value" id="field-description">—</div>
      </div>

      <!-- Suggested Fix -->
      <div class="section" id="fix-section" style="display:none">
        <span class="field-label">Suggested Fix</span>
        <div class="suggested-fix" id="field-suggested-fix"></div>
      </div>

      <div class="divider"></div>

      <!-- Affected Files -->
      <div class="section">
        <span class="field-label">Affected Files</span>
        <div id="affected-files"></div>
      </div>

      <!-- Affected Functions -->
      <div class="section" id="functions-section" style="display:none">
        <span class="field-label">Affected Functions</span>
        <div id="affected-functions"></div>
      </div>

      <div class="divider"></div>

      <!-- Actions -->
      <div class="section">
        <span class="field-label">Actions</span>
        <div class="action-bar" id="action-bar"></div>
      </div>
    </div>
  </div>

  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();

    let currentFinding = null;

    const $ = id => document.getElementById(id);

    const elLoading    = $('loading');
    const elContent    = $('content');
    const elTitle      = $('finding-title');
    const elSevBadge   = $('severity-badge');
    const elStatusBadge= $('status-badge');

    function renderFinding(f) {
      currentFinding = f;
      elLoading.style.display = 'none';
      elContent.style.display = 'flex';

      elTitle.textContent = f.category + ' — ' + truncate(f.description, 60);
      elSevBadge.textContent = f.severity;
      elSevBadge.className = 'badge ' + f.severity.toLowerCase();
      elStatusBadge.textContent = f.remediationStatus;

      $('field-category').textContent = f.category;
      $('field-cwe').textContent = f.cwe || 'N/A';
      $('field-owasp').textContent = f.owaspCategory || 'N/A';
      $('field-confidence').textContent = f.confidence;
      $('field-exploitability').textContent = f.exploitability;
      $('field-blast-radius').textContent = f.blastRadius;
      $('field-source').textContent = f.source;
      $('field-owner').textContent = f.owner || 'Unassigned';
      $('field-linked-spec').textContent = f.linkedSpec || 'None';
      $('field-branch-new').textContent = f.introducedInCurrentBranch ? 'Yes' : 'No';
      $('field-ai-related').textContent = f.aiGeneratedRelated ? 'Yes' : 'No';
      $('field-verified').textContent = f.verified ? 'Yes' : 'No';
      $('field-description').textContent = f.description;

      if (f.suggestedFix) {
        $('fix-section').style.display = '';
        $('field-suggested-fix').textContent = f.suggestedFix;
      } else {
        $('fix-section').style.display = 'none';
      }

      renderAffectedFiles(f.affectedFiles);
      renderAffectedFunctions(f.affectedFunctions);
      renderActions(f);
    }

    function renderAffectedFiles(files) {
      const el = $('affected-files');
      el.innerHTML = '';
      for (const fp of files) {
        const link = document.createElement('div');
        link.className = 'file-link';
        link.textContent = fp;
        link.addEventListener('click', () => {
          vscode.postMessage({ type: 'openFile', filePath: fp });
        });
        el.appendChild(link);
      }
      if (files.length === 0) {
        el.innerHTML = '<span style="opacity:0.5;font-size:12px">No files listed</span>';
      }
    }

    function renderAffectedFunctions(fns) {
      const section = $('functions-section');
      const el = $('affected-functions');
      if (!fns || fns.length === 0) {
        section.style.display = 'none';
        return;
      }
      section.style.display = '';
      el.innerHTML = '';
      for (const fn of fns) {
        const item = document.createElement('div');
        item.style.fontFamily = 'var(--font-mono)';
        item.style.fontSize = '12px';
        item.style.padding = '2px 4px';
        item.textContent = fn;
        el.appendChild(item);
      }
    }

    function renderActions(f) {
      const el = $('action-bar');
      el.innerHTML = '';

      if (f.remediationStatus !== 'resolved' && f.remediationStatus !== 'false-positive') {
        const ackBtn = document.createElement('button');
        ackBtn.className = 'secondary';
        ackBtn.textContent = 'Acknowledge';
        ackBtn.addEventListener('click', () => {
          vscode.postMessage({ type: 'acknowledge', findingId: f.id });
        });
        el.appendChild(ackBtn);

        const resBtn = document.createElement('button');
        resBtn.textContent = 'Mark Resolved';
        resBtn.addEventListener('click', () => {
          vscode.postMessage({ type: 'resolve', findingId: f.id });
        });
        el.appendChild(resBtn);

        const fpBtn = document.createElement('button');
        fpBtn.className = 'secondary';
        fpBtn.textContent = 'False Positive';
        fpBtn.addEventListener('click', () => {
          vscode.postMessage({ type: 'markFalsePositive', findingId: f.id });
        });
        el.appendChild(fpBtn);
      } else {
        const note = document.createElement('span');
        note.style.opacity = '0.5';
        note.style.fontSize = '12px';
        note.textContent = 'Finding is ' + f.remediationStatus;
        el.appendChild(note);
      }
    }

    // ── Message handling ────────────────────────────────────────

    window.addEventListener('message', event => {
      const msg = event.data;
      if (typeof msg !== 'object' || msg === null) return;

      switch (msg.type) {
        case 'loadFinding':
          renderFinding(msg.finding);
          break;
        case 'findingUpdated':
          if (currentFinding && currentFinding.id === msg.finding.id) {
            renderFinding(msg.finding);
          }
          break;
        case 'loading':
          elLoading.style.display = 'flex';
          elContent.style.display = 'none';
          break;
        case 'unload':
          currentFinding = null;
          break;
      }
    });

    // ── Utility ─────────────────────────────────────────────────

    function escapeHtml(str) {
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#x27;');
    }

    function truncate(str, max) {
      if (str.length <= max) return str;
      return str.slice(0, max - 1) + '…';
    }

    // ── Signal ready ────────────────────────────────────────────
    vscode.postMessage({ type: 'ready' });
  </script>
</body>
</html>`;
}
