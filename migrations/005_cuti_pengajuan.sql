-- ============================================================================
-- FITUR PENGAJUAN CUTI — GELOMBANG 1 (Sesi 2, 3, 4)
-- Jalankan di Supabase Dashboard > SQL Editor SEBELUM deploy kode Gelombang 1.
-- Prasyarat: migration 004 sudah dijalankan. Aman dijalankan berulang kali.
-- ============================================================================
-- Isi:
--   1. Katim maksimal 1 AKTIF per tim (membersihkan data ganda lama)
--   2. tanda_tangan_pegawai : tanda tangan tersimpan per pegawai
--   3. libur_nasional       : kalender libur + cuti bersama (terisi 2026 & 2027 sesuai SKB 3 Menteri)
--   4. saldo_cuti_awal      : saldo awal/penyesuaian yang diinput Admin SDM per pegawai per tahun
--   5. pengajuan_cuti       : data pengajuan (kolom tahap Admin/TTE disiapkan untuk sesi berikutnya)
--   6. cuti_riwayat         : jejak setiap perubahan status pengajuan
-- ============================================================================

-- 1. Katim maksimal 1 aktif per tim ------------------------------------------
-- Jika ada lebih dari 1 AKTIF di tim yang sama, sisakan yang paling baru.
update katim_access k
   set status = 'TIDAK_AKTIF', revoked_at = now(), revoked_by = 'Sistem (migration 005)'
 where k.status = 'AKTIF'
   and exists (
     select 1 from katim_access k2
      where k2.tim = k.tim and k2.status = 'AKTIF'
        and (k2.granted_at > k.granted_at or (k2.granted_at = k.granted_at and k2.id > k.id))
   );
create unique index if not exists uq_katim_hanya_satu_aktif_per_tim
  on katim_access(tim) where status = 'AKTIF';

-- 2. Tanda tangan tersimpan --------------------------------------------------
create table if not exists tanda_tangan_pegawai (
  employee_id text primary key references pegawai(id),
  data_url text not null,
  updated_at timestamptz not null default now()
);

-- 3. Kalender libur ----------------------------------------------------------
create table if not exists libur_nasional (
  tanggal date primary key,
  keterangan text not null,
  jenis text not null default 'LIBUR_NASIONAL' check (jenis in ('LIBUR_NASIONAL', 'CUTI_BERSAMA'))
);

insert into libur_nasional (tanggal, keterangan, jenis) values
  ('2026-01-01','Tahun Baru 2026 Masehi','LIBUR_NASIONAL'),
  ('2026-01-16','Isra Mikraj Nabi Muhammad saw.','LIBUR_NASIONAL'),
  ('2026-02-16','Cuti Bersama Tahun Baru Imlek 2577 Kongzili','CUTI_BERSAMA'),
  ('2026-02-17','Tahun Baru Imlek 2577 Kongzili','LIBUR_NASIONAL'),
  ('2026-03-18','Cuti Bersama Hari Suci Nyepi','CUTI_BERSAMA'),
  ('2026-03-19','Hari Suci Nyepi (Tahun Baru Saka 1948)','LIBUR_NASIONAL'),
  ('2026-03-20','Cuti Bersama Idulfitri 1447 H','CUTI_BERSAMA'),
  ('2026-03-21','Idulfitri 1447 H','LIBUR_NASIONAL'),
  ('2026-03-22','Idulfitri 1447 H','LIBUR_NASIONAL'),
  ('2026-03-23','Cuti Bersama Idulfitri 1447 H','CUTI_BERSAMA'),
  ('2026-03-24','Cuti Bersama Idulfitri 1447 H','CUTI_BERSAMA'),
  ('2026-04-03','Wafat Yesus Kristus','LIBUR_NASIONAL'),
  ('2026-04-05','Kebangkitan Yesus Kristus (Paskah)','LIBUR_NASIONAL'),
  ('2026-05-01','Hari Buruh Internasional','LIBUR_NASIONAL'),
  ('2026-05-14','Kenaikan Yesus Kristus','LIBUR_NASIONAL'),
  ('2026-05-15','Cuti Bersama Kenaikan Yesus Kristus','CUTI_BERSAMA'),
  ('2026-05-27','Iduladha 1447 H','LIBUR_NASIONAL'),
  ('2026-05-28','Cuti Bersama Iduladha 1447 H','CUTI_BERSAMA'),
  ('2026-05-31','Hari Raya Waisak 2570 BE','LIBUR_NASIONAL'),
  ('2026-06-01','Hari Lahir Pancasila','LIBUR_NASIONAL'),
  ('2026-06-16','1 Muharam Tahun Baru Islam 1448 H','LIBUR_NASIONAL'),
  ('2026-08-17','Proklamasi Kemerdekaan','LIBUR_NASIONAL'),
  ('2026-08-25','Maulid Nabi Muhammad saw.','LIBUR_NASIONAL'),
  ('2026-12-24','Cuti Bersama Kelahiran Yesus Kristus','CUTI_BERSAMA'),
  ('2026-12-25','Kelahiran Yesus Kristus','LIBUR_NASIONAL'),
  ('2027-01-01','Tahun Baru 2027 Masehi','LIBUR_NASIONAL'),
  ('2027-01-05','Isra Mikraj Nabi Muhammad saw.','LIBUR_NASIONAL'),
  ('2027-02-05','Cuti Bersama Tahun Baru Imlek 2578 Kongzili','CUTI_BERSAMA'),
  ('2027-02-06','Tahun Baru Imlek 2578 Kongzili','LIBUR_NASIONAL'),
  ('2027-03-08','Hari Suci Nyepi (Tahun Baru Saka 1949)','LIBUR_NASIONAL'),
  ('2027-03-09','Cuti Bersama Idulfitri 1448 H','CUTI_BERSAMA'),
  ('2027-03-10','Idulfitri 1448 H','LIBUR_NASIONAL'),
  ('2027-03-11','Idulfitri 1448 H','LIBUR_NASIONAL'),
  ('2027-03-12','Cuti Bersama Idulfitri 1448 H','CUTI_BERSAMA'),
  ('2027-03-15','Cuti Bersama Idulfitri 1448 H','CUTI_BERSAMA'),
  ('2027-03-25','Cuti Bersama Wafat Yesus Kristus','CUTI_BERSAMA'),
  ('2027-03-26','Wafat Yesus Kristus','LIBUR_NASIONAL'),
  ('2027-03-28','Kebangkitan Yesus Kristus (Paskah)','LIBUR_NASIONAL'),
  ('2027-05-01','Hari Buruh Internasional','LIBUR_NASIONAL'),
  ('2027-05-06','Kenaikan Yesus Kristus','LIBUR_NASIONAL'),
  ('2027-05-17','Iduladha 1448 H','LIBUR_NASIONAL'),
  ('2027-05-18','Cuti Bersama Iduladha 1448 H','CUTI_BERSAMA'),
  ('2027-05-19','Cuti Bersama Waisak 2571 BE','CUTI_BERSAMA'),
  ('2027-05-20','Hari Raya Waisak 2571 BE','LIBUR_NASIONAL'),
  ('2027-06-01','Hari Lahir Pancasila','LIBUR_NASIONAL'),
  ('2027-06-06','1 Muharam Tahun Baru Islam 1449 H','LIBUR_NASIONAL'),
  ('2027-08-15','Maulid Nabi Muhammad saw.','LIBUR_NASIONAL'),
  ('2027-08-17','Proklamasi Kemerdekaan','LIBUR_NASIONAL'),
  ('2027-12-24','Cuti Bersama Kelahiran Yesus Kristus','CUTI_BERSAMA'),
  ('2027-12-25','Kelahiran Yesus Kristus (Natal)','LIBUR_NASIONAL'),
  ('2027-12-26','Isra Mikraj Nabi Muhammad saw.','LIBUR_NASIONAL')
on conflict (tanggal) do nothing;

-- 4. Saldo awal / penyesuaian ------------------------------------------------
create table if not exists saldo_cuti_awal (
  id text primary key,
  employee_id text not null references pegawai(id),
  tahun integer not null,
  bawaan numeric(5,1) not null default 0 check (bawaan >= 0),
  terpakai numeric(5,1) not null default 0 check (terpakai >= 0),
  tambahan numeric(5,1) not null default 0 check (tambahan >= 0),
  catatan text,
  updated_by text,
  updated_at timestamptz not null default now(),
  unique (employee_id, tahun)
);
create index if not exists idx_saldo_cuti_awal_employee on saldo_cuti_awal(employee_id);

-- 5. Pengajuan cuti ----------------------------------------------------------
create table if not exists pengajuan_cuti (
  id text primary key,
  employee_id text not null references pegawai(id),
  -- salinan data pegawai saat pengajuan dibuat (dokumen lama tidak berubah bila data pegawai berubah)
  nama text not null,
  nip text not null,
  jabatan text,
  unit_kerja text,
  tim text,
  status_pegawai text,
  -- isi pengajuan
  jenis text not null check (jenis in ('TAHUNAN','SAKIT','MELAHIRKAN','ALASAN_PENTING','BESAR','CLTN')),
  alasan text,
  tujuan text,
  tanggal_mulai date not null,
  tanggal_selesai date not null,
  tanggal_potong jsonb not null default '[]'::jsonb,   -- daftar hari kerja yang dihitung cuti
  jumlah_hari integer not null default 0,
  cuti_sebelumnya text,
  no_hp text,
  lampiran_url text,
  lampiran_nama text,
  ttd_pegawai text,
  -- alur
  status text not null default 'MENUNGGU_KATIM' check (status in
    ('MENUNGGU_KATIM','MENUNGGU_ADMIN','MENUNGGU_TTE','SELESAI','DITOLAK','DITANGGUHKAN','DIBATALKAN','PERLU_REVISI')),
  katim_id text,
  katim_nama text,
  katim_nip text,
  katim_jabatan text,
  katim_jenis text,
  katim_at timestamptz,
  katim_catatan text,
  ttd_katim text,
  -- tahap Admin & TTE (dipakai di sesi berikutnya)
  nomor_surat text,
  tanggal_surat date,
  admin_nama text,
  admin_at timestamptz,
  catatan_admin text,
  tte_kasubag_at timestamptz,
  tte_kepsta_at timestamptz,
  keputusan_kasubag text,
  keputusan_kepsta text,
  link_drive text,
  dikunci boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_pengajuan_cuti_employee on pengajuan_cuti(employee_id, tanggal_mulai);
create index if not exists idx_pengajuan_cuti_status on pengajuan_cuti(status);
create index if not exists idx_pengajuan_cuti_tim on pengajuan_cuti(tim, status);
-- Nomor surat tidak boleh ganda
create unique index if not exists uq_pengajuan_cuti_nomor_surat on pengajuan_cuti(nomor_surat) where nomor_surat is not null;

-- 6. Riwayat -----------------------------------------------------------------
create table if not exists cuti_riwayat (
  id text primary key,
  pengajuan_id text not null references pengajuan_cuti(id) on delete cascade,
  aksi text not null,
  oleh text not null,
  peran text,
  catatan text,
  created_at timestamptz not null default now()
);
create index if not exists idx_cuti_riwayat_pengajuan on cuti_riwayat(pengajuan_id, created_at);

-- 7. Row Level Security (mengikuti pola tabel lain di app ini) ---------------
do $$
declare t text;
begin
  foreach t in array array['tanda_tangan_pegawai','libur_nasional','saldo_cuti_awal','pengajuan_cuti','cuti_riwayat']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', 'allow_all_' || t, t);
    execute format('create policy %I on %I for all using (true) with check (true)', 'allow_all_' || t, t);
  end loop;
end $$;
