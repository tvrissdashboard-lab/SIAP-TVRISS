-- ============================================================================
-- 024b — HAPUS DATA UJI PENGAJUAN PRODUKSI (masa uji coba sampai 30 Desember 2026)
-- ============================================================================
-- Jalankan di Supabase > SQL Editor tanggal 31 Desember 2026, SETELAH memeriksa hasil 024a.
--
-- YANG DIHAPUS
--   • Pengajuan produksi yang dibuat sebelum 31 Desember 2026 pukul 00.00 WIB, beserta
--     isinya: pengisi acara, tanda tangan pejabat, riwayat, dan catatan pemeriksaan.
--   • (bisa dimatikan) Data pengisi acara tersimpan (nama, NIK, rekening, KTP) dari masa
--     uji coba yang tidak dipakai lagi oleh pengajuan yang tersisa.
--
-- YANG DIPERTAHANKAN
--   • Pengajuan yang id-nya dimasukkan ke daftar PENGECUALIAN di bawah
--   • Pengajuan yang dibuat mulai 31 Desember 2026
--   • Hak peran produksi (UM, Verifikator, Bendahara, dll.), tanggal rilis, pengaturan arsip,
--     data pegawai & gelar, akun, dan data cuti
--   • Nomor pengajuan: mulai Januari otomatis dari PRD-202701-0001
--
-- TIDAK TERHAPUS OTOMATIS (hapus manual bila perlu)
--   • File unggahan di Supabase Storage (bucket produksi, folder p/...)
--   • PDF arsip uji coba di Google Drive
--
-- Pengaman: skrip menolak berjalan mulai 1 Januari 2027 pukul 00.00 WIB.
-- ============================================================================

do $$
declare
  -- Isi id pengajuan ASLI yang TIDAK boleh dihapus (lihat hasil 024a), contoh:
  --   pengecualian text[] := array['abc123', 'def456'];
  pengecualian text[] := array[]::text[];

  -- Ganti menjadi false bila data pengisi acara tersimpan ingin dipertahankan
  hapus_data_pengisi boolean := true;

  batas      constant timestamptz := timestamptz '2026-12-31 00:00:00+07';
  n_hapus    int;
  n_orang    int := 0;
begin
  if now() >= timestamptz '2027-01-01 00:00:00+07' then
    raise exception 'Skrip ini hanya untuk membersihkan data uji sebelum 1 Januari 2027.';
  end if;

  -- pengisi, persetujuan, riwayat, dan pemeriksaan ikut terhapus (on delete cascade)
  delete from produksi_pengajuan
   where created_at < batas
     and not (id = any(pengecualian));
  get diagnostics n_hapus = row_count;

  if hapus_data_pengisi then
    delete from produksi_orang o
     where o.updated_at < batas
       and not exists (select 1 from produksi_pengisi x where x.orang_id = o.id);
    get diagnostics n_orang = row_count;
  end if;

  raise notice 'Dihapus: % pengajuan produksi uji coba, % data pengisi tersimpan. Dikecualikan: % id.',
    n_hapus, n_orang, coalesce(array_length(pengecualian, 1), 0);
end $$;

-- Hasil akhir (seharusnya: sisa_uji_coba = 0 bila tidak ada pengecualian)
select
  (select count(*) from produksi_pengajuan where created_at < timestamptz '2026-12-31 00:00:00+07') as sisa_uji_coba,
  (select count(*) from produksi_pengajuan) as total_pengajuan_tersisa,
  (select count(*) from produksi_orang) as data_pengisi_tersimpan,
  (select count(*) from produksi_akses where status = 'AKTIF') as hak_peran_dipertahankan;
