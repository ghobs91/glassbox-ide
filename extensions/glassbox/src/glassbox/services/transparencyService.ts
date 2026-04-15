// ---------------------------------------------------------------------------
// Glassbox Transparency Service
// ---------------------------------------------------------------------------
// Manages code explanations, trace links, and the transparency log.
// Coordinates between the LLM router, git provider, and state store
// to produce structured, traceable code explanations.
// ---------------------------------------------------------------------------

import {
	type CodeExplanation,
	type FilePath,
	type FunctionRef,
	type ID,
	type TraceLink,
	LLMTaskType,
} from '../domain/models.ts';
import type { IGitProvider } from '../domain/providers.ts';
import type { GlassboxStore } from '../state/store.ts';
import type { LLMRouter } from './llmRouter.ts';

export class TransparencyService {
	private readonly llmRouter: LLMRouter;
	private readonly gitProvider: IGitProvider;
	private readonly store: GlassboxStore;

	constructor(
		llmRouter: LLMRouter,
		gitProvider: IGitProvider,
		store: GlassboxStore,
	) {
		this.llmRouter = llmRouter;
		this.gitProvider = gitProvider;
		this.store = store;
	}

	/** Generate an explanation for a diff and add it to the transparency log. */
	async explainDiff(ref1?: string, ref2?: string): Promise<CodeExplanation> {
		const diffs = await this.gitProvider.getDiff(ref1, ref2);
		const affectedFiles = diffs.map(d => d.filePath);
		const rawContent = diffs
			.flatMap(d => d.hunks.map(h => h.content))
			.join('\n');

		const response = await this.llmRouter.route({
			taskType: LLMTaskType.CodeExplanation,
			prompt: `Explain this diff:\n\n${rawContent}`,
			context: `Files changed: ${affectedFiles.join(', ')}`,
		});

		const explanation: CodeExplanation = {
			id: crypto.randomUUID(),
			kind: 'diff',
			summary: response.content,
			affectedFiles,
			affectedFunctions: [],
			assumptions: [],
			sideEffects: [],
			scopeBoundary: [],
			testsAdded: [],
			testsSuggested: [],
			securityChecks: [],
			createdAt: new Date().toISOString(),
		};

		this.store.transparencyLog.update(log => [...log, explanation]);
		return explanation;
	}

	/** Generate an explanation for a code selection. */
	async explainSelection(
		filePath: FilePath,
		lineRange: { start: number; end: number },
		code: string,
	): Promise<CodeExplanation> {
		const response = await this.llmRouter.route({
			taskType: LLMTaskType.CodeExplanation,
			prompt: `Explain this code selection from ${filePath} (lines ${lineRange.start}-${lineRange.end}):\n\n${code}`,
		});

		const explanation: CodeExplanation = {
			id: crypto.randomUUID(),
			kind: 'selection',
			summary: response.content,
			affectedFiles: [filePath],
			affectedFunctions: [],
			assumptions: [],
			sideEffects: [],
			scopeBoundary: [],
			testsAdded: [],
			testsSuggested: [],
			securityChecks: [],
			createdAt: new Date().toISOString(),
		};

		this.store.transparencyLog.update(log => [...log, explanation]);
		return explanation;
	}

	/** Create a trace link between a spec and code. */
	createTraceLink(link: TraceLink): void {
		// Trace links are stored on the explanation they relate to — this
		// method is a convenience for building them correctly.
		// For now, we store them implicitly via specItemDriving on explanations.
		// Future: first-class trace link store.
		void link; // Placeholder for future persistence
	}

	/** Get all explanations for a file. */
	getExplanationsForFile(filePath: FilePath): CodeExplanation[] {
		return this.store.transparencyLog
			.get()
			.filter(e => e.affectedFiles.includes(filePath));
	}

	/** Get all explanations linked to a spec. */
	getExplanationsForSpec(specId: ID): CodeExplanation[] {
		return this.store.transparencyLog
			.get()
			.filter(e => e.specItemDriving === specId);
	}

	/** Get all explanations for a function. */
	getExplanationsForFunction(functionRef: FunctionRef): CodeExplanation[] {
		return this.store.transparencyLog
			.get()
			.filter(e => e.affectedFunctions.includes(functionRef));
	}

	/** Get the full transparency log. */
	getLog(): readonly CodeExplanation[] {
		return this.store.transparencyLog.get();
	}

	/** Clear the transparency log. */
	clearLog(): void {
		this.store.transparencyLog.set([]);
	}
}
