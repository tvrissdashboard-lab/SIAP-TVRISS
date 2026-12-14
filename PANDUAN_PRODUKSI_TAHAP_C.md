# Panduan Pemasangan — Pengajuan Produksi Tahap C (T9–T12)

> Urutan SQL: 016 → 017 → **018**. Fitur tetap tersembunyi sampai Admin Produksi merilisnya.

---

## Isi Tahap C
| Tahap | Siapa | Yang dikerjakan di SIAP |
|---|---|---|
| **T9** | Operator SAKTI | Input di aplikasi SAKTI, lalu isi **nomor pembayaran / nomor upload SAKTI** → *Simpan & kirim ke PPK* |
| **T10** | PPK | Lihat nomor SAKTI + PDF gabungan (bisa dicoret) → **ACC**, atau kembalikan ke **T9** (salah SAKTI), **T6** (salah berkas), **T3** (salah dokumen) |
| **T11** | Bendahara | Unggah **bukti pembayaran** (CMS / transfer, 1 file atau lebih) → *Tandai lunas & selesai* |
| **T12** | Otomatis | SIAP membuat **PDF arsip** (lembar penyelesaian + berkas gabungan + bukti bayar) dan mengirimnya ke **Google Drive** |
| Rekap | UM, pejabat, Admin Produksi | Menu Pengajuan Produksi → **Rekap bulanan Excel** (lembar *Rekap* + *Rincian Pengisi*) |

Badge di menu sekarang menghitung semua "tugas saya": persetujuan, pemeriksaan, input SAKTI, dan pembayaran.

## Langkah 1 — Pasang kode
1. Ekstrak zip, salin ke folder proyek (timpa semua). `.env` tidak ikut tertimpa.
2. **`npm install`** ← wajib, ada pustaka baru `exceljs` (untuk rekap Excel).

## Langkah 2 — Jalankan SQL 018
Supabase → SQL Editor → tempel `migrations/018_pengajuan_produksi_tahap_c.sql` → **Run**.
Laporan akhir: `kolom_baru_4` = 4, `fungsi_baru_3` = 3.

## Langkah 3 — Pasang Apps Script arsip (pakai Google Drive kamu dulu)
1. Buka **script.google.com** (login akun Google yang Drive-nya dipakai) → **New project**. Beri nama `SIAP Arsip Produksi`.
2. Hapus isi `Code.gs`, tempel seluruh isi file **`apps-script/ArsipProduksi.gs`**.
3. Isi 2 baris di atas dengan nilai dari file `.env` proyek SIAP:
   - `SUPABASE_URL` = isi `VITE_SUPABASE_URL`
   - `SUPABASE_ANON_KEY` = isi `VITE_SUPABASE_ANON_KEY`
4. Klik **Save**, pilih fungsi **`izinkanSekali`** di toolbar → **Run** → izinkan akses (Advanced → Go to … → Allow).
   Folder **Arsip Produksi SIAP** otomatis dibuat di Drive.
5. **Deploy → New deployment** → ikon gerigi → **Web app**:
   - *Execute as*: **Me**
   - *Who has access*: **Anyone**
   → **Deploy** → salin **Web app URL** (berakhiran `/exec`).
6. Login `adminproduksi` → **Kelola Produksi → Arsip Drive** → tempel URL → **Tes koneksi** (harus "Tersambung") → **Simpan alamat**.

> "Anyone" aman: skrip menolak kiriman yang tidak membawa login SIAP yang sah, dan hanya menerima pengajuan berstatus Selesai.

**Siapa yang bisa membuka PDF di Drive?** Defaultnya hanya pemilik Drive. Bagikan folder *Arsip Produksi SIAP* ke orang yang perlu (UM, Kasubbag, arsiparis). Untuk uji coba cepat boleh ubah `BAGIKAN_DENGAN_LINK = true` di skrip, lalu **Deploy → Manage deployments → Edit → Version: New version**.

## Langkah 4 — Beri hak peran
Kelola Produksi → Hak peran: **OPERATOR_SAKTI** (baru dipakai sekarang). PPK dan Bendahara sudah diberi di Tahap A.

## Langkah 5 — Uji coba
1. Lanjutkan pengajuan uji dari Tahap B sampai **Menunggu Input SAKTI**.
2. Operator SAKTI → tab **Perlu tindakan saya** → isi nomor SAKTI → kirim ke PPK.
3. PPK → coba **Kembalikan ke T9** → Operator isi ulang → PPK **ACC**.
4. Bendahara → unggah bukti bayar → **Tandai lunas & selesai** → tunggu notifikasi "Tersimpan di Google Drive".
5. Cek folder Drive: `Arsip Produksi SIAP / 2026 / 12 - Desember / PRD-….pdf`.
6. Menu Pengajuan Produksi → pilih bulan → **Unduh Excel**.

Kalau arsip gagal (misalnya internet putus), status tetap **Selesai**; tombol **Simpan ke Google Drive** di bagian T12 bisa ditekan lagi kapan saja. Tombol **Unduh PDF arsip** juga selalu ada.

## Saat rilis: pindah ke Drive arsiparis
1. Arsiparis membuat Apps Script yang sama di akunnya (Langkah 3), lalu Admin Produksi mengganti alamat di **Arsip Drive**.
2. Arsip lama tetap di Drive kamu. Supaya kuota kamu lega, pindahkan **kepemilikan** folder lama ke arsiparis (klik kanan folder → Share → ubah peran arsiparis menjadi *Owner*). Sekadar memindahkan folder tidak mengurangi kuota pemilik file.
3. Kebutuhan ruang: ±2–5 MB per produksi, jadi 15 GB cukup untuk bertahun-tahun.

## Langkah 6 — Deploy
```
git status          # pastikan .env / .env.local TIDAK ada di daftar
git add -A
git commit -m "Pengajuan Produksi Tahap C (T9-T12)"
git push
npm run deploy
```
