import { deviceLabel } from '@/lib/auth';

/** Kunci batas percobaan: alamat jaringan + perangkat (satu WiFi dipakai banyak orang, jadi perangkat ikut dihitung). */
export function clientKey(req: Request): string {
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0]?.trim() || 'tanpa-alamat';
  return `${ip}|${deviceLabel(req)}`;
}
