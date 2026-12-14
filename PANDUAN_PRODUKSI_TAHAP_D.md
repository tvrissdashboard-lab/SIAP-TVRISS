# Panduan Pemasangan — Pengajuan Produksi Tahap D (Cek Bentrok Bezetting)

> Urutan SQL: 016 → 017 → 018 → **019**. Tidak ada pustaka baru (tidak perlu `npm install` lagi bila Tahap C sudah).

---

## Cara kerja
SIAP membaca jadwal dari **Apps Script bezetting yang sama dengan panel dashboard**
(`?action=bezetting_data&tgl=..&bln=..&thn=..`). `Code.gs` bezetting **tidak perlu diubah**, karena sudah bisa membaca tanggal tertentu. Spreadsheet bezetting hanya dibaca dan tidak pernah diubah.

Untuk setiap tanggal produksi, SIAP memeriksa:

| Cek | Keterangan |
|---|---|
| ✓ **Sudah tercantum** | Acara ini sendiri ditemukan di bezetting (judul mirip), jadi bukan bentrok |
| ⚠ **Studio** | Produksi *dalam studio* dan studio yang sama (Big / Mini / Atas) dipakai acara lain di jam yang bertumpuk. Kalau lokasi hanya "Studio TVRI Sumsel" (tanpa nama studio), semua studio dianggap mungkin bentrok |
| ⚠ **Orang** | Produser atau pengisi acara (mis. MC/host internal) tercatat bertugas di acara lain pada jam yang bertumpuk (Prod / PD / Host / TD / MC) |
| **Belum tersedia** | Sheet atau kolom tanggal itu belum dibuat di bezetting, jadi tidak dianggap bentrok |

- Jam diambil dari kolom **Pukul** (mis. `09.00–10.00 WIB`). Kalau hanya jam mulai, lamanya diambil dari **Durasi**. Kalau Pukul kosong, semua acara di hari itu ikut dibandingkan.
- Isi **Keterangan lokasi** dengan nama studio (ada pilihan *Big Studio / Mini Studio / Studio Atas*) supaya hasilnya lebih tepat.

**Kapan dicek:**
1. Otomatis saat UM mengisi T1–T2 (setiap tanggal, pukul, atau lokasi berubah), plus tombol **Cek ulang**.
2. Saat **Lanjut ke Dokumen & TTE**: kalau ada peringatan, UM ditanya "tetap lanjut?". Hasilnya disimpan, jadi pejabat juga bisa melihatnya.
3. Saat **Tandai siap diunggah ke SIMKEU**: dicek sekali lagi dengan daftar pengisi yang sudah final.

Semuanya **hanya peringatan**, UM tetap boleh melanjutkan.

## Langkah pemasangan
1. Salin kode dari zip (timpa semua).
2. Supabase → SQL Editor → jalankan `migrations/019_pengajuan_produksi_tahap_d.sql`.
   Laporan akhir: `kolom_cek_bezetting_1` = 1, `setelan_bezetting_1` = 1.
3. (Opsional) Login `adminproduksi` → **Kelola Produksi → Arsip & Bezetting → Tes koneksi** pada kartu *Bezetting untuk cek bentrok*.
   Alamat dibiarkan kosong = memakai alamat yang sama dengan dashboard.
4. Deploy seperti biasa (`git status` → `git add -A` → `git commit` → `git push` → `npm run deploy`).

## Catatan
- Pencocokan nama toleran gelar dan nama panggilan (mis. "Rita" di bezetting dianggap sama dengan "Rita Niarti"). Karena itu bisa ada peringatan keliru untuk nama yang mirip. Anggap ini pengingat untuk dicek, bukan keputusan.
- Kalau template baris bezetting berubah, cukup ubah `ROW` di `Code.gs` bezetting. SIAP ikut menyesuaikan karena memakai hasil olahan skrip yang sama.
