// ---------------------------------------------------------------------------
// Review Queue View Model
// ---------------------------------------------------------------------------
// Transforms review items state into a tree for the sidebar, tracking
// sign-off status and merge readiness.
// ---------------------------------------------------------------------------

import {
	type ID,
	type ReviewItem,
} from '../../domain/models.ts';
import type { GlassboxStore } from '../../state/store.ts';
import type { Disposable } from '../vscodeTypes.ts';

export interface ReviewTreeItem {
	readonly id: ID;
	readonly filePath: string;
	readonly changeType: string;
	readonly checklistTotal: number;
	readonly checklistChecked: number;
	readonly isSigned: boolean;
	readonly isReadyToMerge: boolean;
	readonly hasSecurityDelta: boolean;
}

export interface ReviewSummary {
	readonly totalItems: number;
	readonly signedOff: number;
	readonly pending: number;
	readonly readyToMerge: boolean;
	readonly hasSecurityConcerns: boolean;
}

type ChangeListener = () => void;

export class ReviewQueueViewModel {
	private readonly store: GlassboxStore;
	private readonly listeners = new Set<ChangeListener>();
	private subscription: Disposable | null = null;

	constructor(store: GlassboxStore) {
		this.store = store;
	}

	activate(): void {
		this.subscription = this.store.reviewItems.subscribe(() => {
			for (const l of this.listeners) l();
		});
	}

	dispose(): void {
		this.subscription?.dispose();
		this.subscription = null;
		this.listeners.clear();
	}

	onDidChange(listener: ChangeListener): Disposable {
		this.listeners.add(listener);
		return { dispose: () => { this.listeners.delete(listener); } };
	}

	/** Get all review items as tree items. */
	getItems(): ReviewTreeItem[] {
		return this.store.reviewItems.get().map(r => this.toTreeItem(r));
	}

	/** Get pending (unsigned) review items. */
	getPendingItems(): ReviewTreeItem[] {
		return this.store.reviewItems.get()
			.filter(r => !r.signoff?.readyToMerge)
			.map(r => this.toTreeItem(r));
	}

	/** Get a summary of the current review state. */
	getSummary(): ReviewSummary {
		const items = this.store.reviewItems.get();
		const signedOff = items.filter(r => r.signoff?.readyToMerge).length;
		const hasSecurityConcerns = items.some(r => r.securityDelta.length > 0);

		return {
			totalItems: items.length,
			signedOff,
			pending: items.length - signedOff,
			readyToMerge: items.length > 0 && signedOff === items.length,
			hasSecurityConcerns,
		};
	}

	private toTreeItem(item: ReviewItem): ReviewTreeItem {
		const checklistChecked = item.checklist.filter(c => c.checked).length;
		return {
			id: item.id,
			filePath: item.filePath,
			changeType: item.changeType,
			checklistTotal: item.checklist.length,
			checklistChecked,
			isSigned: !!item.signoff,
			isReadyToMerge: !!item.signoff?.readyToMerge,
			hasSecurityDelta: item.securityDelta.length > 0,
		};
	}
}
