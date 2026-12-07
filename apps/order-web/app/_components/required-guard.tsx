'use client';

import { useEffect } from 'react';
import { installRequiredGuard } from '@petshop/shared/utils/required-guard';

/**
 * Dipasang sekali di akar aplikasi: kotak wajib (`required` / `data-required`) yang
 * kosong saat tombol simpan ditekan → layar digulir ke kotak itu dan ditandai merah.
 * Aturan lengkap: packages/shared/src/utils/required-guard.ts.
 */
export function RequiredGuard() {
  useEffect(() => installRequiredGuard(), []);
  return null;
}
