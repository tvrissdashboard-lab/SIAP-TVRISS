-- ============================================================================
-- 022 — REVISI PENGAJUAN PRODUKSI (masukan uji coba 13 Des 2026)
-- ============================================================================
-- Jalankan SETELAH 021. Aman dijalankan ulang.
--
--  A. Kolom baru pengajuan: Live/Rekaman, tanggal siaran, RAB (rencana A–D),
--     berkas Treatment (T1), foto geotag (T3), bukti potong pajak (T6),
--     Nomor BKU (T11, wajib), status Operator Pajak.
--  B. Peran baru: PRODUSER (boleh banyak orang) dan OPERATOR_PAJAK (1 orang).
--  C. Gelar pendidikan pegawai (gelar depan & belakang) + fungsi pengisiannya.
--  D. Penjaga pengajuan diperbarui (foto geotag wajib sebelum ke SIMKEU,
--     bukti potong pajak boleh diubah di T6).
--  E. Pembayaran T11 wajib Nomor BKU; Operator Pajak menandai "sudah diproses".
-- ============================================================================
begin;

-- ----------------------------------------------------------------------------
-- A. Kolom baru
-- ----------------------------------------------------------------------------
alter table produksi_pengajuan add column if not exists jenis_produksi text not null default 'REKAMAN';
alter table produksi_pengajuan drop constraint if exists produksi_pengajuan_jenis_produksi_check;
alter table produksi_pengajuan add constraint produksi_pengajuan_jenis_produksi_check check (jenis_produksi in ('LIVE', 'REKAMAN'));
alter table produksi_pengajuan add column if not exists tanggal_siaran jsonb not null default '[]'::jsonb;
alter table produksi_pengajuan add column if not exists rab jsonb not null default '[]'::jsonb;
alter table produksi_pengajuan add column if not exists berkas_treatment jsonb not null default '[]'::jsonb;
alter table produksi_pengajuan add column if not exists berkas_geotag jsonb not null default '[]'::jsonb;
alter table produksi_pengajuan add column if not exists berkas_pajak jsonb not null default '[]'::jsonb;
alter table produksi_pengajuan add column if not exists bku_nomor text;
alter table produksi_pengajuan add column if not exists pajak_selesai_at timestamptz;
alter table produksi_pengajuan add column if not exists pajak_oleh text;

-- ----------------------------------------------------------------------------
-- B. Peran PRODUSER & OPERATOR_PAJAK
-- ----------------------------------------------------------------------------
alter table produksi_akses drop constraint if exists produksi_akses_peran_check;
alter table produksi_akses add constraint produksi_akses_peran_check
  check (peran in ('UM', 'PRODUSER', 'VERIFIKATOR', 'BENDAHARA', 'OPERATOR_SAKTI', 'PPK', 'OPERATOR_PAJAK'));
drop index if exists uq_produksi_peran_tunggal;
create unique index if not exists uq_produksi_peran_tunggal2 on produksi_akses(peran)
  where status = 'AKTIF' and peran not in ('UM', 'PRODUSER');

-- ----------------------------------------------------------------------------
-- C. Gelar pendidikan pegawai
-- ----------------------------------------------------------------------------
alter table pegawai add column if not exists gelar_depan text;
alter table pegawai add column if not exists gelar_belakang text;

-- Penjaga pegawai: pegawai biasa hanya boleh mengubah no_hp miliknya;
-- fungsi siap_ubah_gelar boleh mengubah kolom gelar.
create or replace function public.siap__jaga_pegawai() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_hp text; v_gd text; v_gb text; v_lewat boolean;
begin
  if public.siap_is_admin() or auth.uid() is null then return new; end if;
  v_lewat := coalesce(current_setting('siap.ubah_gelar', true), '') = '1';
  v_hp := new.no_hp; v_gd := new.gelar_depan; v_gb := new.gelar_belakang;
  new := old;
  new.no_hp := v_hp;
  if v_lewat then new.gelar_depan := v_gd; new.gelar_belakang := v_gb; end if;
  return new;
end $$;

-- Siapa boleh mengisi gelar:
--   * Admin SDM / Super Admin: kapan saja
--   * pegawai itu sendiri: kapan saja
--   * UM / Admin Produksi: hanya bila gelar orang itu masih kosong (melengkapi untuk surat)
create or replace function public.siap_ubah_gelar(p_employee_id text, p_depan text, p_belakang text)
returns json language plpgsql security definer set search_path = public as $$
declare g pegawai;
begin
  select * into g from pegawai where id = p_employee_id;
  if not found then return json_build_object('ok', false, 'pesan', 'Pegawai tidak ditemukan.'); end if;
  if not (public.siap_is_admin() or p_employee_id = public.siap_employee_id()
          or ((public.siap_produksi_admin() or public.siap_produksi_peran('UM'))
              and coalesce(btrim(g.gelar_depan), '') = '' and coalesce(btrim(g.gelar_belakang), '') = '')) then
    return json_build_object('ok', false, 'pesan', 'Gelar pegawai ini sudah terisi. Perubahan hanya oleh Admin SDM atau pegawai yang bersangkutan.');
  end if;
  perform set_config('siap.ubah_gelar', '1', true);
  update pegawai set gelar_depan = nullif(btrim(coalesce(p_depan, '')), ''), gelar_belakang = nullif(btrim(coalesce(p_belakang, '')), ''),
         updated_at = now() where id = p_employee_id;
  perform set_config('siap.ubah_gelar', '', true);
  return json_build_object('ok', true);
end $$;
revoke execute on function public.siap_ubah_gelar(text, text, text) from public, anon;
grant execute on function public.siap_ubah_gelar(text, text, text) to authenticated;

-- ----------------------------------------------------------------------------
-- D. Penjaga data pengajuan (menggantikan versi 017)
-- ----------------------------------------------------------------------------
create or replace function public.siap__jaga_produksi() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_bln text; v_no int; v_rilis text; v_kurang text; v_ceklis int;
  v_t56 text[] := array['simkeu_ceklis', 'berkas_screenshot', 'berkas_simkeu', 'berkas_dukung', 'berkas_gabungan', 'berkas_pajak',
                        'status', 'updated_at', 'alasan_batal', 'dikirim_at', 'pernah_verifikasi'];
begin
  if tg_op = 'INSERT' then
    v_bln := to_char(now() at time zone 'Asia/Jakarta', 'YYYYMM');
    insert into produksi_nomor (bulan, terakhir) values (v_bln, 1)
      on conflict (bulan) do update set terakhir = produksi_nomor.terakhir + 1
      returning terakhir into v_no;
    new.nomor := 'PRD-' || v_bln || '-' || lpad(v_no::text, 4, '0');
    if auth.uid() is null or public.siap_produksi_admin() then return new; end if;
    select btrim(value) into v_rilis from app_settings where key = 'PRODUKSI_RILIS';
    if v_rilis is null or (v_rilis ~ '^\d{4}-\d{2}-\d{2}$' and (now() at time zone 'Asia/Jakarta')::date < v_rilis::date) then
      raise exception 'Fitur Pengajuan Produksi belum dibuka.';
    end if;
    if not public.siap_produksi_peran('UM') then raise exception 'Hanya Unit Manager (UM) yang bisa membuat pengajuan produksi.'; end if;
    new.um_id := public.siap_employee_id();
    new.status := 'DRAF';
    return new;
  end if;

  new.updated_at := now();
  new.nomor := old.nomor;
  if auth.uid() is null or public.siap_produksi_admin() or coalesce(current_setting('siap.lewati_jaga', true), '') = '1' then
    return new;
  end if;
  new.um_id := old.um_id;
  new.pernah_verifikasi := old.pernah_verifikasi;
  if old.status = 'DIBATALKAN' then raise exception 'Pengajuan yang sudah dibatalkan tidak bisa diubah.'; end if;
  if old.status not in ('DRAF', 'DOKUMEN', 'SIAP_SIMKEU', 'KEMBALI_T6') then
    raise exception 'Pengajuan sedang diperiksa (%) dan tidak bisa diubah.', old.status;
  end if;
  if old.status in ('SIAP_SIMKEU', 'KEMBALI_T6') and new.status <> 'DOKUMEN'
     and (to_jsonb(new) - v_t56) is distinct from (to_jsonb(old) - v_t56) then
    raise exception 'Data produksi terkunci di tahap SIMKEU. Pilih "Buka untuk revisi" bila dokumen perlu diubah.';
  end if;

  if new.status <> old.status then
    if new.status = 'DIBATALKAN' then
      if coalesce(btrim(new.alasan_batal), '') = '' then raise exception 'Alasan pembatalan wajib diisi.'; end if;
    elsif not ((old.status = 'DRAF' and new.status = 'DOKUMEN')
            or (old.status = 'DOKUMEN' and new.status in ('DRAF', 'SIAP_SIMKEU'))
            or (old.status = 'SIAP_SIMKEU' and new.status in ('DOKUMEN', 'VERIFIKASI'))
            or (old.status = 'KEMBALI_T6' and new.status in ('DOKUMEN', 'VERIFIKASI'))) then
      raise exception 'Perubahan status % ke % tidak diizinkan.', old.status, new.status;
    end if;
    if new.status = 'SIAP_SIMKEU' then
      select string_agg(x, ', ') into v_kurang from (
        select unnest(array['PRODUSER', 'KATIM', 'UM', 'PPK', 'BENDAHARA']) as x
        except select peran from produksi_persetujuan where pengajuan_id = new.id) k;
      if v_kurang is not null then raise exception 'Tanda tangan belum lengkap: %.', v_kurang; end if;
      if not exists (select 1 from produksi_pengisi where pengajuan_id = new.id) then
        raise exception 'Belum ada data pengisi acara.';
      end if;
      if exists (select 1 from produksi_pengisi where pengajuan_id = new.id and (ttd1 is null or ttd2 is null)) then
        raise exception 'Tanda tangan pengisi acara belum lengkap.';
      end if;
      if jsonb_array_length(coalesce(new.berkas_geotag, '[]'::jsonb)) = 0 then
        raise exception 'Foto dokumentasi kegiatan (geotag) wajib diunggah di Laporan Hasil.';
      end if;
    end if;
    if new.status = 'VERIFIKASI' then
      select count(*) into v_ceklis from jsonb_each_text(new.simkeu_ceklis) e
       where e.key in ('1', '2', '3', '4', '5', '6', '7') and coalesce(e.value, '') <> '';
      if v_ceklis < 7 then raise exception 'Ceklis SIMKEU belum lengkap (% dari 7).', v_ceklis; end if;
      if jsonb_array_length(new.berkas_screenshot) = 0 then raise exception 'Screenshot SIMKEU wajib diunggah.'; end if;
      if jsonb_array_length(new.berkas_simkeu) = 0 then raise exception 'File hasil SIMKEU wajib diunggah.'; end if;
      if new.berkas_gabungan is null then raise exception 'Berkas gabungan belum dibuat.'; end if;
      new.pernah_verifikasi := true;
      new.dikirim_at := now();
    end if;
  end if;
  return new;
end $$;

-- Penjaga kolom T9–T12 (menggantikan versi 018): + BKU & status pajak
create or replace function public.siap__jaga_produksi_c() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or coalesce(current_setting('siap.lewati_jaga', true), '') = '1' then return new; end if;
  if new.status in ('CEK_PPK', 'PEMBAYARAN', 'SELESAI') and new.status is distinct from old.status then
    raise exception 'Status % hanya bisa diubah lewat tombol di SIAP.', new.status;
  end if;
  if (new.sakti_nomor, new.sakti_catatan, new.sakti_oleh, new.sakti_at, new.berkas_bayar, new.bayar_catatan,
      new.bayar_oleh, new.selesai_at, new.arsip_url, new.arsip_at, new.bku_nomor, new.pajak_selesai_at, new.pajak_oleh)
     is distinct from
     (old.sakti_nomor, old.sakti_catatan, old.sakti_oleh, old.sakti_at, old.berkas_bayar, old.bayar_catatan,
      old.bayar_oleh, old.selesai_at, old.arsip_url, old.arsip_at, old.bku_nomor, old.pajak_selesai_at, old.pajak_oleh) then
    raise exception 'Data SAKTI / pembayaran / arsip / pajak hanya bisa diubah lewat tombol di SIAP.';
  end if;
  return new;
end $$;

-- ----------------------------------------------------------------------------
-- E. Pembayaran (T11) wajib Nomor BKU — menggantikan versi 018
-- ----------------------------------------------------------------------------
drop function if exists public.siap_produksi_bayar(text, jsonb, text, boolean);
create or replace function public.siap_produksi_bayar(p_id text, p_berkas jsonb, p_catatan text default null,
                                                      p_selesai boolean default false, p_bku text default null)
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
  if p_selesai and coalesce(btrim(p_bku), '') = '' then
    return json_build_object('ok', false, 'pesan', 'Nomor BKU wajib diisi.');
  end if;
  select nama into v_nama from pegawai where id = public.siap_employee_id();
  v_nama := coalesce(v_nama, 'Admin Produksi');
  perform set_config('siap.lewati_jaga', '1', true);
  update produksi_pengajuan set berkas_bayar = coalesce(p_berkas, '[]'::jsonb), bayar_catatan = nullif(btrim(coalesce(p_catatan, '')), ''),
         bku_nomor = nullif(btrim(coalesce(p_bku, '')), ''), bayar_oleh = v_nama,
         status = case when p_selesai then 'SELESAI' else status end,
         selesai_at = case when p_selesai then now() else selesai_at end
   where id = p_id;
  perform set_config('siap.lewati_jaga', '', true);
  if p_selesai then
    perform public.siap__produksi_catat(p_id, 'DIBAYAR', v_nama, 'BENDAHARA',
            'BKU ' || btrim(p_bku) || ' · ' || jsonb_array_length(p_berkas) || ' bukti pembayaran'
            || coalesce(' — ' || nullif(btrim(coalesce(p_catatan, '')), ''), ''));
  end if;
  return json_build_object('ok', true, 'status', case when p_selesai then 'SELESAI' else 'PEMBAYARAN' end);
end $$;
revoke execute on function public.siap_produksi_bayar(text, jsonb, text, boolean, text) from public, anon;
grant execute on function public.siap_produksi_bayar(text, jsonb, text, boolean, text) to authenticated;

-- Operator Pajak: tandai sudah diproses (hanya pengajuan Selesai yang punya bukti potong pajak)
create or replace function public.siap_produksi_pajak_selesai(p_id text, p_batal boolean default false)
returns json language plpgsql security definer set search_path = public as $$
declare p produksi_pengajuan; v_nama text;
begin
  select * into p from produksi_pengajuan where id = p_id for update;
  if not found then return json_build_object('ok', false, 'pesan', 'Pengajuan tidak ditemukan.'); end if;
  if not (public.siap_produksi_peran('OPERATOR_PAJAK') or public.siap_produksi_admin()) then
    return json_build_object('ok', false, 'pesan', 'Hanya Operator Pajak yang bisa menandai.');
  end if;
  if p.status <> 'SELESAI' or jsonb_array_length(coalesce(p.berkas_pajak, '[]'::jsonb)) = 0 then
    return json_build_object('ok', false, 'pesan', 'Pengajuan ini tidak menunggu proses pajak.');
  end if;
  select nama into v_nama from pegawai where id = public.siap_employee_id();
  v_nama := coalesce(v_nama, 'Admin Produksi');
  perform set_config('siap.lewati_jaga', '1', true);
  update produksi_pengajuan set pajak_selesai_at = case when p_batal then null else now() end,
         pajak_oleh = case when p_batal then null else v_nama end where id = p_id;
  perform set_config('siap.lewati_jaga', '', true);
  perform public.siap__produksi_catat(p_id, case when p_batal then 'PAJAK_DIBATALKAN' else 'PAJAK_DIPROSES' end, v_nama, 'OPERATOR_PAJAK',
          case when p_batal then 'Tanda "sudah diproses" dibatalkan' else 'Pajak sudah diproses' end);
  return json_build_object('ok', true);
end $$;
revoke execute on function public.siap_produksi_pajak_selesai(text, boolean) from public, anon;
grant execute on function public.siap_produksi_pajak_selesai(text, boolean) to authenticated;

-- ----------------------------------------------------------------------------
-- F. Akses melihat (+ Operator Pajak) — menggantikan versi 020
-- ----------------------------------------------------------------------------
create or replace function public.siap_produksi_boleh_lihat(p_id text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.siap_produksi_lihat_semua()
      or exists (select 1 from produksi_pengajuan p
                 where p.id = p_id
                   and (public.siap_employee_id() in (p.um_id, p.produser_id, p.katim_id, p.ppk_id, p.bendahara_id)
                        or (p.pernah_verifikasi and public.siap_produksi_peran('VERIFIKATOR'))
                        or ((p.status in ('INPUT_SAKTI', 'CEK_PPK', 'PEMBAYARAN', 'SELESAI') or p.sakti_nomor is not null)
                            and public.siap_produksi_peran('OPERATOR_SAKTI'))
                        or (p.status = 'SELESAI' and jsonb_array_length(coalesce(p.berkas_pajak, '[]'::jsonb)) > 0
                            and public.siap_produksi_peran('OPERATOR_PAJAK'))))
$$;

drop policy if exists siap_baca on produksi_pengajuan;
create policy siap_baca on produksi_pengajuan for select to authenticated
  using ((select public.siap_produksi_lihat_semua())
         or (select public.siap_employee_id()) in (um_id, produser_id, katim_id, ppk_id, bendahara_id)
         or (pernah_verifikasi and (select public.siap_produksi_peran('VERIFIKATOR')))
         or ((status in ('INPUT_SAKTI', 'CEK_PPK', 'PEMBAYARAN', 'SELESAI') or sakti_nomor is not null)
             and (select public.siap_produksi_peran('OPERATOR_SAKTI')))
         or (status = 'SELESAI' and jsonb_array_length(coalesce(berkas_pajak, '[]'::jsonb)) > 0
             and (select public.siap_produksi_peran('OPERATOR_PAJAK'))));

-- ----------------------------------------------------------------------------
-- G. Ringkasan menu (+ tugas Operator Pajak) — menggantikan versi 018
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
      or (status = 'CEK_PPK' and 'PPK' = any(v_peran))
      or (status = 'SELESAI' and pajak_selesai_at is null and jsonb_array_length(coalesce(berkas_pajak, '[]'::jsonb)) > 0
          and 'OPERATOR_PAJAK' = any(v_peran));
  return json_build_object('peran', v_peran, 'admin', public.siap_produksi_admin(), 'lihatSemua', public.siap_produksi_lihat_semua(),
                           'perluSetuju', v_perlu, 'perluPeriksa', v_periksa, 'terlihat', v_terlihat);
end $$;

drop policy if exists siap_tambah on produksi_riwayat;
create policy siap_tambah on produksi_riwayat for insert to authenticated
  with check (public.siap_produksi_boleh_lihat(pengajuan_id)
              and aksi not in ('DISETUJUI', 'TTE_TABLET_GAGAL', 'PERSETUJUAN_DIBATALKAN', 'DIPERIKSA_ACC', 'DIPERIKSA_TOLAK',
                               'INPUT_SAKTI', 'DIBAYAR', 'DIARSIPKAN', 'PAJAK_DIPROSES', 'PAJAK_DIBATALKAN'));

commit;

-- LAPORAN
select
  (select count(*) from information_schema.columns where table_name = 'produksi_pengajuan'
     and column_name in ('jenis_produksi', 'tanggal_siaran', 'rab', 'berkas_treatment', 'berkas_geotag', 'berkas_pajak', 'bku_nomor', 'pajak_selesai_at')) as kolom_baru_8,
  (select count(*) from information_schema.columns where table_name = 'pegawai' and column_name in ('gelar_depan', 'gelar_belakang')) as kolom_gelar_2,
  (select count(*) from pg_proc where proname in ('siap_ubah_gelar', 'siap_produksi_pajak_selesai')) as fungsi_baru_2;
