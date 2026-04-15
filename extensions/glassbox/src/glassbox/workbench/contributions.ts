// ---------------------------------------------------------------------------
// Glassbox Workbench Contributions
// ---------------------------------------------------------------------------
// Master entry point that assembles all workbench registrations. When the
// VS Code fork boots, it calls `registerGlassboxContributions()` to wire
// containers, views, commands, panes, and view models into the workbench.
//
// This module has NO direct VS Code runtime dependency — it operates on
// descriptor arrays and pure functions. The real registration calls are
// injected via the WorkbenchRegistry interface.
// ---------------------------------------------------------------------------

import { ALL_CONTAINERS, ALL_VIEWS } from './viewContainers.ts';
import { COMMAND_DESCRIPTORS, createCommandHandlers, type CommandServices, type CommandHandlers } from './commands.ts';
import { ALL_PANES } from './panes/index.ts';
import type { ViewContainerDescriptor, ViewDescriptor, CommandDescriptor, EditorPaneDescriptor, Disposable } from './vscodeTypes.ts';

import { SpecExplorerViewModel } from './viewModels/specExplorerViewModel.ts';
import { SecuritySummaryViewModel } from './viewModels/securitySummaryViewModel.ts';
import { AgentTasksViewModel } from './viewModels/agentTasksViewModel.ts';
import { ReviewQueueViewModel } from './viewModels/reviewQueueViewModel.ts';
import { SystemMapViewModel } from './viewModels/systemMapViewModel.ts';
import { TransparencyLogViewModel } from './viewModels/transparencyLogViewModel.ts';

import type { GlassboxStore } from '../state/store.ts';

// ---------------------------------------------------------------------------
// Registry Interface — abstraction over VS Code's real registration APIs
// ---------------------------------------------------------------------------

export interface WorkbenchRegistry {
	registerViewContainer(descriptor: ViewContainerDescriptor): Disposable;
	registerView(descriptor: ViewDescriptor): Disposable;
	registerCommand(descriptor: CommandDescriptor, handler: (...args: unknown[]) => unknown): Disposable;
	registerEditorPane(descriptor: EditorPaneDescriptor): Disposable;
}

// ---------------------------------------------------------------------------
// View Model Bundle — all 5 surfaces
// ---------------------------------------------------------------------------

export interface GlassboxViewModels {
	readonly specExplorer: SpecExplorerViewModel;
	readonly securitySummary: SecuritySummaryViewModel;
	readonly agentTasks: AgentTasksViewModel;
	readonly reviewQueue: ReviewQueueViewModel;
	readonly systemMap: SystemMapViewModel;
	readonly transparencyLog: TransparencyLogViewModel;
}

export function createViewModels(store: GlassboxStore): GlassboxViewModels {
	return {
		specExplorer: new SpecExplorerViewModel(store),
		securitySummary: new SecuritySummaryViewModel(store),
		agentTasks: new AgentTasksViewModel(store),
		reviewQueue: new ReviewQueueViewModel(store),
		systemMap: new SystemMapViewModel(store),
		transparencyLog: new TransparencyLogViewModel(store),
	};
}

// ---------------------------------------------------------------------------
// Registration
// ---------------------------------------------------------------------------

export interface GlassboxContributions {
	readonly viewModels: GlassboxViewModels;
	readonly commandHandlers: CommandHandlers;
	readonly disposables: readonly Disposable[];
}

/**
 * Register all Glassbox workbench contributions.
 *
 * @param registry - VS Code workbench registry adapter
 * @param store - Glassbox observable state store
 * @param services - Service layer for command handlers
 * @returns contributions handle with view models, handlers, and disposables
 */
export function registerGlassboxContributions(
	registry: WorkbenchRegistry,
	store: GlassboxStore,
	services: CommandServices,
): GlassboxContributions {
	const disposables: Disposable[] = [];

	// 1. Register view containers
	for (const container of ALL_CONTAINERS) {
		disposables.push(registry.registerViewContainer(container));
	}

	// 2. Register views
	for (const view of ALL_VIEWS) {
		disposables.push(registry.registerView(view));
	}

	// 3. Register commands
	const handlers = createCommandHandlers(services);
	for (const desc of COMMAND_DESCRIPTORS) {
		const handler = handlers[desc.id as keyof CommandHandlers];
		if (handler) {
			disposables.push(registry.registerCommand(desc, handler as (...args: unknown[]) => unknown));
		}
	}

	// 4. Register editor panes
	for (const pane of ALL_PANES) {
		disposables.push(registry.registerEditorPane(pane));
	}

	// 5. Create and activate view models
	const viewModels = createViewModels(store);
	viewModels.specExplorer.activate();
	viewModels.securitySummary.activate();
	viewModels.agentTasks.activate();
	viewModels.reviewQueue.activate();
	viewModels.systemMap.activate();
	viewModels.transparencyLog.activate();

	// Disposal tears down view models too
	disposables.push(
		{ dispose: () => viewModels.specExplorer.dispose() },
		{ dispose: () => viewModels.securitySummary.dispose() },
		{ dispose: () => viewModels.agentTasks.dispose() },
		{ dispose: () => viewModels.reviewQueue.dispose() },
		{ dispose: () => viewModels.systemMap.dispose() },
		{ dispose: () => viewModels.transparencyLog.dispose() },
	);

	return { viewModels, commandHandlers: handlers, disposables };
}
