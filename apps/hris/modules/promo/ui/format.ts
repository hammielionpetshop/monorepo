/** "Rp10.000" (bulat). Salinan kecil untuk komponen browser; modul Gaji punya versi servernya. */
export function rupiah(n: number): string {
  return `${n < 0 ? '−' : ''}Rp${Math.abs(Math.round(n)).toLocaleString('id-ID')}`;
}
