import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import postgres from 'postgres'
import { can } from '../../../apps/hris/modules/access/rules/can.ts'
import { ACTIONS, ACTION_NAMES } from '../../../apps/hris/modules/access/rules/actions.ts'

// HRIS L2b: kunci jawaban hak awal (KAR-63, WAJ-06) dan pagar data di migrasi hris 0001.
const ADMIN_URL = process.env.ROLES_TEST_ADMIN_URL
const databaseName = `hris_access_test_${process.pid}_${Date.now()}`
const migrationDirectory = new URL('../../hris-db/src/migrations/', import.meta.url)
let admin
let sql

// Ditulis ulang dari tabel §5 spec karyawan-dan-akses v3, terpisah dari isi migrasi.
const EVERY_EMPLOYEE = {
  'profile.view': 'SELF', 'contact.update_own': 'SELF', 'identity_change.request': 'SELF',
  'own_account.manage': 'SELF', 'extra_rights.view': 'SELF', 'report_guide.view': 'ALL',
  'login_history.view_own': 'SELF',
  'attendance.my_schedule.view': 'SELF', 'attendance.self.check': 'SELF',
}
const HR_RIGHTS = {
  ...EVERY_EMPLOYEE,
  'profile.view': 'ALL', 'identity_change.decide': 'ALL', 'employee.list': 'ALL', 'employee.update': 'ALL',
  'placement.record': 'ALL', 'employee.activation': 'ALL', 'resignation.propose_unnotified': 'ALL',
  'field_permit.update': 'ALL', 'registration.decide': 'ALL', 'training_promotion.decide': 'ALL',
  'freelancer.manage': 'ALL', 'sessions.revoke': 'ALL', 'position_settings.propose': 'ALL', 'org.manage': 'ALL',
}
const ANSWER_KEY = {
  HR: {
    ...HR_RIGHTS, 'attendance.work_hours.view': 'ALL', 'attendance.work_hours.update': 'ALL', 'attendance.schedule.view': 'ALL',
    'attendance.schedule.update': 'ALL', 'attendance.location.view': 'ALL', 'attendance.qr.manage': 'ALL',
    'attendance.closure.view': 'ALL', 'attendance.closure.manage': 'ALL',
    'attendance.assist.view': 'ALL', 'attendance.photo.view': 'ALL', 'attendance.attempts.view': 'ALL',
    // L6 (spec L6 §5)
    'logistics.trip.view': 'ALL', 'logistics.wage.view': 'ALL', 'attendance.trip.view': 'ALL', 'attendance.trip.photo': 'ALL',
    // L7a (spec L7 §5)
    'wage.rate.view': 'ALL', 'wage.trip.view': 'ALL', 'wage.trip.review': 'ALL',
    // L8a (spec L8 §5)
    'unloading.review_day': 'ALL',
  },
  'Admin HR': {
    ...HR_RIGHTS, 'attendance.work_hours.view': 'ALL', 'attendance.schedule.view': 'ALL', 'attendance.location.view': 'ALL',
    'attendance.closure.view': 'ALL', 'attendance.assist.view': 'ALL', 'attendance.trip.view': 'ALL',
  },
  Finance: {
    ...EVERY_EMPLOYEE, 'temp_report_right.grant': 'ALL', 'extra_rights.view': 'ALL', 'attendance.closure.view': 'ALL', 'attendance.trip.view': 'ALL',
    'unloading.view': 'ALL', 'unloading.pay': 'ALL',
    // L9a (spec L9 §6)
    'advance.legacy_enter': 'ALL',
    // LT1a (spec LT1 §12)
    'logistics.delivery_note.view': 'ALL', 'logistics.store.view': 'ALL',
    // LT1b-2a (spec LT1 §13.3)
    'logistics.vehicle_followup.manage': 'ALL',
    // LT1b-3 (spec LT1 §13.5)
    'logistics.store_payment.view': 'ALL',
    // LT2b (spec LT1 §14.2)
    'logistics.note_cut.decide': 'ALL',
    // LT4a (spec LT1 §16.1)
    'logistics.money_check.do': 'ALL',
    // LT3b (spec LT1 §15.2)
    'logistics.self_delivery.view': 'ALL',
    // LT5a (spec LT1 §17.1)
    'logistics.fuel.record': 'ALL',
    // LT5b (spec LT1 §17.2)
    'logistics.report.view': 'ALL',
  },
  Marketing: {
    ...EVERY_EMPLOYEE,
    // LT1a (spec LT1 §12)
    'logistics.delivery_note.view': 'ALL', 'logistics.store.view': 'ALL', 'logistics.store.manage': 'ALL',
    // LT3a (spec LT1 §15.1)
    'logistics.load_report.view': 'ALL',
    // LT3b (spec LT1 §15.2)
    'logistics.self_delivery.view': 'ALL',
    // LT5a (spec LT1 §17.1)
    'logistics.dashboard.view': 'ALL',
    // LT5b (spec LT1 §17.2)
    'logistics.report.view': 'ALL',
  },
  'Kepala Gudang': {
    ...EVERY_EMPLOYEE, 'employee.directory': 'ALL', 'field_permit.update': 'ALL', 'freelancer.manage': 'ALL',
    'attendance.schedule.view': 'DEPARTMENT', 'attendance.schedule.update': 'DEPARTMENT', 'attendance.closure.view': 'DEPARTMENT',
    'attendance.assist.view': 'DEPARTMENT', 'attendance.photo.view': 'DEPARTMENT',
    'logistics.fleet.manage': 'ALL', 'logistics.trip.view': 'ALL', 'logistics.trip.manage': 'ALL', 'logistics.wage.view': 'ALL',
    'attendance.trip.view': 'ALL', 'attendance.trip.photo': 'ALL',
    'wage.rate.view': 'ALL',
    'unloading.view': 'ALL', 'unloading.create': 'ALL',
    // LT1a (spec LT1 §12)
    'logistics.delivery_note.view': 'ALL', 'logistics.store.view': 'ALL', 'logistics.store.manage': 'ALL',
    // LT1b-2a (spec LT1 §13.3)
    'logistics.delivery_note.decide': 'ALL', 'logistics.vehicle_followup.manage': 'ALL',
    // LT1b-2b (spec LT1 §13.4)
    'logistics.store_point.decide': 'ALL',
    // LT1b-3 (spec LT1 §13.5)
    'logistics.store_payment.view': 'ALL',
    // LT2a (spec LT1 §14.1)
    'logistics.returned_goods.receive': 'ALL',
    // LT2b (spec LT1 §14.2)
    'logistics.store_payment.correct': 'ALL',
    // LT3a (spec LT1 §15.1)
    'logistics.load_report.view': 'ALL',
    // Siapkan Kiriman (owner 11 Des 2026): Tutup tanpa foto
    'logistics.load_report.close': 'ALL',
    // LT3b, LT3c (spec LT1 §15.2, §15.3)
    'logistics.self_delivery.view': 'ALL', 'logistics.self_delivery.manage': 'ALL',
    // LT5a (spec LT1 §17.1)
    'logistics.dashboard.view': 'ALL', 'logistics.outside_point.review': 'ALL',
    // LT5b (spec LT1 §17.2)
    'logistics.report.view': 'ALL',
  },
  Driver: EVERY_EMPLOYEE,
  Kenek: EVERY_EMPLOYEE,
  'Kepala Toko': {
    ...EVERY_EMPLOYEE, 'attendance.schedule.view': 'BRANCH', 'attendance.schedule.update': 'BRANCH', 'attendance.closure.view': 'BRANCH',
    'attendance.assist.view': 'BRANCH', 'attendance.photo.view': 'BRANCH',
    // LT3a (spec LT1 §15.1)
    'logistics.load_report.create': 'BRANCH', 'logistics.load_report.view': 'BRANCH', 'logistics.load_report.close': 'BRANCH',
    // LT3b, LT3c (spec LT1 §15.2, §15.3)
    'logistics.self_delivery.run': 'BRANCH', 'logistics.self_delivery.cash_receive': 'BRANCH', 'logistics.self_delivery.view': 'BRANCH',
    'logistics.self_delivery.manage': 'BRANCH',
  },
  Kasir: { ...EVERY_EMPLOYEE, 'logistics.load_report.create': 'BRANCH', 'logistics.self_delivery.run': 'BRANCH', 'logistics.self_delivery.cash_receive': 'BRANCH' },
  Pramuniaga: { ...EVERY_EMPLOYEE, 'logistics.load_report.create': 'BRANCH', 'logistics.self_delivery.run': 'BRANCH' },
  Groomer: EVERY_EMPLOYEE,
  'Belum ditentukan': EVERY_EMPLOYEE,
}
// Hak dari fitur sesudah kunci jawaban di atas (migrasi hris 0010–0075), ditulis ulang per jabatan dari migrasinya.
// Keputusan owner 2026-12-02: Pemilik & GM tetap berhak penuh; jabatan lain mengikuti aturan yang sudah dibangun.
const LATER_GRANTS = {
  'Admin HR': {
    // 0076_onboarding
    'onboarding.correct': 'ALL',
    // 0010_review
    'attendance.correction.view': 'ALL', 'attendance.my_recap.view': 'SELF', 'attendance.recap.view': 'ALL', 'attendance.review.view': 'ALL',
    // 0012_days_off
    'attendance.dayoff.view': 'ALL',
    // 0014_clarification
    'clarification.team.view': 'ALL',
    // 0015_overtime
    'overtime.team.view': 'ALL',
    // 0022_l4e1_payslip
    'payslip.view_periods': 'ALL',
    // 0029_l5a_advances
    'advance.fill_for': 'ALL', 'advance.view': 'ALL',
    // 0059_f3_2_announcements
    'announcement.view': 'ALL',
    // 0060_f3_3a_rule_board
    'announcement.rule.draft': 'ALL',
    // 0064_f3_5b_guide_pages
    'guide.manage': 'ALL',
    // 0065_f4_1a_tasks
    'task.manage': 'ALL', 'task.progress.view': 'ALL', 'task.self.report': 'SELF', 'task.title.manage': 'ALL',
    // 0067_f4_2a_racks
    'rack.manage': 'ALL', 'rack.view': 'ALL',
    // 0069_f4_3a_report_estimate
    'performance.self.view': 'SELF',
    // 0073_f4_5a_promo_reports
    'promo.report': 'SELF',
    // 0075_f4_6_meeting_notes
    'meeting.read': 'SELF',
  },
  'Belum ditentukan': {
    // 0010_review
    'attendance.my_recap.view': 'SELF',
    // 0065_f4_1a_tasks
    'task.self.report': 'SELF',
    // 0069_f4_3a_report_estimate
    'performance.self.view': 'SELF',
    // 0073_f4_5a_promo_reports
    'promo.report': 'SELF',
    // 0075_f4_6_meeting_notes
    'meeting.read': 'SELF',
  },
  Driver: {
    // 0010_review
    'attendance.my_recap.view': 'SELF',
    // 0065_f4_1a_tasks
    'task.self.report': 'SELF',
    // 0069_f4_3a_report_estimate
    'performance.self.view': 'SELF',
    // 0073_f4_5a_promo_reports
    'promo.report': 'SELF',
    // 0075_f4_6_meeting_notes
    'meeting.read': 'SELF',
  },
  Finance: {
    // 0010_review
    'attendance.correction.view': 'ALL', 'attendance.my_recap.view': 'SELF', 'attendance.recap.view': 'ALL',
    // 0018_l4c1_losses
    'cash_shortage.record': 'ALL', 'cash_shortage.view': 'ALL',
    // 0020_l4d1_bonus
    'bonus.view_totals': 'ALL',
    // 0021_l4d2_funds
    'fund.view': 'ALL',
    // 0022_l4e1_payslip
    'payslip.view_periods': 'ALL',
    // 0024_l4f1_pay
    'pay_schedule.view': 'ALL', 'transfer_list.view': 'ALL',
    // 0025_l4f2_off_slip
    'payroll_summary.view': 'ALL',
    // 0029_l5a_advances
    'advance.hand_over': 'ALL', 'advance.review': 'ALL', 'advance.view': 'ALL',
    // 0030_l5b_advances
    'advance.repay': 'ALL',
    // 0055_a2_return_pickup
    'logistics.return_pickup.manage': 'ALL',
    // 0057_f2_5b_vehicle_rental
    'logistics.vehicle_rental.pay': 'ALL', 'logistics.vehicle_rental.view': 'ALL',
    // 0075_f4_6_meeting_notes
    'meeting.read': 'SELF',
    // 0086_weekly_pay_payments (bayar uang mingguan, keputusan owner 5 Des 2026)
    'weekly_pay.pay': 'ALL',
  },
  Groomer: {
    // 0010_review
    'attendance.my_recap.view': 'SELF',
    // 0065_f4_1a_tasks
    'task.self.report': 'SELF',
    // 0069_f4_3a_report_estimate
    'performance.self.view': 'SELF',
    // 0073_f4_5a_promo_reports
    'promo.report': 'SELF',
    // 0075_f4_6_meeting_notes
    'meeting.read': 'SELF',
  },
  HR: {
    // 0076_onboarding
    'onboarding.correct': 'ALL',
    // 0010_review
    'attendance.correction.create': 'ALL', 'attendance.correction.view': 'ALL', 'attendance.my_recap.view': 'SELF', 'attendance.recap.view': 'ALL', 'attendance.review.decide': 'ALL', 'attendance.review.view': 'ALL',
    // 0011_end_of_day
    'attendance.handover.view': 'ALL', 'relocation.decide': 'ALL',
    // 0012_days_off
    'attendance.dayoff.change': 'ALL', 'attendance.dayoff.request_work': 'ALL', 'attendance.dayoff.revoke': 'ALL', 'attendance.dayoff.view': 'ALL',
    // 0013_absence
    'absence.adjust_leave': 'ALL', 'absence.decide': 'ALL', 'absence.submit_for': 'ALL',
    // 0014_clarification
    'clarification.decide': 'ALL', 'clarification.streak.seen': 'ALL', 'clarification.team.view': 'ALL',
    // 0015_overtime
    'overtime.decide': 'ALL', 'overtime.team.view': 'ALL',
    // 0016_salary_components
    'salary.propose': 'ALL', 'salary.view': 'ALL',
    // 0018_l4c1_losses
    'cash_shortage.record': 'ALL', 'cash_shortage.review': 'ALL', 'cash_shortage.view': 'ALL', 'inventory_loss.record': 'ALL', 'inventory_loss.view': 'ALL',
    // 0019_l4c2_other_deductions
    'other_deduction.propose': 'ALL', 'other_deduction.view': 'ALL',
    // 0020_l4d1_bonus
    'bonus.approve': 'ALL', 'bonus.sync': 'ALL', 'bonus.view': 'ALL',
    // 0021_l4d2_funds
    'bonus.record_free': 'ALL', 'fund.view': 'ALL',
    // 0022_l4e1_payslip
    'payslip.close': 'ALL', 'payslip.view': 'ALL',
    // 0023_l4e2_reopen
    'payslip.request_reopen': 'ALL', 'receivable.view': 'ALL',
    // 0025_l4f2_off_slip
    'payroll_summary.view': 'ALL',
    // 0027_l4g2_objection
    'payslip_objection.decide': 'ALL',
    // 0028_l4g3_former_totals
    'payroll_totals.view': 'ALL',
    // 0029_l5a_advances
    'advance.fill_for': 'ALL', 'advance.view': 'ALL',
    // 0035_l7c_driver_fines
    'fine.view': 'ALL',
    // 0059_f3_2_announcements
    'announcement.emergency.send': 'ALL', 'announcement.view': 'ALL',
    // 0060_f3_3a_rule_board
    'announcement.rule.draft': 'ALL', 'announcement.rule.publish': 'ALL',
    // 0064_f3_5b_guide_pages
    'guide.manage': 'ALL',
    // 0065_f4_1a_tasks
    'task.in_report.mark': 'ALL', 'task.manage': 'ALL', 'task.progress.view': 'ALL', 'task.self.report': 'SELF', 'task.title.manage': 'ALL',
    // 0066_f4_1b_once_tasks
    'task.final.review': 'ALL',
    // 0067_f4_2a_racks
    'rack.manage': 'ALL', 'rack.view': 'ALL',
    // 0068_f4_2b_report_guard
    'task.flag.review': 'ALL', 'task.invalid.set': 'ALL',
    // 0069_f4_3a_report_estimate
    'performance.criteria.manage': 'ALL', 'performance.report.view': 'ALL', 'performance.self.view': 'SELF',
    // 0070_f4_3b_report_finalize
    'performance.finalize': 'ALL',
    // 0071_f4_4a_measured_bonus_rules
    'measured_bonus.view': 'ALL',
    // 0073_f4_5a_promo_reports
    'promo.manage': 'ALL', 'promo.report': 'SELF', 'promo.review': 'ALL',
    // 0075_f4_6_meeting_notes
    'meeting.manage': 'ALL', 'meeting.read': 'SELF',
    // 0080_product_guards (Penjaga Produk SO-1)
    'product_guard.manage': 'ALL', 'product_guard.view': 'ALL',
  },
  Kasir: {
    // 0010_review
    'attendance.my_recap.view': 'SELF',
    // 0065_f4_1a_tasks
    'task.self.report': 'SELF',
    // 0069_f4_3a_report_estimate
    'performance.self.view': 'SELF',
    // 0073_f4_5a_promo_reports
    'promo.report': 'SELF',
    // 0075_f4_6_meeting_notes
    'meeting.read': 'SELF',
  },
  Kenek: {
    // 0010_review
    'attendance.my_recap.view': 'SELF',
    // 0065_f4_1a_tasks
    'task.self.report': 'SELF',
    // 0069_f4_3a_report_estimate
    'performance.self.view': 'SELF',
    // 0073_f4_5a_promo_reports
    'promo.report': 'SELF',
    // 0075_f4_6_meeting_notes
    'meeting.read': 'SELF',
  },
  'Kepala Gudang': {
    // 0010_review
    'attendance.my_recap.view': 'SELF', 'attendance.recap.view': 'DEPARTMENT', 'attendance.review.view': 'DEPARTMENT',
    // 0011_end_of_day
    'attendance.handover.view': 'DEPARTMENT',
    // 0012_days_off
    'attendance.dayoff.change': 'DEPARTMENT', 'attendance.dayoff.request_work': 'DEPARTMENT', 'attendance.dayoff.view': 'DEPARTMENT',
    // 0014_clarification
    'clarification.team.view': 'DEPARTMENT',
    // 0015_overtime
    'overtime.team.view': 'DEPARTMENT',
    // 0035_l7c_driver_fines
    'fine.propose': 'ALL',
    // 0055_a2_return_pickup
    'logistics.return_pickup.manage': 'ALL',
    // 0057_f2_5b_vehicle_rental
    'logistics.vehicle_rental.view': 'ALL',
    // 0065_f4_1a_tasks
    'task.manage': 'BRANCH', 'task.progress.view': 'BRANCH', 'task.self.report': 'SELF',
    // 0066_f4_1b_once_tasks
    'task.final.review': 'BRANCH',
    // 0067_f4_2a_racks
    'rack.view': 'BRANCH',
    // 0068_f4_2b_report_guard
    'task.flag.review': 'BRANCH',
    // 0069_f4_3a_report_estimate
    'performance.report.view': 'BRANCH', 'performance.self.view': 'SELF',
    // 0073_f4_5a_promo_reports
    'promo.report': 'SELF', 'promo.view': 'BRANCH',
    // 0075_f4_6_meeting_notes
    'meeting.read': 'SELF',
    // 0080_product_guards (Penjaga Produk SO-1)
    'product_guard.view': 'BRANCH',
  },
  'Kepala Toko': {
    // 0010_review
    'attendance.my_recap.view': 'SELF', 'attendance.recap.view': 'BRANCH', 'attendance.review.view': 'BRANCH',
    // 0011_end_of_day
    'attendance.handover.view': 'BRANCH',
    // 0012_days_off
    'attendance.dayoff.change': 'BRANCH', 'attendance.dayoff.request_work': 'BRANCH', 'attendance.dayoff.view': 'BRANCH',
    // 0014_clarification
    'clarification.team.view': 'BRANCH',
    // 0015_overtime
    'overtime.team.view': 'BRANCH',
    // 0065_f4_1a_tasks
    'task.manage': 'BRANCH', 'task.progress.view': 'BRANCH', 'task.self.report': 'SELF',
    // 0066_f4_1b_once_tasks
    'task.final.review': 'BRANCH',
    // 0067_f4_2a_racks
    'rack.view': 'BRANCH',
    // 0068_f4_2b_report_guard
    'task.flag.review': 'BRANCH',
    // 0069_f4_3a_report_estimate
    'performance.report.view': 'BRANCH', 'performance.self.view': 'SELF',
    // 0073_f4_5a_promo_reports
    'promo.report': 'SELF', 'promo.view': 'BRANCH',
    // 0075_f4_6_meeting_notes
    'meeting.read': 'SELF',
    // 0080_product_guards (Penjaga Produk SO-1)
    'product_guard.view': 'BRANCH',
  },
  Marketing: {
    // 0010_review
    'attendance.my_recap.view': 'SELF',
    // 0055_a2_return_pickup
    'logistics.return_pickup.manage': 'ALL',
    // 0065_f4_1a_tasks
    'task.self.report': 'SELF',
    // 0069_f4_3a_report_estimate
    'performance.self.view': 'SELF',
    // 0073_f4_5a_promo_reports
    'promo.report': 'SELF',
    // 0075_f4_6_meeting_notes
    'meeting.read': 'SELF',
  },
  Pramuniaga: {
    // 0010_review
    'attendance.my_recap.view': 'SELF',
    // 0065_f4_1a_tasks
    'task.self.report': 'SELF',
    // 0069_f4_3a_report_estimate
    'performance.self.view': 'SELF',
    // 0073_f4_5a_promo_reports
    'promo.report': 'SELF',
    // 0075_f4_6_meeting_notes
    'meeting.read': 'SELF',
  },
}
for (const [position, grants] of Object.entries(LATER_GRANTS)) ANSWER_KEY[position] = { ...ANSWER_KEY[position], ...grants }
const FULL_ACCESS = ['Pemilik', 'GM']
const HIGH_RIGHTS = ['Pemilik', 'GM', 'HR', 'Finance']

const ME = 10
const TARGETS = {
  self: { personId: ME, branchId: 1, departmentId: 1 },
  sameBranch: { personId: 11, branchId: 1, departmentId: 1 },
  otherBranch: { personId: 12, branchId: 2, departmentId: 2 },
}

function expected(positionName, action, targetKind) {
  const definition = ACTIONS[action]
  if (definition.selfForbidden && targetKind === 'self') return false
  if (FULL_ACCESS.includes(positionName)) return true
  const scope = ANSWER_KEY[positionName][action]
  if (!scope || definition.ownerOnly) return false
  if (scope === 'BRANCH' || scope === 'DEPARTMENT') return targetKind !== 'otherBranch'
  return scope === 'ALL' || targetKind === 'self'
}

function migrationStatements(file) {
  return readFileSync(new URL(file, migrationDirectory), 'utf8').split('--> statement-breakpoint')
}

async function actorFor(position) {
  const grants = await sql`select action, scope from hris.position_grants where position_id = ${position.id}`
  return {
    accountId: 1, personId: ME, positionId: position.id, fullAccess: position.full_access,
    highRights: position.high_rights, branchId: 1, departmentId: 1,
    grants: new Map(grants.map((g) => [g.action, g.scope])),
  }
}

async function rejects(statement) {
  await expect(sql.begin((tx) => tx.unsafe(statement))).rejects.toThrow()
}

describe.skipIf(!ADMIN_URL)('HRIS L2b: hak akses, cabang, jabatan', () => {
  beforeAll(async () => {
    const adminUrl = new URL(ADMIN_URL)
    adminUrl.pathname = '/postgres'
    admin = postgres(adminUrl.toString(), { max: 1, onnotice: () => {} })
    await admin.unsafe(`create database "${databaseName}"`)
    const url = new URL(ADMIN_URL)
    url.pathname = `/${databaseName}`
    sql = postgres(url.toString(), { max: 2, onnotice: () => {} })
    // Sumber minimal untuk view cabang kasir; aliran petshop sungguhan berjalan lebih dulu saat deploy.
    await sql`create schema petshop`
    await sql`create table petshop.branches (id serial primary key, code varchar(20) not null, name varchar(100) not null, is_active boolean not null default true)`
    await sql.unsafe(readFileSync(new URL('../../hris-db/test-stubs/petshop-pos.sql', import.meta.url), 'utf8'))
    await sql`insert into petshop.branches (code, name) values ('TOKO-PUSAT', 'Toko Pusat'), ('GUDANG', 'Gudang')`
    for (const file of readdirSync(migrationDirectory).filter((f) => f.endsWith('.sql')).sort()) {
      await sql.unsafe(readFileSync(new URL(file, migrationDirectory), 'utf8')).simple()
    }
  })

  afterAll(async () => {
    await sql?.end()
    await admin?.unsafe(`drop database if exists "${databaseName}" with (force)`)
    await admin?.end()
  })

  it('jabatan dan departemen awal sesuai H7/H7a', async () => {
    const rows = await sql`select p.name, d.name as department, p.high_rights, p.full_access
      from hris.positions p join hris.departments d on d.id = p.department_id order by p.id`
    expect(rows.map((r) => r.name).sort()).toEqual([...FULL_ACCESS, ...Object.keys(ANSWER_KEY)].sort())
    for (const row of rows) {
      expect(row.full_access).toBe(FULL_ACCESS.includes(row.name))
      expect(row.high_rights).toBe(HIGH_RIGHTS.includes(row.name))
    }
    expect(new Set(rows.map((r) => r.department))).toEqual(new Set(['Office', 'Team Gudang', 'Team Toko']))
  })

  it('baris hak awal persis sama dengan kunci jawaban, dan hanya memakai tindakan yang terdaftar', async () => {
    const rows = await sql`select p.name, g.action, g.scope from hris.position_grants g
      join hris.positions p on p.id = g.position_id`
    const actual = {}
    for (const row of rows) {
      expect(ACTION_NAMES).toContain(row.action)
      actual[row.name] = { ...actual[row.name], [row.action]: row.scope }
    }
    expect(actual).toEqual(ANSWER_KEY)
  })

  it('setiap tindakan dicoba sebagai tiap jabatan pada data sendiri, cabang sama, dan cabang lain', async () => {
    const positions = await sql`select id, name, full_access, high_rights from hris.positions`
    const mismatches = []
    for (const position of positions) {
      const actor = await actorFor(position)
      for (const action of ACTION_NAMES) {
        for (const [kind, target] of Object.entries(TARGETS)) {
          const result = can(actor, action, target)
          if (result !== expected(position.name, action, kind)) mismatches.push(`${position.name} ${action} ${kind}: ${result}`)
        }
      }
    }
    expect(mismatches).toEqual([])
  })

  it('percobaan tetap: menaikkan hak sendiri dan tindakan Pemilik ditolak untuk jabatan lain', async () => {
    const [hr] = await sql`select id, name, full_access, high_rights from hris.positions where name = 'HR'`
    const actor = await actorFor(hr)
    expect(can(actor, 'position.grants.update')).toBe(false)
    expect(can(actor, 'position.high_rights.update')).toBe(false)
    expect(can(actor, 'placement.record', TARGETS.self)).toBe(false)
    expect(can(actor, 'employee.activation', TARGETS.self)).toBe(false)
    expect(can(null, 'profile.view', TARGETS.self)).toBe(false)
  })

  it('data awal idempoten: dijalankan ulang tidak menggandakan atau mengubah', async () => {
    const before = await sql`select position_id, action, scope from hris.position_grants order by 1, 2`
    const seed = migrationStatements('0001_access.sql').filter((s) => s.replace(/^\s*--.*$/gm, '').trim().startsWith('INSERT'))
    expect(seed.length).toBeGreaterThanOrEqual(4)
    for (const statement of seed) await sql.unsafe(statement)
    expect(await sql`select position_id, action, scope from hris.position_grants order by 1, 2`).toEqual(before)
    expect((await sql`select count(*)::int as n from hris.positions`)[0].n).toBe(14)
  })

  it('jabatan berhak penuh tidak bisa diberi baris hak, dan jabatan berhak tidak bisa dijadikan berhak penuh', async () => {
    await rejects(`insert into hris.position_grants (position_id, action, scope)
      select id, 'employee.list', 'ALL' from hris.positions where name = 'GM'`)
    await rejects(`update hris.positions set full_access = true, high_rights = true where name = 'Kasir'`)
    await rejects(`update hris.positions set high_rights = false where name = 'Pemilik'`)
  })

  it('jejak perubahan hanya tambah; cabang/departemen/jabatan tidak bisa dihapus', async () => {
    await sql`insert into hris.audit_events (actor_account_id, entity, entity_id, action) values (1, 'position_grant', 1, 'update')`
    await rejects(`update hris.audit_events set action = 'x'`)
    await rejects(`delete from hris.audit_events`)
    await rejects(`truncate hris.audit_events`)
    await rejects(`delete from hris.positions where name = 'Kasir'`)
    await rejects(`delete from hris.departments where name = 'Office'`)
    await sql`insert into hris.branches (name) values ('Cabang Uji Hapus')`
    await rejects(`delete from hris.branches where name = 'Cabang Uji Hapus'`)
  })

  it('nama unik tanpa beda huruf, titik lokasi berpasangan, dan view cabang kasir terbaca', async () => {
    await rejects(`insert into hris.departments (name) values ('office')`)
    await rejects(`insert into hris.positions (name, department_id) select 'kasir', id from hris.departments limit 1`)
    await rejects(`insert into hris.branches (name, latitude) values ('Cabang Setengah Titik', -6.2)`)
    const kasir = await sql`select code, name from hris.kasir_branches order by id`
    expect(kasir.map((k) => k.code)).toEqual(['TOKO-PUSAT', 'GUDANG'])
    await sql`insert into hris.branches (name, kasir_branch_id) values ('Toko Pusat', 1)`
    await rejects(`insert into hris.branches (name, kasir_branch_id) values ('Toko Pusat Kedua', 1)`)
  })
})
