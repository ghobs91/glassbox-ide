// ---------------------------------------------------------------------------
// System Map Webview HTML Generator
// ---------------------------------------------------------------------------
// Generates the HTML for the System Map graph visualization editor pane.
// Renders: toolbar with derive/filter controls, summary stats, interactive
// node graph (CSS-based force layout placeholder — real D3/Cytoscape in
// Phase 9), node detail sidebar, trust boundary overlays, edge rendering.
// ---------------------------------------------------------------------------

/**
 * Generate the HTML document for the system map webview.
 *
 * @param nonce - Per-session random nonce. Must be alphanumeric/base64.
 *   Caller generates via crypto.randomBytes(16).toString('hex').
 */
export function getSystemMapWebviewHtml(nonce: string): string {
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
  <title>System Map</title>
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
      --success-fg: var(--vscode-testing-iconPassed, #73c991);
      --warning-fg: var(--vscode-inputValidation-warningForeground, #cca700);
      --error-fg: var(--vscode-inputValidation-errorForeground, #f48771);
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
      flex-wrap: wrap;
    }

    #toolbar h1 { font-size: 14px; font-weight: 600; margin: 0; }

    .toolbar-spacer { flex: 1; }

    select {
      background: var(--input-bg); border: 1px solid var(--border);
      color: var(--input-fg); font-size: 12px; padding: 4px 6px; border-radius: 2px;
    }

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

    .badge {
      font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 10px;
      background: var(--badge-bg); color: var(--badge-fg);
    }

    label { font-size: 11px; display: flex; align-items: center; gap: 4px; }

    /* ── Summary bar ────────────────────────────────────────── */
    #summary-bar {
      display: flex;
      gap: 12px;
      padding: 6px 16px;
      border-bottom: 1px solid var(--border);
      font-size: 11px;
      opacity: 0.8;
    }
    .summary-item { display: flex; align-items: center; gap: 4px; }
    .summary-value { font-weight: 600; }

    /* ── Main layout ────────────────────────────────────────── */
    #main {
      display: flex;
      flex: 1;
      overflow: hidden;
    }

    /* ── Graph canvas ───────────────────────────────────────── */
    #graph-canvas {
      flex: 1;
      position: relative;
      overflow: auto;
      padding: 24px;
    }

    #graph-container {
      position: relative;
      min-width: 600px;
      min-height: 400px;
    }

    .graph-node {
      position: absolute;
      padding: 8px 14px;
      border-radius: 6px;
      border: 2px solid var(--border);
      background: var(--section-bg);
      cursor: pointer;
      font-size: 12px;
      white-space: nowrap;
      transition: border-color 0.15s, box-shadow 0.15s;
      z-index: 1;
    }
    .graph-node:hover { border-color: var(--btn-bg); }
    .graph-node.selected {
      border-color: var(--btn-bg);
      box-shadow: 0 0 0 2px var(--btn-bg);
    }
    .graph-node.highlighted {
      border-color: var(--warning-fg);
      box-shadow: 0 0 0 2px var(--warning-fg);
    }
    .graph-node .node-icon { margin-right: 6px; }
    .graph-node .node-label { font-weight: 500; }
    .graph-node .node-kind {
      font-size: 10px; opacity: 0.6; display: block; margin-top: 2px;
    }

    /* Kind-based colors */
    .graph-node[data-kind="module"] { border-left: 3px solid #569cd6; }
    .graph-node[data-kind="service"] { border-left: 3px solid #4ec9b0; }
    .graph-node[data-kind="api"] { border-left: 3px solid #dcdcaa; }
    .graph-node[data-kind="database"] { border-left: 3px solid #ce9178; }
    .graph-node[data-kind="file"] { border-left: 3px solid #9cdcfe; }
    .graph-node[data-kind="external-dependency"] { border-left: 3px solid #c586c0; }

    /* ── Edges (SVG overlay) ───────────────────────────────── */
    #edge-layer {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      z-index: 0;
    }
    .edge-line { stroke: var(--border); stroke-width: 1.5; fill: none; }
    .edge-line.import { stroke: #569cd6; stroke-dasharray: none; }
    .edge-line.call { stroke: #4ec9b0; stroke-dasharray: 5,3; }
    .edge-line.data-flow { stroke: #dcdcaa; stroke-dasharray: 2,2; }
    .edge-line.trust-boundary { stroke: #c586c0; stroke-dasharray: 8,4; }

    .edge-label {
      font-size: 10px; fill: var(--fg); opacity: 0.6;
    }

    /* ── Trust boundary overlay ─────────────────────────────── */
    .trust-boundary-box {
      position: absolute;
      border: 2px dashed #c586c0;
      border-radius: 10px;
      background: rgba(197, 134, 192, 0.05);
      z-index: 0;
      padding: 8px;
    }
    .trust-boundary-label {
      position: absolute;
      top: -10px;
      left: 12px;
      background: var(--bg);
      padding: 0 6px;
      font-size: 10px;
      font-weight: 600;
      color: #c586c0;
    }

    /* ── Node detail panel ──────────────────────────────────── */
    #detail-panel {
      width: 280px;
      border-left: 1px solid var(--border);
      background: var(--section-bg);
      overflow-y: auto;
      padding: 12px;
      display: none;
      flex-shrink: 0;
    }
    #detail-panel.visible { display: block; }

    #detail-panel h2 { font-size: 14px; font-weight: 600; margin: 0 0 8px; }
    #detail-panel .detail-row {
      display: flex; justify-content: space-between;
      padding: 4px 0; font-size: 12px; border-bottom: 1px solid var(--border);
    }
    #detail-panel .detail-label { opacity: 0.7; }
    #detail-panel .detail-value { font-weight: 500; }

    .connection-list { margin: 8px 0; padding: 0; list-style: none; }
    .connection-list li {
      padding: 3px 0; font-size: 12px; cursor: pointer;
    }
    .connection-list li:hover { color: var(--btn-bg); }

    .detail-actions { display: flex; gap: 6px; margin-top: 12px; }

    /* ── Loading / empty ────────────────────────────────────── */
    #loading { display: none; padding: 40px; text-align: center; opacity: 0.7; }
    #empty-state {
      display: flex; flex-direction: column; align-items: center;
      justify-content: center; flex: 1; gap: 12px; opacity: 0.7;
      text-align: center; padding: 40px;
    }
    #empty-state .empty-icon { font-size: 48px; }

    /* ── Legend ──────────────────────────────────────────────── */
    #legend {
      display: flex; gap: 12px; padding: 6px 16px;
      border-top: 1px solid var(--border);
      font-size: 10px; opacity: 0.7; flex-shrink: 0;
      flex-wrap: wrap;
    }
    .legend-item { display: flex; align-items: center; gap: 4px; }
    .legend-swatch {
      width: 14px; height: 3px; border-radius: 1px;
    }
    /* Legend swatch colors — avoids inline style CSP violations */
    .ls-import { background: #569cd6; }
    .ls-call { background: #4ec9b0; }
    .ls-dataflow { background: #dcdcaa; }
    .ls-trust { background: #c586c0; }
    /* Initially-hidden elements */
    #graph-container { display: none; }
    .section-title-mt { margin-top: 12px; }
    /* Legend swatch colors — avoids inline style CSP violations */
    .ls-import { background: #569cd6; }
    .ls-call { background: #4ec9b0; }
    .ls-dataflow { background: #dcdcaa; }
    .ls-trust { background: #c586c0; }
    /* Initially-hidden elements */
    #graph-container { display: none; }
    .section-title-mt { margin-top: 12px; }
  </style>
</head>
<body>
  <div id="root">
    <div id="toolbar">
      <h1>System Map</h1>
      <div class="toolbar-spacer"></div>
      <label>Node:
        <select id="filter-kind">
          <option value="all">All kinds</option>
          <option value="module">Modules</option>
          <option value="service">Services</option>
          <option value="api">APIs</option>
          <option value="database">Databases</option>
          <option value="file">Files</option>
          <option value="external-dependency">External Deps</option>
        </select>
      </label>
      <label>Edge:
        <select id="filter-edge-kind">
          <option value="all">All edges</option>
          <option value="import">Import</option>
          <option value="call">Call</option>
          <option value="data-flow">Data Flow</option>
          <option value="trust-boundary">Trust Boundary</option>
        </select>
      </label>
      <button id="btn-derive">Derive Map</button>
    </div>

    <div id="summary-bar">
      <span class="summary-item"><span class="summary-value" id="stat-nodes">0</span> nodes</span>
      <span class="summary-item"><span class="summary-value" id="stat-edges">0</span> edges</span>
      <span class="summary-item"><span class="summary-value" id="stat-boundaries">0</span> boundaries</span>
      <span class="summary-item"><span class="summary-value" id="stat-modules">0</span> modules</span>
      <span class="summary-item"><span class="summary-value" id="stat-external">0</span> external</span>
    </div>

    <div id="loading">Deriving system map…</div>

    <div id="main">
      <div id="graph-canvas">
        <div id="empty-state">
          <div class="empty-icon">🗺️</div>
          <div>No system map derived yet.</div>
          <button id="btn-derive-empty">Derive System Map</button>
        </div>
        <div id="graph-container">
          <svg id="edge-layer"></svg>
        </div>
      </div>
 section-title-mt
      <div id="detail-panel">
        <h2 id="detail-title">—</h2>
        <div class="detail-row"><span class="detail-label">Kind</span><span class="detail-value" id="detail-kind">—</span></div>
        <div class="detail-row"><span class="detail-label">ID</span><span class="detail-value" id="detail-id">—</span></div>
        <div class="detail-row"><span class="detail-label">File</span><span class="detail-value" id="detail-file">—</span></div>
        <div class="detail-row"><span class="detail-label">Connections</span><span class="detail-value" id="detail-connections">0</span></div>

        <p class="section-title section-title-mt">Connected Nodes</p>
        <ul class="connection-list" id="detail-connections-list"></ul>

        <div class="detail-actions"> ls-import"></span> Import</span>
      <span class="legend-item"><span class="legend-swatch ls-call"></span> Call</span>
      <span class="legend-item"><span class="legend-swatch ls-dataflow"></span> Data Flow</span>
      <span class="legend-item"><span class="legend-swatch ls-trust
      </div>
    </div>

    <div id="legend">
      <span class="legend-item"><span class="legend-swatch ls-import"></span> Import</span>
      <span class="legend-item"><span class="legend-swatch ls-call"></span> Call</span>
      <span class="legend-item"><span class="legend-swatch ls-dataflow"></span> Data Flow</span>
      <span class="legend-item"><span class="legend-swatch ls-trust"></span> Trust Boundary</span>
    </div>
  </div>

  <script nonce="${nonce}">
    (function() {
      const vscode = acquireVsCodeApi();

      // ── State ──────────────────────────────────────────────
      let nodes = [];
      let edges = [];
      let trustBoundaries = [];
      let selectedNodeId = null;
      let highlightedNodeIds = new Set();
      let filterKind = 'all';
      let filterEdgeKind = 'all';

      // ── DOM refs ───────────────────────────────────────────
      const $graphCanvas = document.getElementById('graph-canvas');
      const $graphContainer = document.getElementById('graph-container');
      const $edgeLayer = document.getElementById('edge-layer');
      const $emptyState = document.getElementById('empty-state');
      const $loading = document.getElementById('loading');
      const $main = document.getElementById('main');
      const $detailPanel = document.getElementById('detail-panel');
      const $filterKind = document.getElementById('filter-kind');
      const $filterEdgeKind = document.getElementById('filter-edge-kind');

      // ── Kind icons ─────────────────────────────────────────
      const KIND_ICONS = {
        'module': '📦',
        'service': '⚙️',
        'file': '📄',
        'external-dependency': '🔗',
        'database': '🗄️',
        'api': '🌐',
      };

      // ── Message handling ───────────────────────────────────
      window.addEventListener('message', function(event) {
        const msg = event.data;
        if (!msg || !msg.type) return;

        switch (msg.type) {
          case 'mapState':
            nodes = msg.nodes || [];
            edges = msg.edges || [];
            trustBoundaries = msg.trustBoundaries || [];
            updateSummary(msg.summary || {});
            $loading.style.display = 'none';
            $main.style.display = 'flex';
            renderGraph();
            break;
          case 'nodeHighlighted':
            selectedNodeId = msg.nodeId;
            renderGraph();
            showDetail(msg.nodeId);
            break;
          case 'impactResult':
            highlightedNodeIds = new Set(msg.affectedNodeIds || []);
            highlightedNodeIds.add(msg.nodeId);
            renderGraph();
            break;
          case 'loading':
            $loading.style.display = 'block';
            $main.style.display = 'none';
            break;
          case 'cleared':
            nodes = [];
            edges = [];
            trustBoundaries = [];
            selectedNodeId = null;
            highlightedNodeIds.clear();
            updateSummary({});
            renderGraph();
            break;
        }
      });

      // ── Toolbar events ─────────────────────────────────────
      document.getElementById('btn-derive').addEventListener('click', function() {
        vscode.postMessage({ type: 'deriveMap', rootPath: '.' });
      });
      document.getElementById('btn-derive-empty').addEventListener('click', function() {
        vscode.postMessage({ type: 'deriveMap', rootPath: '.' });
      });

      $filterKind.addEventListener('change', function() {
        filterKind = this.value;
        vscode.postMessage({ type: 'filterByKind', kind: filterKind });
        renderGraph();
      });
      $filterEdgeKind.addEventListener('change', function() {
        filterEdgeKind = this.value;
        vscode.postMessage({ type: 'filterByEdgeKind', kind: filterEdgeKind });
        renderGraph();
      });

      document.getElementById('btn-show-impact').addEventListener('click', function() {
        if (selectedNodeId) {
          vscode.postMessage({ type: 'showImpact', nodeId: selectedNodeId });
        }
      });
      document.getElementById('btn-open-file').addEventListener('click', function() {
        var node = nodes.find(function(n) { return n.id === selectedNodeId; });
        if (node && node.filePath) {
          vscode.postMessage({ type: 'openFile', filePath: node.filePath });
        }
      });

      // ── Summary update ─────────────────────────────────────
      function updateSummary(s) {
        document.getElementById('stat-nodes').textContent = s.nodeCount || 0;
        document.getElementById('stat-edges').textContent = s.edgeCount || 0;
        document.getElementById('stat-boundaries').textContent = s.trustBoundaryCount || 0;
        document.getElementById('stat-modules').textContent = s.moduleCount || 0;
        document.getElementById('stat-external').textContent = s.externalDepCount || 0;
      }

      // ── Graph rendering ────────────────────────────────────
      function renderGraph() {
        var filteredNodes = filterKind === 'all'
          ? nodes
          : nodes.filter(function(n) { return n.kind === filterKind; });

        var nodeIdSet = new Set(filteredNodes.map(function(n) { return n.id; }));

        var filteredEdges = edges.filter(function(e) {
          var kindMatch = filterEdgeKind === 'all' || e.kind === filterEdgeKind;
          return kindMatch && nodeIdSet.has(e.sourceNodeId) && nodeIdSet.has(e.targetNodeId);
        });

        if (filteredNodes.length === 0) {
          $emptyState.style.display = 'flex';
          $graphContainer.style.display = 'none';
          $detailPanel.classList.remove('visible');
          return;
        }

        $emptyState.style.display = 'none';
        $graphContainer.style.display = 'block';

        // Clear previous nodes (keep SVG)
        var existingNodes = $graphContainer.querySelectorAll('.graph-node');
        existingNodes.forEach(function(el) { el.remove(); });

        var existingBoundaries = $graphContainer.querySelectorAll('.trust-boundary-box');
        existingBoundaries.forEach(function(el) { el.remove(); });

        // Simple grid layout — real force-directed layout in Phase 9
        var cols = Math.max(3, Math.ceil(Math.sqrt(filteredNodes.length)));
        var cellW = 200;
        var cellH = 80;
        var padding = 30;
        var nodePositions = {};

        filteredNodes.forEach(function(node, i) {
          var col = i % cols;
          var row = Math.floor(i / cols);
          var x = padding + col * cellW;
          var y = padding + row * cellH;
          nodePositions[node.id] = { x: x, y: y, w: 150, h: 48 };

          var div = document.createElement('div');
          div.className = 'graph-node';
          if (node.id === selectedNodeId) div.className += ' selected';
          if (highlightedNodeIds.has(node.id)) div.className += ' highlighted';
          div.setAttribute('data-kind', node.kind);
          div.setAttribute('data-id', node.id);
          div.style.left = x + 'px';
          div.style.top = y + 'px';

          var icon = KIND_ICONS[node.kind] || '❓';
          div.innerHTML =
            '<span class="node-icon">' + icon + '</span>' +
            '<span class="node-label">' + escapeHtml(node.label) + '</span>' +
            '<span class="node-kind">' + escapeHtml(node.kind) + '</span>';

          div.addEventListener('click', function() {
            selectedNodeId = node.id;
            vscode.postMessage({ type: 'selectNode', nodeId: node.id });
            renderGraph();
            showDetail(node.id);
          });

          $graphContainer.appendChild(div);
        });

        // Update container size
        var maxX = 0, maxY = 0;
        Object.keys(nodePositions).forEach(function(id) {
          var p = nodePositions[id];
          if (p.x + p.w > maxX) maxX = p.x + p.w;
          if (p.y + p.h > maxY) maxY = p.y + p.h;
        });
        $graphContainer.style.width = (maxX + padding) + 'px';
        $graphContainer.style.height = (maxY + padding) + 'px';

        // Render edges
        $edgeLayer.setAttribute('width', maxX + padding);
        $edgeLayer.setAttribute('height', maxY + padding);
        $edgeLayer.innerHTML = '';

        filteredEdges.forEach(function(edge) {
          var src = nodePositions[edge.sourceNodeId];
          var tgt = nodePositions[edge.targetNodeId];
          if (!src || !tgt) return;

          var line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
          line.setAttribute('x1', src.x + src.w / 2);
          line.setAttribute('y1', src.y + src.h / 2);
          line.setAttribute('x2', tgt.x + tgt.w / 2);
          line.setAttribute('y2', tgt.y + tgt.h / 2);
          line.setAttribute('class', 'edge-line ' + edge.kind);
          $edgeLayer.appendChild(line);
        });

        // Render trust boundaries
        trustBoundaries.forEach(function(boundary) {
          var bNodeIds = boundary.containedNodeIds || [];
          var bNodes = bNodeIds.map(function(id) { return nodePositions[id]; }).filter(Boolean);
          if (bNodes.length === 0) return;

          var minX = Infinity, minY = Infinity, bMaxX = 0, bMaxY = 0;
          bNodes.forEach(function(p) {
            if (p.x < minX) minX = p.x;
            if (p.y < minY) minY = p.y;
            if (p.x + p.w > bMaxX) bMaxX = p.x + p.w;
            if (p.y + p.h > bMaxY) bMaxY = p.y + p.h;
          });

          var box = document.createElement('div');
          box.className = 'trust-boundary-box';
          box.style.left = (minX - 10) + 'px';
          box.style.top = (minY - 10) + 'px';
          box.style.width = (bMaxX - minX + 20) + 'px';
          box.style.height = (bMaxY - minY + 20) + 'px';
          box.innerHTML = '<span class="trust-boundary-label">' + escapeHtml(boundary.label) + '</span>';
          $graphContainer.appendChild(box);
        });
      }

      // ── Detail panel ───────────────────────────────────────
      function showDetail(nodeId) {
        var node = nodes.find(function(n) { return n.id === nodeId; });
        if (!node) {
          $detailPanel.classList.remove('visible');
          return;
        }

        document.getElementById('detail-title').textContent = node.label;
        document.getElementById('detail-kind').textContent = node.kind;
        document.getElementById('detail-id').textContent = node.id;
        document.getElementById('detail-file').textContent = node.filePath || '—';

        var connectedEdges = edges.filter(function(e) {
          return e.sourceNodeId === nodeId || e.targetNodeId === nodeId;
        });
        document.getElementById('detail-connections').textContent = connectedEdges.length;

        var $list = document.getElementById('detail-connections-list');
        $list.innerHTML = '';
        connectedEdges.forEach(function(e) {
          var otherId = e.sourceNodeId === nodeId ? e.targetNodeId : e.sourceNodeId;
          var other = nodes.find(function(n) { return n.id === otherId; });
          if (!other) return;
          var li = document.createElement('li');
          var icon = KIND_ICONS[other.kind] || '❓';
          var dir = e.sourceNodeId === nodeId ? '→' : '←';
          li.textContent = dir + ' ' + icon + ' ' + other.label + ' (' + e.kind + ')';
          li.addEventListener('click', function() {
            selectedNodeId = otherId;
            vscode.postMessage({ type: 'selectNode', nodeId: otherId });
            renderGraph();
            showDetail(otherId);
          });
          $list.appendChild(li);
        });

        document.getElementById('btn-open-file').disabled = !node.filePath;
        $detailPanel.classList.add('visible');
      }

      // ── Utilities ──────────────────────────────────────────
      function escapeHtml(str) {
        var div = document.createElement('div');
        div.appendChild(document.createTextNode(str));
        return div.innerHTML;
      }

      // ── Init ───────────────────────────────────────────────
      vscode.postMessage({ type: 'ready' });
    })();
  </script>
</body>
</html>`;
}
