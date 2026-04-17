// ---------------------------------------------------------------------------
// CopilotLLMProvider
// ---------------------------------------------------------------------------
// Real LLM provider that uses GitHub Copilot for all LLM operations.
// ---------------------------------------------------------------------------

import * as vscode from 'vscode';
import type { LLMRequest, LLMResponse } from '../domain/models.ts';
import type { ILLMProvider } from '../domain/providers.ts';
import { copilotChat } from './copilotHelper.ts';

export class CopilotLLMProvider implements ILLMProvider {
	readonly providerId = 'copilot-llm';
	readonly displayName = 'GitHub Copilot';

	async generate(request: LLMRequest): Promise<LLMResponse> {
		const start = Date.now();
		const content = await copilotChat(request.prompt);
		return {
			content,
			model: 'gpt-4o',
			provider: this.providerId,
			tokenUsage: { prompt: request.prompt.length, completion: content.length, total: request.prompt.length + content.length },
			durationMs: Date.now() - start,
		};
	}

	async explainCode(code: string, context?: string): Promise<LLMResponse> {
		const prompt =
			'Explain the following code in plain English. Be concise and focus on what the code does, its control flow, and any notable patterns.\n' +
			(context ? `\nContext: ${context}\n` : '') +
			'\n```\n' + code + '\n```';
		const start = Date.now();
		const content = await copilotChat(prompt);
		return {
			content,
			model: 'gpt-4o',
			provider: this.providerId,
			tokenUsage: { prompt: prompt.length, completion: content.length, total: prompt.length + content.length },
			durationMs: Date.now() - start,
		};
	}

	async summarizeDiff(diff: string, specContext?: string): Promise<LLMResponse> {
		const prompt =
			'Summarize the following code changes. Describe what was changed, why it might have been changed, and any potential impact.\n' +
			(specContext ? `\nSpec context: ${specContext}\n` : '') +
			'\n```diff\n' + diff + '\n```';
		const start = Date.now();
		const content = await copilotChat(prompt);
		return {
			content,
			model: 'gpt-4o',
			provider: this.providerId,
			tokenUsage: { prompt: prompt.length, completion: content.length, total: prompt.length + content.length },
			durationMs: Date.now() - start,
		};
	}

	async analyzeForSecurity(code: string, context?: string): Promise<LLMResponse> {
		const prompt =
			'Analyze the following code for security vulnerabilities. Identify any OWASP Top 10 concerns, injection points, authentication gaps, data exposure risks, or other security issues.\n' +
			(context ? `\nContext: ${context}\n` : '') +
			'\n```\n' + code + '\n```';
		const start = Date.now();
		const content = await copilotChat(prompt);
		return {
			content,
			model: 'gpt-4o',
			provider: this.providerId,
			tokenUsage: { prompt: prompt.length, completion: content.length, total: prompt.length + content.length },
			durationMs: Date.now() - start,
		};
	}

	async healthCheck(): Promise<boolean> {
		try {
			const models = await vscode.lm.selectChatModels();
			if (models.length > 0) { return true; }
			const session = await vscode.authentication.getSession('github', ['read:user'], { silent: true });
			return !!session;
		} catch {
			return false;
		}
	}
}
