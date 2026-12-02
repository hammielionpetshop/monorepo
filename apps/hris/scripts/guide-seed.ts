import { writeFileSync } from 'node:fs';
import { checkGuideBlocks } from '../modules/guides/rules/guide-pages';
import { SEED_PAGES, type SeedAudience } from './guide-seed/pages';

/*
 * Isi awal Panduan Karyawan F3-5c (spec F3-5 §4): tulis berkas SQL satu transaksi yang memuat halaman di
 * `guide-seed/pages.ts` dalam keadaan TERSEMBUNYI, pembuat "Sistem (isi awal)" (created_by kosong).
 * Tidak menyentuh database; SQL dijalankan dengan psql di DB staging (petshop_staging), kelak produksi
 * sebagai langkah rilis yang disetujui owner.
 *
 *   tsx apps/hris/scripts/guide-seed.ts <keluaran.sql>
 *
 * Aman diulang: halaman yang judul versi 1-nya sama dan dibuat Sistem dilewati. Jabatan sasaran dicocokkan
 * lewat nama jabatan aktif (Driver/Kenek, Kepala…); hasil pencocokan dicetak sebagai NOTICE.
 */
const output = process.argv[2];
if (!output) {
  console.error('Pemakaian: guide-seed <keluaran.sql>');
  process.exit(1);
}

const AUDIENCE_SQL: Record<SeedAudience, string> = {
  all: `'{}'::integer[]`,
  trip: `coalesce((select array_agg(id order by id) from hris.positions where active and (name ilike '%driver%' or name ilike '%kenek%')), '{}')`,
  head: `coalesce((select array_agg(id order by id) from hris.positions where active and name ilike 'kepala%'), '{}')`,
};

const TAG = '$seed$';
const problems: string[] = [];
const statements = SEED_PAGES.map((page, index) => {
  const checked = checkGuideBlocks(page.blocks, () => false);
  if (checked.problem != null) problems.push(`${page.title}: ${checked.problem}`);
  if (page.title.length > 120) problems.push(`${page.title}: judul terlalu panjang`);
  const json = JSON.stringify(checked.blocks ?? []);
  if (json.includes(TAG) || page.title.includes(TAG)) problems.push(`${page.title}: berisi ${TAG}`);
  return `
  -- ${index + 1}. ${page.title.replace(/\n/g, ' ')}
  if exists (
    select 1 from hris.guide_page_versions v
    where v.version = 1 and v.created_by_account_id is null and v.title = ${TAG}${page.title}${TAG}
  ) then
    raise notice 'dilewati (sudah ada): %', ${TAG}${page.title}${TAG};
  else
    audience := ${AUDIENCE_SQL[page.audience]};
    insert into hris.guide_pages (sort_order, hidden, current_version)
      values ((select coalesce(max(sort_order), 0) + 1 from hris.guide_pages), true, 1)
      returning id into page_id;
    insert into hris.guide_page_versions (page_id, version, title, audience_position_ids, blocks, note, created_by_account_id)
      values (page_id, 1, ${TAG}${page.title}${TAG}, audience, ${TAG}${json}${TAG}::jsonb, 'Draf isi awal (F3-5c), periksa sebelum ditampilkan', null);
    raise notice 'dimuat tersembunyi #%: % (jabatan: %)', page_id, ${TAG}${page.title}${TAG}, audience;
    loaded := loaded + 1;
  end if;`;
});

if (problems.length) {
  console.error(`DITOLAK: ${problems.length} masalah, tidak ada berkas yang ditulis.`);
  for (const problem of problems) console.error(`  ${problem}`);
  process.exit(1);
}

const sql = `-- Isi awal Panduan Karyawan (F3-5c). Dibuat oleh apps/hris/scripts/guide-seed.ts; jangan disunting tangan.
begin;
do $do$
declare
  page_id integer;
  audience integer[];
  loaded integer := 0;
begin
  if (select count(*) from hris.positions where active and (name ilike '%driver%' or name ilike '%kenek%')) = 0 then
    raise notice 'PERHATIAN: tidak ada jabatan Driver/Kenek; halaman driver jadi untuk semua.';
  end if;
  if (select count(*) from hris.positions where active and name ilike 'kepala%') = 0 then
    raise notice 'PERHATIAN: tidak ada jabatan Kepala…; halaman kepala cabang jadi untuk semua.';
  end if;
${statements.join('\n')}
  raise notice 'selesai: % halaman dimuat tersembunyi', loaded;
end
$do$;
commit;
`;
writeFileSync(output, sql);
console.log(`${SEED_PAGES.length} halaman ditulis ke berkas SQL (dimuat tersembunyi saat dijalankan).`);
