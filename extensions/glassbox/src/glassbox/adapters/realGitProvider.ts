// ---------------------------------------------------------------------------
// RealGitProvider
// ---------------------------------------------------------------------------
// Uses VS Code's workspace and child_process to run real git commands.
// ---------------------------------------------------------------------------

import * as vscode from 'vscode';
import { execFile } from 'child_process';
import { promisify } from 'util';
import type { FilePath } from '../domain/models.ts';
import type {
	GitBlameEntry,
	GitBranchInfo,
	GitCommitInfo,
	GitDiff,
	GitDiffHunk,
	IGitProvider,
} from '../domain/providers.ts';

const execFileAsync = promisify(execFile);

function getCwd(): string {
	return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? process.cwd();
}

async function git(args: string[]): Promise<string> {
	const { stdout } = await execFileAsync('git', args, { cwd: getCwd(), maxBuffer: 10 * 1024 * 1024 });
	return stdout;
}

function parseDiffOutput(raw: string): GitDiff[] {
	const diffs: GitDiff[] = [];
	const fileBlocks = raw.split(/^diff --git /m).filter(Boolean);

	for (const block of fileBlocks) {
		const fileMatch = block.match(/^a\/(.+?) b\/(.+)/m);
		if (!fileMatch) { continue; }
		const filePath = fileMatch[2]!;
		const isBinary = block.includes('Binary files');
		const hunks: GitDiffHunk[] = [];

		const hunkRegex = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(.*)$/gm;
		let match: RegExpExecArray | null;
		const hunkStarts: number[] = [];

		while ((match = hunkRegex.exec(block)) !== null) {
			hunkStarts.push(match.index);
			hunks.push({
				oldStart: parseInt(match[1]!, 10),
				oldLines: parseInt(match[2] ?? '1', 10),
				newStart: parseInt(match[3]!, 10),
				newLines: parseInt(match[4] ?? '1', 10),
				content: '', // filled below
			});
		}

		for (let i = 0; i < hunks.length; i++) {
			const start = hunkStarts[i]!;
			const end = i + 1 < hunkStarts.length ? hunkStarts[i + 1]! : block.length;
			const hunkContent = block.slice(start, end);
			(hunks[i] as { content: string }).content = hunkContent;
		}

		diffs.push({ filePath, isBinary, hunks });
	}

	return diffs;
}

export class RealGitProvider implements IGitProvider {
	readonly providerId = 'real-git';

	async getDiff(ref1?: string, ref2?: string): Promise<GitDiff[]> {
		const args = ['diff'];
		if (ref1 && ref2) {
			args.push(ref1, ref2);
		} else if (ref1) {
			args.push(ref1);
		}
		const raw = await git(args);
		return parseDiffOutput(raw);
	}

	async getFileDiff(filePath: FilePath, ref1?: string, ref2?: string): Promise<GitDiff> {
		const args = ['diff'];
		if (ref1 && ref2) {
			args.push(ref1, ref2);
		} else if (ref1) {
			args.push(ref1);
		}
		args.push('--', filePath);
		const raw = await git(args);
		const diffs = parseDiffOutput(raw);
		return diffs[0] ?? { filePath, isBinary: false, hunks: [] };
	}

	async getBlame(filePath: FilePath): Promise<GitBlameEntry[]> {
		const raw = await git(['blame', '--porcelain', filePath]);
		const entries: GitBlameEntry[] = [];
		const lines = raw.split('\n');

		let currentHash = '';
		let currentAuthor = '';
		let currentDate = '';
		let currentMessage = '';
		let lineStart = 0;
		let lineCount = 0;

		for (const line of lines) {
			const headerMatch = line.match(/^([0-9a-f]{40}) \d+ (\d+)(?: (\d+))?/);
			if (headerMatch) {
				if (currentHash && lineCount > 0) {
					entries.push({
						lineStart,
						lineEnd: lineStart + lineCount - 1,
						commitHash: currentHash,
						author: currentAuthor,
						date: currentDate,
						message: currentMessage,
					});
				}
				currentHash = headerMatch[1]!;
				lineStart = parseInt(headerMatch[2]!, 10);
				lineCount = headerMatch[3] ? parseInt(headerMatch[3], 10) : 1;
			} else if (line.startsWith('author ')) {
				currentAuthor = line.slice(7);
			} else if (line.startsWith('author-time ')) {
				const ts = parseInt(line.slice(12), 10);
				currentDate = new Date(ts * 1000).toISOString().split('T')[0] ?? '';
			} else if (line.startsWith('summary ')) {
				currentMessage = line.slice(8);
			}
		}

		if (currentHash && lineCount > 0) {
			entries.push({
				lineStart,
				lineEnd: lineStart + lineCount - 1,
				commitHash: currentHash,
				author: currentAuthor,
				date: currentDate,
				message: currentMessage,
			});
		}

		return entries;
	}

	async getCommit(hash: string): Promise<GitCommitInfo> {
		const raw = await git(['log', '-1', '--format=%H%n%an%n%aI%n%s', hash]);
		const [commitHash, author, date, message] = raw.trim().split('\n');
		const nameStatusRaw = await git(['diff-tree', '--no-commit-id', '-r', '--name-only', hash]);
		const filesChanged = nameStatusRaw.trim().split('\n').filter(Boolean);
		return {
			hash: commitHash ?? hash,
			author: author ?? 'unknown',
			date: (date ?? '').split('T')[0] ?? '',
			message: message ?? '',
			filesChanged,
		};
	}

	async listCommits(count: number): Promise<GitCommitInfo[]> {
		const raw = await git(['log', `-${count}`, '--format=%H|||%an|||%aI|||%s']);
		return raw.trim().split('\n').filter(Boolean).map(line => {
			const [hash, author, date, message] = line.split('|||');
			return {
				hash: hash ?? '',
				author: author ?? '',
				date: (date ?? '').split('T')[0] ?? '',
				message: message ?? '',
				filesChanged: [],
			};
		});
	}

	async getCurrentBranch(): Promise<GitBranchInfo> {
		const name = (await git(['rev-parse', '--abbrev-ref', 'HEAD'])).trim();
		let upstream: string | undefined;
		try {
			upstream = (await git(['rev-parse', '--abbrev-ref', `${name}@{upstream}`])).trim();
		} catch {
			// no upstream configured
		}
		const lastCommitHash = (await git(['rev-parse', 'HEAD'])).trim();
		return { name, isCurrent: true, upstream, lastCommitHash };
	}

	async listBranches(): Promise<GitBranchInfo[]> {
		const raw = await git(['branch', '-a', '--format=%(HEAD)|||%(refname:short)|||%(upstream:short)|||%(objectname:short)']);
		const currentBranch = (await git(['rev-parse', '--abbrev-ref', 'HEAD'])).trim();
		return raw.trim().split('\n').filter(Boolean).map(line => {
			const [head, name, upstream, hash] = line.split('|||');
			return {
				name: name ?? '',
				isCurrent: head?.trim() === '*' || name === currentBranch,
				upstream: upstream || undefined,
				lastCommitHash: hash ?? '',
			};
		});
	}

	async healthCheck(): Promise<boolean> {
		try {
			await git(['rev-parse', '--git-dir']);
			return true;
		} catch {
			return false;
		}
	}
}
