// ---------------------------------------------------------------------------
// Diff Annotation Model
// ---------------------------------------------------------------------------
// Maps CodeExplanation entries to line-level annotations suitable for
// editor decorations. Given a file path and the transparency log, produces
// an array of DiffAnnotation objects that a VS Code decoration provider
// can consume to show inline AI reasoning alongside changed code.
// ---------------------------------------------------------------------------

import type { CodeExplanation, FilePath } from '../../domain/models.ts';

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export interface DiffAnnotation {
	/** The file this annotation applies to. */
	readonly filePath: FilePath;
	/** 1-based start line (inclusive). Undefined means file-level annotation. */
	readonly startLine?: number;
	/** 1-based end line (inclusive). */
	readonly endLine?: number;
	/** Short inline text shown in the gutter or after the line. */
	readonly inlineText: string;
	/** Full hover content for the decoration tooltip. */
	readonly hoverContent: string;
	/** ID of the source CodeExplanation. */
	readonly explanationId: string;
	/** Severity/kind indicator for decoration styling. */
	readonly annotationKind: 'assumption' | 'side-effect' | 'security' | 'data-flow' | 'scope-boundary' | 'general';
}

// ---------------------------------------------------------------------------
// Computation
// ---------------------------------------------------------------------------

/**
 * Compute diff annotations for a specific file from the transparency log.
 *
 * Produces annotations from:
 * - assumptions (if the explanation touches this file)
 * - side effects
 * - security checks
 * - scope boundaries
 * - data flow (if present)
 */
export function computeDiffAnnotations(
	filePath: FilePath,
	explanations: readonly CodeExplanation[],
): DiffAnnotation[] {
	const annotations: DiffAnnotation[] = [];

	for (const exp of explanations) {
		if (!exp.affectedFiles.includes(filePath)) continue;

		// Use line range if the explanation specifies one scoped to this
		// file via the kind === 'selection', otherwise it's file-level.
		const lineRange = getLineRange(exp);

		for (const assumption of exp.assumptions) {
			annotations.push({
				filePath,
				...lineRange,
				inlineText: `💡 ${truncate(assumption, 60)}`,
				hoverContent: `**Assumption** (${exp.kind})\n\n${assumption}\n\n_Source: ${exp.summary}_`,
				explanationId: exp.id,
				annotationKind: 'assumption',
			});
		}

		for (const sideEffect of exp.sideEffects) {
			annotations.push({
				filePath,
				...lineRange,
				inlineText: `⚠️ ${truncate(sideEffect, 60)}`,
				hoverContent: `**Side Effect** (${exp.kind})\n\n${sideEffect}\n\n_Source: ${exp.summary}_`,
				explanationId: exp.id,
				annotationKind: 'side-effect',
			});
		}

		for (const check of exp.securityChecks) {
			annotations.push({
				filePath,
				...lineRange,
				inlineText: `🔐 ${truncate(check, 60)}`,
				hoverContent: `**Security Check** (${exp.kind})\n\n${check}\n\n_Source: ${exp.summary}_`,
				explanationId: exp.id,
				annotationKind: 'security',
			});
		}

		for (const boundary of exp.scopeBoundary) {
			annotations.push({
				filePath,
				...lineRange,
				inlineText: `🔒 ${truncate(boundary, 60)}`,
				hoverContent: `**Scope Boundary** (${exp.kind})\n\n${boundary}\n\n_Source: ${exp.summary}_`,
				explanationId: exp.id,
				annotationKind: 'scope-boundary',
			});
		}

		if (exp.dataFlow) {
			annotations.push({
				filePath,
				...lineRange,
				inlineText: `🔀 Data flow: ${truncate(exp.dataFlow, 50)}`,
				hoverContent: `**Data Flow** (${exp.kind})\n\n${exp.dataFlow}\n\n_Source: ${exp.summary}_`,
				explanationId: exp.id,
				annotationKind: 'data-flow',
			});
		}

		// General annotation if no specific items were produced but
		// the explanation still touches this file.
		if (
			exp.assumptions.length === 0 &&
			exp.sideEffects.length === 0 &&
			exp.securityChecks.length === 0 &&
			exp.scopeBoundary.length === 0 &&
			!exp.dataFlow
		) {
			annotations.push({
				filePath,
				...lineRange,
				inlineText: `📝 ${truncate(exp.summary, 60)}`,
				hoverContent: `**Explanation** (${exp.kind})\n\n${exp.summary}`,
				explanationId: exp.id,
				annotationKind: 'general',
			});
		}
	}

	return annotations;
}

/**
 * Get all unique file paths that have annotations in the transparency log.
 */
export function getAnnotatedFiles(explanations: readonly CodeExplanation[]): FilePath[] {
	const files = new Set<FilePath>();
	for (const exp of explanations) {
		for (const f of exp.affectedFiles) {
			files.add(f);
		}
	}
	return [...files].sort();
}

// ---------------------------------------------------------------------------
// Internal
// ---------------------------------------------------------------------------

function getLineRange(exp: CodeExplanation): { startLine?: number; endLine?: number } {
	// The executionPath field may encode a line range for selection-kind
	// explanations (but currently it's a free-form string). For now, we
	// don't attempt to parse line numbers — annotations are file-level.
	// When a real editor integration exists, the CodeExplanation or
	// TraceLink will include explicit line ranges.
	void exp;
	return {};
}

function truncate(text: string, maxLength: number): string {
	if (text.length <= maxLength) return text;
	return text.slice(0, maxLength - 1) + '…';
}
