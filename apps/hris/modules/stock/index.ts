// Pintu modul `stock` (Penjaga Produk + SO Bulanan, spec docs/work/specs/2026-12-03-penjaga-produk-so-bulanan-design.md).
// Modul lain dan app/ hanya mengimpor dari sini.
export {
  BATCH_KIND_LABELS, autoSplit, guardOfProducts, guardScreen, hasGuardScreen, moveProducts, myProducts, runProductGuardsDaily, setGuardMode,
  settleBranchNow, type GuardMode, type GuardScreen, type MyProducts, type SplitPreview,
} from './server/guards';
export { countProgress, currentCountPeriod, myCountScreen, openCountPeriod, submitCount, submitRecount, type CountScreen } from './server/counts';
export {
  addHelpItems, cancelHelpTask, changeHelper, createHelpTask, myHelpScreens, officeHelpTasks, settleHelpTasks, type HelpScreen, type HelpTaskView,
} from './server/help';
export { DAMAGED_REASON_LABELS, damagedScreen, submitDamaged, type DamagedScreen } from './server/damaged';
export { GuardsView } from './ui/guards-screen';
export { CountView } from './ui/count-screen';
export { DamagedView } from './ui/damaged-screen';
export { MyProductsView } from './ui/my-products-screen';
export { HelpTasksView, OfficeHelpTasksView } from './ui/help-screen';
