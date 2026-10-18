-- ============================================================================
-- KELOMPOK REKAP & HAK AKSES ADMIN UNOR — Migration A6 (versi final)
-- Jalankan skrip ini di Supabase Dashboard > SQL Editor
-- ============================================================================
-- Konteks:
--   `unit_kerja` di tabel pegawai tetap dipakai apa adanya (untuk pengajuan
--   pelatihan, sertifikat, dst — TIDAK diubah).
--   `kelompok_rekap` adalah kolom BARU khusus untuk menentukan siapa yang
--   direkap oleh admin logbook per-unor yang mana. Default-nya sama dengan
--   unit_kerja, tapi bisa dibedakan untuk sub-kelompok (contoh: sebagian
--   pegawai UNOR TEKNIK yang bertugas di Transmisi/Listrik ditandai
--   "TEKNIK - TRANSMISI & LISTRIK" supaya direkap oleh admin yang berbeda
--   dari sisa pegawai UNOR TEKNIK lainnya).
--
--   Hak akses "Admin Unor" TIDAK memakai akun/role terpisah — mengikuti pola
--   "Hak Akses Kepala Stasiun" yang sudah ada di app ini: diberikan ke akun
--   pegawai yang sudah ada, lewat tabel terpisah `admin_unor_access`. Pegawai
--   tetap login pakai akunnya sendiri, tetap dapat semua menu normal sebagai
--   pegawai, ditambah menu "Rekap Logbook Per Unor" yang terkunci ke
--   kelompok_rekap yang di-grant. BEDA dari Kepsta: admin_unor_access BOLEH
--   punya lebih dari 1 record AKTIF sekaligus (misal AdminTeknik & AdminTX
--   aktif bersamaan, beda kelompok) — jadi tidak ada logika "cabut yang lama
--   dulu sebelum kasih yang baru" seperti Kepsta.
-- ============================================================================

alter table pegawai add column if not exists kelompok_rekap text;

-- Backfill: semua pegawai yang belum punya kelompok_rekap, defaultnya sama
-- dengan unit_kerja mereka (tidak ada yang berubah secara visual/fungsi).
update pegawai set kelompok_rekap = unit_kerja where kelompok_rekap is null;

create index if not exists idx_pegawai_kelompok_rekap on pegawai(kelompok_rekap);

create table if not exists admin_unor_access (
  id text primary key,
  employee_id text not null references pegawai(id),
  employee_nama text not null,
  employee_nip text not null,
  employee_jabatan text,
  kelompok_rekap text not null,
  status text not null default 'AKTIF',
  granted_at timestamptz not null default now(),
  granted_by text,
  revoked_at timestamptz,
  revoked_by text
);

create index if not exists idx_admin_unor_access_kelompok on admin_unor_access(kelompok_rekap, status);
create index if not exists idx_admin_unor_access_employee on admin_unor_access(employee_id, status);

alter table admin_unor_access enable row level security;
drop policy if exists "allow_all_admin_unor_access" on admin_unor_access;
create policy "allow_all_admin_unor_access" on admin_unor_access for all using (true) with check (true);

-- ============================================================================
-- CARA MEMBERIKAN HAK AKSES ADMIN UNOR (lewat aplikasi, bukan manual SQL):
--   1. Login sebagai Super Admin / Admin SDM
--   2. Buka menu "Hak Akses Admin Unor" (baru, sejajar dengan "Hak Akses
--      Kepala Stasiun")
--   3. Pilih pegawai (misal Budi) + pilih Kelompok Rekap yang jadi tanggung
--      jawabnya (misal "TEKNIK - TRANSMISI & LISTRIK") + klik "Berikan Akses"
--   4. Budi tinggal login pakai akun SIAP-nya sendiri seperti biasa — menu
--      "Rekap Logbook Per Unor" otomatis muncul, terkunci ke kelompok itu saja
--   5. Untuk ganti admin: cabut akses yang lama (tombol "Cabut" di daftar),
--      lalu berikan ke pegawai baru — tidak perlu bikin akun/reset password
-- ============================================================================
