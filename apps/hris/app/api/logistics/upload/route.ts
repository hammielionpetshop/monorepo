import { NextResponse, after } from 'next/server';
import { checkMutation, currentHrisSession } from '@/lib/auth';
import { actorForSession } from '@/lib/authz';
import {
  addVisitReport, arriveTrip, processReturnPickup, unreadBlock, closeByOffice, correctPayment, departTrip, finishPickup, finishShopping, headHome, processVisit, proposeFromVisit, receiveGoods, reportDepartures, sendEndReport,
} from '@/modules/logistics';
import { valueTripWagesAfter } from '@/lib/trip-wage-sync';

export const dynamic = 'force-dynamic';

const positive = (value: FormDataEntryValue | null) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
};
const coord = (value: FormDataEntryValue | null) => (value == null || value === '' ? null : Number(value));
const text = (value: FormDataEntryValue | null | undefined, max: number) => (typeof value === 'string' ? value.slice(0, max) : null);
/** Rincian barang dikirim sebagai JSON di field `items` (spec LT1 §14.1 butir 2): `ref` = barang dari nota (Logistik Tahap 4). */
const itemsOf = (value: FormDataEntryValue | null) => {
  if (typeof value !== 'string' || value.length > 20_000) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.slice(0, 80).map((i) => ({ ref: text(i?.ref, 20), name: text(i?.name, 200), quantity: text(String(i?.quantity ?? ''), 20), unit: text(i?.unit, 40) })) : null;
  } catch {
    return null;
  }
};
const OFFICE_ACTIONS = new Set(['office_close', 'receive_goods', 'correct_payment', 'end_report']);
const OUTCOMES = { deliver_visit: 'DELIVERED', tomorrow_visit: 'TOMORROW', fail_visit: 'FAILED' } as const;

// Aksi trip berfoto (spec L6 §3.3, 3.4, 3.6; LT1 §3.5, §13.3): Berangkat (foto awak), Belanja selesai (foto nota), Ambil barang di cabang
// asal (foto barang diterima driver), kunjungan Terkirim / Kirim Besok / Gagal, Menuju Garasi (foto bak kosong), Sampai Garasi
// (foto amper bensin), Laporan Pulang trip (foto mobil boleh), Tutup atas nama driver (foto bukti), titik toko dari kunjungan
// (foto depan toko, LT1 §13.4), cara bayar + foto bukti transfer saat Terkirim dan laporan kunjungan (LT1 §13.5).
// Jam = jam server saat permintaan ini diterima.
export async function POST(req: Request) {
  const rejected = await checkMutation(req);
  if (rejected) return NextResponse.json({ error: rejected }, { status: 403 });
  const session = await currentHrisSession();
  if (!session.ok) return NextResponse.json({ error: session.error, code: session.code }, { status: 401 });
  const form = await req.formData().catch(() => null);
  const action = form?.get('action');
  const tripId = positive(form?.get('tripId') ?? null);
  const photoValue = form?.get('photo');
  const photo = photoValue instanceof File ? photoValue : null;
  // Banyak foto (Perbaikan Logistik Tahap 3): field `photo` boleh berulang; dibatasi di service (kunjungan 10, barang belanja 5).
  const photos = (form?.getAll('photo') ?? []).filter((v): v is File => v instanceof File).slice(0, 11);
  if (!form || !tripId) return NextResponse.json({ error: 'Data tidak valid.' }, { status: 400 });
  const actor = await actorForSession(session.accountId, session.localUserId);

  // Langkah awak terkunci selama ada pesan kantor yang belum dibaca (Perbaikan Logistik Tahap 5). Tindakan kantor tidak dikunci.
  if (typeof action === 'string' && !OFFICE_ACTIONS.has(action)) {
    const blocked = await unreadBlock(actor, tripId);
    if (blocked) return NextResponse.json({ error: blocked.error, code: 'UNREAD_MESSAGE' }, { status: blocked.status });
  }

  const point = { latitude: coord(form?.get('latitude') ?? null), longitude: coord(form?.get('longitude') ?? null), accuracy: coord(form?.get('accuracy') ?? null) };
  const result = await (async () => {
    if (typeof action === 'string' && action in OUTCOMES) {
      const visitId = positive(form.get('visitId'));
      if (!visitId) return { ok: false as const, status: 400 as const, error: 'Data tidak valid.' };
      const proofValue = form.get('proof');
      return processVisit(actor, tripId, visitId, {
        outcome: OUTCOMES[action as keyof typeof OUTCOMES], reasonCode: text(form.get('reasonCode'), 40), note: text(form.get('note'), 300), point,
        payment: {
          method: text(form.get('payMethod'), 20), partialAmount: coord(form.get('partialAmount')), promiseDate: text(form.get('promiseDate'), 10),
          depositAmount: coord(form.get('depositAmount')),
        },
      }, photos, proofValue instanceof File ? proofValue : null);
    }
    if (action === 'store_point') {
      const visitId = positive(form.get('visitId'));
      const kind = form.get('kind');
      if (!visitId || (kind !== 'NEW' && kind !== 'CORRECTION')) return { ok: false as const, status: 400 as const, error: 'Data tidak valid.' };
      return proposeFromVisit(actor, tripId, visitId, { kind, reason: text(form.get('reason'), 400), point }, photo);
    }
    // Koreksi cara bayar salah tekan (spec LT1 §14.2 butir 4): awak selama trip berjalan, sesudahnya kantor. Foto = bukti transfer baru.
    if (action === 'correct_payment') {
      const visitId = positive(form.get('visitId'));
      if (!visitId) return { ok: false as const, status: 400 as const, error: 'Data tidak valid.' };
      return correctPayment(actor, visitId, {
        method: text(form.get('payMethod'), 20), partialAmount: coord(form.get('partialAmount')), promiseDate: text(form.get('promiseDate'), 10),
        reason: text(form.get('reason'), 500),
      }, photo);
    }
    if (action === 'visit_report') {
      const visitId = positive(form.get('visitId'));
      if (!visitId) return { ok: false as const, status: 400 as const, error: 'Data tidak valid.' };
      return addVisitReport(actor, tripId, visitId, {
        kind: text(form.get('kind'), 20), note: text(form.get('note'), 400), items: itemsOf(form.get('items')), ownerBranchId: positive(form.get('ownerBranchId')),
      }, photo);
    }
    // Terima barang kembali (spec LT1 §14.1 butir 1). tripId = trip pembawanya; sumber = surat jalan / laporan retur.
    if (action === 'receive_goods') {
      const sourceId = positive(form.get('sourceId'));
      const kind = form.get('sourceKind');
      if (!sourceId || (kind !== 'NOTE' && kind !== 'RETURN')) return { ok: false as const, status: 400 as const, error: 'Data tidak valid.' };
      return receiveGoods(actor, { kind, sourceId, result: text(form.get('result'), 20), note: text(form.get('note'), 400) }, photo);
    }
    // A2: hasil jemput retur di toko (Diambil + rincian, Tidak ada barang, Kirim Besok).
    if (action === 'return_pickup') {
      const pickupId = positive(form.get('pickupId'));
      if (!pickupId) return { ok: false as const, status: 400 as const, error: 'Data tidak valid.' };
      return processReturnPickup(actor, tripId, pickupId, {
        outcome: text(form.get('outcome'), 20), note: text(form.get('note'), 400), items: itemsOf(form.get('items')), point,
      }, photo);
    }
    if (action === 'head_home') return headHome(actor, tripId, photo, text(form.get('earlyReason'), 500));
    if (action === 'arrive') return arriveTrip(actor, tripId, point, photo);
    if (action === 'end_report') {
      return sendEndReport(actor, tripId, {
        condition: text(form.get('condition'), 20) ?? '', conditionNote: text(form.get('conditionNote'), 600),
        needsFuel: form.get('needsFuel') === '1', fuelEstimate: coord(form.get('fuelEstimate')), problemNote: text(form.get('problemNote'), 1100),
      }, photo);
    }
    if (action === 'depart') {
      return departTrip(actor, tripId, photo, { latitude: coord(form.get('latitude')), longitude: coord(form.get('longitude')), accuracy: coord(form.get('accuracy')) });
    }
    if (action === 'shopping_done') {
      const shoppingId = positive(form.get('shoppingId'));
      if (!shoppingId) return { ok: false as const, status: 400 as const, error: 'Data tidak valid.' };
      const goods = form.getAll('goods').filter((v): v is File => v instanceof File).slice(0, 6);
      return finishShopping(actor, tripId, shoppingId, photo, goods);
    }
    if (action === 'pickup_done') {
      const pickupId = positive(form.get('pickupId'));
      if (!pickupId) return { ok: false as const, status: 400 as const, error: 'Data tidak valid.' };
      // Satu foto per surat jalan: field `note_<id surat jalan>` (Perbaikan Logistik Tahap 3).
      const perNote = [...form.entries()].flatMap(([key, value]) => {
        const noteId = /^note_(\d+)$/.exec(key)?.[1];
        return noteId && value instanceof File ? [{ noteId: Number(noteId), photo: value }] : [];
      }).slice(0, 60);
      return finishPickup(actor, tripId, pickupId, perNote.length ? perNote : photo);
    }
    if (action === 'office_close') return closeByOffice(actor, tripId, String(form.get('reason') ?? '').slice(0, 500), photo);
    return { ok: false as const, status: 400 as const, error: 'Data tidak valid.' };
  })();
  // Barang PO Internal ikut dibawa: kasir dikabari sesudah jawaban terkirim, supaya HP driver tidak menunggu.
  if (result.ok && (action === 'pickup_done' || action === 'depart')) after(() => reportDepartures(tripId));
  // Upah ritase dinilai sesudah trip Selesai (spec L7 §3.2).
  if (result.ok && actor && (action === 'office_close' || action === 'arrive')) await valueTripWagesAfter({ tripId }, actor.accountId);
  return result.ok ? NextResponse.json({ ok: true, ...(result.data ?? {}) }) : NextResponse.json({ error: result.error }, { status: result.status });
}
