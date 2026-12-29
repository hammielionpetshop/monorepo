# Integrasi Lokal HRIS (pensiun)

**Berhenti berlaku sejak 2026-12-08 (keputusan owner).** HRIS sudah tayang produksi sejak
2026-12-02 dan `dev_hris` tertinggal jauh dari `main`, sehingga branch dari `dev_hris`
kehilangan perubahan yang sudah rilis.

Pekerjaan HRIS sekarang mengikuti alur yang sama dengan aplikasi lain di
[AGENTS.md](../../AGENTS.md#branch-dan-staging):

1. Klaim dulu lewat `docs/claim-<work>` dari `origin/staging`, push, baru menulis kode.
2. `pnpm worktree:new feat/<work> --from origin/main`.
3. Pemeriksaan sekali pada kandidat akhir, lalu merge lokal ke `staging` (`pnpm merge:local staging <branch>`)
   bersama pelepasan klaimnya, satu push.
4. Uji owner di staging, lalu PR rilis ke `main`.

Jangan membuat branch dari `dev_hris` atau menggabungkan ke sana. Branch `dev_hris` dibiarkan
sebagai arsip dan tidak di-push lagi.
