# Panduan Rilis Fitur Cuti (Langkah demi Langkah)

> Kerjakan **setelah** Panduan Update Keamanan (SQL 010) selesai.
> Fitur cuti untuk pegawai mengikuti **tanggal rilis** (SQL 015). Jalankan SQL 015 **sebelum** deploy.

---

## Langkah 1 — Pasang kode terbaru
1. Ekstrak zip terbaru, salin isinya ke folder proyek (timpa). File `.env` tidak ikut tertimpa.
2. Jalankan `npm install`.

## Langkah 2 — Jalankan SQL 011 (Catat Cuti Manual)
1. Supabase → **SQL Editor → New query**.
2. Tempel isi `migrations/011_catat_cuti_manual.sql`, lalu klik **Run**.
3. Di laporan, `kolom_sumber_ada` harus **1**.

## Langkah 3 — ⚠️ Jalankan SQL 009 (pembersih data uji cuti)
**WAJIB sebelum SQL 012 dan sebelum deploy.**
SQL 009 **menghapus semua pengajuan cuti** (data uji coba). Saldo awal, log saldo, dan hari libur **tidak** dihapus.

1. Supabase → **SQL Editor → New query**.
2. Tempel isi `migrations/009_bersihkan_data_uji_cuti.sql`, lalu klik **Run**.
3. SQL ini menolak berjalan mulai **1 Januari 2027**, jadi jalankan sebelum tanggal itu.

> Jika urutannya terbalik (SQL 012 dulu, baru SQL 009), cuti Januari yang dicatat SQL 012 ikut terhapus.
> Kalau itu terjadi, cukup jalankan SQL 012 sekali lagi.

## Langkah 4 — Jalankan SQL 012 (kuota 2027 + cuti Januari + pensiun)
Isi SQL ini diambil dari file SDM `REKAP_SISA_CUTI.xlsx` dan `REKAP_CUTI_2027.xlsx` (10 Des 2026).

1. Supabase → **SQL Editor → New query**.
2. Tempel isi `migrations/012_kuota_cuti_2027.sql`, lalu klik **Run**.
3. Periksa laporannya:
   - **RINGKASAN**: `Saldo 2027 terisi: 151 dari 151`.
   - **SELISIH dengan angka SDM**: harus **tidak ada** baris ini.
   - **CUTI JANUARI 2027 TERCATAT**: 10 baris (Abdur Rahman berstatus MENUNGGU).
   - **PENSIUN / PINDAH (nonaktif)**: Aristasari, Mahmud, Ahmad Zultoyo, Mulyani, Lisbara Risqi, Eflianty Analisa — semua `nonaktif`.
   - **PEGAWAI AKTIF TANPA SALDO 2027**: hanya Kepala Stasiun (memang dikosongkan).
   - **AKUN PEGAWAI KONTRAK**: Adi Gunawan dan M. Rifqi, beserta username login-nya.
   - **PERIKSA: pegawai nonaktif masih punya hak pejabat**: sebaiknya kosong. Kalau ada, cabut di menu Hak Akses.

Yang dilakukan SQL 012:
- Saldo 2027 setiap pegawai diisi sehingga sisa akhirnya **sama persis** dengan angka SDM
  (angka SDM sudah dipotong cuti Januari, jadi cuti Januari tidak terpotong dua kali).
- 10 cuti Januari dicatat sebagai **cuti manual**: 9 sudah disetujui, 1 masih menunggu (Abdur Rahman, saldo dicadangkan).
- 5 pegawai pensiun dan 1 pegawai pindah dinonaktifkan (tidak bisa login; data lama tetap tersimpan).
- Pegawai kontrak tidak diberi saldo; cutinya dicatat manual oleh Admin SDM.
- Cuti Desember 2026 **tidak** dicatat (sudah ditutup dan sudah dipotong SDM).
- Aman dijalankan ulang.

## Langkah 4b — Jalankan SQL 013 (perbaikan login)
1. **New query** → tempel isi `migrations/013_perbaiki_cek_password_lama.sql` → **Run**.
2. Laporan: `rumus_lama_cocok` harus **true**, `akun_terkunci` **0**.
3. Setelah ini, semua akun lama bisa login dengan password lamanya.

## Langkah 4c — Jalankan SQL 014 (sisa cuti 2026 sesuai SDM)
1. **New query** → tempel isi `migrations/014_sisa_cuti_2026_sesuai_sdm.sql` → **Run**.
2. Laporan: `Saldo 2026 disamakan: 151 pegawai`, dan **tidak ada** baris SELISIH.
3. Hasil: selama Desember 2026 tampil sisa cuti 2026; mulai 1 Januari 2027 otomatis sisa 2026 + 12.

## Langkah 4d — Jalankan SQL 015 (tanggal rilis cuti)
1. **New query** → tempel isi `migrations/015_tanggal_rilis_cuti.sql` → **Run**.
2. Laporan: `tanggal_rilis_pegawai = 2026-12-12`, status **BELUM RILIS**.
3. Admin SDM langsung bisa memakai fitur cuti; pegawai lain baru melihatnya mulai 12 Desember 2026.
4. Mengubah tanggal: login Admin → **Pengaturan System** → kartu **Rilis Fitur Cuti untuk Pegawai**
   → pilih tanggal → **Simpan tanggal** (menunda/memajukan), atau **Rilis sekarang**.

## Langkah 5 — Cek dan lengkapi
1. `npm run dev` → login sebagai **Admin SDM**.
2. **Kalender Cuti** → Januari 2027: 10 nama tampil dengan warna sesuai jenisnya.
3. **Saldo & Kalender Cuti** → cek beberapa pegawai, cocokkan dengan rekap SDM.
4. Saldo Kepala Stasiun: isi manual setelah datanya ada dari SDM.

## Langkah 6 — Terbitkan
```
npm run deploy
git add -A
git commit -m "Cuti: kuota 2027, cuti manual, warna kalender"
git push
```

---

## Cara memakai Catat Cuti Manual (sehari-hari)
Untuk cuti yang diajukan **di luar aplikasi** (kertas, WhatsApp, dsb.).

1. **Proses Cuti Pegawai** → tombol **Catat Cuti Manual**.
2. Pilih pegawai, jenis cuti, tanggal mulai dan selesai.
3. Pilih **Status persetujuan**:
   - **Sudah disetujui** → langsung Selesai, saldo terpotong (khusus Cuti Tahunan).
   - **Masih menunggu** → tampil kuning di kalender, saldo **dicadangkan** (sisa yang terlihat sudah berkurang).
4. Isi dasar pencatatan → **Catat Cuti**.

Untuk yang **Masih menunggu**, setelah ada keputusan pimpinan buka catatannya di tab **Perlu Tindakan**:
- **Tandai Disetujui** → status Selesai, saldo terpotong permanen.
- **Tidak disetujui / ditangguhkan** → isi catatan → saldo yang dicadangkan **kembali**.

Salah catat cuti yang sudah Selesai? Buka catatannya → **Batalkan cuti yang sudah selesai** (saldo kembali, riwayat tetap ada).

---

### Ringkasan urutan
**SQL 011 → ⚠️ SQL 009 → SQL 012 → SQL 013 → SQL 014 → SQL 015 → cek → deploy**
