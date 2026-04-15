// ---------------------------------------------------------------------------
// Glassbox LLM Router
// ---------------------------------------------------------------------------
// Routes LLM requests to the appropriate provider based on task type
// configuration. Falls back to the default provider from the registry.
// ---------------------------------------------------------------------------

import type { LLMRequest, LLMResponse, LLMTaskType } from '../domain/models.ts';
import type { ILLMProvider } from '../domain/providers.ts';
import type { ProviderRegistry } from './providerRegistry.ts';

export interface LLMRoutingConfig {
	/** Map of task type → provider ID. If absent, uses the default provider. */
	readonly routes: Partial<Record<LLMTaskType, string>>;
}

export class LLMRouter {
	private readonly registry: ProviderRegistry;
	private readonly additionalProviders: Map<string, ILLMProvider> = new Map();
	private routingConfig: LLMRoutingConfig;

	constructor(registry: ProviderRegistry, config?: LLMRoutingConfig) {
		this.registry = registry;
		this.routingConfig = config ?? { routes: {} };
	}

	/** Register an additional LLM provider that can be targeted by routing config. */
	registerProvider(provider: ILLMProvider): void {
		this.additionalProviders.set(provider.providerId, provider);
	}

	/** Update routing configuration at runtime. */
	setRoutingConfig(config: LLMRoutingConfig): void {
		this.routingConfig = config;
	}

	/** Route a request to the appropriate provider based on task type. */
	async route(request: LLMRequest): Promise<LLMResponse> {
		const provider = this.resolveProvider(request.taskType);
		return provider.generate(request);
	}

	/** Get which provider would handle a given task type. */
	getProviderForTaskType(taskType: LLMTaskType): ILLMProvider {
		return this.resolveProvider(taskType);
	}

	/** Health check all registered providers. */
	async healthCheckAll(): Promise<Map<string, boolean>> {
		const results = new Map<string, boolean>();
		const defaultProvider = this.registry.getLLMProvider();

		results.set(defaultProvider.providerId, await defaultProvider.healthCheck());

		for (const [id, provider] of this.additionalProviders) {
			results.set(id, await provider.healthCheck());
		}

		return results;
	}

	private resolveProvider(taskType: LLMTaskType): ILLMProvider {
		const targetId = this.routingConfig.routes[taskType];

		if (targetId) {
			const additional = this.additionalProviders.get(targetId);
			if (additional) {
				return additional;
			}
			// Check if the default provider matches the target ID
			const defaultProvider = this.registry.getLLMProvider();
			if (defaultProvider.providerId === targetId) {
				return defaultProvider;
			}
			// Target not found — fall through to default
		}

		return this.registry.getLLMProvider();
	}
}
