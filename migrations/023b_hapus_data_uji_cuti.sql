-- ============================================================================
-- 023b — HAPUS DATA UJI CUTI (masa uji coba sampai 30 Desember 2026)
-- ============================================================================
-- Jalankan di Supabase > SQL Editor tanggal 31 Desember 2026, SETELAH memeriksa hasil 023a.
--
-- YANG DIHAPUS
--   Pengajuan cuti yang diajukan lewat aplikasi (sumber = APLIKASI) dan dibuat
--   sebelum 31 Desember 2026 pukul 00.00 WIB, beserta riwayat prosesnya.
--   Saldo cuti otomatis kembali, karena SIAP menghitung saldo dari daftar pengajuan.
--
-- YANG DIPERTAHANKAN
--   • Catatan "Catat Cuti Manual" dari Admin SDM (sumber = MANUAL), termasuk cuti Januari 2027
--   • Pengajuan yang id-nya dimasukkan ke daftar PENGECUALIAN di bawah
--   • Pengajuan yang dibuat mulai 31 Desember 2026
--   • Saldo awal / kuota (saldo_cuti_awal), hari libur, hak Katim/Kasubag, data pegawai,
--     tanda tangan tersimpan, dan No. HP pegawai
--
-- Pengaman: skrip menolak berjalan mulai 1 Januari 2027 pukul 00.00 WIB.
-- ============================================================================

do $$
declare
  -- Isi id pengajuan ASLI yang TIDAK boleh dihapus (lihat hasil 023a), contoh:
  --   pengecualian text[] := array['CUTI-abc123', 'CUTI-def456'];
  pengecualian text[] := array[]::text[];

  batas      constant timestamptz := timestamptz '2026-12-31 00:00:00+07';
  n_hapus    int;
  n_riwayat  int;
begin
  if now() >= timestamptz '2027-01-01 00:00:00+07' then
    raise exception 'Skrip ini hanya untuk membersihkan data uji sebelum 1 Januari 2027.';
  end if;

  create temp table _uji on commit drop as
    select id from pengajuan_cuti
     where sumber = 'APLIKASI'
       and created_at < batas
       and not (id = any(pengecualian));

  delete from cuti_riwayat where pengajuan_id in (select id from _uji);
  get diagnostics n_riwayat = row_count;
  delete from pengajuan_cuti where id in (select id from _uji);
  get diagnostics n_hapus = row_count;

  raise notice 'Dihapus: % pengajuan uji coba, % baris riwayat. Dikecualikan: % id.',
    n_hapus, n_riwayat, coalesce(array_length(pengecualian, 1), 0);
end $$;

-- Hasil akhir (seharusnya: sisa_uji_coba = 0)
select
  (select count(*) from pengajuan_cuti where sumber = 'APLIKASI' and created_at < timestamptz '2026-12-31 00:00:00+07') as sisa_uji_coba,
  (select count(*) from pengajuan_cuti where sumber = 'MANUAL') as catatan_manual_dipertahankan,
  (select count(*) from pengajuan_cuti) as total_pengajuan_tersisa,
  (select count(*) from saldo_cuti_awal) as saldo_awal_dipertahankan;
