// ---------------------------------------------------------------------------
// Glassbox Editor Pane Descriptors
// ---------------------------------------------------------------------------
// Declarative definitions for the 5 custom editor panes that register as
// EditorPane subclasses in the Focus Area. These descriptors are consumed
// by the contributions module — actual pane rendering is handled when the
// real VS Code workbench is wired up.
// ---------------------------------------------------------------------------

import type { EditorPaneDescriptor } from '../vscodeTypes.ts';

export const SPEC_EDITOR_PANE: EditorPaneDescriptor = {
	id: 'glassbox.pane.specEditor',
	title: 'Spec Editor',
	editorTypeId: 'glassbox.specEditor',
};

export const SYSTEM_MAP_PANE: EditorPaneDescriptor = {
	id: 'glassbox.pane.systemMap',
	title: 'System Map',
	editorTypeId: 'glassbox.systemMap',
};

export const REVIEW_DESK_PANE: EditorPaneDescriptor = {
	id: 'glassbox.pane.reviewDesk',
	title: 'Review Desk',
	editorTypeId: 'glassbox.reviewDesk',
};

export const SECURITY_DETAIL_PANE: EditorPaneDescriptor = {
	id: 'glassbox.pane.securityDetail',
	title: 'Security Detail',
	editorTypeId: 'glassbox.securityDetail',
};

export const TRANSPARENCY_PANE: EditorPaneDescriptor = {
	id: 'glassbox.pane.transparency',
	title: 'Transparency',
	editorTypeId: 'glassbox.transparency',
};

export const AGENT_TASK_PANE: EditorPaneDescriptor = {
	id: 'glassbox.pane.agentTask',
	title: 'Agent Task',
	editorTypeId: 'glassbox.agentTask',
};

/** All editor panes. */
export const ALL_PANES: readonly EditorPaneDescriptor[] = [
	SPEC_EDITOR_PANE,
	SYSTEM_MAP_PANE,
	REVIEW_DESK_PANE,
	SECURITY_DETAIL_PANE,
	TRANSPARENCY_PANE,
	AGENT_TASK_PANE,
];
