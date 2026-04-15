// ---------------------------------------------------------------------------
// Anthropic LLM Provider
// ---------------------------------------------------------------------------
// Implements ILLMProvider using the Anthropic Messages API.
// ---------------------------------------------------------------------------

import type { LLMRequest, LLMResponse, LLMTaskType } from '../../domain/models.ts';
import type { ILLMProvider } from '../../domain/providers.ts';

export interface AnthropicProviderConfig {
	readonly apiBase: string;
	readonly apiKey: string;
	readonly model: string;
	readonly apiVersion?: string;
}

/** Minimal shape of an Anthropic messages response. */
interface AnthropicMessagesResponse {
	readonly id: string;
	readonly model: string;
	readonly content: readonly { readonly type: string; readonly text?: string }[];
	readonly usage: {
		readonly input_tokens: number;
		readonly output_tokens: number;
	};
}

const DEFAULT_API_VERSION = '2023-06-01';

const TASK_TYPE_SYSTEM_PROMPTS: Record<LLMTaskType, string> = {
	'spec-analysis': 'You are an expert at analyzing software specifications for completeness, conflicts, and gaps.',
	'code-generation': 'You are an expert software engineer. Generate clean, well-tested code.',
	'code-explanation': 'You are an expert at explaining code in plain English. Be concise and precise.',
	'security-analysis': 'You are a security expert. Identify vulnerabilities referencing CWE and OWASP categories.',
	'review-summarization': 'You are a code review expert. Summarize diffs clearly and concisely.',
	'architecture-analysis': 'You are a software architect. Analyze dependencies, structure, and design patterns.',
};

export class AnthropicLLMProvider implements ILLMProvider {
	readonly providerId: string;
	readonly displayName = 'Anthropic';

	private readonly config: AnthropicProviderConfig;
	private readonly fetchFn: typeof globalThis.fetch;

	constructor(config: AnthropicProviderConfig, fetchFn?: typeof globalThis.fetch) {
		this.config = config;
		this.providerId = `anthropic-${config.model}`;
		this.fetchFn = fetchFn ?? globalThis.fetch.bind(globalThis);
	}

	async generate(request: LLMRequest): Promise<LLMResponse> {
		const start = Date.now();
		const systemPrompt = TASK_TYPE_SYSTEM_PROMPTS[request.taskType] ?? '';
		const body = {
			model: this.config.model,
			max_tokens: request.maxTokens ?? 4096,
			...(systemPrompt ? { system: systemPrompt } : {}),
			messages: [
				{ role: 'user' as const, content: request.context ? `${request.context}\n\n${request.prompt}` : request.prompt },
			],
			...(request.temperature != null ? { temperature: request.temperature } : {}),
		};

		const data = await this.post('/v1/messages', body);
		const textBlock = data.content.find(b => b.type === 'text');
		const content = textBlock?.text ?? '';
		const durationMs = Date.now() - start;

		return {
			content,
			model: data.model,
			provider: this.providerId,
			tokenUsage: {
				prompt: data.usage.input_tokens,
				completion: data.usage.output_tokens,
				total: data.usage.input_tokens + data.usage.output_tokens,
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
			// Anthropic doesn't have a /models endpoint; send a minimal request
			const res = await this.fetchFn(`${this.config.apiBase}/v1/messages`, {
				method: 'POST',
				headers: { ...this.buildHeaders(), 'Content-Type': 'application/json' },
				body: JSON.stringify({
					model: this.config.model,
					max_tokens: 1,
					messages: [{ role: 'user', content: 'ping' }],
				}),
			});
			return res.ok;
		} catch {
			return false;
		}
	}

	// --------------------------------------------------------------- private

	private async post(path: string, body: unknown): Promise<AnthropicMessagesResponse> {
		const url = `${this.config.apiBase}${path}`;
		const res = await this.fetchFn(url, {
			method: 'POST',
			headers: { ...this.buildHeaders(), 'Content-Type': 'application/json' },
			body: JSON.stringify(body),
		});

		if (!res.ok) {
			const text = await res.text().catch(() => '');
			throw new Error(`Anthropic API error ${res.status}: ${text}`);
		}

		return res.json() as Promise<AnthropicMessagesResponse>;
	}

	private buildHeaders(): Record<string, string> {
		return {
			'x-api-key': this.config.apiKey,
			'anthropic-version': this.config.apiVersion ?? DEFAULT_API_VERSION,
		};
	}
}
