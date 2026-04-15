// ---------------------------------------------------------------------------
// Ollama LLM Provider
// ---------------------------------------------------------------------------
// Implements ILLMProvider using the local Ollama REST API.
// No authentication required — Ollama runs on localhost.
// ---------------------------------------------------------------------------

import type { LLMRequest, LLMResponse, LLMTaskType } from '../../domain/models.ts';
import type { ILLMProvider } from '../../domain/providers.ts';

export interface OllamaProviderConfig {
	readonly apiBase: string;
	readonly model: string;
}

/** Minimal shape of an Ollama /api/chat response. */
interface OllamaChatResponse {
	readonly model: string;
	readonly message: { readonly role: string; readonly content: string };
	readonly done: boolean;
	readonly total_duration?: number;
	readonly prompt_eval_count?: number;
	readonly eval_count?: number;
}

const TASK_TYPE_SYSTEM_PROMPTS: Record<LLMTaskType, string> = {
	'spec-analysis': 'You are an expert at analyzing software specifications for completeness, conflicts, and gaps.',
	'code-generation': 'You are an expert software engineer. Generate clean, well-tested code.',
	'code-explanation': 'You are an expert at explaining code in plain English. Be concise and precise.',
	'security-analysis': 'You are a security expert. Identify vulnerabilities referencing CWE and OWASP categories.',
	'review-summarization': 'You are a code review expert. Summarize diffs clearly and concisely.',
	'architecture-analysis': 'You are a software architect. Analyze dependencies, structure, and design patterns.',
};

export class OllamaLLMProvider implements ILLMProvider {
	readonly providerId: string;
	readonly displayName = 'Ollama';

	private readonly config: OllamaProviderConfig;
	private readonly fetchFn: typeof globalThis.fetch;

	constructor(config: OllamaProviderConfig, fetchFn?: typeof globalThis.fetch) {
		this.config = config;
		this.providerId = `ollama-${config.model}`;
		this.fetchFn = fetchFn ?? globalThis.fetch.bind(globalThis);
	}

	async generate(request: LLMRequest): Promise<LLMResponse> {
		const start = Date.now();
		const systemPrompt = TASK_TYPE_SYSTEM_PROMPTS[request.taskType] ?? '';
		const body = {
			model: this.config.model,
			stream: false,
			messages: [
				...(systemPrompt ? [{ role: 'system' as const, content: systemPrompt }] : []),
				{ role: 'user' as const, content: request.context ? `${request.context}\n\n${request.prompt}` : request.prompt },
			],
			options: {
				...(request.temperature != null ? { temperature: request.temperature } : {}),
				...(request.maxTokens != null ? { num_predict: request.maxTokens } : {}),
			},
		};

		const data = await this.post('/api/chat', body);
		const durationMs = Date.now() - start;

		return {
			content: data.message.content,
			model: data.model,
			provider: this.providerId,
			tokenUsage: {
				prompt: data.prompt_eval_count ?? 0,
				completion: data.eval_count ?? 0,
				total: (data.prompt_eval_count ?? 0) + (data.eval_count ?? 0),
			},
			durationMs,
		};
	}

	async explainCode(code: string, context?: string): Promise<LLMResponse> {
		return this.generate({
			taskType: 'code-explanation' as LLMTaskType,
			prompt: `Explain the following code:\n\n\`\`\`\n${code}\n\`\`\``,
			context,
		});
	}

	async summarizeDiff(diff: string, specContext?: string): Promise<LLMResponse> {
		return this.generate({
			taskType: 'review-summarization' as LLMTaskType,
			prompt: `Summarize the following diff:\n\n\`\`\`diff\n${diff}\n\`\`\``,
			context: specContext,
		});
	}

	async analyzeForSecurity(code: string, context?: string): Promise<LLMResponse> {
		return this.generate({
			taskType: 'security-analysis' as LLMTaskType,
			prompt: `Analyze the following code for security vulnerabilities:\n\n\`\`\`\n${code}\n\`\`\``,
			context,
		});
	}

	async healthCheck(): Promise<boolean> {
		try {
			const res = await this.fetchFn(`${this.config.apiBase}/api/tags`, { method: 'GET' });
			return res.ok;
		} catch {
			return false;
		}
	}

	// --------------------------------------------------------------- private

	private async post(path: string, body: unknown): Promise<OllamaChatResponse> {
		const url = `${this.config.apiBase}${path}`;
		const res = await this.fetchFn(url, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(body),
		});

		if (!res.ok) {
			const text = await res.text().catch(() => '');
			throw new Error(`Ollama API error ${res.status}: ${text}`);
		}

		return res.json() as Promise<OllamaChatResponse>;
	}
}
