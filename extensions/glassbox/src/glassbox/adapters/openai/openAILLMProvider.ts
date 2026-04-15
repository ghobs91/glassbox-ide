// ---------------------------------------------------------------------------
// OpenAI-Compatible LLM Provider
// ---------------------------------------------------------------------------
// Implements ILLMProvider using the OpenAI Chat Completions API.
// Compatible with any OpenAI-compatible endpoint (OpenAI, Azure OpenAI,
// vLLM, LM Studio, etc.).
// ---------------------------------------------------------------------------

import type { LLMRequest, LLMResponse, LLMTaskType } from '../../domain/models.ts';
import type { ILLMProvider } from '../../domain/providers.ts';

export interface OpenAIProviderConfig {
	readonly apiBase: string;
	readonly apiKey: string;
	readonly model: string;
	readonly organization?: string;
}

/** Minimal shape of an OpenAI chat completion response. */
interface OpenAIChatCompletionResponse {
	readonly id: string;
	readonly model: string;
	readonly choices: readonly { readonly message: { readonly content: string | null } }[];
	readonly usage?: {
		readonly prompt_tokens: number;
		readonly completion_tokens: number;
		readonly total_tokens: number;
	};
}

const TASK_TYPE_SYSTEM_PROMPTS: Record<LLMTaskType, string> = {
	'spec-analysis': 'You are an expert at analyzing software specifications for completeness, conflicts, and gaps.',
	'code-generation': 'You are an expert software engineer. Generate clean, well-tested code.',
	'code-explanation': 'You are an expert at explaining code in plain English. Be concise and precise.',
	'security-analysis': 'You are a security expert. Identify vulnerabilities referencing CWE and OWASP categories.',
	'review-summarization': 'You are a code review expert. Summarize diffs clearly and concisely.',
	'architecture-analysis': 'You are a software architect. Analyze dependencies, structure, and design patterns.',
};

export class OpenAILLMProvider implements ILLMProvider {
	readonly providerId: string;
	readonly displayName = 'OpenAI';

	private readonly config: OpenAIProviderConfig;
	private readonly fetchFn: typeof globalThis.fetch;

	constructor(config: OpenAIProviderConfig, fetchFn?: typeof globalThis.fetch) {
		this.config = config;
		this.providerId = `openai-${config.model}`;
		this.fetchFn = fetchFn ?? globalThis.fetch.bind(globalThis);
	}

	async generate(request: LLMRequest): Promise<LLMResponse> {
		const start = Date.now();
		const systemPrompt = TASK_TYPE_SYSTEM_PROMPTS[request.taskType] ?? '';
		const body = {
			model: this.config.model,
			messages: [
				...(systemPrompt ? [{ role: 'system' as const, content: systemPrompt }] : []),
				{ role: 'user' as const, content: request.context ? `${request.context}\n\n${request.prompt}` : request.prompt },
			],
			...(request.maxTokens != null ? { max_tokens: request.maxTokens } : {}),
			...(request.temperature != null ? { temperature: request.temperature } : {}),
		};

		const data = await this.post('/chat/completions', body);
		const content = data.choices[0]?.message?.content ?? '';
		const durationMs = Date.now() - start;

		return {
			content,
			model: data.model,
			provider: this.providerId,
			tokenUsage: {
				prompt: data.usage?.prompt_tokens ?? 0,
				completion: data.usage?.completion_tokens ?? 0,
				total: data.usage?.total_tokens ?? 0,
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
			const res = await this.fetchFn(`${this.config.apiBase}/models`, {
				method: 'GET',
				headers: this.buildHeaders(),
			});
			return res.ok;
		} catch {
			return false;
		}
	}

	// --------------------------------------------------------------- private

	private async post(path: string, body: unknown): Promise<OpenAIChatCompletionResponse> {
		const url = `${this.config.apiBase}${path}`;
		const res = await this.fetchFn(url, {
			method: 'POST',
			headers: { ...this.buildHeaders(), 'Content-Type': 'application/json' },
			body: JSON.stringify(body),
		});

		if (!res.ok) {
			const text = await res.text().catch(() => '');
			throw new Error(`OpenAI API error ${res.status}: ${text}`);
		}

		return res.json() as Promise<OpenAIChatCompletionResponse>;
	}

	private buildHeaders(): Record<string, string> {
		const headers: Record<string, string> = {
			'Authorization': `Bearer ${this.config.apiKey}`,
		};
		if (this.config.organization) {
			headers['OpenAI-Organization'] = this.config.organization;
		}
		return headers;
	}
}
