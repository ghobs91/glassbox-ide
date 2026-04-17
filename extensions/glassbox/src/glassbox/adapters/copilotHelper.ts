// ---------------------------------------------------------------------------
// Copilot API Helper
// ---------------------------------------------------------------------------
// Shared utility for calling GitHub Copilot via vscode.lm or direct REST API.
// Used by all real providers that need LLM capabilities.
// ---------------------------------------------------------------------------

import * as vscode from 'vscode';

export interface CopilotTokenInfo {
	token: string;
	apiBase: string;
}

let cachedToken: { info: CopilotTokenInfo; expiresAt: number } | undefined;

/** Get a Copilot API token, cached until near expiry. */
export async function getCopilotToken(): Promise<CopilotTokenInfo> {
	if (cachedToken && Date.now() < cachedToken.expiresAt - 60_000) {
		return cachedToken.info;
	}

	const session = await vscode.authentication.getSession('github', ['read:user'], { createIfNone: true });
	if (!session) {
		throw new Error('GitHub sign-in required.');
	}

	const resp = await fetch('https://api.github.com/copilot_internal/v2/token', {
		headers: {
			'Authorization': `token ${session.accessToken}`,
			'Accept': 'application/json',
			'Editor-Version': 'vscode/1.100.0',
		},
	});
	if (!resp.ok) {
		throw new Error(`Copilot token request failed (${resp.status})`);
	}

	const data = await resp.json() as { token: string; expires_at: number; endpoints?: { api?: string } };
	const info: CopilotTokenInfo = {
		token: data.token,
		apiBase: data.endpoints?.api ?? 'https://api.githubcopilot.com',
	};
	cachedToken = { info, expiresAt: data.expires_at * 1000 };
	return info;
}

/**
 * Send a prompt to Copilot and get a text response.
 * Tries vscode.lm first, falls back to direct REST API.
 */
export async function copilotChat(prompt: string): Promise<string> {
	// Try vscode.lm first
	try {
		const models = await vscode.lm.selectChatModels({ family: 'gpt-4o' });
		let model = models[0];
		if (!model) {
			const all = await vscode.lm.selectChatModels();
			model = all[0];
		}
		if (model) {
			const messages = [vscode.LanguageModelChatMessage.User(prompt)];
			const response = await model.sendRequest(messages, {}, new vscode.CancellationTokenSource().token);
			let text = '';
			for await (const fragment of response.text) {
				text += fragment;
			}
			return text;
		}
	} catch {
		// fall through to direct API
	}

	// Direct API fallback
	const { token, apiBase } = await getCopilotToken();

	const resp = await fetch(`${apiBase}/chat/completions`, {
		method: 'POST',
		headers: {
			'Authorization': `Bearer ${token}`,
			'Content-Type': 'application/json',
			'Editor-Version': 'vscode/1.100.0',
			'Copilot-Integration-Id': 'vscode-chat',
		},
		body: JSON.stringify({
			model: 'gpt-4o',
			messages: [{ role: 'user', content: prompt }],
			stream: false,
		}),
	});

	if (!resp.ok) {
		throw new Error(`Copilot API error (${resp.status})`);
	}

	const data = await resp.json() as { choices: { message: { content: string } }[] };
	return data.choices?.[0]?.message?.content ?? '';
}
