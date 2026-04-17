// ---------------------------------------------------------------------------
// CopilotCodeAnalysisProvider
// ---------------------------------------------------------------------------
// Uses real file system traversal for import analysis and Copilot
// for higher-level system map derivation.
// ---------------------------------------------------------------------------

import * as vscode from 'vscode';
import {
	ArchitectureEdgeKind,
	ArchitectureNodeKind,
	type DependencyImpact,
	type FilePath,
	type SystemMap,
	type ArchitectureNode,
	type ArchitectureEdge,
} from '../domain/models.ts';
import type {
	CallGraphNode,
	DataFlowPath,
	ICodeAnalysisProvider,
} from '../domain/providers.ts';

/** Parse import/require statements from TS/JS file content. */
function extractImports(content: string): string[] {
	const imports: string[] = [];
	// ES imports: import ... from '...'
	for (const m of content.matchAll(/from\s+['"]([^'"]+)['"]/g)) {
		imports.push(m[1]!);
	}
	// require()
	for (const m of content.matchAll(/require\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) {
		imports.push(m[1]!);
	}
	// Python: import X / from X import Y
	for (const m of content.matchAll(/^(?:from\s+(\S+)|import\s+(\S+))/gm)) {
		const mod = m[1] ?? m[2];
		if (mod) { imports.push(mod); }
	}
	return imports;
}

/** Parse function/method definitions from TS/JS/Python. */
function extractFunctions(content: string, filePath: string): string[] {
	const fns: string[] = [];
	// TS/JS: function name, async function name, name(
	for (const m of content.matchAll(/(?:export\s+)?(?:async\s+)?function\s+(\w+)/g)) {
		fns.push(`${filePath}::${m[1]}`);
	}
	// Class methods
	for (const m of content.matchAll(/(?:async\s+)?(\w+)\s*\([^)]*\)\s*(?::\s*\w+)?\s*\{/g)) {
		if (!['if', 'for', 'while', 'switch', 'catch', 'function'].includes(m[1]!)) {
			fns.push(`${filePath}::${m[1]}`);
		}
	}
	// Python: def name
	for (const m of content.matchAll(/def\s+(\w+)/g)) {
		fns.push(`${filePath}::${m[1]}`);
	}
	return fns;
}

export class CopilotCodeAnalysisProvider implements ICodeAnalysisProvider {
	readonly providerId = 'copilot-code-analysis';

	async getCallGraph(filePath: FilePath): Promise<CallGraphNode[]> {
		const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? '';
		const fullPath = filePath.startsWith('/') ? filePath : `${workspaceRoot}/${filePath}`;
		const uri = vscode.Uri.file(fullPath);

		let content: string;
		try {
			const bytes = await vscode.workspace.fs.readFile(uri);
			content = new TextDecoder().decode(bytes);
		} catch {
			return [];
		}

		const functions = extractFunctions(content, filePath);
		const imports = extractImports(content);

		// Build basic call graph from static analysis
		const nodes: CallGraphNode[] = functions.map(fn => ({
			functionRef: fn,
			filePath,
			callees: [], // would need full AST for accurate resolution
			callers: [],
		}));

		// If there are imports, link the first function to imported modules
		if (nodes.length > 0 && imports.length > 0) {
			(nodes[0] as { callees: string[] }).callees = imports.map(i => `${i}::*`);
		}

		return nodes;
	}

	async getDataFlow(filePath: FilePath, _functionRef?: string): Promise<DataFlowPath[]> {
		const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? '';
		const fullPath = filePath.startsWith('/') ? filePath : `${workspaceRoot}/${filePath}`;
		const uri = vscode.Uri.file(fullPath);

		let content: string;
		try {
			const bytes = await vscode.workspace.fs.readFile(uri);
			content = new TextDecoder().decode(bytes);
		} catch {
			return [];
		}

		const paths: DataFlowPath[] = [];

		// Detect common data flow patterns
		const inputPatterns = /(?:req\.(?:body|query|params)|process\.env|readFile|stdin|prompt|input\()/g;
		const outputPatterns = /(?:res\.(?:send|json|write)|console\.log|writeFile|stdout|print\()/g;

		const hasInput = inputPatterns.test(content);
		const hasOutput = outputPatterns.test(content);

		if (hasInput && hasOutput) {
			paths.push({
				source: `${filePath}::input`,
				sink: `${filePath}::output`,
				through: extractFunctions(content, filePath).slice(0, 3),
				tainted: true,
			});
		}

		return paths;
	}

	async getDependencyImpact(changedFiles: FilePath[]): Promise<DependencyImpact[]> {
		// Find all workspace files that import from the changed files
		const uris = await vscode.workspace.findFiles(
			'**/*.{ts,js,py,go,rb,java,php,cs,jsx,tsx}',
			'{**/node_modules/**,**/dist/**,**/out/**,**/.git/**}',
			100,
		);

		const impacts: DependencyImpact[] = [];
		const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? '';

		for (const changedFile of changedFiles) {
			const affected: string[] = [];
			const baseName = changedFile.replace(/\.\w+$/, '');

			for (const uri of uris) {
				const rel = vscode.workspace.asRelativePath(uri);
				if (rel === changedFile) { continue; }
				try {
					const bytes = await vscode.workspace.fs.readFile(uri);
					const content = new TextDecoder().decode(bytes);
					const imports = extractImports(content);
					if (imports.some(i => i.includes(baseName) || i.includes(changedFile))) {
						affected.push(rel);
					}
				} catch {
					continue;
				}
			}

			impacts.push({
				packageName: 'workspace',
				currentVersion: 'local',
				breakingChanges: [],
				securityAdvisories: [],
				affectedFiles: [changedFile, ...affected],
			});
		}

		return impacts;
	}

	async deriveSystemMap(rootPath: string): Promise<SystemMap> {
		const uris = await vscode.workspace.findFiles(
			'**/*.{ts,js,py,go,rb,java,php,cs}',
			'{**/node_modules/**,**/dist/**,**/out/**,**/.git/**,**/test/**,**/__tests__/**}',
			50,
		);

		const nodes: ArchitectureNode[] = [];
		const edges: ArchitectureEdge[] = [];
		let nodeId = 0;
		let edgeId = 0;
		const fileNodeMap = new Map<string, string>();

		const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? '';

		for (const uri of uris) {
			const rel = vscode.workspace.asRelativePath(uri);
			const id = `node-${++nodeId}`;
			fileNodeMap.set(rel, id);

			// Classify node kind based on path heuristics
			let kind = ArchitectureNodeKind.File;
			if (rel.includes('service') || rel.includes('Service')) {
				kind = ArchitectureNodeKind.Service;
			} else if (rel.includes('index') || rel.includes('main') || rel.includes('module')) {
				kind = ArchitectureNodeKind.Module;
			} else if (rel.includes('api') || rel.includes('route') || rel.includes('controller')) {
				kind = ArchitectureNodeKind.API;
			}

			const label = rel.split('/').pop() ?? rel;
			nodes.push({ id, kind, label, filePath: rel, metadata: {} });
		}

		// Build edges from imports
		for (const uri of uris) {
			const rel = vscode.workspace.asRelativePath(uri);
			const sourceId = fileNodeMap.get(rel);
			if (!sourceId) { continue; }

			try {
				const bytes = await vscode.workspace.fs.readFile(uri);
				const content = new TextDecoder().decode(bytes);
				const imports = extractImports(content);

				for (const imp of imports) {
					// Try to resolve import to a known file
					for (const [knownFile, targetId] of fileNodeMap) {
						const baseName = knownFile.replace(/\.\w+$/, '');
						if (imp.includes(baseName.split('/').pop() ?? '') && sourceId !== targetId) {
							edges.push({
								id: `edge-${++edgeId}`,
								kind: ArchitectureEdgeKind.Import,
								sourceNodeId: sourceId,
								targetNodeId: targetId,
								metadata: {},
							});
							break;
						}
					}
				}
			} catch {
				continue;
			}
		}

		return { nodes, edges, trustBoundaries: [] };
	}

	async healthCheck(): Promise<boolean> {
		return true;
	}
}
