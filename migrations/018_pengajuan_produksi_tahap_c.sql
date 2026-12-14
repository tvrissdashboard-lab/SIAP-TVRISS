-- ============================================================================
-- 018 — PENGAJUAN PRODUKSI · TAHAP C (T9–T12)
-- ============================================================================
-- Jalankan SETELAH 017. Aman dijalankan ulang.
--
--   T9   Input SAKTI   : Operator SAKTI mengisi nomor pembayaran / nomor upload SAKTI
--   T10  Cek PPK       : PPK periksa (bisa coret PDF) -> ACC, atau kembalikan ke T9 / T6 / T3
--   T11  Pembayaran    : Bendahara unggah bukti bayar (CMS / transfer, 1 file atau lebih) -> SELESAI
--   T12  Arsip         : PDF final dikirim ke Google Drive lewat Apps Script; link disimpan
--
-- Status baru: CEK_PPK, PEMBAYARAN, SELESAI.
-- Semua langkah T9–T12 hanya lewat fungsi (RPC), tidak bisa diubah langsung dari tabel.
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- A. Kolom & status baru
-- ----------------------------------------------------------------------------
alter table produksi_pengajuan add column if not exists sakti_nomor text;
alter table produksi_pengajuan add column if not exists sakti_catatan text;
alter table produksi_pengajuan add column if not exists sakti_oleh text;
alter table produksi_pengajuan add column if not exists sakti_at timestamptz;
alter table produksi_pengajuan add column if not exists berkas_bayar jsonb not null default '[]'::jsonb;
alter table produksi_pengajuan add column if not exists bayar_catatan text;
alter table produksi_pengajuan add column if not exists bayar_oleh text;
alter table produksi_pengajuan add column if not exists selesai_at timestamptz;
alter table produksi_pengajuan add column if not exists arsip_url text;
alter table produksi_pengajuan add column if not exists arsip_at timestamptz;

alter table produksi_pengajuan drop constraint if exists produksi_pengajuan_status_check;
alter table produksi_pengajuan add constraint produksi_pengajuan_status_check check (status in
  ('DRAF', 'DOKUMEN', 'SIAP_SIMKEU', 'KEMBALI_T6', 'VERIFIKASI', 'CEK_BENDAHARA', 'INPUT_SAKTI',
   'CEK_PPK', 'PEMBAYARAN', 'SELESAI', 'DIBATALKAN'));

alter table produksi_pemeriksaan drop constraint if exists produksi_pemeriksaan_tahap_check;
alter table produksi_pemeriksaan add constraint produksi_pemeriksaan_tahap_check check (tahap in ('VERIFIKATOR', 'BENDAHARA', 'PPK'));
alter table produksi_pemeriksaan drop constraint if exists produksi_pemeriksaan_tujuan_check;
alter table produksi_pemeriksaan add constraint produksi_pemeriksaan_tujuan_check check (tujuan in ('T9', 'T6', 'T3'));

-- ----------------------------------------------------------------------------
-- B. Akses (diperbarui)
-- ----------------------------------------------------------------------------
-- Operator SAKTI melihat pengajuan yang sudah sampai tahap SAKTI
create or replace function public.siap_produksi_boleh_lihat(p_id text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.siap_produksi_lihat_semua()
      or exists (select 1 from produksi_pengajuan p
                 where p.id = p_id
                   and (public.siap_employee_id() in (p.um_id, p.produser_id, p.katim_id)
                        or (p.pernah_verifikasi and public.siap_produksi_peran('VERIFIKATOR'))
                        or ((p.status in ('INPUT_SAKTI', 'CEK_PPK', 'PEMBAYARAN', 'SELESAI') or p.sakti_nomor is not null)
                            and public.siap_produksi_peran('OPERATOR_SAKTI'))))
$$;

drop policy if exists siap_baca on produksi_pengajuan;
create policy siap_baca on produksi_pengajuan for select to authenticated
  using ((select public.siap_produksi_lihat_semua())
         or (select public.siap_employee_id()) in (um_id, produser_id, katim_id)
         or (pernah_verifikasi and (select public.siap_produksi_peran('VERIFIKATOR')))
         or ((status in ('INPUT_SAKTI', 'CEK_PPK', 'PEMBAYARAN', 'SELESAI') or sakti_nomor is not null)
             and (select public.siap_produksi_peran('OPERATOR_SAKTI'))));

-- Pemeriksa yang sedang memegang berkas (+ PPK di T10)
create or replace function public.siap_produksi_boleh_periksa(p_id text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from produksi_pengajuan p
                 where p.id = p_id
                   and ((p.status = 'VERIFIKASI' and public.siap_produksi_peran('VERIFIKATOR'))
                     or (p.status = 'CEK_BENDAHARA' and public.siap_produksi_peran('BENDAHARA'))
                     or (p.status = 'CEK_PPK' and public.siap_produksi_peran('PPK'))))
$$;

-- Bendahara boleh unggah bukti bayar selama T11
create or replace function public.siap_produksi_boleh_bayar(p_id text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from produksi_pengajuan p
                 where p.id = p_id and p.status = 'PEMBAYARAN'
                   and (public.siap_produksi_peran('BENDAHARA') or public.siap_produksi_admin()))
$$;

create or replace function public.siap_produksi_boleh_berkas(p_name text, p_tulis boolean) returns boolean
language sql stable security definer set search_path = public as $$
  select case split_part(p_name, '/', 1)
    when 'p' then case
      when not p_tulis then public.siap_produksi_boleh_lihat(split_part(p_name, '/', 2))
      when split_part(p_name, '/', 3) = 'coretan' then public.siap_produksi_boleh_periksa(split_part(p_name, '/', 2))
      when split_part(p_name, '/', 3) = 'bayar' then public.siap_produksi_boleh_bayar(split_part(p_name, '/', 2))
      else public.siap_produksi_boleh_unggah(split_part(p_name, '/', 2)) end
    when 'o' then public.siap_produksi_peserta()
    else false end
$$;

-- ----------------------------------------------------------------------------
-- C. Penjaga: kolom T9–T12 tidak boleh diubah langsung (hanya lewat fungsi)
-- ----------------------------------------------------------------------------
create or replace function public.siap__jaga_produksi_c() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or coalesce(current_setting('siap.lewati_jaga', true), '') = '1' then return new; end if;
  if new.status in ('CEK_PPK', 'PEMBAYARAN', 'SELESAI') and new.status is distinct from old.status then
    raise exception 'Status % hanya bisa diubah lewat tombol di SIAP.', new.status;
  end if;
  if (new.sakti_nomor, new.sakti_catatan, new.sakti_oleh, new.sakti_at, new.berkas_bayar, new.bayar_catatan,
      new.bayar_oleh, new.selesai_at, new.arsip_url, new.arsip_at)
     is distinct from
     (old.sakti_nomor, old.sakti_catatan, old.sakti_oleh, old.sakti_at, old.berkas_bayar, old.bayar_catatan,
      old.bayar_oleh, old.selesai_at, old.arsip_url, old.arsip_at) then
    raise exception 'Data SAKTI / pembayaran / arsip hanya bisa diubah lewat tombol di SIAP.';
  end if;
  return new;
end $$;
drop trigger if exists siap_jaga_produksi_c on produksi_pengajuan;
create trigger siap_jaga_produksi_c before update on produksi_pengajuan
  for each row execute function public.siap__jaga_produksi_c();

create or replace function public.siap__produksi_catat(p_id text, p_aksi text, p_nama text, p_peran text, p_catatan text)
returns void language sql security definer set search_path = public as $$
  insert into produksi_riwayat (id, pengajuan_id, aksi, oleh, peran, catatan)
  values ('PR_' || (floor(extract(epoch from clock_timestamp()) * 1000))::bigint || '_' || substr(md5(random()::text), 1, 5),
          p_id, p_aksi, p_nama, p_peran, p_catatan)
$$;
revoke execute on function public.siap__produksi_catat(text, text, text, text, text) from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- D. T9 — Input SAKTI
-- ----------------------------------------------------------------------------
create or replace function public.siap_produksi_sakti(p_id text, p_nomor text, p_catatan text default null)
returns json language plpgsql security definer set search_path = public as $$
declare p produksi_pengajuan; v_nama text;
begin
  select * into p from produksi_pengajuan where id = p_id for update;
  if not found then return json_build_object('ok', false, 'pesan', 'Pengajuan tidak ditemukan.'); end if;
  if not (public.siap_produksi_peran('OPERATOR_SAKTI') or public.siap_produksi_admin()) then
    return json_build_object('ok', false, 'pesan', 'Hanya Operator SAKTI yang bisa mengisi data SAKTI.');
  end if;
  if p.status <> 'INPUT_SAKTI' then return json_build_object('ok', false, 'pesan', 'Pengajuan tidak sedang menunggu Input SAKTI.'); end if;
  if coalesce(btrim(p_nomor), '') = '' then return json_build_object('ok', false, 'pesan', 'Nomor pembayaran / nomor upload SAKTI wajib diisi.'); end if;
  select nama into v_nama from pegawai where id = public.siap_employee_id();
  v_nama := coalesce(v_nama, 'Admin Produksi');
  perform set_config('siap.lewati_jaga', '1', true);
  update produksi_pengajuan set status = 'CEK_PPK', sakti_nomor = btrim(p_nomor), sakti_catatan = nullif(btrim(coalesce(p_catatan, '')), ''),
         sakti_oleh = v_nama, sakti_at = now() where id = p_id;
  perform set_config('siap.lewati_jaga', '', true);
  perform public.siap__produksi_catat(p_id, 'INPUT_SAKTI', v_nama, 'OPERATOR_SAKTI', 'Nomor SAKTI: ' || btrim(p_nomor));
  return json_build_object('ok', true, 'status', 'CEK_PPK');
end $$;

-- ----------------------------------------------------------------------------
-- E. T7/T8/T10 — Keputusan pemeriksa (menggantikan versi 017; + PPK)
-- ----------------------------------------------------------------------------
create or replace function public.siap_produksi_periksa(p_id text, p_keputusan text, p_tujuan text default null,
                                                        p_catatan text default null, p_coretan text default null)
returns json language plpgsql security definer set search_path = public as $$
declare p produksi_pengajuan; v_tahap text; v_baru text; v_emp text; v_nama text;
begin
  select * into p from produksi_pengajuan where id = p_id for update;
  if not found then return json_build_object('ok', false, 'pesan', 'Pengajuan tidak ditemukan.'); end if;
  if p.status = 'VERIFIKASI' and public.siap_produksi_peran('VERIFIKATOR') then v_tahap := 'VERIFIKATOR';
  elsif p.status = 'CEK_BENDAHARA' and public.siap_produksi_peran('BENDAHARA') then v_tahap := 'BENDAHARA';
  elsif p.status = 'CEK_PPK' and public.siap_produksi_peran('PPK') then v_tahap := 'PPK';
  else return json_build_object('ok', false, 'pesan', 'Berkas ini tidak sedang menunggu pemeriksaan Anda.');
  end if;
  if p_keputusan not in ('ACC', 'TOLAK') then return json_build_object('ok', false, 'pesan', 'Keputusan tidak dikenal.'); end if;
  if p_keputusan = 'TOLAK' and (coalesce(p_tujuan, '') not in ('T6', 'T3', 'T9') or (p_tujuan = 'T9' and v_tahap <> 'PPK')) then
    return json_build_object('ok', false, 'pesan', 'Pilih tujuan pengembalian yang sah.');
  end if;
  if p_coretan is not null and p_coretan not like 'p/' || p_id || '/coretan/%' then
    return json_build_object('ok', false, 'pesan', 'Lokasi berkas coretan tidak sah.');
  end if;
  v_emp := public.siap_employee_id();
  select nama into v_nama from pegawai where id = v_emp;

  v_baru := case when p_keputusan = 'ACC' then (case v_tahap when 'VERIFIKATOR' then 'CEK_BENDAHARA'
                                                              when 'BENDAHARA' then 'INPUT_SAKTI' else 'PEMBAYARAN' end)
                 when p_tujuan = 'T9' then 'INPUT_SAKTI'
                 when p_tujuan = 'T6' then 'KEMBALI_T6' else 'DOKUMEN' end;

  perform set_config('siap.lewati_jaga', '1', true);
  if v_baru = 'DOKUMEN' then
    update produksi_pengajuan set status = v_baru, simkeu_ceklis = '{}'::jsonb, berkas_gabungan = null,
           sakti_nomor = null, sakti_catatan = null, sakti_oleh = null, sakti_at = null where id = p_id;
  elsif v_baru in ('KEMBALI_T6', 'INPUT_SAKTI') and v_tahap = 'PPK' then
    update produksi_pengajuan set status = v_baru, sakti_nomor = null, sakti_catatan = null, sakti_oleh = null, sakti_at = null where id = p_id;
  else
    update produksi_pengajuan set status = v_baru where id = p_id;
  end if;
  perform set_config('siap.lewati_jaga', '', true);

  insert into produksi_pemeriksaan (id, pengajuan_id, tahap, keputusan, tujuan, catatan, coretan_path, employee_id, nama)
  values ('PM_' || (floor(extract(epoch from clock_timestamp()) * 1000))::bigint || '_' || substr(md5(random()::text), 1, 5),
          p_id, v_tahap, p_keputusan, case when p_keputusan = 'TOLAK' then p_tujuan end, nullif(btrim(coalesce(p_catatan, '')), ''), p_coretan, v_emp, v_nama);
  perform public.siap__produksi_catat(p_id, case when p_keputusan = 'ACC' then 'DIPERIKSA_ACC' else 'DIPERIKSA_TOLAK' end, v_nama, v_tahap,
          case when p_keputusan = 'ACC' then 'Lolos pemeriksaan' else 'Dikembalikan ke ' || p_tujuan end
            || coalesce(' — ' || nullif(btrim(coalesce(p_catatan, '')), ''), ''));
  return json_build_object('ok', true, 'status', v_baru);
end $$;

-- ----------------------------------------------------------------------------
-- F. T11 — Pembayaran (Bendahara)
--    p_selesai = false : hanya simpan daftar bukti
--    p_selesai = true  : simpan + tandai SELESAI (minimal 1 bukti)
-- ----------------------------------------------------------------------------
create or replace function public.siap_produksi_bayar(p_id text, p_berkas jsonb, p_catatan text default null, p_selesai boolean default false)
returns json language plpgsql security definer set search_path = public as $$
declare v_nama text; v_b jsonb;
begin
  if not public.siap_produksi_boleh_bayar(p_id) then
    return json_build_object('ok', false, 'pesan', 'Pengajuan tidak sedang menunggu pembayaran oleh Anda.');
  end if;
  if jsonb_typeof(coalesce(p_berkas, '[]'::jsonb)) <> 'array' then return json_build_object('ok', false, 'pesan', 'Format berkas salah.'); end if;
  for v_b in select * from jsonb_array_elements(coalesce(p_berkas, '[]'::jsonb)) loop
    if coalesce(v_b->>'path', '') not like 'p/' || p_id || '/bayar/%' then
      return json_build_object('ok', false, 'pesan', 'Lokasi bukti bayar tidak sah.');
    end if;
  end loop;
  if p_selesai and jsonb_array_length(coalesce(p_berkas, '[]'::jsonb)) = 0 then
    return json_build_object('ok', false, 'pesan', 'Unggah minimal 1 bukti pembayaran.');
  end if;
  select nama into v_nama from pegawai where id = public.siap_employee_id();
  v_nama := coalesce(v_nama, 'Admin Produksi');
  perform set_config('siap.lewati_jaga', '1', true);
  update produksi_pengajuan set berkas_bayar = coalesce(p_berkas, '[]'::jsonb), bayar_catatan = nullif(btrim(coalesce(p_catatan, '')), ''),
         bayar_oleh = v_nama,
         status = case when p_selesai then 'SELESAI' else status end,
         selesai_at = case when p_selesai then now() else selesai_at end
   where id = p_id;
  perform set_config('siap.lewati_jaga', '', true);
  if p_selesai then
    perform public.siap__produksi_catat(p_id, 'DIBAYAR', v_nama, 'BENDAHARA',
            jsonb_array_length(p_berkas) || ' bukti pembayaran' || coalesce(' — ' || nullif(btrim(coalesce(p_catatan, '')), ''), ''));
  end if;
  return json_build_object('ok', true, 'status', case when p_selesai then 'SELESAI' else 'PEMBAYARAN' end);
end $$;

-- ----------------------------------------------------------------------------
-- G. T12 — Link arsip Google Drive
-- ----------------------------------------------------------------------------
create or replace function public.siap_produksi_set_arsip(p_id text, p_url text)
returns json language plpgsql security definer set search_path = public as $$
declare p produksi_pengajuan; v_nama text;
begin
  select * into p from produksi_pengajuan where id = p_id for update;
  if not found then return json_build_object('ok', false, 'pesan', 'Pengajuan tidak ditemukan.'); end if;
  if p.status <> 'SELESAI' then return json_build_object('ok', false, 'pesan', 'Arsip hanya untuk pengajuan yang sudah selesai.'); end if;
  if not (public.siap_produksi_admin() or public.siap_produksi_peran('BENDAHARA') or p.um_id = public.siap_employee_id()) then
    return json_build_object('ok', false, 'pesan', 'Anda tidak berhak mengarsipkan pengajuan ini.');
  end if;
  if coalesce(p_url, '') !~ '^https://(drive|docs)\.google\.com/' then
    return json_build_object('ok', false, 'pesan', 'Link arsip harus link Google Drive.');
  end if;
  select nama into v_nama from pegawai where id = public.siap_employee_id();
  perform set_config('siap.lewati_jaga', '1', true);
  update produksi_pengajuan set arsip_url = p_url, arsip_at = now() where id = p_id;
  perform set_config('siap.lewati_jaga', '', true);
  perform public.siap__produksi_catat(p_id, 'DIARSIPKAN', coalesce(v_nama, 'Admin Produksi'), 'ARSIP', 'Tersimpan di Google Drive');
  return json_build_object('ok', true);
end $$;

-- ----------------------------------------------------------------------------
-- H. Ringkasan menu (+ tugas T9–T11)
-- ----------------------------------------------------------------------------
create or replace function public.siap_produksi_ringkas_saya()
returns json language plpgsql stable security definer set search_path = public as $$
declare v_emp text; v_peran text[]; v_perlu int; v_terlihat int; v_periksa int := 0;
begin
  v_emp := public.siap_employee_id();
  select coalesce(array_agg(peran), '{}') into v_peran from produksi_akses where status = 'AKTIF' and employee_id = v_emp;
  select count(*) into v_terlihat from produksi_pengajuan p where public.siap_produksi_boleh_lihat(p.id);
  select count(*) into v_perlu from produksi_pengajuan p
   cross join unnest(array['PRODUSER', 'KATIM', 'UM', 'PPK', 'BENDAHARA']) r(peran)
   where p.status = 'DOKUMEN' and v_emp is not null and public.siap__produksi_pejabat(p, r.peran) = v_emp
     and not exists (select 1 from produksi_persetujuan s where s.pengajuan_id = p.id and s.peran = r.peran);
  select count(*) into v_periksa from produksi_pengajuan
   where (status = 'VERIFIKASI' and 'VERIFIKATOR' = any(v_peran))
      or (status in ('CEK_BENDAHARA', 'PEMBAYARAN') and 'BENDAHARA' = any(v_peran))
      or (status = 'INPUT_SAKTI' and 'OPERATOR_SAKTI' = any(v_peran))
      or (status = 'CEK_PPK' and 'PPK' = any(v_peran));
  return json_build_object('peran', v_peran, 'admin', public.siap_produksi_admin(), 'lihatSemua', public.siap_produksi_lihat_semua(),
                           'perluSetuju', v_perlu, 'perluPeriksa', v_periksa, 'terlihat', v_terlihat);
end $$;

-- ----------------------------------------------------------------------------
-- I. Setelan alamat Apps Script arsip (diatur Admin Produksi)
-- ----------------------------------------------------------------------------
insert into app_settings (key, value, updated_at, updated_by)
values ('PRODUKSI_ARSIP_URL', '', now(), 'SQL 018')
on conflict (key) do nothing;

drop policy if exists siap_produksi_rilis_tambah on app_settings;
drop policy if exists siap_produksi_rilis_ubah on app_settings;
create policy siap_produksi_rilis_tambah on app_settings for insert to authenticated
  with check (key in ('PRODUKSI_RILIS', 'PRODUKSI_ARSIP_URL') and (select public.siap_produksi_admin()));
create policy siap_produksi_rilis_ubah on app_settings for update to authenticated
  using (key in ('PRODUKSI_RILIS', 'PRODUKSI_ARSIP_URL') and (select public.siap_produksi_admin()))
  with check (key in ('PRODUKSI_RILIS', 'PRODUKSI_ARSIP_URL') and (select public.siap_produksi_admin()));

-- Kunci PRODUKSI_* hanya untuk Admin Produksi / Super Admin (Admin SDM tidak boleh mengubahnya)
drop policy if exists siap_produksi_kunci_ubah on app_settings;
drop policy if exists siap_produksi_kunci_tambah on app_settings;
drop policy if exists siap_produksi_kunci_hapus on app_settings;
create policy siap_produksi_kunci_ubah on app_settings as restrictive for update to authenticated
  using (key not like 'PRODUKSI\_%' or (select public.siap_produksi_admin()))
  with check (key not like 'PRODUKSI\_%' or (select public.siap_produksi_admin()));
create policy siap_produksi_kunci_tambah on app_settings as restrictive for insert to authenticated
  with check (key not like 'PRODUKSI\_%' or (select public.siap_produksi_admin()));
create policy siap_produksi_kunci_hapus on app_settings as restrictive for delete to authenticated
  using (key not like 'PRODUKSI\_%' or (select public.siap_produksi_admin()));

drop policy if exists siap_tambah on produksi_riwayat;
create policy siap_tambah on produksi_riwayat for insert to authenticated
  with check (public.siap_produksi_boleh_lihat(pengajuan_id)
              and aksi not in ('DISETUJUI', 'TTE_TABLET_GAGAL', 'PERSETUJUAN_DIBATALKAN', 'DIPERIKSA_ACC', 'DIPERIKSA_TOLAK',
                               'INPUT_SAKTI', 'DIBAYAR', 'DIARSIPKAN'));

revoke execute on function public.siap_produksi_sakti(text, text, text) from public, anon;
revoke execute on function public.siap_produksi_bayar(text, jsonb, text, boolean) from public, anon;
revoke execute on function public.siap_produksi_set_arsip(text, text) from public, anon;
revoke execute on function public.siap_produksi_boleh_bayar(text) from public, anon;
grant execute on function public.siap_produksi_sakti(text, text, text) to authenticated;
grant execute on function public.siap_produksi_bayar(text, jsonb, text, boolean) to authenticated;
grant execute on function public.siap_produksi_set_arsip(text, text) to authenticated;
grant execute on function public.siap_produksi_boleh_bayar(text) to authenticated;

commit;

-- LAPORAN
select
  (select count(*) from information_schema.columns where table_name = 'produksi_pengajuan'
     and column_name in ('sakti_nomor', 'berkas_bayar', 'selesai_at', 'arsip_url')) as kolom_baru_4,
  (select count(*) from pg_proc where proname in ('siap_produksi_sakti', 'siap_produksi_bayar', 'siap_produksi_set_arsip')) as fungsi_baru_3,
  (select count(*) from produksi_pengajuan) as jumlah_pengajuan;
