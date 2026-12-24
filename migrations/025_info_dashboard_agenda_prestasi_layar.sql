-- ============================================================================
-- 025 — INFO DASHBOARD: AGENDA, PRESTASI, KODE LAYAR TV, IZIN DASHBOARD
-- ============================================================================
-- Jalankan di Supabase > SQL Editor (aman dijalankan ulang).
--
-- A. info_agenda    : agenda kegiatan (Event besar dgn hitung mundur / kegiatan Rutin).
--                     Tampil di Beranda dashboard sampai jam selesai, lalu hilang sendiri.
-- B. info_prestasi  : capaian & penghargaan TVRI Sumsel (Juara / Penghargaan / Sertifikat),
--                     dengan tanda Unggulan untuk ditonjolkan.
--    Diisi oleh Admin SDM & Super Admin (sementara). Dibaca semua pegawai yang login.
-- C. layar_token    : "Kode Layar" untuk TV lobi — membuka Beranda dashboard tanpa login.
--                     Dibuat & dicabut oleh Super Admin.
-- D. Fungsi:
--    siap_info_dashboard(p_layar)  -> agenda aktif + prestasi untuk dashboard
--                                     (pegawai login ATAU kode layar yang sah)
--    siap_dashboard_izin(p_layar)  -> true/false; dipakai "satpam" Apps Script untuk
--                                     memastikan yang meminta data dashboard memang berhak
--    siap_layar_buat(p_nama) / siap_layar_cabut(p_id) -> kelola kode layar (Super Admin)
-- ============================================================================

-- ---------------------------------------------------------------------------
-- A. Agenda
-- ---------------------------------------------------------------------------
create table if not exists info_agenda (
  id text primary key default ('AG-' || replace(gen_random_uuid()::text, '-', '')),
  judul text not null check (length(btrim(judul)) > 0),
  jenis text not null default 'EVENT' check (jenis in ('EVENT', 'RUTIN')),
  mulai timestamptz not null,
  selesai timestamptz not null,
  tempat text,
  keterangan text,
  dibuat_oleh text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint info_agenda_urut check (selesai >= mulai)
);
create index if not exists idx_info_agenda_selesai on info_agenda(selesai);

-- ---------------------------------------------------------------------------
-- B. Prestasi
-- ---------------------------------------------------------------------------
create table if not exists info_prestasi (
  id text primary key default ('PS-' || replace(gen_random_uuid()::text, '-', '')),
  judul text not null check (length(btrim(judul)) > 0),
  jenis text not null default 'PENGHARGAAN' check (jenis in ('JUARA', 'PENGHARGAAN', 'SERTIFIKAT')),
  peringkat text,                 -- mis. "Juara 1", "Terbaik", "Harapan 2" (opsional)
  pemberi text,                   -- penyelenggara / pemberi penghargaan
  tingkat text not null default 'NASIONAL'
    check (tingkat in ('INTERNAL', 'KABUPATEN_KOTA', 'PROVINSI', 'REGIONAL', 'NASIONAL', 'INTERNASIONAL')),
  tanggal date,
  penerima text,                  -- "TVRI Sumatera Selatan", nama unit, atau nama pegawai
  keterangan text,
  unggulan boolean not null default false,
  tampil boolean not null default true,
  dibuat_oleh text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_info_prestasi_tgl on info_prestasi(tanggal desc);

-- ---------------------------------------------------------------------------
-- C. Kode layar TV
-- ---------------------------------------------------------------------------
create table if not exists layar_token (
  id text primary key default ('LY-' || replace(gen_random_uuid()::text, '-', '')),
  nama text not null check (length(btrim(nama)) > 0),
  token text not null unique,
  aktif boolean not null default true,
  dibuat_oleh text,
  created_at timestamptz not null default now(),
  dicabut_at timestamptz,
  terakhir_dipakai timestamptz
);

-- ---------------------------------------------------------------------------
-- Fungsi bantu
-- ---------------------------------------------------------------------------
create or replace function public.siap_is_super_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from users_account u where u.id = public.siap_akun_id() and u.role = 'SUPER_ADMIN')
$$;

-- Kode layar sah? (dipanggil tanpa login, dari TV)
create or replace function public.siap__layar_sah(p_layar text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(length(p_layar) >= 20, false)
     and exists (select 1 from layar_token t where t.token = p_layar and t.aktif)
$$;

-- updated_at otomatis
create or replace function public.siap__info_updated() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' and new.dibuat_oleh is null then
    new.dibuat_oleh := (select coalesce(p.nama, u.username) from users_account u left join pegawai p on p.id = u.employee_id where u.id = public.siap_akun_id());
  end if;
  return new;
end $$;
drop trigger if exists trg_info_agenda_upd on info_agenda;
create trigger trg_info_agenda_upd before insert or update on info_agenda for each row execute function public.siap__info_updated();
drop trigger if exists trg_info_prestasi_upd on info_prestasi;
create trigger trg_info_prestasi_upd before insert or update on info_prestasi for each row execute function public.siap__info_updated();

-- ---------------------------------------------------------------------------
-- Aturan akses (RLS)
-- ---------------------------------------------------------------------------
alter table info_agenda enable row level security;
alter table info_prestasi enable row level security;
alter table layar_token enable row level security;

drop policy if exists siap_baca on info_agenda;
create policy siap_baca on info_agenda for select to authenticated using (public.siap_masuk());
drop policy if exists siap_kelola on info_agenda;
create policy siap_kelola on info_agenda for all to authenticated using (public.siap_is_admin()) with check (public.siap_is_admin());

drop policy if exists siap_baca on info_prestasi;
create policy siap_baca on info_prestasi for select to authenticated using (public.siap_masuk());
drop policy if exists siap_kelola on info_prestasi;
create policy siap_kelola on info_prestasi for all to authenticated using (public.siap_is_admin()) with check (public.siap_is_admin());

-- Kode layar: hanya Super Admin yang melihat; ubah lewat fungsi
drop policy if exists siap_baca on layar_token;
create policy siap_baca on layar_token for select to authenticated using (public.siap_is_super_admin());

revoke all on info_agenda, info_prestasi, layar_token from anon;
grant select, insert, update, delete on info_agenda, info_prestasi to authenticated;
grant select on layar_token to authenticated;

-- ---------------------------------------------------------------------------
-- D. Fungsi untuk dashboard
-- ---------------------------------------------------------------------------
create or replace function public.siap_dashboard_izin(p_layar text default null) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  return public.siap_masuk() or public.siap__layar_sah(p_layar);
end $$;

create or replace function public.siap_info_dashboard(p_layar text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_lewat_layar boolean := not public.siap_masuk();
begin
  if v_lewat_layar then
    if not public.siap__layar_sah(p_layar) then
      return jsonb_build_object('ok', false, 'pesan', 'Tidak berhak');
    end if;
    update layar_token set terakhir_dipakai = now()
     where token = p_layar and (terakhir_dipakai is null or terakhir_dipakai < now() - interval '10 minutes');
  end if;
  return jsonb_build_object(
    'ok', true,
    'sekarang', now(),
    'agenda', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'judul', a.judul, 'jenis', a.jenis, 'mulai', a.mulai,
               'selesai', a.selesai, 'tempat', a.tempat, 'keterangan', a.keterangan) order by a.mulai)
      from (select * from info_agenda where selesai > now() order by mulai limit 30) a), '[]'::jsonb),
    'prestasi', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'judul', x.judul, 'jenis', x.jenis, 'peringkat', x.peringkat,
               'pemberi', x.pemberi, 'tingkat', x.tingkat, 'tanggal', x.tanggal, 'penerima', x.penerima,
               'keterangan', x.keterangan, 'unggulan', x.unggulan) order by x.tanggal desc nulls last, x.created_at desc)
      from (select * from info_prestasi where tampil order by tanggal desc nulls last, created_at desc limit 200) x), '[]'::jsonb)
  );
end $$;

create or replace function public.siap_layar_buat(p_nama text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_token text; v_id text;
begin
  if not public.siap_is_super_admin() then
    return jsonb_build_object('ok', false, 'pesan', 'Hanya Super Admin yang bisa membuat kode layar.');
  end if;
  if coalesce(btrim(p_nama), '') = '' then
    return jsonb_build_object('ok', false, 'pesan', 'Nama layar wajib diisi.');
  end if;
  v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into layar_token (nama, token, dibuat_oleh) values (btrim(p_nama), v_token, public.siap_akun_id())
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'token', v_token);
end $$;

create or replace function public.siap_layar_cabut(p_id text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.siap_is_super_admin() then
    return jsonb_build_object('ok', false, 'pesan', 'Hanya Super Admin yang bisa mencabut kode layar.');
  end if;
  update layar_token set aktif = false, dicabut_at = now() where id = p_id and aktif;
  return jsonb_build_object('ok', found);
end $$;

revoke all on function public.siap_info_dashboard(text), public.siap_dashboard_izin(text),
  public.siap_layar_buat(text), public.siap_layar_cabut(text), public.siap__layar_sah(text) from public;
grant execute on function public.siap_info_dashboard(text), public.siap_dashboard_izin(text) to anon, authenticated;
grant execute on function public.siap_layar_buat(text), public.siap_layar_cabut(text) to authenticated;

-- Cek hasil
select
  (select count(*) from info_agenda) as agenda,
  (select count(*) from info_prestasi) as prestasi,
  (select count(*) from layar_token where aktif) as kode_layar_aktif;
