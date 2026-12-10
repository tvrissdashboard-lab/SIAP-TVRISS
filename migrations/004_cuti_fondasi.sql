-- ============================================================================
-- FITUR PENGAJUAN CUTI — SESI 1: FONDASI DATA & HAK AKSES
-- Jalankan di Supabase Dashboard > SQL Editor SEBELUM deploy kode Sesi 1.
-- Aman dijalankan berulang kali (idempotent).
-- ============================================================================
-- Isi:
--   1. Kolom baru di tabel pegawai: tmt, no_hp, tim_cuti
--   2. Tabel katim_access   : hak "Katim" per Tim (boleh banyak yang aktif)
--   3. Tabel kasubag_access : hak "Kasubag Tata Usaha" (hanya 1 yang aktif)
-- Kolom jenis = 'DEFINITIF' atau 'PLH' (untuk pejabat pengganti sementara).
-- ============================================================================

-- 1. Kolom baru pegawai ------------------------------------------------------
alter table pegawai add column if not exists tmt date;        -- Tanggal Mulai Tugas (opsional, koreksi manual dari SDM)
alter table pegawai add column if not exists no_hp text;      -- Terisi otomatis saat pegawai mengajukan cuti
alter table pegawai add column if not exists tim_cuti text;   -- Tim untuk persetujuan Katim; kosong = ikut unit_kerja

update pegawai set tim_cuti = unit_kerja where tim_cuti is null;
create index if not exists idx_pegawai_tim_cuti on pegawai(tim_cuti);

-- 2. Hak Katim ---------------------------------------------------------------
create table if not exists katim_access (
  id text primary key,
  employee_id text not null references pegawai(id),
  employee_nama text not null,
  employee_nip text not null,
  employee_jabatan text,
  tim text not null,
  jenis text not null default 'DEFINITIF' check (jenis in ('DEFINITIF', 'PLH')),
  status text not null default 'AKTIF' check (status in ('AKTIF', 'TIDAK_AKTIF')),
  granted_at timestamptz not null default now(),
  granted_by text,
  revoked_at timestamptz,
  revoked_by text
);

create index if not exists idx_katim_access_tim on katim_access(tim, status);
create index if not exists idx_katim_access_employee on katim_access(employee_id, status);
-- Satu pegawai tidak boleh punya dua hak AKTIF untuk tim yang sama
create unique index if not exists uq_katim_aktif_per_pegawai_tim
  on katim_access(employee_id, tim) where status = 'AKTIF';

-- 3. Hak Kasubag Tata Usaha --------------------------------------------------
create table if not exists kasubag_access (
  id text primary key,
  employee_id text not null references pegawai(id),
  employee_nama text not null,
  employee_nip text not null,
  employee_jabatan text,
  jenis text not null default 'DEFINITIF' check (jenis in ('DEFINITIF', 'PLH')),
  status text not null default 'AKTIF' check (status in ('AKTIF', 'TIDAK_AKTIF')),
  granted_at timestamptz not null default now(),
  granted_by text,
  revoked_at timestamptz,
  revoked_by text
);

-- Hanya boleh ada 1 baris AKTIF pada satu waktu
create unique index if not exists uq_kasubag_hanya_satu_aktif
  on kasubag_access((true)) where status = 'AKTIF';

-- 4. Row Level Security (mengikuti pola tabel lain di app ini) ---------------
alter table katim_access enable row level security;
alter table kasubag_access enable row level security;

drop policy if exists "allow_all_katim_access" on katim_access;
create policy "allow_all_katim_access" on katim_access for all using (true) with check (true);

drop policy if exists "allow_all_kasubag_access" on kasubag_access;
create policy "allow_all_kasubag_access" on kasubag_access for all using (true) with check (true);
