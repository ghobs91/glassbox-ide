// ---------------------------------------------------------------------------
// Adapters — Barrel Export
// ---------------------------------------------------------------------------
// Re-exports all adapter implementations (mock + real) for convenient import.
// ---------------------------------------------------------------------------

// Mock adapters
export { MockLLMProvider } from './mock/mockLLMProvider.ts';
export { MockSecurityScanProvider } from './mock/mockSecurityScanProvider.ts';
export { MockDependencyScanProvider } from './mock/mockDependencyScanProvider.ts';
export { MockCodeAnalysisProvider } from './mock/mockCodeAnalysisProvider.ts';
export { MockGitProvider } from './mock/mockGitProvider.ts';
export { MockSpecProvider } from './mock/mockSpecProvider.ts';
export { MockAgentOrchestrator } from './mock/mockAgentOrchestrator.ts';

// LLM adapters
export { OpenAILLMProvider, type OpenAIProviderConfig } from './openai/openAILLMProvider.ts';
export { AnthropicLLMProvider, type AnthropicProviderConfig } from './anthropic/anthropicLLMProvider.ts';
export { OllamaLLMProvider, type OllamaProviderConfig } from './ollama/ollamaLLMProvider.ts';
export { CopilotLLMProvider, type CopilotProviderConfig } from './copilot/copilotLLMProvider.ts';

// Security / Dependency adapters
export { SemgrepScanProvider, type SemgrepProviderConfig } from './semgrep/semgrepScanProvider.ts';
export { OSVDependencyScanProvider, type OSVProviderConfig, type PackageLock } from './osv/osvDependencyScanProvider.ts';
