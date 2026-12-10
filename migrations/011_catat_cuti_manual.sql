-- ============================================================================
-- 011 — CATAT CUTI MANUAL (cuti yang sudah disetujui di luar aplikasi)
-- ============================================================================
-- Jalankan SEKALI di Supabase Dashboard > SQL Editor, SETELAH migrasi 010.
-- Aman dijalankan ulang.
--
-- Menambah penanda "sumber" pada pengajuan cuti:
--   APLIKASI = diajukan pegawai lewat SIAP (bawaan)
--   MANUAL   = dicatat Admin SDM untuk cuti yang diajukan di luar aplikasi
--             (Sudah disetujui = Selesai; Masih menunggu = saldo dicadangkan sampai
--              Admin menandai Disetujui / Tidak Disetujui. Tanpa PDF / tanda tangan.)
-- Hanya Admin yang bisa membuat catatan MANUAL; pengajuan pegawai selalu APLIKASI.
-- ============================================================================

begin;

alter table pengajuan_cuti add column if not exists sumber text not null default 'APLIKASI';
alter table pengajuan_cuti drop constraint if exists pengajuan_cuti_sumber_check;
alter table pengajuan_cuti add constraint pengajuan_cuti_sumber_check check (sumber in ('APLIKASI', 'MANUAL'));

-- Migrasi 010 membatasi kolom yang boleh dibaca; kolom baru perlu diizinkan.
grant select (sumber) on pengajuan_cuti to authenticated;

-- Selain Admin, sumber selalu APLIKASI dan tidak bisa diubah.
create or replace function public.siap__jaga_sumber_cuti() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.siap_is_admin() then return new; end if;
  if tg_op = 'INSERT' then
    new.sumber := 'APLIKASI';
  else
    new.sumber := old.sumber;
  end if;
  return new;
end $$;
drop trigger if exists trg_siap_sumber_cuti on pengajuan_cuti;
create trigger trg_siap_sumber_cuti before insert or update on pengajuan_cuti
  for each row execute function public.siap__jaga_sumber_cuti();

commit;

-- LAPORAN
select
  (select count(*) from pengajuan_cuti) as jumlah_pengajuan_cuti,
  (select count(*) from pengajuan_cuti where sumber = 'MANUAL') as dicatat_manual,
  (select count(*) from information_schema.columns where table_name = 'pengajuan_cuti' and column_name = 'sumber') as kolom_sumber_ada;
