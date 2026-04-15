#!/usr/bin/env bash
# Re-applies product.glassbox.json overlay onto product.json.
# Run this after upstream merges that touch product.json.
set -euo pipefail
VSCODE_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../.." && pwd)"
node "$(dirname "${BASH_SOURCE[0]}")/apply-product-overlay.mjs" \
  --product "$VSCODE_ROOT/product.json" \
  --overlay "$VSCODE_ROOT/product.glassbox.json"
echo "✓ product.json updated with Glassbox overlay"
