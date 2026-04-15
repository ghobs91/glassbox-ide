// ---------------------------------------------------------------------------
// Glassbox Observable State Store
// ---------------------------------------------------------------------------
// Lightweight reactive state management. No external dependencies.
// This module must remain importable outside of the VS Code process.
//
// Pattern: each state slice is an Observable<T>. Views subscribe to the
// slices they care about and re-render on change. Services mutate state
// through the store — views never mutate state directly.
// ---------------------------------------------------------------------------

import {
	ProviderStatus,
	RiskTrend,
	type AgentTask,
	type CodeExplanation,
	type GlassboxState,
	type ReviewItem,
	type RiskDelta,
	type SecurityFinding,
	type Spec,
	type SystemMap,
} from '../domain/models.ts';

// ===== Observable Primitive =====

export interface Disposable {
	dispose(): void;
}

export interface ReadonlyObservable<T> {
	/** Get the current value. */
	get(): T;
	/** Subscribe to changes. Returns a disposable to unsubscribe. */
	subscribe(listener: (value: T, previous: T) => void): Disposable;
}

export interface Observable<T> extends ReadonlyObservable<T> {
	/** Set a new value. Notifies all subscribers if value changed. */
	set(value: T): void;
	/** Update the value using a function. */
	update(fn: (current: T) => T): void;
}

/**
 * Create an observable value.
 *
 * Equality is checked by reference (===) by default.
 * Pass a custom `equals` function for deep comparison if needed.
 */
export function createObservable<T>(
	initial: T,
	options?: { equals?: (a: T, b: T) => boolean },
): Observable<T> {
	let current = initial;
	const listeners = new Set<(value: T, previous: T) => void>();
	const equals = options?.equals ?? ((a, b) => a === b);

	return {
		get(): T {
			return current;
		},
		set(value: T): void {
			const previous = current;
			if (!equals(previous, value)) {
				current = value;
				for (const listener of listeners) {
					listener(value, previous);
				}
			}
		},
		update(fn: (current: T) => T): void {
			this.set(fn(current));
		},
		subscribe(listener: (value: T, previous: T) => void): Disposable {
			listeners.add(listener);
			return {
				dispose(): void {
					listeners.delete(listener);
				},
			};
		},
	};
}

// ===== Glassbox Store =====

export interface GlassboxStore {
	readonly currentSpec: Observable<Spec | null>;
	readonly specs: Observable<Spec[]>;
	readonly agentTasks: Observable<AgentTask[]>;
	readonly securityFindings: Observable<SecurityFinding[]>;
	readonly riskDelta: Observable<RiskDelta>;
	readonly systemMap: Observable<SystemMap>;
	readonly reviewItems: Observable<ReviewItem[]>;
	readonly transparencyLog: Observable<CodeExplanation[]>;
	readonly providerStatuses: Observable<Record<string, ProviderStatus>>;

	/** Get a snapshot of the entire state (useful for debugging/serialization). */
	getSnapshot(): GlassboxState;

	/** Reset all state to initial values. */
	reset(): void;

	/** Dispose all subscriptions. */
	dispose(): void;
}

function createInitialRiskDelta(): RiskDelta {
	return {
		newCritical: 0,
		newHigh: 0,
		newMedium: 0,
		newLow: 0,
		newInfo: 0,
		resolvedCount: 0,
		trend: RiskTrend.Stable,
		sessionStartedAt: new Date().toISOString(),
	};
}

function createInitialSystemMap(): SystemMap {
	return { nodes: [], edges: [], trustBoundaries: [] };
}

/**
 * Create the Glassbox state store. Each call returns an independent
 * store instance (no global singletons — testable and composable).
 */
export function createGlassboxStore(): GlassboxStore {
	const currentSpec = createObservable<Spec | null>(null);
	const specs = createObservable<Spec[]>([]);
	const agentTasks = createObservable<AgentTask[]>([]);
	const securityFindings = createObservable<SecurityFinding[]>([]);
	const riskDelta = createObservable<RiskDelta>(createInitialRiskDelta());
	const systemMap = createObservable<SystemMap>(createInitialSystemMap());
	const reviewItems = createObservable<ReviewItem[]>([]);
	const transparencyLog = createObservable<CodeExplanation[]>([]);
	const providerStatuses = createObservable<Record<string, ProviderStatus>>({});

	const allObservables = [
		currentSpec, specs, agentTasks, securityFindings,
		riskDelta, systemMap, reviewItems, transparencyLog, providerStatuses,
	];

	return {
		currentSpec,
		specs,
		agentTasks,
		securityFindings,
		riskDelta,
		systemMap,
		reviewItems,
		transparencyLog,
		providerStatuses,

		getSnapshot(): GlassboxState {
			return {
				currentSpec: currentSpec.get(),
				specs: specs.get(),
				agentTasks: agentTasks.get(),
				securityFindings: securityFindings.get(),
				riskDelta: riskDelta.get(),
				systemMap: systemMap.get(),
				reviewItems: reviewItems.get(),
				transparencyLog: transparencyLog.get(),
				providerStatuses: providerStatuses.get(),
			};
		},

		reset(): void {
			currentSpec.set(null);
			specs.set([]);
			agentTasks.set([]);
			securityFindings.set([]);
			riskDelta.set(createInitialRiskDelta());
			systemMap.set(createInitialSystemMap());
			reviewItems.set([]);
			transparencyLog.set([]);
			providerStatuses.set({});
		},

		dispose(): void {
			// Observable listeners are held by reference in closures.
			// Resetting clears state; callers should drop their subscriptions.
			this.reset();
		},
	};
}
