-- ============================================================================
-- 020 — PENGAJUAN PRODUKSI · "PPK-Program" (penanda tangan dokumen) = Katim PP
-- ============================================================================
-- Jalankan SETELAH 019. Aman dijalankan ulang.
--
-- Koreksi pemahaman:
--   * Kolom ppk_id / ppk_nama / ppk_jabatan di pengajuan = penanda tangan
--     "PPK-Program …" di Kuitansi & Realisasi (T3). Orangnya adalah Katim PP
--     dari data Katim yang diatur Admin SDM, dipilih UM di form T1.
--   * Peran PPK di Kelola Produksi → Hak peran = Pejabat Pembuat Komitmen,
--     hanya untuk pemeriksaan T10 (tidak tanda tangan di T3).
--
-- Karena penanda tangan PPK-Program belum tentu memegang peran produksi apa pun,
-- ia (dan Bendahara di pengajuan) perlu bisa MELIHAT pengajuan yang harus ia TTE.
-- ============================================================================
begin;

create or replace function public.siap_produksi_boleh_lihat(p_id text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.siap_produksi_lihat_semua()
      or exists (select 1 from produksi_pengajuan p
                 where p.id = p_id
                   and (public.siap_employee_id() in (p.um_id, p.produser_id, p.katim_id, p.ppk_id, p.bendahara_id)
                        or (p.pernah_verifikasi and public.siap_produksi_peran('VERIFIKATOR'))
                        or ((p.status in ('INPUT_SAKTI', 'CEK_PPK', 'PEMBAYARAN', 'SELESAI') or p.sakti_nomor is not null)
                            and public.siap_produksi_peran('OPERATOR_SAKTI'))))
$$;

drop policy if exists siap_baca on produksi_pengajuan;
create policy siap_baca on produksi_pengajuan for select to authenticated
  using ((select public.siap_produksi_lihat_semua())
         or (select public.siap_employee_id()) in (um_id, produser_id, katim_id, ppk_id, bendahara_id)
         or (pernah_verifikasi and (select public.siap_produksi_peran('VERIFIKATOR')))
         or ((status in ('INPUT_SAKTI', 'CEK_PPK', 'PEMBAYARAN', 'SELESAI') or sakti_nomor is not null)
             and (select public.siap_produksi_peran('OPERATOR_SAKTI'))));

commit;

select 'OK — penanda tangan PPK-Program & Bendahara kini bisa melihat pengajuannya' as hasil;
