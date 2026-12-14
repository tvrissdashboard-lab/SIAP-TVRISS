-- ============================================================================
-- 021 — AKUN SUPER ADMIN + pengaman peran admin
-- ============================================================================
-- Aman dijalankan ulang (password tidak diubah bila akun sudah ada).
--
-- 1. Membuat akun  superadmin  (role SUPER_ADMIN): melihat & mengelola SEMUA fitur
--    (SDM, Cuti, Pelatihan, Produksi, dan fitur baru berikutnya) + menu Mode Demo.
--    Password sementara tampil SEKALI di hasil query; wajib diganti saat login pertama.
--
-- 2. Pengaman: hanya SUPER_ADMIN yang boleh
--      - memberi / mencabut peran SUPER_ADMIN atau ADMIN_PRODUKSI,
--      - mengubah peran atau menonaktifkan akun SUPER_ADMIN / ADMIN_PRODUKSI.
--    (Sebelumnya Admin SDM bisa mengubah kolom role akun mana pun.)
--
-- Catatan untuk fitur baru ke depan: setiap pengecekan "admin" di SQL maupun di
-- aplikasi WAJIB menyertakan 'SUPER_ADMIN' (lihat siap_is_admin & siap_produksi_admin).
-- ============================================================================
create temp table if not exists _hasil021 (kunci text, nilai text);
delete from _hasil021;

do $$
declare v_pw text;
begin
  if not exists (select 1 from users_account where username = 'superadmin') then
    v_pw := 'Sup-' || substr(md5(random()::text || clock_timestamp()::text), 1, 10);
    insert into users_account (id, employee_id, username, password_hash, role, is_first_login, must_change_password, is_active)
    values ('USR_SUPER_ADMIN', null, 'superadmin', encode(extensions.digest(v_pw, 'sha256'), 'hex'), 'SUPER_ADMIN', true, true, true);
    insert into _hasil021 values ('password_sementara_superadmin', v_pw);
  else
    insert into _hasil021 values ('password_sementara_superadmin', '(akun sudah ada — password tidak diubah)');
  end if;
end $$;

create or replace function public.siap__jaga_peran_admin() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_saya text;
begin
  -- dari SQL Editor / proses server (tanpa pengguna login): bebas
  if auth.uid() is null then return new; end if;
  select role into v_saya from users_account where id = public.siap_akun_id();
  if coalesce(v_saya, '') = 'SUPER_ADMIN' then return new; end if;
  if (new.role is distinct from old.role and (new.role in ('SUPER_ADMIN', 'ADMIN_PRODUKSI') or old.role in ('SUPER_ADMIN', 'ADMIN_PRODUKSI')))
     or (new.is_active is distinct from old.is_active and old.role in ('SUPER_ADMIN', 'ADMIN_PRODUKSI')) then
    raise exception 'Hanya Super Admin yang boleh mengubah akun/peran Super Admin dan Admin Produksi.';
  end if;
  return new;
end $$;

drop trigger if exists siap_jaga_peran_admin on users_account;
create trigger siap_jaga_peran_admin before update on users_account
  for each row execute function public.siap__jaga_peran_admin();

-- LAPORAN
select
  (select nilai from _hasil021 where kunci = 'password_sementara_superadmin') as password_sementara_superadmin,
  (select role from users_account where username = 'superadmin') as role,
  (select count(*) from pg_trigger where tgname = 'siap_jaga_peran_admin') as pengaman_terpasang;
