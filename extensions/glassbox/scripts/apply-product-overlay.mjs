#!/usr/bin/env node
// ---------------------------------------------------------------------------
// apply-product-overlay.mjs
//
// Merges product.glassbox.json on top of upstream product.json to produce
// the final product.json used at build time.
//
// Usage:
//   node scripts/apply-product-overlay.mjs [--upstream path] [--overlay path] [--output path]
//
// Defaults:
//   --upstream  product.json
//   --overlay   product.glassbox.json
//   --output    product.json  (overwrites upstream in-place)
// ---------------------------------------------------------------------------

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);

function flag(name, fallback) {
	const idx = args.indexOf(`--${name}`);
	return idx !== -1 && idx + 1 < args.length ? args[idx + 1] : fallback;
}

const upstreamPath = resolve(flag('upstream', 'product.json'));
const overlayPath = resolve(flag('overlay', 'product.glassbox.json'));
const outputPath = resolve(flag('output', upstreamPath));

if (!existsSync(overlayPath)) {
	console.error(`Error: overlay file not found: ${overlayPath}`);
	process.exit(1);
}

// If upstream doesn't exist yet, start from an empty object
const upstream = existsSync(upstreamPath)
	? JSON.parse(readFileSync(upstreamPath, 'utf-8'))
	: {};

const overlay = JSON.parse(readFileSync(overlayPath, 'utf-8'));

// Shallow merge — overlay keys win. For nested objects (like extensionsGallery),
// the overlay replaces the entire sub-object, which is the intended behavior.
const merged = { ...upstream, ...overlay };

// Remove internal comments
delete merged._dependencies_comment;

writeFileSync(outputPath, JSON.stringify(merged, null, '\t') + '\n', 'utf-8');

console.log(`✓ Product overlay applied: ${outputPath}`);
console.log(`  upstream: ${existsSync(upstreamPath) ? upstreamPath : '(empty base)'}`);
console.log(`  overlay:  ${overlayPath}`);
console.log(`  keys merged: ${Object.keys(overlay).length}`);
