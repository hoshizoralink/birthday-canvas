# Kado Kanvas

Website kado ulang tahun: kanvas besar berisi polaroid, surat beramplop, gambar, dan stiker.

## Menjalankan (Node 22.12+ atau 20.19+)

    npm install
    npm run dev

Tanpa konfigurasi apa pun, app berjalan dalam **mode demo** (data hanya di browser itu, IndexedDB).

## Ganti nama dan foto

Edit `src/config.ts`. Taruh foto di `public/photo.jpg`, lalu isi `photo: "photo.jpg"`.

## Agar ucapan dilihat bersama (Supabase)

1. Buat project Supabase, jalankan `supabase/schema.sql` di SQL Editor.
2. Salin `.env.example` menjadi `.env`, isi Project URL dan **publishable key** (jangan secret key).
3. `npm run build`, deploy folder `dist/` (Vercel, Netlify, dll). Isi env yang sama di hosting.

### Yang perlu diketahui
- Siapa pun yang punya link bisa membaca semua surat, menambah item, dan memindahkannya.
- Pengunjung tidak bisa mengedit isi atau menghapus. Moderasi lewat dashboard Supabase.
- Belum ada rate limit. Bagikan link hanya ke orang yang dikenal.

## Kontrol
- Geser latar: pindah kanvas. Scroll: geser. Ctrl+scroll / cubit: zoom. Tombol panah juga bisa.
- Seret surat, gambar, atau stiker untuk memindahkan. Klik amplop untuk membuka.
- "Rapikan" hanya mengubah tampilan di perangkatmu.

## Struktur
- `src/board.ts` kamera dan drag and drop
- `src/letter.ts`, `src/envelope.ts` surat, amplop, segel
- `src/draw.ts` studio gambar
- `src/stickers.ts` koleksi, upload, hapus background
- `src/store.ts` mode demo / Supabase

## Lisensi pihak ketiga
- Stiker: [trazo-stickers](https://github.com/AdityaKodez/trazo), MIT (`TRAZO-LICENSE.txt`, ikut ter-deploy sebagai `public/licenses.txt`). Desain interaksi terinspirasi dari situsnya.
- Hapus background: `@imgly/background-removal`, berlisensi **AGPL** (cek LICENSE.md-nya; jika situs dipublikasikan, siapkan source code terbuka atau lisensi komersial). Model AI diunduh dari server IMG.LY saat pertama dipakai.
