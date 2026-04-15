// ---------------------------------------------------------------------------
// Phase 9 — Real Adapter Tests
// ---------------------------------------------------------------------------

import { describe, it, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import { LLMTaskType } from '../../domain/models.ts';
import type { LLMRequest, LLMResponse } from '../../domain/models.ts';
import type { ILLMProvider, ISecurityScanProvider, IDependencyScanProvider } from '../../domain/providers.ts';

import { OpenAILLMProvider, type OpenAIProviderConfig } from '../openai/openAILLMProvider.ts';
import { AnthropicLLMProvider, type AnthropicProviderConfig } from '../anthropic/anthropicLLMProvider.ts';
import { OllamaLLMProvider, type OllamaProviderConfig } from '../ollama/ollamaLLMProvider.ts';
import { CopilotLLMProvider, type CopilotProviderConfig } from '../copilot/copilotLLMProvider.ts';
import { SemgrepScanProvider } from '../semgrep/semgrepScanProvider.ts';
import { OSVDependencyScanProvider } from '../osv/osvDependencyScanProvider.ts';

// ========================= Helpers =========================================

/**
 * Extract call arguments from a mock function.
 * Works around mock.fn() not inferring parameter types from the callback.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function callArgs(mockFn: object, callIndex: number): any[] {
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	return ((mockFn as any).mock.calls[callIndex] as any).arguments;
}

function makeRequest(overrides?: Partial<LLMRequest>): LLMRequest {
	return {
		taskType: LLMTaskType.CodeExplanation,
		prompt: 'Explain this code',
		...overrides,
	};
}

function jsonResponse(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json' },
	});
}

function textResponse(text: string, status: number): Response {
	return new Response(text, { status });
}

// ========================= OpenAI ==========================================

describe('OpenAILLMProvider', () => {
	const config: OpenAIProviderConfig = {
		apiBase: 'https://api.openai.com/v1',
		apiKey: 'sk-test-key',
		model: 'gpt-4o',
	};

	function openAIResponse(content = 'Hello world') {
		return jsonResponse({
			id: 'chatcmpl-1',
			model: 'gpt-4o',
			choices: [{ message: { content } }],
			usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 },
		});
	}

	it('implements ILLMProvider', () => {
		const p: ILLMProvider = new OpenAILLMProvider(config, mock.fn(() => Promise.resolve(openAIResponse())));
		assert.equal(typeof p.generate, 'function');
		assert.equal(typeof p.explainCode, 'function');
		assert.equal(typeof p.summarizeDiff, 'function');
		assert.equal(typeof p.analyzeForSecurity, 'function');
		assert.equal(typeof p.healthCheck, 'function');
	});

	it('has correct providerId', () => {
		const p = new OpenAILLMProvider(config);
		assert.equal(p.providerId, 'openai-gpt-4o');
		assert.equal(p.displayName, 'OpenAI');
	});

	it('generate sends correct request shape', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(openAIResponse('result')));
		const p = new OpenAILLMProvider(config, fetchMock);

		const result = await p.generate(makeRequest({ maxTokens: 100, temperature: 0.5 }));
		assert.equal(result.content, 'result');
		assert.equal(result.model, 'gpt-4o');
		assert.equal(result.provider, 'openai-gpt-4o');
		assert.equal(result.tokenUsage.prompt, 10);
		assert.equal(result.tokenUsage.completion, 20);
		assert.equal(result.tokenUsage.total, 30);
		assert.equal(typeof result.durationMs, 'number');

		assert.equal(fetchMock.mock.callCount(), 1);
		const [url, opts] = callArgs(fetchMock, 0);
		assert.equal(url, 'https://api.openai.com/v1/chat/completions');
		assert.equal(opts.method, 'POST');
		const body = JSON.parse(opts.body);
		assert.equal(body.model, 'gpt-4o');
		assert.equal(body.max_tokens, 100);
		assert.equal(body.temperature, 0.5);
		assert.ok(body.messages.length >= 1);
	});

	it('sends Authorization header with Bearer token', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(openAIResponse()));
		const p = new OpenAILLMProvider(config, fetchMock);
		await p.generate(makeRequest());

		const opts = callArgs(fetchMock, 0)[1];
		assert.equal(opts.headers['Authorization'], 'Bearer sk-test-key');
	});

	it('sends Organization header when configured', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(openAIResponse()));
		const p = new OpenAILLMProvider({ ...config, organization: 'org-123' }, fetchMock);
		await p.generate(makeRequest());

		const opts = callArgs(fetchMock, 0)[1];
		assert.equal(opts.headers['OpenAI-Organization'], 'org-123');
	});

	it('throws on non-ok response', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(textResponse('Unauthorized', 401)));
		const p = new OpenAILLMProvider(config, fetchMock);
		await assert.rejects(() => p.generate(makeRequest()), /OpenAI API error 401/);
	});

	it('explainCode delegates to generate', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(openAIResponse('explained')));
		const p = new OpenAILLMProvider(config, fetchMock);
		const result = await p.explainCode('const x = 1;');
		assert.equal(result.content, 'explained');
	});

	it('summarizeDiff delegates to generate', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(openAIResponse('summary')));
		const p = new OpenAILLMProvider(config, fetchMock);
		const result = await p.summarizeDiff('+line');
		assert.equal(result.content, 'summary');
	});

	it('analyzeForSecurity delegates to generate', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(openAIResponse('secure')));
		const p = new OpenAILLMProvider(config, fetchMock);
		const result = await p.analyzeForSecurity('eval(input)');
		assert.equal(result.content, 'secure');
	});

	it('healthCheck returns true when /models is ok', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(jsonResponse({ data: [] })));
		const p = new OpenAILLMProvider(config, fetchMock);
		assert.equal(await p.healthCheck(), true);
		assert.equal(callArgs(fetchMock, 0)[0], 'https://api.openai.com/v1/models');
	});

	it('healthCheck returns false on network error', async () => {
		const fetchMock = mock.fn(() => Promise.reject(new Error('ECONNREFUSED')));
		const p = new OpenAILLMProvider(config, fetchMock);
		assert.equal(await p.healthCheck(), false);
	});

	it('healthCheck returns false on non-ok response', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(textResponse('', 403)));
		const p = new OpenAILLMProvider(config, fetchMock);
		assert.equal(await p.healthCheck(), false);
	});

	it('includes system prompt for task type', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(openAIResponse()));
		const p = new OpenAILLMProvider(config, fetchMock);
		await p.generate(makeRequest({ taskType: LLMTaskType.SecurityAnalysis }));

		const body = JSON.parse(callArgs(fetchMock, 0)[1].body);
		const systemMsg = body.messages.find((m: { role: string }) => m.role === 'system');
		assert.ok(systemMsg);
		assert.ok(systemMsg.content.includes('security'));
	});

	it('handles missing usage field', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(jsonResponse({
			id: 'chatcmpl-1', model: 'gpt-4o', choices: [{ message: { content: 'hi' } }],
		})));
		const p = new OpenAILLMProvider(config, fetchMock);
		const result = await p.generate(makeRequest());
		assert.equal(result.tokenUsage.total, 0);
	});

	it('handles null content in choice', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(jsonResponse({
			id: 'chatcmpl-1', model: 'gpt-4o', choices: [{ message: { content: null } }],
			usage: { prompt_tokens: 5, completion_tokens: 0, total_tokens: 5 },
		})));
		const p = new OpenAILLMProvider(config, fetchMock);
		const result = await p.generate(makeRequest());
		assert.equal(result.content, '');
	});
});

// ========================= Anthropic =======================================

describe('AnthropicLLMProvider', () => {
	const config: AnthropicProviderConfig = {
		apiBase: 'https://api.anthropic.com',
		apiKey: 'sk-ant-test',
		model: 'claude-sonnet-4-20250514',
	};

	function anthropicResponse(text = 'Hello') {
		return jsonResponse({
			id: 'msg-1',
			model: 'claude-sonnet-4-20250514',
			content: [{ type: 'text', text }],
			usage: { input_tokens: 15, output_tokens: 25 },
		});
	}

	it('implements ILLMProvider', () => {
		const p: ILLMProvider = new AnthropicLLMProvider(config, mock.fn(() => Promise.resolve(anthropicResponse())));
		assert.equal(typeof p.generate, 'function');
	});

	it('has correct providerId', () => {
		const p = new AnthropicLLMProvider(config);
		assert.equal(p.providerId, 'anthropic-claude-sonnet-4-20250514');
		assert.equal(p.displayName, 'Anthropic');
	});

	it('generate sends correct request to /v1/messages', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(anthropicResponse('result')));
		const p = new AnthropicLLMProvider(config, fetchMock);

		const result = await p.generate(makeRequest());
		assert.equal(result.content, 'result');
		assert.equal(result.tokenUsage.prompt, 15);
		assert.equal(result.tokenUsage.completion, 25);
		assert.equal(result.tokenUsage.total, 40);

		const [url, opts] = callArgs(fetchMock, 0);
		assert.equal(url, 'https://api.anthropic.com/v1/messages');
		const body = JSON.parse(opts.body);
		assert.equal(body.model, 'claude-sonnet-4-20250514');
		assert.equal(body.max_tokens, 4096); // default
	});

	it('sends x-api-key and anthropic-version headers', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(anthropicResponse()));
		const p = new AnthropicLLMProvider(config, fetchMock);
		await p.generate(makeRequest());

		const opts = callArgs(fetchMock, 0)[1];
		assert.equal(opts.headers['x-api-key'], 'sk-ant-test');
		assert.equal(opts.headers['anthropic-version'], '2023-06-01');
	});

	it('uses custom apiVersion', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(anthropicResponse()));
		const p = new AnthropicLLMProvider({ ...config, apiVersion: '2024-01-01' }, fetchMock);
		await p.generate(makeRequest());

		const opts = callArgs(fetchMock, 0)[1];
		assert.equal(opts.headers['anthropic-version'], '2024-01-01');
	});

	it('throws on non-ok response', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(textResponse('Rate limited', 429)));
		const p = new AnthropicLLMProvider(config, fetchMock);
		await assert.rejects(() => p.generate(makeRequest()), /Anthropic API error 429/);
	});

	it('healthCheck sends minimal request', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(anthropicResponse()));
		const p = new AnthropicLLMProvider(config, fetchMock);
		assert.equal(await p.healthCheck(), true);

		const body = JSON.parse(callArgs(fetchMock, 0)[1].body);
		assert.equal(body.max_tokens, 1);
	});

	it('healthCheck returns false on error', async () => {
		const fetchMock = mock.fn(() => Promise.reject(new Error('network')));
		const p = new AnthropicLLMProvider(config, fetchMock);
		assert.equal(await p.healthCheck(), false);
	});

	it('sends system prompt via system field (not in messages)', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(anthropicResponse()));
		const p = new AnthropicLLMProvider(config, fetchMock);
		await p.generate(makeRequest({ taskType: LLMTaskType.SecurityAnalysis }));

		const body = JSON.parse(callArgs(fetchMock, 0)[1].body);
		assert.ok(typeof body.system === 'string');
		assert.ok(body.system.includes('security'));
		// No system message in messages array
		assert.ok(body.messages.every((m: { role: string }) => m.role !== 'system'));
	});

	it('explainCode delegates to generate', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(anthropicResponse('explained')));
		const p = new AnthropicLLMProvider(config, fetchMock);
		const result = await p.explainCode('fn()');
		assert.equal(result.content, 'explained');
	});

	it('handles empty content array', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(jsonResponse({
			id: 'msg-1', model: 'claude-sonnet-4-20250514', content: [],
			usage: { input_tokens: 5, output_tokens: 0 },
		})));
		const p = new AnthropicLLMProvider(config, fetchMock);
		const result = await p.generate(makeRequest());
		assert.equal(result.content, '');
	});
});

// ========================= Ollama ==========================================

describe('OllamaLLMProvider', () => {
	const config: OllamaProviderConfig = {
		apiBase: 'http://localhost:11434',
		model: 'codellama',
	};

	function ollamaResponse(content = 'Hello') {
		return jsonResponse({
			model: 'codellama',
			message: { role: 'assistant', content },
			done: true,
			prompt_eval_count: 8,
			eval_count: 12,
		});
	}

	it('implements ILLMProvider', () => {
		const p: ILLMProvider = new OllamaLLMProvider(config, mock.fn(() => Promise.resolve(ollamaResponse())));
		assert.equal(typeof p.generate, 'function');
	});

	it('has correct providerId', () => {
		const p = new OllamaLLMProvider(config);
		assert.equal(p.providerId, 'ollama-codellama');
		assert.equal(p.displayName, 'Ollama');
	});

	it('generate sends to /api/chat with stream false', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(ollamaResponse('result')));
		const p = new OllamaLLMProvider(config, fetchMock);

		const result = await p.generate(makeRequest());
		assert.equal(result.content, 'result');
		assert.equal(result.tokenUsage.prompt, 8);
		assert.equal(result.tokenUsage.completion, 12);
		assert.equal(result.tokenUsage.total, 20);

		const [url, opts] = callArgs(fetchMock, 0);
		assert.equal(url, 'http://localhost:11434/api/chat');
		const body = JSON.parse(opts.body);
		assert.equal(body.model, 'codellama');
		assert.equal(body.stream, false);
	});

	it('does not send auth headers', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(ollamaResponse()));
		const p = new OllamaLLMProvider(config, fetchMock);
		await p.generate(makeRequest());

		const opts = callArgs(fetchMock, 0)[1];
		assert.equal(opts.headers['Authorization'], undefined);
	});

	it('maps maxTokens to options.num_predict', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(ollamaResponse()));
		const p = new OllamaLLMProvider(config, fetchMock);
		await p.generate(makeRequest({ maxTokens: 256 }));

		const body = JSON.parse(callArgs(fetchMock, 0)[1].body);
		assert.equal(body.options.num_predict, 256);
	});

	it('throws on non-ok response', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(textResponse('not found', 404)));
		const p = new OllamaLLMProvider(config, fetchMock);
		await assert.rejects(() => p.generate(makeRequest()), /Ollama API error 404/);
	});

	it('healthCheck queries /api/tags', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(jsonResponse({ models: [] })));
		const p = new OllamaLLMProvider(config, fetchMock);
		assert.equal(await p.healthCheck(), true);
		assert.equal(callArgs(fetchMock, 0)[0], 'http://localhost:11434/api/tags');
	});

	it('healthCheck returns false on error', async () => {
		const fetchMock = mock.fn(() => Promise.reject(new Error('no Ollama')));
		const p = new OllamaLLMProvider(config, fetchMock);
		assert.equal(await p.healthCheck(), false);
	});

	it('handles missing token counts', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(jsonResponse({
			model: 'codellama', message: { role: 'assistant', content: 'hi' }, done: true,
		})));
		const p = new OllamaLLMProvider(config, fetchMock);
		const result = await p.generate(makeRequest());
		assert.equal(result.tokenUsage.total, 0);
	});
});

// ========================= GitHub Copilot ==================================

describe('CopilotLLMProvider', () => {
	const config: CopilotProviderConfig = {
		githubToken: 'ghp_test123',
		copilotApiBase: 'https://api.githubcopilot.com',
		githubApiBase: 'https://api.github.com',
		model: 'gpt-4o',
	};

	function tokenResponse(expiresAt?: number) {
		return jsonResponse({
			token: 'tid=copilot-session-token',
			expires_at: expiresAt ?? Math.floor(Date.now() / 1000) + 3600,
		});
	}

	function completionResponse(content = 'Hello from Copilot') {
		return jsonResponse({
			id: 'chatcmpl-copilot-1',
			model: 'gpt-4o',
			choices: [{ message: { content } }],
			usage: { prompt_tokens: 5, completion_tokens: 10, total_tokens: 15 },
		});
	}

	it('implements ILLMProvider', () => {
		const fetchMock = mock.fn(() => Promise.resolve(tokenResponse()));
		const p: ILLMProvider = new CopilotLLMProvider(config, fetchMock);
		assert.equal(typeof p.generate, 'function');
		assert.equal(typeof p.explainCode, 'function');
		assert.equal(typeof p.healthCheck, 'function');
	});

	it('has correct providerId and displayName', () => {
		const p = new CopilotLLMProvider(config);
		assert.equal(p.providerId, 'github-copilot');
		assert.equal(p.displayName, 'GitHub Copilot');
	});

	it('exchanges GitHub token for Copilot token then sends request', async () => {
		let callIndex = 0;
		const fetchMock = mock.fn(() => {
			callIndex++;
			if (callIndex === 1) return Promise.resolve(tokenResponse());
			return Promise.resolve(completionResponse('result'));
		});
		const p = new CopilotLLMProvider(config, fetchMock);

		const result = await p.generate(makeRequest());
		assert.equal(result.content, 'result');
		assert.equal(result.provider, 'github-copilot');
		assert.equal(result.tokenUsage.total, 15);

		// First call: token exchange
		assert.equal(callArgs(fetchMock, 0)[0], 'https://api.github.com/copilot_internal/v2/token');
		const tokenOpts = callArgs(fetchMock, 0)[1];
		assert.equal(tokenOpts.headers['Authorization'], 'token ghp_test123');

		// Second call: chat completion
		assert.equal(callArgs(fetchMock, 1)[0], 'https://api.githubcopilot.com/chat/completions');
		const chatOpts = callArgs(fetchMock, 1)[1];
		assert.equal(chatOpts.headers['Authorization'], 'Bearer tid=copilot-session-token');
	});

	it('caches token and reuses it', async () => {
		let callIndex = 0;
		const fetchMock = mock.fn(() => {
			callIndex++;
			if (callIndex === 1) return Promise.resolve(tokenResponse());
			return Promise.resolve(completionResponse());
		});
		const p = new CopilotLLMProvider(config, fetchMock);

		await p.generate(makeRequest());
		await p.generate(makeRequest());

		// Only 1 token exchange + 2 completions = 3 calls
		assert.equal(fetchMock.mock.callCount(), 3);
	});

	it('refreshes token when expired', async () => {
		const expiredToken = Math.floor(Date.now() / 1000) - 100;
		let callIndex = 0;
		const fetchMock = mock.fn(() => {
			callIndex++;
			if (callIndex === 1) return Promise.resolve(tokenResponse(expiredToken));
			if (callIndex === 2) return Promise.resolve(completionResponse());
			if (callIndex === 3) return Promise.resolve(tokenResponse()); // new token
			return Promise.resolve(completionResponse());
		});
		const p = new CopilotLLMProvider(config, fetchMock);

		await p.generate(makeRequest()); // token exchange (expired) + completion
		await p.generate(makeRequest()); // re-exchange + completion

		assert.equal(fetchMock.mock.callCount(), 4);
	});

	it('sends Editor-Version and Copilot-Integration-Id headers', async () => {
		let callIndex = 0;
		const fetchMock = mock.fn(() => {
			callIndex++;
			if (callIndex === 1) return Promise.resolve(tokenResponse());
			return Promise.resolve(completionResponse());
		});
		const p = new CopilotLLMProvider(config, fetchMock);
		await p.generate(makeRequest());

		const chatOpts = callArgs(fetchMock, 1)[1];
		assert.equal(chatOpts.headers['Editor-Version'], 'Glassbox/1.0.0');
		assert.equal(chatOpts.headers['Copilot-Integration-Id'], 'glassbox-ide');
	});

	it('throws on token exchange failure', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(textResponse('Unauthorized', 401)));
		const p = new CopilotLLMProvider(config, fetchMock);
		await assert.rejects(() => p.generate(makeRequest()), /Copilot token exchange failed 401/);
	});

	it('throws on completion API failure', async () => {
		let callIndex = 0;
		const fetchMock = mock.fn(() => {
			callIndex++;
			if (callIndex === 1) return Promise.resolve(tokenResponse());
			return Promise.resolve(textResponse('Server Error', 500));
		});
		const p = new CopilotLLMProvider(config, fetchMock);
		await assert.rejects(() => p.generate(makeRequest()), /Copilot API error 500/);
	});

	it('healthCheck returns true when token exchange succeeds', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(tokenResponse()));
		const p = new CopilotLLMProvider(config, fetchMock);
		assert.equal(await p.healthCheck(), true);
	});

	it('healthCheck returns false when token exchange fails', async () => {
		const fetchMock = mock.fn(() => Promise.reject(new Error('network')));
		const p = new CopilotLLMProvider(config, fetchMock);
		assert.equal(await p.healthCheck(), false);
	});

	it('uses default config values', () => {
		const p = new CopilotLLMProvider({ githubToken: 'ghp_x' });
		assert.equal(p.providerId, 'github-copilot');
	});

	it('explainCode delegates to generate', async () => {
		let callIndex = 0;
		const fetchMock = mock.fn(() => {
			callIndex++;
			if (callIndex === 1) return Promise.resolve(tokenResponse());
			return Promise.resolve(completionResponse('explained'));
		});
		const p = new CopilotLLMProvider(config, fetchMock);
		const result = await p.explainCode('x = 1');
		assert.equal(result.content, 'explained');
	});
});

// ========================= Semgrep =========================================

describe('SemgrepScanProvider', () => {
	function makeSemgrepOutput(results: unknown[] = []): string {
		return JSON.stringify({ results, errors: [] });
	}

	function makeSemgrepResult(overrides: Record<string, unknown> = {}) {
		return {
			check_id: 'javascript.express.security.injection.sql-injection',
			path: 'src/db.ts',
			start: { line: 10, col: 1 },
			end: { line: 10, col: 50 },
			extra: {
				message: 'SQL injection found',
				severity: 'ERROR',
				metadata: {
					cwe: 'CWE-89',
					owasp: 'A03:2021',
					confidence: 'HIGH',
					impact: 'HIGH',
				},
				...overrides,
			},
		};
	}

	it('implements ISecurityScanProvider', () => {
		const exec = mock.fn((_bin: string, _args: string[], _opts: unknown) =>
			Promise.resolve({ stdout: makeSemgrepOutput(), stderr: '' }),
		) as never;
		const p: ISecurityScanProvider = new SemgrepScanProvider(undefined, exec);
		assert.equal(typeof p.scan, 'function');
		assert.equal(typeof p.scanFile, 'function');
		assert.equal(typeof p.scanDiff, 'function');
		assert.equal(typeof p.filterFindings, 'function');
		assert.equal(typeof p.healthCheck, 'function');
	});

	it('has correct providerId', () => {
		const p = new SemgrepScanProvider();
		assert.equal(p.providerId, 'semgrep');
	});

	it('scan() runs semgrep with --json and parses output', async () => {
		const exec = mock.fn((_bin: string, _args: string[], _opts: unknown) =>
			Promise.resolve({ stdout: makeSemgrepOutput([makeSemgrepResult()]), stderr: '' }),
		) as never;
		const p = new SemgrepScanProvider({ binary: '/usr/bin/semgrep' }, exec);

		const findings = await p.scan();
		assert.equal(findings.length, 1);
		assert.equal(findings[0]!.description, 'SQL injection found');
		assert.equal(findings[0]!.severity, 'HIGH'); // ERROR → HIGH
		assert.equal(findings[0]!.confidence, 'high');
		assert.equal(findings[0]!.cwe, 'CWE-89');
		assert.equal(findings[0]!.affectedFiles[0], 'src/db.ts');
		assert.ok(findings[0]!.source.startsWith('semgrep:'));

		// Verify binary and args
		const [bin, args] = callArgs(exec, 0);
		assert.equal(bin, '/usr/bin/semgrep');
		assert.ok(args.includes('--json'));
		assert.ok(args.includes('--config'));
		assert.ok(args.includes('auto'));
		assert.ok(args.includes('.'));
	});

	it('scan() passes file paths when provided', async () => {
		const exec = mock.fn((_bin: string, _args: string[], _opts: unknown) =>
			Promise.resolve({ stdout: makeSemgrepOutput([]), stderr: '' }),
		) as never;
		const p = new SemgrepScanProvider(undefined, exec);
		await p.scan(['src/a.ts', 'src/b.ts']);

		const args: string[] = callArgs(exec, 0)[1];
		assert.ok(args.includes('src/a.ts'));
		assert.ok(args.includes('src/b.ts'));
		assert.ok(!args.includes('.'));
	});

	it('scanFile delegates to scan with single path', async () => {
		const exec = mock.fn((_bin: string, _args: string[], _opts: unknown) =>
			Promise.resolve({ stdout: makeSemgrepOutput([]), stderr: '' }),
		) as never;
		const p = new SemgrepScanProvider(undefined, exec);
		await p.scanFile('src/x.ts');

		const args: string[] = callArgs(exec, 0)[1];
		assert.ok(args.includes('src/x.ts'));
	});

	it('scanDiff extracts file paths from diff headers', async () => {
		const exec = mock.fn((_bin: string, _args: string[], _opts: unknown) =>
			Promise.resolve({ stdout: makeSemgrepOutput([]), stderr: '' }),
		) as never;
		const p = new SemgrepScanProvider(undefined, exec);

		const diff = `--- a/src/old.ts\n+++ b/src/new.ts\n@@ -1,3 +1,4 @@\n+added`;
		await p.scanDiff(diff);

		const args: string[] = callArgs(exec, 0)[1];
		assert.ok(args.includes('src/old.ts'));
		assert.ok(args.includes('src/new.ts'));
	});

	it('scanDiff returns empty array for empty diff', async () => {
		const exec = mock.fn() as never;
		const p = new SemgrepScanProvider(undefined, exec);
		const result = await p.scanDiff('');
		assert.deepEqual(result, []);
	});

	it('maps severity: ERROR→HIGH, WARNING→MEDIUM, INFO→LOW', async () => {
		const results = [
			{ ...makeSemgrepResult(), extra: { ...makeSemgrepResult().extra, severity: 'ERROR' } },
			{ ...makeSemgrepResult(), extra: { ...makeSemgrepResult().extra, severity: 'WARNING' } },
			{ ...makeSemgrepResult(), extra: { ...makeSemgrepResult().extra, severity: 'INFO' } },
		];
		const exec = mock.fn((_bin: string, _args: string[], _opts: unknown) =>
			Promise.resolve({ stdout: makeSemgrepOutput(results), stderr: '' }),
		) as never;
		const p = new SemgrepScanProvider(undefined, exec);
		const findings = await p.scan();
		assert.equal(findings[0]!.severity, 'HIGH');
		assert.equal(findings[1]!.severity, 'MEDIUM');
		assert.equal(findings[2]!.severity, 'LOW');
	});

	it('maps category from check_id', async () => {
		const result = { ...makeSemgrepResult(), check_id: 'python.flask.security.xss.reflected-xss' };
		const exec = mock.fn((_bin: string, _args: string[], _opts: unknown) =>
			Promise.resolve({ stdout: makeSemgrepOutput([result]), stderr: '' }),
		) as never;
		const p = new SemgrepScanProvider(undefined, exec);
		const findings = await p.scan();
		assert.equal(findings[0]!.category, 'xss');
	});

	it('filterFindings filters by severity', async () => {
		const p = new SemgrepScanProvider();
		const { Severity } = await import('../../domain/models.ts');
		const findings = [
			{ severity: Severity.High } as never,
			{ severity: Severity.Low } as never,
		];
		const filtered = p.filterFindings(findings, { severities: [Severity.High] });
		assert.equal(filtered.length, 1);
	});

	it('handles semgrep exit code 1 with valid JSON', async () => {
		const err = Object.assign(new Error('exit 1'), {
			stdout: makeSemgrepOutput([makeSemgrepResult()]),
			stderr: '',
		});
		const exec = mock.fn((_bin: string, _args: string[], _opts: unknown) =>
			Promise.reject(err),
		) as never;
		const p = new SemgrepScanProvider(undefined, exec);
		const findings = await p.scan();
		assert.equal(findings.length, 1);
	});

	it('throws when semgrep fails without valid JSON', async () => {
		const exec = mock.fn((_bin: string, _args: string[], _opts: unknown) =>
			Promise.reject(new Error('command not found')),
		) as never;
		const p = new SemgrepScanProvider(undefined, exec);
		await assert.rejects(() => p.scan(), /Semgrep execution failed/);
	});

	it('healthCheck runs semgrep --version', async () => {
		const exec = mock.fn((_bin: string, _args: string[], _opts: unknown) =>
			Promise.resolve({ stdout: '1.50.0', stderr: '' }),
		) as never;
		const p = new SemgrepScanProvider(undefined, exec);
		assert.equal(await p.healthCheck(), true);
		assert.deepEqual(callArgs(exec, 0)[1], ['--version']);
	});

	it('healthCheck returns false when semgrep not found', async () => {
		const exec = mock.fn((_bin: string, _args: string[], _opts: unknown) =>
			Promise.reject(new Error('ENOENT')),
		) as never;
		const p = new SemgrepScanProvider(undefined, exec);
		assert.equal(await p.healthCheck(), false);
	});

	it('handles CWE as array', async () => {
		const result = makeSemgrepResult();
		(result.extra.metadata as Record<string, unknown>).cwe = ['CWE-89', 'CWE-564'];
		const exec = mock.fn((_bin: string, _args: string[], _opts: unknown) =>
			Promise.resolve({ stdout: makeSemgrepOutput([result]), stderr: '' }),
		) as never;
		const p = new SemgrepScanProvider(undefined, exec);
		const findings = await p.scan();
		assert.equal(findings[0]!.cwe, 'CWE-89');
	});
});

// ========================= OSV =============================================

describe('OSVDependencyScanProvider', () => {
	it('implements IDependencyScanProvider', () => {
		const p: IDependencyScanProvider = new OSVDependencyScanProvider();
		assert.equal(typeof p.scanVulnerabilities, 'function');
		assert.equal(typeof p.scanLicenses, 'function');
		assert.equal(typeof p.assessUpdateRisk, 'function');
		assert.equal(typeof p.healthCheck, 'function');
	});

	it('has correct providerId', () => {
		const p = new OSVDependencyScanProvider();
		assert.equal(p.providerId, 'osv');
	});

	it('scanVulnerabilities returns empty for no packages', async () => {
		const p = new OSVDependencyScanProvider();
		const vulns = await p.scanVulnerabilities();
		assert.deepEqual(vulns, []);
	});

	it('scanVulnerabilities sends batch query and parses results', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(jsonResponse({
			results: [
				{
					vulns: [
						{
							id: 'GHSA-xxx',
							summary: 'Prototype pollution',
							aliases: ['CVE-2021-23337'],
							severity: [{ type: 'CVSS_V3', score: '7.5' }],
							affected: [{
								ranges: [{ type: 'SEMVER', events: [{ introduced: '0' }, { fixed: '4.17.21' }] }],
							}],
						},
					],
				},
				{ vulns: [] },
			],
		})));

		const p = new OSVDependencyScanProvider({ apiBase: 'https://osv.test' }, fetchMock);
		p.setPackages([
			{ name: 'lodash', version: '4.17.20' },
			{ name: 'express', version: '4.18.2' },
		]);

		const vulns = await p.scanVulnerabilities();
		assert.equal(vulns.length, 1);
		assert.equal(vulns[0]!.packageName, 'lodash');
		assert.equal(vulns[0]!.cveId, 'CVE-2021-23337');
		assert.equal(vulns[0]!.severity, 'HIGH');
		assert.equal(vulns[0]!.fixedInVersion, '4.17.21');
		assert.equal(vulns[0]!.description, 'Prototype pollution');

		const [url, opts] = callArgs(fetchMock, 0);
		assert.equal(url, 'https://osv.test/v1/querybatch');
		const body = JSON.parse(opts.body);
		assert.equal(body.queries.length, 2);
		assert.equal(body.queries[0].package.name, 'lodash');
		assert.equal(body.queries[0].package.ecosystem, 'npm');
	});

	it('maps CVSS scores to severity levels', async () => {
		const mkVuln = (score: string) => ({
			id: 'V-1', severity: [{ type: 'CVSS_V3', score }],
		});
		const fetchMock = mock.fn(() => Promise.resolve(jsonResponse({
			results: [
				{ vulns: [mkVuln('9.5')] },  // CRITICAL
				{ vulns: [mkVuln('7.0')] },  // HIGH
				{ vulns: [mkVuln('5.0')] },  // MEDIUM
				{ vulns: [mkVuln('2.0')] },  // LOW
			],
		})));

		const p = new OSVDependencyScanProvider(undefined, fetchMock);
		p.setPackages([
			{ name: 'a', version: '1' },
			{ name: 'b', version: '1' },
			{ name: 'c', version: '1' },
			{ name: 'd', version: '1' },
		]);

		const vulns = await p.scanVulnerabilities();
		assert.equal(vulns[0]!.severity, 'CRITICAL');
		assert.equal(vulns[1]!.severity, 'HIGH');
		assert.equal(vulns[2]!.severity, 'MEDIUM');
		assert.equal(vulns[3]!.severity, 'LOW');
	});

	it('defaults to MEDIUM when no CVSS score', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(jsonResponse({
			results: [{ vulns: [{ id: 'V-1', summary: 'Issue' }] }],
		})));
		const p = new OSVDependencyScanProvider(undefined, fetchMock);
		p.setPackages([{ name: 'x', version: '1' }]);

		const vulns = await p.scanVulnerabilities();
		assert.equal(vulns[0]!.severity, 'MEDIUM');
	});

	it('throws on API error', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(textResponse('Server Error', 500)));
		const p = new OSVDependencyScanProvider(undefined, fetchMock);
		p.setPackages([{ name: 'x', version: '1' }]);
		await assert.rejects(() => p.scanVulnerabilities(), /OSV API error 500/);
	});

	it('scanLicenses returns empty (OSV does not track licenses)', async () => {
		const p = new OSVDependencyScanProvider();
		const issues = await p.scanLicenses();
		assert.deepEqual(issues, []);
	});

	it('assessUpdateRisk queries target version for advisories', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(jsonResponse({
			vulns: [{ id: 'V-1', summary: 'Issue in new version' }],
		})));
		const p = new OSVDependencyScanProvider({ apiBase: 'https://osv.test' }, fetchMock);

		const impact = await p.assessUpdateRisk('lodash', '4.17.20', '4.17.21');
		assert.equal(impact.packageName, 'lodash');
		assert.equal(impact.currentVersion, '4.17.20');
		assert.equal(impact.targetVersion, '4.17.21');
		assert.equal(impact.securityAdvisories.length, 1);
		assert.ok(impact.securityAdvisories[0]!.includes('V-1'));

		const [url] = callArgs(fetchMock, 0);
		assert.equal(url, 'https://osv.test/v1/query');
	});

	it('assessUpdateRisk handles API failure gracefully', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(textResponse('error', 500)));
		const p = new OSVDependencyScanProvider(undefined, fetchMock);
		const impact = await p.assessUpdateRisk('x', '1', '2');
		assert.deepEqual(impact.securityAdvisories, []);
	});

	it('healthCheck returns true when API is reachable', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(jsonResponse({ vulns: [] })));
		const p = new OSVDependencyScanProvider(undefined, fetchMock);
		assert.equal(await p.healthCheck(), true);
	});

	it('healthCheck returns false on error', async () => {
		const fetchMock = mock.fn(() => Promise.reject(new Error('network')));
		const p = new OSVDependencyScanProvider(undefined, fetchMock);
		assert.equal(await p.healthCheck(), false);
	});

	it('uses custom ecosystem', async () => {
		const fetchMock = mock.fn(() => Promise.resolve(jsonResponse({ results: [{ vulns: [] }] })));
		const p = new OSVDependencyScanProvider({ ecosystem: 'PyPI' }, fetchMock);
		p.setPackages([{ name: 'flask', version: '2.0' }]);
		await p.scanVulnerabilities();

		const body = JSON.parse(callArgs(fetchMock, 0)[1].body);
		assert.equal(body.queries[0].package.ecosystem, 'PyPI');
	});
});

// ========================= Barrel Exports ===================================

describe('Adapter barrel exports', () => {
	it('exports all adapters from top-level barrel', async () => {
		const barrel = await import('../index.ts');

		// Mock adapters
		assert.equal(typeof barrel.MockLLMProvider, 'function');
		assert.equal(typeof barrel.MockSecurityScanProvider, 'function');
		assert.equal(typeof barrel.MockDependencyScanProvider, 'function');
		assert.equal(typeof barrel.MockCodeAnalysisProvider, 'function');
		assert.equal(typeof barrel.MockGitProvider, 'function');
		assert.equal(typeof barrel.MockSpecProvider, 'function');
		assert.equal(typeof barrel.MockAgentOrchestrator, 'function');

		// Real adapters
		assert.equal(typeof barrel.OpenAILLMProvider, 'function');
		assert.equal(typeof barrel.AnthropicLLMProvider, 'function');
		assert.equal(typeof barrel.OllamaLLMProvider, 'function');
		assert.equal(typeof barrel.CopilotLLMProvider, 'function');
		assert.equal(typeof barrel.SemgrepScanProvider, 'function');
		assert.equal(typeof barrel.OSVDependencyScanProvider, 'function');
	});

	it('exports from openai barrel', async () => {
		const barrel = await import('../openai/index.ts');
		assert.equal(typeof barrel.OpenAILLMProvider, 'function');
	});

	it('exports from anthropic barrel', async () => {
		const barrel = await import('../anthropic/index.ts');
		assert.equal(typeof barrel.AnthropicLLMProvider, 'function');
	});

	it('exports from ollama barrel', async () => {
		const barrel = await import('../ollama/index.ts');
		assert.equal(typeof barrel.OllamaLLMProvider, 'function');
	});

	it('exports from copilot barrel', async () => {
		const barrel = await import('../copilot/index.ts');
		assert.equal(typeof barrel.CopilotLLMProvider, 'function');
	});

	it('exports from semgrep barrel', async () => {
		const barrel = await import('../semgrep/index.ts');
		assert.equal(typeof barrel.SemgrepScanProvider, 'function');
	});

	it('exports from osv barrel', async () => {
		const barrel = await import('../osv/index.ts');
		assert.equal(typeof barrel.OSVDependencyScanProvider, 'function');
	});
});

// ========================= Provider Registry Integration ===================

describe('ProviderRegistry integration', () => {
	it('can swap mock LLM provider for OpenAI', async () => {
		const { ProviderRegistry } = await import('../../services/providerRegistry.ts');
		const registry = new ProviderRegistry();

		// Default is mock
		assert.equal(registry.getLLMProvider().providerId, 'mock-llm');

		// Swap to OpenAI
		const fetchMock = mock.fn(() => Promise.resolve(jsonResponse({
			id: 'x', model: 'gpt-4o', choices: [{ message: { content: 'hi' } }],
			usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
		})));
		const openai = new OpenAILLMProvider({
			apiBase: 'https://api.openai.com/v1',
			apiKey: 'test',
			model: 'gpt-4o',
		}, fetchMock);
		registry.registerLLMProvider(openai);

		assert.equal(registry.getLLMProvider().providerId, 'openai-gpt-4o');
		const result = await registry.getLLMProvider().generate(makeRequest());
		assert.equal(result.content, 'hi');
	});

	it('can swap mock LLM provider for Copilot', async () => {
		const { ProviderRegistry } = await import('../../services/providerRegistry.ts');
		const registry = new ProviderRegistry();

		const copilot = new CopilotLLMProvider({ githubToken: 'ghp_x' });
		registry.registerLLMProvider(copilot);

		assert.equal(registry.getLLMProvider().providerId, 'github-copilot');
		assert.equal(registry.getLLMProvider().displayName, 'GitHub Copilot');
	});

	it('can swap mock security provider for Semgrep', async () => {
		const { ProviderRegistry } = await import('../../services/providerRegistry.ts');
		const registry = new ProviderRegistry();

		const semgrep = new SemgrepScanProvider();
		registry.registerSecurityScanProvider(semgrep);

		assert.equal(registry.getSecurityScanProvider().providerId, 'semgrep');
	});

	it('can swap mock dependency provider for OSV', async () => {
		const { ProviderRegistry } = await import('../../services/providerRegistry.ts');
		const registry = new ProviderRegistry();

		const osv = new OSVDependencyScanProvider();
		registry.registerDependencyScanProvider(osv);

		assert.equal(registry.getDependencyScanProvider().providerId, 'osv');
	});
});

// ========================= LLM Router Integration ==========================

describe('LLMRouter integration with real providers', () => {
	it('routes specific task types to registered providers', async () => {
		const { ProviderRegistry } = await import('../../services/providerRegistry.ts');
		const { LLMRouter } = await import('../../services/llmRouter.ts');

		const registry = new ProviderRegistry();
		const router = new LLMRouter(registry, {
			routes: { [LLMTaskType.SecurityAnalysis]: 'openai-gpt-4o' },
		});

		const fetchMock = mock.fn(() => Promise.resolve(jsonResponse({
			id: 'x', model: 'gpt-4o', choices: [{ message: { content: 'secure' } }],
			usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
		})));
		const openai = new OpenAILLMProvider({
			apiBase: 'https://api.openai.com/v1',
			apiKey: 'test',
			model: 'gpt-4o',
		}, fetchMock);
		router.registerProvider(openai);

		const result = await router.route(makeRequest({ taskType: LLMTaskType.SecurityAnalysis }));
		assert.equal(result.content, 'secure');
		assert.equal(result.provider, 'openai-gpt-4o');
	});

	it('falls back to default (mock) for un-routed task types', async () => {
		const { ProviderRegistry } = await import('../../services/providerRegistry.ts');
		const { LLMRouter } = await import('../../services/llmRouter.ts');

		const registry = new ProviderRegistry();
		const router = new LLMRouter(registry);

		const result = await router.route(makeRequest({ taskType: LLMTaskType.CodeGeneration }));
		assert.ok(result.content.includes('[MockLLM]'));
	});

	it('healthCheckAll includes real providers', async () => {
		const { ProviderRegistry } = await import('../../services/providerRegistry.ts');
		const { LLMRouter } = await import('../../services/llmRouter.ts');

		const registry = new ProviderRegistry();
		const router = new LLMRouter(registry);

		const fetchMock = mock.fn(() => Promise.resolve(jsonResponse({ data: [] })));
		const openai = new OpenAILLMProvider({
			apiBase: 'https://api.openai.com/v1',
			apiKey: 'test',
			model: 'gpt-4o',
		}, fetchMock);
		router.registerProvider(openai);

		const results = await router.healthCheckAll();
		assert.equal(results.get('mock-llm'), true);
		assert.equal(results.get('openai-gpt-4o'), true);
	});
});
