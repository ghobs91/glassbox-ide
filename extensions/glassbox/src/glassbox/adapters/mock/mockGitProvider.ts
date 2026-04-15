// ---------------------------------------------------------------------------
// MockGitProvider
// ---------------------------------------------------------------------------
// Returns synthetic git data for development and testing.
// ---------------------------------------------------------------------------

import type { FilePath } from '../../domain/models.ts';
import type {
	GitBlameEntry,
	GitBranchInfo,
	GitCommitInfo,
	GitDiff,
	IGitProvider,
} from '../../domain/providers.ts';

export class MockGitProvider implements IGitProvider {
	readonly providerId = 'mock-git';

	private latencyMs: number;

	constructor(options?: { latencyMs?: number }) {
		this.latencyMs = options?.latencyMs ?? 50;
	}

	async getDiff(_ref1?: string, _ref2?: string): Promise<GitDiff[]> {
		await this.simulateLatency();
		return [
			{
				filePath: 'src/example.ts',
				isBinary: false,
				hunks: [
					{
						oldStart: 10,
						oldLines: 5,
						newStart: 10,
						newLines: 8,
						content: '@@ -10,5 +10,8 @@\n-  const old = true;\n+  const updated = true;\n+  // Added validation\n+  if (!input) throw new Error("invalid");\n',
					},
				],
			},
		];
	}

	async getFileDiff(filePath: FilePath, _ref1?: string, _ref2?: string): Promise<GitDiff> {
		await this.simulateLatency();
		return {
			filePath,
			isBinary: false,
			hunks: [
				{
					oldStart: 1,
					oldLines: 3,
					newStart: 1,
					newLines: 4,
					content: `@@ -1,3 +1,4 @@\n mock diff for ${filePath}\n+added line\n`,
				},
			],
		};
	}

	async getBlame(filePath: FilePath): Promise<GitBlameEntry[]> {
		await this.simulateLatency();
		return [
			{
				lineStart: 1,
				lineEnd: 20,
				commitHash: 'abc1234',
				author: 'mock-author',
				date: '2025-01-15',
				message: 'Initial implementation',
			},
			{
				lineStart: 21,
				lineEnd: 45,
				commitHash: 'def5678',
				author: 'mock-author',
				date: '2025-02-01',
				message: 'Add validation layer',
			},
		];
	}

	async getCommit(hash: string): Promise<GitCommitInfo> {
		await this.simulateLatency();
		return {
			hash,
			author: 'mock-author',
			date: '2025-03-01',
			message: `Mock commit ${hash}`,
			filesChanged: ['src/example.ts', 'src/utils.ts'],
		};
	}

	async listCommits(count: number): Promise<GitCommitInfo[]> {
		await this.simulateLatency();
		return Array.from({ length: Math.min(count, 5) }, (_, i) => ({
			hash: `mock-hash-${i}`,
			author: 'mock-author',
			date: new Date(Date.now() - i * 86400000).toISOString().split('T')[0] ?? '',
			message: `Mock commit message #${i}`,
			filesChanged: ['src/example.ts'],
		}));
	}

	async getCurrentBranch(): Promise<GitBranchInfo> {
		await this.simulateLatency();
		return {
			name: 'feature/mock-branch',
			isCurrent: true,
			upstream: 'origin/feature/mock-branch',
			lastCommitHash: 'mock-hash-0',
		};
	}

	async listBranches(): Promise<GitBranchInfo[]> {
		await this.simulateLatency();
		return [
			{ name: 'main', isCurrent: false, upstream: 'origin/main', lastCommitHash: 'mock-main-hash' },
			{ name: 'feature/mock-branch', isCurrent: true, upstream: 'origin/feature/mock-branch', lastCommitHash: 'mock-hash-0' },
			{ name: 'develop', isCurrent: false, upstream: 'origin/develop', lastCommitHash: 'mock-dev-hash' },
		];
	}

	async healthCheck(): Promise<boolean> {
		return true;
	}

	private simulateLatency(): Promise<void> {
		return new Promise(resolve => setTimeout(resolve, this.latencyMs));
	}
}
