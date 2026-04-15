// ---------------------------------------------------------------------------
// System Map Detail Webview HTML Generator
// ---------------------------------------------------------------------------
// Generates the HTML for the node detail / impact analysis panel. Renders:
// node metadata, connected edges, trust boundary membership, dependency
// impact list, call graph tree, data flow paths.
// ---------------------------------------------------------------------------

/**
 * Generate the HTML document for the system map detail webview.
 *
 * @param nonce - Per-session random nonce. Must be alphanumeric/base64.
 *   Caller generates via crypto.randomBytes(16).toString('hex').
 */
export function getSystemMapDetailWebviewHtml(nonce: string): string {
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
  <title>Node Detail</title>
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
      --error-fg: var(--vscode-inputValidation-errorForeground, #f48771);
      --warning-fg: var(--vscode-inputValidation-warningForeground, #cca700);
      --success-fg: var(--vscode-testing-iconPassed, #73c991);
    }

    * { box-sizing: border-box; }
    body {
      background: var(--bg); color: var(--fg);
      font-family: var(--font); font-size: 13px;
      margin: 0; padding: 0;
    }
    #root { display: flex; flex-direction: column; height: 100vh; }

    /* ── Header ────────────────────────────────────────────── */
    #header {
      display: flex; align-items: center; gap: 10px;
      padding: 8px 16px; background: var(--section-bg);
      border-bottom: 1px solid var(--border); flex-shrink: 0;
    }
    #header h1 { font-size: 14px; font-weight: 600; margin: 0; flex: 1; }
    .kind-badge {
      font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 10px;
    }
    .kind-badge[data-kind="module"] { background: #1d3557; color: #569cd6; }
    .kind-badge[data-kind="service"] { background: #1d4b3e; color: #4ec9b0; }
    .kind-badge[data-kind="api"] { background: #3d3520; color: #dcdcaa; }
    .kind-badge[data-kind="database"] { background: #3d2b1d; color: #ce9178; }
    .kind-badge[data-kind="file"] { background: #1d3a4d; color: #9cdcfe; }
    .kind-badge[data-kind="external-dependency"] { background: #3d1d3d; color: #c586c0; }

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

    /* ── Content ───────────────────────────────────────────── */
    #content {
      flex: 1; overflow-y: auto; padding: 12px 16px;
      display: flex; flex-direction: column; gap: 16px;
    }

    /* ── Metadata grid ─────────────────────────────────────── */
    .meta-grid {
      display: grid; grid-template-columns: 120px 1fr;
      gap: 4px 12px; font-size: 12px;
    }
    .meta-label { opacity: 0.6; }
    .meta-value { font-weight: 500; }
    .meta-value.clickable { cursor: pointer; color: var(--btn-bg); }
    .meta-value.clickable:hover { text-decoration: underline; }

    /* ── Sections ──────────────────────────────────────────── */
    .section { display: flex; flex-direction: column; gap: 6px; }
    .section-title {
      font-size: 11px; font-weight: 600; text-transform: uppercase;
      letter-spacing: 0.06em; opacity: 0.7; margin: 0;
      border-bottom: 1px solid var(--border); padding-bottom: 4px;
      cursor: pointer; user-select: none;
    }
    .section-title:hover { opacity: 1; }
    .section-content { display: flex; flex-direction: column; gap: 4px; }
    .section-content.collapsed { display: none; }

    /* ── Edge list ─────────────────────────────────────────── */
    .edge-row {
      display: flex; align-items: center; gap: 8px;
      padding: 4px 8px; font-size: 12px; border-radius: 2px;
      cursor: pointer;
    }
    .edge-row:hover { background: var(--section-bg); }
    .edge-dir { font-weight: 600; min-width: 18px; text-align: center; }
    .edge-target { flex: 1; }
    .edge-kind { font-size: 11px; opacity: 0.6; }

    /* ── Impact list ───────────────────────────────────────── */
    .impact-card {
      background: var(--section-bg); border: 1px solid var(--border);
      border-radius: 4px; padding: 10px;
    }
    .impact-pkg { font-weight: 600; font-size: 13px; }
    .impact-versions { font-size: 11px; opacity: 0.7; margin-top: 2px; }
    .impact-breaking { color: var(--error-fg); font-size: 12px; margin-top: 4px; }
    .impact-advisories { color: var(--warning-fg); font-size: 12px; }
    .impact-files { font-size: 11px; opacity: 0.6; margin-top: 4px; }
    .impact-files a { color: var(--btn-bg); cursor: pointer; }
    .impact-files a:hover { text-decoration: underline; }

    /* ── Call graph ─────────────────────────────────────────── */
    .callgraph-node {
      padding: 4px 8px; font-size: 12px; border-left: 2px solid var(--border);
      margin-left: 8px;
    }
    .callgraph-ref { font-family: var(--vscode-editor-font-family, monospace); }
    .callgraph-file {
      font-size: 11px; opacity: 0.6; cursor: pointer; color: var(--btn-bg);
    }
    .callgraph-file:hover { text-decoration: underline; }
    .callgraph-callees { font-size: 11px; opacity: 0.7; }

    /* ── Data flow ─────────────────────────────────────────── */
    .flow-path {
      padding: 6px 8px; font-size: 12px; background: var(--section-bg);
      border-radius: 2px; border-left: 3px solid var(--border);
    }
    .flow-path.tainted { border-left-color: var(--error-fg); }
    .flow-source { font-weight: 600; }
    .flow-arrow { opacity: 0.5; margin: 0 4px; }
    .flow-sink { font-weight: 600; }
    .flow-through { font-size: 11px; opacity: 0.7; margin-top: 2px; }
    .flow-tainted-badge {
      font-size: 10px; font-weight: 600; color: var(--error-fg);
      margin-left: 8px;
    }

    /* ── Trust boundaries ──────────────────────────────────── */
    .boundary-row {
      display: flex; align-items: center; gap: 8px;
      padding: 4px 8px; font-size: 12px;
    }
    .boundary-icon { color: #c586c0; }

    /* ── Loading / empty ───────────────────────────────────── */
    #loading { display: none; padding: 40px; text-align: center; opacity: 0.7; }
    #empty-state { display: flex; flex-direction: column; align-items: center; justify-content: center; flex: 1; gap: 8px; opacity: 0.7; }

    /* ── Action bar ────────────────────────────────────────── */
    #action-bar {
      display: flex; gap: 6px; padding: 10px 16px;
      border-top: 1px solid var(--border); flex-shrink: 0;
    }
  </style>
</head>
<body>
  <div id="root">
    <div id="header">
      <h1 id="node-title">Node Detail</h1>
      <span id="kind-badge" class="kind-badge" data-kind="">—</span>
    </div>

    <div id="loading">Loading node data…</div>

    <div id="empty-state">
      <div>Select a node to view details.</div>
    </div>

    <div id="content" style="display:none">
      <!-- Metadata -->
      <div class="meta-grid">
        <span class="meta-label">ID</span>
        <span class="meta-value" id="meta-id">—</span>
        <span class="meta-label">Kind</span>
        <span class="meta-value" id="meta-kind">—</span>
        <span class="meta-label">File Path</span>
        <span class="meta-value clickable" id="meta-file">—</span>
        <span class="meta-label">Connections</span>
        <span class="meta-value" id="meta-connections">0</span>
      </div>

      <!-- Connected Edges -->
      <div class="section" id="section-edges">
        <p class="section-title" data-section="edges">▾ Connected Edges</p>
        <div class="section-content" id="edges-content"></div>
      </div>

      <!-- Trust Boundaries -->
      <div class="section" id="section-boundaries">
        <p class="section-title" data-section="boundaries">▾ Trust Boundaries</p>
        <div class="section-content" id="boundaries-content"></div>
      </div>

      <!-- Dependency Impact -->
      <div class="section" id="section-impact" style="display:none">
        <p class="section-title" data-section="impact">▾ Dependency Impact</p>
        <div class="section-content" id="impact-content"></div>
      </div>

      <!-- Call Graph -->
      <div class="section" id="section-callgraph" style="display:none">
        <p class="section-title" data-section="callgraph">▾ Call Graph</p>
        <div class="section-content" id="callgraph-content"></div>
      </div>

      <!-- Data Flow -->
      <div class="section" id="section-dataflow" style="display:none">
        <p class="section-title" data-section="dataflow">▾ Data Flow</p>
        <div class="section-content" id="dataflow-content"></div>
      </div>

      <!-- Metadata entries -->
      <div class="section" id="section-metadata" style="display:none">
        <p class="section-title" data-section="metadata">▾ Metadata</p>
        <div class="section-content" id="metadata-content"></div>
      </div>
    </div>

    <div id="action-bar">
      <button id="btn-impact" class="secondary">Show Impact</button>
      <button id="btn-callgraph" class="secondary">Call Graph</button>
      <button id="btn-dataflow" class="secondary">Data Flow</button>
      <button id="btn-open-file" class="secondary">Open File</button>
    </div>
  </div>

  <script nonce="${nonce}">
    (function() {
      var vscode = acquireVsCodeApi();

      var currentNode = null;
      var currentEdges = [];

      var $content = document.getElementById('content');
      var $loading = document.getElementById('loading');
      var $emptyState = document.getElementById('empty-state');

      // ── Kind icons ─────────────────────────────────────────
      var KIND_ICONS = {
        'module': '📦', 'service': '⚙️', 'file': '📄',
        'external-dependency': '🔗', 'database': '🗄️', 'api': '🌐',
      };

      var EDGE_KIND_COLORS = {
        'import': '#569cd6', 'call': '#4ec9b0',
        'data-flow': '#dcdcaa', 'trust-boundary': '#c586c0',
      };

      // ── Message handling ───────────────────────────────────
      window.addEventListener('message', function(event) {
        var msg = event.data;
        if (!msg || !msg.type) return;

        switch (msg.type) {
          case 'loadNode':
            currentNode = msg.node;
            currentEdges = msg.connectedEdges || [];
            $loading.style.display = 'none';
            $emptyState.style.display = 'none';
            $content.style.display = 'flex';
            renderNode(msg.node, msg.connectedEdges, msg.trustBoundaries);
            break;
          case 'impactAnalysis':
            renderImpact(msg.impacts || []);
            break;
          case 'callGraph':
            renderCallGraph(msg.callGraph || []);
            break;
          case 'dataFlow':
            renderDataFlow(msg.paths || []);
            break;
          case 'loading':
            $loading.style.display = 'block';
            $emptyState.style.display = 'none';
            $content.style.display = 'none';
            break;
          case 'unload':
            currentNode = null;
            currentEdges = [];
            $loading.style.display = 'none';
            $content.style.display = 'none';
            $emptyState.style.display = 'flex';
            break;
        }
      });

      // ── Render node ────────────────────────────────────────
      function renderNode(node, edges, boundaries) {
        document.getElementById('node-title').textContent = node.label;
        var badge = document.getElementById('kind-badge');
        badge.textContent = node.kind;
        badge.setAttribute('data-kind', node.kind);

        document.getElementById('meta-id').textContent = node.id;
        document.getElementById('meta-kind').textContent = (KIND_ICONS[node.kind] || '') + ' ' + node.kind;
        document.getElementById('meta-file').textContent = node.filePath || '—';
        document.getElementById('meta-connections').textContent = edges.length;

        // Edges
        var $edges = document.getElementById('edges-content');
        $edges.innerHTML = '';
        if (edges.length === 0) {
          $edges.innerHTML = '<div style="opacity:0.5;font-size:12px">No connections</div>';
        } else {
          edges.forEach(function(e) {
            var isSource = e.sourceNodeId === node.id;
            var row = document.createElement('div');
            row.className = 'edge-row';
            row.innerHTML =
              '<span class="edge-dir" style="color:' + (EDGE_KIND_COLORS[e.kind] || 'inherit') + '">' + (isSource ? '→' : '←') + '</span>' +
              '<span class="edge-target">' + escapeHtml(e.label || (isSource ? e.targetNodeId : e.sourceNodeId)) + '</span>' +
              '<span class="edge-kind">' + escapeHtml(e.kind) + '</span>';
            var targetId = isSource ? e.targetNodeId : e.sourceNodeId;
            row.addEventListener('click', function() {
              vscode.postMessage({ type: 'navigateToNode', nodeId: targetId });
            });
            $edges.appendChild(row);
          });
        }

        // Boundaries
        var $boundaries = document.getElementById('boundaries-content');
        $boundaries.innerHTML = '';
        var nodeBoundaries = (boundaries || []).filter(function(b) {
          return b.containedNodeIds && b.containedNodeIds.indexOf(node.id) >= 0;
        });
        if (nodeBoundaries.length === 0) {
          $boundaries.innerHTML = '<div style="opacity:0.5;font-size:12px">Not in any trust boundary</div>';
        } else {
          nodeBoundaries.forEach(function(b) {
            var row = document.createElement('div');
            row.className = 'boundary-row';
            row.innerHTML =
              '<span class="boundary-icon">🔒</span>' +
              '<span>' + escapeHtml(b.label) + '</span>' +
              '<span style="opacity:0.6;font-size:11px">— ' + escapeHtml(b.description) + '</span>';
            $boundaries.appendChild(row);
          });
        }

        // Metadata
        var metaKeys = Object.keys(node.metadata || {});
        var $metaSection = document.getElementById('section-metadata');
        var $metaContent = document.getElementById('metadata-content');
        if (metaKeys.length > 0) {
          $metaSection.style.display = '';
          $metaContent.innerHTML = '';
          metaKeys.forEach(function(k) {
            var row = document.createElement('div');
            row.className = 'meta-grid';
            row.innerHTML =
              '<span class="meta-label">' + escapeHtml(k) + '</span>' +
              '<span class="meta-value">' + escapeHtml(String(node.metadata[k])) + '</span>';
            $metaContent.appendChild(row);
          });
        } else {
          $metaSection.style.display = 'none';
        }

        // Reset analysis sections
        document.getElementById('section-impact').style.display = 'none';
        document.getElementById('section-callgraph').style.display = 'none';
        document.getElementById('section-dataflow').style.display = 'none';

        document.getElementById('btn-open-file').disabled = !node.filePath;
      }

      // ── Render impact ──────────────────────────────────────
      function renderImpact(impacts) {
        var $section = document.getElementById('section-impact');
        var $content = document.getElementById('impact-content');
        $section.style.display = '';
        $content.innerHTML = '';

        if (impacts.length === 0) {
          $content.innerHTML = '<div style="opacity:0.5;font-size:12px">No dependency impact detected</div>';
          return;
        }

        impacts.forEach(function(imp) {
          var card = document.createElement('div');
          card.className = 'impact-card';
          var html = '<div class="impact-pkg">' + escapeHtml(imp.packageName) + '</div>';
          html += '<div class="impact-versions">' + escapeHtml(imp.currentVersion);
          if (imp.targetVersion) html += ' → ' + escapeHtml(imp.targetVersion);
          html += '</div>';
          if (imp.breakingChanges && imp.breakingChanges.length > 0) {
            html += '<div class="impact-breaking">⚠ Breaking: ' + imp.breakingChanges.map(escapeHtml).join(', ') + '</div>';
          }
          if (imp.securityAdvisories && imp.securityAdvisories.length > 0) {
            html += '<div class="impact-advisories">🔐 ' + imp.securityAdvisories.map(escapeHtml).join(', ') + '</div>';
          }
          if (imp.affectedFiles && imp.affectedFiles.length > 0) {
            html += '<div class="impact-files">Files: ';
            imp.affectedFiles.forEach(function(f, idx) {
              if (idx > 0) html += ', ';
              html += '<a data-file="' + escapeAttr(f) + '">' + escapeHtml(f) + '</a>';
            });
            html += '</div>';
          }
          card.innerHTML = html;

          card.querySelectorAll('[data-file]').forEach(function(a) {
            a.addEventListener('click', function() {
              vscode.postMessage({ type: 'openFile', filePath: a.getAttribute('data-file') });
            });
          });

          $content.appendChild(card);
        });
      }

      // ── Render call graph ──────────────────────────────────
      function renderCallGraph(graph) {
        var $section = document.getElementById('section-callgraph');
        var $content = document.getElementById('callgraph-content');
        $section.style.display = '';
        $content.innerHTML = '';

        if (graph.length === 0) {
          $content.innerHTML = '<div style="opacity:0.5;font-size:12px">No call graph data</div>';
          return;
        }

        graph.forEach(function(node) {
          var div = document.createElement('div');
          div.className = 'callgraph-node';
          var html = '<span class="callgraph-ref">' + escapeHtml(node.functionRef) + '</span>';
          html += ' <span class="callgraph-file" data-file="' + escapeAttr(node.filePath) + '">' + escapeHtml(node.filePath) + '</span>';
          if (node.callees.length > 0) {
            html += '<div class="callgraph-callees">→ ' + node.callees.map(escapeHtml).join(', ') + '</div>';
          }
          div.innerHTML = html;

          div.querySelector('.callgraph-file').addEventListener('click', function() {
            vscode.postMessage({ type: 'openFile', filePath: node.filePath });
          });

          $content.appendChild(div);
        });
      }

      // ── Render data flow ───────────────────────────────────
      function renderDataFlow(paths) {
        var $section = document.getElementById('section-dataflow');
        var $content = document.getElementById('dataflow-content');
        $section.style.display = '';
        $content.innerHTML = '';

        if (paths.length === 0) {
          $content.innerHTML = '<div style="opacity:0.5;font-size:12px">No data flow paths</div>';
          return;
        }

        paths.forEach(function(p) {
          var div = document.createElement('div');
          div.className = 'flow-path' + (p.tainted ? ' tainted' : '');
          var html =
            '<span class="flow-source">' + escapeHtml(p.source) + '</span>' +
            '<span class="flow-arrow">→</span>' +
            '<span class="flow-sink">' + escapeHtml(p.sink) + '</span>';
          if (p.tainted) html += '<span class="flow-tainted-badge">TAINTED</span>';
          if (p.through && p.through.length > 0) {
            html += '<div class="flow-through">through: ' + p.through.map(escapeHtml).join(' → ') + '</div>';
          }
          div.innerHTML = html;
          $content.appendChild(div);
        });
      }

      // ── Section toggle ─────────────────────────────────────
      document.querySelectorAll('.section-title').forEach(function(el) {
        el.addEventListener('click', function() {
          var section = el.getAttribute('data-section');
          var content = document.getElementById(section + '-content');
          if (!content) return;
          var collapsed = content.classList.toggle('collapsed');
          el.textContent = (collapsed ? '▸ ' : '▾ ') + el.textContent.substring(2);
        });
      });

      // ── Action buttons ─────────────────────────────────────
      document.getElementById('btn-impact').addEventListener('click', function() {
        if (currentNode) vscode.postMessage({ type: 'showImpact', nodeId: currentNode.id });
      });
      document.getElementById('btn-callgraph').addEventListener('click', function() {
        if (currentNode) vscode.postMessage({ type: 'showCallGraph', nodeId: currentNode.id });
      });
      document.getElementById('btn-dataflow').addEventListener('click', function() {
        if (currentNode) vscode.postMessage({ type: 'showDataFlow', nodeId: currentNode.id });
      });
      document.getElementById('btn-open-file').addEventListener('click', function() {
        if (currentNode && currentNode.filePath) {
          vscode.postMessage({ type: 'openFile', filePath: currentNode.filePath });
        }
      });
      document.getElementById('meta-file').addEventListener('click', function() {
        if (currentNode && currentNode.filePath) {
          vscode.postMessage({ type: 'openFile', filePath: currentNode.filePath });
        }
      });

      // ── Utilities ──────────────────────────────────────────
      function escapeHtml(str) {
        var div = document.createElement('div');
        div.appendChild(document.createTextNode(str));
        return div.innerHTML;
      }
      function escapeAttr(str) {
        return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      }

      // ── Init ───────────────────────────────────────────────
      vscode.postMessage({ type: 'ready' });
    })();
  </script>
</body>
</html>`;
}
