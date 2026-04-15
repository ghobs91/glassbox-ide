// ---------------------------------------------------------------------------
// Review Detail Messages
// ---------------------------------------------------------------------------
// Typed message protocol between the extension host and the review item
// detail webview. Shows per-file review data: diff hunks, checklist,
// security delta, architecture summary, test coverage, and sign-off.
// ---------------------------------------------------------------------------

import type {
	GitDiffHunk,
} from '../../domain/providers.ts';
import type {
	ID,
	ReviewChecklistItem,
	ReviewSignoff,
	ReviewVerdict,
	SecurityFinding,
} from '../../domain/models.ts';

// ---------------------------------------------------------------------------
// Host → Webview
// ---------------------------------------------------------------------------

export type ToReviewDetailMessage =
	| { readonly type: 'loadItem'; readonly id: ID; readonly filePath: string; readonly changeType: string; readonly hunks: readonly GitDiffHunk[]; readonly checklist: readonly ReviewChecklistItem[]; readonly securityDelta: readonly SecurityFinding[]; readonly testsAffected: readonly string[]; readonly openQuestions: readonly string[]; readonly architectureChangeSummary?: string; readonly signoff?: ReviewSignoff; readonly linkedSpec?: ID }
	| { readonly type: 'checklistUpdated'; readonly checklist: readonly ReviewChecklistItem[] }
	| { readonly type: 'signoffUpdated'; readonly signoff: ReviewSignoff }
	| { readonly type: 'loading' }
	| { readonly type: 'unload' };

// ---------------------------------------------------------------------------
// Webview → Host
// ---------------------------------------------------------------------------

export type FromReviewDetailMessage =
	| { readonly type: 'toggleChecklistItem'; readonly reviewItemId: ID; readonly checklistItemId: ID; readonly checkedBy: string }
	| { readonly type: 'addChecklistItem'; readonly reviewItemId: ID; readonly description: string; readonly source: 'manual' }
	| { readonly type: 'signOff'; readonly reviewItemId: ID; readonly signoff: ReviewSignoff }
	| { readonly type: 'setVerdict'; readonly reviewItemId: ID; readonly field: 'specSatisfied' | 'testsAdequate' | 'securityReviewed'; readonly verdict: ReviewVerdict }
	| { readonly type: 'openFile'; readonly filePath: string; readonly line?: number }
	| { readonly type: 'openSpec'; readonly specId: ID }
	| { readonly type: 'openFinding'; readonly findingId: ID }
	| { readonly type: 'ready' };

// ---------------------------------------------------------------------------
// Type guards
// ---------------------------------------------------------------------------

const TO_TYPES = new Set<string>([
	'loadItem', 'checklistUpdated', 'signoffUpdated', 'loading', 'unload',
]);

const FROM_TYPES = new Set<string>([
	'toggleChecklistItem', 'addChecklistItem', 'signOff', 'setVerdict',
	'openFile', 'openSpec', 'openFinding', 'ready',
]);

export function isToReviewDetailMessage(msg: unknown): msg is ToReviewDetailMessage {
	return typeof msg === 'object' && msg !== null && 'type' in msg && TO_TYPES.has((msg as { type: string }).type);
}

export function isFromReviewDetailMessage(msg: unknown): msg is FromReviewDetailMessage {
	return typeof msg === 'object' && msg !== null && 'type' in msg && FROM_TYPES.has((msg as { type: string }).type);
}
