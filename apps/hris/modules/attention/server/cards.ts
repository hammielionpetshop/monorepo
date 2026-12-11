import { hasAction, type Actor } from '@/modules/access';
import { advanceAttention } from '@/modules/advances';
import { followupAttention, kasirChangeAttention, logisticsAttention, prepAttention, logisticsQueueAges, moneyCheckAttention, openReportCount, pendingEndReports, pendingNoteCounts, pendingPointCount, returnedGoodsWaiting, selfCashWaitingCount, selfDeliveryAttention, shortHandoverAttention, unrecordedCounts, depositAttention, droppedAttention } from '@/modules/logistics';
import { absenceAttention, clarificationAttention, dayOffAttention, overtimeAttention, pendingReviewCount } from '@/modules/attendance';
import { listPromotionQueue, todayWib } from '@/modules/employees';
import { missingSalaryCount, myPayAttention, objectionAttention, overpayAttention, rupiah, slipCloseAttention, tripWageAttention, unloadingAttention, unpaidSlipAttention, weeklyPayCard } from '@/modules/payroll';
import { unreadAnnouncements } from '@/modules/announcements';
import { unfinalizedAttention } from '@/modules/performance';
import { noRateAttention, promoReviewAttention } from '@/modules/promo';
import { waitingSummary } from '@/modules/requests';
import { AFTER_REMINDER_MINUTES, dueReminder, flagAttention, myDueSoon, rackNoPicAttention, reviewAttention, routineReminders, waitingAfterAttention, wibMinutes } from '@/modules/tasks';
import { holdersOf, isQueueKind, queueKindOf, remindsApprover, routeForTop, type AttentionCard } from '../rules/queue';
import { liveHolderLookup } from './holders';

function days(n: number) {
  return n < 1 ? 'kurang dari 1 hari' : `${n} hari`;
}

/**
 * Satu perangkai "Perlu perhatian" (BER-L01, spec F3-1 §3.1): dipakai Beranda dan antrean berantai.
 * Kartu dihitung saat dibuka dan hilang sendiri saat urusannya beres; tiap modul menyediakan angkanya.
 * Belum disaring per web (HRIS / Logistik); penyaringan milik pemanggil.
 */
export async function attentionCards(actor: Actor | null): Promise<{ mine: AttentionCard[]; system: AttentionCard[] }> {
  const [waiting, promotion, reviews, dayOff, absence, clarify, overtime, missingSalary, myPay, objection, advance, logistics, tripWages, weeklyPay, unloading, overpayLate, followup, pendingStorePoints, openStoreReports, goodsWaiting, pendingNotes, unrecorded, kasirChanged, selfAttention, selfCash, moneyCheck, shortHandover, deposits, unread, ages, slipClose, unpaidSlips, endReports, taskAfter, taskReview, taskDue, taskRoutine, rackNoPic, flagged, unfinalized, promoReview, promoNoRate, dropped, prep] = await Promise.all([
    waitingSummary(actor),
    hasAction(actor, 'training_promotion.decide') ? listPromotionQueue(actor) : null,
    pendingReviewCount(actor),
    dayOffAttention(actor),
    absenceAttention(actor),
    clarificationAttention(actor),
    overtimeAttention(actor),
    missingSalaryCount(actor),
    myPayAttention(actor),
    objectionAttention(actor),
    advanceAttention(actor),
    logisticsAttention(actor),
    tripWageAttention(actor),
    weeklyPayCard(actor),
    unloadingAttention(actor),
    overpayAttention(actor),
    followupAttention(actor),
    pendingPointCount(actor),
    openReportCount(actor),
    returnedGoodsWaiting(actor),
    hasAction(actor, 'logistics.delivery_note.decide') ? pendingNoteCounts(actor) : null,
    unrecordedCounts(actor),
    kasirChangeAttention(actor),
    selfDeliveryAttention(actor),
    selfCashWaitingCount(actor),
    moneyCheckAttention(actor),
    shortHandoverAttention(actor),
    depositAttention(actor),
    unreadAnnouncements(actor),
    logisticsQueueAges(),
    slipCloseAttention(actor),
    unpaidSlipAttention(actor),
    pendingEndReports(actor),
    waitingAfterAttention(actor),
    reviewAttention(actor),
    actor ? myDueSoon(actor) : [],
    routineReminders(actor),
    rackNoPicAttention(actor),
    flagAttention(actor),
      unfinalizedAttention(actor),
    promoReviewAttention(actor),
    noRateAttention(actor),
    droppedAttention(actor),
    prepAttention(actor),
]);

  const mine: AttentionCard[] = [];
  // Pengumuman belum dibaca (spec F3-3 §3.6): kartu paling atas; jendela antrean kelompok RULE sekali sehari.
  // Darurat punya jendelanya sendiri (F3-2), jadi hanya ikut dihitung di kartu, bukan di butir antrean ini.
  const unreadRules = unread.filter((item) => item.kind === 'RULE');
  if (unread.length) {
    mine.push({
      key: 'rule_unread', title: `${unread.length} pengumuman belum dibaca`,
      detail: unread.slice(0, 3).map((item) => item.title).join(' · '), href: '/rule-board', tone: 'danger', badge: 'fitur/papan-perubahan-aturan',
      queue: unreadRules.length ? {
        group: 'RULE', oldestAt: unreadRules[0].publishedAt,
        title: `Ada ${unreadRules.length} perubahan aturan belum dibaca.`,
        detail: 'Baca sebelum mulai berlaku, lalu tekan "Sudah saya baca".',
      } : undefined,
    });
  }
  if (waiting.count) {
    mine.push({
      key: 'requests', title: `${waiting.count} pengajuan menunggu keputusan`,
      detail: `Paling lama ${days(waiting.oldestDays)}`, href: '/approvals',
      // B1 (spec F3-1 §3.2): jendelanya baru muncul bila yang terlama sudah lewat batas pengingat.
      queue: remindsApprover(waiting.oldestDays, waiting.remindAfterDays) ? {
        group: 'TASK', oldestAt: waiting.oldestAt,
        title: `${waiting.count} pengajuan menunggu keputusan Anda.`, detail: `Yang paling lama sudah ${days(waiting.oldestDays)}.`,
      } : undefined,
    });
  }
  const dueTraining = promotion?.rows.filter((row) => row.promotionDueOn && row.promotionDueOn <= promotion.today).length ?? 0;
  if (dueTraining) {
    mine.push({ key: 'training', title: `${dueTraining} karyawan training menunggu dinilai`, href: '/employees/promotions', queue: { kind: 'training-due' } });
  }
  if (reviews) {
    mine.push({
      key: 'attendance-review', title: `Absen menunggu tinjauan: ${reviews}`, detail: 'Absen di luar radius belum diputuskan',
      href: '/attendance/review', badge: 'fitur/beranda-tinjau-absen', queue: { kind: 'attendance-review' },
    });
  }
  for (const card of dayOff) mine.push({ ...card, badge: 'fitur/beranda-libur' });
  for (const card of absence) mine.push({ ...card, badge: 'fitur/beranda-surat-dokter' });
  for (const card of clarify) mine.push({ ...card, tone: card.key === 'clarify-mine' ? 'danger' : undefined, badge: 'fitur/beranda-perlu-dijelaskan' });
  for (const card of overtime) mine.push({ ...card, badge: 'fitur/beranda-lembur' });
  // Upah minggu ini (spec L7 §4): orang yang punya slip mingguan minggu berjalan.
  if (weeklyPay) mine.push({ key: "weekly-pay", ...weeklyPay, badge: "fitur/beranda-upah-minggu-ini" });
  if (myPay) mine.push({ key: 'my-pay', ...myPay, tone: 'danger', badge: 'fitur/beranda-urusan-gaji' });
  if (objection.mine) mine.push({ key: 'objection-fix', ...objection.mine, badge: 'fitur/beranda-keberatan-slip', queue: { kind: 'objection' } });
  // Kasbon (DRV-64, 130): menunggu diperiksa / diputuskan / diberikan.
  if (advance?.waitingReview) mine.push({ key: 'advance-review', title: `${advance.waitingReview} kasbon menunggu diperiksa`, href: '/payroll/advances?tab=periksa', badge: '/payroll/advances', queue: { kind: 'advance-waiting' } });
  if (advance?.waitingDecision) mine.push({ key: 'advance-decide', title: `${advance.waitingDecision} kasbon menunggu diputuskan`, href: '/payroll/advances?tab=putuskan', badge: '/payroll/advances', queue: { kind: 'advance-waiting' } });
  if (advance?.toHandOver) {
    mine.push({
      key: 'advance-hand-over', title: `${advance.toHandOver} kasbon disetujui belum diberikan`,
      detail: `Rp${new Intl.NumberFormat('id-ID').format(advance.toHandOverAmount)}`, href: '/payroll/advances?tab=diberikan', badge: '/payroll/advances', queue: { kind: 'advance-hand-over' },
    });
  }
  if (missingSalary) {
    mine.push({
      key: 'salary-missing', title: `${missingSalary} orang belum ada gaji`, detail: 'Slip mereka belum bisa dihitung',
      href: '/payroll?flag=missing', badge: 'fitur/beranda-belum-ada-gaji', queue: { kind: 'salary-missing' },
    });
  }
  // Pengingat yang dulu hanya lonceng (spec F3-4 §5, F3-4b): slip belum ditutup, belum Dibayar, Laporan Pulang.
  for (const card of slipClose) {
    mine.push({ key: card.key, title: card.title, detail: card.detail, href: card.href, tone: card.tone, badge: 'fitur/pengingat-slip-laporan-pulang', queue: { kind: 'payslip-held', oldestAt: card.since } });
  }
  if (unpaidSlips) {
    mine.push({ key: 'payslip-unpaid', title: unpaidSlips.title, detail: unpaidSlips.detail, href: unpaidSlips.href, tone: 'danger', badge: 'fitur/pengingat-slip-laporan-pulang', queue: { kind: 'payslip-unpaid', oldestAt: unpaidSlips.since } });
  }
  for (const report of endReports) {
    mine.push({
      key: `end-report-${report.tripId}`, title: `Laporan Pulang trip ${report.number} belum diisi`, detail: `${report.vehicle} · isi paling lambat 23.59 hari berikutnya`,
      href: '/my-trips', badge: 'fitur/pengingat-slip-laporan-pulang', queue: { kind: 'end-report', oldestAt: report.tripDate },
    });
  }
  // Kinerja › Tugas (spec F4-1 §5–§7). Rangkaian menunggu foto sesudah: jendela mulai 21.00, gugur 23.59.
  const minutes = wibMinutes(new Date());
  if (taskAfter) {
    mine.push({ key: 'task-after', title: `${taskAfter} laporan tugas menunggu foto sesudah`, detail: 'Kirim sebelum pukul 23.59, kalau tidak rangkaiannya gugur', href: '/tasks/mine', tone: 'danger', badge: '/tasks/mine', queue: minutes >= AFTER_REMINDER_MINUTES ? { kind: 'task-after' } : undefined });
  }
  for (const [n, reminder] of taskRoutine.entries()) {
    mine.push({ key: `task-routine-${n}`, title: `Tugas ${reminder.daily ? 'harian' : 'minggu/periode ini'} belum dilapor: ${reminder.title}`, detail: reminder.daily ? 'Lapor sebelum pulang' : 'Hari terakhir jatahnya', href: '/tasks/mine', badge: 'fitur/tugas-sekali-jalan', queue: { kind: 'task-routine-due' } });
  }
  const todayIso = todayWib();
  for (const [n, due] of taskDue.entries()) {
    const when = dueReminder(todayIso, due.dueDate, minutes);
    if (!when && !due.revision) continue;
    mine.push({
      key: `task-once-${n}`, title: `${due.revision ? 'Laporan akhir diminta revisi' : when === 'TODAY' ? 'Tenggat hari ini' : 'Tenggat besok'}: ${due.title}`,
      detail: due.revision ? 'Kirim laporan akhir baru' : 'Kirim laporan akhir di Tugas Saya › Sekali jalan', href: '/tasks/mine?tab=once', tone: when === 'TODAY' ? 'danger' : undefined,
      badge: 'fitur/tugas-sekali-jalan', queue: when ? { kind: 'task-once-due', oldestAt: due.dueDate } : undefined,
    });
  }
  if (taskReview) {
    mine.push({
      key: 'task-final-review', title: `${taskReview.waiting} laporan akhir tugas menunggu diperiksa`, detail: taskReview.flagged ? `${taskReview.flagged} lewat batas hari kerja` : 'Setuju atau minta revisi',
      href: '/tasks/review', tone: taskReview.flagged ? 'danger' : undefined, badge: 'fitur/periksa-laporan-akhir',
      queue: taskReview.flagged ? { kind: 'task-final-review', oldestAt: taskReview.oldestAt } : undefined,
    });
  }
  if (rackNoPic) {
    mine.push({
      key: 'rack-no-pic', title: `${rackNoPic.count} rak${rackNoPic.branch ? ` di ${rackNoPic.branch}` : ''} belum punya penanggung jawab`,
      detail: 'Jatahnya tidak dihitung untuk siapa pun sampai diisi', href: '/settings/racks', tone: 'danger', badge: '/settings/racks', queue: { kind: 'rack-no-pic' },
    });
  }
  // Penjualan Promo (spec F4-5 §6): laporan menunggu diperiksa (HR/Pemilik/GM), produk Menunggu tarif (Pemilik/GM).
  if (promoReview) {
    mine.push({
      key: 'promo-review', title: `${promoReview.waiting} laporan promo menunggu diperiksa`, detail: promoReview.flagged ? `${promoReview.flagged} lewat batas hari kerja` : 'Setujui, koreksi jumlah, atau tolak',
      href: '/bonuses/approvals?tab=promo', tone: promoReview.flagged ? 'danger' : undefined, badge: 'fitur/promo-periksa',
      queue: promoReview.flagged ? { kind: 'promo-review', oldestAt: promoReview.oldestAt } : undefined,
    });
  }
  if (promoNoRate) {
    mine.push({
      key: 'promo-no-rate', title: `${promoNoRate.count} produk promo menunggu tarif`, detail: 'Belum bisa dilapori sampai tarif diisi', href: '/performance/promo',
      tone: 'danger', badge: '/performance/promo', queue: { kind: 'promo-no-rate' },
    });
  }
  // Penjagaan laporan (spec F4-2 §7): bertanda menunggu diputuskan (kepala cabang), usulan Tidak sah (HR/Pemilik/GM).
  if (flagged?.open) {
    mine.push({
      key: 'task-flagged', title: `${flagged.open} laporan bertanda menunggu diputuskan`, detail: 'Biarkan sah atau usulkan Tidak sah',
      href: '/tasks/flags', badge: 'fitur/laporan-bertanda', queue: { kind: 'task-flagged', oldestAt: flagged.oldestOpen },
    });
  }
  if (flagged?.proposed) {
    mine.push({
      key: 'task-invalid-proposed', title: `${flagged.proposed} usulan Tidak sah`, detail: 'Tetapkan atau tolak usulan kepala cabang',
      href: '/tasks/flags?status=proposed', tone: 'danger', badge: 'fitur/laporan-bertanda', queue: { kind: 'task-invalid-proposed', oldestAt: flagged.oldestProposed },
    });
  }
  // Rapor periode lalu belum ditetapkan (spec F4-3 §6): mulai 07.00 tanggal 29, untuk pemegang Tetapkan.
  if (unfinalized) {
    mine.push({
      key: 'performance-unfinalized', title: `${unfinalized.count} rapor periode ${unfinalized.label} belum ditetapkan`, detail: 'Buka Rapor › Tetapkan Rapor',
      href: `/performance/finalize?period=${unfinalized.periodStart}`, badge: 'fitur/tetapkan-rapor', queue: { kind: 'performance-unfinalized', oldestAt: unfinalized.periodStart },
    });
  }
  const system: AttentionCard[] = waiting.overdueAll ? [{
    key: 'overdue', title: `${waiting.overdueAll} pengajuan menunggu lebih dari ${waiting.overdueDays} hari`,
    detail: 'Belum diputuskan penyetujunya', href: '/approvals?tab=all', tone: 'danger',
    queue: { group: 'TASK', oldestAt: waiting.overdueOldestAt }, // B2 (spec F3-1 §3.2)
  }] : [];
  // Kasbon lewat batas waktu memproses (DRV-64, 130): tanda, bukan teguran; tidak ada yang ditolak otomatis.
  if (advance?.late) system.push({ key: 'advance-late', title: `${advance.late} kasbon lewat ${advance.processDays} hari belum diputuskan`, href: '/payroll/advances', tone: 'danger', badge: '/payroll/advances', queue: { kind: 'advance-waiting', top: true } });
  // Cicilan kasbon menunggu slip mingguan (spec L5 §9 butir 3): bisa dilunasi tunai atau dihapus sampai slip mingguan ada.
  if (advance?.waitingWeekly) system.push({ key: 'advance-weekly', title: `${advance.waitingWeekly} kasbon menunggu slip mingguan`, detail: 'Pindah ke dasar gaji mingguan; cicilannya belum bisa dipotong', href: '/payroll/advances?tab=berjalan', tone: 'danger', badge: 'fitur/kasbon-sesudah-diberikan' });
  // Trip belum Sampai Garasi lewat batas (LOG-31) dan pagar uji mati (LOG-104), spec L6 §4.
  for (const trip of logistics?.hanging ?? []) {
    mine.push({ key: `trip-hanging-${trip.id}`, title: `Trip ${trip.number} belum Sampai Garasi`, detail: `${trip.vehicle}, berangkat ${trip.tripDate}`, href: `/logistics/trips/${trip.id}`, tone: 'danger', badge: 'fitur/beranda-trip', queue: { kind: 'trip-hanging', oldestAt: trip.tripDate } });
  }
  // Tindak lanjut Logistik (spec LT1 §13.3 butir 6, 7): surat jalan Gagal, permintaan bensin, mobil perlu perhatian.
  if (followup?.decide) mine.push({ key: 'notes-decide', title: `${followup.decide} surat jalan perlu keputusan`, detail: 'Kiriman gagal: Kirim ulang atau Batal', href: '/logistics/delivery-notes?tab=NEEDS_DECISION', tone: 'danger', badge: 'fitur/beranda-logistik-tindak-lanjut', queue: ages.failedOld ? { kind: 'delivery-failed', oldestAt: ages.failedOldestAt } : undefined });
  // Nota berubah / dibatalkan di kasir sesudah masuk trip (spec LT1 §14.3 butir 5).
  if (kasirChanged) mine.push({ key: 'kasir-changed', title: `${kasirChanged.count} nota berubah di kasir`, detail: 'Sudah di trip: Lepas atau Tetap antar', href: kasirChanged.tripId ? `/logistics/trips/${kasirChanged.tripId}` : '/logistics/delivery-notes?tab=ON_TRIP', tone: 'danger', badge: 'fitur/nota-berubah-kasir' });
  // Antar sendiri (spec LT1 §15.3 butir 5): belum kembali lewat 23.59, Gagal belum diputuskan, tunai belum diterima laci.
  if (selfAttention?.late) mine.push({ key: 'self-late', title: `${selfAttention.late} antar sendiri belum kembali`, detail: 'Lewat 23.59 hari mulainya: Tutup atau Alihkan PJ', href: '/logistics/self-delivery/office?tab=LATE', tone: 'danger', badge: 'fitur/beranda-antar-sendiri' });
  if (selfAttention?.failed) mine.push({ key: 'self-failed', title: `${selfAttention.failed} antar sendiri Gagal perlu keputusan`, detail: 'Kirim ulang atau Batal kirim', href: '/logistics/self-delivery/office?tab=FAILED', tone: 'danger', badge: 'fitur/beranda-antar-sendiri', queue: ages.failedOld ? { kind: 'delivery-failed', oldestAt: ages.failedOldestAt } : undefined });
  if (selfAttention?.cashLate) mine.push({ key: 'self-cash-late', title: `${selfAttention.cashLate} tunai antar sendiri belum diterima lewat hari`, href: '/logistics/self-delivery/office?tab=CASH', tone: 'danger', badge: 'fitur/beranda-antar-sendiri' });
  // Siapkan Kiriman (Tahap 3, owner 11 Des 2026): tanpa tanda merah; hilang sendiri sesudah Sudah siap.
  if (prep?.waiting) {
    mine.push({
      key: 'prep-waiting', title: `${prep.waiting} nota belum disiapkan`,
      detail: `Siapkan Kiriman ${prep.branches.join(', ')}: tekan Mulai siapkan, foto nota dan barang${prep.mine ? ` · ${prep.mine} sedang Anda siapkan` : ''}`,
      href: '/logistics/load-reports', badge: 'fitur/beranda-siapkan-kiriman',
    });
  } else if (prep?.mine) {
    mine.push({
      key: 'prep-mine', title: `${prep.mine} kiriman sedang Anda siapkan`, detail: 'Lengkapi foto nota dan barang, lalu tekan Sudah siap',
      href: '/logistics/load-reports?tab=DRAFT', badge: 'fitur/beranda-siapkan-kiriman',
    });
  }
  if (selfCash) mine.push({ key: 'self-cash', title: `${selfCash} tunai antar sendiri menunggu diterima`, detail: 'Hitung, masukkan laci, lalu Sudah diterima', href: '/logistics/self-delivery', badge: 'fitur/beranda-antar-sendiri', queue: { kind: 'self-cash' } });
  if (goodsWaiting) mine.push({ key: 'returned-goods', title: `${goodsWaiting} barang kembali belum diterima`, detail: 'Tidak terkirim dan retur yang ikut pulang di truk', href: '/logistics/returned-goods', tone: 'danger', badge: '/logistics/returned-goods', queue: { kind: 'returned-goods' } });
  if (pendingNotes?.red) mine.push({ key: 'pending-notes', title: `${pendingNotes.red} surat jalan tertunda terlalu lama`, detail: `Dari ${pendingNotes.total} yang tertunda`, href: '/logistics/delivery-notes/pending', tone: 'danger', badge: 'fitur/logistics-delivery-notes-pending' });
  if (openStoreReports) mine.push({ key: 'store-reports', title: `${openStoreReports} laporan toko belum diputuskan`, detail: 'Potong nota / Retur BO / Tidak dipotong', href: '/logistics/store-reports', tone: 'danger', badge: 'fitur/potong-nota', queue: ages.reportsOld ? { kind: 'store-reports', oldestAt: ages.reportsOldestAt } : undefined });
  // Terima Uang (spec LT1 §16.1 butir 8): uang trip belum diperiksa, dan yang sudah diperiksa tapi belum masuk POS > 3 hari.
  if (moneyCheck.waiting) mine.push({ key: 'money-check', title: `${moneyCheck.waiting} uang toko belum diperiksa`, detail: moneyCheck.red ? `${moneyCheck.red} sudah lebih dari 3 hari` : 'Cocokkan uang trip per nota di Terima Uang', href: '/logistics/money-checks', tone: moneyCheck.red ? 'danger' : undefined, badge: '/logistics/money-checks' });
  if (shortHandover.open) mine.push({ key: 'short-handover', title: `${shortHandover.open} kurang serah belum ditindaklanjuti`, detail: `${rupiah(shortHandover.left)}${shortHandover.red ? ` · ${shortHandover.red} lebih dari 3 hari` : ''} · Potongan Lain, ganti tunai, atau tidak dipotong`, href: '/logistics/money-checks?tab=DIFF', tone: shortHandover.red ? 'danger' : undefined, badge: 'fitur/kurang-serah-tindak-lanjut' });
  if (moneyCheck.posRed) mine.push({ key: 'money-check-pos', title: `${moneyCheck.posRed} nota belum masuk POS`, detail: 'Sudah diperiksa lebih dari 3 hari, pelunasan di BO belum tercatat', href: '/logistics/money-checks?tab=DONE', tone: 'danger', badge: '/logistics/money-checks', queue: { kind: 'cashier-unrecorded' } });
  if (deposits.toCheck) mine.push({ key: 'deposit-check', title: `${deposits.toCheck} titipan toko menunggu diperiksa`, detail: 'Uang lebih bayar / titip saja dari driver', href: '/logistics/money-checks', badge: 'fitur/titipan-toko' });
  if (deposits.toRecord) mine.push({ key: 'deposit-record', title: `${deposits.toRecord} titipan toko belum dicatat di kasir`, detail: 'Catat Isi Deposit toko itu di Back Office', href: '/logistics/cashier-entries', badge: 'fitur/titipan-isi-deposit' });
  if (dropped.waiting) mine.push({ key: 'dropped-unrecorded', title: `${dropped.waiting} Batal kirim belum dibatalkan di kasir`, detail: dropped.red ? `${dropped.red} sudah lebih dari 3 hari` : 'Batalkan nota di Back Office, atau tandai Tidak perlu dibatalkan', href: '/logistics/cashier-entries', tone: dropped.red ? 'danger' : undefined, badge: 'fitur/kasir-followups' });
  if (unrecorded.waiting) mine.push({ key: 'note-cuts-unrecorded', title: `${unrecorded.waiting} potong nota / retur belum dicatat di kasir`, detail: unrecorded.red ? `${unrecorded.red} sudah lebih dari 3 hari` : 'Catat di kasir lalu tandai Sudah dicatat', href: '/logistics/cashier-entries', tone: unrecorded.red ? 'danger' : undefined, badge: '/logistics/cashier-entries', queue: unrecorded.red ? { kind: 'cashier-unrecorded' } : undefined });
  if (pendingStorePoints) mine.push({ key: 'store-points', title: `${pendingStorePoints} titik toko menunggu persetujuan`, detail: 'Dipasang driver dari kunjungan', href: '/logistics/stores?tab=titik', badge: 'fitur/titik-toko', queue: ages.pointsOld ? { kind: 'store-points', oldestAt: ages.pointsOldestAt } : undefined });
  if (followup?.fuel) mine.push({ key: 'fuel-wait', title: `${followup.fuel} mobil perlu isi bensin`, detail: 'Dari Laporan Pulang driver', href: '/logistics/fuel', badge: 'fitur/beranda-logistik-tindak-lanjut', queue: ages.fuelDue ? { kind: 'fuel-wait', oldestAt: ages.fuelOldestAt } : undefined });
  if (followup?.condition) mine.push({ key: 'vehicle-attention', title: `${followup.condition} mobil perlu perhatian`, detail: 'Dari Laporan Pulang driver', href: '/logistics/fuel', tone: 'danger', badge: 'fitur/beranda-logistik-tindak-lanjut', queue: { kind: 'vehicle-attention' } });
  if (tripWages?.unrated) mine.push({ key: 'trip-wage-unrated', title: `${tripWages.unrated} upah ritase belum bertarif`, detail: 'Isi tarif pasangannya; upahnya dinilai ulang otomatis', href: '/settings/trip-rates', tone: 'danger', badge: 'fitur/beranda-upah-ritase', queue: { kind: 'trip-wage-unrated' } });
  if (tripWages?.look) mine.push({ key: 'trip-wage-look', title: `${tripWages.look} upah ritase perlu dilihat`, detail: 'Ikut trip di hari yang bukan hari libur', href: '/payroll/trip-wages?tab=LOOK', badge: 'fitur/beranda-upah-ritase' });
  // Bongkaran (spec L8 §4): belum dibayar (Finance, Pemilik, GM), peserta perlu dilihat (HR), berat berubah (Pemilik, GM).
  if (unloading?.unpaid.count) mine.push({ key: 'unloading-unpaid', title: `${unloading.unpaid.count} Laporan Bongkaran belum dibayar`, detail: `${rupiah(unloading.unpaid.pay)}${unloading.unpaid.oldest ? `, paling lama sejak ${unloading.unpaid.oldest}` : ''}`, href: '/payroll/unloading', tone: 'danger', badge: 'fitur/beranda-bongkaran', queue: unloading.unpaid.oldest && unloading.unpaid.oldest < todayWib() ? { kind: 'unloading-unpaid', oldestAt: unloading.unpaid.oldest } : undefined });
  if (unloading?.look) mine.push({ key: 'unloading-look', title: `${unloading.look} peserta bongkaran perlu dilihat`, detail: 'Ikut bongkaran di hari yang tercatat izin, sakit, cuti, atau alpha', href: '/payroll/unloading/needs-review', badge: 'fitur/beranda-bongkaran' });
  if (unloading?.weights) mine.push({ key: 'unloading-weights', title: `${unloading.weights} perubahan berat per satuan perlu dilihat`, detail: 'Beda lebih dari ambang', href: '/payroll/unloading/weights?tab=CHANGED', badge: 'fitur/beranda-bongkaran' });
  if (overpayLate) mine.push({ key: 'unloading-overpay', title: `${overpayLate} lebih bayar bongkaran lewat batas`, detail: 'Putuskan: tagih tunai atau hapus', href: '/payroll/unloading?tab=OVERPAY', tone: 'danger', badge: 'fitur/bongkaran-bayar', queue: { kind: 'unloading-overpay' } });
  if (logistics?.fence) system.push({ key: 'fence-off', title: 'Pemeriksaan titik garasi sedang mati', detail: `Menyala lagi sendiri ${logistics.fence.until}`, href: '/logistics/vehicles-routes', tone: 'danger', badge: 'fitur/beranda-trip' });
  // Keberatan slip disetujui lebih dari 2 hari tanpa pembetulan (GAJ-111).
  if (objection.system) system.push({ key: 'objection-late', ...objection.system, tone: 'danger', badge: 'fitur/beranda-keberatan-slip', queue: { kind: 'objection', top: true } });

  return { mine: await routeCards(actor, mine), system: await routeCards(actor, system) };
}

/** Naik ke Pemilik/GM (spec F3-4 §2 butir 3): hanya ditanyakan untuk jenis yang dipakai kartu akun akses penuh. */
async function routeCards(actor: Actor | null, cards: AttentionCard[]): Promise<AttentionCard[]> {
  if (!actor?.fullAccess) return cards;
  const lookup = liveHolderLookup();
  const live = new Map<string, boolean>();
  await Promise.all(cards.map(async (card) => {
    const kind = card.queue ? queueKindOf(card) : null;
    if (!kind || !isQueueKind(kind)) return;
    const holders = holdersOf(kind);
    if (holders) live.set(holders.join(','), await lookup(holders));
  }));
  return routeForTop(cards, true, (holders) => live.get(holders.join(',')) ?? true);
}
