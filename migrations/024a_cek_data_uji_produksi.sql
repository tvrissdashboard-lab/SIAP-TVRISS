-- ============================================================================
-- 024a — CEK DATA UJI PENGAJUAN PRODUKSI (HANYA MELIHAT, TIDAK MENGHAPUS APA PUN)
-- ============================================================================
-- Jalankan di Supabase > SQL Editor SEBELUM 024b, misalnya tanggal 31 Desember 2026.
--
-- HASIL 1 (jalankan blok pertama): pengajuan produksi yang AKAN DIHAPUS oleh 024b,
--   yaitu semua pengajuan yang dibuat sebelum 31 Desember 2026 pukul 00.00 WIB.
--   Kalau ada pengajuan ASLI yang harus dipertahankan, salin kolom "id"-nya
--   ke daftar PENGECUALIAN di file 024b.
--
-- HASIL 2 (blok kedua, hapus tanda "--" lalu jalankan terpisah): data pengisi acara
--   tersimpan (nama, NIK, rekening) yang dibuat selama uji coba.
-- ============================================================================

select
  p.id,
  p.nomor,
  p.acara,
  p.um_nama as um,
  p.status,
  p.tanggal_produksi,
  (select count(*) from produksi_pengisi x where x.pengajuan_id = p.id) as jml_pengisi,
  to_char(p.created_at at time zone 'Asia/Jakarta', 'DD-MM-YYYY HH24:MI') as dibuat_pada
from produksi_pengajuan p
where p.created_at < timestamptz '2026-12-31 00:00:00+07'
order by p.created_at;

-- HASIL 2: data pengisi acara tersimpan dari masa uji coba
-- select o.id, o.nama, o.nik, o.bank, o.no_rek,
--        to_char(o.updated_at at time zone 'Asia/Jakarta', 'DD-MM-YYYY HH24:MI') as terakhir_diubah
-- from produksi_orang o
-- where o.updated_at < timestamptz '2026-12-31 00:00:00+07'
-- order by o.nama;
