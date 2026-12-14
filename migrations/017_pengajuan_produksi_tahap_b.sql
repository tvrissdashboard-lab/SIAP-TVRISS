-- ============================================================================
-- 017 — PENGAJUAN PRODUKSI · TAHAP B (T5–T8)
-- ============================================================================
-- Jalankan SETELAH 016. Aman dijalankan ulang.
--
--   T5  Proses SIMKEU      : UM mencentang 7 langkah (jam tercatat) + WAJIB screenshot
--   T6  Gabungkan berkas   : file hasil SIMKEU + data dukung -> 1 PDF -> otomatis ke Verifikator
--   T7  Verifikator        : periksa, coret PDF, ACC atau Tolak (kembali ke T6 / T3)
--   T8  Cek Bendahara      : sama seperti T7; ACC -> menunggu Input SAKTI (Tahap C)
--
-- Status baru: KEMBALI_T6, VERIFIKASI, CEK_BENDAHARA, INPUT_SAKTI.
-- Keputusan Verifikator/Bendahara hanya bisa lewat fungsi siap_produksi_periksa.
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- A. Kolom & status baru
-- ----------------------------------------------------------------------------
alter table produksi_pengajuan add column if not exists simkeu_ceklis jsonb not null default '{}'::jsonb;   -- {"1": "2026-12-20T09:15:00Z", ...}
alter table produksi_pengajuan add column if not exists berkas_screenshot jsonb not null default '[]'::jsonb;
alter table produksi_pengajuan add column if not exists berkas_simkeu jsonb not null default '[]'::jsonb;
alter table produksi_pengajuan add column if not exists berkas_dukung jsonb not null default '[]'::jsonb;
alter table produksi_pengajuan add column if not exists berkas_gabungan jsonb;                               -- {path, nama, ukuran, tipe, dibuat}
alter table produksi_pengajuan add column if not exists dikirim_at timestamptz;
alter table produksi_pengajuan add column if not exists pernah_verifikasi boolean not null default false;

alter table produksi_pengajuan drop constraint if exists produksi_pengajuan_status_check;
alter table produksi_pengajuan add constraint produksi_pengajuan_status_check check (status in
  ('DRAF', 'DOKUMEN', 'SIAP_SIMKEU', 'KEMBALI_T6', 'VERIFIKASI', 'CEK_BENDAHARA', 'INPUT_SAKTI', 'DIBATALKAN'));

create table if not exists produksi_pemeriksaan (
  id text primary key,
  pengajuan_id text not null references produksi_pengajuan(id) on delete cascade,
  tahap text not null check (tahap in ('VERIFIKATOR', 'BENDAHARA')),
  keputusan text not null check (keputusan in ('ACC', 'TOLAK')),
  tujuan text check (tujuan in ('T6', 'T3')),
  catatan text,
  coretan_path text,           -- PDF berisi coretan pemeriksa (bila ada)
  employee_id text,
  nama text,
  created_at timestamptz not null default now()
);
create index if not exists idx_produksi_pemeriksaan_p on produksi_pemeriksaan(pengajuan_id, created_at);

-- ----------------------------------------------------------------------------
-- B. Fungsi bantu akses (diperbarui)
-- ----------------------------------------------------------------------------
create or replace function public.siap_produksi_boleh_lihat(p_id text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.siap_produksi_lihat_semua()
      or exists (select 1 from produksi_pengajuan p
                 where p.id = p_id
                   and (public.siap_employee_id() in (p.um_id, p.produser_id, p.katim_id)
                        or (p.pernah_verifikasi and public.siap_produksi_peran('VERIFIKATOR'))))
$$;

-- UM boleh mengunggah berkas selama T1–T6
create or replace function public.siap_produksi_boleh_unggah(p_id text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.siap_produksi_admin()
      or exists (select 1 from produksi_pengajuan p
                 where p.id = p_id and p.um_id = public.siap_employee_id()
                   and p.status in ('DRAF', 'DOKUMEN', 'SIAP_SIMKEU', 'KEMBALI_T6'))
$$;

-- Pemeriksa yang sedang memegang berkas
create or replace function public.siap_produksi_boleh_periksa(p_id text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from produksi_pengajuan p
                 where p.id = p_id
                   and ((p.status = 'VERIFIKASI' and public.siap_produksi_peran('VERIFIKATOR'))
                     or (p.status = 'CEK_BENDAHARA' and public.siap_produksi_peran('BENDAHARA'))))
$$;

create or replace function public.siap_produksi_boleh_berkas(p_name text, p_tulis boolean) returns boolean
language sql stable security definer set search_path = public as $$
  select case split_part(p_name, '/', 1)
    when 'p' then case
      when not p_tulis then public.siap_produksi_boleh_lihat(split_part(p_name, '/', 2))
      when split_part(p_name, '/', 3) = 'coretan' then public.siap_produksi_boleh_periksa(split_part(p_name, '/', 2))
      else public.siap_produksi_boleh_unggah(split_part(p_name, '/', 2)) end
    when 'o' then public.siap_produksi_peserta()
    else false end
$$;

drop policy if exists siap_baca on produksi_pengajuan;
create policy siap_baca on produksi_pengajuan for select to authenticated
  using ((select public.siap_produksi_lihat_semua())
         or (select public.siap_employee_id()) in (um_id, produser_id, katim_id)
         or (pernah_verifikasi and (select public.siap_produksi_peran('VERIFIKATOR'))));

-- ----------------------------------------------------------------------------
-- C. Penjaga data pengajuan (menggantikan versi 016)
-- ----------------------------------------------------------------------------
create or replace function public.siap__jaga_produksi() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_bln text; v_no int; v_rilis text; v_kurang text; v_ceklis int;
  v_t56 text[] := array['simkeu_ceklis', 'berkas_screenshot', 'berkas_simkeu', 'berkas_dukung', 'berkas_gabungan',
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

  -- UPDATE
  new.updated_at := now();
  new.nomor := old.nomor;
  -- fungsi pemeriksaan (siap_produksi_periksa) dan Admin Produksi melewati penjaga
  if auth.uid() is null or public.siap_produksi_admin() or coalesce(current_setting('siap.lewati_jaga', true), '') = '1' then
    return new;
  end if;
  new.um_id := old.um_id;
  new.pernah_verifikasi := old.pernah_verifikasi;
  if old.status = 'DIBATALKAN' then raise exception 'Pengajuan yang sudah dibatalkan tidak bisa diubah.'; end if;
  if old.status not in ('DRAF', 'DOKUMEN', 'SIAP_SIMKEU', 'KEMBALI_T6') then
    raise exception 'Pengajuan sedang diperiksa (%) dan tidak bisa diubah.', old.status;
  end if;
  -- Tahap SIMKEU (T5–T6): hanya data SIMKEU yang boleh berubah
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

-- ----------------------------------------------------------------------------
-- D. Keputusan Verifikator / Bendahara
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
  else return json_build_object('ok', false, 'pesan', 'Berkas ini tidak sedang menunggu pemeriksaan Anda.');
  end if;
  if p_keputusan not in ('ACC', 'TOLAK') then return json_build_object('ok', false, 'pesan', 'Keputusan tidak dikenal.'); end if;
  if p_keputusan = 'TOLAK' and coalesce(p_tujuan, '') not in ('T6', 'T3') then
    return json_build_object('ok', false, 'pesan', 'Pilih tujuan pengembalian: T6 (berkas) atau T3 (dokumen).');
  end if;
  if p_coretan is not null and p_coretan not like 'p/' || p_id || '/coretan/%' then
    return json_build_object('ok', false, 'pesan', 'Lokasi berkas coretan tidak sah.');
  end if;
  v_emp := public.siap_employee_id();
  select nama into v_nama from pegawai where id = v_emp;

  v_baru := case when p_keputusan = 'ACC' then (case v_tahap when 'VERIFIKATOR' then 'CEK_BENDAHARA' else 'INPUT_SAKTI' end)
                 when p_tujuan = 'T6' then 'KEMBALI_T6' else 'DOKUMEN' end;

  perform set_config('siap.lewati_jaga', '1', true);
  if v_baru = 'DOKUMEN' then
    -- dokumen diperbaiki -> proses SIMKEU diulang
    update produksi_pengajuan set status = v_baru, simkeu_ceklis = '{}'::jsonb, berkas_gabungan = null where id = p_id;
  else
    update produksi_pengajuan set status = v_baru where id = p_id;
  end if;
  perform set_config('siap.lewati_jaga', '', true);

  insert into produksi_pemeriksaan (id, pengajuan_id, tahap, keputusan, tujuan, catatan, coretan_path, employee_id, nama)
  values ('PM_' || (floor(extract(epoch from clock_timestamp()) * 1000))::bigint || '_' || substr(md5(random()::text), 1, 5),
          p_id, v_tahap, p_keputusan, case when p_keputusan = 'TOLAK' then p_tujuan end, nullif(btrim(coalesce(p_catatan, '')), ''), p_coretan, v_emp, v_nama);
  insert into produksi_riwayat (id, pengajuan_id, aksi, oleh, peran, catatan)
  values ('PR_' || (floor(extract(epoch from clock_timestamp()) * 1000))::bigint || '_' || substr(md5(random()::text), 1, 5),
          p_id, case when p_keputusan = 'ACC' then 'DIPERIKSA_ACC' else 'DIPERIKSA_TOLAK' end, v_nama, v_tahap,
          case when p_keputusan = 'ACC' then 'Lolos pemeriksaan' else 'Dikembalikan ke ' || p_tujuan end
            || coalesce(' — ' || nullif(btrim(coalesce(p_catatan, '')), ''), ''));
  return json_build_object('ok', true, 'status', v_baru);
end $$;

-- Ringkasan menu: + jumlah berkas yang menunggu pemeriksaan saya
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
  if 'VERIFIKATOR' = any(v_peran) then select v_periksa + count(*) into v_periksa from produksi_pengajuan where status = 'VERIFIKASI'; end if;
  if 'BENDAHARA' = any(v_peran) then select v_periksa + count(*) into v_periksa from produksi_pengajuan where status = 'CEK_BENDAHARA'; end if;
  return json_build_object('peran', v_peran, 'admin', public.siap_produksi_admin(), 'lihatSemua', public.siap_produksi_lihat_semua(),
                           'perluSetuju', v_perlu, 'perluPeriksa', v_periksa, 'terlihat', v_terlihat);
end $$;

-- ----------------------------------------------------------------------------
-- E. RLS tabel pemeriksaan & riwayat
-- ----------------------------------------------------------------------------
alter table produksi_pemeriksaan enable row level security;
revoke all on produksi_pemeriksaan from anon;
grant select on produksi_pemeriksaan to authenticated;
drop policy if exists siap_baca on produksi_pemeriksaan;
create policy siap_baca on produksi_pemeriksaan for select to authenticated using (public.siap_produksi_boleh_lihat(pengajuan_id));

drop policy if exists siap_tambah on produksi_riwayat;
create policy siap_tambah on produksi_riwayat for insert to authenticated
  with check (public.siap_produksi_boleh_lihat(pengajuan_id)
              and aksi not in ('DISETUJUI', 'TTE_TABLET_GAGAL', 'PERSETUJUAN_DIBATALKAN', 'DIPERIKSA_ACC', 'DIPERIKSA_TOLAK'));

revoke execute on function public.siap_produksi_periksa(text, text, text, text, text) from public, anon;
grant execute on function public.siap_produksi_periksa(text, text, text, text, text) to authenticated;

commit;

-- LAPORAN
select
  (select count(*) from information_schema.columns where table_name = 'produksi_pengajuan'
     and column_name in ('simkeu_ceklis', 'berkas_screenshot', 'berkas_simkeu', 'berkas_dukung', 'berkas_gabungan', 'pernah_verifikasi')) as kolom_baru_6,
  (select count(*) from information_schema.tables where table_name = 'produksi_pemeriksaan') as tabel_pemeriksaan,
  (select count(*) from produksi_pengajuan) as jumlah_pengajuan;
