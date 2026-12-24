# Bersih-bersih data uji coba — 31 Desember 2026

Uji coba web berlangsung sampai **30 Desember 2026**. Tanggal **31 Desember**, jalankan langkah berikut
di Supabase > SQL Editor, supaya mulai 1 Januari 2027 SIAP dipakai dengan data bersih.

| Urutan | File | Fungsi |
|---|---|---|
| 1 | `023a_cek_data_uji_cuti.sql` | Lihat daftar pengajuan cuti uji coba (tidak menghapus) |
| 2 | `023b_hapus_data_uji_cuti.sql` | Hapus pengajuan cuti uji coba |
| 3 | `024a_cek_data_uji_produksi.sql` | Lihat daftar pengajuan produksi uji coba (tidak menghapus) |
| 4 | `024b_hapus_data_uji_produksi.sql` | Hapus pengajuan produksi uji coba |

**Sebelum menjalankan file "b":** periksa hasil file "a". Kalau ada pengajuan **asli** (bukan uji coba),
salin kolom `id`-nya ke baris `pengecualian` di file "b", contoh: `array['id1', 'id2']`.

**Tetap aman:** Catat Cuti Manual dari SDM (termasuk cuti Januari), kuota cuti 2027, data pegawai & gelar,
akun & password, tanda tangan tersimpan, hak peran produksi, pengaturan rilis & arsip, dan semua data yang dibuat mulai 31 Desember.

**Hapus manual bila ingin benar-benar bersih (opsional):**
- File unggahan uji coba di Supabase > Storage (folder `p/` untuk produksi, lampiran cuti).
- PDF arsip uji coba di Google Drive.

Kedua file "b" **menolak berjalan mulai 1 Januari 2027**, supaya data resmi tidak ikut terhapus.
