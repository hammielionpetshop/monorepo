// Pintu modul `tasks` (Kinerja › Tugas, spec F4-1). Modul lain dan app/ hanya mengimpor dari sini.
export {
  NOTE_MAX, PHOTOS_MAX, PHOTO_NEEDS, PHOTO_NEED_LABELS, STOP_REASON_MAX, TASK_KINDS, TASK_KIND_LABELS, TASK_MODES, TASK_MODE_LABELS,
  slotsFor, summarize, type PhotoNeed, type TaskInput, type TaskKind, type TaskMode,
} from './rules/tasks';
export { coverageRows, taskQuota, type PersonTaskSlots } from './server/quota';
export {
  changePic, createTask, newTaskVersion, personReports, progressScreen, saveTitle, setInReport, setTitleActive, stopTask, taskEditor, tasksScreen,
  titlesScreen, type ProgressScreen, type ReportItem, type TaskEditor, type TaskListRow, type TasksScreen, type TitleRow, type TitlesScreen,
} from './server/office';
export {
  canOpenTaskPhoto, cancelReport, myTasksScreen, routineReminders, runTaskChainFall, runTaskChainFallGuarded, submitReport, waitingAfterAttention,
  type MyTaskCard, type MyTasksScreen, type ReportInput,
} from './server/reports';
export {
  changeDue, createOnceTask, insertOnceTask, myDueSoon, myOnceCards, onceTaskStatuses, prepareOnceTask, reviewAttention, reviewFinal, reviewScreen,
  type MyOnceCard, type OnceTaskDraft, type OnceTaskStatus, type PreparedOnceTask, type ReviewRow, type ReviewScreen,
} from './server/once';
export { AFTER_REMINDER_MINUTES, dueReminder, wibMinutes, type OnceStage } from './rules/once';
export { RACK_SCHEDULES, scheduleLabel, type RackSchedule } from './rules/rack';
export { rackQuota, type PersonRackSlots } from './server/rack-quota';
export { cancelRackReport, myRackCards, submitRackReport, type MyRackCard, type RackReportInput } from './server/racks';
export {
  changeRack, createRack, rackDisplayScreen, rackNoPicAttention, rackPeriodReports, racksScreen, stopRack, type RackDisplayScreen, type RacksScreen,
} from './server/rack-office';
export { DECISIONS, DHASH_PATTERN, FLAG_KINDS, dhashFromGray, type Decision, type FlagKind, type ReportKind } from './rules/guard';
export { decideReport, flagAttention, flaggedScreen, reporterGuardRows, type FlaggedRow, type FlaggedScreen, type ReportGuard } from './server/guard';
export { runTaskPhotoPurge, runTaskPhotoPurgeGuarded, taskPhotoPurged } from './server/photo-purge';
export { ReportList } from './ui/report-list';
export { latestMarks, markFromPeriod, reportTaskIds } from './server/report-marks';
export { performanceSlots, undecidedReportCounts, type PerformanceSlots, type SlotCount } from './server/performance-facts';
export { MyTasksView, type TaskMeetingLink } from './ui/my-tasks-screen';
export { FlaggedView } from './ui/flagged-screen';
export { RacksView } from './ui/racks-screen';
export { RackDisplayView } from './ui/rack-display-screen';
export { TasksOfficeView } from './ui/tasks-office-screen';
export { TaskEditorView } from './ui/task-editor-screen';
export { TitlesView } from './ui/titles-screen';
export { ProgressView } from './ui/progress-screen';
export { ReviewView } from './ui/review-screen';
