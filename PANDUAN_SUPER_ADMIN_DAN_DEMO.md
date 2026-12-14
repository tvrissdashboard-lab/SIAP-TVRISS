# Panduan — Akun Super Admin & Mode Demo

## 1. Pasang
1. Ekstrak zip dan timpa ke folder proyek. `.env` aman.
2. Jalankan `npm install` (tidak ada pustaka baru, tapi aman dijalankan).
3. Di Supabase SQL Editor, jalankan **berurutan**:
   - `migrations/020_produksi_ppk_program.sql` → hasil: tulisan "OK".
   - `migrations/021_akun_super_admin.sql` → **catat `password_sementara_superadmin`** (hanya tampil sekali).
   Bila muncul peringatan RLS, pilih **Run without RLS**.
4. Jalankan `npm run dev`, lalu login dengan username **`superadmin`** dan password sementara tadi. Kamu akan diminta membuat password baru.

## 2. Akun Super Admin
- Melihat dan mengelola **semua** fitur: menu Admin SDM (pegawai, pelatihan, cuti, hak akses, audit), **Pengajuan Produksi**, dan **Kelola Produksi**.
- Hanya Super Admin yang bisa mengangkat, menurunkan, atau menonaktifkan akun **Super Admin** dan **Admin Produksi**. Admin SDM tetap bisa mengatur peran pegawai biasa.
- Admin SDM tidak bisa mereset password Super Admin, karena akun ini tidak terhubung ke data pegawai.
- Fitur baru ke depan: setiap pengecekan "admin" di kode dan SQL harus menyertakan `SUPER_ADMIN`.

## 3. Mode Demo (hanya di akun Super Admin)
Menu **Administrasi → Mode Demo**. Ada dua demo yang terpisah:

| Demo | Bisa menjadi | Yang bisa diuji |
|---|---|---|
| **Pengajuan Cuti** | Budi (PNS), Nadia (PPPK), Hendro (Katim), Siti (Admin SDM), Bambang (Kepala Stasiun) | Ajukan cuti + tanda tangan, persetujuan Katim, nomor surat & PDF surat cuti, tandai TTE, selesai, saldo, kalender, catat manual, hari libur |
| **Pengajuan Produksi** | UM, Produser, Katim Berita/Program, Katim PP (PPK-Program), Verifikator, Bendahara, Operator SAKTI, PPK, Admin Produksi | T1–T12 lengkap: TTE (akun sendiri & "di perangkat ini"), PDF dokumen, SIMKEU, **coret PDF**, SAKTI, bayar, arsip, rekap Excel, Kelola Produksi |

Cara pakai:
1. Klik **Mulai demo**. Bilah ungu muncul di bawah layar.
2. Klik **Sebagai: …** di bilah itu untuk berganti orang. Tidak perlu login ulang.
3. Berkas contoh untuk diunggah bisa diunduh dari kartu demo: berkas T1, KAK, screenshot SIMKEU, bukti CMS, foto KTP contoh, lampiran cuti sakit.
4. Password untuk "TTE di perangkat ini" di demo: **`demo123`**.
5. Klik **Keluar** di bilah untuk kembali ke data asli sebagai Super Admin.
6. Tombol **Reset** di kartu demo mengosongkan data demo tersebut.

### Kenapa data asli tetap bersih?
Selama demo aktif, semua permintaan data dan berkas dibelokkan ke **database tiruan di browser** (IndexedDB). **Tidak ada** yang dikirim ke database atau storage Supabase. Uji otomatis memastikan server tidak menerima satu data pun selama demo.

Yang tetap memakai jaringan asli:
- Sesi login kamu, supaya tidak ter-logout.
- Cek bentrok **bezetting**, yang hanya membaca.

Catatan:
- Data demo tersimpan di browser/komputer yang dipakai. Di laptop lain datanya kosong.
- Me-refresh halaman saat demo membuat kamu keluar demo, tapi data demo tetap ada. Klik **Mulai demo** lagi untuk melanjutkan.
- Arsip "Google Drive" di demo disimpan di browser dan dibuka lewat tombol **Buka arsip (demo)**.
- Admin SDM dan Admin Produksi **tidak** punya menu demo.
