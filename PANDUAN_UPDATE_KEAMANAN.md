# Panduan Update Keamanan SIAP TVRI Sumsel (Langkah demi Langkah)

> **Baca dulu:** setelah SQL 010 dijalankan, web versi lama yang sedang online **berhenti bisa login**, karena versi lama membaca password langsung dari database dan pintu itu sekarang ditutup. Jadi **langkah 3 sampai 6 dikerjakan dalam satu waktu**, sebaiknya saat sepi (misalnya malam atau akhir pekan). Totalnya sekitar 30–45 menit.

---

## Langkah 0 — Cadangkan data (5 menit)
1. Login ke SIAP sebagai **Admin**.
2. Buka **Pengaturan System**, lalu klik **Ekspor Backup Data**. Simpan file JSON-nya.

## Langkah 1 — Pasang kode baru (5 menit)
1. Ekstrak `SIAP-TVRISS-keamanan.zip`.
2. Salin **semua isinya** ke folder proyek Anda dan pilih **timpa (replace)** bila ditanya.
   File `.env` milik Anda **tidak ikut tertimpa**, karena memang tidak ada di dalam zip.
3. Hapus 2 file lama yang sudah tidak dipakai (menyalin tidak otomatis menghapusnya):
   - `src/components/LoginModal.tsx`
   - `metadata.json`

## Langkah 2 — Pasang ulang paket (2 menit)
Buka terminal di folder proyek, lalu jalankan:
```
npm install
```
Paket yang tidak dipakai (express, @google/genai, dotenv) otomatis ikut terhapus.

## Langkah 3 — Jalankan SQL keamanan di Supabase (5 menit)
1. Pastikan SQL **004 sampai 008** sudah pernah dijalankan (dari tahap cuti sebelumnya).
2. Buka **Supabase Dashboard → SQL Editor → New query**.
3. Salin seluruh isi `migrations/010_keamanan_login_dan_akses.sql`, tempel, lalu klik **Run**.
4. Di bagian bawah muncul satu baris laporan. Pastikan:
   - `akun_admin_ada` = **1**
   - `sisa_aturan_allow_all` = **0**
   - `status_bucket` = keduanya **privat**
   - `sudah_pindah_ke_auth` masih **0**. Itu normal: akun pindah sendiri saat pemiliknya login.

## Langkah 4 — Matikan pendaftaran akun dari luar (1 menit)
1. Buka **Supabase → Authentication → Sign In / Providers**.
2. Pastikan **Email** dalam keadaan *Enabled*.
3. Matikan **Allow new users to sign up**, lalu **Save**.
   (Akun SIAP dibuat oleh sistem, bukan lewat pendaftaran mandiri.)

## Langkah 5 — Uji di komputer sendiri (15 menit)
```
npm run dev
```
Buka `http://localhost:3000/SIAP-TVRISS/`, lalu cek satu per satu:
- [ ] Login **admin** dengan password lama. Jendela **Wajib Ganti Password** muncul; buat password baru, lalu login lagi.
- [ ] Login dengan akun pegawai uji. Password lama (tanggal lahir) masih bisa dipakai, lalu diminta membuat password baru.
- [ ] Ajukan cuti sebagai pegawai → setujui sebagai Katim → proses sebagai Admin.
- [ ] Buka lampiran atau surat dokter (dari halaman Katim dan Admin) dan unduh PDF cuti.
- [ ] Buka sertifikat di halaman Sertifikat.
- [ ] Sebagai Admin: **Reset password** seorang pegawai. Password sementara muncul satu kali; coba login dengannya.

Kalau ada yang gagal, **jangan lanjut ke langkah 6**. Kirimkan tangkapan layar pesan galatnya.

## Langkah 6 — Terbitkan ke web (3 menit)
```
npm run deploy
```
Lalu simpan perubahan ke GitHub (supaya ping *keep-alive* yang baru ikut terpakai):
```
git add -A
git commit -m "Keamanan: login Supabase Auth, RLS per peran, bucket privat, percepat halaman"
git push
```

## Langkah 7 — Beri tahu pegawai
Contoh pesan:
> "SIAP sudah diperbarui. Login seperti biasa dengan NIP dan password lama. Setelah itu Anda akan diminta membuat password baru (minimal 8 karakter). Jika lupa password, hubungi Admin SDM untuk reset."

---

## Yang berubah untuk pengguna
| Sebelum | Sesudah |
|---|---|
| Pegawai tidak bisa mengganti password sendiri | Semua pegawai bisa, lewat menu Ganti Password |
| Login pertama tidak dipaksa ganti password | Wajib ganti di login pertama dan setelah reset |
| Reset Admin = kembali ke tanggal lahir | Reset Admin = password sementara **acak**, ditampilkan sekali |
| Menyimpan data pegawai diam-diam mereset password & peran | Sudah diperbaiki |
| Pegawai bisa melihat seluruh audit log | Pegawai hanya melihat log miliknya |
| Lampiran & surat dokter bisa dibuka siapa saja yang punya link | Hanya yang berhak, lewat link sementara 10 menit |

## Bila terjadi masalah
- **"Server login belum siap"** saat login → SQL 010 belum dijalankan, atau gagal. Ulangi langkah 3.
- **"Password benar, tetapi sesi login gagal dibuat"** → periksa langkah 4: provider Email harus *Enabled*.
- **Berkas tidak bisa dibuka** → pastikan Anda login dengan akun yang berhak (pemilik, Katim tim, Admin, atau Kepsta).
