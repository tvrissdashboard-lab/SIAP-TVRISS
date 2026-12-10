-- ============================================================================
-- 012 — KUOTA CUTI 2027, CUTI JANUARI 2027, DAN PEGAWAI PENSIUN
-- ============================================================================
-- Sumber: REKAP_SISA_CUTI.xlsx dan REKAP_CUTI_2027.xlsx dari SDM (10 Des 2026).
--
-- URUTAN WAJIB:  011  ->  009  ->  012
--   (009 menghapus SEMUA data pengajuan cuti uji coba. Kalau 009 dijalankan
--    SETELAH 012, cuti Januari yang dicatat di sini ikut terhapus.)
--
-- Isi:
--   1. Menonaktifkan 5 pegawai pensiun dan 1 pegawai pindah (data dan riwayatnya tetap tersimpan).
--   2. Mengisi saldo cuti 2027 tiap pegawai (dicocokkan lewat NIP).
--      Angka SDM sudah dipotong cuti Januari, jadi yang disimpan adalah saldo
--      SEBELUM Januari; cuti Januari lalu dicatat (langkah 3) sehingga sisa
--      akhirnya sama persis dengan angka SDM.
--      Kepala Stasiun sengaja dikosongkan (diisi menyusul dari akun Admin).
--      Pegawai kontrak (Adi Gunawan, M. Rifqi) tidak diberi saldo: cutinya atas kebijakan
--      pimpinan dan dicatat manual oleh Admin SDM.
--   3. Mencatat 10 cuti Januari 2027 sebagai "cuti manual"
--      (9 sudah disetujui, 1 masih menunggu persetujuan: Abdur Rahman).
--      Cuti Desember 2026 TIDAK dicatat (sudah ditutup dan sudah dipotong SDM).
--
-- Aman dijalankan ulang: saldo 2027 ditimpa dengan angka yang sama, cuti
-- Januari tidak dicatat dua kali.
-- ============================================================================

do $$ begin
  if not exists (select 1 from information_schema.columns
                 where table_name = 'pengajuan_cuti' and column_name = 'sumber') then
    raise exception 'Jalankan migrations/011_catat_cuti_manual.sql terlebih dahulu.';
  end if;
end $$;

drop table if exists imp12_sisa;
drop table if exists imp12_jan;
drop table if exists imp12_pensiun;
drop table if exists imp12_match;

-- NIP, nama, sisa menurut SDM (sudah dipotong Januari), hari cuti tahunan Januari, rincian SDM
create temp table imp12_sisa (nip text, nama text, sisa_sdm numeric, cuti_jan numeric, rincian text);
insert into imp12_sisa values
  ('196709211992031005', 'EKA BUDI WIGIYANTA', 18, 0, '2026 = 6 / 2027 = 12'),
  ('196901021996032002', 'RITA NIARTI', 14, 0, '2026 = 2 / 2027 = 12'),
  ('196904012014091001', 'ALI USMAN', 24, 0, '2025 = 6 / 2026 = 6 / 2027 = 12'),
  ('196906011998031011', 'SUTIO', 18, 0, '2026 = 6 / 2027 = 12'),
  ('196906062014092002', 'HENY WIDIANTI', 18, 0, '2026 = 6 / 2027 = 12'),
  ('196906141994031002', 'RIZAL RUSMAN', 18, 0, '2026 = 6 / 2027 = 12'),
  ('196907142014091002', 'KARSIM', 24, 0, '2025 = 6 / 2026 = 6 / 2027 = 12'),
  ('196908231998032002', 'NURZAITI', 12, 0, '2027 = 12'),
  ('196909191994122002', 'SARJANA', 18, 0, '2026 = 6 / 2027 = 12'),
  ('196910071999031001', 'DEDI DANIALDI PUSPA NEGARA', 18, 0, '2026 = 6 / 2027 = 12'),
  ('196910311999032001', 'YENNI SURYANI', 8, 4, '2027 = 8'),
  ('196910111994031002', 'RAMOS HSK', 18, 0, '2026 = 6 / 2027 = 12'),
  ('197005231991031003', 'ZAMZAM', 24, 0, '2025 = 6 / 2026 = 6 / 2027 = 12'),
  ('197007171991031004', 'BUSTAMI', 18, 0, '2026 = 6 / 2027 = 12'),
  ('197008211998032002', 'JUMIATI', 18, 0, '2026 = 6 / 2027 = 12'),
  ('197008261994032003', 'SRI NELLY HERAWATI', 17, 0, '2026 = 5 / 2027 = 12'),
  ('197010011999031006', 'MUHAMMAD RIDHWAN', 17, 0, '2026 = 5 / 2027 = 12'),
  ('197102151993031004', 'MUHAMAD EDISON', 18, 0, '2026 = 6 / 2027 = 12'),
  ('197103101994032006', 'MARHAMAH IDAWATI', 14, 4, '2026 = 2 / 2027 = 12'),
  ('197104081993031007', 'INDRA JUNAIDI', 24, 0, '2025 = 6 / 2026 = 6 / 2027 = 12'),
  ('197108101991031002', 'AGUS SALIM', 18, 0, '2026 = 6 / 2027 = 12'),
  ('197109061993032001', 'DWI HARTATI', 18, 0, '2026 = 6 / 2027 = 12'),
  ('197201151994032005', 'MELLITA DIANALIA', 18, 0, '2026 = 6 / 2027 = 12'),
  ('197203292014091002', 'HERRY', 18, 0, '2026 = 6 / 2027 = 12'),
  ('197205121993022001', 'YUNIARTININGSIH', 18, 0, '2026 = 6 / 2027 = 12'),
  ('197206161994031002', 'HAERU NASRI', 18, 0, '2026 = 6 / 2027 = 12'),
  ('197207311992032002', 'LIDYA ULY CATHERINE', 18, 0, '2026 = 6 / 2027 = 12'),
  ('197209292014092001', 'YENNI ANGRAINI', 24, 0, '2025 = 6 / 2026 = 6 / 2027 = 12'),
  ('197303031994032004', 'AZNAWATI', 18, 0, '2026 = 6 / 2027 = 12'),
  ('197303232014091002', 'BAMBANG IRAWANSYAH', 24, 0, '2025 = 6 / 2026 = 6 / 2027 = 12'),
  ('197304242014091002', 'ZAKARIA', 24, 0, '2025 = 6 / 2026 = 6 / 2027 = 12'),
  ('197305012025211020', 'INDRAWAN SAPUTRA', 24, 0, '2025 = 6 / 2026 = 6 / 2027 = 12'),
  ('197403242014091001', 'ANTONI ZAINAL', 18, 0, '2026 = 6 / 2027 = 12'),
  ('197404162014091001', 'FERRYZAL', 24, 0, '2025 = 6 / 2026 = 6 / 2027 = 12'),
  ('197405121993031002', 'ALPATONI', 18, 0, '2026 = 6 / 2027 = 12'),
  ('197409051994031009', 'MUHLISIN', 24, 0, '2025 = 6 / 2026 = 6 / 2027 = 12'),
  ('197506131994121001', 'WIJAYA KUSUMA PUTRA', 18, 0, '2026 = 6 / 2027 = 12'),
  ('197508072022211005', 'ERWIN ARDIANSYAH', 18, 0, '2026 = 6 / 2027 = 12'),
  ('197609101999032002', 'TITIN ANDRIANTI', 18, 0, '2026 = 6 / 2027 = 12'),
  ('197702172014091003', 'SUTOPO', 24, 0, '2025 = 6 / 2026 = 6 / 2027 = 12'),
  ('197704092014091001', 'ZAINI', 24, 0, '2025 = 6 / 2026 = 6 / 2027 = 12'),
  ('197709262014092001', 'FITRIA DWI HASTUTI', 18, 0, '2026 = 6 / 2027 = 12'),
  ('197807112014091001', 'DAHLAN', 24, 0, '2025 = 6 / 2026 = 6 / 2027 = 12'),
  ('197909092025211036', 'EFRAN', 24, 0, '2025 = 6 / 2026 = 6 / 2027 = 12'),
  ('198009232022211006', 'MUSLIM', 24, 0, '2025 = 6 / 2026 = 6 / 2027 = 12'),
  ('198212042022211006', 'DONAL EBENHEISER NDOLU', 18, 0, '2026 = 6 / 2027 = 12'),
  ('198302012022211014', 'FRANS REZA', 18, 0, '2026 = 6 / 2027 = 12'),
  ('198305052025211060', 'MEYDIANSYAH', 18, 0, '2026 = 6 / 2027 = 12'),
  ('198307262022212031', 'ARI EKA SARI', 18, 0, '2026 = 6 / 2027 = 12'),
  ('198307282022211016', 'MUZHAR APANDI', 18, 0, '2026 = 6 / 2027 = 12'),
  ('198312102022211012', 'IBNU HAJAR', 12, 0, '2027 = 12'),
  ('198401222022211008', 'YANCE ERNANTA', 24, 0, '2025 = 6 / 2026 = 6 / 2027 = 12'),
  ('198404232022211011', 'HIMAWAN', 18, 0, '2026 = 6 / 2027 = 12'),
  ('198405252025211038', 'RULI ANSORI', 18, 0, '2026 = 6 / 2027 = 12'),
  ('198412232022211013', 'FARIHOYAS KALAMONAN', 18, 0, '2026 = 6 / 2027 = 12'),
  ('198604052025212045', 'NUR APRIANI', 18, 0, '2026 = 6 / 2027 = 12'),
  ('198607072025211067', 'CIKO MARADONA SIREGAR', 16, 0, '2026 = 4 / 2027 = 12'),
  ('198608022022211005', 'AGUS WULAN AFIT', 18, 0, '2026 = 6 / 2027 = 12'),
  ('198709032022031002', 'RENGGA ARISTA', 18, 0, '2026 = 6 / 2027 = 12'),
  ('198707192022211010', 'TIRTA DHARMA WANAGIRI', 18, 0, '2026 = 6 / 2027 = 12'),
  ('198712292022211009', 'HADI SISULO', 18, 0, '2026 = 6 / 2027 = 12'),
  ('198806182022211006', 'MUHAMMAD DANIL', 24, 0, '2025 = 6 / 2026 = 6 / 2027 = 12'),
  ('198909292022211012', 'EDIS BRONSON', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199005192025042001', 'SRITA PUTRI SURYANI', 13, 0, '2026 = 1 / 2027 = 12'),
  ('199010292020122006', 'UTARI OKTAVIANTI', 17, 1, '2026 = 5 / 2027 = 12'),
  ('199011202025211021', 'MUHAMMAD ADE PUTRA', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199012272025042003', 'RIZKY DINA MAHRIZA', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199105072023211015', 'MARDIANSYAH HAFIZ NASUTION', 13, 0, '2026 = 1 / 2027 = 12'),
  ('199110172025211026', 'AUVI PUTRA FARIN', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199110302024212002', 'RANI TARULIA', 12, 0, '2027 = 12'),
  ('199112092022211013', 'RIO DESMUL HARYADI', 13, 0, '2026 = 1 / 2027 = 12'),
  ('199204052023211013', 'FREDDY', 17, 0, '2026 = 5 / 2027 = 12'),
  ('199205272024211002', 'M. BUDI DARMAWAN', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199209182025041002', 'ARIF ROSYIDIN', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199302102022212015', 'IKLIMA SEKAR TANJUNG', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199305102024211001', 'RAGIL HERDA FRANSYOKI', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199306252022031010', 'ADITYA BAHRIANDI', 12, 0, '2027 = 12'),
  ('199308152025211022', 'SALEH ALKABIIR', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199310032025041001', 'DWI SAPTO WIDODO', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199405222020122005', 'KURNIAWATI', 12, 0, '2027 = 12'),
  ('199406282025212024', 'RESTY PARAMITHA', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199407072025042005', 'ARMIYANTI DIAN KARTIKA SARI', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199408232024211001', 'RD. MAULANA ISHAK', 14, 0, '2026 = 2 / 2027 = 12'),
  ('199411272025042001', 'NURUL FITRIA', 13, 5, '2026 = 1 / 2027 = 12'),
  ('199502232025041003', 'RICKI RAMDANI', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199503092023211011', 'VALLERY MEDISTA RIZKY', 17, 0, '2026 = 5 / 2027 = 12'),
  ('199504152025212032', 'SANDRA APRILIANA LATUCONSINA', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199504282022031004', 'M. HUSIN FADILLAH', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199506092020121003', 'AGIL YURENDI', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199507062025041001', 'RENDI DWI YULIAN', 17, 0, '2026 = 5 / 2027 = 12'),
  ('199511142020122009', 'CIKYAH', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199602152025212031', 'NICEN CAROLINE', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199602222025041001', 'ARIFUDIN', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199607232025042002', 'RETNO PRIWULANDARI', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199608092020121004', 'ABDUR RAHMAN', 14, 4, '2026 = 2 / 2027 = 12'),
  ('199611212025211013', 'DENI FATRIAWAN', 15, 0, '2026 = 3 / 2027 = 12'),
  ('199701072025212018', 'JENUORA SYA''BANIDZA', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199702012025211016', 'M NAUFAL FITRIANSYAH', 12, 0, '2027 = 12'),
  ('199702172025212013', 'ROSA FEBRIANTI', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199708242025041002', 'HALIF RADANOL ILHAM', 16, 0, '2026 = 4 / 2027 = 12'),
  ('199710012025042004', 'SRI HERTINA', 13, 5, '2026 = 1 / 2027 = 12'),
  ('199806262025042003', 'MAUDI AULIA', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199809172022032007', 'WENY SEPTIANA', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199809172025041003', 'GUMANDA TUA SIHOTANG', 12, 0, '2027 = 12'),
  ('199811032022032010', 'DEVI ANUGRAH MULIA', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199802242022032009', 'CHRISTINA TITI PURWANDHARI', 14, 0, '2026 = 2 / 2027 = 12'),
  ('199811172024212002', 'BALQIS HIJRAH NURHIDAYAH JANNAH', 16, 0, '2026 = 4 / 2027 = 12'),
  ('199811282025042003', 'WINDA ANDEA UTAMI', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199901072025041004', 'M. HARRYASA TAFANI', 14, 0, '2026 = 2 / 2027 = 12'),
  ('199902102025042006', 'HANIFAH KHAIRUNISAH', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199903132025211009', 'EEF PRATAMA PUTRA', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199903142025041001', 'DEWANTARA', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199905042025041002', 'MUHAMMAD DERAL PUTRA RIZKY', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199906122025042004', 'AFIVA SARI', 12, 6, '2027 = 12'),
  ('199907172025041002', 'AHMAD LAUTA MARDATILLAH', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199909032022032003', 'AMIRA SYIFA RITONGA', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199909102024211001', 'DANDI SAPUTRA', 17, 1, '2026 = 5 / 2027 = 12'),
  ('199910062025041003', 'MUHAMMAD BAGOES IRWANDI', 18, 0, '2026 = 6 / 2027 = 12'),
  ('199910182025042004', 'OKKY ANDRIANI', 18, 0, '2026 = 6 / 2027 = 12'),
  ('200001032025211010', 'RIYAN KURNIAWAN', 18, 0, '2026 = 6 / 2027 = 12'),
  ('200001112025042003', 'MILLENIA SAFITRI', 18, 0, '2026 = 6 / 2027 = 12'),
  ('200001142025042008', 'MARIA MILENIA CASENOBE', 18, 0, '2026 = 6 / 2027 = 12'),
  ('200001302025042006', 'NAJLA PUTRI MARDHIAH', 17, 0, '2026 = 5 / 2027 = 12'),
  ('200002152025211004', 'MUHAMMAD FEBRIANSYAH', 18, 0, '2026 = 6 / 2027 = 12'),
  ('200002282022032001', 'NADA ZAKIAH', 18, 0, '2026 = 6 / 2027 = 12'),
  ('200003132025042004', 'UMMU AIMAN ZAKIA KIRTI', 18, 0, '2026 = 6 / 2027 = 12'),
  ('200004182025041003', 'AHMAD NAUFAL FAHREZI', 18, 0, '2026 = 6 / 2027 = 12'),
  ('200005272022032001', 'DILA ROSALIA', 18, 0, '2026 = 6 / 2027 = 12'),
  ('200006202025042005', 'ALVRIZA SULISTYONINGTYAS', 18, 0, '2026 = 6 / 2027 = 12'),
  ('200008082025042002', 'LARA HATI', 13, 0, '2026 = 1 / 2027 = 12'),
  ('200011302025041002', 'MAHGRIBI ANJAS RAMADHON', 18, 0, '2026 = 6 / 2027 = 12'),
  ('200101012022032001', 'AVILERINA HAFIZHO', 18, 0, '2026 = 6 / 2027 = 12'),
  ('200103272025042002', 'BELLA HIDIYAN SAFITRI', 17, 0, '2026 = 5 / 2027 = 12'),
  ('200104082025041001', 'M. FAJRI HIDAYAH', 18, 0, '2026 = 6 / 2027 = 12'),
  ('200105252025042005', 'WIDIA SALSABILA', 18, 0, '2026 = 6 / 2027 = 12'),
  ('200107152025042004', 'LUTHFIYYAH MUFIDAH', 16, 0, '2026 = 4 / 2027 = 12'),
  ('200108102025042002', 'AISYAH KHAIRANI', 12, 0, '2027 = 12'),
  ('200210252025211001', 'BELBI CANDRA YUDA', 18, 0, '2026 = 6 / 2027 = 12'),
  ('200203122025042001', 'DEVI SILVIA MAHARANI', 18, 0, '2026 = 6 / 2027 = 12'),
  ('200205142025041002', 'R. M. FADLI RINALDI', 18, 0, '2026 = 6 / 2027 = 12'),
  ('200211162025042001', 'INEZ WIANDA YUBI RAHMADHINI', 18, 0, '2026 = 6 / 2027 = 12'),
  ('200302232025211001', 'M. AMIN FAUZAN', 18, 0, '2026 = 6 / 2027 = 12'),
  ('200306052025041003', 'MUHAMMAD ALDO SAPUTRA', 18, 0, '2026 = 6 / 2027 = 12'),
  ('200307012025042002', 'SHAFIYAH FABIATY', 18, 0, '2026 = 6 / 2027 = 12'),
  ('200307172025042001', 'ANNISA AZIZIYAH', 18, 0, '2026 = 6 / 2027 = 12'),
  ('200308132025042002', 'SIWI ASRI HANIFAH', 18, 0, '2026 = 6 / 2027 = 12'),
  ('200312192025042001', 'AQILA SHIFA BILBINA HUTAGALUNG', 18, 0, '2026 = 6 / 2027 = 12'),
  ('200411212025041001', 'AL ZIKRI', 18, 0, '2026 = 6 / 2027 = 12'),
  ('200503042025041001', 'ARYA MUSTAKIM IMAM', 18, 0, '2026 = 6 / 2027 = 12'),
  ('200504112025041001', 'MUHAMMAD DONI APRINALDI', 18, 0, '2026 = 6 / 2027 = 12'),
  ('200510232025042001', 'NADIA WAHYU RAMADHANI', 18, 0, '2026 = 6 / 2027 = 12')
;

create temp table imp12_jan (id text, nip text, jenis text, mulai date, selesai date, potong jsonb, jumlah int, status text);
insert into imp12_jan values
  ('CUTI_M_IMPOR2027_01', '199909102024211001', 'TAHUNAN', date '2027-01-04', date '2027-01-04', '["2027-01-04"]'::jsonb, 1, 'SELESAI'),
  ('CUTI_M_IMPOR2027_02', '199406282025212024', 'MELAHIRKAN', date '2027-01-01', date '2027-01-31', '["2027-01-04", "2027-01-06", "2027-01-07", "2027-01-08", "2027-01-11", "2027-01-12", "2027-01-13", "2027-01-14", "2027-01-15", "2027-01-18", "2027-01-19", "2027-01-20", "2027-01-21", "2027-01-22", "2027-01-25", "2027-01-26", "2027-01-27", "2027-01-28", "2027-01-29"]'::jsonb, 19, 'SELESAI'),
  ('CUTI_M_IMPOR2027_03', '199608092020121004', 'TAHUNAN', date '2027-01-04', date '2027-01-08', '["2027-01-04", "2027-01-06", "2027-01-07", "2027-01-08"]'::jsonb, 4, 'MENUNGGU_TTE'),
  ('CUTI_M_IMPOR2027_04', '199010292020122006', 'TAHUNAN', date '2027-01-04', date '2027-01-04', '["2027-01-04"]'::jsonb, 1, 'SELESAI'),
  ('CUTI_M_IMPOR2027_05', '197103101994032006', 'TAHUNAN', date '2027-01-04', date '2027-01-08', '["2027-01-04", "2027-01-06", "2027-01-07", "2027-01-08"]'::jsonb, 4, 'SELESAI'),
  ('CUTI_M_IMPOR2027_06', '199906122025042004', 'TAHUNAN', date '2027-01-06', date '2027-01-13', '["2027-01-06", "2027-01-07", "2027-01-08", "2027-01-11", "2027-01-12", "2027-01-13"]'::jsonb, 6, 'SELESAI'),
  ('CUTI_M_IMPOR2027_07', '199708242025041002', 'ALASAN_PENTING', date '2027-01-14', date '2027-01-22', '["2027-01-14", "2027-01-15", "2027-01-18", "2027-01-19", "2027-01-20", "2027-01-21", "2027-01-22"]'::jsonb, 7, 'SELESAI'),
  ('CUTI_M_IMPOR2027_08', '199710012025042004', 'TAHUNAN', date '2027-01-14', date '2027-01-20', '["2027-01-14", "2027-01-15", "2027-01-18", "2027-01-19", "2027-01-20"]'::jsonb, 5, 'SELESAI'),
  ('CUTI_M_IMPOR2027_09', '199411272025042001', 'TAHUNAN', date '2027-01-07', date '2027-01-13', '["2027-01-07", "2027-01-08", "2027-01-11", "2027-01-12", "2027-01-13"]'::jsonb, 5, 'SELESAI'),
  ('CUTI_M_IMPOR2027_10', '196910311999032001', 'TAHUNAN', date '2027-01-04', date '2027-01-08', '["2027-01-04", "2027-01-06", "2027-01-07", "2027-01-08"]'::jsonb, 4, 'SELESAI')
;

create temp table imp12_pensiun (nip text, nama text, per text);
insert into imp12_pensiun values
  ('196812231992032002', 'ARISTASARI', '1 Januari 2027'),
  ('196812272014091001', 'MAHMUD', '1 Januari 2027'),
  ('196811151993031003', 'AHMAD ZULTOYO', '1 Desember 2026'),
  ('196811102014091001', 'MULYANI', '1 Desember 2026'),
  ('196809051997032003', 'LISBARA RISQI', 'pensiun'),
  ('197003061998032006', 'EFLIANTY ANALISA', 'pindah satker (Kepala Stasiun lama)')
;

begin;

-- 1. Pegawai pensiun / pindah -> nonaktif (tidak bisa login, tidak muncul di pilihan pegawai)
update pegawai p set aktif = false
  from imp12_pensiun x where p.nip = x.nip and coalesce(p.aktif, true);
update users_account u set is_active = false
  from pegawai p, imp12_pensiun x where u.employee_id = p.id and p.nip = x.nip and coalesce(u.is_active, true);

-- 2. Saldo cuti 2027
create temp table imp12_match as
select distinct on (p.id)
       p.id as employee_id, p.nama, p.nip, s.sisa_sdm, s.cuti_jan, s.rincian,
       case
         when upper(coalesce(p.status_pegawai, 'PNS')) in ('KONTRAK', 'PPNPN') then 12
         when coalesce(extract(year from p.tmt)::int,
                       case when p.nip ~ '^[0-9]{18}$' then substr(p.nip, 9, 4)::int end, 0) >= 2027 then 0
         else 12
       end as jatah,
       s.sisa_sdm + s.cuti_jan as sebelum_jan
from imp12_sisa s join pegawai p on p.nip = s.nip and p.deleted_at is null
order by p.id;

with lama as (
  select employee_id, bawaan, terpakai, tambahan from saldo_cuti_awal where tahun = 2027
), up as (
  insert into saldo_cuti_awal (id, employee_id, tahun, bawaan, terpakai, tambahan, catatan, updated_by, updated_at)
  select 'SALDO_' || m.employee_id || '_2027', m.employee_id, 2027,
         greatest(m.sebelum_jan - m.jatah, 0), greatest(m.jatah - m.sebelum_jan, 0), 0,
         'Rekap SDM 10 Des 2026, sisa setelah cuti Januari: ' || m.rincian, 'Impor SQL 012', now()
  from imp12_match m
  on conflict (employee_id, tahun) do update
     set bawaan = excluded.bawaan, terpakai = excluded.terpakai, tambahan = 0,
         catatan = excluded.catatan, updated_by = excluded.updated_by, updated_at = now()
  returning employee_id, bawaan, terpakai, tambahan
)
insert into saldo_cuti_log (id, employee_id, employee_nama, employee_nip, tahun, bawaan_lama, bawaan_baru,
                            terpakai_lama, terpakai_baru, tambahan_lama, tambahan_baru, catatan, alasan, sumber, oleh)
select 'SL_012_' || u.employee_id, u.employee_id, p.nama, p.nip, 2027, l.bawaan, u.bawaan, l.terpakai, u.terpakai,
       l.tambahan, u.tambahan, null, 'Impor rekap sisa cuti SDM (10 Des 2026)', 'IMPORT', 'Impor SQL 012'
from up u join pegawai p on p.id = u.employee_id left join lama l on l.employee_id = u.employee_id
on conflict (id) do nothing;

-- 3. Cuti Januari 2027 (dicatat manual; dilewati bila tanggalnya sudah ada cuti aktif)
with baru as (
  insert into pengajuan_cuti (id, employee_id, nama, nip, jabatan, unit_kerja, tim, status_pegawai, jenis, alasan, tujuan,
                              tanggal_mulai, tanggal_selesai, tanggal_potong, jumlah_hari, cuti_sebelumnya,
                              status, sumber, admin_nama, admin_at, catatan_admin, dikunci)
  select j.id, p.id, p.nama, p.nip, p.jabatan, p.unit_kerja, coalesce(nullif(btrim(p.tim_cuti), ''), p.unit_kerja),
         p.status_pegawai, j.jenis, null, null, j.mulai, j.selesai, j.potong, j.jumlah, '-',
         j.status, 'MANUAL', 'Impor SQL 012', now(),
         case when j.status = 'SELESAI'
              then 'Rekap cuti Januari 2027 dari SDM (sudah ditandatangani Kepala Stasiun)'
              else 'Rekap cuti Januari 2027 dari SDM (masih menunggu persetujuan Kepala Stasiun)' end,
         true
  from imp12_jan j join pegawai p on p.nip = j.nip and p.deleted_at is null
  where not exists (
    select 1 from pengajuan_cuti c
    where c.employee_id = p.id
      and c.status in ('MENUNGGU_KATIM', 'MENUNGGU_ADMIN', 'MENUNGGU_TTE', 'SELESAI')
      and c.tanggal_potong ?| array(select jsonb_array_elements_text(j.potong)))
  on conflict (id) do nothing
  returning id, status, catatan_admin
)
insert into cuti_riwayat (id, pengajuan_id, aksi, oleh, peran, catatan)
select 'CR_' || b.id, b.id, case when b.status = 'SELESAI' then 'DICATAT_MANUAL' else 'DICATAT_MANUAL_MENUNGGU' end,
       'Impor SQL 012', 'ADMIN_SDM', b.catatan_admin
from baru b
on conflict (id) do nothing;

commit;

-- ============================================================================
-- LAPORAN — periksa baris-barisnya. Baris "SELISIH" seharusnya TIDAK ADA.
-- ============================================================================
with cek as (
  select m.nama, m.nip, m.sisa_sdm,
         a.bawaan + m.jatah + a.tambahan - a.terpakai
           - coalesce((select sum(c.jumlah_hari) from pengajuan_cuti c
                       where c.employee_id = m.employee_id and c.jenis = 'TAHUNAN'
                         and c.status in ('MENUNGGU_KATIM', 'MENUNGGU_ADMIN', 'MENUNGGU_TTE', 'SELESAI')
                         and c.tanggal_mulai >= date '2027-01-01' and c.tanggal_mulai < date '2028-01-01'), 0) as sisa_aplikasi
  from imp12_match m join saldo_cuti_awal a on a.employee_id = m.employee_id and a.tahun = 2027
)
select * from (
  select 1 as urut, 'RINGKASAN' as kategori,
         'Saldo 2027 terisi: ' || (select count(*) from imp12_match) || ' dari ' || (select count(*) from imp12_sisa) || ' pegawai di rekap SDM' as info
  union all
  select 2, 'TIDAK DITEMUKAN DI DATABASE (tambahkan lewat menu Data Pegawai)', s.nama || ' [' || s.nip || ']'
    from imp12_sisa s where not exists (select 1 from imp12_match m where m.nip = s.nip)
  union all
  select 3, 'SELISIH dengan angka SDM (laporkan ke Claude)', nama || ': SDM ' || sisa_sdm || ', aplikasi ' || sisa_aplikasi
    from cek where sisa_aplikasi <> sisa_sdm
  union all
  select 4, 'PEGAWAI AKTIF TANPA SALDO 2027 (selain kontrak; Kepala Stasiun memang dikosongkan)', p.nama || ' [' || p.nip || ']'
    from pegawai p
    where p.deleted_at is null and coalesce(p.aktif, true)
      and upper(coalesce(p.status_pegawai, '')) not in ('KONTRAK', 'PPNPN')
      and not exists (select 1 from saldo_cuti_awal a where a.employee_id = p.id and a.tahun = 2027)
  union all
  select 5, 'CUTI JANUARI 2027 TERCATAT', c.nama || ' · ' || c.jenis || ' · ' || c.tanggal_mulai || ' s.d. ' || c.tanggal_selesai
           || ' · ' || c.jumlah_hari || ' hari · ' || case when c.status = 'SELESAI' then 'disetujui' else 'MENUNGGU persetujuan' end
    from pengajuan_cuti c where c.id like 'CUTI_M_IMPOR2027_%'
  union all
  select 6, 'CUTI JANUARI TIDAK TERCATAT (NIP tidak ditemukan)', j.nip
    from imp12_jan j where not exists (select 1 from pengajuan_cuti c where c.id = j.id)
  union all
  select 7, 'PENSIUN / PINDAH (nonaktif)', x.nama || ' · ' || x.per || ' · status: ' ||
         coalesce((select case when coalesce(p.aktif, true) then 'MASIH AKTIF?' else 'nonaktif' end from pegawai p where p.nip = x.nip), 'tidak ditemukan')
    from imp12_pensiun x
  union all
  select 8, 'AKUN PEGAWAI KONTRAK (login pakai username ini)', p.nama || ' · username: ' || coalesce(u.username, '-') || ' · ' ||
         case when u.id is null then 'BELUM ADA AKUN (buka & simpan ulang di menu Data Pegawai)'
              when not coalesce(u.is_active, true) then 'akun NONAKTIF'
              else 'akun ada & aktif' end
    from pegawai p left join users_account u on u.employee_id = p.id
    where p.deleted_at is null and coalesce(p.aktif, true) and upper(coalesce(p.status_pegawai, '')) in ('KONTRAK', 'PPNPN')
  union all
  select 9, 'PERIKSA: pegawai nonaktif masih punya hak pejabat (cabut di menu Hak Akses)', p.nama || ' · ' || h.hak
    from pegawai p join (
      select employee_id, 'Kepala Stasiun' as hak from kepala_stasiun_access where status = 'AKTIF'
      union all select employee_id, 'Katim' from katim_access where status = 'AKTIF'
      union all select employee_id, 'Kasubag TU' from kasubag_access where status = 'AKTIF'
    ) h on h.employee_id = p.id
    where not coalesce(p.aktif, true)
) r order by urut, info;
