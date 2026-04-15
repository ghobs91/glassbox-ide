// ---------------------------------------------------------------------------
// Glassbox Provider Registry
// ---------------------------------------------------------------------------
// Concrete implementation of IProviderRegistry. Wires mock providers by
// default; real adapters can be swapped in via register*() methods.
//
// This lives in services/ (not domain/) because it depends on concrete
// adapter implementations for the defaults.
// ---------------------------------------------------------------------------

import type {
	IAgentOrchestrator,
	ICodeAnalysisProvider,
	IDependencyScanProvider,
	IGitProvider,
	ILLMProvider,
	IProviderRegistry,
	ISecurityScanProvider,
	ISpecProvider,
} from '../domain/providers.ts';

import { MockLLMProvider } from '../adapters/mock/mockLLMProvider.ts';
import { MockCodeAnalysisProvider } from '../adapters/mock/mockCodeAnalysisProvider.ts';
import { MockSecurityScanProvider } from '../adapters/mock/mockSecurityScanProvider.ts';
import { MockDependencyScanProvider } from '../adapters/mock/mockDependencyScanProvider.ts';
import { MockGitProvider } from '../adapters/mock/mockGitProvider.ts';
import { MockSpecProvider } from '../adapters/mock/mockSpecProvider.ts';
import { MockAgentOrchestrator } from '../adapters/mock/mockAgentOrchestrator.ts';

export class ProviderRegistry implements IProviderRegistry {
	private llm: ILLMProvider;
	private codeAnalysis: ICodeAnalysisProvider;
	private securityScan: ISecurityScanProvider;
	private dependencyScan: IDependencyScanProvider;
	private git: IGitProvider;
	private spec: ISpecProvider;
	private agent: IAgentOrchestrator;

	constructor() {
		// Wire mock providers as defaults
		this.llm = new MockLLMProvider();
		this.codeAnalysis = new MockCodeAnalysisProvider();
		this.securityScan = new MockSecurityScanProvider();
		this.dependencyScan = new MockDependencyScanProvider();
		this.git = new MockGitProvider();
		this.spec = new MockSpecProvider();
		this.agent = new MockAgentOrchestrator();
	}

	// --- Registration ---

	registerLLMProvider(provider: ILLMProvider): void {
		this.llm = provider;
	}

	registerCodeAnalysisProvider(provider: ICodeAnalysisProvider): void {
		this.codeAnalysis = provider;
	}

	registerSecurityScanProvider(provider: ISecurityScanProvider): void {
		this.securityScan = provider;
	}

	registerDependencyScanProvider(provider: IDependencyScanProvider): void {
		this.dependencyScan = provider;
	}

	registerGitProvider(provider: IGitProvider): void {
		this.git = provider;
	}

	registerSpecProvider(provider: ISpecProvider): void {
		this.spec = provider;
	}

	registerAgentOrchestrator(provider: IAgentOrchestrator): void {
		this.agent = provider;
	}

	// --- Accessors ---

	getLLMProvider(): ILLMProvider {
		return this.llm;
	}

	getCodeAnalysisProvider(): ICodeAnalysisProvider {
		return this.codeAnalysis;
	}

	getSecurityScanProvider(): ISecurityScanProvider {
		return this.securityScan;
	}

	getDependencyScanProvider(): IDependencyScanProvider {
		return this.dependencyScan;
	}

	getGitProvider(): IGitProvider {
		return this.git;
	}

	getSpecProvider(): ISpecProvider {
		return this.spec;
	}

	getAgentOrchestrator(): IAgentOrchestrator {
		return this.agent;
	}
}
