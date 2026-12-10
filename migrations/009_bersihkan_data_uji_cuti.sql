-- 009: Bersihkan DATA UJI pengajuan cuti sebelum web dipakai resmi.
-- HANYA untuk masa uji coba. Skrip menolak berjalan mulai 1 Januari 2027 agar tidak menghapus data resmi.
--
-- YANG DIHAPUS : semua pengajuan cuti beserta riwayat prosesnya.
-- YANG DIPERTAHANKAN : saldo awal cuti (saldo_cuti_awal) dan log perubahannya, hari libur,
--                      hak Katim/Kasubag, data pegawai, dan tanda tangan tersimpan.
-- Opsional (hapus tanda "--" di bagian bawah): hapus tanda tangan tersimpan agar pegawai membuatnya ulang.

do $$
begin
  if now() >= timestamptz '2027-01-01 00:00:00+07' then
    raise exception 'Skrip ini hanya untuk membersihkan data uji sebelum 1 Januari 2027.';
  end if;
end $$;

delete from cuti_riwayat;
delete from pengajuan_cuti;

-- Opsional: hapus semua tanda tangan tersimpan (pegawai/Katim membuat ulang saat pertama kali mengajukan)
-- delete from tanda_tangan_pegawai;

select
  (select count(*) from pengajuan_cuti)  as sisa_pengajuan_cuti,
  (select count(*) from cuti_riwayat)    as sisa_riwayat,
  (select count(*) from saldo_cuti_awal) as saldo_awal_dipertahankan,
  (select count(*) from tanda_tangan_pegawai) as tanda_tangan_tersimpan;
