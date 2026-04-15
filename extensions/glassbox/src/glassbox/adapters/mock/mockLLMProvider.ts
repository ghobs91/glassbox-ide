// ---------------------------------------------------------------------------
// MockLLMProvider
// ---------------------------------------------------------------------------
// Returns synthetic responses for all LLM operations.
// Used for development and testing before real LLM adapters are wired.
// ---------------------------------------------------------------------------

import type { LLMRequest, LLMResponse } from '../../domain/models.ts';
import type { ILLMProvider } from '../../domain/providers.ts';

export class MockLLMProvider implements ILLMProvider {
	readonly providerId = 'mock-llm';
	readonly displayName = 'Mock LLM Provider';

	private latencyMs: number;

	constructor(options?: { latencyMs?: number }) {
		this.latencyMs = options?.latencyMs ?? 200;
	}

	async generate(request: LLMRequest): Promise<LLMResponse> {
		await this.simulateLatency();
		return {
			content: `[MockLLM] Generated response for task type "${request.taskType}":\n\nThis is a mock response. In production, this would contain AI-generated content based on the provided prompt and context.`,
			model: 'mock-model-v1',
			provider: this.providerId,
			tokenUsage: { prompt: request.prompt.length, completion: 150, total: request.prompt.length + 150 },
			durationMs: this.latencyMs,
		};
	}

	async explainCode(code: string, _context?: string): Promise<LLMResponse> {
		await this.simulateLatency();
		const lines = code.split('\n').length;
		return {
			content: `[MockLLM] Code explanation:\n\nThis code block contains ${lines} lines. It appears to define logic that processes input and produces output. In production, this would contain a detailed plain-English explanation of the code's purpose, execution path, and dependencies.`,
			model: 'mock-model-v1',
			provider: this.providerId,
			tokenUsage: { prompt: code.length, completion: 200, total: code.length + 200 },
			durationMs: this.latencyMs,
		};
	}

	async summarizeDiff(diff: string, _specContext?: string): Promise<LLMResponse> {
		await this.simulateLatency();
		const additions = (diff.match(/^\+/gm) || []).length;
		const deletions = (diff.match(/^-/gm) || []).length;
		return {
			content: `[MockLLM] Diff summary:\n\nThis change includes approximately ${additions} additions and ${deletions} deletions. In production, this would contain a semantic summary of what changed, why, and what impact it has.`,
			model: 'mock-model-v1',
			provider: this.providerId,
			tokenUsage: { prompt: diff.length, completion: 180, total: diff.length + 180 },
			durationMs: this.latencyMs,
		};
	}

	async analyzeForSecurity(code: string, _context?: string): Promise<LLMResponse> {
		await this.simulateLatency();
		return {
			content: `[MockLLM] Security analysis:\n\nNo critical security issues detected in mock analysis. In production, this would identify potential injection points, authentication gaps, data exposure risks, and other OWASP Top 10 concerns.`,
			model: 'mock-model-v1',
			provider: this.providerId,
			tokenUsage: { prompt: code.length, completion: 250, total: code.length + 250 },
			durationMs: this.latencyMs,
		};
	}

	async healthCheck(): Promise<boolean> {
		return true;
	}

	private simulateLatency(): Promise<void> {
		return new Promise(resolve => setTimeout(resolve, this.latencyMs));
	}
}
