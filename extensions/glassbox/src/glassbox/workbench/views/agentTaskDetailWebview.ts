// ---------------------------------------------------------------------------
// Agent Task Detail Webview HTML Generator
// ---------------------------------------------------------------------------
// Generates the HTML for the agent task detail editor pane. Renders: task
// metadata, status badge, priority, constraints, expected outputs,
// security checklist, verification checklist with toggle, agent log
// timeline, and action buttons (approve, cancel, interrupt, refresh).
// ---------------------------------------------------------------------------

/**
 * Generate the HTML document for the agent task detail webview.
 *
 * @param nonce - Per-session random nonce. Must be alphanumeric/base64.
 */
export function getAgentTaskDetailWebviewHtml(nonce: string): string {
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
  <title>Agent Task Detail</title>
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
      padding: 8px 16px;
      background: var(--section-bg);
      border-bottom: 1px solid var(--border);
      flex-shrink: 0;
    }

    #toolbar h1 { font-size: 14px; font-weight: 600; margin: 0; flex: 1; }

    .status-badge {
      font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 10px;
      background: var(--badge-bg); color: var(--badge-fg);
      text-transform: uppercase;
    }
    .status-badge.active { background: #1d4b1d; color: var(--success-fg); }
    .status-badge.review { background: #4b3a1d; color: var(--warning-fg); }
    .status-badge.blocked { background: #6b1d1d; color: var(--error-fg); }
    .status-badge.terminal { opacity: 0.5; }

    .priority-badge {
      font-size: 10px; font-weight: 600; text-transform: uppercase;
      padding: 2px 6px; border-radius: 3px;
      background: var(--badge-bg); color: var(--badge-fg);
    }
    .priority-badge.critical { background: #6b1d1d; color: #f48771; }
    .priority-badge.high { background: #6b4b1d; color: var(--warning-fg); }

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
    button.danger { background: #6b1d1d; color: #f48771; }
    button.danger:hover { background: #8b2d2d; }
    button.warning { background: #4b3a1d; color: var(--warning-fg); }
    button.warning:hover { background: #6b5a2d; }

    /* ── Content ────────────────────────────────────────────── */
    #content {
      flex: 1; overflow-y: auto; padding: 16px;
      display: flex; flex-direction: column; gap: 16px;
    }

    .loading-state, .empty-state {
      text-align: center; padding: 32px; opacity: 0.5;
    }

    /* ── Metadata grid ──────────────────────────────────────── */
    .meta-grid {
      display: grid;
      grid-template-columns: 100px 1fr;
      gap: 6px 12px;
      font-size: 12px;
    }
    .meta-label { font-weight: 600; opacity: 0.7; }
    .meta-value { word-break: break-word; }
    .meta-value a {
      color: var(--fg); text-decoration: underline; cursor: pointer;
    }
    .meta-value a:hover { opacity: 0.8; }

    /* ── Section ────────────────────────────────────────────── */
    .section {
      border: 1px solid var(--border);
      border-radius: 4px;
      overflow: hidden;
    }
    .section-header {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 10px;
      background: var(--section-bg);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      user-select: none;
    }
    .section-header .toggle { font-size: 10px; }
    .section-body { padding: 8px 10px; }
    .section-body.collapsed { display: none; }

    /* ── Checklist ──────────────────────────────────────────── */
    .checklist-item {
      display: flex; align-items: center; gap: 6px;
      padding: 3px 0; font-size: 12px;
    }
    .checklist-item .check {
      cursor: pointer; font-size: 14px; min-width: 18px; text-align: center;
    }
    .checklist-item.satisfied { opacity: 0.6; }
    .checklist-item.satisfied .description { text-decoration: line-through; }

    ul.plain {
      list-style: none; padding: 0; margin: 0;
    }
    ul.plain li {
      padding: 2px 0; font-size: 12px;
    }
    ul.plain li::before {
      content: '• '; opacity: 0.5;
    }

    /* ── Agent log timeline ─────────────────────────────────── */
    .log-timeline { font-family: var(--mono); font-size: 11px; }

    .log-line {
      display: flex; gap: 8px; padding: 2px 0; line-height: 1.4;
    }
    .log-line .time { opacity: 0.4; white-space: nowrap; min-width: 70px; }
    .log-line .icon { min-width: 16px; text-align: center; }
    .log-line .msg { flex: 1; word-break: break-word; }
    .log-line.error .msg { color: var(--error-fg); }
    .log-line.human-intervention .msg { color: var(--warning-fg); }

    .file-link {
      cursor: pointer; text-decoration: underline;
      color: var(--fg); opacity: 0.7;
    }
    .file-link:hover { opacity: 1; }

    /* ── Action bar ─────────────────────────────────────────── */
    #action-bar {
      display: flex;
      gap: 8px;
      padding: 8px 16px;
      border-top: 1px solid var(--border);
      background: var(--section-bg);
      flex-shrink: 0;
    }
    /* Avoids inline style CSP violations */
    .verified-meta { font-size: 10px; opacity: 0.5; margin-left: 8px; }
  </style>
</head>
<body>
  <div id="root">
    <div id="toolbar">
      <h1 id="task-title">Agent Task</h1>
      <span id="status-badge" class="status-badge"></span>
      <span id="priority-badge" class="priority-badge"></span>
    </div>

    <div id="content">
      <div class="empty-state" id="empty-state">No task loaded</div>
      <div class="loading-state" id="loading-state" style="display:none">Loading…</div>

      <div id="task-detail" style="display:none">
        <!-- Metadata -->
        <div class="meta-grid">
          <span class="meta-label">Status</span>
          <span class="meta-value" id="meta-status"></span>
          <span class="meta-label">Priority</span>
          <span class="meta-value" id="meta-priority"></span>
          <span class="meta-label">Created By</span>
          <span class="meta-value" id="meta-created-by"></span>
          <span class="meta-label">Created</span>
          <span class="meta-value" id="meta-created-at"></span>
          <span class="meta-label">Completed</span>
          <span class="meta-value" id="meta-completed-at"></span>
          <span class="meta-label">Spec Link</span>
          <span class="meta-value" id="meta-spec-link"></span>
        </div>

        <!-- Description -->
        <div class="section">
          <div class="section-header" data-section="description">
            <span class="toggle">▼</span> Description
          </div>
          <div class="section-body" id="section-description"></div>
        </div>

        <!-- Justification -->
        <div class="section" id="justification-section" style="display:none">
          <div class="section-header" data-section="justification">
            <span class="toggle">▼</span> Justification
          </div>
          <div class="section-body" id="section-justification"></div>
        </div>

        <!-- Constraints -->
        <div class="section">
          <div class="section-header" data-section="constraints">
            <span class="toggle">▼</span> Constraints
          </div>
          <div class="section-body" id="section-constraints">
            <ul class="plain" id="constraints-list"></ul>
          </div>
        </div>

        <!-- Expected Outputs -->
        <div class="section">
          <div class="section-header" data-section="outputs">
            <span class="toggle">▼</span> Expected Outputs
          </div>
          <div class="section-body" id="section-outputs">
            <ul class="plain" id="outputs-list"></ul>
          </div>
        </div>

        <!-- Security Checklist -->
        <div class="section">
          <div class="section-header" data-section="security">
            <span class="toggle">▼</span> Security Checklist
          </div>
          <div class="section-body" id="section-security">
            <ul class="plain" id="security-list"></ul>
          </div>
        </div>

        <!-- Verification Checklist -->
        <div class="section">
          <div class="section-header" data-section="verification">
            <span class="toggle">▼</span> Verification Checklist
          </div>
          <div class="section-body" id="section-verification"></div>
        </div>

        <!-- Agent Log -->
        <div class="section">
          <div class="section-header" data-section="log">
            <span class="toggle">▼</span> Agent Log (<span id="log-count">0</span>)
          </div>
          <div class="section-body" id="section-log">
            <div class="log-timeline" id="log-timeline"></div>
          </div>
        </div>
      </div>
    </div>

    <div id="action-bar">
      <button id="approve-btn" style="display:none">Approve</button>
      <button id="interrupt-btn" class="warning" style="display:none">Interrupt</button>
      <button id="cancel-btn" class="danger" style="display:none">Cancel</button>
      <button id="refresh-btn" class="secondary">Refresh</button>
    </div>
  </div>

  <script nonce="${nonce}">
    (function() {
      const vscode = acquireVsCodeApi();

      const taskTitle = document.getElementById('task-title');
      const statusBadge = document.getElementById('status-badge');
      const priorityBadge = document.getElementById('priority-badge');
      const emptyState = document.getElementById('empty-state');
      const loadingState = document.getElementById('loading-state');
      const taskDetail = document.getElementById('task-detail');
      const approveBtn = document.getElementById('approve-btn');
      const interruptBtn = document.getElementById('interrupt-btn');
      const cancelBtn = document.getElementById('cancel-btn');
      const refreshBtn = document.getElementById('refresh-btn');

      let currentTask = null;

      const TERMINAL_STATUSES = ['closed', 'cancelled', 'merged'];
      const ACTIVE_STATUSES_SET = new Set([
        'queued', 'dispatched', 'analyzing', 'implementing',
        'testing', 'awaiting-review', 'approved', 'blocked'
      ]);

      const KIND_ICONS = {
        'info': 'ℹ️', 'action': '⚡', 'file-edit': '✏️',
        'file-create': '📄', 'test-run': '🧪', 'security-check': '🔐',
        'error': '❌', 'human-intervention': '👤',
      };

      function formatTime(iso) {
        if (!iso) return '—';
        try {
          const d = new Date(iso);
          return d.toLocaleString();
        } catch { return iso; }
      }

      function isActive(status) {
        return ACTIVE_STATUSES_SET.has(status);
      }

      function statusCssClass(status) {
        if (status === 'awaiting-review') return 'review';
        if (status === 'blocked') return 'blocked';
        if (TERMINAL_STATUSES.includes(status)) return 'terminal';
        if (isActive(status)) return 'active';
        return '';
      }

      function renderTask(task) {
        currentTask = task;
        emptyState.style.display = 'none';
        loadingState.style.display = 'none';
        taskDetail.style.display = '';

        taskTitle.textContent = task.title;
        statusBadge.textContent = task.status;
        statusBadge.className = 'status-badge ' + statusCssClass(task.status);
        priorityBadge.textContent = task.priority;
        priorityBadge.className = 'priority-badge ' + (task.priority === 'critical' ? 'critical' : task.priority === 'high' ? 'high' : '');

        // Metadata
        document.getElementById('meta-status').textContent = task.status;
        document.getElementById('meta-priority').textContent = task.priority;
        document.getElementById('meta-created-by').textContent = task.createdBy;
        document.getElementById('meta-created-at').textContent = formatTime(task.createdAt);
        document.getElementById('meta-completed-at').textContent = task.completedAt ? formatTime(task.completedAt) : '—';

        const specLink = document.getElementById('meta-spec-link');
        specLink.innerHTML = '';
        if (task.specLink) {
          const a = document.createElement('a');
          a.textContent = task.specLink;
          a.addEventListener('click', () => {
            vscode.postMessage({ type: 'openSpec', specId: task.specLink });
          });
          specLink.appendChild(a);
        } else {
          specLink.textContent = '—';
        }

        // Description
        document.getElementById('section-description').textContent = task.description;

        // Justification
        const justSec = document.getElementById('justification-section');
        if (task.justification) {
          justSec.style.display = '';
          document.getElementById('section-justification').textContent = task.justification;
        } else {
          justSec.style.display = 'none';
        }

        // Constraints
        renderPlainList('constraints-list', task.constraints);

        // Expected Outputs
        renderPlainList('outputs-list', task.expectedOutputs);

        // Security Checklist
        renderPlainList('security-list', task.securityChecklist);

        // Verification Checklist
        renderVerification(task);

        // Agent Log
        renderLog(task.agentLog);

        // Action buttons
        const active = isActive(task.status);
        approveBtn.style.display = task.status === 'awaiting-review' ? '' : 'none';
        interruptBtn.style.display = active ? '' : 'none';
        cancelBtn.style.display = active ? '' : 'none';
      }

      function renderPlainList(elId, items) {
        const list = document.getElementById(elId);
        list.innerHTML = '';
        for (const item of (items || [])) {
          const li = document.createElement('li');
          li.textContent = item;
          list.appendChild(li);
        }
      }

      function renderVerification(task) {
        const container = document.getElementById('section-verification');
        container.innerHTML = '';
        for (const v of (task.verificationChecklist || [])) {
          const el = document.createElement('div');
          el.className = 'checklist-item' + (v.satisfied ? ' satisfied' : '');

          const check = document.createElement('span');
          check.className = 'check';
          check.textContent = v.satisfied ? '✅' : '⬜';
          check.addEventListener('click', () => {
            vscode.postMessage({
              type: 'toggleVerification',
              taskId: task.id,
              verificationId: v.id,
              verifiedBy: 'user',
            });
          });
          el.appendChild(check);

          const desc = document.createElement('span');
          desc.className = 'description';
          desc.textContent = v.description;
          el.appendChild(desc);

          if (v.verifiedAt) {
            const meta = document.createElement('span');
            meta.className = 'verified-meta';
            meta.textContent = v.verifiedBy + ' · ' + formatTime(v.verifiedAt);
            el.appendChild(meta);
          }

          container.appendChild(el);
        }
      }

      function renderLog(entries) {
        const timeline = document.getElementById('log-timeline');
        const countEl = document.getElementById('log-count');
        timeline.innerHTML = '';
        countEl.textContent = (entries || []).length;

        for (const entry of (entries || [])) {
          const line = document.createElement('div');
          line.className = 'log-line ' + entry.kind;

          const time = document.createElement('span');
          time.className = 'time';
          try {
            const d = new Date(entry.timestamp);
            time.textContent = d.toLocaleTimeString(undefined, { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
          } catch { time.textContent = ''; }
          line.appendChild(time);

          const icon = document.createElement('span');
          icon.className = 'icon';
          icon.textContent = KIND_ICONS[entry.kind] || '•';
          line.appendChild(icon);

          const msg = document.createElement('span');
          msg.className = 'msg';
          msg.textContent = entry.message;
          if (entry.detail) msg.title = entry.detail;
          line.appendChild(msg);

          if (entry.affectedFiles && entry.affectedFiles.length > 0) {
            for (const f of entry.affectedFiles) {
              const link = document.createElement('span');
              link.className = 'file-link';
              link.textContent = ' ' + f;
              link.addEventListener('click', (e) => {
                e.stopPropagation();
                vscode.postMessage({ type: 'openFile', filePath: f });
              });
              line.appendChild(link);
            }
          }

          timeline.appendChild(line);
        }
      }

      // Section collapse / expand
      document.querySelectorAll('.section-header').forEach(header => {
        header.addEventListener('click', () => {
          const body = header.nextElementSibling;
          const toggle = header.querySelector('.toggle');
          if (body.classList.contains('collapsed')) {
            body.classList.remove('collapsed');
            toggle.textContent = '▼';
          } else {
            body.classList.add('collapsed');
            toggle.textContent = '▶';
          }
        });
      });

      // Action buttons
      approveBtn.addEventListener('click', () => {
        if (currentTask) vscode.postMessage({ type: 'approveTask', taskId: currentTask.id });
      });
      interruptBtn.addEventListener('click', () => {
        if (currentTask) vscode.postMessage({ type: 'interruptTask', taskId: currentTask.id });
      });
      cancelBtn.addEventListener('click', () => {
        if (currentTask) vscode.postMessage({ type: 'cancelTask', taskId: currentTask.id });
      });
      refreshBtn.addEventListener('click', () => {
        if (currentTask) vscode.postMessage({ type: 'refreshTask', taskId: currentTask.id });
      });

      window.addEventListener('message', (event) => {
        const msg = event.data;
        if (!msg || !msg.type) return;

        switch (msg.type) {
          case 'loadTask':
          case 'taskUpdated':
            renderTask(msg.task);
            break;
          case 'loading':
            emptyState.style.display = 'none';
            taskDetail.style.display = 'none';
            loadingState.style.display = '';
            break;
          case 'unload':
            taskDetail.style.display = 'none';
            loadingState.style.display = 'none';
            emptyState.style.display = '';
            currentTask = null;
            break;
        }
      });

      vscode.postMessage({ type: 'ready' });
    })();
  </script>
</body>
</html>`;
}
