// ---------------------------------------------------------------------------
// Security Dashboard Messages
// ---------------------------------------------------------------------------
// Typed message protocol between the extension host and the security
// dashboard webview (the Live Console panel).
// ---------------------------------------------------------------------------

import type {
	RiskDelta,
	RiskHotspot,
	SecurityFilterCriteria,
	SecurityFinding,
} from '../../domain/models.ts';
import type { FindingGroup } from '../viewModels/securitySummaryViewModel.ts';

// ---------------------------------------------------------------------------
// Host → Webview
// ---------------------------------------------------------------------------

export type ToDashboardMessage =
	| { readonly type: 'dashboardState'; readonly groups: readonly FindingGroup[]; readonly riskDelta: RiskDelta; readonly hotspots: readonly RiskHotspot[]; readonly unresolvedCount: number; readonly hasBlocking: boolean }
	| { readonly type: 'scanStarted' }
	| { readonly type: 'scanComplete'; readonly findingCount: number }
	| { readonly type: 'findingUpdated'; readonly finding: SecurityFinding }
	| { readonly type: 'filterResult'; readonly groups: readonly FindingGroup[] }
	| { readonly type: 'fixStarted'; readonly findingId: string }
	| { readonly type: 'fixApplied'; readonly findingId: string; readonly filesChanged: readonly string[] }
	| { readonly type: 'fixFailed'; readonly findingId: string; readonly reason: string };

// ---------------------------------------------------------------------------
// Webview → Host
// ---------------------------------------------------------------------------

export type FromDashboardMessage =
	| { readonly type: 'requestScan' }
	| { readonly type: 'requestScanFile'; readonly filePath: string }
	| { readonly type: 'applyFilter'; readonly criteria: SecurityFilterCriteria }
	| { readonly type: 'clearFilter' }
	| { readonly type: 'openFinding'; readonly findingId: string }
	| { readonly type: 'acknowledgeFinding'; readonly findingId: string }
	| { readonly type: 'resolveFinding'; readonly findingId: string }
	| { readonly type: 'autoFixFinding'; readonly findingId: string }
	| { readonly type: 'setBaseline' }
	| { readonly type: 'ready' };

// ---------------------------------------------------------------------------
// Type guards
// ---------------------------------------------------------------------------

const TO_TYPES = new Set<string>(['dashboardState', 'scanStarted', 'scanComplete', 'findingUpdated', 'filterResult', 'fixStarted', 'fixApplied', 'fixFailed']);
const FROM_TYPES = new Set<string>(['requestScan', 'requestScanFile', 'applyFilter', 'clearFilter', 'openFinding', 'acknowledgeFinding', 'resolveFinding', 'autoFixFinding', 'setBaseline', 'ready']);

export function isToDashboardMessage(msg: unknown): msg is ToDashboardMessage {
	return typeof msg === 'object' && msg !== null && 'type' in msg && TO_TYPES.has((msg as { type: string }).type);
}

export function isFromDashboardMessage(msg: unknown): msg is FromDashboardMessage {
	return typeof msg === 'object' && msg !== null && 'type' in msg && FROM_TYPES.has((msg as { type: string }).type);
}
