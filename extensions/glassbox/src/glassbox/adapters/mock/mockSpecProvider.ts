// ---------------------------------------------------------------------------
// MockSpecProvider
// ---------------------------------------------------------------------------
// Manages specs in memory for development and testing.
// ---------------------------------------------------------------------------

import {
	SpecStatus,
	SpecType,
	type ID,
	type Spec,
} from '../../domain/models.ts';
import type { ISpecProvider, SpecSearchCriteria } from '../../domain/providers.ts';

let specCounter = 0;

function generateId(): string {
	return `spec-${++specCounter}-${Date.now()}`;
}

export class MockSpecProvider implements ISpecProvider {
	readonly providerId = 'mock-spec';

	private specs: Map<ID, Spec> = new Map();
	private latencyMs: number;

	constructor(options?: { latencyMs?: number; seedData?: boolean }) {
		this.latencyMs = options?.latencyMs ?? 50;
		if (options?.seedData !== false) {
			this.seedSampleSpecs();
		}
	}

	async getSpec(id: ID): Promise<Spec | null> {
		await this.simulateLatency();
		return this.specs.get(id) ?? null;
	}

	async listSpecs(criteria?: SpecSearchCriteria): Promise<Spec[]> {
		await this.simulateLatency();
		let results = Array.from(this.specs.values());

		if (criteria?.status?.length) {
			results = results.filter(s => criteria.status!.includes(s.status));
		}
		if (criteria?.type?.length) {
			results = results.filter(s => criteria.type!.includes(s.type));
		}
		if (criteria?.owner) {
			results = results.filter(s => s.owner === criteria.owner);
		}
		if (criteria?.query) {
			const q = criteria.query.toLowerCase();
			results = results.filter(
				s => s.title.toLowerCase().includes(q) || s.description.toLowerCase().includes(q),
			);
		}

		return results;
	}

	async createSpec(spec: Omit<Spec, 'id' | 'createdAt' | 'updatedAt'>): Promise<Spec> {
		await this.simulateLatency();
		const now = new Date().toISOString();
		const created: Spec = {
			...spec,
			id: generateId(),
			createdAt: now,
			updatedAt: now,
		};
		this.specs.set(created.id, created);
		return created;
	}

	async updateSpec(id: ID, updates: Partial<Spec>): Promise<Spec> {
		await this.simulateLatency();
		const existing = this.specs.get(id);
		if (!existing) {
			throw new Error(`Spec not found: ${id}`);
		}
		const updated: Spec = {
			...existing,
			...updates,
			id: existing.id, // ID is immutable
			createdAt: existing.createdAt, // createdAt is immutable
			updatedAt: new Date().toISOString(),
		};
		this.specs.set(id, updated);
		return updated;
	}

	async deleteSpec(id: ID): Promise<void> {
		await this.simulateLatency();
		if (!this.specs.has(id)) {
			throw new Error(`Spec not found: ${id}`);
		}
		this.specs.delete(id);
	}

	async searchSpecs(query: string): Promise<Spec[]> {
		return this.listSpecs({ query });
	}

	async healthCheck(): Promise<boolean> {
		return true;
	}

	private seedSampleSpecs(): void {
		const now = new Date().toISOString();
		const sampleSpec: Spec = {
			id: 'spec-sample-1',
			title: 'User Authentication Flow',
			status: SpecStatus.Approved,
			type: SpecType.Feature,
			description: 'Implement secure user authentication with OAuth 2.0 and session management.',
			requirements: [
				{ id: 'req-1', description: 'Support OAuth 2.0 authorization code flow', priority: 'must' },
				{ id: 'req-2', description: 'Session tokens expire after 24 hours', priority: 'must' },
				{ id: 'req-3', description: 'Support remember-me functionality', priority: 'should' },
			],
			acceptanceCriteria: [
				{ id: 'ac-1', description: 'User can log in via OAuth provider', verified: false },
				{ id: 'ac-2', description: 'Session expires correctly after timeout', verified: false },
				{ id: 'ac-3', description: 'Invalid tokens are rejected with 401', verified: false },
			],
			architecturalConstraints: [
				{ id: 'con-1', kind: 'architectural', description: 'Auth service must be stateless' },
			],
			securityConstraints: [
				{ id: 'sec-1', kind: 'security', description: 'Tokens must be stored in httpOnly cookies' },
				{ id: 'sec-2', kind: 'security', description: 'CSRF protection required on all state-changing endpoints' },
			],
			nonfunctionalRequirements: [
				{ id: 'nfr-1', kind: 'nonfunctional', description: 'Auth flow must complete within 2 seconds' },
			],
			testPlan: {
				unitTests: ['Token validation logic', 'Session expiry logic'],
				integrationTests: ['Full OAuth flow with mock provider'],
				manualSteps: ['Verify login redirects correctly in browser'],
			},
			owner: 'mock-engineer',
			linkedFiles: ['src/auth/oauth.ts', 'src/auth/session.ts'],
			linkedAgentTasks: [],
			createdAt: now,
			updatedAt: now,
		};

		this.specs.set(sampleSpec.id, sampleSpec);

		const securitySpec: Spec = {
			id: 'spec-sample-2',
			title: 'Input Sanitization Audit',
			status: SpecStatus.Draft,
			type: SpecType.Security,
			description: 'Audit and remediate all user input handling to prevent injection attacks.',
			requirements: [
				{ id: 'req-10', description: 'All SQL queries use parameterized statements', priority: 'must' },
				{ id: 'req-11', description: 'All HTML output is context-encoded', priority: 'must' },
			],
			acceptanceCriteria: [
				{ id: 'ac-10', description: 'No SQL injection findings in SAST scan', verified: false },
				{ id: 'ac-11', description: 'No XSS findings in SAST scan', verified: false },
			],
			architecturalConstraints: [],
			securityConstraints: [
				{ id: 'sec-10', kind: 'security', description: 'Must pass Semgrep OWASP ruleset with zero critical findings' },
			],
			nonfunctionalRequirements: [],
			testPlan: {
				unitTests: ['Sanitization functions cover all input types'],
				integrationTests: ['Fuzz testing on all API endpoints'],
				manualSteps: ['Manual penetration test of identified endpoints'],
			},
			owner: 'mock-engineer',
			linkedFiles: [],
			linkedAgentTasks: [],
			createdAt: now,
			updatedAt: now,
		};

		this.specs.set(securitySpec.id, securitySpec);
	}

	private simulateLatency(): Promise<void> {
		return new Promise(resolve => setTimeout(resolve, this.latencyMs));
	}
}
