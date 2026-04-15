// ---------------------------------------------------------------------------
// Agent Log Webview HTML Generator
// ---------------------------------------------------------------------------
// Generates the HTML for the agent log panel (Live Console — Action Trace).
// Renders: live-updating log entries with kind icons, timestamps,
// affected file links, filter-by-kind dropdown, and task selector.
// ---------------------------------------------------------------------------

/**
 * Generate the HTML document for the agent log webview.
 *
 * @param nonce - Per-session random nonce. Must be alphanumeric/base64.
 */
export function getAgentLogWebviewHtml(nonce: string): string {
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
  <title>Agent Log</title>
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
      --mono: var(--vscode-editor-font-family, 'Consolas', monospace);
      --error-fg: var(--vscode-inputValidation-errorForeground, #f48771);
      --warning-fg: var(--vscode-inputValidation-warningForeground, #cca700);
      --success-fg: var(--vscode-testing-iconPassed, #73c991);
    }

    * { box-sizing: border-box; }

    body {
      background: var(--bg);
      color: var(--fg);
      font-family: var(--font);
      font-size: 13px;
      margin: 0;
      padding: 0;
    }

    #root { display: flex; flex-direction: column; height: 100vh; }

    /* ── Toolbar ────────────────────────────────────────────── */
    #toolbar {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 12px;
      background: var(--section-bg);
      border-bottom: 1px solid var(--border);
      flex-shrink: 0;
    }

    #toolbar h2 {
      font-size: 12px; font-weight: 600; margin: 0; flex: 1;
    }

    #task-title-label {
      font-size: 11px; opacity: 0.7; margin-left: 8px;
    }

    select {
      background: var(--input-bg);
      color: var(--input-fg);
      border: 1px solid var(--border);
      font-family: var(--font);
      font-size: 11px;
      padding: 2px 6px;
      border-radius: 2px;
    }

    button {
      background: var(--btn-bg); color: var(--btn-fg); border: none;
      padding: 3px 8px; font-size: 11px; font-family: var(--font);
      border-radius: 2px; cursor: pointer; white-space: nowrap;
    }
    button:hover { background: var(--btn-hover); }
    button.secondary {
      background: transparent; border: 1px solid var(--border); color: var(--fg);
    }
    button.secondary:hover { background: var(--section-bg); }

    /* ── Log entries ────────────────────────────────────────── */
    #log-container {
      flex: 1; overflow-y: auto; padding: 8px 12px;
      font-family: var(--mono);
      font-size: 12px;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .log-entry {
      display: flex;
      gap: 8px;
      padding: 2px 4px;
      border-radius: 2px;
      line-height: 1.5;
    }
    .log-entry:hover { background: var(--section-bg); }

    .log-time {
      color: var(--fg); opacity: 0.5;
      white-space: nowrap;
      min-width: 80px;
    }

    .log-icon { min-width: 20px; text-align: center; }

    .log-message { flex: 1; word-break: break-word; }

    .log-files {
      font-size: 11px; opacity: 0.6;
    }
    .log-files .file-link {
      cursor: pointer; text-decoration: underline;
      color: var(--fg); opacity: 0.8;
    }
    .log-files .file-link:hover { opacity: 1; }

    /* Kind coloring */
    .log-entry.error .log-message { color: var(--error-fg); }
    .log-entry.human-intervention .log-message { color: var(--warning-fg); }
    .log-entry.security-check .log-message { color: #dcdcaa; }

    .empty-state {
      text-align: center; padding: 32px; opacity: 0.5;
      font-family: var(--font);
    }

    #entry-count {
      font-size: 10px; opacity: 0.5; padding: 4px 12px;
      border-top: 1px solid var(--border);
      text-align: right;
    }
  </style>
</head>
<body>
  <div id="root">
    <div id="toolbar">
      <h2>Agent Log</h2>
      <span id="task-title-label"></span>
      <select id="kind-filter">
        <option value="all" selected>All</option>
        <option value="info">Info</option>
        <option value="action">Action</option>
        <option value="file-edit">File Edit</option>
        <option value="file-create">File Create</option>
        <option value="test-run">Test Run</option>
        <option value="security-check">Security</option>
        <option value="error">Error</option>
        <option value="human-intervention">Human</option>
      </select>
      <button class="secondary" id="clear-btn">Clear</button>
    </div>

    <div id="log-container">
      <div class="empty-state" id="empty-state">No log entries</div>
    </div>

    <div id="entry-count">0 entries</div>
  </div>

  <script nonce="${nonce}">
    (function() {
      const vscode = acquireVsCodeApi();

      const logContainer = document.getElementById('log-container');
      const emptyState = document.getElementById('empty-state');
      const entryCount = document.getElementById('entry-count');
      const kindFilter = document.getElementById('kind-filter');
      const clearBtn = document.getElementById('clear-btn');
      const taskTitleLabel = document.getElementById('task-title-label');

      let allEntries = [];
      let currentFilter = 'all';

      const KIND_ICONS = {
        'info': 'ℹ️',
        'action': '⚡',
        'file-edit': '✏️',
        'file-create': '📄',
        'test-run': '🧪',
        'security-check': '🔐',
        'error': '❌',
        'human-intervention': '👤',
      };

      function formatTime(iso) {
        try {
          const d = new Date(iso);
          return d.toLocaleTimeString(undefined, { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
        } catch { return ''; }
      }

      function renderEntry(entry) {
        const el = document.createElement('div');
        el.className = 'log-entry ' + entry.kind;

        const time = document.createElement('span');
        time.className = 'log-time';
        time.textContent = formatTime(entry.timestamp);
        el.appendChild(time);

        const icon = document.createElement('span');
        icon.className = 'log-icon';
        icon.textContent = KIND_ICONS[entry.kind] || '•';
        el.appendChild(icon);

        const msg = document.createElement('span');
        msg.className = 'log-message';
        msg.textContent = entry.message;
        if (entry.detail) {
          msg.title = entry.detail;
        }
        el.appendChild(msg);

        if (entry.affectedFiles && entry.affectedFiles.length > 0) {
          const files = document.createElement('span');
          files.className = 'log-files';
          for (const f of entry.affectedFiles) {
            const link = document.createElement('span');
            link.className = 'file-link';
            link.textContent = f;
            link.addEventListener('click', (e) => {
              e.stopPropagation();
              vscode.postMessage({ type: 'openFile', filePath: f });
            });
            files.appendChild(link);
            files.appendChild(document.createTextNode(' '));
          }
          el.appendChild(files);
        }

        return el;
      }

      function renderAll() {
        logContainer.innerHTML = '';
        const filtered = currentFilter === 'all'
          ? allEntries
          : allEntries.filter(e => e.kind === currentFilter);

        if (filtered.length === 0) {
          logContainer.appendChild(emptyState);
          emptyState.style.display = 'block';
        } else {
          emptyState.style.display = 'none';
          for (const entry of filtered) {
            logContainer.appendChild(renderEntry(entry));
          }
        }
        entryCount.textContent = filtered.length + ' entries';
        logContainer.scrollTop = logContainer.scrollHeight;
      }

      kindFilter.addEventListener('change', () => {
        currentFilter = kindFilter.value;
        vscode.postMessage({ type: 'filterByKind', kind: currentFilter });
        renderAll();
      });

      clearBtn.addEventListener('click', () => {
        vscode.postMessage({ type: 'clearLog' });
      });

      window.addEventListener('message', (event) => {
        const msg = event.data;
        if (!msg || !msg.type) return;

        switch (msg.type) {
          case 'logState':
            allEntries = msg.entries || [];
            if (msg.taskTitle) {
              taskTitleLabel.textContent = '— ' + msg.taskTitle;
            }
            renderAll();
            break;
          case 'logEntry':
            allEntries.push(msg.entry);
            renderAll();
            break;
          case 'logCleared':
            allEntries = [];
            taskTitleLabel.textContent = '';
            renderAll();
            break;
          case 'taskSwitched':
            taskTitleLabel.textContent = '— ' + msg.taskTitle;
            break;
        }
      });

      vscode.postMessage({ type: 'ready' });
    })();
  </script>
</body>
</html>`;
}
