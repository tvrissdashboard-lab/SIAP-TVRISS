-- 006: Log perubahan saldo cuti (siapa mengubah apa, kapan, dan alasannya)
create table if not exists saldo_cuti_log (
  id text primary key,
  employee_id text not null,
  employee_nama text,
  employee_nip text,
  tahun int not null,
  bawaan_lama numeric(5,1),
  bawaan_baru numeric(5,1) not null,
  terpakai_lama numeric(5,1),
  terpakai_baru numeric(5,1) not null,
  tambahan_lama numeric(5,1),
  tambahan_baru numeric(5,1) not null,
  catatan text,
  alasan text,
  sumber text not null default 'MANUAL' check (sumber in ('MANUAL','IMPORT')),
  oleh text not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_saldo_cuti_log_waktu on saldo_cuti_log(created_at desc);
create index if not exists idx_saldo_cuti_log_pegawai on saldo_cuti_log(employee_id, tahun);

alter table saldo_cuti_log enable row level security;
drop policy if exists allow_all_saldo_cuti_log on saldo_cuti_log;
create policy allow_all_saldo_cuti_log on saldo_cuti_log for all using (true) with check (true);
