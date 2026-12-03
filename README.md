# Kado Kanvas

Kanvas ucapan ulang tahun online: homepage demo, login Google, dashboard, dan halaman per orang di `/u/<link>`.

## Menjalankan

    pnpm install
    pnpm dev

Tanpa `.env` terisi, app berjalan dalam **mode demo**: login palsu, data hanya di browser (IndexedDB). Halaman demo tidak bisa dibuka dari perangkat lain.

## Setup online

1. **Supabase:** buat project, jalankan `supabase/schema.sql` di SQL Editor (tabel `items` versi lama akan dihapus).
2. **Google login:**
   - Google Cloud Console: buat OAuth Client (Web). Authorized redirect URI = callback URL yang tertera di Supabase > Authentication > Providers > Google.
   - Tempel Client ID dan Secret di provider Google pada Supabase (jangan di kode).
   - Supabase > Authentication > URL Configuration: isi Site URL, tambahkan `http://localhost:5173/dashboard` dan `https://domainmu/dashboard` ke Redirect URLs.
   - Publikasikan OAuth consent screen agar bukan hanya test user yang bisa login.
3. **.env:** isi `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (bukan secret key), dan `VITE_SOURCE_URL`.
4. **Vercel:** import repo, isi env yang sama. `vercel.json` sudah mengatur rute `/u/...`.

## Aturan data
- Maks 2 halaman per akun. Untuk menaikkan (cikal bakal langganan), isi `profiles.page_limit` dari dashboard Supabase.
- Maks 300 item per halaman, 2 MB per gambar.
- Siapa pun yang tahu link bisa membaca dan mengisi halaman itu. Halaman tidak bisa didaftar massal.
- Menghapus halaman menghapus item di database; file gambarnya masih tertinggal di Storage.

## Belum ada (disimpan untuk nanti)
Hapus kiriman oleh pemilik, rate limit, kuota upload Storage, hitung mundur, QR code, pilihan latar.

## Struktur
- `src/main.ts` rute; `src/dashboard.ts`, `src/auth.ts`, `src/pages.ts`
- `src/board.ts` kanvas; `src/store.ts` item; `src/hero.ts` gaya foto

## Lisensi pihak ketiga
- Stiker: [trazo-stickers](https://github.com/AdityaKodez/trazo), MIT (`TRAZO-LICENSE.txt`, ikut ter-deploy sebagai `public/licenses.txt`). Desain interaksi terinspirasi dari situsnya.
- Hapus background: `@imgly/background-removal`, berlisensi **AGPL** (cek LICENSE.md-nya; jika situs dipublikasikan, siapkan source code terbuka atau lisensi komersial). Model AI diunduh dari server IMG.LY saat pertama dipakai.
