// ---------------------------------------------------------------------------
// Glassbox Review Service
// ---------------------------------------------------------------------------
// Manages code review items, checklists, and sign-off workflows. Ties
// review items to specs and security findings via the state store.
// ---------------------------------------------------------------------------

import {
	type ID,
	type ReviewItem,
	type ReviewSignoff,
	type ReviewChecklistItem,
	ReviewVerdict,
} from '../domain/models.ts';
import type { IGitProvider, GitDiff } from '../domain/providers.ts';
import type { GlassboxStore } from '../state/store.ts';

export class ReviewService {
	private readonly gitProvider: IGitProvider;
	private readonly store: GlassboxStore;

	constructor(gitProvider: IGitProvider, store: GlassboxStore) {
		this.gitProvider = gitProvider;
		this.store = store;
	}

	/** Load the current diff and populate review items. */
	async loadDiff(ref1?: string, ref2?: string): Promise<GitDiff[]> {
		return this.gitProvider.getDiff(ref1, ref2);
	}

	/** Add a review item to the store. */
	addReviewItem(item: ReviewItem): void {
		this.store.reviewItems.update(items => [...items, item]);
	}

	/** Get a review item by ID. */
	getReviewItem(id: ID): ReviewItem | undefined {
		return this.store.reviewItems.get().find(r => r.id === id);
	}

	/** Get all review items for a given spec. */
	getItemsForSpec(specId: ID): ReviewItem[] {
		return this.store.reviewItems.get().filter(r => r.linkedSpec === specId);
	}

	/** Toggle a checklist item for a review item. */
	toggleChecklistItem(reviewItemId: ID, checklistItemId: ID, checkedBy: string): void {
		this.store.reviewItems.update(items =>
			items.map(item => {
				if (item.id !== reviewItemId) return item;
				return {
					...item,
					checklist: item.checklist.map(ci =>
						ci.id === checklistItemId
							? { ...ci, checked: !ci.checked, checkedBy: ci.checked ? undefined : checkedBy }
							: ci,
					),
				};
			}),
		);
	}

	/** Add a checklist item to a review item. */
	addChecklistItem(reviewItemId: ID, checklistItem: ReviewChecklistItem): void {
		this.store.reviewItems.update(items =>
			items.map(item => {
				if (item.id !== reviewItemId) return item;
				return {
					...item,
					checklist: [...item.checklist, checklistItem],
				};
			}),
		);
	}

	/** Record a sign-off for a review item. */
	signOff(reviewItemId: ID, signoff: ReviewSignoff): void {
		const item = this.getReviewItem(reviewItemId);
		if (!item) {
			throw new Error(`Review item not found: ${reviewItemId}`);
		}

		this.store.reviewItems.update(items =>
			items.map(r =>
				r.id === reviewItemId ? { ...r, signoff } : r,
			),
		);
	}

	/** Check if all review items are signed off and ready to merge. */
	isReadyToMerge(): boolean {
		const items = this.store.reviewItems.get();
		if (items.length === 0) return false;

		return items.every(item =>
			item.signoff?.readyToMerge === true &&
			item.signoff.specSatisfied !== ReviewVerdict.No &&
			item.signoff.securityReviewed !== ReviewVerdict.No,
		);
	}

	/** Get review items that still need attention. */
	getPendingItems(): ReviewItem[] {
		return this.store.reviewItems.get().filter(
			item => !item.signoff || !item.signoff.readyToMerge,
		);
	}

	/** Clear all review items (e.g., after merge). */
	clearReview(): void {
		this.store.reviewItems.set([]);
	}
}
