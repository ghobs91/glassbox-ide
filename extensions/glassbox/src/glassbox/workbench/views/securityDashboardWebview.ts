// ---------------------------------------------------------------------------
// Security Dashboard Webview HTML Generator
// ---------------------------------------------------------------------------
// Generates the HTML for the Security Dashboard panel (Live Console).
// Renders: risk delta summary, trend indicator, finding groups by severity,
// risk hotspots list, filter controls, and scan trigger button.
// ---------------------------------------------------------------------------

/**
 * Generate the HTML document for the security dashboard webview.
 *
 * @param nonce - Per-session random nonce. Must be alphanumeric/base64.
 *   Caller generates via crypto.randomBytes(16).toString('hex').
 */
export function getSecurityDashboardWebviewHtml(nonce: string): string {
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
  <title>Security Dashboard</title>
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
    .badge.critical { background: #6b1d1d; color: #f48771; }
    .badge.blocking { background: #6b1d1d; color: #ff4444; }
    .badge.improving { background: #1d4b1d; color: var(--success-fg); }
    .badge.increasing { background: #6b1d1d; color: var(--error-fg); }
    .badge.stable { opacity: 0.7; }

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

    /* ── Main content ───────────────────────────────────────── */
    #content {
      flex: 1; overflow-y: auto; padding: 12px 16px;
      display: flex; flex-direction: column; gap: 16px;
    }

    /* ── Risk delta cards ───────────────────────────────────── */
    #risk-delta {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(100px, 1fr));
      gap: 8px;
    }

    .delta-card {
      background: var(--section-bg); border: 1px solid var(--border);
      border-radius: 4px; padding: 10px; text-align: center;
    }
    .delta-card .count {
      font-size: 20px; font-weight: 700; display: block; margin-bottom: 2px;
    }
    .delta-card .label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; opacity: 0.7; }
    .delta-card.critical .count { color: #ff4444; }
    .delta-card.high .count { color: var(--error-fg); }
    .delta-card.medium .count { color: var(--warning-fg); }
    .delta-card.low .count { color: #4fc1ff; }
    .delta-card.resolved .count { color: var(--success-fg); }

    /* ── Filter bar ─────────────────────────────────────────── */
    #filter-bar {
      display: flex; gap: 6px; flex-wrap: wrap; align-items: center;
    }

    select {
      background: var(--input-bg); border: 1px solid var(--border);
      color: var(--input-fg); font-size: 12px; padding: 4px 6px; border-radius: 2px;
    }

    label { font-size: 11px; display: flex; align-items: center; gap: 4px; }

    /* ── Finding groups ─────────────────────────────────────── */
    .group-section { display: flex; flex-direction: column; gap: 4px; }

    .group-header {
      font-size: 12px; font-weight: 600; padding: 4px 0;
      border-bottom: 1px solid var(--border);
    }

    .finding-row {
      display: flex; align-items: center; gap: 8px;
      padding: 6px 8px; border-radius: 2px;
      cursor: pointer; font-size: 12px;
    }
    .finding-row:hover { background: var(--section-bg); }

    .finding-category { font-weight: 600; min-width: 120px; }
    .finding-desc { flex: 1; opacity: 0.85; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .finding-status { font-size: 11px; opacity: 0.6; min-width: 80px; text-align: right; }
    .finding-actions { display: flex; gap: 4px; }
    .finding-actions button { padding: 2px 6px; font-size: 11px; }

    /* ── Hotspots ────────────────────────────────────────────── */
    .hotspot-list { display: flex; flex-direction: column; gap: 2px; }

    .hotspot-row {
      display: flex; align-items: center; gap: 8px;
      padding: 4px 8px; font-size: 12px; border-radius: 2px;
    }
    .hotspot-row:hover { background: var(--section-bg); }
    .hotspot-file { flex: 1; font-family: var(--vscode-editor-font-family, monospace); }
    .hotspot-count { font-weight: 600; min-width: 30px; text-align: right; }
    .hotspot-severity { font-size: 11px; min-width: 60px; }

    /* ── Section heading ────────────────────────────────────── */
    .section-title {
      font-size: 11px; font-weight: 600; text-transform: uppercase;
      letter-spacing: 0.06em; opacity: 0.7; margin: 0;
    }

    /* ── Scanning state ─────────────────────────────────────── */
    #scanning { display: none; font-size: 12px; opacity: 0.7; padding: 4px 0; }
  </style>
</head>
<body>
  <div id="root">
    <div id="header">
      <h1>Security Console</h1>
      <span id="trend-badge" class="badge stable">—</span>
      <span id="unresolved-badge" class="badge">0 unresolved</span>
      <span id="blocking-badge" class="badge" style="display:none">BLOCKING</span>
      <button id="btn-scan">Scan Workspace</button>
      <button id="btn-baseline" class="secondary">Set Baseline</button>
    </div>

    <div id="scanning">Scanning…</div>

    <div id="content">
      <!-- Risk delta -->
      <div>
        <p class="section-title">Risk Delta (this session)</p>
        <div id="risk-delta">
          <div class="delta-card critical"><span class="count" id="delta-critical">0</span><span class="label">Critical</span></div>
          <div class="delta-card high"><span class="count" id="delta-high">0</span><span class="label">High</span></div>
          <div class="delta-card medium"><span class="count" id="delta-medium">0</span><span class="label">Medium</span></div>
          <div class="delta-card low"><span class="count" id="delta-low">0</span><span class="label">Low</span></div>
          <div class="delta-card resolved"><span class="count" id="delta-resolved">0</span><span class="label">Resolved</span></div>
        </div>
      </div>

      <!-- Filters -->
      <div>
        <p class="section-title">Filters</p>
        <div id="filter-bar">
          <select id="filter-severity">
            <option value="">All severities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
            <option value="INFO">Info</option>
          </select>
          <label><input type="checkbox" id="filter-unresolved"> Unresolved only</label>
          <label><input type="checkbox" id="filter-branch"> Current branch</label>
          <label><input type="checkbox" id="filter-ai"> AI-generated</label>
          <button id="btn-clear-filter" class="secondary">Clear</button>
        </div>
      </div>

      <!-- Findings -->
      <div id="findings-container"></div>

      <!-- Hotspots -->
      <div>
        <p class="section-title">Risk Hotspots</p>
        <div id="hotspots-container" class="hotspot-list"></div>
      </div>
    </div>
  </div>

  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();

    // ── DOM refs ──────────────────────────────────────────────
    const $ = id => document.getElementById(id);

    const elTrendBadge     = $('trend-badge');
    const elUnresolvedBadge= $('unresolved-badge');
    const elBlockingBadge  = $('blocking-badge');
    const elScanning       = $('scanning');
    const elFindings       = $('findings-container');
    const elHotspots       = $('hotspots-container');
    const elFilterSev      = $('filter-severity');
    const elFilterUnres    = $('filter-unresolved');
    const elFilterBranch   = $('filter-branch');
    const elFilterAI       = $('filter-ai');

    const deltaCritical = $('delta-critical');
    const deltaHigh     = $('delta-high');
    const deltaMedium   = $('delta-medium');
    const deltaLow      = $('delta-low');
    const deltaResolved = $('delta-resolved');

    // ── State ─────────────────────────────────────────────────
    let lastGroups = [];

    // ── Rendering ─────────────────────────────────────────────

    function renderDashboard(state) {
      renderRiskDelta(state.riskDelta);
      renderTrend(state.riskDelta.trend);
      renderGroups(state.groups);
      renderHotspots(state.hotspots);
      elUnresolvedBadge.textContent = state.unresolvedCount + ' unresolved';
      if (state.hasBlocking) {
        elBlockingBadge.style.display = '';
        elBlockingBadge.className = 'badge blocking';
        elBlockingBadge.textContent = 'BLOCKING';
      } else {
        elBlockingBadge.style.display = 'none';
      }
    }

    function renderRiskDelta(d) {
      deltaCritical.textContent = d.newCritical;
      deltaHigh.textContent     = d.newHigh;
      deltaMedium.textContent   = d.newMedium;
      deltaLow.textContent      = d.newLow;
      deltaResolved.textContent = d.resolvedCount;
    }

    function renderTrend(trend) {
      elTrendBadge.textContent = trend;
      elTrendBadge.className = 'badge ' + trend.toLowerCase();
    }

    function renderGroups(groups) {
      lastGroups = groups;
      elFindings.innerHTML = '';
      for (const g of groups) {
        const section = document.createElement('div');
        section.className = 'group-section';
        const header = document.createElement('div');
        header.className = 'group-header';
        header.textContent = g.label;
        section.appendChild(header);

        for (const f of g.findings) {
          const row = document.createElement('div');
          row.className = 'finding-row';
          row.innerHTML =
            '<span class="finding-category">' + escapeHtml(f.category) + '</span>' +
            '<span class="finding-desc">' + escapeHtml(f.description) + '</span>' +
            '<span class="finding-status">' + escapeHtml(f.status) + '</span>';

          const actions = document.createElement('span');
          actions.className = 'finding-actions';
          if (f.status !== 'resolved' && f.status !== 'false-positive') {
            const ackBtn = document.createElement('button');
            ackBtn.className = 'secondary';
            ackBtn.textContent = 'Ack';
            ackBtn.addEventListener('click', e => {
              e.stopPropagation();
              vscode.postMessage({ type: 'acknowledgeFinding', findingId: f.id });
            });
            actions.appendChild(ackBtn);

            const resBtn = document.createElement('button');
            resBtn.className = 'secondary';
            resBtn.textContent = 'Resolve';
            resBtn.addEventListener('click', e => {
              e.stopPropagation();
              vscode.postMessage({ type: 'resolveFinding', findingId: f.id });
            });
            actions.appendChild(resBtn);
          }
          row.appendChild(actions);

          row.addEventListener('click', () => {
            vscode.postMessage({ type: 'openFinding', findingId: f.id });
          });
          section.appendChild(row);
        }
        elFindings.appendChild(section);
      }
    }

    function renderHotspots(hotspots) {
      elHotspots.innerHTML = '';
      for (const h of hotspots) {
        const row = document.createElement('div');
        row.className = 'hotspot-row';
        row.innerHTML =
          '<span class="hotspot-severity">' + escapeHtml(h.maxSeverity) + '</span>' +
          '<span class="hotspot-file">' + escapeHtml(h.filePath) + '</span>' +
          '<span class="hotspot-count">' + h.findingCount + '</span>';
        elHotspots.appendChild(row);
      }
      if (hotspots.length === 0) {
        elHotspots.innerHTML = '<div style="opacity:0.5;font-size:12px;padding:4px 8px">No hotspots — run a scan to detect findings.</div>';
      }
    }

    // ── Filter logic ──────────────────────────────────────────

    function buildFilter() {
      const criteria = {};
      const sev = elFilterSev.value;
      if (sev) criteria.severities = [sev];
      if (elFilterUnres.checked) criteria.unresolvedOnly = true;
      if (elFilterBranch.checked) criteria.currentBranchOnly = true;
      if (elFilterAI.checked) criteria.aiGeneratedOnly = true;

      if (Object.keys(criteria).length === 0) {
        vscode.postMessage({ type: 'clearFilter' });
      } else {
        vscode.postMessage({ type: 'applyFilter', criteria: criteria });
      }
    }

    elFilterSev.addEventListener('change', buildFilter);
    elFilterUnres.addEventListener('change', buildFilter);
    elFilterBranch.addEventListener('change', buildFilter);
    elFilterAI.addEventListener('change', buildFilter);

    $('btn-clear-filter').addEventListener('click', () => {
      elFilterSev.value = '';
      elFilterUnres.checked = false;
      elFilterBranch.checked = false;
      elFilterAI.checked = false;
      vscode.postMessage({ type: 'clearFilter' });
    });

    // ── Button handlers ───────────────────────────────────────

    $('btn-scan').addEventListener('click', () => {
      vscode.postMessage({ type: 'requestScan' });
    });

    $('btn-baseline').addEventListener('click', () => {
      vscode.postMessage({ type: 'setBaseline' });
    });

    // ── Message handling ──────────────────────────────────────

    window.addEventListener('message', event => {
      const msg = event.data;
      if (typeof msg !== 'object' || msg === null) return;

      switch (msg.type) {
        case 'dashboardState':
          renderDashboard(msg);
          break;
        case 'scanStarted':
          elScanning.style.display = 'block';
          $('btn-scan').disabled = true;
          break;
        case 'scanComplete':
          elScanning.style.display = 'none';
          $('btn-scan').disabled = false;
          break;
        case 'filterResult':
          renderGroups(msg.groups);
          break;
      }
    });

    // ── Utility ───────────────────────────────────────────────

    function escapeHtml(str) {
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#x27;');
    }

    // ── Signal ready ──────────────────────────────────────────
    vscode.postMessage({ type: 'ready' });
  </script>
</body>
</html>`;
}
