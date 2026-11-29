// Pintu modul `promo` (Kinerja › Penjualan Promo, spec F4-5). Modul lain dan app/ hanya mengimpor dari sini.
export { DECISIONS, FLAG_CODES, RECEIPT_NO_MAX, type Decision, type FlagCode } from './rules/promo';
export { searchPosProducts, type PosProduct } from './server/data';
export { hasPromoSearch, noRateAttention, officeScreen, saveProduct, saveRate, type OfficeScreen, type ProductInput, type RateInput } from './server/office';
export {
  canOpenPromoPhoto, cancelPromoReport, myReportsScreen, receiptChoices, reportOptions, submitPromoReport,
  type MyReportsScreen, type ReceiptChoice, type ReportOptions, type SubmitInput,
} from './server/reports';
export {
  achievementRows, confirmAchievements, myPromoCard, promoMeasureFacts, unconfirmedPromoBranches,
  type AchievementRow, type ConfirmResult, type MyPromoCard,
} from './server/achievements';
export { decidePromoReport, promoReviewAttention, promoReviewScreen, type PromoReviewScreen } from './server/review';
export { PromoOfficeView } from './ui/office-screen';
export { PromoReportsView } from './ui/reports-screen';
export { PromoReviewTab } from './ui/review-tab';
