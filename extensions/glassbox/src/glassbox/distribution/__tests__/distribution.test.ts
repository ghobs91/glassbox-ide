// ---------------------------------------------------------------------------
// Distribution Tests
// ---------------------------------------------------------------------------
// Verifies package metadata, product overlay, and build configuration
// are correct and consistent.
//
// Layout (consolidated fork):
//   EXTENSION_ROOT = extensions/glassbox/  (package.json, tsconfig, src/)
//   REPO_ROOT      = vscode repo root      (product.json, product.glassbox.json)
// ---------------------------------------------------------------------------

import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { readFileSync, existsSync, writeFileSync, unlinkSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const EXTENSION_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const REPO_ROOT = resolve(EXTENSION_ROOT, '..', '..');

function readExtJSON(relPath: string): Record<string, unknown> {
	return JSON.parse(readFileSync(resolve(EXTENSION_ROOT, relPath), 'utf-8'));
}

function readRepoJSON(relPath: string): Record<string, unknown> {
	return JSON.parse(readFileSync(resolve(REPO_ROOT, relPath), 'utf-8'));
}

// ---------------------------------------------------------------------------
// package.json (extension)
// ---------------------------------------------------------------------------
describe('package.json', () => {
	const pkg = readExtJSON('package.json') as {
		name: string;
		displayName: string;
		version: string;
		license: string;
		engines: { vscode: string };
		scripts: Record<string, string>;
		devDependencies: Record<string, string>;
		main: string;
		activationEvents: string[];
	};

	it('has correct name', () => {
		assert.equal(pkg.name, 'glassbox');
	});

	it('has Glassbox display name', () => {
		assert.equal(pkg.displayName, 'Glassbox');
	});

	it('has a valid semver version', () => {
		assert.match(pkg.version, /^\d+\.\d+\.\d+/);
	});

	it('license matches LICENSE file', () => {
		assert.equal(pkg.license, 'GPL-3.0');
		const licenseText = readFileSync(resolve(EXTENSION_ROOT, 'LICENSE'), 'utf-8');
		assert.ok(licenseText.includes('GNU GENERAL PUBLIC LICENSE'));
	});

	it('targets a VS Code engine version', () => {
		assert.ok(pkg.engines.vscode, 'must declare engines.vscode');
		assert.match(pkg.engines.vscode, /^\^\d+/);
	});

	it('has required scripts', () => {
		const required = ['test', 'check'];
		for (const name of required) {
			assert.ok(pkg.scripts[name], `missing script: ${name}`);
		}
	});

	it('has a main entry point', () => {
		assert.ok(pkg.main, 'must have main field');
	});

	it('activates on startup', () => {
		assert.ok(pkg.activationEvents?.includes('onStartupFinished'));
	});
});

// ---------------------------------------------------------------------------
// product.glassbox.json (repo root)
// ---------------------------------------------------------------------------
describe('product.glassbox.json', () => {
	const overlay = readRepoJSON('product.glassbox.json');

	it('exists and is valid JSON', () => {
		assert.ok(overlay);
		assert.equal(typeof overlay, 'object');
	});

	it('has Glassbox branding', () => {
		assert.equal(overlay['nameShort'], 'Glassbox');
		assert.equal(overlay['nameLong'], 'Glassbox IDE');
		assert.equal(overlay['applicationName'], 'glassbox');
	});

	it('uses separate data folder', () => {
		assert.equal(overlay['dataFolderName'], '.glassbox');
	});

	it('disables telemetry', () => {
		assert.equal(overlay['enableTelemetry'], false);
	});

	it('uses Open VSX gallery', () => {
		const gallery = overlay['extensionsGallery'] as Record<string, string>;
		assert.ok(gallery);
		assert.ok(gallery['serviceUrl']?.includes('open-vsx.org'));
		assert.ok(gallery['itemUrl']?.includes('open-vsx.org'));
	});

	it('has empty builtInExtensions', () => {
		assert.deepEqual(overlay['builtInExtensions'], []);
	});

	it('uses GPL-3.0 license', () => {
		assert.equal(overlay['licenseName'], 'GPL-3.0');
	});

	it('has platform identifiers', () => {
		assert.equal(overlay['darwinBundleIdentifier'], 'com.glassbox.ide');
		assert.ok(overlay['win32AppUserModelId']);
		assert.ok(overlay['linuxIconName']);
	});

	it('has glassbox URL protocol', () => {
		assert.equal(overlay['urlProtocol'], 'glassbox');
	});
});

// ---------------------------------------------------------------------------
// Overlay script
// ---------------------------------------------------------------------------
describe('apply-product-overlay script', () => {
	const scriptPath = resolve(EXTENSION_ROOT, 'scripts', 'apply-product-overlay.mjs');

	it('script file exists', () => {
		assert.ok(existsSync(scriptPath));
	});

	it('merges overlay onto empty upstream', () => {
		const tmpOutput = resolve(EXTENSION_ROOT, 'dist', '.overlay-test-output.json');
		const fakeUpstream = resolve(EXTENSION_ROOT, 'dist', '.overlay-test-upstream.json');

		// Ensure dist dir for temp files
		mkdirSync(resolve(EXTENSION_ROOT, 'dist'), { recursive: true });
		// Write a fake upstream
		writeFileSync(fakeUpstream, JSON.stringify({ nameShort: 'VS Code', extra: 'keep' }), 'utf-8');

		try {
			execFileSync('node', [
				scriptPath,
				'--upstream', fakeUpstream,
				'--overlay', resolve(REPO_ROOT, 'product.glassbox.json'),
				'--output', tmpOutput,
			], { cwd: EXTENSION_ROOT });

			const merged = JSON.parse(readFileSync(tmpOutput, 'utf-8'));

			// Overlay keys win
			assert.equal(merged['nameShort'], 'Glassbox');
			// Upstream-only keys preserved
			assert.equal(merged['extra'], 'keep');
			// Internal comment stripped
			assert.equal(merged['_dependencies_comment'], undefined);
		} finally {
			// Clean up temp files
			try { unlinkSync(tmpOutput); } catch { /* ignore */ }
			try { unlinkSync(fakeUpstream); } catch { /* ignore */ }
		}
	});

	it('fails when overlay file is missing', () => {
		assert.throws(() => {
			execFileSync('node', [
				scriptPath,
				'--overlay', '/tmp/nonexistent-overlay-12345.json',
				'--output', '/tmp/should-not-exist.json',
			], { cwd: EXTENSION_ROOT, stdio: 'pipe' });
		});
	});
});

// ---------------------------------------------------------------------------
// tsconfig.json
// ---------------------------------------------------------------------------
describe('tsconfig.json', () => {
	const tsconfig = readExtJSON('tsconfig.json') as {
		extends?: string;
		compilerOptions: Record<string, unknown>;
		include: string[];
	};

	it('has strict mode enabled', () => {
		assert.equal(tsconfig.compilerOptions['strict'], true);
	});

	it('has noUncheckedIndexedAccess enabled', () => {
		assert.equal(tsconfig.compilerOptions['noUncheckedIndexedAccess'], true);
	});

	it('includes source files', () => {
		assert.ok(tsconfig.include.some(p => p.includes('src')));
	});
});

// ---------------------------------------------------------------------------
// tsconfig.test.json (standalone test runner config)
// ---------------------------------------------------------------------------
describe('tsconfig.test.json', () => {
	const tsconfig = readExtJSON('tsconfig.test.json') as {
		compilerOptions: Record<string, unknown>;
		include: string[];
	};

	it('has strict mode enabled', () => {
		assert.equal(tsconfig.compilerOptions['strict'], true);
	});

	it('targets ES2022+', () => {
		const target = String(tsconfig.compilerOptions['target']).toUpperCase();
		assert.ok(
			target.includes('2022') || target.includes('2023') || target.includes('2024') || target.includes('NEXT'),
			`expected ES2022+, got ${target}`,
		);
	});

	it('includes glassbox source', () => {
		assert.ok(tsconfig.include.some(p => p.includes('glassbox')));
	});
});

// ---------------------------------------------------------------------------
// Essential files exist
// ---------------------------------------------------------------------------
describe('essential extension files', () => {
	const extensionFiles = [
		'LICENSE',
		'README.md',
		'CONTRIBUTING.md',
		'package.json',
		'tsconfig.json',
		'tsconfig.test.json',
		'scripts/apply-product-overlay.mjs',
		'docs/architecture.md',
		'docs/fork-divergence.md',
		'docs/marketplace.md',
	];

	for (const file of extensionFiles) {
		it(`${file} exists`, () => {
			assert.ok(existsSync(resolve(EXTENSION_ROOT, file)), `missing: ${file}`);
		});
	}
});

describe('essential repo-root files', () => {
	const repoFiles = [
		'product.json',
		'product.glassbox.json',
	];

	for (const file of repoFiles) {
		it(`${file} exists`, () => {
			assert.ok(existsSync(resolve(REPO_ROOT, file)), `missing: ${file}`);
		});
	}
});
