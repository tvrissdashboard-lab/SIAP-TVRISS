-- ============================================================================
-- LOGBOOK HARIAN (REALISASI BEZZETING) — Migration A1
-- Jalankan skrip ini di Supabase Dashboard > SQL Editor
-- ============================================================================
-- Desain:
--   logbook_harian   -> 1 baris per pegawai per tanggal. Menyimpan link eviden
--                        (1 link per hari, diisi terpisah dari kegiatan).
--   logbook_kegiatan -> banyak baris per logbook_harian. 1 baris = 1 catatan
--                        kegiatan (jam mulai - jam selesai + rincian).
--
-- Aturan bisnis (ditegakkan di aplikasi/React, mengikuti pola app ini yang
-- memang tidak memakai Supabase Auth / RLS berbasis auth.uid()):
--   - Pegawai hanya boleh isi/edit logbook untuk TANGGAL BERJALAN.
--   - Pengecualian: antara jam 00:00–00:59, boleh pilih tanggal "kemarin"
--     (untuk pegawai shift 16:00–00:00).
--   - Batas edit sebuah tanggal D adalah jam 01:00 pada tanggal D+1.
--     Setelah lewat itu, data pada tanggal D terkunci permanen.
-- ============================================================================

create table if not exists logbook_harian (
  id text primary key,
  employee_id text not null references pegawai(id),
  tanggal date not null,
  link_eviden text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (employee_id, tanggal)
);

create table if not exists logbook_kegiatan (
  id text primary key,
  logbook_harian_id text not null references logbook_harian(id) on delete cascade,
  jam_mulai time not null,
  jam_selesai time not null,
  rincian text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_logbook_harian_employee_tanggal
  on logbook_harian(employee_id, tanggal);

create index if not exists idx_logbook_kegiatan_harian
  on logbook_kegiatan(logbook_harian_id);

-- Samakan pendekatan RLS dengan tabel lain yang sudah ada di project ini
-- (akses dikontrol di level aplikasi, bukan lewat Supabase Auth policy).
-- Kalau tabel-tabel lain Anda (pengajuan_pelatihan, dst) RLS-nya AKTIF dengan
-- policy permissive, jalankan 4 baris berikut juga. Kalau RLS di project Anda
-- memang tidak diaktifkan sama sekali di tabel lain, lewati saja bagian ini.
alter table logbook_harian enable row level security;
alter table logbook_kegiatan enable row level security;

drop policy if exists "allow_all_logbook_harian" on logbook_harian;
create policy "allow_all_logbook_harian" on logbook_harian for all using (true) with check (true);

drop policy if exists "allow_all_logbook_kegiatan" on logbook_kegiatan;
create policy "allow_all_logbook_kegiatan" on logbook_kegiatan for all using (true) with check (true);
