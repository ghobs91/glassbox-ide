// ---------------------------------------------------------------------------
// Review Detail Webview HTML Generator
// ---------------------------------------------------------------------------
// Generates the HTML for the Review Item Detail panel. Renders: file diff
// hunks, checklist per-item, security delta findings, architecture change
// summary, affected tests, open questions, and per-item sign-off controls.
// ---------------------------------------------------------------------------

/**
 * Generate the HTML document for the review item detail webview.
 *
 * @param nonce - Per-session random nonce. Must be alphanumeric/base64.
 */
export function getReviewDetailWebviewHtml(nonce: string): string {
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
  <title>Review Item Detail</title>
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
      --section-bg: var(--vscode-sideBarSectionHeader-background, #2d2d2d);
      --font: var(--vscode-font-family, 'Segoe UI', system-ui, sans-serif);
      --added-bg: rgba(35, 134, 54, 0.2);
      --added-fg: #73c991;
      --deleted-bg: rgba(206, 65, 58, 0.2);
      --deleted-fg: #f48771;
      --warning-fg: #cca700;
      --error-fg: #f48771;
      --success-fg: #73c991;
    }
    * { box-sizing: border-box; }
    body {
      background: var(--bg); color: var(--fg);
      font-family: var(--font); font-size: 13px;
      margin: 0; padding: 0;
    }
    #root { display: flex; flex-direction: column; height: 100vh; overflow-y: auto; }

    /* ── Header ───────────────────────────────────────────── */
    #header {
      display: flex; align-items: center; gap: 10px;
      padding: 10px 16px; background: var(--section-bg);
      border-bottom: 1px solid var(--border); flex-shrink: 0;
    }
    #header h1 { font-size: 14px; font-weight: 600; margin: 0; flex: 1; }
    .change-badge {
      font-size: 11px; padding: 2px 8px; border-radius: 10px; font-weight: 600;
    }
    .change-badge.added { background: rgba(35, 134, 54, 0.3); color: var(--added-fg); }
    .change-badge.modified { background: rgba(220, 220, 170, 0.2); color: #dcdcaa; }
    .change-badge.deleted { background: rgba(206, 65, 58, 0.3); color: var(--deleted-fg); }

    /* ── Metadata grid ────────────────────────────────────── */
    .meta-grid {
      display: grid; grid-template-columns: 120px 1fr;
      gap: 4px 12px; padding: 12px 16px; font-size: 12px;
    }
    .meta-label { opacity: 0.6; }
    .meta-value a { color: var(--btn-bg); text-decoration: none; cursor: pointer; }
    .meta-value a:hover { text-decoration: underline; }

    /* ── Collapsible sections ─────────────────────────────── */
    .section {
      border-bottom: 1px solid var(--border);
    }
    .section-header {
      padding: 8px 16px; background: var(--section-bg);
      font-weight: 600; font-size: 12px; cursor: pointer;
      display: flex; justify-content: space-between; align-items: center;
    }
    .section-header .toggle { font-size: 10px; opacity: 0.6; }
    .section-body { padding: 8px 16px; }
    .section.collapsed .section-body { display: none; }

    /* ── Diff hunks ───────────────────────────────────────── */
    .hunk { margin-bottom: 8px; border: 1px solid var(--border); border-radius: 3px; }
    .hunk-header {
      padding: 2px 12px; font-size: 11px; opacity: 0.6;
      background: var(--section-bg); font-family: monospace;
    }
    .diff-line {
      padding: 0 12px; white-space: pre-wrap; word-break: break-all;
      font-family: 'Cascadia Code', 'Fira Code', 'Consolas', monospace;
      font-size: 12px; line-height: 1.6; display: flex;
    }
    .diff-line .line-num {
      display: inline-block; width: 36px; text-align: right;
      padding-right: 8px; opacity: 0.4; flex-shrink: 0; user-select: none;
    }
    .diff-line .line-content { flex: 1; }
    .diff-line.added { background: var(--added-bg); }
    .diff-line.added .line-content { color: var(--added-fg); }
    .diff-line.deleted { background: var(--deleted-bg); }
    .diff-line.deleted .line-content { color: var(--deleted-fg); }
    .diff-line.context { opacity: 0.7; }

    /* ── Checklist ────────────────────────────────────────── */
    .checklist-item {
      display: flex; align-items: flex-start; gap: 6px;
      padding: 4px 0; font-size: 12px;
    }
    .checklist-item input[type="checkbox"] { margin-top: 2px; cursor: pointer; }
    .checklist-item .check-label { flex: 1; }
    .checklist-item .check-source { font-size: 10px; opacity: 0.5; text-transform: uppercase; }
    .checklist-item.checked .check-label { text-decoration: line-through; opacity: 0.5; }
    #add-check-row { display: flex; gap: 4px; margin-top: 6px; }
    #add-check-input {
      flex: 1; background: var(--input-bg); color: var(--input-fg);
      border: 1px solid var(--border); padding: 3px 6px; font-size: 12px;
    }
    .small-btn {
      background: var(--btn-bg); color: var(--btn-fg); border: none;
      padding: 3px 8px; cursor: pointer; font-size: 12px; border-radius: 3px;
    }
    .small-btn:hover { background: var(--btn-hover); }

    /* ── Security delta ───────────────────────────────────── */
    .finding-card {
      padding: 8px; margin-bottom: 6px; border: 1px solid var(--border);
      border-radius: 3px; font-size: 12px; cursor: pointer;
    }
    .finding-card:hover { background: var(--input-bg); }
    .finding-card .finding-severity { font-weight: 600; margin-right: 6px; }
    .finding-card .finding-severity.critical, .finding-card .finding-severity.high { color: var(--error-fg); }
    .finding-card .finding-severity.medium { color: var(--warning-fg); }
    .finding-card .finding-severity.low, .finding-card .finding-severity.info { color: var(--success-fg); }
    .finding-card .finding-cat { opacity: 0.6; }

    /* ── Lists ────────────────────────────────────────────── */
    .item-list { list-style: none; padding: 0; margin: 0; }
    .item-list li {
      padding: 3px 0; font-size: 12px; border-bottom: 1px solid var(--border);
    }
    .item-list li:last-child { border-bottom: none; }
    .item-list a { color: var(--btn-bg); text-decoration: none; cursor: pointer; }
    .item-list a:hover { text-decoration: underline; }
    .question-item { padding: 4px 0; font-size: 12px; }
    .question-item::before { content: '❓ '; }

    /* ── Sign-off summary ─────────────────────────────────── */
    .signoff-grid {
      display: grid; grid-template-columns: 140px 1fr;
      gap: 4px 12px; font-size: 12px;
    }
    .signoff-label { opacity: 0.6; }
    .signoff-value.yes { color: var(--success-fg); }
    .signoff-value.partial { color: var(--warning-fg); }
    .signoff-value.no { color: var(--error-fg); }

    /* ── Action bar ───────────────────────────────────────── */
    #action-bar {
      display: flex; gap: 8px; padding: 10px 16px;
      border-top: 1px solid var(--border); flex-shrink: 0;
    }
    .action-btn {
      background: var(--btn-bg); color: var(--btn-fg); border: none;
      padding: 5px 12px; cursor: pointer; font-size: 12px; border-radius: 3px;
    }
    .action-btn:hover { background: var(--btn-hover); }

    /* ── Empty state ──────────────────────────────────────── */
    #empty-state {
      display: flex; flex-direction: column; align-items: center;
      justify-content: center; height: 100%; gap: 12px; opacity: 0.6;
    }
    #empty-state .icon { font-size: 48px; }
    #empty-state .message { font-size: 14px; }
  </style>
</head>
<body>
  <div id="root">
    <div id="empty-state">
      <div class="icon">📋</div>
      <div class="message">Select a review item to view details</div>
    </div>
    <div id="content" style="display:none;">
      <div id="header">
        <h1 id="file-title"></h1>
        <span class="change-badge" id="change-badge"></span>
      </div>
      <div class="meta-grid" id="meta-grid"></div>

      <div class="section" id="diff-section">
        <div class="section-header" data-section="diff">Diff Hunks <span class="toggle">▼</span></div>
        <div class="section-body" id="diff-body"></div>
      </div>

      <div class="section" id="checklist-section">
        <div class="section-header" data-section="checklist">Checklist <span class="toggle">▼</span></div>
        <div class="section-body">
          <div id="checklist-body"></div>
          <div id="add-check-row">
            <input type="text" id="add-check-input" placeholder="Add checklist item…">
            <button class="small-btn" id="add-check-btn">+</button>
          </div>
        </div>
      </div>

      <div class="section" id="security-section">
        <div class="section-header" data-section="security">Security Delta <span class="toggle">▼</span></div>
        <div class="section-body" id="security-body"></div>
      </div>

      <div class="section" id="tests-section">
        <div class="section-header" data-section="tests">Affected Tests <span class="toggle">▼</span></div>
        <div class="section-body" id="tests-body"></div>
      </div>

      <div class="section" id="questions-section">
        <div class="section-header" data-section="questions">Open Questions <span class="toggle">▼</span></div>
        <div class="section-body" id="questions-body"></div>
      </div>

      <div class="section" id="signoff-section" style="display:none;">
        <div class="section-header" data-section="signoff">Sign-off <span class="toggle">▼</span></div>
        <div class="section-body" id="signoff-body"></div>
      </div>

      <div id="action-bar">
        <button class="action-btn" id="btn-open-file">Open File</button>
        <button class="action-btn" id="btn-open-spec" style="display:none;">Open Spec</button>
      </div>
    </div>
  </div>
  <script nonce="${nonce}">
    (function() {
      const vscode = acquireVsCodeApi();

      const emptyState = document.getElementById('empty-state');
      const content = document.getElementById('content');

      let currentItem = null;

      function escapeHtml(str) {
        const d = document.createElement('div');
        d.appendChild(document.createTextNode(str));
        return d.innerHTML;
      }

      function escapeAttr(str) {
        return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      }

      function showContent(show) {
        if (emptyState) emptyState.style.display = show ? 'none' : 'flex';
        if (content) content.style.display = show ? 'flex' : 'none';
        if (content) content.style.flexDirection = 'column';
        if (content) content.style.height = '100%';
      }

      // ── Render item ────────────────────────────────────────
      function renderItem(item) {
        currentItem = item;
        showContent(true);

        // Header
        const titleEl = document.getElementById('file-title');
        if (titleEl) titleEl.textContent = item.filePath;
        const badge = document.getElementById('change-badge');
        if (badge) {
          badge.textContent = item.changeType;
          badge.className = 'change-badge ' + item.changeType;
        }

        // Metadata
        const metaGrid = document.getElementById('meta-grid');
        if (metaGrid) {
          let html = '';
          html += '<span class="meta-label">File</span><span class="meta-value"><a data-action="open-file">' + escapeHtml(item.filePath) + '</a></span>';
          html += '<span class="meta-label">Change Type</span><span class="meta-value">' + escapeHtml(item.changeType) + '</span>';
          if (item.linkedSpec) {
            html += '<span class="meta-label">Linked Spec</span><span class="meta-value"><a data-action="open-spec" data-spec="' + escapeAttr(item.linkedSpec) + '">' + escapeHtml(item.linkedSpec) + '</a></span>';
          }
          if (item.architectureChangeSummary) {
            html += '<span class="meta-label">Architecture</span><span class="meta-value">' + escapeHtml(item.architectureChangeSummary) + '</span>';
          }
          metaGrid.innerHTML = html;
        }

        renderHunks(item.hunks || []);
        renderChecklist(item.checklist || []);
        renderSecurityDelta(item.securityDelta || []);
        renderTests(item.testsAffected || []);
        renderQuestions(item.openQuestions || []);
        renderSignoff(item.signoff);

        // Spec button
        const specBtn = document.getElementById('btn-open-spec');
        if (specBtn) specBtn.style.display = item.linkedSpec ? 'inline-block' : 'none';
      }

      function renderHunks(hunks) {
        const body = document.getElementById('diff-body');
        if (!body) return;
        if (hunks.length === 0) {
          body.innerHTML = '<div style="opacity:0.5;">No diff hunks</div>';
          return;
        }
        const frag = document.createDocumentFragment();
        for (const hunk of hunks) {
          const hunkEl = document.createElement('div');
          hunkEl.className = 'hunk';

          const hdr = document.createElement('div');
          hdr.className = 'hunk-header';
          hdr.textContent = '@@ -' + hunk.oldStart + ',' + hunk.oldLines +
            ' +' + hunk.newStart + ',' + hunk.newLines + ' @@';
          hunkEl.appendChild(hdr);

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
        body.innerHTML = '';
        body.appendChild(frag);
      }

      function renderChecklist(checklist) {
        const body = document.getElementById('checklist-body');
        if (!body) return;
        if (checklist.length === 0) {
          body.innerHTML = '<div style="opacity:0.5;">No checklist items</div>';
          return;
        }
        const frag = document.createDocumentFragment();
        for (const item of checklist) {
          const row = document.createElement('div');
          row.className = 'checklist-item' + (item.checked ? ' checked' : '');

          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.checked = item.checked;
          cb.addEventListener('change', function() {
            if (currentItem) {
              vscode.postMessage({
                type: 'toggleChecklistItem',
                reviewItemId: currentItem.id,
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

          const src = document.createElement('span');
          src.className = 'check-source';
          src.textContent = item.source;
          row.appendChild(src);

          frag.appendChild(row);
        }
        body.innerHTML = '';
        body.appendChild(frag);
      }

      function renderSecurityDelta(findings) {
        const body = document.getElementById('security-body');
        const section = document.getElementById('security-section');
        if (!body || !section) return;
        if (findings.length === 0) {
          body.innerHTML = '<div style="opacity:0.5;">No security findings</div>';
          return;
        }
        const frag = document.createDocumentFragment();
        for (const f of findings) {
          const card = document.createElement('div');
          card.className = 'finding-card';
          card.addEventListener('click', function() {
            vscode.postMessage({ type: 'openFinding', findingId: f.id });
          });

          const severity = document.createElement('span');
          severity.className = 'finding-severity ' + (f.severity || '').toLowerCase();
          severity.textContent = (f.severity || 'unknown').toUpperCase();
          card.appendChild(severity);

          const cat = document.createElement('span');
          cat.className = 'finding-cat';
          cat.textContent = f.category || f.description || f.id;
          card.appendChild(cat);

          frag.appendChild(card);
        }
        body.innerHTML = '';
        body.appendChild(frag);
      }

      function renderTests(tests) {
        const body = document.getElementById('tests-body');
        if (!body) return;
        if (tests.length === 0) {
          body.innerHTML = '<div style="opacity:0.5;">No affected tests</div>';
          return;
        }
        const list = document.createElement('ul');
        list.className = 'item-list';
        for (const t of tests) {
          const li = document.createElement('li');
          const a = document.createElement('a');
          a.textContent = t;
          a.addEventListener('click', function() {
            vscode.postMessage({ type: 'openFile', filePath: t });
          });
          li.appendChild(a);
          list.appendChild(li);
        }
        body.innerHTML = '';
        body.appendChild(list);
      }

      function renderQuestions(questions) {
        const body = document.getElementById('questions-body');
        if (!body) return;
        if (questions.length === 0) {
          body.innerHTML = '<div style="opacity:0.5;">No open questions</div>';
          return;
        }
        const frag = document.createDocumentFragment();
        for (const q of questions) {
          const div = document.createElement('div');
          div.className = 'question-item';
          div.textContent = q;
          frag.appendChild(div);
        }
        body.innerHTML = '';
        body.appendChild(frag);
      }

      function renderSignoff(signoff) {
        const section = document.getElementById('signoff-section');
        const body = document.getElementById('signoff-body');
        if (!section || !body) return;
        if (!signoff) {
          section.style.display = 'none';
          return;
        }
        section.style.display = '';
        let html = '<div class="signoff-grid">';
        html += '<span class="signoff-label">Spec Satisfied</span><span class="signoff-value ' + signoff.specSatisfied + '">' + escapeHtml(signoff.specSatisfied) + '</span>';
        html += '<span class="signoff-label">Tests Adequate</span><span class="signoff-value ' + signoff.testsAdequate + '">' + escapeHtml(signoff.testsAdequate) + '</span>';
        html += '<span class="signoff-label">Security Reviewed</span><span class="signoff-value ' + signoff.securityReviewed + '">' + escapeHtml(signoff.securityReviewed) + '</span>';
        html += '<span class="signoff-label">Arch Impact</span><span class="signoff-value">' + (signoff.architectureImpactAcknowledged ? '✅' : '❌') + '</span>';
        html += '<span class="signoff-label">Reviewer</span><span class="signoff-value">' + escapeHtml(signoff.reviewer || '') + '</span>';
        html += '<span class="signoff-label">Signed At</span><span class="signoff-value">' + escapeHtml(signoff.signedOffAt || '') + '</span>';
        html += '<span class="signoff-label">Ready to Merge</span><span class="signoff-value ' + (signoff.readyToMerge ? 'yes' : 'no') + '">' + (signoff.readyToMerge ? 'Yes' : 'No') + '</span>';
        if (signoff.comments) {
          html += '<span class="signoff-label">Comments</span><span class="signoff-value">' + escapeHtml(signoff.comments) + '</span>';
        }
        html += '</div>';
        body.innerHTML = html;
      }

      // ── Message handling ───────────────────────────────────
      window.addEventListener('message', function(e) {
        const msg = e.data;
        if (!msg || !msg.type) return;

        switch (msg.type) {
          case 'loadItem':
            renderItem(msg);
            break;
          case 'checklistUpdated':
            if (currentItem) {
              currentItem.checklist = msg.checklist;
              renderChecklist(msg.checklist);
            }
            break;
          case 'signoffUpdated':
            if (currentItem) {
              currentItem.signoff = msg.signoff;
              renderSignoff(msg.signoff);
            }
            break;
          case 'loading':
            showContent(false);
            if (emptyState) {
              emptyState.querySelector('.icon').textContent = '⏳';
              emptyState.querySelector('.message').textContent = 'Loading…';
            }
            break;
          case 'unload':
            currentItem = null;
            showContent(false);
            if (emptyState) {
              emptyState.querySelector('.icon').textContent = '📋';
              emptyState.querySelector('.message').textContent = 'Select a review item to view details';
            }
            break;
        }
      });

      // ── Action handlers ────────────────────────────────────
      document.getElementById('btn-open-file')?.addEventListener('click', function() {
        if (currentItem) {
          vscode.postMessage({ type: 'openFile', filePath: currentItem.filePath });
        }
      });

      document.getElementById('btn-open-spec')?.addEventListener('click', function() {
        if (currentItem?.linkedSpec) {
          vscode.postMessage({ type: 'openSpec', specId: currentItem.linkedSpec });
        }
      });

      document.getElementById('add-check-btn')?.addEventListener('click', function() {
        const input = document.getElementById('add-check-input');
        const desc = input?.value?.trim();
        if (desc && currentItem) {
          vscode.postMessage({
            type: 'addChecklistItem',
            reviewItemId: currentItem.id,
            description: desc,
            source: 'manual'
          });
          if (input) input.value = '';
        }
      });

      // Delegated click handlers for metadata links
      document.getElementById('meta-grid')?.addEventListener('click', function(e) {
        const target = e.target;
        if (target.tagName === 'A') {
          const action = target.getAttribute('data-action');
          if (action === 'open-file' && currentItem) {
            vscode.postMessage({ type: 'openFile', filePath: currentItem.filePath });
          } else if (action === 'open-spec') {
            const specId = target.getAttribute('data-spec');
            if (specId) vscode.postMessage({ type: 'openSpec', specId: specId });
          }
        }
      });

      // Section toggle
      document.querySelectorAll('.section-header').forEach(function(header) {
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
