// ---------------------------------------------------------------------------
// Glassbox Spec Service
// ---------------------------------------------------------------------------
// Orchestrates spec CRUD and lifecycle through the provider and state store.
// ---------------------------------------------------------------------------

import {
	SpecStatus,
	type ID,
	type Spec,
} from '../domain/models.ts';
import type { ISpecProvider, SpecSearchCriteria } from '../domain/providers.ts';
import type { GlassboxStore } from '../state/store.ts';

export class SpecService {
	private readonly provider: ISpecProvider;
	private readonly store: GlassboxStore;

	constructor(provider: ISpecProvider, store: GlassboxStore) {
		this.provider = provider;
		this.store = store;
	}

	async loadAll(criteria?: SpecSearchCriteria): Promise<void> {
		const specs = await this.provider.listSpecs(criteria);
		this.store.specs.set(specs);
	}

	async loadSpec(id: ID): Promise<Spec | null> {
		const spec = await this.provider.getSpec(id);
		if (spec) {
			this.store.currentSpec.set(spec);
		}
		return spec;
	}

	async createSpec(spec: Omit<Spec, 'id' | 'createdAt' | 'updatedAt'>): Promise<Spec> {
		const created = await this.provider.createSpec(spec);
		this.store.specs.update(list => [...list, created]);
		return created;
	}

	async updateSpec(id: ID, updates: Partial<Spec>): Promise<Spec> {
		const updated = await this.provider.updateSpec(id, updates);

		this.store.specs.update(list =>
			list.map(s => s.id === id ? updated : s),
		);

		// If this is the currently viewed spec, update that too
		if (this.store.currentSpec.get()?.id === id) {
			this.store.currentSpec.set(updated);
		}

		return updated;
	}

	async deleteSpec(id: ID): Promise<void> {
		await this.provider.deleteSpec(id);

		this.store.specs.update(list => list.filter(s => s.id !== id));

		if (this.store.currentSpec.get()?.id === id) {
			this.store.currentSpec.set(null);
		}
	}

	async transitionStatus(id: ID, newStatus: SpecStatus): Promise<Spec> {
		const spec = await this.provider.getSpec(id);
		if (!spec) {
			throw new Error(`Spec not found: ${id}`);
		}

		this.validateTransition(spec.status, newStatus);
		return this.updateSpec(id, { status: newStatus });
	}

	async searchSpecs(query: string): Promise<Spec[]> {
		return this.provider.searchSpecs(query);
	}

	setCurrentSpec(spec: Spec | null): void {
		this.store.currentSpec.set(spec);
	}

	/**
	 * Validates that a status transition is allowed.
	 * Lifecycle: draft → review → approved → implemented → verified → closed
	 */
	private validateTransition(from: SpecStatus, to: SpecStatus): void {
		const allowed: Record<SpecStatus, SpecStatus[]> = {
			[SpecStatus.Draft]: [SpecStatus.Review],
			[SpecStatus.Review]: [SpecStatus.Approved, SpecStatus.Draft],
			[SpecStatus.Approved]: [SpecStatus.Implemented, SpecStatus.Review],
			[SpecStatus.Implemented]: [SpecStatus.Verified, SpecStatus.Approved],
			[SpecStatus.Verified]: [SpecStatus.Closed, SpecStatus.Implemented],
			[SpecStatus.Closed]: [], // Terminal state
		};

		const validTargets = allowed[from];
		if (!validTargets || !validTargets.includes(to)) {
			throw new Error(
				`Invalid spec status transition: ${from} → ${to}. Allowed: ${(validTargets ?? []).join(', ') || 'none'}`,
			);
		}
	}
}
