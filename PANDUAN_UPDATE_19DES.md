# Update 19 Desember 2026 — Panduan

Isi update:
1. Nama baru: **SIAP — Sistem Informasi Akselerasi Pelayanan**
2. Batas waktu tidak aktif **60 menit** (dulu 15), dengan peringatan "Masih di sana?" 2 menit sebelumnya
3. **Agenda kegiatan** & **Prestasi** di Beranda dashboard (menu baru: *Agenda & Prestasi*)
4. Beranda dashboard dirapikan: Perhatian Manajemen → Agenda, Mitra & Slot MUX → Prestasi, tidak ada ruang kosong
5. **Mode Layar TV** (Kode Layar) — Beranda dashboard di TV lobi tanpa login
6. **Satpam Apps Script** — data dashboard hanya keluar untuk yang berhak
7. Contoh panel Keuangan/PNBP/PU (data contoh, terpisah dari SIAP)

---

## A. Urutan pemasangan

1. Supabase → SQL Editor → jalankan **`migrations/025_info_dashboard_agenda_prestasi_layar.sql`**.
   Hasil akhir: `agenda 0 · prestasi 0 · kode_layar_aktif 0`.
2. Timpa file proyek dengan isi zip → `git status` (pastikan `.env` tidak ada) → commit → **`npm run deploy`**.
3. Pasang satpam Apps Script (bagian E) — boleh beberapa hari setelahnya.

## B. Agenda kegiatan (Admin SDM / Super Admin)

Menu **Agenda & Prestasi → Agenda kegiatan**
- **Tambah agenda**: nama, jenis, tanggal, jam mulai–selesai, tempat, keterangan.
  - **Event** → di dashboard tampil hitung mundur: *H-5*, *Besok*, *Hari ini*, lalu *Sedang berlangsung* (hijau).
  - **Rutin** → tanpa hitung mundur, mis. "Jumat · 07.30".
  - Acara lebih dari 1 hari → isi *Tanggal selesai*.
- **Isi kegiatan Jumat sebulan**: pilih bulan, semua hari Jumat muncul — tinggal ketik kegiatannya (kosongkan bila tidak ada).
- Agenda **hilang otomatis** dari dashboard setelah jam selesainya lewat. Tidak perlu dihapus manual.
- Dashboard menampilkan **4 agenda terdekat**.

## C. Prestasi (Admin SDM / Super Admin)

Menu **Agenda & Prestasi → Prestasi & penghargaan**
- Isi judul, **jenis** (Juara/Piala · Penghargaan/Plakat · Sertifikat/Apresiasi), peringkat, tingkat, pemberi, tanggal, penerima.
- Bentuk tampilan mengikuti **jenis** (ikon piala emas · medali biru · pita hijau) — bukan peringkat gengsi.
- **⭐ Unggulan** → selalu ikut tampil di sorotan dashboard. Sorotan = semua Unggulan + 3 prestasi terbaru, bergantian tiap 7 detik.
- Ikon mata → sembunyikan/tampilkan tanpa menghapus.
- Di dashboard, tombol **"Lihat semua ›"** membuka galeri semua prestasi per tahun.

## D. Mode Layar TV (Super Admin)

Menu **Agenda & Prestasi → Kode Layar TV → Buat kode** (beri nama, mis. "TV Lobi").
- Muncul alamat khusus `…/SIAP-TVRISS/?layar=…` → **Salin** → buka sekali di browser TV → jadikan bookmark/beranda.
- Di TV: hanya **Beranda** (tanpa menu tab, tanpa tombol SIAP), tanpa login, tanpa batas waktu. TV dimatikan lalu dinyalakan → langsung tampil lagi.
- Tombol **⛶ Layar penuh** muncul di pojok kanan bawah saat ada gerakan/tombol remote, lalu menghilang.
- Halaman memuat ulang sendiri tiap 6 jam (menjaga browser TV tetap ringan).
- Alamat bocor? Klik **Cabut** → alamat itu langsung tidak berlaku. Buat kode baru untuk TV.
- Saran perangkat untuk tayang 24 jam: Android TV box / mini PC dengan **Chrome mode kiosk** atau aplikasi **Fully Kiosk Browser** (layar penuh permanen & terbuka otomatis saat menyala).

## E. Satpam Apps Script (data dashboard hanya untuk yang berhak)

Sekarang SIAP & TV selalu mengirim **bukti izin** ke Apps Script (`siap_token` = sesi login, atau `layar` = kode layar).
Satpam di Apps Script mengecek bukti itu ke Supabase. Data tetap di spreadsheet.

File: **`apps-script/SATPAM_DASHBOARD.gs`** — langkah lengkap ada di bagian atas file. Ringkasnya, di **kedua** project Apps Script (Dashboard dan Bezetting):
1. Ganti nama `function doGet(e)` → `function doGetAsli(e)`.
2. Buat file script baru "Satpam", tempel isi file, isi `SUPABASE_URL` & `ANON_KEY` (sama dengan `.env` SIAP).
3. `MODE: 'UJI'` → Deploy → *Manage deployments* → ✏️ *Edit* → *New version* → Deploy (URL tidak berubah).
4. Jalankan fungsi `siapUjiSatpam` sekali dari editor untuk mengecek koneksi.
5. Pakai normal 1–2 hari, cek *Executions*: tidak ada log "[SATPAM] AKAN DITOLAK" dari pemakaian normal → ubah `MODE: 'AKTIF'` → deploy lagi.

> Pasang satpam **setelah** SIAP versi ini di-deploy (bagian A langkah 2), supaya dashboard sudah mengirim bukti izin.

## F. Sesi login 60 menit
- Logout otomatis setelah **60 menit tanpa aktivitas** (klik/ketik/gerak mouse, termasuk saat melihat dashboard).
- 2 menit sebelumnya muncul **"Masih di sana?"** dengan hitung mundur → klik **Tetap masuk**.

## G. Contoh panel Keuangan / PNBP / PU (data contoh)
- Terpisah dari SIAP: file **`contoh-panel-keuangan/index.html`** (tidak ikut ter-deploy). Klik dua kali untuk membuka di browser — butuh internet hanya untuk huruf.
- Juga tersedia sebagai halaman pribadi di Claude (link diberikan di chat) — bisa dibagikan ke pimpinan/PU bila diperlukan.
- Saat rapat:
  - Sakelar **Semua pegawai / Pimpinan & PU** → bandingkan apa yang dilihat semua orang vs rincian untuk pimpinan.
  - Sakelar **Rupiah + % / Persen saja** → bila nilai rupiah belum layak dilihat semua pegawai.
  - **Coba dengan angka sendiri** → ubah angka (format JSON) lalu *Terapkan*; tidak tersimpan ke mana pun.
