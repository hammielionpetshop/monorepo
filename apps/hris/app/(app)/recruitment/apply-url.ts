import { headers } from 'next/headers';

/** Alamat halaman lamaran dari permintaan, supaya staging dan produksi benar sendiri. */
export async function applyUrl(): Promise<string> {
  const list = await headers();
  const host = list.get('x-forwarded-host') ?? list.get('host');
  const proto = list.get('x-forwarded-proto') ?? 'https';
  return `${proto}://${host}/apply`;
}
