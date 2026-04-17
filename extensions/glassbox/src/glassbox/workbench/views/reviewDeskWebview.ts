// ---------------------------------------------------------------------------
// Review Desk Webview HTML Generator
// ---------------------------------------------------------------------------
// Generates the HTML for the Review Desk editor pane. Renders: diff file
// list, semantic diff viewer with hunk-level display, checklist sidebar,
// sign-off panel with verdict selectors, summary stats, and merge readiness.
// ---------------------------------------------------------------------------

/**
 * Generate the HTML document for the review desk webview.
 *
 * @param nonce - Per-session random nonce. Must be alphanumeric/base64.
 */
export function getReviewDeskWebviewHtml(nonce: string): string {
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
  <title>Review Desk</title>
  <style nonce="${nonce}">
    :root {
      --bg: var(--vscode-editor-background, #1e1e1e);
      --fg: var(--vscode-editor-foreground, #d4d4d4);
      --border: var(--vscode-input-border, #3c3c3c);
      --input-bg: var(--vscode-input-background, #3c3c3c);
      --input-fg: var(--vscode-input-foreground, #cccccc);
      --btn-bg: var(--vscode-button-background, #0e639c);
      --btn-fg: var(--vscode-button-foreground, #ffffff);
      --btn-hover: var(--vscode-button-hoverBackground, #1177bb);
      --badge-bg: var(--vscode-badge-background, #4d4d4d);
      --badge-fg: var(--vscode-badge-foreground, #cccccc);
      --section-bg: var(--vscode-sideBarSectionHeader-background, #2d2d2d);
      --font: var(--vscode-font-family, 'Segoe UI', system-ui, sans-serif);
      --added-bg: rgba(35, 134, 54, 0.2);
      --added-fg: #73c991;
      --deleted-bg: rgba(206, 65, 58, 0.2);
      --deleted-fg: #f48771;
      --modified-fg: #dcdcaa;
      --success-fg: var(--vscode-testing-iconPassed, #73c991);
      --warning-fg: var(--vscode-inputValidation-warningForeground, #cca700);
      --error-fg: var(--vscode-inputValidation-errorForeground, #f48771);
    }
    * { box-sizing: border-box; }
    body {
      background: var(--bg); color: var(--fg);
      font-family: var(--font); font-size: 13px;
      margin: 0; padding: 0;
    }
    #root { display: flex; flex-direction: column; height: 100vh; }

    /* ── Toolbar ──────────────────────────────────────────── */
    #toolbar {
      display: flex; align-items: center; gap: 10px;
      padding: 8px 16px; background: var(--section-bg);
      border-bottom: 1px solid var(--border); flex-shrink: 0;
    }
    #toolbar h1 { font-size: 14px; font-weight: 600; margin: 0; }
    .toolbar-btn {
      background: var(--btn-bg); color: var(--btn-fg); border: none;
      padding: 4px 12px; cursor: pointer; font-size: 12px; border-radius: 3px;
    }
    .toolbar-btn:hover { background: var(--btn-hover); }
    .toolbar-spacer { flex: 1; }

    /* ── Summary bar ──────────────────────────────────────── */
    #summary-bar {
      display: flex; gap: 16px; padding: 6px 16px;
      border-bottom: 1px solid var(--border); font-size: 12px;
      flex-shrink: 0;
    }
    .summary-stat { display: flex; gap: 4px; align-items: center; }
    .summary-stat .label { opacity: 0.7; }
    .summary-stat .value { font-weight: 600; }
    .summary-stat.ready .value { color: var(--success-fg); }
    .summary-stat.concerns .value { color: var(--error-fg); }

    /* ── Main layout ──────────────────────────────────────── */
    #main { display: flex; flex: 1; overflow: hidden; }

    /* ── File list (left sidebar) ─────────────────────────── */
    #file-list {
      width: 240px; min-width: 180px; overflow-y: auto;
      border-right: 1px solid var(--border); padding: 8px 0;
      flex-shrink: 0;
    }
    .file-entry {
      padding: 4px 16px; cursor: pointer; display: flex;
      align-items: center; gap: 6px; font-size: 12px;
    }
    .file-entry:hover { background: var(--input-bg); }
    .file-entry.active { background: var(--btn-bg); color: var(--btn-fg); }
    .file-entry .change-icon { font-size: 14px; flex-shrink: 0; }
    .file-entry .file-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }
    .file-entry .binary-badge { font-size: 10px; opacity: 0.6; }

    /* ── Diff viewer (center) ─────────────────────────────── */
    #diff-area {
      flex: 1; overflow-y: auto; padding: 0;
      font-family: 'Cascadia Code', 'Fira Code', 'Consolas', monospace;
      font-size: 12px; line-height: 1.6;
    }
    .diff-file-header {
      padding: 8px 16px; background: var(--section-bg);
      border-bottom: 1px solid var(--border); font-weight: 600; font-size: 13px;
      position: sticky; top: 0; z-index: 2;
    }
    .diff-hunk {
      border-bottom: 1px solid var(--border); margin-bottom: 2px;
    }
    .hunk-header {
      padding: 2px 16px; font-size: 11px; opacity: 0.6;
      background: var(--section-bg); font-family: monospace;
    }
    .diff-line {
      padding: 0 16px; white-space: pre-wrap; word-break: break-all;
      display: flex; gap: 0;
    }
    .diff-line .line-num {
      display: inline-block; width: 40px; text-align: right;
      padding-right: 8px; opacity: 0.4; flex-shrink: 0; user-select: none;
    }
    .diff-line .line-content { flex: 1; }
    .diff-line.added { background: var(--added-bg); }
    .diff-line.added .line-content { color: var(--added-fg); }
    .diff-line.deleted { background: var(--deleted-bg); }
    .diff-line.deleted .line-content { color: var(--deleted-fg); }
    .diff-line.context { opacity: 0.7; }

    /* ── Right panel (checklist + sign-off) ────────────────── */
    #right-panel {
      width: 300px; min-width: 220px; overflow-y: auto;
      border-left: 1px solid var(--border); padding: 0;
      flex-shrink: 0;
    }
    .panel-section {
      border-bottom: 1px solid var(--border);
    }
    .panel-section-header {
      padding: 8px 12px; background: var(--section-bg);
      font-weight: 600; font-size: 12px; cursor: pointer;
      display: flex; justify-content: space-between; align-items: center;
    }
    .panel-section-header .toggle { font-size: 10px; opacity: 0.6; }
    .panel-section-body { padding: 8px 12px; }
    .panel-section.collapsed .panel-section-body { display: none; }

    /* checklist */
    .checklist-item {
      display: flex; align-items: flex-start; gap: 6px;
      padding: 4px 0; font-size: 12px;
    }
    .checklist-item input[type="checkbox"] { margin-top: 2px; cursor: pointer; }
    .checklist-item .check-label { flex: 1; }
    .checklist-item .check-source {
      font-size: 10px; opacity: 0.5; text-transform: uppercase;
    }
    .checklist-item.checked .check-label { text-decoration: line-through; opacity: 0.5; }
    #add-checklist-row {
      display: flex; gap: 4px; margin-top: 6px;
    }
    #add-checklist-input {
      flex: 1; background: var(--input-bg); color: var(--input-fg);
      border: 1px solid var(--border); padding: 3px 6px; font-size: 12px;
    }

    /* sign-off */
    .verdict-row {
      display: flex; align-items: center; justify-content: space-between;
      padding: 4px 0; font-size: 12px;
    }
    .verdict-row .verdict-label { flex: 1; }
    .verdict-row select {
      background: var(--input-bg); color: var(--input-fg);
      border: 1px solid var(--border); padding: 2px 4px; font-size: 11px;
    }
    .verdict-yes { color: var(--success-fg); }
    .verdict-partial { color: var(--warning-fg); }
    .verdict-no { color: var(--error-fg); }
    .arch-toggle { display: flex; align-items: center; gap: 6px; padding: 4px 0; font-size: 12px; }
    #reviewer-input {
      width: 100%; background: var(--input-bg); color: var(--input-fg);
      border: 1px solid var(--border); padding: 4px 6px; font-size: 12px;
      margin-top: 6px;
    }
    #comments-input {
      width: 100%; background: var(--input-bg); color: var(--input-fg);
      border: 1px solid var(--border); padding: 4px 6px; font-size: 12px;
      margin-top: 6px; min-height: 60px; resize: vertical;
    }
    .signoff-btn {
      margin-top: 8px; width: 100%;
      background: var(--btn-bg); color: var(--btn-fg); border: none;
      padding: 6px 12px; cursor: pointer; font-size: 12px; border-radius: 3px;
    }
    .signoff-btn:hover { background: var(--btn-hover); }
    .signoff-btn:disabled { opacity: 0.4; cursor: not-allowed; }
    .merge-status {
      padding: 8px 0; font-size: 12px; font-weight: 600; text-align: center;
    }
    .merge-status.ready { color: var(--success-fg); }
    .merge-status.not-ready { color: var(--warning-fg); }

    /* ── Empty state ──────────────────────────────────────── */
    #empty-state {
      display: flex; flex-direction: column; align-items: center;
      justify-content: center; height: 100%; gap: 12px; opacity: 0.6;
    }
    #empty-state .icon { font-size: 48px; }
    #empty-state .message { font-size: 14px; }
    /* Avoids inline style CSP violations in dynamically inserted content */
    .diff-notice { padding: 16px; opacity: 0.6; }
    .checklist-empty { opacity: 0.5; font-size: 12px; }
    /* Avoids inline style CSP violations in dynamically inserted content */
    .diff-notice { padding: 16px; opacity: 0.6; }
    .checklist-empty { opacity: 0.5; font-size: 12px; }
  </style>
</head>
<body>
  <div id="root">
    <div id="toolbar">
      <h1>Review Desk</h1>
      <div class="toolbar-spacer"></div>
      <button class="toolbar-btn" id="load-diff-btn">Load Diff</button>
      <button class="toolbar-btn" id="clear-btn">Clear</button>
    </div>
    <div id="summary-bar">
      <div class="summary-stat"><span class="label">Files:</span><span class="value" id="stat-files">0</span></div>
      <div class="summary-stat"><span class="label">Signed:</span><span class="value" id="stat-signed">0</span></div>
      <div class="summary-stat"><span class="label">Pending:</span><span class="value" id="stat-pending">0</span></div>
      <div class="summary-stat" id="stat-merge-container"><span class="label">Merge:</span><span class="value" id="stat-merge">—</span></div>
      <div class="summary-stat" id="stat-security-container"><span class="label">Security:</span><span class="value" id="stat-security">—</span></div>
    </div>
    <div id="main">
      <div id="file-list"></div>
      <div id="diff-area">
        <div id="empty-state">
          <div class="icon">📝</div>
          <div class="message">No diff loaded</div>
          <button class="toolbar-btn" id="empty-load-btn">Load Diff</button>
        </div>
      </div>
      <div id="right-panel">
        <div class="panel-section" id="checklist-section">
          <div class="panel-section-header" data-section="checklist">
            Checklist <span class="toggle">▼</span>
          </div>
          <div class="panel-section-body">
            <div id="checklist-items"></div>
            <div id="add-checklist-row">
              <input type="text" id="add-checklist-input" placeholder="Add item…">
              <button class="toolbar-btn" id="add-checklist-btn">+</button>
            </div>
          </div>
        </div>
        <div class="panel-section" id="signoff-section">
          <div class="panel-section-header" data-section="signoff">
            Sign-off <span class="toggle">▼</span>
          </div>
          <div class="panel-section-body">
            <div class="verdict-row">
              <span class="verdict-label">Spec satisfied</span>
              <select id="verdict-spec"><option value="">—</option><option value="yes">Yes</option><option value="partial">Partial</option><option value="no">No</option></select>
            </div>
            <div class="verdict-row">
              <span class="verdict-label">Tests adequate</span>
              <select id="verdict-tests"><option value="">—</option><option value="yes">Yes</option><option value="partial">Partial</option><option value="no">No</option></select>
            </div>
            <div class="verdict-row">
              <span class="verdict-label">Security reviewed</span>
              <select id="verdict-security"><option value="">—</option><option value="yes">Yes</option><option value="partial">Partial</option><option value="no">No</option></select>
            </div>
            <div class="arch-toggle">
              <input type="checkbox" id="arch-acknowledged">
              <label for="arch-acknowledged">Architecture impact acknowledged</label>
            </div>
            <input type="text" id="reviewer-input" placeholder="Reviewer name">
            <textarea id="comments-input" placeholder="Comments (optional)"></textarea>
            <button class="signoff-btn" id="signoff-btn" disabled>Sign Off & Approve</button>
            <div class="merge-status not-ready" id="merge-status"></div>
          </div>
        </div>
      </div>
    </div>
  </div>
  <script nonce="${nonce}">
    (function() {
      const vscode = acquireVsCodeApi();

      // ── DOM refs ───────────────────────────────────────────
      const fileListEl = document.getElementById('file-list');
      const diffArea = document.getElementById('diff-area');
      const emptyState = document.getElementById('empty-state');
      const checklistItems = document.getElementById('checklist-items');
      const addChecklistInput = document.getElementById('add-checklist-input');
      const addChecklistBtn = document.getElementById('add-checklist-btn');
      const mergeStatus = document.getElementById('merge-status');

      let currentDiffs = [];
      let currentChecklist = [];
      let currentSignoff = null;
      let currentSummary = null;
      let selectedFile = null;
      let currentReviewItemId = null;

      // ── Helpers ────────────────────────────────────────────
      function escapeHtml(str) {
        const d = document.createElement('div');
        d.appendChild(document.createTextNode(str));
        return d.innerHTML;
      }

      // ── Render file list ───────────────────────────────────
      function renderFileList() {
        if (!fileListEl) return;
        if (currentDiffs.length === 0) {
          fileListEl.innerHTML = '';
          return;
        }
        const frag = document.createDocumentFragment();
        for (const diff of currentDiffs) {
          const entry = document.createElement('div');
          entry.className = 'file-entry' + (selectedFile === diff.filePath ? ' active' : '');

          const icon = document.createElement('span');
          icon.className = 'change-icon';
          icon.textContent = diff.isBinary ? '📦' : (diff.hunks.length === 0 ? '📄' : '✏️');
          entry.appendChild(icon);

          const name = document.createElement('span');
          name.className = 'file-name';
          name.textContent = diff.filePath;
          name.title = diff.filePath;
          entry.appendChild(name);

          if (diff.isBinary) {
            const badge = document.createElement('span');
            badge.className = 'binary-badge';
            badge.textContent = 'binary';
            entry.appendChild(badge);
          }

          entry.addEventListener('click', function() {
            selectedFile = diff.filePath;
            renderFileList();
            renderDiff(diff);
            vscode.postMessage({ type: 'selectFile', filePath: diff.filePath });
          });

          frag.appendChild(entry);
        }
        fileListEl.innerHTML = '';
        fileListEl.appendChild(frag);
      }

      // ── Render diff ────────────────────────────────────────
      function renderDiff(diff) {class="diff-notice
        if (!diffArea) return;
        if (diff.isBinary) {
          diffArea.innerHTML = '<div class="diff-notice">Binary file — cannot display diff</div>';
          return;
        }
        const frag = document.createDocumentFragment();

        const header = document.createElement('div');
        header.className = 'diff-file-header';
        header.textContent = diff.filePath;
        frag.appendChild(header);

        for (const hunk of diff.hunks) {
          const hunkEl = document.createElement('div');
          hunkEl.className = 'diff-hunk';

          const hunkHeader = document.createElement('div');
          hunkHeader.className = 'hunk-header';
          hunkHeader.textContent = '@@ -' + hunk.oldStart + ',' + hunk.oldLines +
            ' +' + hunk.newStart + ',' + hunk.newLines + ' @@';
          hunkEl.appendChild(hunkHeader);

          const lines = hunk.content.split('\\n');
          let oldLine = hunk.oldStart;
          let newLine = hunk.newStart;
          for (const line of lines) {
            const lineEl = document.createElement('div');
            lineEl.className = 'diff-line';

            const numEl = document.createElement('span');
            numEl.className = 'line-num';
            const contentEl = document.createElement('span');
            contentEl.className = 'line-content';
            contentEl.textContent = line.substring(1);

            if (line.startsWith('+')) {
              lineEl.classList.add('added');
              numEl.textContent = String(newLine++);
            } else if (line.startsWith('-')) {
              lineEl.classList.add('deleted');
              numEl.textContent = String(oldLine++);
            } else {
              lineEl.classList.add('context');
              numEl.textContent = String(oldLine++);
              newLine++;
            }

            lineEl.appendChild(numEl);
            lineEl.appendChild(contentEl);
            hunkEl.appendChild(lineEl);
          }

          frag.appendChild(hunkEl);
        }

        diffArea.innerHTML = '';
        diffArea.appendChild(frag);
      }

      // ── Render checklist ───────────────────────────────────
      function renderChecklist() {class="checklist-empty
        if (!checklistItems) return;
        if (currentChecklist.length === 0) {
          checklistItems.innerHTML = '<div class="checklist-empty">No checklist items</div>';
          return;
        }
        const frag = document.createDocumentFragment();
        for (const item of currentChecklist) {
          const row = document.createElement('div');
          row.className = 'checklist-item' + (item.checked ? ' checked' : '');

          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.checked = item.checked;
          cb.addEventListener('change', function() {
            if (currentReviewItemId) {
              vscode.postMessage({
                type: 'toggleChecklistItem',
                reviewItemId: currentReviewItemId,
                checklistItemId: item.id,
                checkedBy: 'user'
              });
            }
          });
          row.appendChild(cb);

          const label = document.createElement('span');
          label.className = 'check-label';
          label.textContent = item.description;
          row.appendChild(label);

          const source = document.createElement('span');
          source.className = 'check-source';
          source.textContent = item.source;
          row.appendChild(source);

          frag.appendChild(row);
        }
        checklistItems.innerHTML = '';
        checklistItems.appendChild(frag);
      }

      // ── Render sign-off state ──────────────────────────────
      function renderSignoff() {
        if (currentSignoff) {
          const specSel = document.getElementById('verdict-spec');
          const testsSel = document.getElementById('verdict-tests');
          const secSel = document.getElementById('verdict-security');
          const archCb = document.getElementById('arch-acknowledged');
          const reviewerInput = document.getElementById('reviewer-input');
          const commentsInput = document.getElementById('comments-input');

          if (specSel) specSel.value = currentSignoff.specSatisfied || '';
          if (testsSel) testsSel.value = currentSignoff.testsAdequate || '';
          if (secSel) secSel.value = currentSignoff.securityReviewed || '';
          if (archCb) archCb.checked = currentSignoff.architectureImpactAcknowledged;
          if (reviewerInput) reviewerInput.value = currentSignoff.reviewer || '';
          if (commentsInput) commentsInput.value = currentSignoff.comments || '';
        }
        updateSignoffButton();
      }

      function updateSignoffButton() {
        const btn = document.getElementById('signoff-btn');
        const specSel = document.getElementById('verdict-spec');
        const testsSel = document.getElementById('verdict-tests');
        const secSel = document.getElementById('verdict-security');
        const reviewerInput = document.getElementById('reviewer-input');

        if (!btn || !specSel || !testsSel || !secSel || !reviewerInput) return;

        const hasVerdicts = specSel.value && testsSel.value && secSel.value;
        const hasReviewer = reviewerInput.value.trim().length > 0;
        btn.disabled = !(hasVerdicts && hasReviewer);
      }

      // ── Render summary ─────────────────────────────────────
      function renderSummary() {
        if (!currentSummary) return;
        const filesEl = document.getElementById('stat-files');
        const signedEl = document.getElementById('stat-signed');
        const pendingEl = document.getElementById('stat-pending');
        const mergeEl = document.getElementById('stat-merge');
        const secEl = document.getElementById('stat-security');

        if (filesEl) filesEl.textContent = String(currentSummary.totalItems);
        if (signedEl) signedEl.textContent = String(currentSummary.signedOff);
        if (pendingEl) pendingEl.textContent = String(currentSummary.pending);
        if (mergeEl) {
          mergeEl.textContent = currentSummary.readyToMerge ? 'Ready' : 'Not Ready';
          mergeEl.className = 'value' + (currentSummary.readyToMerge ? '' : '');
          const container = document.getElementById('stat-merge-container');
          if (container) container.className = 'summary-stat' + (currentSummary.readyToMerge ? ' ready' : '');
        }
        if (secEl) {
          secEl.textContent = currentSummary.hasSecurityConcerns ? 'Concerns' : 'Clear';
          const container = document.getElementById('stat-security-container');
          if (container) container.className = 'summary-stat' + (currentSummary.hasSecurityConcerns ? ' concerns' : '');
        }
        if (mergeStatus) {
          if (currentSummary.readyToMerge) {
            mergeStatus.textContent = '✅ Ready to merge';
            mergeStatus.className = 'merge-status ready';
          } else {
            mergeStatus.textContent = currentSummary.pending + ' item(s) pending';
            mergeStatus.className = 'merge-status not-ready';
          }
        }
      }

      // ── Show/hide empty state ──────────────────────────────
      function toggleEmpty(show) {
        if (emptyState) emptyState.style.display = show ? 'flex' : 'none';
      }

      // ── Message handling ───────────────────────────────────
      window.addEventListener('message', function(e) {
        const msg = e.data;
        if (!msg || !msg.type) return;

        switch (msg.type) {
          case 'reviewState':
            currentDiffs = msg.diffs || [];
            currentSummary = msg.summary || null;
            currentChecklist = msg.checklist || [];
            currentSignoff = msg.signoff || null;
            toggleEmpty(currentDiffs.length === 0);
            renderFileList();
            renderChecklist();
            renderSignoff();
            renderSummary();
            if (currentDiffs.length > 0 && !selectedFile) {
              selectedFile = currentDiffs[0].filePath;
              renderFileList();
              renderDiff(currentDiffs[0]);
            }
            break;

          case 'diffLoaded': {
            const exists = currentDiffs.some(function(d) { return d.filePath === msg.diff.filePath; });
            if (!exists) currentDiffs.push(msg.diff);
            toggleEmpty(false);
            renderFileList();
            selectedFile = msg.diff.filePath;
            renderFileList();
            renderDiff(msg.diff);
            break;
          }

          case 'checklistUpdated':
            currentChecklist = msg.checklist || [];
            renderChecklist();
            break;

          case 'signoffUpdated':
            currentSignoff = msg.signoff;
            renderSignoff();
            break;
class="diff-notice
          case 'loading':
            toggleEmpty(false);
            if (diffArea) diffArea.innerHTML = '<div class="diff-notice">Loading diff…</div>';
            break;

          case 'cleared':
            currentDiffs = [];
            currentChecklist = [];
            currentSignoff = null;
            currentSummary = null;
            selectedFile = null;
            toggleEmpty(true);
            renderFileList();
            renderChecklist();
            renderSummary();
            break;
        }
      });

      // ── Button handlers ────────────────────────────────────
      document.getElementById('load-diff-btn')?.addEventListener('click', function() {
        vscode.postMessage({ type: 'loadDiff' });
      });
      document.getElementById('empty-load-btn')?.addEventListener('click', function() {
        vscode.postMessage({ type: 'loadDiff' });
      });
      document.getElementById('clear-btn')?.addEventListener('click', function() {
        vscode.postMessage({ type: 'requestClear' });
      });

      addChecklistBtn?.addEventListener('click', function() {
        const desc = addChecklistInput?.value?.trim();
        if (desc && currentReviewItemId) {
          vscode.postMessage({
            type: 'addChecklistItem',
            reviewItemId: currentReviewItemId,
            description: desc,
            source: 'manual'
          });
          if (addChecklistInput) addChecklistInput.value = '';
        }
      });

      document.getElementById('signoff-btn')?.addEventListener('click', function() {
        if (!currentReviewItemId) return;
        const specSel = document.getElementById('verdict-spec');
        const testsSel = document.getElementById('verdict-tests');
        const secSel = document.getElementById('verdict-security');
        const archCb = document.getElementById('arch-acknowledged');
        const reviewerInput = document.getElementById('reviewer-input');
        const commentsInput = document.getElementById('comments-input');

        vscode.postMessage({
          type: 'signOff',
          reviewItemId: currentReviewItemId,
          signoff: {
            specSatisfied: specSel?.value || '',
            testsAdequate: testsSel?.value || '',
            securityReviewed: secSel?.value || '',
            architectureImpactAcknowledged: archCb?.checked || false,
            readyToMerge: specSel?.value !== 'no' && secSel?.value !== 'no',
            reviewer: reviewerInput?.value?.trim() || '',
            signedOffAt: new Date().toISOString(),
            comments: commentsInput?.value?.trim() || undefined
          }
        });
      });

      // Sign-off form change handlers
      ['verdict-spec', 'verdict-tests', 'verdict-security', 'reviewer-input'].forEach(function(id) {
        document.getElementById(id)?.addEventListener('input', updateSignoffButton);
        document.getElementById(id)?.addEventListener('change', updateSignoffButton);
      });

      // Section toggle
      document.querySelectorAll('.panel-section-header').forEach(function(header) {
        header.addEventListener('click', function() {
          const section = header.parentElement;
          if (section) section.classList.toggle('collapsed');
          const toggle = header.querySelector('.toggle');
          if (toggle) toggle.textContent = section?.classList.contains('collapsed') ? '▶' : '▼';
        });
      });

      // ── Ready ──────────────────────────────────────────────
      vscode.postMessage({ type: 'ready' });
    })();
  </script>
</body>
</html>`;
}
