-- ============================================================================
-- 023a — CEK DATA UJI CUTI (HANYA MELIHAT, TIDAK MENGHAPUS APA PUN)
-- ============================================================================
-- Jalankan di Supabase > SQL Editor SEBELUM 023b, misalnya tanggal 31 Desember 2026.
-- Hasilnya adalah daftar pengajuan cuti yang AKAN DIHAPUS oleh 023b:
--   • diajukan lewat aplikasi (sumber = APLIKASI), dan
--   • dibuat sebelum 31 Desember 2026 pukul 00.00 WIB.
-- Catatan "Catat Cuti Manual" dari Admin SDM (sumber = MANUAL) TIDAK ikut dihapus.
--
-- Periksa daftarnya. Kalau ada pengajuan ASLI (bukan uji coba) yang harus dipertahankan,
-- salin kolom "id"-nya ke daftar PENGECUALIAN di file 023b.
-- ============================================================================

select
  p.id,
  p.nama,
  p.nip,
  case p.jenis when 'TAHUNAN' then 'Tahunan' when 'SAKIT' then 'Sakit' when 'MELAHIRKAN' then 'Melahirkan'
               when 'ALASAN_PENTING' then 'Alasan Penting' when 'BESAR' then 'Besar' else 'CLTN' end as jenis,
  to_char(p.tanggal_mulai, 'DD-MM-YYYY') || ' s/d ' || to_char(p.tanggal_selesai, 'DD-MM-YYYY') as tanggal_cuti,
  p.jumlah_hari,
  p.status,
  p.nomor_surat,
  to_char(p.created_at at time zone 'Asia/Jakarta', 'DD-MM-YYYY HH24:MI') as diajukan_pada
from pengajuan_cuti p
where p.sumber = 'APLIKASI'
  and p.created_at < timestamptz '2026-12-31 00:00:00+07'
order by p.created_at;

-- Ringkasan (jalankan terpisah bila ingin melihat jumlahnya saja):
-- select
--   count(*) filter (where sumber = 'APLIKASI' and created_at < timestamptz '2026-12-31 00:00:00+07') as akan_dihapus,
--   count(*) filter (where sumber = 'MANUAL')  as catatan_manual_dipertahankan,
--   count(*) filter (where created_at >= timestamptz '2026-12-31 00:00:00+07') as dibuat_mulai_31_des_dipertahankan
-- from pengajuan_cuti;
