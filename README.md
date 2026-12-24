# SIAP TVRI Sumsel

**Sistem Informasi Akselerasi Pelayanan — LPP TVRI Stasiun Sumatera Selatan**

SIAP adalah portal internal tempat seluruh pegawai TVRI Stasiun Sumatera Selatan mengurus administrasi kepegawaian. Visinya *one gate system*: satu pintu untuk pengajuan, persetujuan, dan pemantauan, dari pegawai sampai Kepala Stasiun.

---

## Fitur

### Pelatihan & Sertifikat
- Pengajuan pelatihan oleh pegawai, lengkap dengan lampiran surat undangan dan Jumlah JP.
- Verifikasi oleh Admin SDM dan persetujuan oleh Kepala Stasiun, dengan riwayat setiap keputusan.
- Unggah sertifikat, verifikasi sertifikat, dan portofolio pelatihan pegawai dalam bentuk PDF.
- Cetak surat dan rekap bulanan.

### Pengajuan Cuti
- Enam jenis cuti: Tahunan, Sakit, Melahirkan, Alasan Penting, Besar, dan di Luar Tanggungan Negara. Isian formulir menyesuaikan jenis cuti.
- Alur: **Pegawai → Ketua Tim → Admin SDM → TTE Kasubag TU & Kepala Stasiun → Selesai**.
- Perhitungan saldo otomatis: jatah 12 hari, sisa tahun lalu, cuti bersama, dan hari libur nasional.
- Tanda tangan digital pegawai dan Ketua Tim, dibuat di layar atau diunggah dari foto.
- PDF formulir resmi "Permintaan dan Pemberian Cuti" dibuat otomatis, termasuk lampiran.
- Kalender cuti tim, panel ringkasan di beranda, serta pengelolaan saldo dan hari libur oleh Admin.
- **Catat Cuti Manual**: Admin SDM mencatat cuti yang diajukan di luar aplikasi, dengan status *sudah disetujui* (saldo terpotong) atau *masih menunggu* (saldo dicadangkan, lalu ditandai Disetujui / Tidak Disetujui).
- **Pengajuan Produksi (T1–T12)**: UM mengisi perencanaan, pengisi acara & TTE, persetujuan 5 pejabat; SIAP membuat Surat Penunjukan, Berita Acara, Kuitansi, Laporan Hasil, dan Realisasi. Lalu proses SIMKEU & berkas gabungan, pemeriksaan Verifikator/Bendahara/PPK dengan coretan langsung di PDF, input nomor SAKTI, bukti pembayaran, arsip otomatis ke Google Drive, rekap bulanan Excel, serta peringatan bentrok jadwal studio/kru dengan Bezetting Harian. Dikelola Admin Produksi, terpisah dari Admin SDM.
- **Rilis fitur bertanggal** (Cuti, Produksi, dan fitur berikutnya): admin fitur langsung bisa memakai; pengguna lain mulai tanggal rilis; bisa dimajukan, ditunda, atau ditarik kembali tanpa deploy.
- **Tanggal rilis cuti**: Admin SDM langsung bisa memakai fitur cuti; pegawai lain melihatnya mulai tanggal rilis yang diatur di Pengaturan System (bisa dimajukan/ditunda tanpa deploy).
- **Kalender Cuti berwarna**: warna per jenis cuti (Tahunan, Sakit, Melahirkan, Alasan Penting, Cuti Besar, CLTN); kuning = masih menunggu persetujuan.
- Pengaturan hak pejabat cuti (Ketua Tim, Kasubag TU, Kepala Stasiun, termasuk Plh.).

### Administrasi & Keamanan
- Data pegawai, hak akses Kepala Stasiun, dan manajemen password pegawai.
- Audit log aktivitas penting.
- Logout otomatis setelah 15 menit tanpa aktivitas.

## Peran Pengguna

| Peran | Hak utama |
|---|---|
| **Pegawai** | Mengajukan pelatihan dan cuti, mengunggah sertifikat, melihat riwayat sendiri, mengganti password sendiri |
| **Ketua Tim (Katim)** | Menyetujui atau menolak pengajuan cuti anggota timnya |
| **Admin SDM** | Mengelola seluruh data, memproses cuti dan pelatihan, mengatur saldo, mereset password |
| **Kepala Stasiun** | Menyetujui pelatihan dan memantau seluruh data |
| **Super Admin** | Semua fitur SDM & Produksi, mengelola akun admin, dan **Mode Demo** (uji coba Cuti & Produksi sebagai siapa saja; data demo hanya di browser) |
| **Admin Produksi** | Mengatur hak peran produksi (UM, Verifikator, Bendahara, Operator SAKTI, PPK), tanggal rilis, dan alamat arsip Google Drive |

## Teknologi

- **Antarmuka:** React 19, TypeScript, Vite, Tailwind CSS
- **Basis data & login:** Supabase (PostgreSQL, Supabase Auth, Storage, Row Level Security)
- **PDF:** pdf-lib (surat cuti & dokumen produksi), pdf.js (menampilkan & mencoret PDF), jsPDF (portofolio dan ringkasan)
- **Excel:** ExcelJS (rekap bulanan produksi)
- **Arsip:** Google Apps Script → Google Drive (`apps-script/ArsipProduksi.gs`)
- **Hosting:** GitHub Pages

## Keamanan

- Password dicek di **server**, tidak di browser, dan disimpan dengan **bcrypt** melalui Supabase Auth.
- Akun dikunci 15 menit setelah 5 kali salah password.
- Pegawai wajib mengganti password pada login pertama dan setelah password di-reset Admin.
- **Row Level Security** di setiap tabel: setiap peran hanya bisa melihat dan mengubah data yang menjadi haknya.
- Berkas (sertifikat, lampiran, surat dokter) disimpan di bucket **privat** dan dibuka lewat link sementara.
- Pengunjung yang belum login tidak bisa membaca data apa pun.

## Menjalankan di Komputer Sendiri

Prasyarat: **Node.js 20 atau lebih baru**.

```bash
npm install
cp .env.example .env      # lalu isi nilainya
npm run dev               # buka http://localhost:3000/SIAP-TVRISS/
```

### Pengaturan `.env`

| Nama | Keterangan |
|---|---|
| `VITE_SUPABASE_URL` | URL proyek Supabase |
| `VITE_SUPABASE_ANON_KEY` | Anon / publishable key Supabase |
| `VITE_EMAILJS_SERVICE_ID`, `VITE_EMAILJS_TEMPLATE_ID`, `VITE_EMAILJS_PUBLIC_KEY` | Opsional, untuk pengiriman email otomatis |
| `VITE_ENABLE_FACTORY_RESET` | Biarkan `false` di lingkungan produksi |

> File `.env` tidak ikut diunggah ke GitHub (sudah diatur di `.gitignore`).

## Basis Data (Supabase)

Jalankan berkas di folder `migrations/` **berurutan** lewat Supabase Dashboard › SQL Editor:

| Berkas | Isi |
|---|---|
| `1_SETUP_APP_SETTINGS.sql`, `MIGRATION_JUMLAH_JP.sql` | Pengaturan aplikasi dan kolom Jumlah JP |
| `004` – `007` | Fondasi fitur cuti, tabel pengajuan, log saldo, snapshot pejabat |
| `008_impor_data_pegawai.sql` | Impor TMT, nomor HP, dan saldo awal |
| `009_bersihkan_data_uji_cuti.sql` | Menghapus data uji cuti; jalankan **sebelum** mencatat cuti asli dan sebelum rilis (lihat `PANDUAN_RILIS_CUTI.md`) |
| `010_keamanan_login_dan_akses.sql` | Login lewat Supabase Auth, aturan akses per peran, bucket privat |
| `011_catat_cuti_manual.sql` | Admin SDM bisa mencatat cuti yang diajukan di luar aplikasi (sudah disetujui atau masih menunggu) |
| `012_kuota_cuti_2027.sql` | Saldo cuti 2027 dari rekap SDM, cuti Januari 2027, dan penonaktifan pegawai pensiun (jalankan **setelah** 009) |
| `013_perbaiki_cek_password_lama.sql` | Perbaikan login: server mengenali format password lama, sehingga akun lama bisa masuk lalu otomatis dipindah ke Supabase Auth |
| `014_sisa_cuti_2026_sesuai_sdm.sql` | Sisa cuti 2026 disamakan dengan rekap SDM (Desember 2026); mulai 1 Januari 2027 otomatis + jatah 12 |
| `015_tanggal_rilis_cuti.sql` | Tanggal rilis fitur cuti untuk pegawai (awal 12 Des 2026); Admin langsung bisa memakai. Tanggal diubah di Pengaturan System |
| `016_pengajuan_produksi_tahap_a.sql` | Pengajuan Produksi Tahap A: akun Admin Produksi, tabel & hak peran, TTE pejabat (akun sendiri / password di perangkat UM), bucket privat, tanggal rilis Produksi |
| `017_pengajuan_produksi_tahap_b.sql` | Pengajuan Produksi Tahap B: ceklis & berkas SIMKEU (T5–T6), berkas gabungan, pemeriksaan Verifikator/Bendahara dengan coretan PDF (T7–T8), kembalikan ke T6/T3 |
| `018_pengajuan_produksi_tahap_c.sql` | Pengajuan Produksi Tahap C: Input SAKTI (T9), Cek PPK (T10), pembayaran & bukti bayar (T11), link arsip Google Drive (T12), kunci setelan PRODUKSI_* hanya untuk Admin Produksi |
| `019_pengajuan_produksi_tahap_d.sql` | Pengajuan Produksi Tahap D: simpan hasil cek bentrok bezetting, setelan alamat bezetting; setelan PRODUKSI_* dikelola Admin Produksi |
| `020_produksi_ppk_program.sql` | Penanda tangan PPK-Program (Katim PP, dipilih UM) & Bendahara bisa melihat pengajuan yang harus ia TTE |
| `021_akun_super_admin.sql` | Akun `superadmin` (SUPER_ADMIN, melihat semua fitur + Mode Demo); hanya Super Admin yang boleh mengubah akun/peran Super Admin & Admin Produksi |
| `022_produksi_revisi_rab_pajak_gelar.sql` | Revisi produksi: Live/Rekaman & tanggal siaran, RAB A–D, Treatment, foto geotag wajib, bukti potong pajak, Nomor BKU wajib, peran Produser & Operator Pajak, gelar pendidikan pegawai |
| `023a_cek_data_uji_cuti.sql` | **Hanya melihat** daftar pengajuan cuti uji coba (lewat aplikasi, dibuat sebelum 31 Des 2026) yang akan dihapus 023b |
| `023b_hapus_data_uji_cuti.sql` | Jalankan **31 Des 2026**: hapus pengajuan cuti uji coba. Catatan manual SDM, daftar pengecualian, dan pengajuan mulai 31 Des dipertahankan; saldo otomatis kembali. Menolak berjalan mulai 1 Jan 2027 |
| `024a_cek_data_uji_produksi.sql` | **Hanya melihat** daftar pengajuan produksi uji coba (dibuat sebelum 31 Des 2026) dan data pengisi acara tersimpan |
| `024b_hapus_data_uji_produksi.sql` | Jalankan **31 Des 2026**: hapus pengajuan produksi uji coba beserta isinya, dan data pengisi uji coba. Hak peran, pengaturan, dan daftar pengecualian dipertahankan. Menolak berjalan mulai 1 Jan 2027 |
| `025_info_dashboard_agenda_prestasi_layar.sql` | Agenda kegiatan & Prestasi untuk Beranda dashboard (diisi Admin SDM/Super Admin), Kode Layar TV (Super Admin), dan fungsi izin untuk "satpam" Apps Script |

Di Supabase › Authentication › Sign In / Providers, matikan **Allow new users to sign up**. Akun dibuat oleh sistem, bukan oleh pendaftaran mandiri.

## Perintah

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Menjalankan aplikasi di komputer sendiri |
| `npm run build` | Membuat versi siap pakai di folder `dist/` |
| `npm run lint` | Memeriksa tipe TypeScript |
| `npm test` | Menjalankan tes aturan cuti |
| `npm run deploy` | Build lalu publikasi ke GitHub Pages |

## Struktur Folder

```
src/
  App.tsx              Kerangka aplikasi, login, pemuatan data per peran
  components/          Halaman dan komponen antarmuka
  lib/
    storage.ts         Semua akses ke Supabase (data, login, berkas)
    cutiRules.ts       Aturan saldo dan hari cuti (diuji otomatis)
    cutiPdf.ts         Pembuat PDF formulir cuti
    pdf.ts             PDF portofolio dan ringkasan sertifikat
    produksi*.ts       Data, PDF, dan rekap Excel Pengajuan Produksi
migrations/            Skrip SQL Supabase (jalankan berurutan)
apps-script/           Skrip Google Apps Script (arsip produksi ke Drive)
public/                Logo, kop surat, font PDF
tests/                 Tes otomatis
```

---

© LPP TVRI Stasiun Sumatera Selatan. Aplikasi internal; penggunaan terbatas untuk pegawai.
