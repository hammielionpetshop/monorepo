// Pintu modul `meetings` (Kinerja › Catatan Rapat, spec F4-6). Modul lain dan app/ hanya mengimpor dari sini.
export { FILES_MAX, FOLLOWUPS_MAX, type FollowUp, type NoteInput, type NoteStatus, type NoteTarget } from './rules/meetings';
export { discardNoteDraft, previewNote, publishNote, reviseNote, saveNoteDraft, startRuleDraft, uploadNoteFile, withdrawNote } from './server/write';
export {
  OFFICE_TABS, canOpenNoteFile, myNotes, noteDetail, noteEditor, noteFileName, officeScreen, taskMeetingLinks,
  type MyNoteRow, type NoteDetail, type NoteEditor, type OfficeScreen, type OfficeTab,
} from './server/screens';
export { MeetingOfficeView } from './ui/office-screen';
export { NoteEditorView } from './ui/editor-screen';
export { NoteDetailView } from './ui/detail-screen';
export { MyNotesView } from './ui/my-notes-screen';
