// ---------------------------------------------------------------------------
// Agent Queue Webview HTML Generator
// ---------------------------------------------------------------------------
// Generates the HTML for the agent queue dashboard (sidebar). Renders:
// task dispatch form, active/awaiting-review counters, task groups by
// status, and action buttons (cancel, interrupt, approve).
// ---------------------------------------------------------------------------

/**
 * Generate the HTML document for the agent queue webview.
 *
 * @param nonce - Per-session random nonce. Must be alphanumeric/base64.
 */
export function getAgentQueueWebviewHtml(nonce: string): string {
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
  <title>Agent Task Queue</title>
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

    /* ── Header bar ─────────────────────────────────────────── */
    #header {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 16px;
      background: var(--section-bg);
      border-bottom: 1px solid var(--border);
      flex-shrink: 0;
    }

    #header h1 { font-size: 14px; font-weight: 600; margin: 0; flex: 1; }

    .badge {
      font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 10px;
      background: var(--badge-bg); color: var(--badge-fg);
    }
    .badge.active { background: #1d4b1d; color: var(--success-fg); }
    .badge.review { background: #4b3a1d; color: var(--warning-fg); }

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
    button.danger {
      background: #6b1d1d; color: #f48771;
    }
    button.danger:hover { background: #8b2d2d; }
    button.warning {
      background: #4b3a1d; color: var(--warning-fg);
    }
    button.warning:hover { background: #6b5a2d; }

    /* ── Dispatch form ──────────────────────────────────────── */
    #dispatch-form {
      padding: 12px 16px;
      border-bottom: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    #dispatch-form .form-row {
      display: flex;
      gap: 8px;
      align-items: center;
    }

    #dispatch-form label {
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      min-width: 70px;
    }

    input, textarea, select {
      background: var(--input-bg);
      color: var(--input-fg);
      border: 1px solid var(--border);
      font-family: var(--font);
      font-size: 12px;
      padding: 4px 8px;
      border-radius: 2px;
      flex: 1;
    }
    textarea { resize: vertical; min-height: 48px; }
    select { padding: 3px 6px; }

    /* ── Stats bar ──────────────────────────────────────────── */
    #stats {
      display: flex;
      gap: 12px;
      padding: 8px 16px;
      border-bottom: 1px solid var(--border);
      font-size: 11px;
      color: var(--fg);
      opacity: 0.8;
    }
    #stats span { white-space: nowrap; }

    /* ── Content area ───────────────────────────────────────── */
    #content {
      flex: 1; overflow-y: auto; padding: 12px 16px;
      display: flex; flex-direction: column; gap: 12px;
    }

    .task-group { margin-bottom: 8px; }

    .task-group-header {
      font-size: 12px; font-weight: 600; padding: 4px 0;
      border-bottom: 1px solid var(--border);
      margin-bottom: 6px;
    }

    .task-entry {
      display: flex; align-items: center; gap: 8px;
      padding: 6px 8px;
      border-radius: 3px;
      cursor: pointer;
    }
    .task-entry:hover { background: var(--section-bg); }

    .task-title { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

    .task-priority {
      font-size: 10px; font-weight: 600; text-transform: uppercase;
      padding: 1px 6px; border-radius: 3px;
      background: var(--badge-bg); color: var(--badge-fg);
    }
    .task-priority.critical { background: #6b1d1d; color: #f48771; }
    .task-priority.high { background: #6b4b1d; color: var(--warning-fg); }

    .task-log-count {
      font-size: 10px; color: var(--fg); opacity: 0.6;
    }

    .task-actions {
      display: flex; gap: 4px;
    }
    .task-actions button {
      padding: 2px 6px; font-size: 10px;
    }

    .empty-state {
      text-align: center; padding: 32px; opacity: 0.5;
    }
    /* Avoids inline style CSP violation */
    #task-spec { max-width: 140px; }
    /* Avoids inline style CSP violation */
    #task-spec { max-width: 140px; }
  </style>
</head>
<body>
  <div id="root">
    <div id="header">
      <h1>Agent Task Queue</h1>
      <span id="active-badge" class="badge active">0 active</span>
      <span id="review-badge" class="badge review">0 review</span>
    </div>

    <div id="dispatch-form">
      <div class="form-row">
        <label for="task-title">Title</label>
        <input id="task-title" type="text" placeholder="Task title…" />
      </div>
      <div class="form-row">
        <label for="task-desc">Desc</label>
        <textarea id="task-desc" placeholder="What should the agent do?"></textarea>
      </div>
      <div class="form-row">
        <label for="task-priority">Priority</label>
        <select id="task-priority">
          <option value="medium" selected>Medium</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="low">Low</option>
        </select>
        <input id="task-spec" type="text" placeholder="Spec ID (optional)" />
        <button id="dispatch-btn">Dispatch</button>
      </div>
    </div>

    <div id="stats">
      <span>Active: <strong id="stat-active">0</strong></span>
      <span>Awaiting Review: <strong id="stat-review">0</strong></span>
    </div>

    <div id="content">
      <div class="empty-state" id="empty-state">No tasks in queue</div>
      <div id="task-groups"></div>
    </div>
  </div>

  <script nonce="${nonce}">
    (function() {
      const vscode = acquireVsCodeApi();

      const titleInput = document.getElementById('task-title');
      const descInput = document.getElementById('task-desc');
      const prioritySelect = document.getElementById('task-priority');
      const specInput = document.getElementById('task-spec');
      const dispatchBtn = document.getElementById('dispatch-btn');
      const activeBadge = document.getElementById('active-badge');
      const reviewBadge = document.getElementById('review-badge');
      const statActive = document.getElementById('stat-active');
      const statReview = document.getElementById('stat-review');
      const emptyState = document.getElementById('empty-state');
      const taskGroupsEl = document.getElementById('task-groups');

      dispatchBtn.addEventListener('click', () => {
        const title = titleInput.value.trim();
        const description = descInput.value.trim();
        if (!title || !description) return;

        const msg = {
          type: 'dispatchTask',
          title,
          description,
          priority: prioritySelect.value,
        };
        const specLink = specInput.value.trim();
        if (specLink) msg.specLink = specLink;

        vscode.postMessage(msg);
        titleInput.value = '';
        descInput.value = '';
        specInput.value = '';
      });

      function renderGroups(groups) {
        taskGroupsEl.innerHTML = '';
        if (!groups || groups.length === 0) {
          emptyState.style.display = 'block';
          return;
        }
        emptyState.style.display = 'none';

        for (const group of groups) {
          const groupEl = document.createElement('div');
          groupEl.className = 'task-group';

          const headerEl = document.createElement('div');
          headerEl.className = 'task-group-header';
          headerEl.textContent = group.label;
          groupEl.appendChild(headerEl);

          for (const task of group.tasks) {
            const entry = document.createElement('div');
            entry.className = 'task-entry';
            entry.addEventListener('click', () => {
              vscode.postMessage({ type: 'openTaskDetail', taskId: task.id });
            });

            const titleSpan = document.createElement('span');
            titleSpan.className = 'task-title';
            titleSpan.textContent = task.title;
            entry.appendChild(titleSpan);

            const prioSpan = document.createElement('span');
            prioSpan.className = 'task-priority';
            if (task.priority === 'critical') prioSpan.className += ' critical';
            else if (task.priority === 'high') prioSpan.className += ' high';
            prioSpan.textContent = task.priority;
            entry.appendChild(prioSpan);

            if (task.logEntryCount > 0) {
              const logSpan = document.createElement('span');
              logSpan.className = 'task-log-count';
              logSpan.textContent = task.logEntryCount + ' log';
              entry.appendChild(logSpan);
            }

            const actions = document.createElement('div');
            actions.className = 'task-actions';

            if (task.isActive && task.status === 'awaiting-review') {
              const approveBtn = document.createElement('button');
              approveBtn.textContent = 'Approve';
              approveBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                vscode.postMessage({ type: 'approveTask', taskId: task.id });
              });
              actions.appendChild(approveBtn);
            }

            if (task.isActive) {
              const interruptBtn = document.createElement('button');
              interruptBtn.className = 'warning';
              interruptBtn.textContent = 'Interrupt';
              interruptBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                vscode.postMessage({ type: 'interruptTask', taskId: task.id });
              });
              actions.appendChild(interruptBtn);

              const cancelBtn = document.createElement('button');
              cancelBtn.className = 'danger';
              cancelBtn.textContent = 'Cancel';
              cancelBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                vscode.postMessage({ type: 'cancelTask', taskId: task.id });
              });
              actions.appendChild(cancelBtn);
            }

            entry.appendChild(actions);
            groupEl.appendChild(entry);
          }

          taskGroupsEl.appendChild(groupEl);
        }
      }

      window.addEventListener('message', (event) => {
        const msg = event.data;
        if (!msg || !msg.type) return;

        switch (msg.type) {
          case 'queueState':
            activeBadge.textContent = msg.activeCount + ' active';
            reviewBadge.textContent = msg.awaitingReviewCount + ' review';
            statActive.textContent = msg.activeCount;
            statReview.textContent = msg.awaitingReviewCount;
            renderGroups(msg.groups);
            break;
          case 'taskUpdated':
            vscode.postMessage({ type: 'refreshTask', taskId: msg.taskId });
            break;
          case 'dispatchResult':
            if (!msg.success) {
              titleInput.style.borderColor = 'var(--error-fg)';
              setTimeout(() => { titleInput.style.borderColor = ''; }, 2000);
            }
            break;
        }
      });

      vscode.postMessage({ type: 'ready' });
    })();
  </script>
</body>
</html>`;
}
