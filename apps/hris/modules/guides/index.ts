// Pintu modul `guides` (menu Panduan, spec F3-5): Pedoman Lapor (F3-5a). Modul lain dan app/ hanya mengimpor dari sini.
export {
  CASE_LABEL_MAX, REPORT_TO_MAX, cleanReportGuide, matchesGuideSearch, moveInOrder, reportGuideProblem, type ReportGuideInput,
} from './rules/report-guides';
export {
  canManageReportGuides, listReportGuides, moveReportGuide, reportGuideLine, reportGuideLinesByType, reportGuidesEditScreen,
  saveReportGuide, setReportGuideActive,
  type ReportGuideEditRow, type ReportGuideEditScreen, type ReportGuideHistory, type ReportGuideRow,
} from './server/report-guides';
export { ReportGuidesEditScreen } from './ui/report-guides-edit-screen';
export { ReportGuidesScreen } from './ui/report-guides-screen';
// Panduan Karyawan (F3-5b).
export {
  BUILTIN_PAGES, GUIDE_CAPTION_MAX, GUIDE_IMAGE_LONGEST_SIDE, GUIDE_IMAGE_QUALITY, GUIDE_NOTE_MAX, GUIDE_TEXT_MAX, GUIDE_TITLE_MAX,
  arrangeGuideList, checkGuideBlocks, guideSearchText, matchesGuidePageSearch, type GuideBlock, type GuidePageInput,
} from './rules/guide-pages';
export {
  canManageGuides, canOpenGuideImage, guideEditor, guideListScreen, guidePageView, guidesManageScreen, moveGuidePage,
  restoreGuideVersion, saveGuidePage, setGuidePageHidden, uploadGuideImage,
  type GuideEditor, type GuideListItem, type GuideListScreen, type GuideManageRow, type GuideVersionItem, type GuideView,
} from './server/guide-pages';
export { GuideEditScreen } from './ui/guide-edit-screen';
export { GuideListScreen as GuideListView } from './ui/guide-list-screen';
export { GuidesManageScreen } from './ui/guides-manage-screen';
export { GuidePageScreen } from './ui/guide-page-screen';
// Buku Panduan menu Pengaturan (owner 3 Des 2026).
export { SETTINGS_GUIDES, settingsGuide, type SettingsGuide } from './rules/settings-guides';
export { guideSeen, markGuideSeen } from './server/guide-views';
export { SettingsGuideButton } from './ui/settings-guide';
