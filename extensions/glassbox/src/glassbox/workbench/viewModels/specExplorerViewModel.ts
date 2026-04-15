// ---------------------------------------------------------------------------
// Spec Explorer View Model
// ---------------------------------------------------------------------------
// Transforms the specs state slice into a tree-view-ready structure
// grouped by status. Subscribes to store changes and emits update events.
// ---------------------------------------------------------------------------

import {
	SpecStatus,
	type ID,
	type Spec,
} from '../../domain/models.ts';
import type { GlassboxStore } from '../../state/store.ts';
import type { Disposable } from '../vscodeTypes.ts';

export interface SpecTreeGroup {
	readonly status: SpecStatus;
	readonly label: string;
	readonly specs: readonly SpecTreeItem[];
	readonly count: number;
}

export interface SpecTreeItem {
	readonly id: ID;
	readonly title: string;
	readonly status: SpecStatus;
	readonly type: string;
	readonly owner: string;
	readonly linkedTaskCount: number;
}

type ChangeListener = () => void;

export class SpecExplorerViewModel {
	private readonly store: GlassboxStore;
	private readonly listeners = new Set<ChangeListener>();
	private subscription: Disposable | null = null;

	constructor(store: GlassboxStore) {
		this.store = store;
	}

	/** Start observing store changes. */
	activate(): void {
		this.subscription = this.store.specs.subscribe(() => {
			for (const listener of this.listeners) {
				listener();
			}
		});
	}

	/** Stop observing store changes. */
	dispose(): void {
		this.subscription?.dispose();
		this.subscription = null;
		this.listeners.clear();
	}

	/** Register a change listener (for tree view refresh). */
	onDidChange(listener: ChangeListener): Disposable {
		this.listeners.add(listener);
		return { dispose: () => { this.listeners.delete(listener); } };
	}

	/** Get specs grouped by status, in lifecycle order. */
	getGroups(): SpecTreeGroup[] {
		const specs = this.store.specs.get();
		const statusOrder: SpecStatus[] = [
			SpecStatus.Draft,
			SpecStatus.Review,
			SpecStatus.Approved,
			SpecStatus.Implemented,
			SpecStatus.Verified,
			SpecStatus.Closed,
		];

		return statusOrder.map(status => {
			const matching = specs.filter(s => s.status === status);
			return {
				status,
				label: this.statusLabel(status),
				count: matching.length,
				specs: matching.map(s => this.toTreeItem(s)),
			};
		}).filter(g => g.count > 0);
	}

	/** Get the count of specs per status (for badges). */
	getStatusCounts(): Record<SpecStatus, number> {
		const specs = this.store.specs.get();
		const counts = {} as Record<SpecStatus, number>;
		for (const status of Object.values(SpecStatus)) {
			counts[status] = specs.filter(s => s.status === status).length;
		}
		return counts;
	}

	/** Get the currently selected spec. */
	getCurrentSpec(): Spec | null {
		return this.store.currentSpec.get();
	}

	private toTreeItem(spec: Spec): SpecTreeItem {
		return {
			id: spec.id,
			title: spec.title,
			status: spec.status,
			type: spec.type,
			owner: spec.owner,
			linkedTaskCount: spec.linkedAgentTasks.length,
		};
	}

	private statusLabel(status: SpecStatus): string {
		const labels: Record<SpecStatus, string> = {
			[SpecStatus.Draft]: '📝 Draft',
			[SpecStatus.Review]: '🔍 In Review',
			[SpecStatus.Approved]: '✅ Approved',
			[SpecStatus.Implemented]: '🔨 Implemented',
			[SpecStatus.Verified]: '✔ Verified',
			[SpecStatus.Closed]: '📦 Closed',
		};
		return labels[status];
	}
}
