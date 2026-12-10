-- ============================================================================
-- 010 — KEAMANAN: LOGIN LEWAT SUPABASE AUTH + ATURAN AKSES (RLS) PER PERAN
-- ============================================================================
-- Jalankan SEKALI di Supabase Dashboard > SQL Editor, SETELAH migrasi 004–009,
-- dan SEBELUM men-deploy aplikasi versi "keamanan". Aman dijalankan ulang.
--
-- Apa yang berubah (bahasa sederhana):
--  1. Password tidak lagi dicek di browser. Pengecekan pindah ke server
--     (fungsi siap_login + Supabase Auth). Password disimpan dengan bcrypt.
--  2. Akun lama dipindahkan OTOMATIS saat pegawai login pertama kali setelah
--     update ini — pegawai tetap memakai password yang sama.
--  3. Pengunjung yang belum login (anon) tidak bisa membaca data apa pun.
--  4. Setiap tabel punya aturan: siapa boleh melihat / mengubah apa.
--  5. Bucket berkas (sertifikat, lampiran/surat dokter) menjadi PRIVAT.
--  6. Kunci login 15 menit setelah 5x salah password (dicatat di server).
-- ============================================================================

begin;

create extension if not exists pgcrypto with schema extensions;

-- ----------------------------------------------------------------------------
-- A. Kolom tambahan di users_account
-- ----------------------------------------------------------------------------
alter table users_account add column if not exists auth_user_id uuid;
alter table users_account add column if not exists gagal_login integer not null default 0;
alter table users_account add column if not exists kunci_sampai timestamptz;
alter table users_account add column if not exists must_change_password boolean default false;
alter table users_account add column if not exists is_first_login boolean default true;
alter table users_account add column if not exists last_login timestamptz;
alter table users_account alter column password_hash drop not null;
create unique index if not exists uq_users_account_auth_user on users_account(auth_user_id) where auth_user_id is not null;

-- Akun admin: dulu ada "akun admin cadangan" yang tertanam di kode aplikasi
-- (password sdmtvrisumsel). Kode itu sudah dihapus. Bila di database belum ada
-- akun ber-username 'admin', dibuat di sini dengan password yang sama dan
-- WAJIB diganti saat login pertama.
do $$
begin
  if not exists (select 1 from users_account where username = 'admin') then
    insert into users_account (id, employee_id, username, password_hash, role, is_first_login, must_change_password, is_active)
    values ('USR_ADMIN', null, 'admin', encode(extensions.digest('sdmtvrisumsel', 'sha256'), 'hex'), 'ADMIN_SDM', true, true, true);
    raise notice 'Akun admin dibuat (username admin). Segera login dan ganti password.';
  end if;
exception when others then
  raise notice 'Akun admin tidak dibuat otomatis: %', sqlerrm;
end $$;

-- ----------------------------------------------------------------------------
-- B. Fungsi bantu "siapa saya" (dipakai oleh aturan akses)
-- ----------------------------------------------------------------------------
create or replace function public.siap_akun_id() returns text
language sql stable security definer set search_path = public as $$
  select u.id from users_account u
  left join pegawai p on p.id = u.employee_id
  where u.auth_user_id = auth.uid()
    and coalesce(u.is_active, true)
    and (coalesce(u.employee_id, '') = '' or (p.id is not null and p.deleted_at is null and coalesce(p.aktif, true)))
  limit 1
$$;

create or replace function public.siap_masuk() returns boolean
language sql stable security definer set search_path = public as $$
  select public.siap_akun_id() is not null
$$;

create or replace function public.siap_employee_id() returns text
language sql stable security definer set search_path = public as $$
  select nullif(u.employee_id, '') from users_account u where u.id = public.siap_akun_id()
$$;

create or replace function public.siap_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from users_account u where u.id = public.siap_akun_id() and u.role in ('ADMIN_SDM', 'SUPER_ADMIN'))
$$;

create or replace function public.siap_is_kepsta() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from users_account u where u.id = public.siap_akun_id() and u.role = 'KEPALA_STASIUN')
      or exists (
        select 1 from kepala_stasiun_access k
        left join pegawai p on p.id = public.siap_employee_id()
        where k.status = 'AKTIF'
          and (k.employee_id = public.siap_employee_id() or (p.nip is not null and k.employee_nip = p.nip))
      )
$$;

create or replace function public.siap_tim_katim() returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(k.tim), '{}') from katim_access k
  where k.status = 'AKTIF' and k.employee_id = public.siap_employee_id()
$$;

create or replace function public.siap_tim_saya() returns text
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(btrim(p.tim_cuti), ''), p.unit_kerja) from pegawai p where p.id = public.siap_employee_id()
$$;

-- admin atau kepsta = boleh melihat semua data monitoring
create or replace function public.siap_is_pimpinan() returns boolean
language sql stable security definer set search_path = public as $$
  select public.siap_is_admin() or public.siap_is_kepsta()
$$;

-- ----------------------------------------------------------------------------
-- C. Fungsi internal pengelolaan password (TIDAK bisa dipanggil dari aplikasi)
-- ----------------------------------------------------------------------------
create or replace function public.siap__email_akun(p_akun_id text) returns text
language sql immutable as $$
  select lower(regexp_replace(p_akun_id, '[^A-Za-z0-9._-]', '-', 'g')) || '@siap-tvriss.local'
$$;

create or replace function public.siap__log(p_user_id text, p_nama text, p_aksi text, p_modul text, p_desk text, p_status text, p_role text)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into audit_logs (id, datetime, user_id, user_nama, action, module, description, status, ip_address, browser, role)
  values ('LOG_' || (floor(extract(epoch from clock_timestamp()) * 1000))::bigint || '_' || substr(md5(random()::text), 1, 4),
          to_char(now() at time zone 'Asia/Jakarta', 'DD/MM/YYYY, HH24.MI.SS'),
          p_user_id, p_nama, p_aksi, p_modul, p_desk, p_status, 'server', 'server', p_role);
exception when others then
  null; -- log bersifat pelengkap; jangan gagalkan proses utama
end $$;

/** Buat/ubah akun Supabase Auth untuk satu baris users_account, lalu hapus hash lama. */
create or replace function public.siap__set_password(p_akun_id text, p_password text)
returns void language plpgsql security definer set search_path = public, extensions, auth as $$
declare
  v_uid uuid;
  v_email text := public.siap__email_akun(p_akun_id);
begin
  select auth_user_id into v_uid from users_account where id = p_akun_id;
  if v_uid is not null and not exists (select 1 from auth.users where id = v_uid) then
    v_uid := null;
  end if;
  if v_uid is null then
    select id into v_uid from auth.users where email = v_email;
  end if;

  if v_uid is null then
    v_uid := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                            confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated', v_email,
            extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
            jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
            jsonb_build_object('siap_akun_id', p_akun_id), now(), now(), '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_uid, v_uid::text,
            jsonb_build_object('sub', v_uid::text, 'email', v_email, 'email_verified', true),
            'email', now(), now(), now());
  else
    update auth.users
       set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')),
           updated_at = now()
     where id = v_uid;
  end if;

  update users_account set auth_user_id = v_uid, password_hash = null where id = p_akun_id;
end $$;

create or replace function public.siap__cocok_password(p_akun_id text, p_password text) returns boolean
language plpgsql stable security definer set search_path = public, extensions, auth as $$
declare
  v_uid uuid; v_hash_lama text; v_enc text;
begin
  select auth_user_id, password_hash into v_uid, v_hash_lama from users_account where id = p_akun_id;
  if v_uid is not null then
    select encrypted_password into v_enc from auth.users where id = v_uid;
    if v_enc is not null and v_enc <> '' then
      return v_enc = extensions.crypt(p_password, v_enc);
    end if;
  end if;
  if v_hash_lama is not null then
    return v_hash_lama = encode(extensions.digest(p_password, 'sha256'), 'hex');
  end if;
  return false;
end $$;

create or replace function public.siap__putus_sesi(p_akun_id text) returns void
language plpgsql security definer set search_path = public, auth as $$
declare v_uid uuid;
begin
  select auth_user_id into v_uid from users_account where id = p_akun_id;
  if v_uid is not null then
    delete from auth.sessions where user_id = v_uid;
  end if;
exception when others then null;
end $$;

-- ----------------------------------------------------------------------------
-- D. Fungsi yang dipanggil aplikasi (RPC)
-- ----------------------------------------------------------------------------

/** Langkah 1 login (boleh dipanggil sebelum login). Mengecek password, mengunci
    setelah 5x salah, memindahkan akun lama ke Supabase Auth, lalu memberi tahu
    email internal yang dipakai aplikasi untuk langkah 2 (signInWithPassword). */
create or replace function public.siap_login(p_username text, p_password text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_in text := btrim(coalesce(p_username, ''));
  v_digits text := regexp_replace(btrim(coalesce(p_username, '')), '\D', '', 'g');
  v_pw text := coalesce(p_password, '');
  v_peg pegawai%rowtype;
  v_akun users_account%rowtype;
  v_nama text;
  v_sisa integer;
begin
  if v_in = '' or v_pw = '' then
    return jsonb_build_object('ok', false, 'pesan', 'Isi Username/NIP dan password.');
  end if;

  select * into v_peg from pegawai p
   where p.deleted_at is null
     and (p.nip = v_in or p.id = v_in or (length(v_digits) >= 8 and regexp_replace(coalesce(p.nip, ''), '\D', '', 'g') = v_digits))
   order by (p.nip = v_in) desc limit 1;

  select * into v_akun from users_account u
   where u.username = v_in or (v_peg.id is not null and u.employee_id = v_peg.id)
   order by (u.username = v_in) desc limit 1;

  if v_akun.id is not null and v_peg.id is null and coalesce(v_akun.employee_id, '') <> '' then
    select * into v_peg from pegawai where id = v_akun.employee_id;
  end if;
  v_nama := coalesce(v_peg.nama, v_in);

  if v_akun.id is null then
    perform public.siap__log(v_in, v_nama, 'LOGIN_FAILED', 'AUTH', 'Login gagal: Username/NIP tidak terdaftar', 'FAILED', 'UNAUTHORIZED');
    return jsonb_build_object('ok', false, 'pesan', format('Username/NIP "%s" tidak terdaftar.', v_in));
  end if;

  if not coalesce(v_akun.is_active, true) or (v_peg.id is not null and (v_peg.deleted_at is not null or not coalesce(v_peg.aktif, true))) then
    perform public.siap__log(v_akun.id, v_nama, 'LOGIN_FAILED', 'AUTH', 'Login gagal: akun non-aktif', 'FAILED', 'UNAUTHORIZED');
    return jsonb_build_object('ok', false, 'pesan', 'Akun ini berstatus NON-AKTIF. Hubungi Admin SDM.');
  end if;

  if v_akun.kunci_sampai is not null and v_akun.kunci_sampai > now() then
    v_sisa := ceil(extract(epoch from (v_akun.kunci_sampai - now())))::integer;
    return jsonb_build_object('ok', false, 'terkunci', true, 'sisa_detik', v_sisa,
      'pesan', 'Terlalu banyak percobaan gagal. Akun dikunci sementara, coba lagi nanti.');
  end if;

  if not public.siap__cocok_password(v_akun.id, v_pw) then
    update users_account
       set gagal_login = case when coalesce(gagal_login, 0) + 1 >= 5 then 0 else coalesce(gagal_login, 0) + 1 end,
           kunci_sampai = case when coalesce(gagal_login, 0) + 1 >= 5 then now() + interval '15 minutes' else null end
     where id = v_akun.id;
    perform public.siap__log(v_akun.id, v_nama, 'LOGIN_FAILED', 'AUTH',
      format('Password salah (percobaan %s/5)', coalesce(v_akun.gagal_login, 0) + 1), 'FAILED', 'UNAUTHORIZED');
    if coalesce(v_akun.gagal_login, 0) + 1 >= 5 then
      return jsonb_build_object('ok', false, 'terkunci', true, 'sisa_detik', 900,
        'pesan', 'Anda telah 5 kali salah memasukkan password. Akun dikunci 15 menit.');
    end if;
    return jsonb_build_object('ok', false,
      'pesan', format('Password yang Anda masukkan salah (percobaan %s/5).', coalesce(v_akun.gagal_login, 0) + 1));
  end if;

  -- Password benar. Akun lama (belum di Supabase Auth) dipindahkan sekarang.
  if v_akun.auth_user_id is null or v_akun.password_hash is not null then
    perform public.siap__set_password(v_akun.id, v_pw);
  end if;
  update users_account set gagal_login = 0, kunci_sampai = null, last_login = now() where id = v_akun.id;

  return jsonb_build_object('ok', true, 'email', public.siap__email_akun(v_akun.id));
end $$;

/** Pegawai mengganti password sendiri. Password lama tidak diminta bila ini
    penggantian wajib (login pertama / setelah reset Admin). */
create or replace function public.siap_ganti_password_saya(p_lama text, p_baru text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_id text := public.siap_akun_id();
  v_akun users_account%rowtype;
  v_wajib boolean;
begin
  if v_id is null then return jsonb_build_object('ok', false, 'pesan', 'Sesi login tidak valid. Silakan login ulang.'); end if;
  select * into v_akun from users_account where id = v_id;
  v_wajib := coalesce(v_akun.must_change_password, false) or coalesce(v_akun.is_first_login, false);

  if length(coalesce(p_baru, '')) < 8 then
    return jsonb_build_object('ok', false, 'pesan', 'Password baru minimal 8 karakter.');
  end if;
  if not v_wajib and not public.siap__cocok_password(v_id, coalesce(p_lama, '')) then
    return jsonb_build_object('ok', false, 'pesan', 'Password lama yang Anda masukkan tidak sesuai.');
  end if;
  if public.siap__cocok_password(v_id, p_baru) then
    return jsonb_build_object('ok', false, 'pesan', 'Password baru tidak boleh sama dengan password lama.');
  end if;

  perform public.siap__set_password(v_id, p_baru);
  update users_account set must_change_password = false, is_first_login = false where id = v_id;
  perform public.siap__log(v_id, coalesce((select nama from pegawai where id = v_akun.employee_id), v_akun.username),
    'CHANGE_PASSWORD', 'AUTH', 'Pengguna memperbarui password akun', 'SUCCESS', v_akun.role);
  return jsonb_build_object('ok', true, 'pesan', 'Password berhasil diperbarui. Silakan login kembali dengan password baru.');
end $$;

/** Admin mengatur password pegawai (reset sementara atau password tetap). */
create or replace function public.siap_admin_atur_password(p_employee_id text, p_password text, p_wajib_ganti boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_akun users_account%rowtype;
  v_nama text;
begin
  if not public.siap_is_admin() then
    return jsonb_build_object('ok', false, 'pesan', 'Hanya Admin yang boleh mengatur password pegawai.');
  end if;
  if length(coalesce(p_password, '')) < 8 then
    return jsonb_build_object('ok', false, 'pesan', 'Password minimal 8 karakter.');
  end if;
  select * into v_akun from users_account where employee_id = p_employee_id limit 1;
  if v_akun.id is null then
    return jsonb_build_object('ok', false, 'pesan', 'Akun login pegawai ini belum ada. Simpan ulang data pegawainya terlebih dahulu.');
  end if;

  perform public.siap__set_password(v_akun.id, p_password);
  update users_account
     set must_change_password = coalesce(p_wajib_ganti, true), is_first_login = coalesce(p_wajib_ganti, true),
         gagal_login = 0, kunci_sampai = null
   where id = v_akun.id;
  perform public.siap__putus_sesi(v_akun.id);

  select nama into v_nama from pegawai where id = p_employee_id;
  perform public.siap__log(public.siap_akun_id(), coalesce((select nama from pegawai where id = public.siap_employee_id()), 'Admin'),
    case when coalesce(p_wajib_ganti, true) then 'RESET_PASSWORD_ADMIN' else 'ADMIN_CHANGE_PASSWORD' end, 'MANAJEMEN_PASSWORD',
    format('Admin %s password akun %s (NIP %s)', case when coalesce(p_wajib_ganti, true) then 'mereset' else 'mengubah' end,
           coalesce(v_nama, v_akun.username), v_akun.username),
    'SUCCESS', 'ADMIN_SDM');
  return jsonb_build_object('ok', true, 'pesan', 'Password berhasil diperbarui.');
end $$;

/** Admin membuat/menyinkronkan akun login saat data pegawai disimpan.
    Akun yang SUDAH ADA tidak pernah diubah password maupun perannya. */
create or replace function public.siap_admin_sinkron_akun_pegawai(p_employee_id text, p_nip text, p_aktif boolean, p_password_awal text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  v_id text;
begin
  if not public.siap_is_admin() then
    return jsonb_build_object('ok', false, 'pesan', 'Hanya Admin.');
  end if;
  select id into v_id from users_account where employee_id = p_employee_id limit 1;
  if v_id is null then
    select id into v_id from users_account where username = p_nip and coalesce(employee_id, '') = '' limit 1;
    if v_id is not null then
      update users_account set employee_id = p_employee_id where id = v_id;
    end if;
  end if;

  if v_id is null then
    insert into users_account (id, employee_id, username, password_hash, role, is_first_login, must_change_password, is_active)
    values ('USR_' || p_employee_id, p_employee_id, p_nip,
            encode(extensions.digest(coalesce(p_password_awal, ''), 'sha256'), 'hex'),
            'PEGAWAI', true, true, coalesce(p_aktif, true));
    return jsonb_build_object('ok', true, 'baru', true);
  end if;

  update users_account
     set is_active = coalesce(p_aktif, true),
         username = case when exists (select 1 from users_account x where x.username = p_nip and x.id <> v_id) then username else p_nip end
   where id = v_id;
  return jsonb_build_object('ok', true, 'baru', false);
end $$;

/** Tanda tangan pada satu pengajuan cuti — hanya untuk pemohon, Katim timnya, Admin, Kepsta. */
create or replace function public.siap_ttd_pengajuan(p_id text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r pengajuan_cuti%rowtype;
begin
  select * into r from pengajuan_cuti where id = p_id;
  if r.id is null or not public.siap_masuk() then return '{}'::jsonb; end if;
  if public.siap_is_pimpinan() or r.employee_id = public.siap_employee_id() or r.tim = any(public.siap_tim_katim()) then
    return jsonb_build_object('ttd_pegawai', r.ttd_pegawai, 'ttd_katim', r.ttd_katim);
  end if;
  return '{}'::jsonb;
end $$;

/** Kalender untuk pegawai biasa: siapa di tim saya yang cuti (tanpa jenis/alasan). */
create or replace function public.siap_kalender_tim_saya()
returns table (id text, employee_id text, nama text, nip text, jabatan text, unit_kerja text, tim text,
               status text, tanggal_mulai date, tanggal_selesai date, tanggal_potong jsonb, jumlah_hari integer,
               created_at timestamptz, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.id, c.employee_id, c.nama, c.nip, c.jabatan, c.unit_kerja, c.tim, c.status, c.tanggal_mulai, c.tanggal_selesai,
         c.tanggal_potong, c.jumlah_hari, c.created_at, c.updated_at
    from pengajuan_cuti c
   where public.siap_masuk()
     and c.tim = public.siap_tim_saya()
     and c.status in ('MENUNGGU_KATIM', 'MENUNGGU_ADMIN', 'MENUNGGU_TTE', 'SELESAI')
$$;

/** Bolehkah pengguna ini membuka berkas di bucket? (folder pertama = id pegawai pemilik) */
create or replace function public.siap_boleh_berkas(p_bucket text, p_nama text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.siap_masuk() and (
       public.siap_is_pimpinan()
    or split_part(p_nama, '/', 1) = public.siap_employee_id()
    or (p_bucket = 'lampiran-pengajuan' and exists (
          select 1 from pegawai p
           where p.id = split_part(p_nama, '/', 1)
             and coalesce(nullif(btrim(p.tim_cuti), ''), p.unit_kerja) = any(public.siap_tim_katim())))
  )
$$;

-- ----------------------------------------------------------------------------
-- E. Penjaga di level data (trigger) — membatasi KOLOM/STATUS yang boleh diubah
-- ----------------------------------------------------------------------------

-- Pegawai biasa hanya boleh mengubah no_hp miliknya sendiri.
create or replace function public.siap__jaga_pegawai() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_hp text;
begin
  if public.siap_is_admin() or auth.uid() is null then return new; end if;
  v_hp := new.no_hp;
  new := old;
  new.no_hp := v_hp;
  return new;
end $$;
drop trigger if exists trg_siap_jaga_pegawai on pegawai;
create trigger trg_siap_jaga_pegawai before update on pegawai for each row execute function public.siap__jaga_pegawai();

-- Pengajuan pelatihan: pemohon tidak boleh menyetujui pengajuannya sendiri.
create or replace function public.siap__jaga_pelatihan() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.siap_is_admin() then return new; end if;
  if public.siap_is_kepsta() and tg_op = 'UPDATE' then return new; end if;
  if new.employee_id is distinct from public.siap_employee_id() then
    raise exception 'Tidak diizinkan: pengajuan milik pegawai lain.';
  end if;
  if tg_op = 'INSERT' then
    if new.status not in ('DRAFT') then raise exception 'Tidak diizinkan: status awal harus DRAFT.'; end if;
    return new;
  end if;
  if old.status in ('APPROVED', 'REJECTED') and new.status is distinct from old.status then
    raise exception 'Tidak diizinkan: pengajuan sudah diputuskan.';
  end if;
  if new.status is distinct from old.status and new.status not in ('DRAFT', 'CANCELLED') then
    raise exception 'Tidak diizinkan: status % hanya bisa diberikan Admin/Kepala Stasiun.', new.status;
  end if;
  return new;
end $$;
drop trigger if exists trg_siap_jaga_pelatihan on pengajuan_pelatihan;
create trigger trg_siap_jaga_pelatihan before insert or update on pengajuan_pelatihan for each row execute function public.siap__jaga_pelatihan();

-- Sertifikat: hanya Admin yang memberi status hasil verifikasi.
create or replace function public.siap__jaga_sertifikat() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.siap_is_admin() then return new; end if;
  if new.employee_id is distinct from public.siap_employee_id() then
    raise exception 'Tidak diizinkan: sertifikat milik pegawai lain.';
  end if;
  if new.status in ('DISETUJUI', 'DITOLAK', 'PERLU_REVISI')
     and (tg_op = 'INSERT' or new.status is distinct from old.status) then
    raise exception 'Tidak diizinkan: status % hanya bisa diberikan Admin.', new.status;
  end if;
  if tg_op = 'UPDATE' then
    new.verified_by := old.verified_by;
  end if;
  return new;
end $$;
drop trigger if exists trg_siap_jaga_sertifikat on sertifikat_pelatihan;
create trigger trg_siap_jaga_sertifikat before insert or update on sertifikat_pelatihan for each row execute function public.siap__jaga_sertifikat();

-- Pengajuan cuti: alur status dijaga di server.
create or replace function public.siap__jaga_cuti() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_saya text := public.siap_employee_id();
  b pengajuan_cuti%rowtype;
begin
  if auth.uid() is null or public.siap_is_admin() then return new; end if;

  if tg_op = 'INSERT' then
    if new.employee_id is distinct from v_saya then raise exception 'Tidak diizinkan: pengajuan atas nama pegawai lain.'; end if;
    if new.status not in ('MENUNGGU_KATIM', 'MENUNGGU_ADMIN') then raise exception 'Tidak diizinkan: status awal tidak valid.'; end if;
    new.nomor_surat := null; new.tanggal_surat := null; new.admin_nama := null; new.admin_at := null;
    new.tte_kasubag_at := null; new.tte_kepsta_at := null; new.link_drive := null; new.dikunci := false;
    new.keputusan_kasubag := null; new.keputusan_kepsta := null;
    return new;
  end if;

  -- UPDATE oleh Katim tim terkait: hanya MENUNGGU_KATIM -> MENUNGGU_ADMIN / DITOLAK
  if old.status = 'MENUNGGU_KATIM' and old.tim = any(public.siap_tim_katim()) and old.employee_id is distinct from v_saya
     and new.status in ('MENUNGGU_ADMIN', 'DITOLAK') then
    b := old;
    b.status := new.status;
    b.katim_id := new.katim_id; b.katim_nama := new.katim_nama; b.katim_nip := new.katim_nip;
    b.katim_jabatan := new.katim_jabatan; b.katim_jenis := new.katim_jenis; b.katim_at := new.katim_at;
    b.katim_catatan := new.katim_catatan; b.ttd_katim := new.ttd_katim; b.updated_at := new.updated_at;
    return b;
  end if;

  -- UPDATE oleh pemohon: hanya membatalkan pengajuan yang belum diproses Admin
  if old.employee_id = v_saya and new.status = 'DIBATALKAN' and old.status in ('MENUNGGU_KATIM', 'MENUNGGU_ADMIN') then
    b := old;
    b.status := 'DIBATALKAN';
    b.updated_at := new.updated_at;
    return b;
  end if;

  raise exception 'Tidak diizinkan mengubah pengajuan cuti ini.';
end $$;
drop trigger if exists trg_siap_jaga_cuti on pengajuan_cuti;
create trigger trg_siap_jaga_cuti before insert or update on pengajuan_cuti for each row execute function public.siap__jaga_cuti();

-- Audit log: dibatasi 200 baris terbaru, dibersihkan di server.
create or replace function public.siap__pangkas_audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from audit_logs where id in (
    select id from audit_logs order by id desc offset 200
  );
  return null;
end $$;
drop trigger if exists trg_siap_pangkas_audit on audit_logs;
create trigger trg_siap_pangkas_audit after insert on audit_logs for each statement execute function public.siap__pangkas_audit();

-- Bersihkan password sementara yang dulu tercatat apa adanya di audit log.
update audit_logs
   set description = regexp_replace(description, 'Password sementara: \S+', 'Password sementara: [disembunyikan]')
 where description like '%Password sementara:%';

-- ----------------------------------------------------------------------------
-- F. Aturan akses (RLS) per tabel
-- ----------------------------------------------------------------------------
do $$
declare
  t text;
  pol record;
  daftar text[] := array['pegawai','users_account','pengajuan_pelatihan','approval_history','audit_logs',
                         'sertifikat_pelatihan','kepala_stasiun_access','katim_access','kasubag_access','app_settings',
                         'libur_nasional','saldo_cuti_awal','saldo_cuti_log','pengajuan_cuti','cuti_riwayat','tanda_tangan_pegawai'];
begin
  foreach t in array daftar loop
    if to_regclass('public.' || t) is null then
      raise notice 'Tabel % tidak ditemukan, dilewati.', t;
      continue;
    end if;
    -- hapus SEMUA aturan lama (termasuk "allow_all") lalu nyalakan RLS
    for pol in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', pol.policyname, t);
    end loop;
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- Tabel lain di skema public yang tidak dipakai aplikasi lagi (mis. sisa logbook
-- harian dari 002_logbook_harian.sql): tutup dari pengunjung yang belum login.
do $$
declare r record;
begin
  for r in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p')
       and c.relname <> all (array['pegawai','users_account','pengajuan_pelatihan','approval_history','audit_logs',
                                   'sertifikat_pelatihan','kepala_stasiun_access','katim_access','kasubag_access','app_settings',
                                   'libur_nasional','saldo_cuti_awal','saldo_cuti_log','pengajuan_cuti','cuti_riwayat','tanda_tangan_pegawai'])
  loop
    execute format('revoke all on public.%I from anon', r.relname);
    raise notice 'Tabel/tampilan lain "%" ditutup dari akses tanpa login.', r.relname;
  end loop;
end $$;

-- pegawai: semua yang login boleh melihat daftar; tulis hanya Admin (pegawai: no_hp sendiri)
create policy siap_baca on pegawai for select to authenticated using ((select public.siap_masuk()));
create policy siap_tambah on pegawai for insert to authenticated with check ((select public.siap_is_admin()));
create policy siap_ubah on pegawai for update to authenticated
  using ((select public.siap_is_admin()) or id = (select public.siap_employee_id()));
create policy siap_hapus on pegawai for delete to authenticated using ((select public.siap_is_admin()));

-- users_account: kolom password_hash TIDAK pernah bisa dibaca dari aplikasi
revoke all on users_account from authenticated;
do $$
declare v_kolom text;
begin
  select string_agg(quote_ident(column_name), ', ') into v_kolom
    from information_schema.columns
   where table_schema = 'public' and table_name = 'users_account' and column_name not in ('password_hash');
  execute format('grant select (%s) on users_account to authenticated', v_kolom);
end $$;
grant update (is_active, role) on users_account to authenticated;
create policy siap_baca on users_account for select to authenticated
  using ((select public.siap_is_pimpinan()) or id = (select public.siap_akun_id()));
create policy siap_ubah on users_account for update to authenticated using ((select public.siap_is_admin()));

-- pengajuan pelatihan
create policy siap_baca on pengajuan_pelatihan for select to authenticated
  using ((select public.siap_is_pimpinan()) or employee_id = (select public.siap_employee_id()));
create policy siap_tambah on pengajuan_pelatihan for insert to authenticated
  with check ((select public.siap_is_admin()) or employee_id = (select public.siap_employee_id()));
create policy siap_ubah on pengajuan_pelatihan for update to authenticated
  using ((select public.siap_is_pimpinan()) or employee_id = (select public.siap_employee_id()));
create policy siap_hapus on pengajuan_pelatihan for delete to authenticated using ((select public.siap_is_admin()));

-- riwayat persetujuan pelatihan
create policy siap_baca on approval_history for select to authenticated
  using ((select public.siap_is_pimpinan())
         or exists (select 1 from pengajuan_pelatihan s where s.id = submission_id and s.employee_id = (select public.siap_employee_id())));
create policy siap_tambah on approval_history for insert to authenticated with check ((select public.siap_masuk()));
create policy siap_hapus on approval_history for delete to authenticated using ((select public.siap_is_admin()));
revoke update on approval_history from authenticated;

-- audit log: Admin/Kepsta melihat semua, pegawai hanya miliknya
create policy siap_baca on audit_logs for select to authenticated
  using ((select public.siap_is_pimpinan()) or user_id in ((select public.siap_akun_id()), (select public.siap_employee_id())));
create policy siap_tambah on audit_logs for insert to authenticated with check ((select public.siap_masuk()));
create policy siap_hapus on audit_logs for delete to authenticated using ((select public.siap_is_admin()));
revoke update on audit_logs from authenticated;

-- sertifikat
create policy siap_baca on sertifikat_pelatihan for select to authenticated
  using ((select public.siap_is_pimpinan()) or employee_id = (select public.siap_employee_id()));
create policy siap_tambah on sertifikat_pelatihan for insert to authenticated
  with check ((select public.siap_is_admin()) or employee_id = (select public.siap_employee_id()));
create policy siap_ubah on sertifikat_pelatihan for update to authenticated
  using ((select public.siap_is_admin()) or employee_id = (select public.siap_employee_id()));
create policy siap_hapus on sertifikat_pelatihan for delete to authenticated using ((select public.siap_is_admin()));

-- tabel referensi: baca semua yang login, tulis hanya Admin
do $$
declare t text;
begin
  foreach t in array array['kepala_stasiun_access','katim_access','kasubag_access','app_settings','libur_nasional'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('create policy siap_baca on public.%I for select to authenticated using ((select public.siap_masuk()))', t);
    execute format('create policy siap_tambah on public.%I for insert to authenticated with check ((select public.siap_is_admin()))', t);
    execute format('create policy siap_ubah on public.%I for update to authenticated using ((select public.siap_is_admin()))', t);
    execute format('create policy siap_hapus on public.%I for delete to authenticated using ((select public.siap_is_admin()))', t);
  end loop;
end $$;

-- saldo cuti
create policy siap_baca on saldo_cuti_awal for select to authenticated
  using ((select public.siap_is_pimpinan()) or cardinality((select public.siap_tim_katim())) > 0
         or employee_id = (select public.siap_employee_id()));
create policy siap_tambah on saldo_cuti_awal for insert to authenticated with check ((select public.siap_is_admin()));
create policy siap_ubah on saldo_cuti_awal for update to authenticated using ((select public.siap_is_admin()));
create policy siap_hapus on saldo_cuti_awal for delete to authenticated using ((select public.siap_is_admin()));

create policy siap_baca on saldo_cuti_log for select to authenticated using ((select public.siap_is_admin()));
create policy siap_tambah on saldo_cuti_log for insert to authenticated with check ((select public.siap_is_admin()));
revoke update, delete on saldo_cuti_log from authenticated;

-- pengajuan cuti: kolom tanda tangan hanya lewat fungsi siap_ttd_pengajuan
revoke select on pengajuan_cuti from authenticated;
do $$
declare v_kolom text;
begin
  select string_agg(quote_ident(column_name), ', ') into v_kolom
    from information_schema.columns
   where table_schema = 'public' and table_name = 'pengajuan_cuti' and column_name not in ('ttd_pegawai', 'ttd_katim');
  execute format('grant select (%s) on pengajuan_cuti to authenticated', v_kolom);
end $$;
create policy siap_baca on pengajuan_cuti for select to authenticated
  using ((select public.siap_is_pimpinan()) or employee_id = (select public.siap_employee_id())
         or tim = any(public.siap_tim_katim()));
create policy siap_tambah on pengajuan_cuti for insert to authenticated with check ((select public.siap_masuk()));
create policy siap_ubah on pengajuan_cuti for update to authenticated
  using ((select public.siap_is_admin()) or employee_id = (select public.siap_employee_id())
         or tim = any(public.siap_tim_katim()));
create policy siap_hapus on pengajuan_cuti for delete to authenticated using ((select public.siap_is_admin()));

-- riwayat proses cuti: mengikuti hak lihat pengajuannya
create policy siap_baca on cuti_riwayat for select to authenticated
  using (exists (select 1 from pengajuan_cuti c where c.id = pengajuan_id));
create policy siap_tambah on cuti_riwayat for insert to authenticated
  with check ((select public.siap_masuk()) and exists (select 1 from pengajuan_cuti c where c.id = pengajuan_id));
create policy siap_hapus on cuti_riwayat for delete to authenticated using ((select public.siap_is_admin()));
revoke update on cuti_riwayat from authenticated;

-- tanda tangan tersimpan: hanya pemilik (dan Admin)
create policy siap_baca on tanda_tangan_pegawai for select to authenticated
  using ((select public.siap_is_admin()) or employee_id = (select public.siap_employee_id()));
create policy siap_tambah on tanda_tangan_pegawai for insert to authenticated
  with check ((select public.siap_is_admin()) or employee_id = (select public.siap_employee_id()));
create policy siap_ubah on tanda_tangan_pegawai for update to authenticated
  using ((select public.siap_is_admin()) or employee_id = (select public.siap_employee_id()));
create policy siap_hapus on tanda_tangan_pegawai for delete to authenticated using ((select public.siap_is_admin()));

-- ----------------------------------------------------------------------------
-- G. Hak menjalankan fungsi
-- ----------------------------------------------------------------------------
revoke execute on function public.siap__email_akun(text) from public, anon, authenticated;
revoke execute on function public.siap__log(text, text, text, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.siap__set_password(text, text) from public, anon, authenticated;
revoke execute on function public.siap__cocok_password(text, text) from public, anon, authenticated;
revoke execute on function public.siap__putus_sesi(text) from public, anon, authenticated;

revoke execute on function public.siap_login(text, text) from public;
grant execute on function public.siap_login(text, text) to anon, authenticated;

revoke execute on function public.siap_ganti_password_saya(text, text) from public, anon;
revoke execute on function public.siap_admin_atur_password(text, text, boolean) from public, anon;
revoke execute on function public.siap_admin_sinkron_akun_pegawai(text, text, boolean, text) from public, anon;
revoke execute on function public.siap_ttd_pengajuan(text) from public, anon;
revoke execute on function public.siap_kalender_tim_saya() from public, anon;
grant execute on function public.siap_ganti_password_saya(text, text) to authenticated;
grant execute on function public.siap_admin_atur_password(text, text, boolean) to authenticated;
grant execute on function public.siap_admin_sinkron_akun_pegawai(text, text, boolean, text) to authenticated;
grant execute on function public.siap_ttd_pengajuan(text) to authenticated;
grant execute on function public.siap_kalender_tim_saya() to authenticated;

-- ----------------------------------------------------------------------------
-- H. Berkas (Storage): bucket PRIVAT + aturan siapa boleh membuka/mengunggah
-- ----------------------------------------------------------------------------
update storage.buckets set public = false where id in ('sertifikat-pelatihan', 'lampiran-pengajuan');

do $$
declare pol record;
begin
  for pol in
    select policyname from pg_policies
     where schemaname = 'storage' and tablename = 'objects'
       and (coalesce(qual, '') ~ '(sertifikat-pelatihan|lampiran-pengajuan)'
            or coalesce(with_check, '') ~ '(sertifikat-pelatihan|lampiran-pengajuan)'
            or coalesce(qual, with_check, '') in ('true', ''))
  loop
    execute format('drop policy %I on storage.objects', pol.policyname);
    raise notice 'Aturan storage lama dihapus: %', pol.policyname;
  end loop;
end $$;

create policy siap_berkas_baca on storage.objects for select to authenticated
  using (bucket_id in ('sertifikat-pelatihan', 'lampiran-pengajuan') and public.siap_boleh_berkas(bucket_id, name));
create policy siap_berkas_unggah on storage.objects for insert to authenticated
  with check (bucket_id in ('sertifikat-pelatihan', 'lampiran-pengajuan')
              and public.siap_masuk()
              and (public.siap_is_admin() or split_part(name, '/', 1) = public.siap_employee_id()));
create policy siap_berkas_hapus on storage.objects for delete to authenticated
  using (bucket_id in ('sertifikat-pelatihan', 'lampiran-pengajuan') and public.siap_is_admin());

revoke execute on function public.siap_boleh_berkas(text, text) from public, anon;
grant execute on function public.siap_boleh_berkas(text, text) to authenticated;

commit;

-- ----------------------------------------------------------------------------
-- LAPORAN (hasilnya tampil di bawah editor)
-- ----------------------------------------------------------------------------
select
  (select count(*) from users_account) as jumlah_akun,
  (select count(*) from users_account where auth_user_id is not null) as sudah_pindah_ke_auth,
  (select count(*) from users_account where username = 'admin') as akun_admin_ada,
  (select count(*) from pg_policies where schemaname = 'public' and policyname like 'allow_all%') as sisa_aturan_allow_all,
  (select string_agg(id || '=' || case when public then 'PUBLIK' else 'privat' end, ', ') from storage.buckets
    where id in ('sertifikat-pelatihan', 'lampiran-pengajuan')) as status_bucket;
