'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Foto langkah yang belum dikirim disimpan di HP (IndexedDB) begitu dijepret (Siapkan Kiriman Tahap 2, owner 11 Des 2026):
 * awak yang tidak sengaja keluar aplikasi / menekan Kembali tidak perlu memotret ulang. Satu catatan per langkah (`key`),
 * isinya beberapa "slot" (mis. foto barang, bukti transfer). Dihapus sesudah langkah tersimpan di server, atau otomatis
 * sesudah DRAFT_DAYS hari. Penyimpanan gagal (mode privat, HP penuh) → foto tetap dipakai dari memori seperti dulu.
 */
const DB_NAME = 'hris-photo-drafts';
const STORE = 'drafts';
const DRAFT_DAYS = 3;

type Slots = Record<string, Blob[]>;
type Entry = { key: string; slots: Slots; savedAt: number };

let opening: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  opening ??= new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'key' });
      request.onsuccess = () => {
        const db = request.result;
        void purgeOld(db);
        resolve(db);
      };
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return opening;
}

function run<T>(db: IDBDatabase, mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | null> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, mode);
      const request = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request ? request.result : null);
      tx.onerror = () => resolve(null);
      tx.onabort = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function purgeOld(db: IDBDatabase) {
  const limit = Date.now() - DRAFT_DAYS * 86_400_000;
  const all = await run<Entry[]>(db, 'readonly', (store) => store.getAll() as IDBRequest<Entry[]>);
  const old = (all ?? []).filter((e) => !e.savedAt || e.savedAt < limit).map((e) => e.key);
  if (old.length) await run(db, 'readwrite', (store) => { old.forEach((key) => store.delete(key)); });
}

async function readDraft(key: string): Promise<Slots | null> {
  const db = await openDb();
  if (!db) return null;
  const entry = await run<Entry | undefined>(db, 'readonly', (store) => store.get(key) as IDBRequest<Entry | undefined>);
  return entry?.slots ?? null;
}

async function writeDraft(key: string, slots: Slots) {
  const db = await openDb();
  if (!db) return;
  const empty = !Object.values(slots).some((list) => list.length);
  await run(db, 'readwrite', (store) => {
    if (empty) store.delete(key);
    else store.put({ key, slots, savedAt: Date.now() } satisfies Entry);
  });
}

/** Hapus foto tersimpan satu langkah (sesudah langkahnya tersimpan di server). */
export function clearPhotoDraft(key: string) {
  void writeDraft(key, {});
}

const count = (slots: Slots) => Object.values(slots).reduce((sum, list) => sum + list.length, 0);

export type PhotoDraft = {
  /** Foto di satu slot (urutan dijepret). */
  list: (slot: string) => Blob[];
  /** Foto pertama di slot (langkah satu foto). */
  one: (slot: string) => Blob | null;
  set: (slot: string, next: Blob[] | ((prev: Blob[]) => Blob[])) => void;
  setOne: (slot: string, photo: Blob | null) => void;
  /** Kosongkan semua slot dan hapus dari HP. */
  clear: () => void;
  /** Jumlah foto yang dipulihkan dari HP saat langkah dibuka (0 = tidak ada). */
  restored: number;
  /** Jumlah foto yang belum terkirim di langkah ini. */
  total: number;
};

/**
 * Foto satu langkah yang tersimpan di HP. `key` null = tidak menyimpan (tidak sedang di langkah mana pun).
 * Ganti `key` = pindah langkah: slot dikosongkan lalu diisi foto tersimpan langkah baru.
 */
export function usePhotoDraft(key: string | null): PhotoDraft {
  const [state, setState] = useState<{ key: string | null; slots: Slots; restored: number }>({ key, slots: {}, restored: 0 });
  const loaded = useRef<string | null>(null);
  const current = state.key === key ? state : { key, slots: {}, restored: 0 };

  useEffect(() => {
    loaded.current = null;
    setState({ key, slots: {}, restored: 0 });
    if (key == null) return;
    let stop = false;
    void readDraft(key).then((saved) => {
      if (stop) return;
      loaded.current = key;
      // Tanpa foto tersimpan: picu penyimpanan foto yang mungkin sudah dijepret selama pembacaan.
      if (!saved || !count(saved)) return setState((prev) => (prev.key === key ? { ...prev } : prev));
      // Foto yang dijepret sebelum pembacaan selesai tidak ditimpa.
      setState((prev) => {
        if (prev.key !== key) return prev;
        const slots = { ...saved };
        for (const [slot, list] of Object.entries(prev.slots)) if (list.length) slots[slot] = list;
        return { key, slots, restored: count(saved) };
      });
    });
    return () => {
      stop = true;
    };
  }, [key]);

  // Simpan ke HP tiap kali foto berubah (sesudah pembacaan awal selesai, supaya foto tersimpan tidak terhapus).
  useEffect(() => {
    if (state.key == null || loaded.current !== state.key) return;
    void writeDraft(state.key, state.slots);
  }, [state]);

  const set = useCallback((slot: string, next: Blob[] | ((prev: Blob[]) => Blob[])) => {
    setState((prev) => {
      const base = prev.key === key ? prev : { key, slots: {}, restored: 0 };
      const list = typeof next === 'function' ? next(base.slots[slot] ?? []) : next;
      return { ...base, slots: { ...base.slots, [slot]: list } };
    });
  }, [key]);

  const clear = useCallback(() => {
    setState({ key, slots: {}, restored: 0 });
    if (key != null) clearPhotoDraft(key);
  }, [key]);

  return {
    list: (slot) => current.slots[slot] ?? [],
    one: (slot) => current.slots[slot]?.[0] ?? null,
    set,
    setOne: (slot, photo) => set(slot, photo ? [photo] : []),
    clear,
    restored: current.restored,
    total: count(current.slots),
  };
}
