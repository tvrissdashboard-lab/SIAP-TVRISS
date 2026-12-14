-- ============================================================================
-- 019 — PENGAJUAN PRODUKSI · TAHAP D (cek bentrok dengan Bezetting)
-- ============================================================================
-- Jalankan SETELAH 018. Aman dijalankan ulang.
--   * Kolom cek_bezetting: hasil cek bentrok terakhir (disimpan saat UM lanjut ke T3)
--   * Setelan PRODUKSI_BEZETTING_URL: alamat Apps Script bezetting (default = sama dgn dashboard)
--   * Semua setelan PRODUKSI_* boleh diatur Admin Produksi (Admin SDM tetap tidak bisa)
-- ============================================================================
begin;

alter table produksi_pengajuan add column if not exists cek_bezetting jsonb;

insert into app_settings (key, value, updated_at, updated_by)
values ('PRODUKSI_BEZETTING_URL', '', now(), 'SQL 019')
on conflict (key) do nothing;

drop policy if exists siap_produksi_rilis_tambah on app_settings;
drop policy if exists siap_produksi_rilis_ubah on app_settings;
create policy siap_produksi_rilis_tambah on app_settings for insert to authenticated
  with check (key like 'PRODUKSI\_%' and (select public.siap_produksi_admin()));
create policy siap_produksi_rilis_ubah on app_settings for update to authenticated
  using (key like 'PRODUKSI\_%' and (select public.siap_produksi_admin()))
  with check (key like 'PRODUKSI\_%' and (select public.siap_produksi_admin()));

commit;

select
  (select count(*) from information_schema.columns where table_name = 'produksi_pengajuan' and column_name = 'cek_bezetting') as kolom_cek_bezetting_1,
  (select count(*) from app_settings where key = 'PRODUKSI_BEZETTING_URL') as setelan_bezetting_1;
