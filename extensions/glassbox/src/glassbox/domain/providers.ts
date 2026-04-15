// ---------------------------------------------------------------------------
// Glassbox Provider Interfaces
// ---------------------------------------------------------------------------
// Pure TypeScript interfaces with ZERO runtime dependencies.
// Every external integration is abstracted behind one of these interfaces.
// Implementations live in /src/glassbox/adapters/.
//
// Design rule: every interface ships with a MockProvider first.
// Real adapters are added in Phase 9.
// ---------------------------------------------------------------------------

import type {
	AgentLogEntry,
	AgentTask,
	AgentTaskStatus,
	CodeExplanation,
	DependencyImpact,
	FilePath,
	ID,
	LLMRequest,
	LLMResponse,
	SecurityFilterCriteria,
	SecurityFinding,
	Spec,
	SpecStatus,
	SpecType,
	SystemMap,
} from './models.ts';

// ===== Disposable (framework-agnostic) =====

export interface Disposable {
	dispose(): void;
}

// ===== ILLMProvider =====

/**
 * Generates text, explains code, summarizes, and analyzes via a large
 * language model. Implementations may target OpenAI-compatible, Anthropic,
 * Ollama, or any future model API.
 */
export interface ILLMProvider {
	readonly providerId: string;
	readonly displayName: string;

	/** Generate a completion for the given request. */
	generate(request: LLMRequest): Promise<LLMResponse>;

	/** Explain a code snippet in plain English. */
	explainCode(code: string, context?: string): Promise<LLMResponse>;

	/** Summarize a diff or set of changes. */
	summarizeDiff(diff: string, specContext?: string): Promise<LLMResponse>;

	/** Analyze code for security concerns. */
	analyzeForSecurity(code: string, context?: string): Promise<LLMResponse>;

	/** Check if the provider is reachable and configured. */
	healthCheck(): Promise<boolean>;
}

// ===== ICodeAnalysisProvider =====

export interface CallGraphNode {
	readonly functionRef: string;
	readonly filePath: FilePath;
	readonly callees: string[];
	readonly callers: string[];
}

export interface DataFlowPath {
	readonly source: string;
	readonly sink: string;
	readonly through: string[];
	readonly tainted: boolean;
}

/**
 * Performs static analysis on the workspace: call graphs, data flow,
 * dependency impact.
 */
export interface ICodeAnalysisProvider {
	readonly providerId: string;

	/** Build a call graph for a given file or function. */
	getCallGraph(filePath: FilePath): Promise<CallGraphNode[]>;

	/** Trace data flow paths from a given source. */
	getDataFlow(filePath: FilePath, functionRef?: string): Promise<DataFlowPath[]>;

	/** Compute dependency impact for a set of changed files. */
	getDependencyImpact(changedFiles: FilePath[]): Promise<DependencyImpact[]>;

	/** Derive the system map from static analysis of the workspace. */
	deriveSystemMap(rootPath: string): Promise<SystemMap>;

	healthCheck(): Promise<boolean>;
}

// ===== ISecurityScanProvider =====

/**
 * Runs SAST (static application security testing) and returns findings.
 * Implementations may wrap Semgrep, CodeQL, custom rules, etc.
 */
export interface ISecurityScanProvider {
	readonly providerId: string;

	/** Scan the workspace (or specified files) and return findings. */
	scan(filePaths?: FilePath[]): Promise<SecurityFinding[]>;

	/** Scan a single file and return findings. */
	scanFile(filePath: FilePath): Promise<SecurityFinding[]>;

	/** Scan a diff and return findings introduced by the changes. */
	scanDiff(diff: string): Promise<SecurityFinding[]>;

	/** Filter findings by criteria. */
	filterFindings(
		findings: SecurityFinding[],
		criteria: SecurityFilterCriteria,
	): SecurityFinding[];

	healthCheck(): Promise<boolean>;
}

// ===== IDependencyScanProvider =====

export interface DependencyVulnerability {
	readonly packageName: string;
	readonly installedVersion: string;
	readonly cveId?: string;
	readonly severity: string;
	readonly description: string;
	readonly fixedInVersion?: string;
}

export interface LicenseIssue {
	readonly packageName: string;
	readonly license: string;
	readonly concern: string;
}

/**
 * Scans project dependencies for known CVEs, license issues,
 * and update risks. Implementations may wrap OSV, Dependabot, etc.
 */
export interface IDependencyScanProvider {
	readonly providerId: string;

	/** Scan all project dependencies for vulnerabilities. */
	scanVulnerabilities(): Promise<DependencyVulnerability[]>;

	/** Scan for license issues. */
	scanLicenses(): Promise<LicenseIssue[]>;

	/** Check update risk for a specific package version change. */
	assessUpdateRisk(
		packageName: string,
		fromVersion: string,
		toVersion: string,
	): Promise<DependencyImpact>;

	healthCheck(): Promise<boolean>;
}

// ===== IGitProvider =====

export interface GitDiff {
	readonly filePath: FilePath;
	readonly hunks: GitDiffHunk[];
	readonly isBinary: boolean;
}

export interface GitDiffHunk {
	readonly oldStart: number;
	readonly oldLines: number;
	readonly newStart: number;
	readonly newLines: number;
	readonly content: string;
}

export interface GitBlameEntry {
	readonly lineStart: number;
	readonly lineEnd: number;
	readonly commitHash: string;
	readonly author: string;
	readonly date: string;
	readonly message: string;
}

export interface GitCommitInfo {
	readonly hash: string;
	readonly author: string;
	readonly date: string;
	readonly message: string;
	readonly filesChanged: FilePath[];
}

export interface GitBranchInfo {
	readonly name: string;
	readonly isCurrent: boolean;
	readonly upstream?: string;
	readonly lastCommitHash: string;
}

/**
 * Provides git operations: diff, blame, branch info, commit metadata.
 * Wraps the workspace's git repository.
 */
export interface IGitProvider {
	readonly providerId: string;

	/** Get the diff for the current working tree or between refs. */
	getDiff(ref1?: string, ref2?: string): Promise<GitDiff[]>;

	/** Get the diff for a specific file. */
	getFileDiff(filePath: FilePath, ref1?: string, ref2?: string): Promise<GitDiff>;

	/** Get blame information for a file. */
	getBlame(filePath: FilePath): Promise<GitBlameEntry[]>;

	/** Get commit info. */
	getCommit(hash: string): Promise<GitCommitInfo>;

	/** List recent commits. */
	listCommits(count: number): Promise<GitCommitInfo[]>;

	/** Get current branch info. */
	getCurrentBranch(): Promise<GitBranchInfo>;

	/** List all branches. */
	listBranches(): Promise<GitBranchInfo[]>;

	healthCheck(): Promise<boolean>;
}

// ===== ISpecProvider =====

export interface SpecSearchCriteria {
	readonly query?: string;
	readonly status?: SpecStatus[];
	readonly type?: SpecType[];
	readonly owner?: string;
}

/**
 * Manages spec documents: CRUD, search, indexing.
 * May be backed by the filesystem, a database, or a remote service.
 */
export interface ISpecProvider {
	readonly providerId: string;

	/** Load a spec by ID. */
	getSpec(id: ID): Promise<Spec | null>;

	/** List all specs, optionally filtered. */
	listSpecs(criteria?: SpecSearchCriteria): Promise<Spec[]>;

	/** Create a new spec. Returns the created spec with generated ID. */
	createSpec(spec: Omit<Spec, 'id' | 'createdAt' | 'updatedAt'>): Promise<Spec>;

	/** Update an existing spec. Returns the updated spec. */
	updateSpec(id: ID, updates: Partial<Spec>): Promise<Spec>;

	/** Delete a spec by ID. */
	deleteSpec(id: ID): Promise<void>;

	/** Search specs by free-text query. */
	searchSpecs(query: string): Promise<Spec[]>;

	healthCheck(): Promise<boolean>;
}

// ===== IAgentOrchestrator =====

export interface AgentTaskResult {
	readonly taskId: ID;
	readonly status: AgentTaskStatus;
	readonly log: AgentLogEntry[];
	readonly producedFiles: FilePath[];
	readonly producedDiff?: string;
}

/**
 * Dispatches tasks to AI agents, receives results, and supports
 * interruption. Implementations may use OpenAI Agents API, a custom
 * orchestrator, or a mock.
 */
export interface IAgentOrchestrator {
	readonly providerId: string;

	/** Dispatch a task to an agent. Returns immediately with a dispatched task. */
	dispatchTask(task: AgentTask): Promise<AgentTask>;

	/** Get the current status and log of a running task. */
	getTaskStatus(taskId: ID): Promise<AgentTaskResult>;

	/** Interrupt a running task. The agent should stop work and return partial results. */
	interruptTask(taskId: ID): Promise<AgentTaskResult>;

	/** Cancel a task entirely. */
	cancelTask(taskId: ID): Promise<void>;

	/** Subscribe to task updates. */
	onTaskUpdate(taskId: ID, listener: (result: AgentTaskResult) => void): Disposable;

	healthCheck(): Promise<boolean>;
}

// ===== Provider Registry =====

/**
 * A registry that services use to obtain the active provider for each
 * integration type. This is the seam between business logic and adapters.
 */
export interface IProviderRegistry {
	registerLLMProvider(provider: ILLMProvider): void;
	registerCodeAnalysisProvider(provider: ICodeAnalysisProvider): void;
	registerSecurityScanProvider(provider: ISecurityScanProvider): void;
	registerDependencyScanProvider(provider: IDependencyScanProvider): void;
	registerGitProvider(provider: IGitProvider): void;
	registerSpecProvider(provider: ISpecProvider): void;
	registerAgentOrchestrator(provider: IAgentOrchestrator): void;

	getLLMProvider(): ILLMProvider;
	getCodeAnalysisProvider(): ICodeAnalysisProvider;
	getSecurityScanProvider(): ISecurityScanProvider;
	getDependencyScanProvider(): IDependencyScanProvider;
	getGitProvider(): IGitProvider;
	getSpecProvider(): ISpecProvider;
	getAgentOrchestrator(): IAgentOrchestrator;
}
