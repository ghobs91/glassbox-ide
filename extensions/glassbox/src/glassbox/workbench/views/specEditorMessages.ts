// ---------------------------------------------------------------------------
// Spec Editor Webview Message Protocol
// ---------------------------------------------------------------------------
// Typed messages exchanged between the extension host and the spec editor
// webview. The extension sends ToWebviewMessage values; the webview sends
// FromWebviewMessage values. Both sides validate before acting.
// ---------------------------------------------------------------------------

import {
	SpecStatus,
	type ID,
	type Spec,
} from '../../domain/models.ts';
import type { SpecValidationResult } from '../specs/specValidator.ts';

// ---------------------------------------------------------------------------
// Messages sent FROM the extension host TO the webview
// ---------------------------------------------------------------------------

export type ToWebviewMessage =
	| { readonly type: 'loadSpec'; readonly spec: Spec }
	| { readonly type: 'validationResult'; readonly result: SpecValidationResult }
	| { readonly type: 'statusChanged'; readonly newStatus: SpecStatus; readonly specId: ID }
	| { readonly type: 'saveConfirmed'; readonly specId: ID; readonly updatedAt: string }
	| { readonly type: 'saveError'; readonly specId: ID; readonly message: string }
	| { readonly type: 'loading' }
	| { readonly type: 'unload' };

// ---------------------------------------------------------------------------
// Messages sent FROM the webview TO the extension host
// ---------------------------------------------------------------------------

export type FromWebviewMessage =
	| {
		readonly type: 'save';
		readonly specId: ID;
		readonly updates: Partial<Pick<Spec, 'title' | 'description' | 'owner'>>;
	}
	| { readonly type: 'requestValidation'; readonly specId: ID }
	| { readonly type: 'requestTransition'; readonly specId: ID; readonly newStatus: SpecStatus }
	| { readonly type: 'requestRefresh'; readonly specId: ID }
	| {
		readonly type: 'addRequirement';
		readonly specId: ID;
		readonly description: string;
		readonly priority: 'must' | 'should' | 'could' | 'wont';
	}
	| { readonly type: 'removeRequirement'; readonly specId: ID; readonly requirementId: ID }
	| {
		readonly type: 'updateRequirement';
		readonly specId: ID;
		readonly requirementId: ID;
		readonly description: string;
	}
	| { readonly type: 'addAcceptanceCriterion'; readonly specId: ID; readonly description: string }
	| { readonly type: 'removeAcceptanceCriterion'; readonly specId: ID; readonly criterionId: ID }
	| { readonly type: 'toggleCriterionVerified'; readonly specId: ID; readonly criterionId: ID }
	| { readonly type: 'ready' }; // webview signals it is mounted and ready

// ---------------------------------------------------------------------------
// Type guards (used on both sides to validate incoming messages safely)
// ---------------------------------------------------------------------------

const TO_WEBVIEW_TYPES = new Set<string>([
	'loadSpec',
	'validationResult',
	'statusChanged',
	'saveConfirmed',
	'saveError',
	'loading',
	'unload',
]);

const FROM_WEBVIEW_TYPES = new Set<string>([
	'save',
	'requestValidation',
	'requestTransition',
	'requestRefresh',
	'addRequirement',
	'removeRequirement',
	'updateRequirement',
	'addAcceptanceCriterion',
	'removeAcceptanceCriterion',
	'toggleCriterionVerified',
	'ready',
]);

export function isToWebviewMessage(msg: unknown): msg is ToWebviewMessage {
	return (
		typeof msg === 'object' &&
		msg !== null &&
		'type' in msg &&
		TO_WEBVIEW_TYPES.has((msg as { type: string }).type)
	);
}

export function isFromWebviewMessage(msg: unknown): msg is FromWebviewMessage {
	return (
		typeof msg === 'object' &&
		msg !== null &&
		'type' in msg &&
		FROM_WEBVIEW_TYPES.has((msg as { type: string }).type)
	);
}
