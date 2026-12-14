# Panduan Pemasangan — Pengajuan Produksi Tahap B (T5–T8)

> Tahap B **menyambung** Tahap A. Jalankan SQL 016 dulu (kalau belum), baru 017.
> Fitur tetap tersembunyi dari UM/pejabat sampai Admin Produksi merilisnya.

---

## Isi Tahap B
| Tahap | Siapa | Yang dikerjakan di SIAP |
|---|---|---|
| **T5** | UM | Centang 7 langkah SIMKEU (jam tercatat otomatis): Input data → Upload berkas → TTE UM → TTE Kasubbag → TTE PPK & Bendahara → TTE KPA → Download hasil |
| **T6** | UM | Unggah **screenshot SIMKEU** (wajib), **file hasil SIMKEU** (wajib), data dukung (opsional) → **Gabungkan & kirim ke Verifikator**. SIAP membuat 1 PDF: hasil SIMKEU, screenshot, dokumen 3a–3e, Berkas T1, KAK, SPKP, data dukung, KTP |
| **T7** | Verifikator | Lihat screenshot di paling atas, baca PDF gabungan, **coret** pakai pena merah / stabilo, tulis catatan → **ACC** / **Kembalikan ke T6** / **Kembalikan ke T3** |
| **T8** | Bendahara | Sama seperti T7. ACC → status **Menunggu Input SAKTI** (dikerjakan di Tahap C) |

Arti pengembalian:
- **Ke T6** (salah berkas) → UM cukup ganti/unggah berkas lalu kirim ulang. Ceklis SIMKEU tetap.
- **Ke T3** (salah dokumen) → pengajuan kembali ke tahap Dokumen & TTE; ceklis SIMKEU & berkas gabungan dihapus, karena dokumen harus diunggah ulang ke SIMKEU.

PDF coretan disimpan sebagai **salinan** (berkas asli tidak berubah) dan bisa dibuka UM dari kotak oranye "Dikembalikan oleh…".

## Langkah 1 — Pasang kode
1. Ekstrak zip, salin ke folder proyek (timpa semua). `.env` tidak ikut tertimpa.
2. **`npm install`** ← wajib, ada pustaka baru `pdfjs-dist` (untuk menampilkan & mencoret PDF).

## Langkah 2 — Jalankan SQL 017
Supabase → SQL Editor → tempel `migrations/017_pengajuan_produksi_tahap_b.sql` → **Run**.
Laporan di akhir harus menunjukkan tabel `produksi_pemeriksaan` ada dan fungsi `siap_produksi_periksa` terpasang.

## Langkah 3 — Beri hak Verifikator
Login `adminproduksi` → **Kelola Produksi → Hak peran** → beri peran **VERIFIKATOR** (Bendahara sudah diberi di Tahap A).

## Langkah 4 — Uji coba
1. Rilis sementara (Kelola Produksi → Rilis sekarang).
2. UM: buat pengajuan uji sampai **Tandai siap diunggah ke SIMKEU** (Tahap A).
3. UM: centang 7 langkah, unggah screenshot + file SIMKEU → **Gabungkan & kirim ke Verifikator**.
4. Verifikator login → menu Pengajuan Produksi → tab **Perlu diperiksa** → buka → coret → **Kembalikan ke T6**.
5. UM melihat kotak oranye berisi catatan + tombol **Lihat PDF coretan** → kirim ulang.
6. Verifikator **ACC** → Bendahara **ACC** → status **Menunggu Input SAKTI**.
7. Selesai uji: **Tarik kembali** rilis, batalkan pengajuan uji (bisa dari status Draf/Dokumen/Dikembalikan T6).

## Langkah 5 — Deploy
```
git status          # pastikan .env / .env.local TIDAK ada di daftar
git add -A
git commit -m "Pengajuan Produksi Tahap B (T5-T8)"
git push
npm run deploy
```

## Catatan
- Verifikator hanya melihat pengajuan yang **pernah dikirim** kepadanya; Admin SDM tetap tidak bisa melihat data produksi.
- Coretan paling enak dilakukan di tablet/HP (jari atau stylus), tapi mouse juga bisa.
- Foto yang diunggah otomatis jadi halaman PDF; foto lebar dijadikan halaman mendatar.
