-- ============================================================================
-- 014 — SISA CUTI 2026 DISAMAKAN DENGAN REKAP SDM
-- ============================================================================
-- Jalankan SETELAH 012. Aman dijalankan ulang.
--
-- Masalah: saldo 2026 yang tampil masih dari impor 008 (data s.d. Agustus 2026),
-- sehingga tidak sama dengan rekap SDM per Desember 2026.
--
-- Perbaikan: sisa 2026 setiap pegawai disamakan dengan yang dibawa ke 2027
-- menurut SDM (= kolom "bawaan" saldo 2027 dari SQL 012). Hasilnya:
--   * Desember 2026 : yang tampil = sisa cuti 2026 (sesuai SDM).
--   * 1 Januari 2027: otomatis menjadi sisa 2026 + jatah 12 (saldo 2027 dari 012),
--                     lalu dikurangi cuti Januari yang sudah dicatat.
-- Saldo 2027 TIDAK diubah. Pegawai kontrak dan Kepala Stasiun tidak tersentuh.
-- Caranya: "bawaan 2026" dipertahankan, lalu "terpakai (awal) 2026" diatur
-- sehingga sisa 2026 = angka SDM. Setiap perubahan dicatat di log saldo.
-- ============================================================================

drop table if exists imp14;

create temp table imp14 as
select p.id as employee_id, p.nama, p.nip,
       b27.bawaan as target,
       case
         when upper(coalesce(p.status_pegawai, 'PNS')) in ('KONTRAK', 'PPNPN') then 12
         when coalesce(extract(year from p.tmt)::int,
                       case when p.nip ~ '^[0-9]{18}$' then substr(p.nip, 9, 4)::int end, 0) >= 2026 then 0
         else 12
       end as jatah,
       b26.bawaan as bawaan_lama, b26.terpakai as terpakai_lama, b26.tambahan as tambahan_lama
from saldo_cuti_awal b27
join pegawai p on p.id = b27.employee_id
left join saldo_cuti_awal b26 on b26.employee_id = b27.employee_id and b26.tahun = 2026
where b27.tahun = 2027 and b27.updated_by = 'Impor SQL 012';

begin;

with baru as (
  select employee_id, nama, nip, target, jatah, bawaan_lama, terpakai_lama, tambahan_lama,
         greatest(coalesce(bawaan_lama, 0), target - jatah - coalesce(tambahan_lama, 0)) as bawaan_baru,
         coalesce(tambahan_lama, 0) as tambahan_baru
  from imp14
), up as (
  insert into saldo_cuti_awal (id, employee_id, tahun, bawaan, terpakai, tambahan, catatan, updated_by, updated_at)
  select 'SALDO_' || b.employee_id || '_2026', b.employee_id, 2026,
         b.bawaan_baru, b.bawaan_baru + b.jatah + b.tambahan_baru - b.target, b.tambahan_baru,
         'Disamakan dengan rekap SDM 10 Des 2026 (sisa akhir 2026 = ' || trim_scale(b.target) || ' hari)', 'Impor SQL 014', now()
  from baru b
  on conflict (employee_id, tahun) do update
     set bawaan = excluded.bawaan, terpakai = excluded.terpakai, tambahan = excluded.tambahan,
         catatan = excluded.catatan, updated_by = excluded.updated_by, updated_at = now()
  returning employee_id, bawaan, terpakai, tambahan
)
insert into saldo_cuti_log (id, employee_id, employee_nama, employee_nip, tahun, bawaan_lama, bawaan_baru,
                            terpakai_lama, terpakai_baru, tambahan_lama, tambahan_baru, catatan, alasan, sumber, oleh)
select 'SL_014_' || u.employee_id, u.employee_id, i.nama, i.nip, 2026, i.bawaan_lama, u.bawaan, i.terpakai_lama, u.terpakai,
       i.tambahan_lama, u.tambahan, null, 'Sisa 2026 disamakan dengan rekap SDM (10 Des 2026)', 'IMPORT', 'Impor SQL 014'
from up u join imp14 i on i.employee_id = u.employee_id
on conflict (id) do nothing;

commit;

-- LAPORAN — baris "SELISIH" seharusnya TIDAK ADA.
select * from (
  select 1 as urut, 'RINGKASAN' as kategori,
         'Saldo 2026 disamakan: ' || count(*) || ' pegawai' as info
  from imp14
  union all
  select 2, 'SELISIH sisa 2026 (laporkan ke Claude)', i.nama || ': target ' || trim_scale(i.target) || ', tersimpan ' || trim_scale(a.bawaan + i.jatah + a.tambahan - a.terpakai)
  from imp14 i join saldo_cuti_awal a on a.employee_id = i.employee_id and a.tahun = 2026
  where a.bawaan + i.jatah + a.tambahan - a.terpakai <> i.target
  union all
  select 3, 'CONTOH', i.nama || ' · sisa 2026 = ' || trim_scale(i.target) || ' · mulai 1 Jan 2027 = ' || trim_scale(i.target + 12) || ' (sebelum dipotong cuti Januari)'
  from imp14 i where i.nama ilike 'RENDI DWI%' or i.nama ilike 'YENNI ANGRAINI%' or i.nama ilike 'ABDUR RAHMAN%'
) r order by urut, info;
