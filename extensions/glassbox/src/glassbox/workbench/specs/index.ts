export {
	SPEC_TEMPLATE_FACTORIES,
	createSpecFromTemplate,
	createFeatureSpecTemplate,
	createSecuritySpecTemplate,
	createBreakingChangeTemplate,
	createDependencyUpdateTemplate,
	type SpecDraft,
	type SpecTemplateFactory,
} from './specTemplates.ts';
export {
	validateSpec,
	getFieldIssues,
	hasErrors,
	hasWarnings,
	type SpecValidationResult,
	type ValidationIssue,
	type ValidationSeverity,
} from './specValidator.ts';
