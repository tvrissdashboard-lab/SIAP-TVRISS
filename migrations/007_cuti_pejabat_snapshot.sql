-- 007: simpan nama/NIP pejabat penandatangan (Kasubag TU & Kepsta) saat pengajuan diteruskan ke TTE,
-- agar PDF tetap benar walau hak pejabat kemudian dialihkan ke Plh.
alter table pengajuan_cuti add column if not exists kasubag_nama text;
alter table pengajuan_cuti add column if not exists kasubag_nip text;
alter table pengajuan_cuti add column if not exists kasubag_plh boolean default false;
alter table pengajuan_cuti add column if not exists kepsta_nama text;
alter table pengajuan_cuti add column if not exists kepsta_nip text;
alter table pengajuan_cuti add column if not exists kepsta_plh boolean default false;
