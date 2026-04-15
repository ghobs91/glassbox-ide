// ---------------------------------------------------------------------------
// Transparency Log View Model
// ---------------------------------------------------------------------------
// Transforms the transparency log (CodeExplanation[]) into a chronological
// list for the sidebar tree and summary stats for the panel.  Supports
// filtering by kind, file, spec item, and text search.
// ---------------------------------------------------------------------------

import type {
	CodeExplanation,
	FilePath,
	ID,
} from '../../domain/models.ts';
import type { GlassboxStore } from '../../state/store.ts';
import type { Disposable } from '../vscodeTypes.ts';

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export interface ExplanationGroup {
	readonly kind: CodeExplanation['kind'];
	readonly label: string;
	readonly entries: readonly ExplanationListItem[];
	readonly count: number;
}

export interface ExplanationListItem {
	readonly id: ID;
	readonly kind: CodeExplanation['kind'];
	readonly summary: string;
	readonly fileCount: number;
	readonly functionCount: number;
	readonly hasDataFlow: boolean;
	readonly hasExecutionPath: boolean;
	readonly createdAt: string;
}

export interface TransparencyFilter {
	readonly kind?: CodeExplanation['kind'];
	readonly filePath?: FilePath;
	readonly specId?: ID;
	readonly search?: string;
}

type ChangeListener = () => void;

// ---------------------------------------------------------------------------
// View Model
// ---------------------------------------------------------------------------

export class TransparencyLogViewModel {
	private readonly store: GlassboxStore;
	private readonly listeners = new Set<ChangeListener>();
	private subscription: Disposable | null = null;
	private currentFilter: TransparencyFilter = {};

	constructor(store: GlassboxStore) {
		this.store = store;
	}

	activate(): void {
		this.subscription = this.store.transparencyLog.subscribe(() => {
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

	// -- Queries ----------------------------------------------------------

	/** Get explanations grouped by kind (diff, selection, function, file). */
	getGroups(): ExplanationGroup[] {
		const entries = this.getFiltered();
		const kindOrder: CodeExplanation['kind'][] = ['diff', 'selection', 'function', 'file'];
		const kindLabels: Record<CodeExplanation['kind'], string> = {
			diff: '📝 Diff Explanations',
			selection: '🔍 Selection Explanations',
			function: '⚡ Function Explanations',
			file: '📄 File Explanations',
		};

		return kindOrder.map(kind => {
			const matching = entries.filter(e => e.kind === kind);
			return {
				kind,
				label: `${kindLabels[kind]} (${matching.length})`,
				count: matching.length,
				entries: matching.map(e => this.toListItem(e)),
			};
		}).filter(g => g.count > 0);
	}

	/** Get all entries as a flat chronological list (newest first). */
	getChronological(): ExplanationListItem[] {
		return this.getFiltered()
			.slice()
			.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
			.map(e => this.toListItem(e));
	}

	/** Get a single explanation by ID. */
	getById(id: ID): CodeExplanation | undefined {
		return this.store.transparencyLog.get().find(e => e.id === id);
	}

	/** Total count of explanations in the log. */
	getCount(): number {
		return this.store.transparencyLog.get().length;
	}

	/** Count of filtered results. */
	getFilteredCount(): number {
		return this.getFiltered().length;
	}

	/** Get explanations touching a specific file. */
	getForFile(filePath: FilePath): ExplanationListItem[] {
		return this.store.transparencyLog.get()
			.filter(e => e.affectedFiles.includes(filePath))
			.map(e => this.toListItem(e));
	}

	/** Get explanations linked to a specific spec. */
	getForSpec(specId: ID): ExplanationListItem[] {
		return this.store.transparencyLog.get()
			.filter(e => e.specItemDriving === specId)
			.map(e => this.toListItem(e));
	}

	// -- Filter -----------------------------------------------------------

	setFilter(filter: TransparencyFilter): void {
		this.currentFilter = filter;
		for (const l of this.listeners) l();
	}

	clearFilter(): void {
		this.currentFilter = {};
		for (const l of this.listeners) l();
	}

	getFilter(): TransparencyFilter {
		return this.currentFilter;
	}

	// -- Internal ---------------------------------------------------------

	private getFiltered(): readonly CodeExplanation[] {
		let log = this.store.transparencyLog.get();
		const f = this.currentFilter;

		if (f.kind) {
			log = log.filter(e => e.kind === f.kind);
		}
		if (f.filePath) {
			const fp = f.filePath;
			log = log.filter(e => e.affectedFiles.includes(fp));
		}
		if (f.specId) {
			const sid = f.specId;
			log = log.filter(e => e.specItemDriving === sid);
		}
		if (f.search) {
			const term = f.search.toLowerCase();
			log = log.filter(e =>
				e.summary.toLowerCase().includes(term) ||
				e.affectedFiles.some(af => af.toLowerCase().includes(term)) ||
				e.affectedFunctions.some(af => af.toLowerCase().includes(term)),
			);
		}
		return log;
	}

	private toListItem(e: CodeExplanation): ExplanationListItem {
		return {
			id: e.id,
			kind: e.kind,
			summary: e.summary,
			fileCount: e.affectedFiles.length,
			functionCount: e.affectedFunctions.length,
			hasDataFlow: e.dataFlow !== undefined && e.dataFlow !== '',
			hasExecutionPath: e.executionPath !== undefined && e.executionPath !== '',
			createdAt: e.createdAt,
		};
	}
}
