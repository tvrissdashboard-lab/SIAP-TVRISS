-- ============================================================================
-- 015 — TANGGAL RILIS FITUR CUTI UNTUK PEGAWAI
-- ============================================================================
-- Jalankan SEBELUM deploy. Aman dijalankan ulang (tanggal yang sudah diubah
-- Admin dari web tidak ditimpa).
--
-- * Admin SDM / Super Admin: fitur cuti langsung bisa dipakai.
-- * Pegawai, Katim, Kepala Stasiun: menu cuti baru muncul mulai tanggal rilis
--   (awal: 12 Desember 2026, pukul 00.00 WIB).
-- * Tanggal bisa dimajukan ("Rilis sekarang") atau ditunda kapan saja dari menu
--   Pengaturan System > Rilis Fitur Cuti untuk Pegawai — tanpa deploy ulang.
-- * Selama belum rilis, server juga menolak pengajuan cuti dari non-Admin.
-- ============================================================================

begin;

insert into app_settings (key, value, updated_at, updated_by)
values ('CUTI_RILIS_PEGAWAI', '2026-12-12', now(), 'SQL 015')
on conflict (key) do nothing;

create or replace function public.siap__jaga_rilis_cuti() returns trigger
language plpgsql security definer set search_path = public as $$
declare v text;
begin
  if auth.uid() is null or public.siap_is_admin() then return new; end if;
  select btrim(value) into v from app_settings where key = 'CUTI_RILIS_PEGAWAI';
  if v ~ '^\d{4}-\d{2}-\d{2}$' and (now() at time zone 'Asia/Jakarta')::date < v::date then
    raise exception 'Fitur cuti belum dibuka untuk pegawai (mulai %).', to_char(v::date, 'DD-MM-YYYY');
  end if;
  return new;
end $$;
drop trigger if exists trg_siap_rilis_cuti on pengajuan_cuti;
create trigger trg_siap_rilis_cuti before insert on pengajuan_cuti
  for each row execute function public.siap__jaga_rilis_cuti();

commit;

-- LAPORAN
select key, value as tanggal_rilis_pegawai, updated_by,
       case when (now() at time zone 'Asia/Jakarta')::date >= value::date then 'SUDAH RILIS' else 'BELUM RILIS' end as status
from app_settings where key = 'CUTI_RILIS_PEGAWAI';
