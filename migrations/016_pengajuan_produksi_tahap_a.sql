-- ============================================================================
-- 016 — PENGAJUAN PRODUKSI · TAHAP A (T1–T4)
-- ============================================================================
-- Jalankan SEKALI di Supabase Dashboard > SQL Editor (setelah 010–015).
-- Aman dijalankan ulang.
--
-- Isi:
--   A. Akun "Admin Produksi" (akun bersama, terpisah dari Admin SDM)
--   B. Tabel: hak peran produksi, pengajuan, pengisi acara, data orang (panggil ulang),
--      persetujuan pejabat (TTE), riwayat
--   C. Aturan akses (RLS): Admin SDM TIDAK bisa melihat produksi
--   D. Fungsi TTE pejabat: lewat akun sendiri, atau di tablet UM dengan password
--      pejabat itu sendiri (tanda tangan tersimpan pejabat tidak pernah dipakai
--      dari perangkat UM)
--   E. Bucket berkas "produksi" (privat)
--   F. Tanggal rilis Produksi (diatur Admin Produksi; awal: belum dijadwalkan)
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- A. Akun Admin Produksi
-- ----------------------------------------------------------------------------
create temp table if not exists _hasil016 (kunci text, nilai text);
delete from _hasil016;
do $$
declare v_pw text;
begin
  if not exists (select 1 from users_account where username = 'adminproduksi') then
    v_pw := 'Prd-' || substr(md5(random()::text || clock_timestamp()::text), 1, 8);
    insert into users_account (id, employee_id, username, password_hash, role, is_first_login, must_change_password, is_active)
    values ('USR_ADMIN_PRODUKSI', null, 'adminproduksi', encode(extensions.digest(v_pw, 'sha256'), 'hex'), 'ADMIN_PRODUKSI', true, true, true);
    insert into _hasil016 values ('password_sementara_adminproduksi', v_pw);
  else
    insert into _hasil016 values ('password_sementara_adminproduksi', '(akun sudah ada — password tidak diubah)');
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- B. Tabel
-- ----------------------------------------------------------------------------
create table if not exists produksi_akses (
  id text primary key,
  employee_id text not null references pegawai(id),
  employee_nama text not null,
  employee_nip text not null,
  peran text not null check (peran in ('UM', 'VERIFIKATOR', 'BENDAHARA', 'OPERATOR_SAKTI', 'PPK')),
  jabatan_label text,                      -- contoh: "PPK-Program Berita" (dipakai di dokumen)
  status text not null default 'AKTIF' check (status in ('AKTIF', 'TIDAK_AKTIF')),
  granted_at timestamptz not null default now(),
  granted_by text,
  revoked_at timestamptz,
  revoked_by text
);
create unique index if not exists uq_produksi_akses_aktif on produksi_akses(employee_id, peran) where status = 'AKTIF';
-- Selain UM: 1 peran = 1 orang aktif
create unique index if not exists uq_produksi_peran_tunggal on produksi_akses(peran) where status = 'AKTIF' and peran <> 'UM';

create table if not exists produksi_nomor (bulan text primary key, terakhir int not null default 0);

create table if not exists produksi_pengajuan (
  id text primary key,
  nomor text unique,
  status text not null default 'DRAF' check (status in ('DRAF', 'DOKUMEN', 'SIAP_SIMKEU', 'DIBATALKAN')),
  um_id text not null references pegawai(id),
  um_nama text, um_nip text,
  -- T1: dari Nota Dinas
  nodin_nomor text,
  nodin_tanggal date,
  kode_pembeda text,
  acara text not null default '',
  jumlah_paket int not null default 1,
  tanggal_produksi jsonb not null default '[]'::jsonb,   -- ["2026-12-20", ...]
  durasi text,
  pukul text,
  lokasi_jenis text not null default 'STUDIO' check (lokasi_jenis in ('STUDIO', 'LUAR')),
  lokasi text,
  siaran text,
  kode_mak text,
  tanggal_surat date,                                     -- tanggal Surat Penunjukan
  -- Pejabat
  produser_id text references pegawai(id), produser_nama text, produser_nip text,
  jenis_katim text check (jenis_katim in ('PROGRAM', 'BERITA', 'KMB')),
  katim_id text references pegawai(id), katim_nama text, katim_nip text, katim_jabatan text,
  ppk_id text references pegawai(id), ppk_nama text, ppk_nip text, ppk_jabatan text,
  bendahara_id text references pegawai(id), bendahara_nama text, bendahara_nip text,
  -- Berkas unggahan [{path, nama, ukuran, tipe}]
  berkas_t1 jsonb not null default '[]'::jsonb,
  berkas_kak jsonb not null default '[]'::jsonb,
  berkas_spkp jsonb not null default '[]'::jsonb,
  -- Realisasi: biaya tambahan [{kelompok, kode, uraian, rincian, jumlah}]
  biaya jsonb not null default '[]'::jsonb,
  -- Laporan hasil produksi
  hasil_audio text not null default 'BAIK',
  hasil_video text not null default 'BAIK',
  hasil_siaran text not null default 'LAYAK',
  alasan_batal text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_produksi_um on produksi_pengajuan(um_id);
create index if not exists idx_produksi_status on produksi_pengajuan(status);

create table if not exists produksi_orang (
  id text primary key,
  nama text not null,
  alamat text,
  nik text,
  bank text,
  no_rek text,
  npwp text,
  ktp_path text,
  dibuat_oleh text,
  updated_at timestamptz not null default now()
);
create index if not exists idx_produksi_orang_nama on produksi_orang(lower(nama));

create table if not exists produksi_pengisi (
  id text primary key,
  pengajuan_id text not null references produksi_pengajuan(id) on delete cascade,
  urutan int not null default 1,
  orang_id text references produksi_orang(id),
  nama text not null,
  peran text not null default 'Narasumber',
  alamat text,
  nik text, bank text, no_rek text, npwp text,
  ktp_path text,
  honor numeric(14,0) not null default 0,
  pph_persen numeric(6,3) not null default 0,
  ttd1 text, ttd1_at timestamptz,     -- TTE ke-1: Surat Penunjukan & Berita Acara
  ttd2 text, ttd2_at timestamptz,     -- TTE ke-2: Kuitansi (tanda terima)
  created_at timestamptz not null default now()
);
create index if not exists idx_produksi_pengisi_p on produksi_pengisi(pengajuan_id);

create table if not exists produksi_persetujuan (
  id text primary key,
  pengajuan_id text not null references produksi_pengajuan(id) on delete cascade,
  peran text not null check (peran in ('PRODUSER', 'KATIM', 'UM', 'PPK', 'BENDAHARA')),
  employee_id text not null,
  nama text, nip text,
  ttd text not null,
  cara text not null check (cara in ('AKUN', 'TABLET')),
  created_at timestamptz not null default now(),
  unique (pengajuan_id, peran)
);

create table if not exists produksi_riwayat (
  id text primary key,
  pengajuan_id text not null references produksi_pengajuan(id) on delete cascade,
  aksi text not null,
  oleh text,
  peran text,
  catatan text,
  created_at timestamptz not null default now()
);
create index if not exists idx_produksi_riwayat_p on produksi_riwayat(pengajuan_id, created_at);

-- ----------------------------------------------------------------------------
-- C. Fungsi bantu akses
-- ----------------------------------------------------------------------------
create or replace function public.siap_produksi_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from users_account u where u.id = public.siap_akun_id() and u.role in ('ADMIN_PRODUKSI', 'SUPER_ADMIN'))
$$;

create or replace function public.siap_produksi_peran(p_peran text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from produksi_akses a
                 where a.status = 'AKTIF' and a.peran = p_peran and a.employee_id = public.siap_employee_id())
$$;

create or replace function public.siap_produksi_lihat_semua() returns boolean
language sql stable security definer set search_path = public as $$
  select public.siap_produksi_admin() or public.siap_is_kepsta()
      or public.siap_produksi_peran('PPK') or public.siap_produksi_peran('BENDAHARA')
$$;

-- peserta = siapa pun yang terlibat di produksi (untuk data orang & daftar peran)
create or replace function public.siap_produksi_peserta() returns boolean
language sql stable security definer set search_path = public as $$
  select public.siap_produksi_lihat_semua()
      or exists (select 1 from produksi_akses a where a.status = 'AKTIF' and a.employee_id = public.siap_employee_id())
$$;

create or replace function public.siap_produksi_boleh_lihat(p_id text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.siap_produksi_lihat_semua()
      or exists (select 1 from produksi_pengajuan p
                 where p.id = p_id
                   and public.siap_employee_id() in (p.um_id, p.produser_id, p.katim_id))
$$;

create or replace function public.siap_produksi_boleh_ubah(p_id text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.siap_produksi_admin()
      or exists (select 1 from produksi_pengajuan p
                 where p.id = p_id and p.um_id = public.siap_employee_id() and p.status in ('DRAF', 'DOKUMEN'))
$$;

-- ----------------------------------------------------------------------------
-- Penjaga data pengajuan (berlaku untuk semua selain Admin Produksi / Super Admin)
-- ----------------------------------------------------------------------------
create or replace function public.siap__jaga_produksi() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_bln text; v_no int; v_rilis text; v_kurang text;
begin
  if tg_op = 'INSERT' then
    -- nomor otomatis PRD-YYYYMM-0001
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
  if auth.uid() is null or public.siap_produksi_admin() then return new; end if;
  new.um_id := old.um_id;
  if old.status = 'DIBATALKAN' then raise exception 'Pengajuan yang sudah dibatalkan tidak bisa diubah.'; end if;
  if new.status <> old.status then
    if new.status = 'DIBATALKAN' then
      if coalesce(btrim(new.alasan_batal), '') = '' then raise exception 'Alasan pembatalan wajib diisi.'; end if;
    elsif not ((old.status = 'DRAF' and new.status = 'DOKUMEN')
            or (old.status = 'DOKUMEN' and new.status in ('DRAF', 'SIAP_SIMKEU'))
            or (old.status = 'SIAP_SIMKEU' and new.status = 'DOKUMEN')) then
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
  elsif old.status not in ('DRAF', 'DOKUMEN') then
    raise exception 'Pengajuan berstatus % tidak bisa diubah. Buka untuk revisi terlebih dahulu.', old.status;
  end if;
  return new;
end $$;
drop trigger if exists trg_siap_jaga_produksi on produksi_pengajuan;
create trigger trg_siap_jaga_produksi before insert or update on produksi_pengajuan
  for each row execute function public.siap__jaga_produksi();

-- ----------------------------------------------------------------------------
-- D. Persetujuan & TTE pejabat (hanya lewat fungsi; tabelnya tidak bisa diisi langsung)
-- ----------------------------------------------------------------------------
create or replace function public.siap__produksi_pejabat(p produksi_pengajuan, p_peran text) returns text
language sql immutable as $$
  select case p_peran when 'PRODUSER' then p.produser_id when 'KATIM' then p.katim_id when 'UM' then p.um_id
                      when 'PPK' then p.ppk_id when 'BENDAHARA' then p.bendahara_id end
$$;

create or replace function public.siap__produksi_simpan_setuju(p produksi_pengajuan, p_peran text, p_emp text, p_ttd text, p_cara text, p_oleh text)
returns void language plpgsql security definer set search_path = public as $$
declare v_peg pegawai;
begin
  select * into v_peg from pegawai where id = p_emp;
  insert into produksi_persetujuan (id, pengajuan_id, peran, employee_id, nama, nip, ttd, cara)
  values ('PS_' || p.id || '_' || p_peran, p.id, p_peran, p_emp, v_peg.nama, v_peg.nip, p_ttd, p_cara)
  on conflict (pengajuan_id, peran) do update
    set employee_id = excluded.employee_id, nama = excluded.nama, nip = excluded.nip,
        ttd = excluded.ttd, cara = excluded.cara, created_at = now();
  insert into produksi_riwayat (id, pengajuan_id, aksi, oleh, peran, catatan)
  values ('PR_' || (floor(extract(epoch from clock_timestamp()) * 1000))::bigint || '_' || substr(md5(random()::text), 1, 5),
          p.id, 'DISETUJUI', coalesce(p_oleh, v_peg.nama), p_peran,
          case p_cara when 'TABLET' then 'Setuju & TTE di perangkat UM (password pejabat)' else 'Setuju & TTE dari akun sendiri' end);
end $$;

-- Cara ②: pejabat menyetujui dari akunnya sendiri
create or replace function public.siap_produksi_setuju_akun(p_id text, p_peran text, p_ttd text default null)
returns json language plpgsql security definer set search_path = public as $$
declare p produksi_pengajuan; v_emp text; v_ttd text;
begin
  v_emp := public.siap_employee_id();
  if v_emp is null then return json_build_object('ok', false, 'pesan', 'Akun ini tidak terhubung ke data pegawai.'); end if;
  select * into p from produksi_pengajuan where id = p_id;
  if not found then return json_build_object('ok', false, 'pesan', 'Pengajuan tidak ditemukan.'); end if;
  if p.status <> 'DOKUMEN' then return json_build_object('ok', false, 'pesan', 'Persetujuan hanya bisa saat tahap Dokumen & Tanda Tangan.'); end if;
  if public.siap__produksi_pejabat(p, p_peran) is distinct from v_emp then
    return json_build_object('ok', false, 'pesan', 'Anda bukan pejabat untuk peran ini di pengajuan tersebut.');
  end if;
  v_ttd := nullif(btrim(coalesce(p_ttd, '')), '');
  if v_ttd is null then
    select data_url into v_ttd from tanda_tangan_pegawai where employee_id = v_emp;
    if v_ttd is null then return json_build_object('ok', false, 'pesan', 'BELUM_ADA_TTD'); end if;
  else
    insert into tanda_tangan_pegawai (employee_id, data_url) values (v_emp, v_ttd) on conflict (employee_id) do nothing;
  end if;
  perform public.siap__produksi_simpan_setuju(p, p_peran, v_emp, v_ttd, 'AKUN', null);
  return json_build_object('ok', true);
end $$;

-- Cara ①: di tablet UM — pejabat mengetik password SIAP-nya sendiri lalu tanda tangan langsung
create or replace function public.siap_produksi_setuju_tablet(p_id text, p_peran text, p_password text, p_ttd text)
returns json language plpgsql security definer set search_path = public as $$
declare p produksi_pengajuan; v_target text; v_akun text; v_gagal int; v_nama text;
begin
  select * into p from produksi_pengajuan where id = p_id;
  if not found then return json_build_object('ok', false, 'pesan', 'Pengajuan tidak ditemukan.'); end if;
  if p.um_id is distinct from public.siap_employee_id() then
    return json_build_object('ok', false, 'pesan', 'Hanya UM pemilik pengajuan yang bisa membuka TTE di perangkatnya.');
  end if;
  if p.status <> 'DOKUMEN' then return json_build_object('ok', false, 'pesan', 'Persetujuan hanya bisa saat tahap Dokumen & Tanda Tangan.'); end if;
  if p_peran = 'UM' then return json_build_object('ok', false, 'pesan', 'UM menyetujui dari akunnya sendiri.'); end if;
  if coalesce(btrim(p_ttd), '') = '' then return json_build_object('ok', false, 'pesan', 'Tanda tangan belum digambar.'); end if;
  v_target := public.siap__produksi_pejabat(p, p_peran);
  if v_target is null then return json_build_object('ok', false, 'pesan', 'Pejabat untuk peran ini belum ditentukan.'); end if;
  select count(*) into v_gagal from produksi_riwayat
   where pengajuan_id = p_id and peran = p_peran and aksi = 'TTE_TABLET_GAGAL' and created_at > now() - interval '15 minutes';
  if v_gagal >= 5 then return json_build_object('ok', false, 'pesan', 'Terlalu banyak percobaan salah. Coba lagi 15 menit lagi, atau setujui dari akun pejabat sendiri.'); end if;
  select id into v_akun from users_account where employee_id = v_target and coalesce(is_active, true) order by created_at nulls last limit 1;
  select nama into v_nama from pegawai where id = v_target;
  if v_akun is null or not public.siap__cocok_password(v_akun, coalesce(p_password, '')) then
    insert into produksi_riwayat (id, pengajuan_id, aksi, oleh, peran, catatan)
    values ('PR_' || (floor(extract(epoch from clock_timestamp()) * 1000))::bigint || '_' || substr(md5(random()::text), 1, 5),
            p_id, 'TTE_TABLET_GAGAL', v_nama, p_peran, 'Password pejabat salah');
    return json_build_object('ok', false, 'pesan', 'Password ' || coalesce(v_nama, 'pejabat') || ' salah (percobaan ' || (v_gagal + 1) || '/5).');
  end if;
  perform public.siap__produksi_simpan_setuju(p, p_peran, v_target, p_ttd, 'TABLET', null);
  return json_build_object('ok', true);
end $$;

-- Membatalkan persetujuan (minta tanda tangan ulang): UM pemilik, pejabatnya sendiri, atau Admin Produksi
create or replace function public.siap_produksi_batal_setuju(p_id text, p_peran text)
returns json language plpgsql security definer set search_path = public as $$
declare p produksi_pengajuan; v_emp text; v_ps produksi_persetujuan;
begin
  v_emp := public.siap_employee_id();
  select * into p from produksi_pengajuan where id = p_id;
  select * into v_ps from produksi_persetujuan where pengajuan_id = p_id and peran = p_peran;
  if p.id is null or v_ps.id is null then return json_build_object('ok', false, 'pesan', 'Persetujuan tidak ditemukan.'); end if;
  if not (public.siap_produksi_admin() or (p.um_id = v_emp and p.status = 'DOKUMEN') or v_ps.employee_id = v_emp) then
    return json_build_object('ok', false, 'pesan', 'Tidak berhak membatalkan persetujuan ini.');
  end if;
  delete from produksi_persetujuan where id = v_ps.id;
  insert into produksi_riwayat (id, pengajuan_id, aksi, oleh, peran, catatan)
  values ('PR_' || (floor(extract(epoch from clock_timestamp()) * 1000))::bigint || '_' || substr(md5(random()::text), 1, 5),
          p_id, 'PERSETUJUAN_DIBATALKAN', coalesce((select nama from pegawai where id = v_emp), 'Admin Produksi'), p_peran, 'Tanda tangan perlu diulang');
  return json_build_object('ok', true);
end $$;

-- Ringkasan untuk menu: peran saya, jumlah yang menunggu persetujuan saya
create or replace function public.siap_produksi_ringkas_saya()
returns json language plpgsql stable security definer set search_path = public as $$
declare v_emp text; v_peran text[]; v_perlu int; v_terlihat int;
begin
  v_emp := public.siap_employee_id();
  select coalesce(array_agg(peran), '{}') into v_peran from produksi_akses where status = 'AKTIF' and employee_id = v_emp;
  select count(*) into v_terlihat from produksi_pengajuan p where public.siap_produksi_boleh_lihat(p.id);
  select count(*) into v_perlu from produksi_pengajuan p
   cross join unnest(array['PRODUSER', 'KATIM', 'UM', 'PPK', 'BENDAHARA']) r(peran)
   where p.status = 'DOKUMEN' and v_emp is not null and public.siap__produksi_pejabat(p, r.peran) = v_emp
     and not exists (select 1 from produksi_persetujuan s where s.pengajuan_id = p.id and s.peran = r.peran);
  return json_build_object('peran', v_peran, 'admin', public.siap_produksi_admin(), 'lihatSemua', public.siap_produksi_lihat_semua(),
                           'perluSetuju', v_perlu, 'terlihat', v_terlihat);
end $$;

-- ----------------------------------------------------------------------------
-- RLS
-- ----------------------------------------------------------------------------
do $$
declare t text; pol record;
begin
  foreach t in array array['produksi_akses', 'produksi_nomor', 'produksi_pengajuan', 'produksi_orang',
                           'produksi_pengisi', 'produksi_persetujuan', 'produksi_riwayat'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    for pol in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', pol.policyname, t);
    end loop;
  end loop;
end $$;

create policy siap_baca on produksi_akses for select to authenticated using ((select public.siap_masuk()));
create policy siap_tambah on produksi_akses for insert to authenticated with check ((select public.siap_produksi_admin()));
create policy siap_ubah on produksi_akses for update to authenticated using ((select public.siap_produksi_admin()));

create policy siap_baca on produksi_pengajuan for select to authenticated
  using ((select public.siap_produksi_lihat_semua())
         or (select public.siap_employee_id()) in (um_id, produser_id, katim_id));
create policy siap_tambah on produksi_pengajuan for insert to authenticated
  with check ((select public.siap_produksi_admin()) or (select public.siap_produksi_peran('UM')));
create policy siap_ubah on produksi_pengajuan for update to authenticated
  using ((select public.siap_produksi_admin()) or um_id = (select public.siap_employee_id()));

create policy siap_baca on produksi_orang for select to authenticated using ((select public.siap_produksi_peserta()));
create policy siap_tambah on produksi_orang for insert to authenticated with check ((select public.siap_produksi_peserta()));
create policy siap_ubah on produksi_orang for update to authenticated using ((select public.siap_produksi_peserta()));

create policy siap_baca on produksi_pengisi for select to authenticated using (public.siap_produksi_boleh_lihat(pengajuan_id));
create policy siap_tambah on produksi_pengisi for insert to authenticated with check (public.siap_produksi_boleh_ubah(pengajuan_id));
create policy siap_ubah on produksi_pengisi for update to authenticated using (public.siap_produksi_boleh_ubah(pengajuan_id));
create policy siap_hapus on produksi_pengisi for delete to authenticated using (public.siap_produksi_boleh_ubah(pengajuan_id));

create policy siap_baca on produksi_persetujuan for select to authenticated using (public.siap_produksi_boleh_lihat(pengajuan_id));
-- (tidak ada aturan tambah/ubah/hapus: hanya lewat fungsi di atas)

create policy siap_baca on produksi_riwayat for select to authenticated using (public.siap_produksi_boleh_lihat(pengajuan_id));
create policy siap_tambah on produksi_riwayat for insert to authenticated
  with check (public.siap_produksi_boleh_lihat(pengajuan_id) and aksi not in ('DISETUJUI', 'TTE_TABLET_GAGAL', 'PERSETUJUAN_DIBATALKAN'));

-- ----------------------------------------------------------------------------
-- E. Bucket berkas produksi (privat). Path: p/<id pengajuan>/... atau o/<id orang>/...
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('produksi', 'produksi', false, 20971520)
on conflict (id) do update set public = false;

create or replace function public.siap_produksi_boleh_berkas(p_name text, p_tulis boolean) returns boolean
language sql stable security definer set search_path = public as $$
  select case split_part(p_name, '/', 1)
    when 'p' then case when p_tulis then public.siap_produksi_boleh_ubah(split_part(p_name, '/', 2))
                       else public.siap_produksi_boleh_lihat(split_part(p_name, '/', 2)) end
    when 'o' then public.siap_produksi_peserta()
    else false end
$$;

drop policy if exists siap_produksi_berkas_baca on storage.objects;
drop policy if exists siap_produksi_berkas_unggah on storage.objects;
drop policy if exists siap_produksi_berkas_ubah on storage.objects;
drop policy if exists siap_produksi_berkas_hapus on storage.objects;
create policy siap_produksi_berkas_baca on storage.objects for select to authenticated
  using (bucket_id = 'produksi' and public.siap_produksi_boleh_berkas(name, false));
create policy siap_produksi_berkas_unggah on storage.objects for insert to authenticated
  with check (bucket_id = 'produksi' and public.siap_produksi_boleh_berkas(name, true));
create policy siap_produksi_berkas_ubah on storage.objects for update to authenticated
  using (bucket_id = 'produksi' and public.siap_produksi_boleh_berkas(name, true));
create policy siap_produksi_berkas_hapus on storage.objects for delete to authenticated
  using (bucket_id = 'produksi' and public.siap_produksi_boleh_berkas(name, true));

-- ----------------------------------------------------------------------------
-- F. Rilis Produksi: belum dijadwalkan (Admin Produksi menentukan tanggalnya)
-- ----------------------------------------------------------------------------
insert into app_settings (key, value, updated_at, updated_by)
values ('PRODUKSI_RILIS', '2099-12-31', now(), 'SQL 016')
on conflict (key) do nothing;

drop policy if exists siap_produksi_rilis_tambah on app_settings;
drop policy if exists siap_produksi_rilis_ubah on app_settings;
create policy siap_produksi_rilis_tambah on app_settings for insert to authenticated
  with check (key = 'PRODUKSI_RILIS' and (select public.siap_produksi_admin()));
create policy siap_produksi_rilis_ubah on app_settings for update to authenticated
  using (key = 'PRODUKSI_RILIS' and (select public.siap_produksi_admin()))
  with check (key = 'PRODUKSI_RILIS' and (select public.siap_produksi_admin()));

-- ----------------------------------------------------------------------------
-- Hak menjalankan fungsi
-- ----------------------------------------------------------------------------
revoke execute on function public.siap__jaga_produksi() from public, anon, authenticated;
revoke execute on function public.siap__produksi_simpan_setuju(produksi_pengajuan, text, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.siap_produksi_setuju_akun(text, text, text) from public, anon;
revoke execute on function public.siap_produksi_setuju_tablet(text, text, text, text) from public, anon;
revoke execute on function public.siap_produksi_batal_setuju(text, text) from public, anon;
revoke execute on function public.siap_produksi_ringkas_saya() from public, anon;
grant execute on function public.siap_produksi_setuju_akun(text, text, text) to authenticated;
grant execute on function public.siap_produksi_setuju_tablet(text, text, text, text) to authenticated;
grant execute on function public.siap_produksi_batal_setuju(text, text) to authenticated;
grant execute on function public.siap_produksi_ringkas_saya() to authenticated;

commit;

-- ----------------------------------------------------------------------------
-- LAPORAN
-- ----------------------------------------------------------------------------
select
  (select nilai from _hasil016 where kunci = 'password_sementara_adminproduksi') as password_sementara_adminproduksi,
  (select count(*) from information_schema.tables where table_name like 'produksi\_%') as jumlah_tabel_produksi,
  (select public from storage.buckets where id = 'produksi') as bucket_produksi_publik,
  (select value from app_settings where key = 'PRODUKSI_RILIS') as tanggal_rilis_produksi;
