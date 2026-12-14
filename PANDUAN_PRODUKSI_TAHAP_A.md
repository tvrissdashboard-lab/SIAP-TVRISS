# Panduan Pemasangan — Pengajuan Produksi Tahap A (T1–T4)

> Fitur Produksi **belum terlihat** oleh UM dan pejabat sampai Admin Produksi merilisnya.
> Jadi aman dipasang dan di-deploy kapan saja.

---

## Langkah 1 — Pasang kode
1. Ekstrak zip terbaru, salin isinya ke folder proyek (timpa semua). `.env` tidak ikut tertimpa.
2. `npm install`

## Langkah 2 — Jalankan SQL 016
1. Supabase → **SQL Editor → New query**.
2. Tempel isi `migrations/016_pengajuan_produksi_tahap_a.sql` → **Run** (bila muncul peringatan, pilih **Run without RLS**).
3. Laporan:
   - `password_sementara_adminproduksi` → **catat password ini** (hanya muncul sekali).
   - `jumlah_tabel_produksi` = 7, `bucket_produksi_publik` = false, `tanggal_rilis_produksi` = 2099-12-31 (belum dijadwalkan).

## Langkah 3 — Siapkan Admin Produksi
1. `npm run dev` → login **username `adminproduksi`** + password sementara tadi → wajib ganti password.
2. Menu **Kelola Produksi → Hak peran**, beri hak:
   - **UM** (boleh beberapa orang)
   - **PPK** (isi jabatan di surat, mis. *PPK-Program Berita*)
   - **Bendahara**
   - Verifikator & Operator SAKTI boleh diisi sekarang (dipakai mulai Tahap B/C).
3. Pastikan **Ketua Tim** Program/Berita/KMB sudah ada di menu Hak Akses Pejabat Cuti (Admin SDM) — dipakai untuk mengisi Katim otomatis.

## Langkah 4 — Uji coba (sebelum dirilis)
Admin Produksi bisa memakai semua fitur sebelum rilis. Untuk mencoba alur UM, rilis dulu lalu tarik lagi:
1. **Kelola Produksi → Rilis fitur → Rilis sekarang**.
2. Login sebagai UM → **Pengajuan Produksi → Pengajuan baru** → isi T1–T2, unggah Berkas T1 & KAK → **Lanjut ke Dokumen & TTE**.
3. Tambah pengisi acara → TTE-1 & TTE-2 (di perangkat UM).
4. Persetujuan pejabat: **TTE di perangkat ini** (pejabat mengetik password SIAP-nya sendiri) atau pejabat membuka akunnya → **Setujui (saya)**.
5. **Tandai siap diunggah ke SIMKEU** → **Unduh PDF lengkap**.
6. Selesai uji: **Rilis fitur → Tarik kembali**. Pengajuan uji bisa **Dibatalkan** (tercatat di riwayat).

## Langkah 5 — Deploy
```
git add -A
git commit -m "Pengajuan Produksi Tahap A (T1-T4)"
git push
npm run deploy
```

---

## Ringkasan aturan Tahap A
- 1 acara = 1 pengajuan; nomor otomatis **PRD-TTTTBB-0001**.
- Admin SDM **tidak bisa** melihat data produksi. Kepala Stasiun, PPK, Bendahara, Admin Produksi melihat semua; UM melihat miliknya; Produser & Katim melihat yang mencantumkan namanya.
- TTE pejabat **hanya** lewat persetujuan pejabat itu sendiri (password di perangkat UM, atau dari akunnya). UM tidak bisa mengisi persetujuan atas nama orang lain.
- Status **Siap diunggah ke SIMKEU** dikunci server sampai 5 pejabat & semua pengisi acara sudah tanda tangan.
- UM bisa mengedit saat tahap Dokumen (persetujuan lisan produser) — tercatat di riwayat. Batal = status *Dibatalkan* + alasan.
- Data pengisi acara (NIK, rekening, KTP) tersimpan dan bisa **dipanggil ulang** di produksi berikutnya.

## Menyusul
- **Tahap B**: ceklis SIMKEU + screenshot, gabung berkas, Verifikator & cek Bendahara (pratinjau + coret PDF, ACC/Tolak).
- **Tahap C**: SAKTI, PPK, pembayaran, notifikasi, arsip Google Drive, rekap Excel bulanan.
- **Tahap D**: cek bentrok bezzeting (butuh `Code.gs`).
