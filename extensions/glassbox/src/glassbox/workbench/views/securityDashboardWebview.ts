// ---------------------------------------------------------------------------
// Security Dashboard Webview HTML Generator
// ---------------------------------------------------------------------------
// Generates the HTML for the Security Dashboard panel.
// Design: dark attack-surface console with stat cards, risk gauge, severity
// rings, and finding rows — independent from VS Code panel chrome.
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

	// SVG donut ring for a severity category.
	// r=20, cx=cy=26, circumference ≈ 125.66
	const ring = (id: string, label: string, color: string): string => {
		const circ = (2 * Math.PI * 20).toFixed(2);
		return `<div class="ring-item">
      <svg viewBox="0 0 52 52" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="26" cy="26" r="20" stroke="${color}" stroke-opacity="0.15" stroke-width="5"/>
        <circle id="ring-${id}" cx="26" cy="26" r="20" stroke="${color}" stroke-width="5"
          stroke-linecap="round" stroke-dasharray="${circ}" stroke-dashoffset="${circ}"
          transform="rotate(-90 26 26)"/>
        <text x="26" y="31" text-anchor="middle" fill="${color}" font-size="13"
          font-weight="800" font-family="sans-serif" id="ring-count-${id}">0</text>
      </svg>
      <span class="ring-label rl-${id}">${label}</span>
    </div>`;
	};

	return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy"
    content="default-src 'none';
             style-src 'nonce-${nonce}';
             script-src 'nonce-${nonce}';">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Security Console</title>
  <style nonce="${nonce}">
    :root {
      --bg:      #090f0b;
      --card:    #0f1a12;
      --card2:   #132018;
      --border:  #1b2e20;
      --border2: #2c4835;
      --text:    #d0ead8;
      --muted:   #56745e;
      --dim:     #2e4035;
      --accent:  #00e676;
      --c-crit:  #ff3b3b;
      --c-high:  #ff7043;
      --c-med:   #ffc107;
      --c-low:   #26c6da;
      --c-ok:    #66bb6a;
      --font: var(--vscode-font-family, 'Segoe UI', system-ui, sans-serif);
    }

    * { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      background: var(--bg); color: var(--text);
      font-family: var(--font); font-size: 13px;
      height: 100vh; overflow: hidden;
      display: flex; flex-direction: column;
    }

    /* ── Header ─────────────────────────────────────────────── */
    #header {
      display: flex; align-items: center; gap: 6px;
      padding: 8px 12px; border-bottom: 1px solid var(--border);
      background: var(--card); flex-shrink: 0;
    }
    .h-title {
      font-size: 11px; font-weight: 700; letter-spacing: 0.06em;
      color: var(--text); flex: 1; text-transform: uppercase;
    }
    .h-badge {
      font-size: 10px; font-weight: 600; padding: 2px 8px;
      border-radius: 10px; background: var(--card2); color: var(--muted);
      border: 1px solid var(--border);
    }
    .h-badge.blocking {
      background: rgba(255,59,59,0.1); color: var(--c-crit);
      border-color: rgba(255,59,59,0.3);
    }

    .btn-primary {
      background: linear-gradient(135deg, #006e44 0%, #00b060 100%);
      color: #001208; border: none; padding: 5px 13px;
      font-size: 11px; font-weight: 700; font-family: var(--font);
      border-radius: 5px; cursor: pointer; letter-spacing: 0.05em;
      text-transform: uppercase; flex-shrink: 0;
    }
    .btn-primary:hover { filter: brightness(1.12); }
    .btn-primary:disabled { opacity: 0.3; cursor: default; }

    .btn-ghost {
      background: transparent; color: var(--muted);
      border: 1px solid var(--border); padding: 4px 10px;
      font-size: 11px; font-family: var(--font);
      border-radius: 5px; cursor: pointer; flex-shrink: 0;
    }
    .btn-ghost:hover { border-color: var(--border2); color: var(--text); }

    /* ── Main scroll area ───────────────────────────────────── */
    #content {
      flex: 1; overflow-y: auto; padding: 10px 12px;
      display: flex; flex-direction: column; gap: 10px;
    }
    #content::-webkit-scrollbar { width: 3px; }
    #content::-webkit-scrollbar-thumb { background: var(--border); border-radius: 2px; }

    /* ── Scanning banner ────────────────────────────────────── */
    #scanning {
      display: none; align-items: center; gap: 8px; flex-shrink: 0;
      padding: 8px 12px;
      background: rgba(0,230,118,0.04);
      border: 1px solid rgba(0,230,118,0.12);
      border-radius: 8px; font-size: 11px; color: var(--accent);
    }
    .spin {
      width: 11px; height: 11px; border-radius: 50%; flex-shrink: 0;
      border: 2px solid rgba(0,230,118,0.2); border-top-color: var(--accent);
      animation: spin 0.8s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }

    /* ── Stat cards ─────────────────────────────────────────── */
    .stat-row { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; }
    .stat-card {
      background: var(--card); border: 1px solid var(--border);
      border-radius: 8px; padding: 8px 10px;
      display: flex; flex-direction: column; gap: 3px;
      transition: border-color 0.15s;
    }
    .stat-card:hover { border-color: var(--border2); }
    .sc-label {
      font-size: 9px; font-weight: 700; text-transform: uppercase;
      letter-spacing: 0.08em; color: var(--muted);
    }
    .sc-value { font-size: 22px; font-weight: 800; line-height: 1.1; }
    .sc-sub { font-size: 9px; color: var(--dim); }
    .stat-card.crit .sc-value { color: var(--c-crit); }
    .stat-card.high .sc-value { color: var(--c-high); }
    .stat-card.med  .sc-value { color: var(--c-med); }
    .stat-card.low  .sc-value { color: var(--c-low); }
    .stat-card.ok   .sc-value { color: var(--c-ok); }

    /* ── Gauge + Rings row ──────────────────────────────────── */
    .viz-row { display: grid; grid-template-columns: 130px 1fr; gap: 8px; }

    .card {
      background: var(--card); border: 1px solid var(--border);
      border-radius: 8px; padding: 10px;
    }
    .card-label {
      font-size: 9px; font-weight: 700; text-transform: uppercase;
      letter-spacing: 0.07em; color: var(--muted); margin-bottom: 8px;
    }

    #gauge-wrap { display: flex; flex-direction: column; align-items: center; gap: 2px; }
    #gauge-svg  { width: 100%; }
    #gauge-pct  { font-size: 22px; font-weight: 800; color: var(--accent); }
    #gauge-sub  {
      font-size: 9px; color: var(--muted);
      text-transform: uppercase; letter-spacing: 0.06em;
    }

    /* Rings */
    .rings-grid {
      display: flex; justify-content: space-around;
      align-items: center; gap: 4px; flex-wrap: wrap;
    }
    .ring-item { display: flex; flex-direction: column; align-items: center; gap: 3px; }
    .ring-item svg { width: 50px; height: 50px; }
    .ring-item svg circle[id] { transition: stroke-dashoffset 0.55s ease; }
    .ring-label {
      font-size: 8px; font-weight: 700;
      text-transform: uppercase; letter-spacing: 0.05em;
    }
    .rl-critical { color: rgba(255,59,59,0.65); }
    .rl-high     { color: rgba(255,112,67,0.65); }
    .rl-medium   { color: rgba(255,193,7,0.65); }
    .rl-low      { color: rgba(38,198,218,0.65); }
    .rl-resolved { color: rgba(102,187,106,0.65); }

    /* ── Filter bar ─────────────────────────────────────────── */
    .filter-row { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
    select {
      background: var(--card); border: 1px solid var(--border);
      color: var(--text); font-size: 11px; padding: 3px 7px;
      border-radius: 5px; outline: none; font-family: var(--font);
    }
    label {
      font-size: 11px; color: var(--muted);
      display: flex; align-items: center; gap: 4px; cursor: pointer;
    }
    label:hover { color: var(--text); }
    .ml-auto { margin-left: auto; }

    /* ── Finding rows ───────────────────────────────────────── */
    .g-header {
      font-size: 9px; font-weight: 700; text-transform: uppercase;
      letter-spacing: 0.07em; color: var(--muted); padding: 6px 6px 3px;
    }
    .finding-row {
      display: flex; align-items: center; gap: 7px;
      padding: 6px 8px; border-radius: 6px;
      background: var(--card); border: 1px solid transparent;
      cursor: pointer; font-size: 11px; transition: border-color 0.12s;
    }
    .finding-row:hover { border-color: var(--border); background: var(--card2); }

    .sev-dot { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; }
    .sev-dot.critical { background: var(--c-crit); box-shadow: 0 0 5px var(--c-crit); }
    .sev-dot.high     { background: var(--c-high); box-shadow: 0 0 5px var(--c-high); }
    .sev-dot.medium   { background: var(--c-med); }
    .sev-dot.low      { background: var(--c-low); }
    .sev-dot.info     { background: var(--muted); }

    .f-cat  { font-weight: 600; min-width: 90px; font-size: 11px; }
    .f-desc {
      flex: 1; color: var(--muted); font-size: 11px;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .f-actions { display: flex; gap: 4px; align-items: center; }
    .f-actions button {
      background: transparent; border: 1px solid var(--border);
      color: var(--muted); padding: 1px 6px; font-size: 10px;
      font-family: var(--font); border-radius: 4px; cursor: pointer;
      transition: opacity 0.15s;
    }
    .f-actions button:hover { border-color: var(--accent); color: var(--accent); }
    .f-actions button:disabled { opacity: 0.35; cursor: default; pointer-events: none; }

    .finding-row.row-resolved { opacity: 0.45; }
    .finding-row.row-resolved .f-cat { text-decoration: line-through; }
    .finding-row.row-resolved .sev-dot { opacity: 0.4; box-shadow: none; }
    .finding-row.row-acked { opacity: 0.7; }

    .f-status-tag {
      font-size: 9px; font-weight: 700; text-transform: uppercase;
      letter-spacing: 0.05em; padding: 1px 6px; border-radius: 4px;
    }
    .f-status-tag.resolved {
      background: rgba(102,187,106,0.12); color: var(--c-ok);
      border: 1px solid rgba(102,187,106,0.25);
    }
    .f-status-tag.acknowledged {
      background: rgba(38,198,218,0.1); color: var(--c-low);
      border: 1px solid rgba(38,198,218,0.2);
    }
    /* ── Detail expansion ───────────────────────────────── */
    .detail-panel {
      display: none; flex-direction: column; gap: 6px;
      padding: 10px 12px;
      background: var(--card2); border: 1px solid var(--border);
      border-radius: 6px; margin-top: 4px;
    }
    .detail-panel.open { display: flex; }
    .dp-section-label {
      font-size: 9px; font-weight: 700; text-transform: uppercase;
      letter-spacing: 0.06em; color: var(--muted); margin-top: 4px;
    }
    .dp-description {
      font-size: 12px; color: var(--text); line-height: 1.55;
      white-space: pre-wrap; word-break: break-word;
    }
    .dp-meta {
      display: flex; flex-wrap: wrap; gap: 8px;
      font-size: 10px; color: var(--muted);
    }
    .dp-meta-item {
      background: var(--card); border: 1px solid var(--border);
      padding: 2px 8px; border-radius: 4px;
    }
    .dp-fix {
      font-size: 11px; color: var(--text); line-height: 1.5;
      background: rgba(0,230,118,0.04); border: 1px solid rgba(0,230,118,0.12);
      border-radius: 5px; padding: 8px 10px;
      white-space: pre-wrap; word-break: break-word;
    }
    .dp-files { display: flex; flex-direction: column; gap: 2px; }
    .dp-file-link {
      background: transparent; border: none; padding: 2px 0;
      color: var(--accent); font-size: 11px; font-family: monospace;
      cursor: pointer; text-decoration: underline; text-underline-offset: 2px;
    }
    .dp-file-link:hover { opacity: 0.8; }
    .finding-row .f-chevron {
      font-size: 10px; color: var(--muted); transition: transform 0.15s;
      margin-right: 2px; flex-shrink: 0;
    }
    .finding-row.expanded .f-chevron { transform: rotate(90deg); }
    /* ── Resolve drawer ─────────────────────────────────────── */
    .resolve-drawer {
      display: none; flex-direction: column; gap: 7px;
      padding: 8px 10px;
      background: rgba(0,230,118,0.03);
      border: 1px solid rgba(0,230,118,0.15);
      border-radius: 6px; margin-top: 4px;
    }
    .resolve-drawer.open { display: flex; }
    .rd-title {
      font-size: 10px; font-weight: 700; color: var(--accent);
      text-transform: uppercase; letter-spacing: 0.06em;
    }
    .rd-fix {
      font-size: 11px; color: var(--text); line-height: 1.5;
      background: var(--card2); border: 1px solid var(--border);
      border-radius: 5px; padding: 6px 8px;
      white-space: pre-wrap; word-break: break-word;
    }
    .rd-cwe {
      font-size: 10px; color: var(--muted);
    }
    .rd-note {
      background: var(--card2); border: 1px solid var(--border);
      color: var(--text); font-size: 11px; font-family: var(--font);
      border-radius: 5px; padding: 5px 8px; resize: vertical;
      min-height: 40px; outline: none;
    }
    .rd-note::placeholder { color: var(--dim); }
    .rd-note:focus { border-color: var(--border2); }
    .rd-actions { display: flex; gap: 6px; }
    .rd-confirm {
      background: linear-gradient(135deg, #006e44 0%, #00b060 100%);
      color: #001208; border: none; padding: 4px 12px;
      font-size: 11px; font-weight: 700; font-family: var(--font);
      border-radius: 5px; cursor: pointer;
    }
    .rd-confirm:hover { filter: brightness(1.1); }
    .rd-cancel {
      background: transparent; color: var(--muted);
      border: 1px solid var(--border); padding: 3px 10px;
      font-size: 11px; font-family: var(--font);
      border-radius: 5px; cursor: pointer;
    }
    .rd-cancel:hover { border-color: var(--border2); color: var(--text); }
    .rd-files { display: flex; flex-direction: column; gap: 3px; }
    .rd-file-row { display: flex; align-items: center; }
    .rd-file-link {
      background: transparent; border: none; padding: 2px 0;
      color: var(--accent); font-size: 11px; font-family: var(--font);
      cursor: pointer; text-decoration: underline; text-underline-offset: 2px;
    }
    .rd-file-link:hover { opacity: 0.8; }
    .rd-manual {
      background: transparent; color: var(--muted);
      border: 1px solid var(--border); padding: 3px 10px;
      font-size: 11px; font-family: var(--font);
      border-radius: 5px; cursor: pointer;
    }
    .rd-manual:hover { border-color: var(--border2); color: var(--text); }
    .rd-loading {
      opacity: 0.7; cursor: wait;
      background: linear-gradient(90deg, #006e44 0%, #00b060 50%, #006e44 100%);
      background-size: 200% 100%;
      animation: rd-pulse 1.5s ease-in-out infinite;
    }
    @keyframes rd-pulse { 0%{background-position:200% 0} 100%{background-position:-200% 0} }
    .rd-result { font-size: 10px; padding: 4px 8px; border-radius: 4px; margin-top: 2px; }
    .rd-result-ok { background: rgba(0,230,118,0.1); color: #00e676; }
    .rd-result-err { background: rgba(255,59,59,0.1); color: #ff6b6b; }

    /* ── Hotspots ───────────────────────────────────────────── */
    .hotspot-row {
      display: flex; align-items: center; gap: 8px;
      padding: 5px 8px; border-radius: 6px;
      background: var(--card); border: 1px solid transparent; font-size: 11px;
    }
    .hotspot-row:hover { border-color: var(--border); }
    .h-file {
      flex: 1; font-size: 10px; color: var(--muted);
      font-family: monospace; overflow: hidden;
      text-overflow: ellipsis; white-space: nowrap;
    }
    .h-count {
      font-size: 11px; font-weight: 700; color: var(--c-crit);
      background: rgba(255,59,59,0.12); padding: 1px 5px; border-radius: 4px;
    }

    /* ── Empty state ────────────────────────────────────────── */
    .empty {
      display: flex; flex-direction: column; align-items: center;
      gap: 6px; padding: 20px; color: var(--muted);
      font-size: 11px; text-align: center;
    }
    .empty-icon { font-size: 26px; opacity: 0.22; }
    .empty-hint { font-size: 9px; color: var(--dim); }
  </style>
</head>
<body>
  <div id="header">
    <span class="h-title">⬡ Attack Surface Console</span>
    <span id="trend-badge" class="h-badge">—</span>
    <span id="unresolved-badge" class="h-badge">0 open</span>
    <span id="blocking-badge" class="h-badge blocking"
    <button id="btn-baseline" class="btn-ghost">Baseline</button>
    <button id="btn-scan" class="btn-primary">Scan</button>
  </div>

  <div id="content">
    <div id="scanning"><div class="spin"></div><span>Scanning workspace for vulnerabilities…</span></div>

    <!-- ── Stat cards ── -->
    <div class="stat-row">
      <div class="stat-card crit">
        <div class="sc-label">Critical</div>
        <div class="sc-value" id="delta-critical">0</div>
        <div class="sc-sub">new this session</div>
      </div>
      <div class="stat-card high">
        <div class="sc-label">High</div>
        <div class="sc-value" id="delta-high">0</div>
        <div class="sc-sub">new this session</div>
      </div>
      <div class="stat-card med">
        <div class="sc-label">Medium</div>
        <div class="sc-value" id="delta-medium">0</div>
        <div class="sc-sub">new this session</div>
      </div>
      <div class="stat-card low">
        <div class="sc-label">Low</div>
        <div class="sc-value" id="delta-low">0</div>
        <div class="sc-sub">new this session</div>
      </div>
      <div class="stat-card ok">
        <div class="sc-label">Resolved</div>
        <div class="sc-value" id="delta-resolved">0</div>
        <div class="sc-sub">this session</div>
      </div>
    </div>

    <!-- ── Gauge + Rings ── -->
    <div class="viz-row">
      <div class="card">
        <div class="card-label">Risk Level</div>
        <div id="gauge-wrap">
          <!--
            Gauge: semicircle from (15,80)→(125,80) through top (70,25).
            Center (70,80), r=55.  sweep=0 = counterclockwise in SVG (goes UP).
            Zone markers at pct 25/50/75:
              pct=25 → (31,41)   pct=50 → (70,25)   pct=75 → (109,41)
          -->
          <svg id="gauge-svg" viewBox="0 0 140 95" fill="none" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <filter id="glow">
                <feGaussianBlur stdDeviation="2.5" result="b"/>
                <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
              </filter>
            </defs>
            <!-- Zone track segments -->
            <path d="M15,80 A55,55 0 0 0 31,41"  stroke="#00b060" stroke-opacity="0.2" stroke-width="9" stroke-linecap="round" fill="none"/>
            <path d="M31,41 A55,55 0 0 0 70,25"  stroke="#ffc107" stroke-opacity="0.2" stroke-width="9" stroke-linecap="round" fill="none"/>
            <path d="M70,25 A55,55 0 0 0 109,41" stroke="#ff7043" stroke-opacity="0.2" stroke-width="9" stroke-linecap="round" fill="none"/>
            <path d="M109,41 A55,55 0 0 0 125,80" stroke="#ff3b3b" stroke-opacity="0.2" stroke-width="9" stroke-linecap="round" fill="none"/>
            <!-- Active fill arc -->
            <path id="gauge-arc" d="M15,80 A55,55 0 0 0 15.001,80"
              stroke="#00e676" stroke-width="9" stroke-linecap="round" fill="none"/>
            <!-- Indicator dot -->
            <circle id="gauge-dot" cx="15" cy="80" r="5" fill="#00e676" filter="url(#glow)"/>
          </svg>
          <div id="gauge-pct">0%</div>
          <div id="gauge-sub">Risk Score</div>
        </div>
      </div>

      <div class="card">
        <div class="card-label">Threat Severity</div>
        <div class="rings-grid">
          ${ring('critical', 'Critical', '#ff3b3b')}
          ${ring('high',     'High',     '#ff7043')}
          ${ring('medium',   'Medium',   '#ffc107')}
          ${ring('low',      'Low',      '#26c6da')}
          ${ring('resolved', 'Resolved', '#66bb6a')}
        </div>
      </div>
    </div>

    <!-- ── Filters ── -->
    <div class="filter-row">
      <select id="filter-severity">
        <option value="">All Severities</option>
        <option value="CRITICAL">Critical</option>
        <option value="HIGH">High</option>
        <option value="MEDIUM">Medium</option>
        <option value="LOW">Low</option>
        <option value="INFO">Info</option>
      </select>
      <label><input type="checkbox" id="filter-unresolved"> Unresolved</label>
      <label><input type="checkbox" id="filter-branch"> Branch Only</label>
      <label><input type="checkbox" id="filter-ai"> AI-Gen</label>
      <button id="btn-clear-filter" class="btn-ghost ml-auto">Clear</button>
    </div>

    <!-- ── Findings ── -->
    <div id="findings-container">
      <div class="empty">
        <div class="empty-icon">🛡</div>
        <div>No findings — run a scan</div>
        <div class="empty-hint">Click Scan to detect vulnerabilities</div>
      </div>
    </div>

    <!-- ── Hotspots (shown when data exists) ── -->
    <div id="hotspots-section">
      <div class="g-header">Risk Hotspots</div>
      <div id="hotspots-container
    </div>
  </div>

  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    const $ = id => document.getElementById(id);

    // ── DOM refs ──────────────────────────────────────────────
    const elTrendBadge   = $('trend-badge');
    const elUnresolved   = $('unresolved-badge');
    const elBlocking     = $('blocking-badge');
    const elScanning     = $('scanning');
    const elFindings     = $('findings-container');
    const elHotspots     = $('hotspots-container');
    const elHotspotsWrap = $('hotspots-section');
    const elFilterSev    = $('filter-severity');
    const elFilterUnres  = $('filter-unresolved');
    const elFilterBranch = $('filter-branch');
    const elFilterAI     = $('filter-ai');
    const deltaCritical  = $('delta-critical');
    const deltaHigh      = $('delta-high');
    const deltaMedium    = $('delta-medium');
    const deltaLow       = $('delta-low');
    const deltaResolved  = $('delta-resolved');

    // ── Gauge ─────────────────────────────────────────────────
    // Arc: M15,80 → through top (70,25) → 125,80. sweep=0 (goes UP in SVG).
    // Angle formula: angle = π + (pct/100)*π
    //   pct=0 → (15,80)  pct=50 → (70,25)  pct=100 → (125,80)
    function setGauge(pct) {
      const p = Math.max(0, Math.min(100, pct));
      const angle = Math.PI + (p / 100) * Math.PI;
      const ex = (70 + 55 * Math.cos(angle)).toFixed(2);
      const ey = (80 + 55 * Math.sin(angle)).toFixed(2);
      const color = p >= 75 ? '#ff3b3b' : p >= 50 ? '#ff7043' : p >= 25 ? '#ffc107' : '#00e676';
      const arc = $('gauge-arc');
      const dot = $('gauge-dot');
      arc.setAttribute('d', p === 0
        ? 'M15,80 A55,55 0 0 0 15.001,80'
        : 'M15,80 A55,55 0 0 0 ' + ex + ',' + ey);
      arc.setAttribute('stroke', color);
      dot.setAttribute('cx', ex);
      dot.setAttribute('cy', ey);
      dot.setAttribute('fill', color);
      $('gauge-pct').textContent = p + '%';
      $('gauge-pct').style.color = color;
    }

    function calcRiskPct(d) {
      return Math.min(98, d.newCritical * 40 + d.newHigh * 20 + d.newMedium * 8 + d.newLow * 3);
    }

    // ── Severity rings ────────────────────────────────────────
    const CIRC = +(2 * Math.PI * 20).toFixed(2);

    function setRing(id, count, max) {
      const el = $('ring-' + id);
      const lbl = $('ring-count-' + id);
      if (!el) return;
      const pct = max > 0 ? Math.min(1, count / max) : 0;
      el.style.strokeDashoffset = CIRC * (1 - pct);
      if (lbl) lbl.textContent = count;
    }

    // ── Render ────────────────────────────────────────────────
    function renderDashboard(state) {
      const d = state.riskDelta;
      deltaCritical.textContent = d.newCritical;
      deltaHigh.textContent     = d.newHigh;
      deltaMedium.textContent   = d.newMedium;
      deltaLow.textContent      = d.newLow;
      deltaResolved.textContent = d.resolvedCount;

      setGauge(calcRiskPct(d));

      const total = Math.max(1, d.newCritical + d.newHigh + d.newMedium + d.newLow);
      setRing('critical', d.newCritical,  total);
      setRing('high',     d.newHigh,      total);
      setRing('medium',   d.newMedium,    total);
      setRing('low',      d.newLow,       total);
      setRing('resolved', d.resolvedCount, Math.max(1, d.resolvedCount + total));

      elTrendBadge.textContent = d.trend || '—';
      elUnresolved.textContent = state.unresolvedCount + ' open';
      elBlocking.style.display = state.hasBlocking ? 'inlineinline' : 'none';

      renderGroups(state.groups);
      renderHotspots(state.hotspots || []);
    }

    function renderGroups(groups) {
      if (!groups || groups.length === 0) {
        elFindings.innerHTML =
          '<div class="empty"><div class="empty-icon">🛡</div>' +
          '<div>No findings — run a scan</div>' +
          '<div class="empty-hint">Click Scan to detect vulnerabilities</div></div>';
        return;
      }
      elFindings.innerHTML = '';
      for (const g of groups) {
        const hdr = document.createElement('div');
        hdr.className = 'g-header';
        hdr.textContent = g.label;
        elFindings.appendChild(hdr);

        for (const f of g.findings) {
          const st = (f.status || 'open').toLowerCase();
          const isResolved = st === 'resolved' || st === 'false-positive';
          const isAcked    = st === 'acknowledged';

          // ── Wrapper holds the row + the slide-down drawer ──
          const wrap = document.createElement('div');
          wrap.className = 'finding-wrap';

          const row = document.createElement('div');
          row.className = 'finding-row' + (isResolved ? ' row-resolved' : isAcked ? ' row-acked' : '');
          const sev = (f.severity || 'info').toLowerCase();
          row.innerHTML =
            '<span class="f-chevron">▶</span>' +
            '<span class="sev-dot ' + sev + '"></span>' +
            '<span class="f-cat">'  + escHtml(f.category)    + '</span>' +
            '<span class="f-desc">' + escHtml(f.description) + '</span>';

          const acts = document.createElement('span');
          acts.className = 'f-actions';

          // ── Resolve drawer ──
          const drawer = document.createElement('div');
          drawer.className = 'resolve-drawer';

          const toggleDrawer = (open) => {
            if (open) {
              drawer.classList.add('open');
              resBtn && (resBtn.textContent = 'Cancel');
            } else {
              drawer.classList.remove('open');
              resBtn && (resBtn.textContent = 'Resolve');
            }
          };

          const buildDrawer = () => {
            drawer.innerHTML = '';
            const title = document.createElement('div');
            title.className = 'rd-title';
            title.textContent = 'Fix this issue, then mark as resolved';
            drawer.appendChild(title);

            if (f.suggestedFix) {
              const fixLabel = document.createElement('div');
              fixLabel.className = 'rd-cwe';
              fixLabel.textContent = 'How to fix' + (f.cwe ? ' · ' + f.cwe : '') + ':';
              drawer.appendChild(fixLabel);
              const fix = document.createElement('div');
              fix.className = 'rd-fix';
              fix.textContent = f.suggestedFix;
              drawer.appendChild(fix);
            } else if (f.cwe) {
              const cweEl = document.createElement('div');
              cweEl.className = 'rd-cwe';
              cweEl.textContent = 'Reference: ' + f.cwe;
              drawer.appendChild(cweEl);
            }

            if (f.affectedFiles && f.affectedFiles.length > 0) {
              const filesLabel = document.createElement('div');
              filesLabel.className = 'rd-cwe';
              filesLabel.textContent = 'Affected file' + (f.affectedFiles.length > 1 ? 's' : '') + ':';
              drawer.appendChild(filesLabel);
              const filesList = document.createElement('div');
              filesList.className = 'rd-files';
              for (const filePath of f.affectedFiles) {
                const fileRow = document.createElement('div');
                fileRow.className = 'rd-file-row';
                const fileName = filePath.split('/').pop() || filePath;
                const fileLink = document.createElement('button');
                fileLink.className = 'rd-file-link';
                fileLink.title = filePath;
                fileLink.textContent = '↗ ' + fileName;
                fileLink.addEventListener('click', e => {
                  e.stopPropagation();
                  vscode.postMessage({ type: 'openFinding', findingId: f.id });
                });
                fileRow.appendChild(fileLink);
                filesList.appendChild(fileRow);
              }
              drawer.appendChild(filesList);
            }

            const note = document.createElement('textarea');
            note.className = 'rd-note';
            note.placeholder = 'Optional: describe what you changed to fix this…';
            note.rows = 2;
            drawer.appendChild(note);

            const rdActs = document.createElement('div');
            rdActs.className = 'rd-actions';

            const autoFixBtn = document.createElement('button');
            autoFixBtn.className = 'rd-confirm';
            autoFixBtn.textContent = '⚡ Auto-fix';
            autoFixBtn.addEventListener('click', e => {
              e.stopPropagation();
              autoFixBtn.disabled = true;
              autoFixBtn.textContent = 'Analyzing…';
              autoFixBtn.classList.add('rd-loading');
              if (manualBtn) manualBtn.disabled = true;
              vscode.postMessage({ type: 'autoFixFinding', findingId: f.id });
            });

            const manualBtn = document.createElement('button');
            manualBtn.className = 'rd-manual';
            manualBtn.textContent = 'Mark as Fixed';
            manualBtn.title = 'Skip auto-fix and mark this as manually resolved';
            manualBtn.addEventListener('click', e => {
              e.stopPropagation();
              manualBtn.disabled = true;
              row.classList.add('row-resolved');
              row.classList.remove('row-acked');
              drawer.classList.remove('open');
              acts.innerHTML = '<span class="f-status-tag resolved">✓ resolved</span>';
              vscode.postMessage({ type: 'resolveFinding', findingId: f.id });
            });

            const cancelBtn = document.createElement('button');
            cancelBtn.className = 'rd-cancel';
            cancelBtn.textContent = 'Cancel';
            cancelBtn.addEventListener('click', e => {
              e.stopPropagation();
              toggleDrawer(false);
            });

            rdActs.appendChild(autoFixBtn);
            rdActs.appendChild(manualBtn);
            rdActs.appendChild(cancelBtn);
            drawer.appendChild(rdActs);

            // Store references for message-driven state updates
            drawer._autoFixBtn = autoFixBtn;
            drawer._manualBtn = manualBtn;
            drawer._findingId = f.id;
          };

          let resBtn = null;

          if (isResolved) {
            const tag = document.createElement('span');
            tag.className = 'f-status-tag resolved';
            tag.textContent = '✓ resolved';
            acts.appendChild(tag);
          } else if (isAcked) {
            const tag = document.createElement('span');
            tag.className = 'f-status-tag acknowledged';
            tag.textContent = 'acked';
            acts.appendChild(tag);
            resBtn = document.createElement('button');
            resBtn.textContent = 'Resolve';
            resBtn.addEventListener('click', e => {
              e.stopPropagation();
              const isOpen = drawer.classList.contains('open');
              if (isOpen) {
                toggleDrawer(false);
              } else {
                buildDrawer();
                toggleDrawer(true);
              }
            });
            acts.appendChild(resBtn);
          } else {
            const ackBtn = document.createElement('button');
            ackBtn.textContent = 'Ack';
            ackBtn.addEventListener('click', e => {
              e.stopPropagation();
              ackBtn.disabled = true;
              if (resBtn) resBtn.disabled = true;
              drawer.classList.remove('open');
              row.classList.add('row-acked');
              acts.innerHTML = '';
              const tag = document.createElement('span');
              tag.className = 'f-status-tag acknowledged';
              tag.textContent = 'acked';
              acts.appendChild(tag);
              const newRes = document.createElement('button');
              newRes.textContent = 'Resolve';
              newRes.addEventListener('click', ev => {
                ev.stopPropagation();
                const isOpen = drawer.classList.contains('open');
                if (isOpen) {
                  drawer.classList.remove('open');
                  newRes.textContent = 'Resolve';
                } else {
                  buildDrawer();
                  toggleDrawer(true);
                  newRes.textContent = 'Cancel';
                }
              });
              acts.appendChild(newRes);
              vscode.postMessage({ type: 'acknowledgeFinding', findingId: f.id });
            });
            resBtn = document.createElement('button');
            resBtn.textContent = 'Resolve';
            resBtn.addEventListener('click', e => {
              e.stopPropagation();
              const isOpen = drawer.classList.contains('open');
              if (isOpen) {
                toggleDrawer(false);
              } else {
                buildDrawer();
                toggleDrawer(true);
              }
            });
            acts.appendChild(ackBtn);
            acts.appendChild(resBtn);
          }

          row.appendChild(acts);

          // ── Detail expansion panel (shown on row click) ──
          const detailPanel = document.createElement('div');
          detailPanel.className = 'detail-panel';

          function buildDetailPanel() {
            detailPanel.innerHTML = '';

            // Full description
            const desc = document.createElement('div');
            desc.className = 'dp-description';
            desc.textContent = f.description;
            detailPanel.appendChild(desc);

            // Metadata badges
            const meta = document.createElement('div');
            meta.className = 'dp-meta';
            const sevBadge = document.createElement('span');
            sevBadge.className = 'dp-meta-item';
            sevBadge.textContent = (f.severity || 'INFO').toUpperCase();
            meta.appendChild(sevBadge);
            const catBadge = document.createElement('span');
            catBadge.className = 'dp-meta-item';
            catBadge.textContent = f.category;
            meta.appendChild(catBadge);
            if (f.cwe) {
              const cweBadge = document.createElement('span');
              cweBadge.className = 'dp-meta-item';
              cweBadge.textContent = f.cwe;
              meta.appendChild(cweBadge);
            }
            detailPanel.appendChild(meta);

            // Suggested fix
            if (f.suggestedFix) {
              const fixLabel = document.createElement('div');
              fixLabel.className = 'dp-section-label';
              fixLabel.textContent = 'Suggested Fix';
              detailPanel.appendChild(fixLabel);
              const fix = document.createElement('div');
              fix.className = 'dp-fix';
              fix.textContent = f.suggestedFix;
              detailPanel.appendChild(fix);
            }

            // Affected files
            if (f.affectedFiles && f.affectedFiles.length > 0) {
              const filesLabel = document.createElement('div');
              filesLabel.className = 'dp-section-label';
              filesLabel.textContent = 'Affected Files';
              detailPanel.appendChild(filesLabel);
              const filesList = document.createElement('div');
              filesList.className = 'dp-files';
              for (const fp of f.affectedFiles) {
                const link = document.createElement('button');
                link.className = 'dp-file-link';
                link.textContent = fp;
                link.title = 'Open ' + fp;
                link.addEventListener('click', e => {
                  e.stopPropagation();
                  vscode.postMessage({ type: 'openFinding', findingId: f.id });
                });
                filesList.appendChild(link);
              }
              detailPanel.appendChild(filesList);
            }
          }

          row.addEventListener('click', () => {
            const isOpen = detailPanel.classList.contains('open');
            if (isOpen) {
              detailPanel.classList.remove('open');
              row.classList.remove('expanded');
            } else {
              buildDetailPanel();
              detailPanel.classList.add('open');
              row.classList.add('expanded');
            }
          });
          wrap.appendChild(row);
          wrap.appendChild(detailPanel);
          wrap.appendChild(drawer);
          elFindings.appendChild(wrap);
        }
      }
    }

    function renderHotspots(hotspots) {
      if (!hotspots || hotspots.length === 0) {
        elHotspotsWrap.style.display = 'none';
        return;
      }
      elHotspotsWrap.style.display = 'blockblock';
      elHotspots.innerHTML = '';
      for (const h of hotspots) {
        const row = document.createElement('div');
        row.className = 'hotspot-row';
        row.innerHTML =
          '<span class="sev-dot ' + (h.maxSeverity || '').toLowerCase() + '"></span>' +
          '<span class="h-file">'  + escHtml(h.filePath)   + '</span>' +
          '<span class="h-count">' + h.findingCount        + '</span>';
        elHotspots.appendChild(row);
      }
    }

    // ── Filters ───────────────────────────────────────────────
    function buildFilter() {
      const c = {};
      if (elFilterSev.value)     c.severities        = [elFilterSev.value];
      if (elFilterUnres.checked) c.unresolvedOnly     = true;
      if (elFilterBranch.checked)c.currentBranchOnly  = true;
      if (elFilterAI.checked)    c.aiGeneratedOnly    = true;
      vscode.postMessage(Object.keys(c).length
        ? { type: 'applyFilter', criteria: c }
        : { type: 'clearFilter' });
    }

    elFilterSev.addEventListener('change',    buildFilter);
    elFilterUnres.addEventListener('change',   buildFilter);
    elFilterBranch.addEventListener('change',  buildFilter);
    elFilterAI.addEventListener('change',      buildFilter);

    $('btn-clear-filter').addEventListener('click', () => {
      elFilterSev.value = '';
      elFilterUnres.checked = elFilterBranch.checked = elFilterAI.checked = false;
      vscode.postMessage({ type: 'clearFilter' });
    });

    $('btn-scan').addEventListener('click',     () => vscode.postMessage({ type: 'requestScan' }));
    $('btn-baseline').addEventListener('click', () => vscode.postMessage({ type: 'setBaseline' }));

    // ── Message handling ──────────────────────────────────────
    window.addEventListener('message', event => {
      const msg = event.data;
      if (typeof msg !== 'object' || msg === null) return;
      switch (msg.type) {
        case 'dashboardState': renderDashboard(msg); break;
        case 'scanStarted':
          elScanning.style.display = 'flex';
          $('btn-scan').disabled = true;
          break;
        case 'scanComplete':
          elScanning.style.display = 'none';
          $('btn-scan').disabled = false;
          break;
        case 'filterResult': renderGroups(msg.groups); break;
        case 'fixStarted':
          updateDrawerForFinding(msg.findingId, 'started');
          break;
        case 'fixApplied':
          updateDrawerForFinding(msg.findingId, 'applied', msg.filesChanged);
          break;
        case 'fixFailed':
          updateDrawerForFinding(msg.findingId, 'failed', null, msg.reason);
          break;
      }
    });

    function updateDrawerForFinding(findingId, status, filesChanged, reason) {
      const drawers = document.querySelectorAll('.resolve-drawer');
      for (const d of drawers) {
        if (d._findingId !== findingId) continue;
        const btn = d._autoFixBtn;
        const manual = d._manualBtn;
        if (status === 'started') {
          if (btn) { btn.disabled = true; btn.textContent = 'Analyzing…'; btn.classList.add('rd-loading'); }
          if (manual) manual.disabled = true;
        } else if (status === 'applied') {
          if (btn) { btn.classList.remove('rd-loading'); btn.textContent = '✓ Fixed'; }
          const wrap = d.closest('.finding-wrap');
          if (wrap) {
            const row = wrap.querySelector('.finding-row');
            if (row) { row.classList.add('row-resolved'); row.classList.remove('row-acked'); }
            const acts = wrap.querySelector('.f-actions');
            if (acts) acts.innerHTML = '<span class="f-status-tag resolved">✓ auto-fixed</span>';
          }
          const result = document.createElement('div');
          result.className = 'rd-result rd-result-ok';
          result.textContent = 'Fixed ' + (filesChanged || []).join(', ');
          d.appendChild(result);
          setTimeout(() => { d.classList.remove('open'); }, 2000);
        } else if (status === 'failed') {
          if (btn) { btn.classList.remove('rd-loading'); btn.textContent = '⚡ Auto-fix'; btn.disabled = false; }
          if (manual) manual.disabled = false;
          const result = document.createElement('div');
          result.className = 'rd-result rd-result-err';
          result.textContent = reason || 'Auto-fix failed.';
          d.appendChild(result);
          setTimeout(() => result.remove(), 5000);
        }
      }
    }

    // ── Utility ───────────────────────────────────────────────
    function escHtml(s) {
      return String(s)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
    }

    vscode.postMessage({ type: 'ready' });
  </script>
</body>
</html>`;
}
