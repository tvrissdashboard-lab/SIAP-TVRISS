# Revisi Pengajuan Produksi (masukan 13–14 Des 2026)

## Pasang
1. Ekstrak zip dan timpa ke folder proyek. `.env` aman. Tidak ada pustaka baru.
2. Supabase SQL Editor → jalankan `migrations/022_produksi_revisi_rab_pajak_gelar.sql` (Run without RLS bila ditanya).
   Hasil yang benar: `kolom_baru_8` = 8, `kolom_gelar_2` = 2, `fungsi_baru_2` = 2.
3. Login `adminproduksi` (atau `superadmin`) → **Kelola Produksi → Hak peran**:
   - beri peran **Produser** ke para produser (boleh banyak orang);
   - beri peran **Operator Pajak** (1 orang).
4. `npm run dev` untuk mencoba, atau pakai **Mode Demo → Demo Pengajuan Produksi**. Data demo lama otomatis dikosongkan karena formatnya berubah.

## Yang berubah
| Bagian | Perubahan |
|---|---|
| T1 | Pilihan **Live / Rekaman**. Live: tanggal siaran = tanggal produksi. Rekaman: isi tanggal siaran (1 tanggal, bisa ditambah) |
| T1 | **Jam mulai** dan **Durasi** dipilih dari daftar; Pukul (mis. 09.00–10.00 WIB) terisi otomatis |
| T1 | **Produser** dipilih dari orang yang diberi peran Produser |
| T1 | **RAB dibuat di SIAP** dengan format A Pra Produksi · B Produksi · C Kebutuhan Produksi · D Pasca Produksi. Baris baku selalu tampil (Rp - bila kosong); UM bisa menambah baris di tiap bagian. Isi Volume × Harga satuan, jumlah otomatis |
| T1 | **PPK-Program** (penanda tangan RAB, Kuitansi, Realisasi) bisa dipilih dari pejabat PPK, Ketua Tim, atau pegawai lain. Bawaannya pemegang peran PPK; pilihan terakhir diingat |
| T1 | Unggah **Treatment** (opsional). Berkas T1 kini cukup disposisi & nota dinas (RAB tidak perlu diunggah lagi) |
| T1 | **Nama & gelar di surat**: gelar disimpan di data pegawai, cukup diisi sekali dan otomatis dipakai di semua pengajuan berikutnya |
| T3 | **Realisasi** memakai format yang sama dengan RAB (awalnya salinan RAB, lalu dikoreksi). Ada peringatan bila baris akun 522151 tidak sama dengan total honor pengisi |
| T3 | **Foto dokumentasi geotag wajib**. Di PDF dicetak di lembar sendiri (4 foto per lembar) tepat setelah Laporan Hasil |
| PDF | Urutan: RAB → Surat Penunjukan → Berita Acara → Kuitansi → Laporan Hasil → **Dokumentasi** → Realisasi |
| T6 | Unggah **Bukti potong pajak** (opsional) sebelum digabung |
| T9 | Operator SAKTI mengisi **Nomor Surat Perintah Bayar (SPBy)** |
| T11 | **Nomor BKU wajib** saat Bendahara menandai lunas |
| Setelah T11 | Bila ada bukti potong pajak: berkas ke **Arsip Drive** dan **Operator Pajak**. Operator Pajak cukup klik **Tandai sudah diproses**, progresnya terlihat di SIAP. Bila tidak ada bukti potong: langsung ke Arsip |
| Rekap Excel | Tambah kolom Jenis, Tanggal Siaran, Total Realisasi, Nomor SPBy, Nomor BKU, status Pajak |

## Gelar pendidikan — siapa mengisi
- **Admin SDM**: Data Pegawai → edit pegawai → isian *Gelar pendidikan* (depan & belakang).
- **Pegawai sendiri**: menu akun (pojok kanan atas) → **Gelar Pendidikan Saya**.
- **UM**: di form pengajuan, tombol **Isi gelar** untuk pejabat yang gelarnya masih kosong. Gelar yang sudah terisi hanya bisa diubah Admin SDM atau orangnya sendiri.

## Nama di Mode Demo Produksi
Sandra (UM) · Rita (Produser) · Eko (Katim Berita) · Ria (Katim Program) · Yeni (Katim KMB) · Rahman, S.Si (PPK: PPK-Program di T3 & cek T10) · Devi (Verifikator) · Rengga (Bendahara) · Anjas (Operator SAKTI) · Yeni (Operator Pajak — orang berbeda dari Yeni Katim KMB) · Admin Produksi. NIP semuanya dummy.

## Tambahan 14 Des (siang)
- **Coretan diteruskan sampai arsip.** Bendahara melihat berkas yang sudah dicoret Verifikator, PPK melihat coretan Verifikator + Bendahara, dan arsip memuat semuanya. Kalau UM mengirim ulang berkas gabungan baru, coretan lama tidak dipakai lagi.
- **Warna coretan per pemeriksa:** Verifikator **merah**, Bendahara **hijau**, PPK **biru** (pena dan stabilo). Di pojok kanan atas halaman yang dicoret tercetak keterangan, mis. "Coretan Verifikator - Devi".
- **Tanggal produksi & tanggal siaran cukup dipilih 1x.** Tanggal langsung tercatat, tanpa tombol "+ Tambah". Kalau produksinya lebih dari 1 hari, pilih tanggal berikutnya lagi.
- Nama demo: UM = **Sandra**, Operator Pajak = **Yeni** (berbeda dari Yeni Katim KMB).
- Tidak ada SQL baru.

## Tambahan 14 Des (sore) — Dashboard Produksi
Menu **Kelola Produksi → tab Dashboard** (tab pertama), untuk Admin Produksi & Super Admin:
- Kotak angka: total pengajuan, sedang diproses, selesai (dibayar), pajak belum diproses, nilai RAB diajukan, nilai sudah dibayar.
- Grafik "Yang sedang diproses ada di tahap mana?" (T1 → T11).
- Grafik pengajuan per bulan produksi (selesai vs sedang diproses) dan per tim (Program/Berita/KMB).
- Tabel pengajuan yang sedang berjalan, diurutkan dari yang paling lama tidak ada perubahan (≥ 7 hari ditandai merah).
- Pilihan tahun produksi. Tidak ada SQL baru.

## Tambahan 17 Des — Pilih tanggal di panel Bezetting (Dashboard TVRI Sumsel)
- Di panel Bezetting ada tombol **‹** (hari sebelumnya), **kotak tanggal**, **›** (hari berikutnya), dan **Hari ini**.
- Pilihan tanggal hanya berlaku di layar pegawai yang memilih; tidak mengubah tampilan pegawai lain.
- Setiap kali web dimuat ulang (refresh), panel otomatis kembali ke bezetting **hari ini**.
- Tanggal yang belum diinput di spreadsheet → tampil "Belum ada data bezetting untuk tanggal ini".
- Tidak perlu mengubah Apps Script (sudah mendukung parameter tgl/bln/thn). Tidak ada SQL baru.
