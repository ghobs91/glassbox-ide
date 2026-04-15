// ---------------------------------------------------------------------------
// GitHub Copilot LLM Provider
// ---------------------------------------------------------------------------
// Implements ILLMProvider using the GitHub Copilot API. Authenticates via
// a GitHub token (PAT or OAuth) and exchanges it for a Copilot session
// token. The completions endpoint is OpenAI-compatible.
//
// Auth flow:
//   1. GitHub token (from VS Code SecretStorage) → POST /copilot_internal/v2/token
//   2. Receives a short-lived Copilot token with an expiration
//   3. Uses the Copilot token as Bearer auth on the completions endpoint
//   4. Auto-refreshes when the token expires
// ---------------------------------------------------------------------------

import type { LLMRequest, LLMResponse, LLMTaskType } from '../../domain/models.ts';
import type { ILLMProvider } from '../../domain/providers.ts';

export interface CopilotProviderConfig {
	/** GitHub personal access token or OAuth token with copilot scope. */
	readonly githubToken: string;
	/** GitHub API base for token exchange. Default: https://api.github.com */
	readonly githubApiBase?: string;
	/** Copilot completions API base. Default: https://api.githubcopilot.com */
	readonly copilotApiBase?: string;
	/** Model to request. Default: gpt-4o */
	readonly model?: string;
}

/** Shape returned by the token exchange endpoint. */
interface CopilotTokenResponse {
	readonly token: string;
	readonly expires_at: number;
}

/** Minimal shape of an OpenAI-compatible chat completion response. */
interface ChatCompletionResponse {
	readonly id: string;
	readonly model: string;
	readonly choices: readonly { readonly message: { readonly content: string | null } }[];
	readonly usage?: {
		readonly prompt_tokens: number;
		readonly completion_tokens: number;
		readonly total_tokens: number;
	};
}

const DEFAULT_GITHUB_API = 'https://api.github.com';
const DEFAULT_COPILOT_API = 'https://api.githubcopilot.com';
const DEFAULT_MODEL = 'gpt-4o';
const TOKEN_REFRESH_MARGIN_MS = 60_000; // refresh 60s before expiry

const TASK_TYPE_SYSTEM_PROMPTS: Record<LLMTaskType, string> = {
	'spec-analysis': 'You are an expert at analyzing software specifications for completeness, conflicts, and gaps.',
	'code-generation': 'You are an expert software engineer. Generate clean, well-tested code.',
	'code-explanation': 'You are an expert at explaining code in plain English. Be concise and precise.',
	'security-analysis': 'You are a security expert. Identify vulnerabilities referencing CWE and OWASP categories.',
	'review-summarization': 'You are a code review expert. Summarize diffs clearly and concisely.',
	'architecture-analysis': 'You are a software architect. Analyze dependencies, structure, and design patterns.',
};

export class CopilotLLMProvider implements ILLMProvider {
	readonly providerId = 'github-copilot';
	readonly displayName = 'GitHub Copilot';

	private readonly config: CopilotProviderConfig;
	private readonly fetchFn: typeof globalThis.fetch;
	private readonly githubApiBase: string;
	private readonly copilotApiBase: string;
	private readonly model: string;

	/** Cached Copilot session token. */
	private copilotToken: string | null = null;
	/** Token expiry as unix seconds. */
	private tokenExpiresAt = 0;

	constructor(config: CopilotProviderConfig, fetchFn?: typeof globalThis.fetch) {
		this.config = config;
		this.fetchFn = fetchFn ?? globalThis.fetch.bind(globalThis);
		this.githubApiBase = config.githubApiBase ?? DEFAULT_GITHUB_API;
		this.copilotApiBase = config.copilotApiBase ?? DEFAULT_COPILOT_API;
		this.model = config.model ?? DEFAULT_MODEL;
	}

	async generate(request: LLMRequest): Promise<LLMResponse> {
		const start = Date.now();
		const token = await this.getToken();
		const systemPrompt = TASK_TYPE_SYSTEM_PROMPTS[request.taskType] ?? '';

		const body = {
			model: this.model,
			messages: [
				...(systemPrompt ? [{ role: 'system' as const, content: systemPrompt }] : []),
				{ role: 'user' as const, content: request.context ? `${request.context}\n\n${request.prompt}` : request.prompt },
			],
			...(request.maxTokens != null ? { max_tokens: request.maxTokens } : {}),
			...(request.temperature != null ? { temperature: request.temperature } : {}),
		};

		const url = `${this.copilotApiBase}/chat/completions`;
		const res = await this.fetchFn(url, {
			method: 'POST',
			headers: {
				'Authorization': `Bearer ${token}`,
				'Content-Type': 'application/json',
				'Editor-Version': 'Glassbox/1.0.0',
				'Copilot-Integration-Id': 'glassbox-ide',
			},
			body: JSON.stringify(body),
		});

		if (!res.ok) {
			const text = await res.text().catch(() => '');
			throw new Error(`Copilot API error ${res.status}: ${text}`);
		}

		const data = await res.json() as ChatCompletionResponse;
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
			await this.getToken();
			return true;
		} catch {
			return false;
		}
	}

	// --------------------------------------------------------------- private

	/**
	 * Returns a valid Copilot session token, refreshing if needed.
	 * The GitHub token is exchanged for a short-lived Copilot token via
	 * the GitHub API token exchange endpoint.
	 */
	private async getToken(): Promise<string> {
		const now = Date.now();
		if (this.copilotToken && this.tokenExpiresAt * 1000 - now > TOKEN_REFRESH_MARGIN_MS) {
			return this.copilotToken;
		}

		const url = `${this.githubApiBase}/copilot_internal/v2/token`;
		const res = await this.fetchFn(url, {
			method: 'GET',
			headers: {
				'Authorization': `token ${this.config.githubToken}`,
				'Accept': 'application/json',
			},
		});

		if (!res.ok) {
			const text = await res.text().catch(() => '');
			throw new Error(`Copilot token exchange failed ${res.status}: ${text}`);
		}

		const data = await res.json() as CopilotTokenResponse;
		this.copilotToken = data.token;
		this.tokenExpiresAt = data.expires_at;
		return data.token;
	}
}
