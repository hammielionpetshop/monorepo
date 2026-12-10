import type { Actor } from '@/modules/access';

type Logistics = typeof import('@/modules/logistics');

/**
 * Tes lama: sebelum mencatat hasil, awak menekan "Menuju ke sini" dulu (Tujuan berikutnya, owner 10 Des 2026). Pembungkus
 * ini memanggil headTo lebih dulu dan mengabaikan hasilnya, supaya tes hasil kunjungan/ambil barang/jemput retur/belanja
 * tetap menguji pintunya sendiri. Tes syarat wajibnya sendiri memakai modul asli.
 */
export function withHeading(lg: Logistics): Logistics {
  const head = (actor: Actor | null, tripId: number, kind: string, id: number) => lg.headTo(actor, tripId, kind, id);
  return {
    ...lg,
    processVisit: async (actor, tripId, visitId, ...rest) => { await head(actor, tripId, 'VISIT', visitId); return lg.processVisit(actor, tripId, visitId, ...rest); },
    finishPickup: async (actor, tripId, pickupId, ...rest) => { await head(actor, tripId, 'PICKUP', pickupId); return lg.finishPickup(actor, tripId, pickupId, ...rest); },
    processReturnPickup: async (actor, tripId, pickupId, ...rest) => {
      await head(actor, tripId, 'RETURN', pickupId);
      return lg.processReturnPickup(actor, tripId, pickupId, ...rest);
    },
    finishShopping: async (actor, id, shoppingId, ...rest) => { await head(actor, id, 'SHOPPING', shoppingId); return lg.finishShopping(actor, id, shoppingId, ...rest); },
  };
}
