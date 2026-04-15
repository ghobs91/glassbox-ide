// ---------------------------------------------------------------------------
// Glassbox View Container & View Descriptors
// ---------------------------------------------------------------------------
// Declarative definitions for all view containers (Nav Rail) and views
// (Context Column / Live Console). These descriptors are consumed by the
// contributions module to register with VS Code's ViewContainersRegistry.
// ---------------------------------------------------------------------------

import {
	ViewContainerLocation,
	type ViewContainerDescriptor,
	type ViewDescriptor,
} from './vscodeTypes.ts';

// ===== Nav Rail (Activity Bar) View Containers =====

export const SPEC_CONTAINER: ViewContainerDescriptor = {
	id: 'glassbox.specWorkspace',
	title: 'Spec Workspace',
	icon: 'resources/icons/spec.svg',
	order: 0,
	location: ViewContainerLocation.Sidebar,
};

export const SYSTEM_MAP_CONTAINER: ViewContainerDescriptor = {
	id: 'glassbox.systemMap',
	title: 'System Map',
	icon: 'resources/icons/system-map.svg',
	order: 1,
	location: ViewContainerLocation.Sidebar,
};

export const REVIEW_CONTAINER: ViewContainerDescriptor = {
	id: 'glassbox.reviewDesk',
	title: 'Review Desk',
	icon: 'resources/icons/review.svg',
	order: 2,
	location: ViewContainerLocation.Sidebar,
};

export const SECURITY_CONTAINER: ViewContainerDescriptor = {
	id: 'glassbox.security',
	title: 'Security',
	icon: 'resources/icons/security.svg',
	order: 3,
	location: ViewContainerLocation.Sidebar,
};

export const AGENT_CONTAINER: ViewContainerDescriptor = {
	id: 'glassbox.agentQueue',
	title: 'Agent Queue',
	icon: 'resources/icons/agent.svg',
	order: 4,
	location: ViewContainerLocation.Sidebar,
};

/** All sidebar view containers in display order. */
export const SIDEBAR_CONTAINERS: readonly ViewContainerDescriptor[] = [
	SPEC_CONTAINER,
	SYSTEM_MAP_CONTAINER,
	REVIEW_CONTAINER,
	SECURITY_CONTAINER,
	AGENT_CONTAINER,
];

// ===== Live Console (Panel) View Containers =====

export const SECURITY_PANEL: ViewContainerDescriptor = {
	id: 'glassbox.securityPanel',
	title: 'Security',
	icon: 'resources/icons/security-panel.svg',
	order: 0,
	location: ViewContainerLocation.Panel,
};

export const TRANSPARENCY_PANEL: ViewContainerDescriptor = {
	id: 'glassbox.transparencyPanel',
	title: 'Transparency',
	icon: 'resources/icons/transparency.svg',
	order: 1,
	location: ViewContainerLocation.Panel,
};

export const AGENT_LOG_PANEL: ViewContainerDescriptor = {
	id: 'glassbox.agentLogPanel',
	title: 'Agent Log',
	icon: 'resources/icons/agent-log.svg',
	order: 2,
	location: ViewContainerLocation.Panel,
};

/** All panel view containers in display order. */
export const PANEL_CONTAINERS: readonly ViewContainerDescriptor[] = [
	SECURITY_PANEL,
	TRANSPARENCY_PANEL,
	AGENT_LOG_PANEL,
];

/** All view containers (sidebar + panel). */
export const ALL_CONTAINERS: readonly ViewContainerDescriptor[] = [
	...SIDEBAR_CONTAINERS,
	...PANEL_CONTAINERS,
];

// ===== Views within Sidebar Containers =====

export const SIDEBAR_VIEWS: readonly ViewDescriptor[] = [
	// Spec Workspace
	{
		id: 'glassbox.specExplorer',
		name: 'Spec Explorer',
		containerViewId: SPEC_CONTAINER.id,
		order: 0,
	},
	{
		id: 'glassbox.specDetail',
		name: 'Spec Detail',
		containerViewId: SPEC_CONTAINER.id,
		order: 1,
		canToggleVisibility: true,
	},
	// System Map
	{
		id: 'glassbox.systemMapNavigator',
		name: 'Modules & Dependencies',
		containerViewId: SYSTEM_MAP_CONTAINER.id,
		order: 0,
	},
	{
		id: 'glassbox.trustBoundaries',
		name: 'Trust Boundaries',
		containerViewId: SYSTEM_MAP_CONTAINER.id,
		order: 1,
	},
	// Review Desk
	{
		id: 'glassbox.reviewQueue',
		name: 'Review Queue',
		containerViewId: REVIEW_CONTAINER.id,
		order: 0,
	},
	// Security
	{
		id: 'glassbox.securitySummary',
		name: 'Findings',
		containerViewId: SECURITY_CONTAINER.id,
		order: 0,
	},
	// Agent Queue
	{
		id: 'glassbox.agentTasks',
		name: 'Tasks',
		containerViewId: AGENT_CONTAINER.id,
		order: 0,
	},
];

// ===== Views within Panel Containers =====

export const PANEL_VIEWS: readonly ViewDescriptor[] = [
	{
		id: 'glassbox.securityDashboard',
		name: 'Dashboard',
		containerViewId: SECURITY_PANEL.id,
		order: 0,
	},
	{
		id: 'glassbox.transparencyLog',
		name: 'Reasoning Chain',
		containerViewId: TRANSPARENCY_PANEL.id,
		order: 0,
	},
	{
		id: 'glassbox.agentActionTrace',
		name: 'Action Trace',
		containerViewId: AGENT_LOG_PANEL.id,
		order: 0,
	},
];

/** All views across all containers. */
export const ALL_VIEWS: readonly ViewDescriptor[] = [
	...SIDEBAR_VIEWS,
	...PANEL_VIEWS,
];
