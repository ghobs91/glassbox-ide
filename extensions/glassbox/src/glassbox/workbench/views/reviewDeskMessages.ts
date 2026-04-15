// ---------------------------------------------------------------------------
// Review Desk Messages
// ---------------------------------------------------------------------------
// Typed message protocol between the extension host and the review desk
// webview (editor pane). Covers semantic diff display, checklist management,
// sign-off workflow, and diff navigation.
// ---------------------------------------------------------------------------

import type {
	GitDiff,
	GitDiffHunk,
} from '../../domain/providers.ts';
import type {
	ID,
	ReviewChecklistItem,
	ReviewSignoff,
	ReviewVerdict,
} from '../../domain/models.ts';
import type { ReviewSummary } from '../viewModels/reviewQueueViewModel.ts';

// ---------------------------------------------------------------------------
// Host → Webview
// ---------------------------------------------------------------------------

export type ToReviewMessage =
	| { readonly type: 'reviewState'; readonly diffs: readonly GitDiff[]; readonly summary: ReviewSummary; readonly checklist: readonly ReviewChecklistItem[]; readonly signoff?: ReviewSignoff }
	| { readonly type: 'diffLoaded'; readonly diff: GitDiff }
	| { readonly type: 'checklistUpdated'; readonly checklist: readonly ReviewChecklistItem[] }
	| { readonly type: 'signoffUpdated'; readonly signoff: ReviewSignoff }
	| { readonly type: 'loading' }
	| { readonly type: 'cleared' };

// ---------------------------------------------------------------------------
// Webview → Host
// ---------------------------------------------------------------------------

export type FromReviewMessage =
	| { readonly type: 'loadDiff'; readonly ref1?: string; readonly ref2?: string }
	| { readonly type: 'selectFile'; readonly filePath: string }
	| { readonly type: 'toggleChecklistItem'; readonly reviewItemId: ID; readonly checklistItemId: ID; readonly checkedBy: string }
	| { readonly type: 'addChecklistItem'; readonly reviewItemId: ID; readonly description: string; readonly source: 'manual' }
	| { readonly type: 'signOff'; readonly reviewItemId: ID; readonly signoff: ReviewSignoff }
	| { readonly type: 'openFile'; readonly filePath: string; readonly line?: number }
	| { readonly type: 'requestClear' }
	| { readonly type: 'setVerdict'; readonly reviewItemId: ID; readonly field: 'specSatisfied' | 'testsAdequate' | 'securityReviewed'; readonly verdict: ReviewVerdict }
	| { readonly type: 'ready' };

// ---------------------------------------------------------------------------
// Type guards
// ---------------------------------------------------------------------------

const TO_TYPES = new Set<string>([
	'reviewState', 'diffLoaded', 'checklistUpdated', 'signoffUpdated', 'loading', 'cleared',
]);

const FROM_TYPES = new Set<string>([
	'loadDiff', 'selectFile', 'toggleChecklistItem', 'addChecklistItem',
	'signOff', 'openFile', 'requestClear', 'setVerdict', 'ready',
]);

export function isToReviewMessage(msg: unknown): msg is ToReviewMessage {
	return typeof msg === 'object' && msg !== null && 'type' in msg && TO_TYPES.has((msg as { type: string }).type);
}

export function isFromReviewMessage(msg: unknown): msg is FromReviewMessage {
	return typeof msg === 'object' && msg !== null && 'type' in msg && FROM_TYPES.has((msg as { type: string }).type);
}
