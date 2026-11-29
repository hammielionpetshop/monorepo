// Pintu modul `performance` (Kinerja › Rapor, spec F4-3). Modul lain dan app/ hanya mengimpor dari sini.
export { MEASURE_CODES, percentText, periodLabel, weightsProblem, type MeasureCode, type MeasureResult } from './rules/measures';
export { computeReports, loadMeasures, reportPeople, type FinalInfo, type MeasureInfo, type PersonReport } from './server/compute';
export {
  confirmPromo, correctionPreview, finalizeReports, finalizeScreen, finalizeWindow, loadFinalized, onReportFinalized, saveCorrection, unfinalizedAttention,
  type FinalizeResult, type FinalizeScreen,
} from './server/finalize';
export { CORRECTION_CAUSES, CORRECTION_CAUSE_LABELS, type CorrectionCause } from './rules/finalize';
export {
  correctionScreen, criteriaScreen, finalizePageScreen, measuresScreen, myPerformanceScreen, personReportScreen, reportListScreen, targetsScreen,
  type CorrectionScreen, type CriteriaScreen, type FinalizePageScreen, type MyPerformanceScreen, type PersonReportScreen, type ReportListScreen, type TargetsScreen,
} from './server/screens';
export { saveCriteria, saveTarget, stopCriteria, type CriteriaInput, type TargetInput } from './server/write';
export { MyPerformanceView, PersonReportView, ReportListView } from './ui/report-screens';
export { CriteriaView, MeasuresView, TargetsView } from './ui/settings-screens';
export { CorrectionView, FinalizeView } from './ui/finalize-screens';
export { estimateBonuses, loadRules, rulesScreen, saveRule, stopRule, type BonusEstimate, type RulesScreen, type SaveRuleInput } from './server/measured-bonus';
export { BonusRulesView } from './ui/bonus-rules-screen';
export { bonusResultsScreen, type BonusResultsScreen } from './server/screens';
export { measuredEvidence } from './server/measured-bonus';
export { BonusResultsView } from './ui/bonus-results-screen';
