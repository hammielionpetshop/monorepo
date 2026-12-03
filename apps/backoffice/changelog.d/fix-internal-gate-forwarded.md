### Fixed
- **Pintu HRIS → kasir tidak lagi tertolak "Pintu kasir tidak tersedia".** Next.js selalu mengisi header
  `x-forwarded-for`/`x-forwarded-host` sendiri, sehingga pagar pintu internal menganggap semua panggilan HRIS datang dari
  luar. Sekarang pagar memeriksa Host internal, `x-forwarded-host` yang harus sama dengan Host itu, dan kunci layanan;
  jalur dari internet tetap ditutup gerbang Caddy. Berdampak pada Buka/Hitung SO Bulanan dan pintu HRIS lain.
