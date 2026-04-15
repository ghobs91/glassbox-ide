// ---------------------------------------------------------------------------
// Domain Isolation Invariant Test
// ---------------------------------------------------------------------------
// Verifies that nothing in domain/ imports VS Code, Electron, or
// Node-specific APIs. The domain layer must remain pure TypeScript.
// ---------------------------------------------------------------------------

import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const DOMAIN_DIR = new URL('../../domain', import.meta.url).pathname;

/** Forbidden import patterns in domain files. */
const FORBIDDEN_PATTERNS = [
	/from\s+['"]vscode['"]/,
	/require\s*\(\s*['"]vscode['"]\s*\)/,
	/from\s+['"]electron['"]/,
	/require\s*\(\s*['"]electron['"]\s*\)/,
	/from\s+['"]node:/,       // node: protocol imports (fs, path, etc.)
	/require\s*\(\s*['"]node:/,
	/from\s+['"]fs['"]/,
	/from\s+['"]path['"]/,
	/from\s+['"]child_process['"]/,
	/from\s+['"]os['"]/,
	/from\s+['"]net['"]/,
	/from\s+['"]http['"]/,
	/from\s+['"]https['"]/,
];

function collectTsFiles(dir: string): string[] {
	const files: string[] = [];
	for (const entry of readdirSync(dir)) {
		const full = join(dir, entry);
		if (statSync(full).isDirectory()) {
			// Skip __tests__ directories — tests can import node:test etc.
			if (entry === '__tests__') continue;
			files.push(...collectTsFiles(full));
		} else if (entry.endsWith('.ts')) {
			files.push(full);
		}
	}
	return files;
}

describe('Domain Isolation Invariant', () => {
	const domainFiles = collectTsFiles(DOMAIN_DIR);

	it('domain directory contains TypeScript files', () => {
		assert.ok(domainFiles.length > 0, 'Expected at least one .ts file in domain/');
	});

	for (const filePath of domainFiles) {
		const relativePath = filePath.slice(filePath.indexOf('domain/'));

		it(`${relativePath} has no forbidden imports`, () => {
			const content = readFileSync(filePath, 'utf-8');
			const lines = content.split('\n');

			for (let i = 0; i < lines.length; i++) {
				const line = lines[i]!;
				for (const pattern of FORBIDDEN_PATTERNS) {
					assert.ok(
						!pattern.test(line),
						`Forbidden import found in ${relativePath} at line ${i + 1}: "${line.trim()}" matches ${pattern}`,
					);
				}
			}
		});
	}
});
