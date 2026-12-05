/**
 * Pagar batas modul HRIS yang tidak bisa ditulis sebagai pola ESLint (spec L0 §4).
 *
 *   node scripts/check-module-boundaries.mjs [folder-modules]
 *
 * Untuk tiap berkas di `apps/hris/modules/<m>/**`:
 *   1. impor relatif tidak boleh keluar dari folder `<m>`
 *   2. `@petshop/hris-db` (root, berisi semua tabel) dilarang
 *   3. `@petshop/hris-db/schema/<x>` hanya boleh untuk x = <m> atau `shared`
 *   4. `@petshop/logistics` (tabel schema logistics) hanya boleh di modul `logistics` (spec L6 §5, PRD 08 §2);
 *      modul lain membaca trip/ritase lewat fungsi view di `@/modules/logistics`
 *
 * Pagar sisanya (impor `@/modules/<x>/...` & `@petshop/db`) ada di eslint.config.mjs apps/hris.
 */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { join, dirname, resolve, relative, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DEFAULT_MODULES_DIR = join(ROOT, 'apps', 'hris', 'modules')
const SCHEMA_PREFIX = '@petshop/hris-db/schema/'

const IMPORT_PATTERN =
  /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|import\s+['"]([^'"]+)['"]/g

function listSourceFiles(dir) {
  const files = []
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) files.push(...listSourceFiles(path))
    else if (/\.(ts|tsx|mts|js|mjs)$/.test(name)) files.push(path)
  }
  return files
}

export function findViolations(modulesDir) {
  const violations = []
  if (!existsSync(modulesDir)) return violations
  for (const moduleName of readdirSync(modulesDir)) {
    const moduleDir = join(modulesDir, moduleName)
    if (!statSync(moduleDir).isDirectory()) continue
    for (const file of listSourceFiles(moduleDir)) {
      const content = readFileSync(file, 'utf8')
      const location = relative(modulesDir, file).split(sep).join('/')
      for (const match of content.matchAll(IMPORT_PATTERN)) {
        const specifier = match[1] ?? match[2] ?? match[3]
        if (specifier.startsWith('.')) {
          const target = relative(moduleDir, resolve(dirname(file), specifier))
          if (target.startsWith('..')) {
            violations.push(`${location}: impor relatif "${specifier}" keluar dari modul "${moduleName}"`)
          }
        } else if (specifier.startsWith('@petshop/logistics') && moduleName !== 'logistics') {
          violations.push(`${location}: tabel logistics hanya untuk modul "logistics" — baca lewat @/modules/logistics`)
        } else if (specifier === '@petshop/hris-db') {
          violations.push(`${location}: "@petshop/hris-db" berisi semua tabel — impor ${SCHEMA_PREFIX}${moduleName}`)
        } else if (specifier.startsWith(SCHEMA_PREFIX)) {
          const owner = specifier.slice(SCHEMA_PREFIX.length)
          if (owner !== moduleName && owner !== 'shared') {
            violations.push(
              `${location}: tabel modul "${owner}" tidak boleh diakses modul "${moduleName}" — minta lewat @/modules/${owner}`,
            )
          }
        }
      }
    }
  }
  return violations
}

// PR tim dev (keputusan owner 2026-12-02, rilis HRIS 1.0.0): pelanggaran lama ini sudah ada di dev_hris sebelum CI
// pertama kali dijalankan untuk HRIS, semuanya di kode gaji/kasbon/potongan/tugas. Dirapikan bertahap lewat pintu
// @/modules/<x> dengan uji ulang di staging, lalu barisnya DIHAPUS dari sini. Pelanggaran BARU tetap menggagalkan lint.
const KNOWN_DEBT = new Set([
  'advances/server/data.ts: tabel modul "payroll" tidak boleh diakses modul "advances" — minta lewat @/modules/payroll',
  'advances/server/data.ts: tabel modul "requests" tidak boleh diakses modul "advances" — minta lewat @/modules/requests',
  'advances/server/jobs.ts: tabel modul "requests" tidak boleh diakses modul "advances" — minta lewat @/modules/requests',
  'advances/server/requests.ts: tabel modul "requests" tidak boleh diakses modul "advances" — minta lewat @/modules/requests',
  'advances/server/screens.ts: tabel modul "payroll" tidak boleh diakses modul "advances" — minta lewat @/modules/payroll',
  'advances/server/screens.ts: tabel modul "requests" tidak boleh diakses modul "advances" — minta lewat @/modules/requests',
  'advances/server/slip.ts: tabel modul "payroll" tidak boleh diakses modul "advances" — minta lewat @/modules/payroll',
  'attendance/server/pay-facts.ts: tabel modul "requests" tidak boleh diakses modul "attendance" — minta lewat @/modules/requests',
  'logistics/server/short-handovers.ts: tabel modul "payroll" tidak boleh diakses modul "logistics" — minta lewat @/modules/payroll',
  'payroll/server/bonus.ts: tabel modul "employees" tidak boleh diakses modul "payroll" — minta lewat @/modules/employees',
  'payroll/server/cash-shortages.ts: tabel modul "employees" tidak boleh diakses modul "payroll" — minta lewat @/modules/employees',
  'payroll/server/deduction-data.ts: tabel modul "attendance" tidak boleh diakses modul "payroll" — minta lewat @/modules/attendance',
  'payroll/server/deduction-data.ts: tabel modul "employees" tidak boleh diakses modul "payroll" — minta lewat @/modules/employees',
  'payroll/server/payslip-reopen.ts: tabel modul "requests" tidak boleh diakses modul "payroll" — minta lewat @/modules/requests',
  'payroll/server/slip-objection.ts: tabel modul "attendance" tidak boleh diakses modul "payroll" — minta lewat @/modules/attendance',
  'payroll/server/slip-objection.ts: tabel modul "requests" tidak boleh diakses modul "payroll" — minta lewat @/modules/requests',
  'performance/server/compute.ts: tabel modul "access" tidak boleh diakses modul "performance" — minta lewat @/modules/access',
  'tasks/server/guard.ts: tabel modul "access" tidak boleh diakses modul "tasks" — minta lewat @/modules/access',
  'tasks/server/report-marks.ts: tabel modul "performance" tidak boleh diakses modul "tasks" — minta lewat @/modules/performance',
])

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2] ? resolve(process.argv[2]) : DEFAULT_MODULES_DIR
  const found = findViolations(dir)
  const violations = found.filter((violation) => !KNOWN_DEBT.has(violation))
  const debt = found.length - violations.length
  if (debt > 0) console.log(`  ${debt} pelanggaran lama tercatat sebagai PR tim (KNOWN_DEBT) — rapikan bertahap.`)
  if (violations.length > 0) {
    console.error(`\n  Pelanggaran batas modul (${violations.length}):`)
    for (const violation of violations) console.error(`  x ${violation}`)
    console.error('\n  Lihat apps/hris/modules/README.md.\n')
    process.exit(1)
  }
  console.log('Batas modul HRIS rapi.')
}
