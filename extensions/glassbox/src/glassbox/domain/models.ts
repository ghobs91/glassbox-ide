// ---------------------------------------------------------------------------
// Glassbox Domain Models
// ---------------------------------------------------------------------------
// Pure TypeScript interfaces with ZERO runtime dependencies.
// This file must remain importable and testable outside of the VS Code process.
// Do not add VS Code, Node.js, or Electron imports here.
// ---------------------------------------------------------------------------

// ===== Common / Shared =====

/** ISO-8601 date-time string. */
export type ISODateString = string;

/** Unique identifier (UUIDv4 recommended). */
export type ID = string;

/** Relative file path from workspace root. */
export type FilePath = string;

/** Fully qualified function identifier (e.g., "src/auth.ts::validateToken"). */
export type FunctionRef = string;

// ===== Spec Workspace =====

export enum SpecStatus {
	Draft = 'draft',
	Review = 'review',
	Approved = 'approved',
	Implemented = 'implemented',
	Verified = 'verified',
	Closed = 'closed',
}

export enum SpecType {
	Feature = 'feature',
	Security = 'security',
	BreakingChange = 'breaking-change',
	DependencyUpdate = 'dependency-update',
}

export interface Requirement {
	readonly id: ID;
	readonly description: string;
	readonly priority: 'must' | 'should' | 'could' | 'wont';
}

export interface AcceptanceCriterion {
	readonly id: ID;
	readonly description: string;
	readonly verified: boolean;
	readonly verifiedAt?: ISODateString;
	readonly verifiedBy?: string;
}

export interface Constraint {
	readonly id: ID;
	readonly kind: 'architectural' | 'security' | 'nonfunctional';
	readonly description: string;
}

export interface TestPlan {
	readonly unitTests: string[];
	readonly integrationTests: string[];
	readonly manualSteps: string[];
}

export interface Spec {
	readonly id: ID;
	readonly title: string;
	readonly status: SpecStatus;
	readonly type: SpecType;
	readonly description: string;
	readonly requirements: Requirement[];
	readonly acceptanceCriteria: AcceptanceCriterion[];
	readonly architecturalConstraints: Constraint[];
	readonly securityConstraints: Constraint[];
	readonly nonfunctionalRequirements: Constraint[];
	readonly testPlan: TestPlan;
	readonly owner: string;
	readonly linkedFiles: FilePath[];
	readonly linkedAgentTasks: ID[];
	readonly createdAt: ISODateString;
	readonly updatedAt: ISODateString;
}

// ===== System Map =====

export enum ArchitectureNodeKind {
	Module = 'module',
	Service = 'service',
	File = 'file',
	ExternalDependency = 'external-dependency',
	Database = 'database',
	API = 'api',
}

export interface ArchitectureNode {
	readonly id: ID;
	readonly kind: ArchitectureNodeKind;
	readonly label: string;
	readonly filePath?: FilePath;
	readonly metadata: Record<string, unknown>;
}

export enum ArchitectureEdgeKind {
	Import = 'import',
	Call = 'call',
	DataFlow = 'data-flow',
	TrustBoundary = 'trust-boundary',
}

export interface ArchitectureEdge {
	readonly id: ID;
	readonly kind: ArchitectureEdgeKind;
	readonly sourceNodeId: ID;
	readonly targetNodeId: ID;
	readonly label?: string;
	readonly metadata: Record<string, unknown>;
}

export interface TrustBoundary {
	readonly id: ID;
	readonly label: string;
	readonly description: string;
	readonly containedNodeIds: ID[];
}

export interface SystemMap {
	readonly nodes: ArchitectureNode[];
	readonly edges: ArchitectureEdge[];
	readonly trustBoundaries: TrustBoundary[];
}

// ===== Security Console =====

export enum Severity {
	Critical = 'CRITICAL',
	High = 'HIGH',
	Medium = 'MEDIUM',
	Low = 'LOW',
	Info = 'INFO',
}

export enum RemediationStatus {
	Open = 'open',
	Acknowledged = 'acknowledged',
	InProgress = 'in-progress',
	Resolved = 'resolved',
	FalsePositive = 'false-positive',
	Accepted = 'accepted',
}

export enum SecurityCategory {
	Injection = 'injection',
	BrokenAuth = 'broken-auth',
	SecretsExposure = 'secrets-exposure',
	PathTraversal = 'path-traversal',
	InsecureDeserialization = 'insecure-deserialization',
	XSS = 'xss',
	SSRF = 'ssrf',
	BrokenAccessControl = 'broken-access-control',
	UnsafeDependencies = 'unsafe-dependencies',
	SupplyChainRisk = 'supply-chain-risk',
	CryptographicFailures = 'cryptographic-failures',
	SecurityMisconfiguration = 'security-misconfiguration',
	DataExposure = 'data-exposure',
	BusinessLogicFlaws = 'business-logic-flaws',
}

export interface SecurityFinding {
	readonly id: ID;
	readonly severity: Severity;
	readonly confidence: 'high' | 'medium' | 'low';
	readonly exploitability: 'high' | 'medium' | 'low';
	readonly blastRadius: 'wide' | 'moderate' | 'contained';
	readonly category: SecurityCategory;
	readonly source: string;
	readonly cwe?: string;
	readonly owaspCategory?: string;
	readonly affectedFiles: FilePath[];
	readonly affectedFunctions: FunctionRef[];
	readonly introducedInCurrentBranch: boolean;
	readonly aiGeneratedRelated: boolean;
	readonly remediationStatus: RemediationStatus;
	readonly owner?: string;
	readonly linkedSpec?: ID;
	readonly description: string;
	readonly suggestedFix?: string;
	readonly verified: boolean;
	readonly createdAt: ISODateString;
	readonly updatedAt: ISODateString;
}

export interface RiskHotspot {
	readonly filePath: FilePath;
	readonly findingCount: number;
	readonly maxSeverity: Severity;
	readonly categories: SecurityCategory[];
}

export enum RiskTrend {
	Increasing = 'increasing',
	Stable = 'stable',
	Improving = 'improving',
}

export interface RiskDelta {
	readonly newCritical: number;
	readonly newHigh: number;
	readonly newMedium: number;
	readonly newLow: number;
	readonly newInfo: number;
	readonly resolvedCount: number;
	readonly trend: RiskTrend;
	readonly sessionStartedAt: ISODateString;
}

// ===== Agent Task Queue =====

export enum AgentTaskStatus {
	Queued = 'queued',
	Dispatched = 'dispatched',
	Analyzing = 'analyzing',
	Implementing = 'implementing',
	Testing = 'testing',
	AwaitingReview = 'awaiting-review',
	Approved = 'approved',
	Merged = 'merged',
	Closed = 'closed',
	Blocked = 'blocked',
	Cancelled = 'cancelled',
}

export enum AgentTaskPriority {
	Critical = 'critical',
	High = 'high',
	Medium = 'medium',
	Low = 'low',
}

export enum AgentLogEntryKind {
	Info = 'info',
	Action = 'action',
	FileEdit = 'file-edit',
	FileCreate = 'file-create',
	TestRun = 'test-run',
	SecurityCheck = 'security-check',
	Error = 'error',
	HumanIntervention = 'human-intervention',
}

export interface AgentLogEntry {
	readonly id: ID;
	readonly taskId: ID;
	readonly kind: AgentLogEntryKind;
	readonly timestamp: ISODateString;
	readonly message: string;
	readonly detail?: string;
	readonly affectedFiles?: FilePath[];
}

export interface TaskVerification {
	readonly id: ID;
	readonly description: string;
	readonly satisfied: boolean;
	readonly verifiedAt?: ISODateString;
	readonly verifiedBy?: string;
}

export interface AgentTask {
	readonly id: ID;
	readonly title: string;
	readonly specLink?: ID;
	readonly justification?: string;
	readonly description: string;
	readonly constraints: string[];
	readonly expectedOutputs: string[];
	readonly securityChecklist: string[];
	readonly verificationChecklist: TaskVerification[];
	readonly priority: AgentTaskPriority;
	readonly status: AgentTaskStatus;
	readonly agentLog: AgentLogEntry[];
	readonly createdBy: string;
	readonly createdAt: ISODateString;
	readonly completedAt?: ISODateString;
}

// ===== Transparency =====

export interface TraceLink {
	readonly specId?: ID;
	readonly taskId?: ID;
	readonly filePath: FilePath;
	readonly functionRef?: FunctionRef;
	readonly lineRange?: { start: number; end: number };
}

export interface CodeExplanation {
	readonly id: ID;
	readonly kind: 'diff' | 'selection' | 'function' | 'file';
	readonly summary: string;
	readonly specItemDriving?: ID;
	readonly affectedFiles: FilePath[];
	readonly affectedFunctions: FunctionRef[];
	readonly assumptions: string[];
	readonly sideEffects: string[];
	readonly scopeBoundary: string[];
	readonly testsAdded: string[];
	readonly testsSuggested: string[];
	readonly securityChecks: string[];
	readonly executionPath?: string;
	readonly dataFlow?: string;
	readonly dependencyImpact?: string;
	readonly trustExplanation?: string;
	readonly createdAt: ISODateString;
}

export interface DependencyImpact {
	readonly packageName: string;
	readonly currentVersion: string;
	readonly targetVersion?: string;
	readonly breakingChanges: string[];
	readonly securityAdvisories: string[];
	readonly licenseChange?: string;
	readonly affectedFiles: FilePath[];
}

// ===== Review Desk =====

export enum ReviewVerdict {
	Yes = 'yes',
	Partial = 'partial',
	No = 'no',
}

export interface ReviewSignoff {
	readonly specSatisfied: ReviewVerdict;
	readonly testsAdequate: ReviewVerdict;
	readonly securityReviewed: ReviewVerdict;
	readonly architectureImpactAcknowledged: boolean;
	readonly readyToMerge: boolean;
	readonly reviewer: string;
	readonly signedOffAt: ISODateString;
	readonly comments?: string;
}

export interface ReviewChecklistItem {
	readonly id: ID;
	readonly description: string;
	readonly source: 'spec' | 'security' | 'auto' | 'manual';
	readonly checked: boolean;
	readonly checkedBy?: string;
}

export interface ReviewItem {
	readonly id: ID;
	readonly linkedSpec?: ID;
	readonly filePath: FilePath;
	readonly lineRange: { start: number; end: number };
	readonly changeType: 'added' | 'modified' | 'deleted';
	readonly architectureChangeSummary?: string;
	readonly securityDelta: SecurityFinding[];
	readonly testsAffected: string[];
	readonly openQuestions: string[];
	readonly checklist: ReviewChecklistItem[];
	readonly signoff?: ReviewSignoff;
}

// ===== Provider Configuration =====

export enum ProviderStatus {
	Connected = 'connected',
	Disconnected = 'disconnected',
	Error = 'error',
	NotConfigured = 'not-configured',
}

export interface ProviderConfig {
	readonly id: string;
	readonly name: string;
	readonly kind: 'llm' | 'security-scan' | 'dependency-scan' | 'code-analysis' | 'git' | 'spec' | 'agent';
	readonly enabled: boolean;
	readonly config: Record<string, unknown>;
}

// ===== LLM Routing =====

export enum LLMTaskType {
	SpecAnalysis = 'spec-analysis',
	CodeGeneration = 'code-generation',
	CodeExplanation = 'code-explanation',
	SecurityAnalysis = 'security-analysis',
	ReviewSummarization = 'review-summarization',
	ArchitectureAnalysis = 'architecture-analysis',
}

export interface LLMRequest {
	readonly taskType: LLMTaskType;
	readonly prompt: string;
	readonly context?: string;
	readonly maxTokens?: number;
	readonly temperature?: number;
}

export interface LLMResponse {
	readonly content: string;
	readonly model: string;
	readonly provider: string;
	readonly tokenUsage: {
		readonly prompt: number;
		readonly completion: number;
		readonly total: number;
	};
	readonly durationMs: number;
}

// ===== Security Filtering =====

export interface SecurityFilterCriteria {
	readonly severities?: Severity[];
	readonly categories?: SecurityCategory[];
	readonly currentBranchOnly?: boolean;
	readonly aiGeneratedOnly?: boolean;
	readonly unresolvedOnly?: boolean;
	readonly filePaths?: FilePath[];
}

// ===== State Snapshot =====

/** Top-level application state shape. Used by the state store. */
export interface GlassboxState {
	readonly currentSpec: Spec | null;
	readonly specs: Spec[];
	readonly agentTasks: AgentTask[];
	readonly securityFindings: SecurityFinding[];
	readonly riskDelta: RiskDelta;
	readonly systemMap: SystemMap;
	readonly reviewItems: ReviewItem[];
	readonly transparencyLog: CodeExplanation[];
	readonly providerStatuses: Record<string, ProviderStatus>;
}
