import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft, Save, Upload, FileText, Trash2, Plus, PenLine, CheckCircle2, Circle, Tablet, UserCheck,
  Download, Send, Undo2, Ban, History, AlertTriangle, Users, Receipt, ClipboardList,
  CalendarCheck2, MonitorCheck, Image as ImageIcon, FileSearch, ThumbsUp, CornerUpLeft, Layers, Landmark, Wallet, Archive, ExternalLink
} from 'lucide-react';
import { Pegawai, KatimAccessRecord } from '../../types';
import {
  DataProduksi, PengajuanProduksi, PengisiAcara, Persetujuan, RiwayatProduksi, AksesProduksi, Berkas,
  PeranTtd, URUTAN_TTD, LABEL_TTD, LABEL_STATUS, WARNA_STATUS, JENIS_KATIM, JenisKatim,
  rupiah, diterima, totalRealisasi, kekuranganT1, tglPanjang, LANGKAH_SIMKEU, Pemeriksaan, PeranProduksi, bukaArsip
} from '../../lib/produksi';
import { PdfCoret, PdfCoretHandle, WARNA_CORET, PeranCoret } from './PdfCoret';
import { RabEditor } from './RabEditor';
import {
  templateRab, BarisRab, berkasTerkini, tanggalSah, PILIHAN_DURASI, PILIHAN_JAM, teksDurasi, uraiWaktu, susunPukul, namaBergelar, selisihHonor, siaranOtomatis, JenisProduksi
} from '../../lib/produksi';
import { cekBezetting, HasilCek, jumlahPeringatan, PILIHAN_STUDIO } from '../../lib/bezetting';
import { TandaTanganInput } from '../TandaTanganInput';
import { PengisiModal } from './PengisiModal';
import { TtdModal } from './TtdModal';
import { kompresGambar } from '../../lib/gambar';

type OnShow = (d: { title: string; message?: string; badge?: string; type?: 'success' | 'approval' | 'info' }) => void;
const inputCls = 'w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200 disabled:bg-slate-100 disabled:text-slate-500';
const kartu = 'bg-white border border-slate-200/90 rounded-2xl p-5 shadow-sm space-y-4';

const pejabatDari = (p: PengajuanProduksi, peran: PeranTtd) => ({
  PRODUSER: { id: p.produserId, nama: p.produserNama },
  KATIM: { id: p.katimId, nama: p.katimNama },
  UM: { id: p.umId, nama: p.umNama },
  PPK: { id: p.ppkId, nama: p.ppkNama },
  BENDAHARA: { id: p.bendaharaId, nama: p.bendaharaNama }
}[peran]);

export const ProduksiDetail: React.FC<{
  awal: PengajuanProduksi;
  currentPegawai: Pegawai | null;
  namaPengguna: string;
  adminProduksi: boolean;
  pegawaiList: Pegawai[];
  katimRecords: KatimAccessRecord[];
  akses: AksesProduksi[];
  peranProduksi: PeranProduksi[];
  onKembali: () => void;
  onBerubah: () => void;
  onShowSuccess: OnShow;
}> = ({ awal, currentPegawai, namaPengguna, adminProduksi, pegawaiList, katimRecords, akses, peranProduksi, onKembali, onBerubah, onShowSuccess }) => {
  const [p, setP] = useState<PengajuanProduksi>(awal);
  const [f, setF] = useState<PengajuanProduksi>(awal);       // isian formulir (belum disimpan)
  const [pengisi, setPengisi] = useState<PengisiAcara[]>([]);
  const [setuju, setSetuju] = useState<Persetujuan[]>([]);
  const [riwayat, setRiwayat] = useState<RiwayatProduksi[]>([]);
  const [periksaList, setPeriksaList] = useState<Pemeriksaan[]>([]);
  const [ssUrl, setSsUrl] = useState<Record<string, string>>({});
  const [catatanPeriksa, setCatatanPeriksa] = useState('');
  const pdfRef = React.useRef<PdfCoretHandle>(null);
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [modalPengisi, setModalPengisi] = useState<PengisiAcara | 'baru' | null>(null);
  const [ttdModal, setTtdModal] = useState<null | { jenis: 'PENGISI1' | 'PENGISI2'; g: PengisiAcara } | { jenis: 'PEJABAT'; peran: PeranTtd }>(null);
  const [gambarSendiri, setGambarSendiri] = useState<PeranTtd | null>(null);
  const [tglBaru, setTglBaru] = useState('');

  const saya = currentPegawai?.id || null;
  const isUM = !!saya && p.umId === saya;
  const bolehUbah = (isUM || adminProduksi) && (p.status === 'DRAF' || p.status === 'DOKUMEN');
  const kotor = JSON.stringify(f) !== JSON.stringify(p);
  const peranSaya = URUTAN_TTD.filter(r => saya && pejabatDari(p, r).id === saya);
  const sudah = (r: PeranTtd) => setuju.find(s => s.peran === r);
  const pegawaiAktif = useMemo(() => pegawaiList.filter(x => x.aktif !== false).sort((a, b) => a.nama.localeCompare(b.nama, 'id')), [pegawaiList]);

  const muat = useCallback(async () => {
    const [pp, g, s, r, pm] = await Promise.all([DataProduksi.satu(p.id), DataProduksi.pengisi(p.id), DataProduksi.persetujuan(p.id), DataProduksi.riwayat(p.id), DataProduksi.pemeriksaan(p.id)]);
    if (pp) { setP(pp); setF(pp); }
    setPengisi(g); setSetuju(s); setRiwayat(r); setPeriksaList(pm);
  }, [p.id]);
  useEffect(() => { muat(); }, [muat]);

  const ubah = (k: Partial<PengajuanProduksi>) => setF(x => ({ ...x, ...k }));
  // gelar yang baru disimpan di halaman ini (sebelum daftar pegawai dimuat ulang)
  const [gelarLokal, setGelarLokal] = useState<Record<string, { depan: string; belakang: string }>>({});
  const [editGelar, setEditGelar] = useState<string | null>(null);
  const [gelarIsi, setGelarIsi] = useState({ depan: '', belakang: '' });
  const [tglSiaranBaru, setTglSiaranBaru] = useState('');
  const pilihPegawai = (id: string) => pegawaiList.find(x => x.id === id);
  const gelarDari = (g?: Pegawai) => g ? (gelarLokal[g.id] || { depan: g.gelarDepan || '', belakang: g.gelarBelakang || '' }) : { depan: '', belakang: '' };
  const namaResmi = (g?: Pegawai) => { if (!g) return ''; const gl = gelarDari(g); return namaBergelar(g.nama, gl.depan, gl.belakang); };
  const produserAkses = akses.filter(a => a.peran === 'PRODUSER' && a.status === 'AKTIF');
  const waktu = uraiWaktu(f.pukul, f.durasi);
  const simpanGelar = async (empId: string) => {
    if (!gelarIsi.depan.trim() && !gelarIsi.belakang.trim()) { setGalat('Isi gelar depan atau gelar belakang.'); return; }
    const h = await DataProduksi.ubahGelar(empId, gelarIsi.depan.trim(), gelarIsi.belakang.trim());
    if (!h.ok) { setGalat(h.pesan || 'Gagal menyimpan gelar.'); return; }
    const gl = { depan: gelarIsi.depan.trim(), belakang: gelarIsi.belakang.trim() };
    setGelarLokal(x => ({ ...x, [empId]: gl }));
    const g = pilihPegawai(empId); const nm = g ? namaBergelar(g.nama, gl.depan, gl.belakang) : '';
    const ganti: Partial<PengajuanProduksi> = {};
    if (f.produserId === empId) ganti.produserNama = nm;
    if (f.katimId === empId) ganti.katimNama = nm;
    if (f.umId === empId) ganti.umNama = nm;
    if (f.ppkId === empId) ganti.ppkNama = nm;
    if (f.bendaharaId === empId) ganti.bendaharaNama = nm;
    setEditGelar(null);
    if (Object.keys(ganti).length) { ubah(ganti); if (bolehUbah) await simpan(ganti, `Gelar ${nm} dilengkapi`); }
    onShowSuccess({ title: 'Gelar Tersimpan', message: `${nm} — dipakai otomatis di pengajuan berikutnya.`, type: 'success', badge: 'GELAR' });
  };

  const pilihJenisKatim = (j: JenisKatim | '') => {
    if (!j) { ubah({ jenisKatim: null }); return; }
    const kata = JENIS_KATIM[j].kata;
    const rec = katimRecords.find(k => k.status === 'AKTIF' && (k.tim || '').toUpperCase().includes(kata));
    const peg = rec ? pilihPegawai(rec.employeeId) : undefined;
    const ppkLama = !f.ppkJabatan || Object.values(JENIS_KATIM).some(x => x.ppk === f.ppkJabatan) || f.ppkJabatan === 'Pejabat Pembuat Komitmen';
    ubah({ jenisKatim: j, katimJabatan: JENIS_KATIM[j].jabatan, ...(ppkLama ? { ppkJabatan: JENIS_KATIM[j].ppk } : {}), katimId: rec?.employeeId || null, katimNama: namaResmi(peg) || rec?.employeeNama || null, katimNip: peg?.nip || rec?.employeeNip || null });
  };

  const simpan = async (tambahan: Partial<PengajuanProduksi> = {}, catatan = 'Data pengajuan diubah') => {
    setSibuk(true); setGalat(null);
    const gabung = { ...f, ...tambahan };
    const h = await DataProduksi.simpan(p.id, { ...gabung, siaran: siaranOtomatis(gabung) || gabung.siaran || null });
    setSibuk(false);
    if (!h.success || !h.data) { setGalat(h.message); return false; }
    setP(h.data); setF(h.data);
    if (catatan) await DataProduksi.catat(p.id, 'DIUBAH', namaPengguna, isUM ? 'UM' : 'ADMIN_PRODUKSI', catatan);
    onBerubah();
    return true;
  };

  // ------------------------------------------------------------ berkas
  type KolomBerkas = 'berkasT1' | 'berkasKak' | 'berkasSpkp' | 'berkasTreatment' | 'berkasGeotag' | 'berkasPajak' | 'berkasScreenshot' | 'berkasSimkeu' | 'berkasDukung';
  const unggah = async (kolom: KolomBerkas, files: FileList | null) => {
    if (!files || files.length === 0) return;
    setSibuk(true); setGalat(null);
    const baru: Berkas[] = [];
    for (const file of Array.from(files)) {
      if (file.size > 20 * 1024 * 1024) { setGalat(`${file.name} lebih dari 20 MB.`); continue; }
      let isi: File | Blob = file; let nama = file.name;
      // foto besar (geotag / data dukung) diperkecil supaya PDF gabungan tidak terlalu berat
      if ((kolom === 'berkasGeotag' || kolom === 'berkasDukung') && file.type.startsWith('image/') && file.size > 1.2 * 1024 * 1024) {
        try { const k = await kompresGambar(file, 1920, 0.85); isi = k; nama = (k as File).name || file.name; } catch { /* pakai asli */ }
      }
      const h = await DataProduksi.unggah(`p/${p.id}`, isi, nama);
      if (h.success && h.berkas) baru.push(h.berkas); else setGalat(h.message);
    }
    setSibuk(false);
    if (baru.length) {
      const daftar = [...(f[kolom] as Berkas[]), ...baru];
      ubah({ [kolom]: daftar } as Partial<PengajuanProduksi>);
      await simpan({ [kolom]: daftar } as Partial<PengajuanProduksi>, `Unggah: ${baru.map(b => b.nama).join(', ')}`);
    }
  };
  const hapusBerkas = async (kolom: KolomBerkas, b: Berkas) => {
    if (!window.confirm(`Hapus berkas ${b.nama}?`)) return;
    const daftar = (f[kolom] as Berkas[]).filter(x => x.path !== b.path);
    if (await simpan({ [kolom]: daftar } as Partial<PengajuanProduksi>, `Hapus berkas: ${b.nama}`)) await DataProduksi.hapusBerkas(b.path);
  };
  // Dipanggil sebagai fungsi (bukan <Komponen/>) supaya input file tidak dibuat ulang saat halaman ber-render
  // ulang — kalau dibuat ulang ketika jendela pilih-berkas terbuka, unggahan bisa hilang diam-diam.
  const daftarBerkas = ({ kolom, judul, ket, boleh = bolehUbah, terima = 'application/pdf,image/*' }: { kolom: KolomBerkas; judul: string; ket: string; boleh?: boolean; terima?: string }) => (
    <div className="border border-slate-200 rounded-xl p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div><div className="text-xs font-bold text-slate-800">{judul}</div><div className="text-[11px] text-slate-500">{ket}</div></div>
        {boleh && (
          <label className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-900 border border-blue-300 bg-white hover:bg-blue-50 rounded-lg px-3 py-1.5 cursor-pointer shrink-0">
            <Upload className="w-3.5 h-3.5" />Unggah
            <input type="file" multiple accept={terima} className="hidden" onChange={(e) => { unggah(kolom, e.target.files); e.target.value = ''; }} />
          </label>
        )}
      </div>
      {(f[kolom] as Berkas[]).length === 0 ? <div className="text-[11px] text-slate-400 italic">Belum ada berkas.</div> : (
        <ul className="space-y-1">
          {(f[kolom] as Berkas[]).map(b => (
            <li key={b.path} className="flex items-center justify-between gap-2 text-xs bg-slate-50 rounded-lg px-2 py-1.5">
              <button type="button" onClick={() => DataProduksi.bukaBerkas(b.path)} className="flex items-center gap-1.5 text-blue-900 font-semibold hover:underline cursor-pointer truncate"><FileText className="w-3.5 h-3.5 shrink-0" /><span className="truncate">{b.nama}</span></button>
              <span className="flex items-center gap-2 shrink-0 text-slate-400">{Math.max(1, Math.round(b.ukuran / 1024))} KB
                {boleh && <button type="button" onClick={() => hapusBerkas(kolom, b)} className="text-rose-600 cursor-pointer" aria-label="Hapus"><Trash2 className="w-3.5 h-3.5" /></button>}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  // ------------------------------------------------------------ status
  const kurang = kekuranganT1(f);
  // ---- Tahap D: cek bentrok dengan bezetting
  const [bez, setBez] = useState<HasilCek | null>(null);
  const [bezSibuk, setBezSibuk] = useState(false);
  const bezHidup = (p.status === 'DRAF' || p.status === 'DOKUMEN') && (isUM || adminProduksi);
  const jalankanCek = React.useCallback(async () => {
    if (!f.tanggalProduksi.length) { setBez(null); return null; }
    setBezSibuk(true);
    const h = await cekBezetting(f, pengisi);
    setBez(h); setBezSibuk(false);
    return h;
  }, [f, pengisi]);
  const kunciCek = `${f.tanggalProduksi.join(',')}|${f.pukul}|${f.durasi}|${f.lokasiJenis}|${f.lokasi}|${f.acara}|${f.produserNama}|${pengisi.map(g => g.nama).join(',')}`;
  useEffect(() => {
    if (!bezHidup) return;
    const t = setTimeout(() => { jalankanCek(); }, 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kunciCek, bezHidup]);
  const bezTampil = bezHidup ? bez : (f.cekBezetting || null);

  const lanjutDokumen = async () => {
    if (kotor && !(await simpan({}, ''))) return;
    if (kurang.length) { setGalat('Lengkapi dulu: ' + kurang.join(', ') + '.'); return; }
    const hb = await jalankanCek();
    const nb = jumlahPeringatan(hb);
    if (nb && !window.confirm(`Ada ${nb} peringatan bentrok dengan bezetting. Tetap lanjut ke tahap Dokumen?`)) return;
    if (await simpan({ status: 'DOKUMEN', cekBezetting: hb }, '')) {
      await DataProduksi.catat(p.id, 'LANJUT_DOKUMEN', namaPengguna, 'UM', 'Masuk tahap Dokumen & Tanda Tangan');
      onShowSuccess({ title: 'Lanjut ke Tahap Dokumen', message: 'Tambahkan pengisi acara, lalu kumpulkan tanda tangan.', type: 'success', badge: 'PRODUKSI' });
      muat();
    }
  };
  const ttdLengkap = URUTAN_TTD.every(r => sudah(r)) && pengisi.length > 0 && pengisi.every(g => g.ttd1 && g.ttd2);
  const siapSimkeu = async () => {
    if (!f.berkasGeotag.length) { setGalat('Unggah dulu foto dokumentasi kegiatan (geotag) di bagian Laporan Hasil.'); return; }
    const hb = await jalankanCek();
    if (await simpan({ status: 'SIAP_SIMKEU', cekBezetting: hb }, '')) {
      await DataProduksi.catat(p.id, 'SIAP_SIMKEU', namaPengguna, 'UM', 'Dokumen lengkap, siap diunggah ke SIMKEU');
      onShowSuccess({ title: 'Siap Diunggah ke SIMKEU', message: 'Unduh PDF lengkap, lalu unggah ke SIMKEU.', type: 'success', badge: 'PRODUKSI' });
      muat();
    }
  };
  const bukaRevisi = async () => {
    if (!window.confirm('Buka kembali untuk revisi? Status kembali ke tahap Dokumen & Tanda Tangan.')) return;
    if (await simpan({ status: 'DOKUMEN' }, '')) { await DataProduksi.catat(p.id, 'DIBUKA_REVISI', namaPengguna, 'UM', 'Dibuka kembali untuk revisi'); muat(); }
  };
  const batalkan = async () => {
    const alasan = window.prompt('Alasan pembatalan produksi:');
    if (!alasan || !alasan.trim()) return;
    if (await simpan({ status: 'DIBATALKAN', alasanBatal: alasan.trim() }, '')) {
      await DataProduksi.catat(p.id, 'DIBATALKAN', namaPengguna, isUM ? 'UM' : 'ADMIN_PRODUKSI', alasan.trim());
      muat();
    }
  };

  // ------------------------------------------------------------ pengisi & TTE
  const hapusPengisi = async (g: PengisiAcara) => {
    if (!window.confirm(`Hapus ${g.nama} dari daftar pengisi acara?`)) return;
    const h = await DataProduksi.hapusPengisi(g.id);
    if (!h.success) { setGalat(h.message); return; }
    await DataProduksi.catat(p.id, 'PENGISI_DIHAPUS', namaPengguna, 'UM', g.nama); muat();
  };
  const kirimTtdPengisi = async (jenis: 'PENGISI1' | 'PENGISI2', g: PengisiAcara, ttd: string) => {
    const kini = new Date().toISOString();
    const h = await DataProduksi.simpanPengisi(jenis === 'PENGISI1' ? { ...g, ttd1: ttd, ttd1At: kini } : { ...g, ttd2: ttd, ttd2At: kini });
    if (!h.success) return { ok: false, pesan: h.message };
    await DataProduksi.catat(p.id, jenis === 'PENGISI1' ? 'TTE_PENGISI_1' : 'TTE_PENGISI_2', g.nama, 'PENGISI', jenis === 'PENGISI1' ? 'Surat Penunjukan & Berita Acara' : 'Kuitansi');
    setTtdModal(null); muat();
    return { ok: true };
  };
  const kirimTtdTablet = async (peran: PeranTtd, ttd: string, password?: string) => {
    const h = await DataProduksi.setujuTablet(p.id, peran, password || '', ttd);
    if (h.ok) { setTtdModal(null); muat(); onBerubah(); onShowSuccess({ title: 'Persetujuan Tersimpan', message: `${LABEL_TTD[peran]} sudah menyetujui.`, type: 'approval', badge: 'TTE' }); }
    return h;
  };
  const setujuiSendiri = async (peran: PeranTtd, ttd?: string) => {
    setSibuk(true); setGalat(null);
    const h = await DataProduksi.setujuAkun(p.id, peran, ttd || null);
    setSibuk(false);
    if (!h.ok) {
      if (h.pesan === 'BELUM_ADA_TTD') { setGambarSendiri(peran); return; }
      setGalat(h.pesan || 'Gagal.'); return;
    }
    setGambarSendiri(null); muat(); onBerubah();
    onShowSuccess({ title: 'Disetujui', message: `Anda menyetujui sebagai ${LABEL_TTD[peran]}.`, type: 'approval', badge: 'TTE' });
  };
  const ulangiTtd = async (peran: PeranTtd) => {
    if (!window.confirm(`Hapus persetujuan ${LABEL_TTD[peran]} agar tanda tangan diulang?`)) return;
    const h = await DataProduksi.batalSetuju(p.id, peran);
    if (!h.ok) setGalat(h.pesan || 'Gagal.'); else muat();
  };

  // ------------------------------------------------------------ biaya tambahan
  // RAB rencana (T1) & realisasi (T3) — template baku dipakai bila belum diisi
  const rabAwal = useMemo(() => templateRab(), [p.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const rabTampil: BarisRab[] = f.rab.length ? f.rab : rabAwal;
  const realTampil: BarisRab[] = f.biaya.length ? f.biaya : rabTampil;
  const salinDariRab = () => { if (!f.biaya.length || window.confirm('Ganti isi Realisasi dengan salinan RAB?')) ubah({ biaya: rabTampil.map(r => ({ ...r, id: r.id + 'x' + Date.now().toString(36).slice(-3) })) }); };
  const selisih = selisihHonor({ ...f, biaya: realTampil }, pengisi);

  // ------------------------------------------------------------ PDF
  const unduh = async (denganLampiran: boolean) => {
    setSibuk(true); setGalat(null);
    try {
      const [{ buatPdfProduksi }, { ambilFontSurat, ambilLogoKop, unduhPdf }] = await Promise.all([import('../../lib/produksiPdf'), import('../../lib/cutiPdf')]);
      const [fonts, logo] = await Promise.all([ambilFontSurat(), ambilLogoKop()]);
      const h = await buatPdfProduksi({ p, pengisi, persetujuan: setuju, fonts, logoBytes: logo, denganLampiran, draf: !ttdLengkap });
      unduhPdf(h.bytes, `${p.nomor}_${p.acara.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 40)}${denganLampiran ? '_SIMKEU' : '_dokumen'}.pdf`);
      if (h.peringatan.length) setGalat(h.peringatan.join(' '));
      await DataProduksi.catat(p.id, 'PDF_DIUNDUH', namaPengguna, isUM ? 'UM' : 'PENGGUNA', denganLampiran ? 'PDF lengkap untuk SIMKEU' : 'PDF dokumen');
    } catch (e) { setGalat('Gagal membuat PDF: ' + (e as Error).message); }
    setSibuk(false);
  };

  const bendAkses = akses.find(a => a.peran === 'BENDAHARA' && a.status === 'AKTIF');
  const isiBendahara = () => {
    const bd = bendAkses ? pilihPegawai(bendAkses.employeeId) : undefined;
    ubah({ bendaharaId: bendAkses?.employeeId || null, bendaharaNama: namaResmi(bd) || bendAkses?.employeeNama || null, bendaharaNip: bd?.nip || bendAkses?.employeeNip || null });
  };
  // PPK-Program (penanda tangan RAB, Kuitansi & Realisasi): pejabat PPK, Ketua Tim, atau pegawai lain
  const katimAktif = katimRecords.filter(k => k.status === 'AKTIF');
  const ppkAkses = akses.filter(a => a.peran === 'PPK' && a.status === 'AKTIF');
  const pilihPpkProgram = (empId: string) => {
    const rec = katimAktif.find(k => k.employeeId === empId);
    const g = pilihPegawai(empId);
    ubah({ ppkId: empId || null, ppkNama: namaResmi(g) || rec?.employeeNama || null, ppkNip: g?.nip || rec?.employeeNip || null,
      ppkJabatan: f.ppkJabatan && f.ppkJabatan !== 'Pejabat Pembuat Komitmen' ? f.ppkJabatan : (f.jenisKatim ? JENIS_KATIM[f.jenisKatim].ppk : 'PPK-Program') });
    try { if (empId) localStorage.setItem('siap_ppk_program', empId); } catch { /* abaikan */ }
  };

  const URUT = ['DRAF', 'DOKUMEN', 'SIAP_SIMKEU', 'KEMBALI_T6', 'VERIFIKASI', 'CEK_BENDAHARA', 'INPUT_SAKTI', 'CEK_PPK', 'PEMBAYARAN', 'SELESAI'];
  const pos = URUT.indexOf(p.status);
  const langkah = [
    { k: 'T1–T2', judul: 'Perencanaan', selesai: pos >= 1, kini: p.status === 'DRAF' },
    { k: 'T3–T4', judul: 'Dokumen, TTE & PDF', selesai: pos >= 2, kini: p.status === 'DOKUMEN' },
    { k: 'T5–T6', judul: 'SIMKEU & gabung berkas', selesai: pos >= 4, kini: p.status === 'SIAP_SIMKEU' || p.status === 'KEMBALI_T6' },
    { k: 'T7', judul: 'Verifikator', selesai: pos >= 5, kini: p.status === 'VERIFIKASI' },
    { k: 'T8', judul: 'Cek Bendahara', selesai: pos >= 6, kini: p.status === 'CEK_BENDAHARA' },
    { k: 'T9', judul: 'Input SAKTI', selesai: pos >= 7, kini: p.status === 'INPUT_SAKTI' },
    { k: 'T10', judul: 'Cek PPK', selesai: pos >= 8, kini: p.status === 'CEK_PPK' },
    { k: 'T11', judul: 'Pembayaran', selesai: pos >= 9, kini: p.status === 'PEMBAYARAN' },
    { k: 'T12', judul: 'Arsip Drive', selesai: !!p.arsipUrl, kini: p.status === 'SELESAI' && !p.arsipUrl }
  ];
  const bolehSakti = p.status === 'INPUT_SAKTI' && (peranProduksi.includes('OPERATOR_SAKTI') || adminProduksi);
  const bolehBayar = p.status === 'PEMBAYARAN' && (peranProduksi.includes('BENDAHARA') || adminProduksi);
  const bolehArsip = p.status === 'SELESAI' && (isUM || adminProduksi || peranProduksi.includes('BENDAHARA'));
  const tahapSimkeu = p.status === 'SIAP_SIMKEU' || p.status === 'KEMBALI_T6';
  const bolehSimkeu = (isUM || adminProduksi) && tahapSimkeu;
  const jumlahCeklis = LANGKAH_SIMKEU.filter(l => f.simkeuCeklis[l.k]).length;
  const siapKirim = jumlahCeklis === 7 && f.berkasScreenshot.length > 0 && f.berkasSimkeu.length > 0;
  const terkini = berkasTerkini(p, periksaList);
  const tahapPeriksa: 'VERIFIKATOR' | 'BENDAHARA' | 'PPK' | null =
    p.status === 'VERIFIKASI' && peranProduksi.includes('VERIFIKATOR') ? 'VERIFIKATOR'
      : p.status === 'CEK_BENDAHARA' && peranProduksi.includes('BENDAHARA') ? 'BENDAHARA'
        : p.status === 'CEK_PPK' && peranProduksi.includes('PPK') ? 'PPK' : null;
  const NAMA_TAHAP: Record<string, string> = { VERIFIKATOR: 'Verifikator', BENDAHARA: 'Bendahara', PPK: 'PPK' };
  const tolakTerakhir = periksaList[0]?.keputusan === 'TOLAK' && ['KEMBALI_T6', 'DOKUMEN', 'INPUT_SAKTI'].includes(p.status) ? periksaList[0] : null;
  const [saktiNomor, setSaktiNomor] = useState('');
  const [saktiCatatan, setSaktiCatatan] = useState('');
  const [bayarList, setBayarList] = useState<Berkas[]>([]);
  const [bayarCatatan, setBayarCatatan] = useState('');
  useEffect(() => { setBayarList(p.berkasBayar || []); setBayarCatatan(p.bayarCatatan || ''); }, [p.berkasBayar, p.bayarCatatan]);

  const kirimSakti = async () => {
    if (!saktiNomor.trim()) { setGalat('Isi nomor pembayaran / nomor upload SAKTI.'); return; }
    if (!window.confirm(`Simpan nomor SAKTI "${saktiNomor.trim()}" dan teruskan ke PPK?`)) return;
    setSibuk(true); setGalat(null);
    const h = await DataProduksi.sakti(p.id, saktiNomor.trim(), saktiCatatan.trim());
    setSibuk(false);
    if (!h.ok) { setGalat(h.pesan || 'Gagal.'); return; }
    setSaktiNomor(''); setSaktiCatatan('');
    onShowSuccess({ title: 'Input SAKTI Tersimpan', message: 'Diteruskan ke PPK untuk diperiksa.', type: 'success', badge: 'SAKTI' });
    muat(); onBerubah();
  };

  const unggahBayar = async (files: FileList | null) => {
    if (!files?.length) return;
    setSibuk(true); setGalat(null);
    const baru = [...bayarList];
    for (const file of Array.from(files)) {
      if (file.size > 20 * 1024 * 1024) { setGalat(`${file.name} lebih dari 20 MB.`); continue; }
      let isi: File | Blob = file; let nama = file.name;
      if (file.type.startsWith('image/')) { const k = await kompresGambar(file, 1600, 0.8); isi = k; nama = (k as File).name || file.name; }
      const up = await DataProduksi.unggah(`p/${p.id}/bayar`, isi, nama);
      if (!up.success || !up.berkas) { setGalat(up.message); continue; }
      baru.push({ ...up.berkas, dibuat: new Date().toISOString() });
    }
    const h = await DataProduksi.bayar(p.id, baru, bayarCatatan, false, bkuNomor.trim());
    setSibuk(false);
    if (!h.ok) { setGalat(h.pesan || 'Gagal menyimpan bukti.'); return; }
    setBayarList(baru);
  };
  const hapusBayar = async (b: Berkas) => {
    if (!window.confirm(`Hapus ${b.nama}?`)) return;
    const baru = bayarList.filter(x => x.path !== b.path);
    const h = await DataProduksi.bayar(p.id, baru, bayarCatatan, false, bkuNomor.trim());
    if (!h.ok) { setGalat(h.pesan || 'Gagal.'); return; }
    await DataProduksi.hapusBerkas(b.path); setBayarList(baru);
  };

  const arsipkan = async (otomatis = false) => {
    setSibuk(true); setGalat(null);
    try {
      const [{ buatPdfArsip }, { ambilLogoKop }] = await Promise.all([import('../../lib/produksiPdf'), import('../../lib/cutiPdf')]);
      const pp = (await DataProduksi.satu(p.id)) || p;
      const [logo, pm] = await Promise.all([ambilLogoKop(), DataProduksi.pemeriksaan(p.id)]);
      const h = await buatPdfArsip({ p: { ...pp, berkasGabungan: berkasTerkini(pp, pm) }, pengisi, pemeriksaan: pm, logoBytes: logo });
      const nama = `${pp.nomor}_${pp.acara}`.replace(/[^a-zA-Z0-9 ._-]+/g, '').replace(/\s+/g, '_').slice(0, 90) + '.pdf';
      const k = await DataProduksi.kirimKeDrive(pp, h.bytes, nama);
      setSibuk(false);
      if (!k.ok) {
        setGalat((otomatis ? 'Pembayaran tersimpan, tetapi arsip ke Drive gagal: ' : '') + (k.pesan || 'Gagal.') + ' Coba lagi dengan tombol "Simpan ke Google Drive".');
        muat(); return;
      }
      if (h.peringatan.length) setGalat(h.peringatan.join(' '));
      onShowSuccess({ title: 'Tersimpan di Google Drive', message: 'PDF arsip produksi sudah masuk folder arsip.', type: 'success', badge: 'ARSIP' });
      muat(); onBerubah();
    } catch (e) { setSibuk(false); setGalat('Gagal membuat arsip: ' + (e as Error).message); }
  };
  const unduhArsip = async () => {
    setSibuk(true);
    try {
      const [{ buatPdfArsip }, { ambilLogoKop, unduhPdf }] = await Promise.all([import('../../lib/produksiPdf'), import('../../lib/cutiPdf')]);
      const [logo, pm] = await Promise.all([ambilLogoKop(), DataProduksi.pemeriksaan(p.id)]);
      const h = await buatPdfArsip({ p: { ...p, berkasGabungan: berkasTerkini(p, pm) }, pengisi, pemeriksaan: pm, logoBytes: logo });
      unduhPdf(h.bytes, `${p.nomor}_arsip.pdf`);
    } catch (e) { setGalat('Gagal membuat PDF: ' + (e as Error).message); }
    setSibuk(false);
  };

  const [bkuNomor, setBkuNomor] = useState('');
  useEffect(() => { setBkuNomor(p.bkuNomor || ''); }, [p.bkuNomor]);
  const bolehPajak = p.status === 'SELESAI' && p.berkasPajak.length > 0 && (peranProduksi.includes('OPERATOR_PAJAK') || adminProduksi);
  const tandaiPajak = async (batal: boolean) => {
    if (!window.confirm(batal ? 'Batalkan tanda "sudah diproses"?' : 'Tandai pajak pengajuan ini sudah diproses?')) return;
    setSibuk(true); setGalat(null);
    const h = await DataProduksi.pajakSelesai(p.id, batal);
    setSibuk(false);
    if (!h.ok) { setGalat(h.pesan || 'Gagal.'); return; }
    onShowSuccess({ title: batal ? 'Tanda Dibatalkan' : 'Pajak Sudah Diproses', message: p.nomor, type: 'success', badge: 'PAJAK' });
    muat(); onBerubah();
  };

  const selesaiBayar = async () => {
    if (!bayarList.length) { setGalat('Unggah minimal 1 bukti pembayaran.'); return; }
    if (!bkuNomor.trim()) { setGalat('Nomor BKU wajib diisi.'); return; }
    if (!window.confirm(`Tandai pembayaran selesai (BKU ${bkuNomor.trim()})? Setelah ini data tidak bisa diubah dan arsip dikirim ke Google Drive${p.berkasPajak.length ? ' serta Operator Pajak' : ''}.`)) return;
    setSibuk(true); setGalat(null);
    const h = await DataProduksi.bayar(p.id, bayarList, bayarCatatan, true, bkuNomor.trim());
    setSibuk(false);
    if (!h.ok) { setGalat(h.pesan || 'Gagal.'); return; }
    onShowSuccess({ title: 'Produksi Selesai', message: 'Pembayaran tercatat. Mengirim arsip ke Google Drive…', type: 'approval', badge: 'SELESAI' });
    onBerubah();
    await arsipkan(true);
  };

  // screenshot SIMKEU (ditampilkan paling atas untuk pemeriksa)
  useEffect(() => {
    let batal = false;
    (async () => {
      const m: Record<string, string> = {};
      for (const b of p.berkasScreenshot) if (!/pdf/i.test(b.tipe)) { const u = await DataProduksi.urlBerkas(b.path); if (u) m[b.path] = u; }
      if (!batal) setSsUrl(m);
    })();
    return () => { batal = true; };
  }, [p.berkasScreenshot]);

  const centang = async (k: string) => {
    const baru = { ...f.simkeuCeklis };
    if (baru[k]) delete baru[k]; else baru[k] = new Date().toISOString();
    ubah({ simkeuCeklis: baru });
    await simpan({ simkeuCeklis: baru }, `Ceklis SIMKEU ${k} ${baru[k] ? 'dicentang' : 'dibatalkan'}`);
  };

  const kirimVerifikator = async () => {
    if (!siapKirim) return;
    if (!window.confirm('Gabungkan semua berkas menjadi 1 PDF dan kirim ke Verifikator?')) return;
    setSibuk(true); setGalat(null);
    try {
      const [{ buatBerkasGabungan }, { ambilFontSurat, ambilLogoKop }] = await Promise.all([import('../../lib/produksiPdf'), import('../../lib/cutiPdf')]);
      const [fonts, logo] = await Promise.all([ambilFontSurat(), ambilLogoKop()]);
      const h = await buatBerkasGabungan({ p: f, pengisi, persetujuan: setuju, fonts, logoBytes: logo });
      const nama = `${p.nomor}_berkas_gabungan.pdf`;
      const up = await DataProduksi.unggah(`p/${p.id}`, new Blob([h.bytes as BlobPart], { type: 'application/pdf' }), nama);
      if (!up.success || !up.berkas) { setGalat(up.message); setSibuk(false); return; }
      const berkas = { ...up.berkas, tipe: 'application/pdf', dibuat: new Date().toISOString() };
      setSibuk(false);
      if (await simpan({ berkasGabungan: berkas, status: 'VERIFIKASI' }, '')) {
        await DataProduksi.catat(p.id, 'DIKIRIM_VERIFIKATOR', namaPengguna, 'UM', `Berkas gabungan ${Math.round(h.bytes.length / 1024)} KB`);
        if (h.peringatan.length) setGalat(h.peringatan.join(' '));
        onShowSuccess({ title: 'Terkirim ke Verifikator', message: 'Berkas gabungan sudah dibuat dan menunggu pemeriksaan.', type: 'success', badge: 'PRODUKSI' });
        muat();
      }
    } catch (e) { setGalat('Gagal menggabungkan berkas: ' + (e as Error).message); setSibuk(false); }
  };

  const putuskan = async (keputusan: 'ACC' | 'TOLAK', tujuan: 'T9' | 'T6' | 'T3' | null) => {
    const teks = keputusan === 'ACC' ? 'ACC berkas ini?' : tujuan === 'T9' ? 'Kembalikan ke Operator SAKTI (T9)?' : `Kembalikan ke UM di ${tujuan} (${tujuan === 'T6' ? 'salah di berkas' : 'salah di dokumen'})?`;
    if (!window.confirm(teks)) return;
    setSibuk(true); setGalat(null);
    let coretan: string | null = null;
    try {
      const bytes = await pdfRef.current?.buatPdfCoretan();
      if (bytes) {
        const up = await DataProduksi.unggah(`p/${p.id}/coretan`, new Blob([bytes as BlobPart], { type: 'application/pdf' }), `coretan_${tahapPeriksa?.toLowerCase()}.pdf`);
        if (!up.success || !up.berkas) { setGalat('Coretan gagal diunggah: ' + up.message); setSibuk(false); return; }
        coretan = up.berkas.path;
      }
    } catch (e) { setGalat('Gagal menyimpan coretan: ' + (e as Error).message); setSibuk(false); return; }
    const h = await DataProduksi.periksa(p.id, keputusan, tujuan, catatanPeriksa.trim(), coretan);
    setSibuk(false);
    if (!h.ok) { setGalat(h.pesan || 'Gagal.'); return; }
    setCatatanPeriksa('');
    onShowSuccess({ title: keputusan === 'ACC' ? 'Berkas di-ACC' : 'Berkas Dikembalikan', message: keputusan === 'ACC' ? (tahapPeriksa === 'VERIFIKATOR' ? 'Diteruskan ke Bendahara.' : tahapPeriksa === 'BENDAHARA' ? 'Menunggu Input SAKTI.' : 'Diteruskan ke Bendahara untuk pembayaran.') : tujuan === 'T9' ? 'Dikembalikan ke Operator SAKTI.' : `Dikembalikan ke UM (${tujuan}).`, type: keputusan === 'ACC' ? 'approval' : 'info', badge: tahapPeriksa || 'PERIKSA' });
    muat(); onBerubah();
  };

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Kepala */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <button onClick={onKembali} className="inline-flex items-center gap-1 text-xs font-bold text-blue-900 hover:underline cursor-pointer"><ArrowLeft className="w-3.5 h-3.5" />Kembali ke daftar</button>
          <h2 className="text-xl font-extrabold text-slate-900">{p.acara || '(Mata acara belum diisi)'}</h2>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-mono font-bold text-slate-600">{p.nomor}</span>
            <span className={`font-bold border rounded-full px-2.5 py-0.5 ${WARNA_STATUS[p.status]}`}>{LABEL_STATUS[p.status]}</span>
            <span className="text-slate-500">UM: {p.umNama || '-'}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => unduh(false)} disabled={sibuk || pengisi.length === 0} className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-900 border border-blue-300 bg-white hover:bg-blue-50 rounded-xl px-3 py-2 cursor-pointer disabled:opacity-40"><Download className="w-3.5 h-3.5" />Pratinjau dokumen</button>
          {(isUM || adminProduksi) && ['DRAF', 'DOKUMEN', 'KEMBALI_T6'].includes(p.status) && (
            <button onClick={batalkan} disabled={sibuk} className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-700 border border-rose-300 bg-white hover:bg-rose-50 rounded-xl px-3 py-2 cursor-pointer"><Ban className="w-3.5 h-3.5" />Batalkan produksi</button>
          )}
        </div>
      </div>

      {p.status === 'DIBATALKAN' && <div className="text-sm bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-3"><b>Dibatalkan.</b> Alasan: {p.alasanBatal || '-'}</div>}

      {/* Langkah */}
      <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2">
        {langkah.map(l => (
          <div key={l.k} className={`rounded-xl border px-3 py-2 text-xs ${l.selesai ? 'bg-emerald-50 border-emerald-300 text-emerald-900' : l.kini ? 'bg-amber-50 border-amber-300 text-amber-900 ring-2 ring-amber-200' : 'bg-white border-slate-200 text-slate-600'}`}>
            <div className="font-black flex items-center gap-1">{l.selesai ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Circle className="w-3.5 h-3.5" />}{l.k}</div>
            <div className="font-semibold">{l.judul}</div>
          </div>
        ))}
      </div>

      {tolakTerakhir && (
        <div className="text-sm bg-orange-50 border border-orange-300 text-orange-900 rounded-xl p-3 space-y-1">
          <div className="font-bold flex items-center gap-1.5"><CornerUpLeft className="w-4 h-4" />Dikembalikan oleh {NAMA_TAHAP[tolakTerakhir.tahap]} ({tolakTerakhir.nama || '-'}) ke {tolakTerakhir.tujuan === 'T9' ? 'T9 — perbaiki input SAKTI' : tolakTerakhir.tujuan === 'T6' ? 'T6 — perbaiki berkas' : 'T3 — perbaiki dokumen, lalu ulangi proses SIMKEU'}</div>
          {tolakTerakhir.catatan && <div>Catatan: {tolakTerakhir.catatan}</div>}
          {tolakTerakhir.coretanPath && <button onClick={() => DataProduksi.bukaBerkas(tolakTerakhir.coretanPath!)} className="text-xs font-bold underline cursor-pointer">Lihat PDF coretan</button>}
        </div>
      )}

      {galat && <div className="text-xs font-semibold bg-rose-50 border border-rose-200 text-rose-700 rounded-xl p-3 flex gap-2"><AlertTriangle className="w-4 h-4 shrink-0" />{galat}</div>}

      {/* ======================== T1–T2 */}
      <section className={kartu}>
        <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2"><ClipboardList className="w-4 h-4 text-blue-800" />T1–T2 · Perencanaan Produksi</h3>
        <div className="grid sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2"><label className="block text-xs font-bold text-slate-700 mb-1">Mata acara *</label><input disabled={!bolehUbah} value={f.acara} onChange={(e) => ubah({ acara: e.target.value })} className={inputCls} placeholder="mis. Dialog Zona Tani Studio" /></div>
          <div><label className="block text-xs font-bold text-slate-700 mb-1">Jumlah paket</label><input disabled={!bolehUbah} type="number" min={1} value={f.jumlahPaket} onChange={(e) => ubah({ jumlahPaket: Math.max(1, parseInt(e.target.value || '1', 10)) })} className={inputCls} /></div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-bold text-slate-700 mb-1">Jenis produksi *</label>
            <div className="flex flex-wrap gap-2">
              {([['LIVE', 'Live', 'tanggal siaran = tanggal produksi'], ['REKAMAN', 'Rekaman', 'tanggal siaran bisa berbeda']] as [JenisProduksi, string, string][]).map(([k, l, ket]) => (
                <button key={k} type="button" disabled={!bolehUbah} onClick={() => ubah({ jenisProduksi: k })}
                  className={`text-left rounded-xl border px-3 py-2 text-xs cursor-pointer disabled:cursor-default ${f.jenisProduksi === k ? 'border-blue-600 bg-blue-50 text-blue-900 ring-2 ring-blue-100' : 'border-slate-300 bg-white text-slate-700'}`}>
                  <div className="font-extrabold">{l}</div><div className="text-[10px] text-slate-500">{ket}</div>
                </button>
              ))}
            </div>
          </div>
          <div><label className="block text-xs font-bold text-slate-700 mb-1">Nomor Nota Dinas *</label><input disabled={!bolehUbah} value={f.nodinNomor || ''} onChange={(e) => ubah({ nodinNomor: e.target.value })} className={inputCls} /></div>
          <div><label className="block text-xs font-bold text-slate-700 mb-1">Tanggal Nota Dinas</label><input disabled={!bolehUbah} type="date" value={f.nodinTanggal || ''} onChange={(e) => ubah({ nodinTanggal: e.target.value })} className={inputCls} /></div>
          <div><label className="block text-xs font-bold text-slate-700 mb-1">Kode pembeda (opsional)</label><input disabled={!bolehUbah} value={f.kodePembeda || ''} onChange={(e) => ubah({ kodePembeda: e.target.value })} className={inputCls} placeholder="mis. ZT-01" /></div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-bold text-slate-700 mb-1">Tanggal produksi * (boleh lebih dari satu)</label>
            <div className="flex flex-wrap items-center gap-2">
              {f.tanggalProduksi.map(t => (
                <span key={t} className="inline-flex items-center gap-1 text-xs font-bold bg-blue-50 border border-blue-200 text-blue-900 rounded-full px-2.5 py-1">{tglPanjang(t, true)}
                  {bolehUbah && <button type="button" onClick={() => ubah({ tanggalProduksi: f.tanggalProduksi.filter(x => x !== t) })} className="text-blue-700 cursor-pointer" aria-label="Hapus tanggal">×</button>}</span>
              ))}
              {bolehUbah && (
                <input type="date" aria-label="Pilih tanggal produksi" value={tglBaru}
                  onChange={(e) => { const v = e.target.value; setTglBaru(v); if (tanggalSah(v)) { if (!f.tanggalProduksi.includes(v)) ubah({ tanggalProduksi: [...f.tanggalProduksi, v].sort() }); setTglBaru(''); } }}
                  className="bg-slate-50 border border-slate-300 rounded-xl px-2 py-1.5 text-xs" />
              )}
              {bolehUbah && <span className="text-[10px] text-slate-500">Pilih tanggal → langsung tercatat. Produksi lebih dari 1 hari? pilih tanggal berikutnya lagi.</span>}
            </div>
          </div>
          <div><label className="block text-xs font-bold text-slate-700 mb-1">Jam mulai *</label>
            <select disabled={!bolehUbah} value={waktu.mulai} onChange={(e) => ubah({ pukul: susunPukul(e.target.value, waktu.menit) })} className={inputCls}>
              <option value="">— pilih jam —</option>
              {PILIHAN_JAM.map(j => <option key={j} value={j}>{j} WIB</option>)}
            </select></div>
          <div><label className="block text-xs font-bold text-slate-700 mb-1">Durasi *</label>
            <select disabled={!bolehUbah} value={waktu.menit || ''} onChange={(e) => { const m = Number(e.target.value); ubah({ durasi: m ? `${m} Menit` : '', pukul: susunPukul(waktu.mulai, m) }); }} className={inputCls}>
              <option value="">— pilih durasi —</option>
              {[...new Set([...PILIHAN_DURASI, ...(waktu.menit ? [waktu.menit] : [])])].sort((a, b) => a - b).map(m => <option key={m} value={m}>{teksDurasi(m)}</option>)}
            </select></div>
          <div><label className="block text-xs font-bold text-slate-700 mb-1">Pukul (otomatis)</label>
            <div className="bg-slate-100 border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-slate-800">{f.pukul || '—'}</div></div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-bold text-slate-700 mb-1">Tanggal siaran {f.jenisProduksi === 'LIVE' ? '(Live: sama dengan tanggal produksi)' : '* (Rekaman — biasanya 1 tanggal, boleh lebih)'}</label>
            {f.jenisProduksi === 'LIVE' ? (
              <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">{f.tanggalProduksi.length ? siaranOtomatis(f) : 'Isi tanggal produksi dulu.'}</div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                {f.tanggalSiaran.map(t => (
                  <span key={t} className="inline-flex items-center gap-1 text-xs font-bold bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-full px-2.5 py-1">{tglPanjang(t, true)}
                    {bolehUbah && <button type="button" onClick={() => ubah({ tanggalSiaran: f.tanggalSiaran.filter(x => x !== t) })} className="text-emerald-700 cursor-pointer" aria-label="Hapus tanggal siaran">×</button>}</span>
                ))}
                {bolehUbah && (
                  <input type="date" aria-label="Tanggal siaran baru" value={tglSiaranBaru}
                    onChange={(e) => { const v = e.target.value; setTglSiaranBaru(v); if (tanggalSah(v)) { if (!f.tanggalSiaran.includes(v)) ubah({ tanggalSiaran: [...f.tanggalSiaran, v].sort() }); setTglSiaranBaru(''); } }}
                    className="bg-slate-50 border border-slate-300 rounded-xl px-2 py-1.5 text-xs" />
                )}
                {bolehUbah && <span className="text-[10px] text-slate-500">Pilih tanggal → langsung tercatat.</span>}
              </div>
            )}
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">T2 · Lokasi produksi *</label>
            <select disabled={!bolehUbah} value={f.lokasiJenis} onChange={(e) => ubah({ lokasiJenis: e.target.value as 'STUDIO' | 'LUAR', lokasi: e.target.value === 'STUDIO' && !f.lokasi ? 'Studio TVRI Sumsel' : f.lokasi })} className={inputCls}>
              <option value="STUDIO">Dalam studio</option><option value="LUAR">Luar studio</option>
            </select>
          </div>
          <div className="sm:col-span-2"><label className="block text-xs font-bold text-slate-700 mb-1">Keterangan lokasi *</label><input disabled={!bolehUbah} list={f.lokasiJenis === 'STUDIO' ? 'daftar-studio' : undefined} value={f.lokasi || ''} onChange={(e) => ubah({ lokasi: e.target.value })} className={inputCls} placeholder={f.lokasiJenis === 'STUDIO' ? 'Big Studio / Mini Studio / Studio Atas' : 'mis. Kantor Gubernur Sumsel'} />
            <datalist id="daftar-studio">{PILIHAN_STUDIO.map(x => <option key={x} value={x} />)}</datalist></div>
          <div><label className="block text-xs font-bold text-slate-700 mb-1">Kode MAK</label><input disabled={!bolehUbah} value={f.kodeMak || ''} onChange={(e) => ubah({ kodeMak: e.target.value })} className={inputCls} /></div>
          <div><label className="block text-xs font-bold text-slate-700 mb-1">Tanggal Surat Penunjukan</label><input disabled={!bolehUbah} type="date" value={f.tanggalSurat || ''} onChange={(e) => ubah({ tanggalSurat: e.target.value })} className={inputCls} /></div>
        </div>

        {(f.tanggalProduksi.length > 0 && (bezHidup || bezTampil)) && (
          <PanelBezetting h={bezTampil} sibuk={bezSibuk} hidup={bezHidup} onCek={jalankanCek} />
        )}

        <div className="grid sm:grid-cols-2 gap-3 border-t border-slate-100 pt-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Produser *</label>
            <select disabled={!bolehUbah} value={f.produserId || ''} onChange={(e) => { const g = pilihPegawai(e.target.value); ubah({ produserId: g?.id || null, produserNama: namaResmi(g) || null, produserNip: g?.nip || null }); }} className={inputCls}>
              <option value="">— pilih produser —</option>
              {produserAkses.map(a => <option key={a.employeeId} value={a.employeeId}>{namaResmi(pilihPegawai(a.employeeId)) || a.employeeNama}</option>)}
              {f.produserId && !produserAkses.some(a => a.employeeId === f.produserId) && <option value={f.produserId}>{f.produserNama} (belum diberi peran Produser)</option>}
            </select>
            {produserAkses.length === 0 && <p className="text-[10px] text-rose-600 mt-0.5">Belum ada Produser. Admin Produksi memberi peran <b>Produser</b> di Kelola Produksi → Hak peran.</p>}
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Jenis Ketua Tim *</label>
            <select disabled={!bolehUbah} value={f.jenisKatim || ''} onChange={(e) => pilihJenisKatim(e.target.value as JenisKatim | '')} className={inputCls}>
              <option value="">— pilih —</option>
              {(Object.keys(JENIS_KATIM) as JenisKatim[]).map(j => <option key={j} value={j}>{JENIS_KATIM[j].label}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Ketua Tim (otomatis, bisa diganti)</label>
            <select disabled={!bolehUbah} value={f.katimId || ''} onChange={(e) => { const g = pilihPegawai(e.target.value); ubah({ katimId: g?.id || null, katimNama: namaResmi(g) || null, katimNip: g?.nip || null }); }} className={inputCls}>
              <option value="">— pilih pegawai —</option>
              {pegawaiAktif.map(x => <option key={x.id} value={x.id}>{x.nama}</option>)}
            </select>
          </div>
          <div><label className="block text-xs font-bold text-slate-700 mb-1">Jabatan Ketua Tim di surat</label><input disabled={!bolehUbah} value={f.katimJabatan || ''} onChange={(e) => ubah({ katimJabatan: e.target.value })} className={inputCls} /></div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">PPK-Program *</label>
            <select disabled={!bolehUbah} value={f.ppkId || ''} onChange={(e) => pilihPpkProgram(e.target.value)} className={inputCls}>
              <option value="">— pilih —</option>
              {ppkAkses.length > 0 && <optgroup label="Pejabat PPK (Kelola Produksi)">{ppkAkses.map(a => <option key={'p' + a.employeeId} value={a.employeeId}>{namaResmi(pilihPegawai(a.employeeId)) || a.employeeNama}</option>)}</optgroup>}
              {katimAktif.length > 0 && <optgroup label="Ketua Tim">{katimAktif.filter(k => !ppkAkses.some(a => a.employeeId === k.employeeId)).map(k => <option key={'k' + k.id} value={k.employeeId}>{namaResmi(pilihPegawai(k.employeeId)) || k.employeeNama} — {k.tim}</option>)}</optgroup>}
              <optgroup label="Pegawai lain">{pegawaiAktif.filter(g => !ppkAkses.some(a => a.employeeId === g.id) && !katimAktif.some(k => k.employeeId === g.id)).map(g => <option key={'g' + g.id} value={g.id}>{namaResmi(g)}</option>)}</optgroup>
            </select>
            <p className="text-[10px] text-slate-500 mt-0.5">Penanda tangan RAB, Kuitansi & Realisasi (mis. PPK-Program Berita). Pilihan terakhir diingat.</p>
          </div>
          <div><label className="block text-xs font-bold text-slate-700 mb-1">Jabatan PPK-Program di surat</label><input disabled={!bolehUbah} value={f.ppkJabatan || ''} onChange={(e) => ubah({ ppkJabatan: e.target.value })} className={inputCls} placeholder="mis. PPK-Program Berita" /></div>
          <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-50 border border-slate-200 rounded-xl p-3">
            <span><b>Bendahara:</b> {f.bendaharaNama || <i className="text-rose-600">belum ada</i>} <span className="text-slate-400">· PPK (Pejabat Pembuat Komitmen) memeriksa di T10, diatur di Kelola Produksi</span></span>
            {bolehUbah && <button type="button" onClick={isiBendahara} className="font-bold text-blue-900 underline cursor-pointer">Ambil Bendahara dari Kelola Produksi</button>}
          </div>
        </div>

        <div className="border-t border-slate-100 pt-4 space-y-2">
          <h4 className="text-xs font-extrabold text-slate-800">Rencana Anggaran Biaya (RAB) *</h4>
          <p className="text-[11px] text-slate-500">Isi <b>Volume</b> dan <b>Harga satuan</b>; jumlah dihitung otomatis. Baris yang tidak dipakai biarkan kosong (tercetak "Rp -"). Tambah baris di bagian A–D bila perlu. RAB ini dicetak SIAP dan ditandatangani Ketua Tim, Produser, dan PPK-Program di T3.</p>
          <RabEditor rows={rabTampil} boleh={bolehUbah} onChange={(rows) => ubah({ rab: rows })} />
        </div>

        <div className="border-t border-slate-100 pt-4 space-y-2">
          <h4 className="text-xs font-extrabold text-slate-800">Nama & gelar di surat</h4>
          <p className="text-[11px] text-slate-500">Gelar disimpan di data pegawai, jadi cukup diisi sekali dan otomatis dipakai di pengajuan berikutnya. UM hanya bisa mengisi gelar yang masih kosong; perubahan selanjutnya oleh Admin SDM atau pegawai yang bersangkutan.</p>
          <div className="grid md:grid-cols-2 gap-2">
            {([['Produser', f.produserId], ['Ketua Tim', f.katimId], ['Unit Manager', f.umId], ['PPK-Program', f.ppkId], ['Bendahara', f.bendaharaId]] as [string, string | null | undefined][]).filter(([, id]) => !!id).map(([label, id]) => {
              const g = pilihPegawai(id!); const gl = gelarDari(g);
              const kosong = !gl.depan && !gl.belakang;
              return (
                <div key={label} className="flex flex-wrap items-center gap-2 text-xs border border-slate-200 rounded-xl px-3 py-2">
                  <span className="text-slate-500 w-24">{label}</span>
                  <b className="text-slate-800">{namaResmi(g) || '-'}</b>
                  {kosong && <span className="text-[10px] text-amber-700">tanpa gelar</span>}
                  {(bolehUbah || adminProduksi) && g && kosong && editGelar !== id && <button type="button" onClick={() => { setEditGelar(id!); setGelarIsi({ depan: '', belakang: '' }); }} className="ml-auto font-bold text-blue-900 underline cursor-pointer">Isi gelar</button>}
                  {editGelar === id && (
                    <div className="w-full flex flex-wrap items-center gap-2 pt-1">
                      <input value={gelarIsi.depan} onChange={(e) => setGelarIsi({ ...gelarIsi, depan: e.target.value })} placeholder="Gelar depan (mis. Drs.)" className="bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 text-xs w-36" />
                      <input value={gelarIsi.belakang} onChange={(e) => setGelarIsi({ ...gelarIsi, belakang: e.target.value })} placeholder="Gelar belakang (mis. S.Si)" className="bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 text-xs w-40" />
                      <button type="button" onClick={() => simpanGelar(id!)} className="font-bold text-white bg-blue-900 rounded-lg px-3 py-1 cursor-pointer">Simpan gelar</button>
                      <button type="button" onClick={() => setEditGelar(null)} className="text-slate-500 cursor-pointer">Batal</button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-3 border-t border-slate-100 pt-4">
          {daftarBerkas({ kolom: "berkasT1", judul: "Berkas T1 *", ket: "Disposisi KTU & Kepala/KPA, Nota Dinas — 1 PDF gabungan atau beberapa file" })}
          {daftarBerkas({ kolom: "berkasKak", judul: "KAK *", ket: "Kerangka Acuan Kerja" })}
          {daftarBerkas({ kolom: "berkasTreatment", judul: "Treatment (bila ada)", ket: "Opsional" })}
          {f.lokasiJenis === 'LUAR' ? daftarBerkas({ kolom: "berkasSpkp", judul: "SPKP (bila ada)", ket: "Untuk produksi luar studio" }) :
            <div className="border border-dashed border-slate-200 rounded-xl p-3 text-[11px] text-slate-400">SPKP hanya untuk produksi luar studio.</div>}
        </div>

        {bolehUbah && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4">
            {kotor && <span className="text-xs text-amber-700 font-semibold mr-auto">Ada perubahan yang belum disimpan.</span>}
            {p.status === 'DOKUMEN' && kotor && <span className="text-[11px] text-slate-500">Perubahan saat tahap Dokumen tercatat di riwayat (persetujuan lisan produser).</span>}
            <button onClick={() => simpan()} disabled={sibuk || !kotor} className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-xl px-4 py-2 cursor-pointer disabled:opacity-40"><Save className="w-3.5 h-3.5" />Simpan</button>
            {p.status === 'DRAF' && isUM && (
              <button onClick={lanjutDokumen} disabled={sibuk} title={kurang.length ? 'Belum lengkap: ' + kurang.join(', ') : ''} className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-600 rounded-xl px-4 py-2 cursor-pointer disabled:opacity-40"><Send className="w-3.5 h-3.5" />Lanjut ke Dokumen & TTE</button>
            )}
          </div>
        )}
        {p.status === 'DRAF' && kurang.length > 0 && <p className="text-[11px] text-slate-500">Belum lengkap: {kurang.join(', ')}.</p>}
      </section>

      {p.status !== 'DRAF' && (<>
        {/* ======================== T3 pengisi */}
        <section className={kartu}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2"><Users className="w-4 h-4 text-blue-800" />T3 · Pengisi Acara</h3>
            {bolehUbah && <button onClick={() => setModalPengisi('baru')} className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-xl px-3 py-2 cursor-pointer"><Plus className="w-3.5 h-3.5" />Tambah</button>}
          </div>
          {pengisi.length === 0 ? <p className="text-xs text-slate-400 italic">Belum ada pengisi acara.</p> : (
            <div className="space-y-2">
              {pengisi.map(g => (
                <div key={g.id} className="border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-slate-900">{g.nama} <span className="text-xs font-semibold text-slate-500">· {g.peran}</span></div>
                    <div className="text-[11px] text-slate-500">Honor {rupiah(g.honor)} · PPh {g.pphPersen}% · diterima {rupiah(diterima(g))}{g.ktpPath ? ' · KTP ✓' : ' · KTP belum ada'}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                    {(['PENGISI1', 'PENGISI2'] as const).map(j => {
                      const ada = j === 'PENGISI1' ? g.ttd1 : g.ttd2;
                      const label = j === 'PENGISI1' ? 'TTE-1 Penunjukan & BA' : 'TTE-2 Kuitansi';
                      return ada
                        ? <span key={j} className="inline-flex items-center gap-1 text-emerald-800 bg-emerald-50 border border-emerald-300 rounded-lg px-2 py-1"><CheckCircle2 className="w-3 h-3" />{label}</span>
                        : <button key={j} disabled={!bolehUbah || p.status !== 'DOKUMEN'} onClick={() => setTtdModal({ jenis: j, g })} className="inline-flex items-center gap-1 text-amber-800 bg-amber-50 border border-amber-300 hover:bg-amber-100 rounded-lg px-2 py-1 cursor-pointer disabled:opacity-50"><PenLine className="w-3 h-3" />{label}</button>;
                    })}
                    {bolehUbah && <button onClick={() => setModalPengisi(g)} className="text-blue-900 border border-blue-200 rounded-lg px-2 py-1 cursor-pointer">Ubah</button>}
                    {bolehUbah && <button onClick={() => hapusPengisi(g)} className="text-rose-700 border border-rose-200 rounded-lg px-2 py-1 cursor-pointer" aria-label="Hapus"><Trash2 className="w-3 h-3" /></button>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ======================== T3 realisasi & laporan */}
        <section className={kartu}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2"><Receipt className="w-4 h-4 text-blue-800" />T3 · Realisasi Anggaran Biaya & Laporan Hasil</h3>
            {bolehUbah && <button type="button" onClick={salinDariRab} className="text-[11px] font-bold text-blue-900 border border-blue-300 rounded-lg px-2.5 py-1 cursor-pointer">Salin ulang dari RAB</button>}
          </div>
          <p className="text-[11px] text-slate-500">Awalnya sama dengan RAB. Ubah angka yang benar-benar terpakai (realisasi). Formatnya sama dengan RAB: A Pra Produksi, B Produksi, C Kebutuhan Produksi, D Pasca Produksi.</p>
          <RabEditor rows={realTampil} boleh={bolehUbah} onChange={(rows) => ubah({ biaya: rows })} />
          {pengisi.length > 0 && selisih.honor !== selisih.baris522151 && (
            <div className="text-xs bg-amber-50 border border-amber-300 text-amber-900 rounded-xl p-3 flex gap-2"><AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Total honor pengisi acara (kuitansi) <b>{rupiah(selisih.honor)}</b>, tetapi baris akun <b>522151</b> di Realisasi berjumlah <b>{rupiah(selisih.baris522151)}</b>. Periksa kembali bagian C.</span></div>
          )}
          <div className="border-t border-slate-100 pt-3">
            {daftarBerkas({ kolom: "berkasGeotag", judul: "Dokumentasi kegiatan — foto geotag *", ket: "Wajib. Foto ber-geotag saat produksi/taping. Dicetak di lembar sendiri setelah Laporan Hasil.", terima: 'image/*' })}
          </div>

          <div className="grid sm:grid-cols-3 gap-3 border-t border-slate-100 pt-3">
            {([['hasilAudio', 'Audio', 'BAIK'], ['hasilVideo', 'Video', 'BAIK'], ['hasilSiaran', 'Siaran', 'LAYAK']] as const).map(([k, l, ok]) => (
              <div key={k}><label className="block text-xs font-bold text-slate-700 mb-1">Hasil {l}</label>
                <select disabled={!bolehUbah} value={f[k] === 'TIDAK' ? 'TIDAK' : ok} onChange={(e) => ubah({ [k]: e.target.value } as Partial<PengajuanProduksi>)} className={inputCls}>
                  <option value={ok}>{ok === 'BAIK' ? 'Baik' : 'Layak'}</option><option value="TIDAK">{ok === 'BAIK' ? 'Tidak baik' : 'Tidak layak'}</option>
                </select></div>
            ))}
          </div>
          {bolehUbah && kotor && <div className="flex justify-end"><button onClick={() => simpan()} disabled={sibuk} className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-xl px-4 py-2 cursor-pointer disabled:opacity-40"><Save className="w-3.5 h-3.5" />Simpan</button></div>}
        </section>

        {/* ======================== T3 persetujuan pejabat */}
        <section className={kartu}>
          <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2"><UserCheck className="w-4 h-4 text-blue-800" />T3 · Persetujuan & TTE Pejabat</h3>
          <p className="text-[11px] text-slate-500">Setiap pejabat menyetujui <b>sekali</b>; tanda tangannya dipakai di semua dokumen produksi ini. Dua cara: <b>di perangkat UM</b> (pejabat mengetik password SIAP-nya sendiri lalu tanda tangan), atau <b>dari akun pejabat sendiri</b>.</p>
          <div className="grid md:grid-cols-2 gap-2">
            {URUTAN_TTD.map(r => {
              const pj = pejabatDari(p, r); const s = sudah(r);
              const milikSaya = peranSaya.includes(r);
              return (
                <div key={r} className={`border rounded-xl p-3 flex items-center justify-between gap-2 ${s ? 'border-emerald-300 bg-emerald-50/50' : 'border-slate-200'}`}>
                  <div className="min-w-0 flex items-center gap-2">
                    {s ? <img src={s.ttd} alt="" className="h-9 w-16 object-contain bg-white rounded border border-slate-200" /> : <Circle className="w-5 h-5 text-slate-300" />}
                    <div className="min-w-0">
                      <div className="text-xs font-black text-slate-800">{LABEL_TTD[r]}</div>
                      <div className="text-[11px] text-slate-600 truncate">{pj.nama || <i className="text-rose-600">belum ditentukan</i>}</div>
                      {s && <div className="text-[10px] text-emerald-700">Disetujui · {s.cara === 'TABLET' ? 'perangkat UM' : 'akun sendiri'}</div>}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1 text-[11px] font-bold shrink-0">
                    {!s && p.status === 'DOKUMEN' && milikSaya && <button onClick={() => setujuiSendiri(r)} disabled={sibuk} className="text-white bg-emerald-700 hover:bg-emerald-600 rounded-lg px-2.5 py-1 cursor-pointer">Setujui (saya)</button>}
                    {!s && p.status === 'DOKUMEN' && isUM && r !== 'UM' && pj.id && <button onClick={() => setTtdModal({ jenis: 'PEJABAT', peran: r })} className="inline-flex items-center gap-1 text-blue-900 border border-blue-300 bg-white rounded-lg px-2.5 py-1 cursor-pointer"><Tablet className="w-3 h-3" />TTE di perangkat ini</button>}
                    {s && p.status === 'DOKUMEN' && (isUM || milikSaya || adminProduksi) && <button onClick={() => ulangiTtd(r)} className="text-slate-500 hover:text-rose-700 cursor-pointer">Ulangi</button>}
                  </div>
                </div>
              );
            })}
          </div>
          {gambarSendiri && (
            <div className="border border-amber-300 bg-amber-50/50 rounded-xl p-3 space-y-2">
              <div className="text-xs font-bold text-amber-900">Anda belum punya tanda tangan tersimpan. Buat sekali di sini — berikutnya dipakai otomatis.</div>
              <TandaTanganInput tersimpan={null} menyimpan={sibuk} onSimpan={(d) => setujuiSendiri(gambarSendiri, d)} />
            </div>
          )}
        </section>

        {/* ======================== T4 */}
        <section className={kartu}>
          <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2"><FileText className="w-4 h-4 text-blue-800" />T4 · PDF Berkas untuk SIMKEU</h3>
          <ul className="text-xs text-slate-600 space-y-1">
            <li>{URUTAN_TTD.every(r => sudah(r)) ? '✅' : '⬜'} Persetujuan 5 pejabat ({setuju.length}/5)</li>
            <li>{pengisi.length > 0 && pengisi.every(g => g.ttd1 && g.ttd2) ? '✅' : '⬜'} Tanda tangan pengisi acara ({pengisi.filter(g => g.ttd1 && g.ttd2).length}/{pengisi.length})</li>
          </ul>
          <div className="flex flex-wrap gap-2">
            {p.status === 'DOKUMEN' && isUM && <button onClick={siapSimkeu} disabled={sibuk || !ttdLengkap || kotor} className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-600 rounded-xl px-4 py-2 cursor-pointer disabled:opacity-40"><CheckCircle2 className="w-3.5 h-3.5" />Tandai siap diunggah ke SIMKEU</button>}
            <button onClick={() => unduh(true)} disabled={sibuk || pengisi.length === 0} className={`inline-flex items-center gap-1.5 text-xs font-bold rounded-xl px-4 py-2 cursor-pointer disabled:opacity-40 ${p.status === 'SIAP_SIMKEU' ? 'text-white bg-blue-900 hover:bg-blue-800' : 'text-blue-900 border border-blue-300 bg-white'}`}><Download className="w-3.5 h-3.5" />{sibuk ? 'Menyiapkan PDF…' : 'Unduh PDF lengkap (dokumen + lampiran)'}</button>
            {tahapSimkeu && isUM && <button onClick={bukaRevisi} className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 border border-slate-300 bg-white rounded-xl px-4 py-2 cursor-pointer"><Undo2 className="w-3.5 h-3.5" />Buka untuk revisi</button>}
          </div>
          <p className="text-[11px] text-slate-500">Urutan PDF: Surat Penunjukan, Berita Acara, Kuitansi (per pengisi), Laporan Hasil, Realisasi, lalu lampiran (Berkas T1, KAK, SPKP, KTP). Selama tanda tangan belum lengkap, PDF diberi tanda "DRAF".</p>
        </section>
      </>)}

      {/* ======================== T5–T6 */}
      {['SIAP_SIMKEU', 'KEMBALI_T6', 'VERIFIKASI', 'CEK_BENDAHARA', 'INPUT_SAKTI', 'CEK_PPK', 'PEMBAYARAN', 'SELESAI'].includes(p.status) && (
        <section className={kartu}>
          <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2"><MonitorCheck className="w-4 h-4 text-blue-800" />T5–T6 · Proses SIMKEU & Gabung Berkas</h3>
          <p className="text-[11px] text-slate-500">Centang setiap langkah yang sudah selesai di SIMKEU (jam tercatat otomatis). Screenshot SIMKEU yang menunjukkan semua ACC/TTE selesai <b>wajib</b> diunggah sebelum berkas bisa dikirim.</p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {LANGKAH_SIMKEU.map(l => {
              const jam = f.simkeuCeklis[l.k];
              return (
                <button key={l.k} type="button" disabled={!bolehSimkeu || sibuk} onClick={() => centang(l.k)}
                  className={`text-left rounded-xl border p-2.5 text-xs cursor-pointer disabled:cursor-default ${jam ? 'bg-emerald-50 border-emerald-300' : 'bg-white border-slate-200 hover:border-blue-300'}`}>
                  <div className="font-bold text-slate-800 flex items-center gap-1.5">{jam ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <Circle className="w-4 h-4 text-slate-300" />}{l.k}. {l.label}</div>
                  <div className="text-[10px] text-slate-500 pl-5">{jam ? new Date(jam).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'belum'}</div>
                </button>
              );
            })}
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-3">
            {daftarBerkas({ kolom: "berkasScreenshot", judul: "Screenshot SIMKEU *", ket: "Semua ACC/TTE sudah selesai", boleh: bolehSimkeu, terima: "image/*,application/pdf" })}
            {daftarBerkas({ kolom: "berkasSimkeu", judul: "File hasil SIMKEU *", ket: "Hasil unduhan dari SIMKEU", boleh: bolehSimkeu })}
            {daftarBerkas({ kolom: "berkasDukung", judul: "Data dukung (opsional)", ket: "Bisa banyak; foto otomatis jadi halaman PDF", boleh: bolehSimkeu })}
            {daftarBerkas({ kolom: "berkasPajak", judul: "Bukti potong pajak (bila ada)", ket: "Bila diunggah: setelah dibayar, berkas juga dikirim ke Operator Pajak", boleh: bolehSimkeu })}
          </div>
          {p.berkasGabungan && (
            <div className="flex flex-wrap items-center gap-2 text-xs bg-slate-50 border border-slate-200 rounded-xl p-3">
              <Layers className="w-4 h-4 text-blue-800" /><b>Berkas gabungan</b>
              <button onClick={() => DataProduksi.bukaBerkas(p.berkasGabungan!.path)} className="font-semibold text-blue-900 underline cursor-pointer">{p.berkasGabungan.nama}</button>
              {terkini && terkini.path !== p.berkasGabungan.path && <button onClick={() => DataProduksi.bukaBerkas(terkini.path)} className="font-semibold text-rose-700 underline cursor-pointer">versi dengan coretan pemeriksa</button>}
              <span className="text-slate-400">{Math.round((p.berkasGabungan.ukuran || 0) / 1024)} KB{p.dikirimAt ? ` · dikirim ${new Date(p.dikirimAt).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}</span>
            </div>
          )}
          {bolehSimkeu && (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {!siapKirim && <span className="text-[11px] text-slate-500 mr-auto">Kurang: {[jumlahCeklis < 7 ? `ceklis ${jumlahCeklis}/7` : '', f.berkasScreenshot.length ? '' : 'screenshot', f.berkasSimkeu.length ? '' : 'file SIMKEU'].filter(Boolean).join(', ')}</span>}
              <button onClick={kirimVerifikator} disabled={sibuk || !siapKirim} className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-600 rounded-xl px-4 py-2 cursor-pointer disabled:opacity-40"><Send className="w-3.5 h-3.5" />{sibuk ? 'Menggabungkan…' : 'Gabungkan & kirim ke Verifikator'}</button>
            </div>
          )}
        </section>
      )}

      {/* ======================== T7–T8 */}
      {(tahapPeriksa || periksaList.length > 0) && (
        <section className={kartu}>
          <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2"><FileSearch className="w-4 h-4 text-blue-800" />Pemeriksaan Berkas (T7 Verifikator · T8 Bendahara · T10 PPK)</h3>
          {tahapPeriksa && terkini && (<>
            <div className="text-xs bg-violet-50 border border-violet-200 text-violet-900 rounded-xl p-3">Anda memeriksa sebagai <b>{tahapPeriksa === 'VERIFIKATOR' ? 'Verifikator (T7)' : tahapPeriksa === 'BENDAHARA' ? 'Bendahara (T8)' : 'PPK (T10)'}</b>. Cek screenshot SIMKEU, coret bagian yang salah bila perlu, lalu pilih ACC atau kembalikan.</div>
            {tahapPeriksa === 'PPK' && <div className="text-sm bg-teal-50 border border-teal-200 text-teal-900 rounded-xl p-3">Nomor SAKTI: <b className="font-mono">{p.saktiNomor}</b> · diinput {p.saktiOleh}{p.saktiCatatan ? ` · ${p.saktiCatatan}` : ''}</div>}
            <div>
              <div className="text-xs font-bold text-slate-800 mb-1.5 flex items-center gap-1.5"><ImageIcon className="w-3.5 h-3.5" />Screenshot SIMKEU</div>
              <div className="flex flex-wrap gap-2">
                {p.berkasScreenshot.map(b => ssUrl[b.path]
                  ? <a key={b.path} href={ssUrl[b.path]} target="_blank" rel="noopener noreferrer"><img src={ssUrl[b.path]} alt={b.nama} className="h-48 rounded-lg border border-slate-200 shadow-sm" /></a>
                  : <button key={b.path} onClick={() => DataProduksi.bukaBerkas(b.path)} className="text-xs font-semibold text-blue-900 underline cursor-pointer">{b.nama}</button>)}
              </div>
            </div>
            {terkini && terkini.path !== p.berkasGabungan?.path && <div className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">Berkas ini sudah memuat coretan pemeriksa sebelumnya. Coretan Anda akan ditambahkan di atasnya dan ikut sampai arsip.</div>}
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
              <span className="font-bold">Warna coretan:</span>
              {(Object.keys(WARNA_CORET) as PeranCoret[]).map(k => (
                <span key={k} className={`inline-flex items-center gap-1 ${k === tahapPeriksa ? 'font-bold text-slate-900' : ''}`}><span className={`w-3 h-3 rounded-sm ${WARNA_CORET[k].kelas}`} />{WARNA_CORET[k].label}{k === tahapPeriksa ? ' (Anda)' : ''}</span>
              ))}
            </div>
            <PdfCoret key={terkini.path} ref={pdfRef} path={terkini.path} bisaCoret peran={tahapPeriksa} namaPemeriksa={currentPegawai?.nama || namaPengguna} />
            <div><label className="block text-xs font-bold text-slate-700 mb-1">Catatan untuk UM (opsional)</label>
              <textarea rows={2} value={catatanPeriksa} onChange={(e) => setCatatanPeriksa(e.target.value)} className={inputCls} placeholder="mis. Nomor rekening di kuitansi berbeda dengan KTP" /></div>
            <div className="flex flex-wrap justify-end gap-2">
              {tahapPeriksa === 'PPK' && <button onClick={() => putuskan('TOLAK', 'T9')} disabled={sibuk} className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-800 border border-teal-300 bg-white hover:bg-teal-50 rounded-xl px-3 py-2 cursor-pointer disabled:opacity-40"><CornerUpLeft className="w-3.5 h-3.5" />Kembalikan ke T9 (salah SAKTI)</button>}
              <button onClick={() => putuskan('TOLAK', 'T6')} disabled={sibuk} className="inline-flex items-center gap-1.5 text-xs font-bold text-orange-800 border border-orange-300 bg-white hover:bg-orange-50 rounded-xl px-3 py-2 cursor-pointer disabled:opacity-40"><CornerUpLeft className="w-3.5 h-3.5" />Kembalikan ke T6 (salah berkas)</button>
              <button onClick={() => putuskan('TOLAK', 'T3')} disabled={sibuk} className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-700 border border-rose-300 bg-white hover:bg-rose-50 rounded-xl px-3 py-2 cursor-pointer disabled:opacity-40"><CornerUpLeft className="w-3.5 h-3.5" />Kembalikan ke T3 (salah dokumen)</button>
              <button onClick={() => putuskan('ACC', null)} disabled={sibuk} className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-600 rounded-xl px-4 py-2 cursor-pointer disabled:opacity-40"><ThumbsUp className="w-3.5 h-3.5" />{sibuk ? 'Menyimpan…' : 'ACC'}</button>
            </div>
          </>)}
          {periksaList.length > 0 && (
            <ul className="space-y-1.5">
              {periksaList.map(m => (
                <li key={m.id} className={`text-xs rounded-lg border px-3 py-2 ${m.keputusan === 'ACC' ? 'bg-emerald-50/60 border-emerald-200' : 'bg-orange-50/60 border-orange-200'}`}>
                  <b>{NAMA_TAHAP[m.tahap]}</b> · {m.nama || '-'} · <b>{m.keputusan === 'ACC' ? 'ACC' : `Dikembalikan ke ${m.tujuan}`}</b>
                  <span className="text-slate-400"> · {new Date(m.createdAt).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                  {m.catatan && <div className="text-slate-700">“{m.catatan}”</div>}
                  {m.coretanPath && <button onClick={() => DataProduksi.bukaBerkas(m.coretanPath!)} className="font-bold text-blue-900 underline cursor-pointer">Lihat PDF coretan</button>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* ======================== T9 Input SAKTI */}
      {['INPUT_SAKTI', 'CEK_PPK', 'PEMBAYARAN', 'SELESAI'].includes(p.status) && (
        <section className={kartu}>
          <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2"><Landmark className="w-4 h-4 text-blue-800" />T9 · Input SAKTI</h3>
          {p.saktiNomor ? (
            <div className="text-sm bg-teal-50 border border-teal-200 text-teal-900 rounded-xl p-3">
              Nomor Surat Perintah Bayar (SPBy): <b className="font-mono">{p.saktiNomor}</b>
              <div className="text-xs text-teal-700">oleh {p.saktiOleh || '-'}{p.saktiAt ? ` · ${new Date(p.saktiAt).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}{p.saktiCatatan ? ` · ${p.saktiCatatan}` : ''}</div>
            </div>
          ) : bolehSakti ? (<>
            <p className="text-[11px] text-slate-500">Input data pembayaran di aplikasi SAKTI, lalu isi Nomor Surat Perintah Bayar (SPBy) dari SAKTI di sini. Berkas gabungan bisa dibuka sebagai acuan.</p>
            {terkini && <button onClick={() => DataProduksi.bukaBerkas(terkini.path)} className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-900 border border-blue-300 rounded-lg px-3 py-1.5 cursor-pointer"><ExternalLink className="w-3.5 h-3.5" />Buka berkas gabungan{terkini.path !== p.berkasGabungan?.path ? ' (dengan coretan)' : ''}</button>}
            <div className="grid sm:grid-cols-2 gap-3">
              <div><label className="block text-xs font-bold text-slate-700 mb-1">Nomor Surat Perintah Bayar (SPBy) *</label>
                <input value={saktiNomor} onChange={(e) => setSaktiNomor(e.target.value)} className={inputCls + ' font-mono'} placeholder="mis. 00123/SPBy/2026" /></div>
              <div><label className="block text-xs font-bold text-slate-700 mb-1">Catatan (opsional)</label>
                <input value={saktiCatatan} onChange={(e) => setSaktiCatatan(e.target.value)} className={inputCls} /></div>
            </div>
            <div className="flex justify-end"><button onClick={kirimSakti} disabled={sibuk || !saktiNomor.trim()} className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-teal-700 hover:bg-teal-600 rounded-xl px-4 py-2 cursor-pointer disabled:opacity-40"><Send className="w-3.5 h-3.5" />Simpan & kirim ke PPK</button></div>
          </>) : <div className="text-xs text-slate-500">Menunggu Operator SAKTI mengisi Nomor SPBy.</div>}
        </section>
      )}

      {/* ======================== T11 Pembayaran */}
      {['PEMBAYARAN', 'SELESAI'].includes(p.status) && (
        <section className={kartu}>
          <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2"><Wallet className="w-4 h-4 text-blue-800" />T11 · Pembayaran</h3>
          {bolehBayar && <p className="text-[11px] text-slate-500">Unggah bukti pembayaran (CMS, bukti transfer, dll). Boleh 1 file untuk semua pengisi atau beberapa file. Foto otomatis diperkecil.</p>}
          <div className="rounded-xl border border-slate-200 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-800">Bukti pembayaran {bolehBayar && '*'}</div>
              {bolehBayar && (
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-900 border border-blue-300 bg-white hover:bg-blue-50 rounded-lg px-3 py-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />Unggah
                  <input type="file" multiple accept="application/pdf,image/*" className="hidden" onChange={(e) => { unggahBayar(e.target.files); e.target.value = ''; }} />
                </label>
              )}
            </div>
            {bayarList.length === 0 ? <div className="text-xs text-slate-400">Belum ada bukti.</div> : (
              <ul className="space-y-1">
                {bayarList.map(b => (
                  <li key={b.path} className="flex items-center gap-2 text-xs">
                    <FileText className="w-3.5 h-3.5 text-slate-500" />
                    <button onClick={() => DataProduksi.bukaBerkas(b.path)} className="font-semibold text-blue-900 underline cursor-pointer truncate">{b.nama}</button>
                    <span className="text-slate-400">{Math.round((b.ukuran || 0) / 1024)} KB</span>
                    {bolehBayar && <button onClick={() => hapusBayar(b)} className="ml-auto text-rose-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>}
                  </li>
                ))}
              </ul>
            )}
          </div>
          {bolehBayar ? (<>
            <div className="grid sm:grid-cols-2 gap-3">
              <div><label className="block text-xs font-bold text-slate-700 mb-1">Nomor BKU *</label>
                <input value={bkuNomor} onChange={(e) => setBkuNomor(e.target.value)} className={inputCls + ' font-mono'} placeholder="mis. BKU-0123" /></div>
              <div><label className="block text-xs font-bold text-slate-700 mb-1">Catatan pembayaran (opsional)</label>
                <input value={bayarCatatan} onChange={(e) => setBayarCatatan(e.target.value)} className={inputCls} placeholder="mis. Dibayar lewat CMS 22 Des 2026" /></div>
            </div>
            {p.berkasPajak.length > 0 && <div className="text-[11px] text-violet-800 bg-violet-50 border border-violet-200 rounded-lg px-3 py-2">Ada bukti potong pajak: setelah ditandai selesai, berkas dikirim ke <b>Arsip Drive</b> dan <b>Operator Pajak</b>.</div>}
            <div className="flex justify-end"><button onClick={selesaiBayar} disabled={sibuk || !bayarList.length || !bkuNomor.trim()} className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-600 rounded-xl px-4 py-2 cursor-pointer disabled:opacity-40"><CheckCircle2 className="w-3.5 h-3.5" />{sibuk ? 'Memproses…' : 'Tandai lunas & selesai'}</button></div>
          </>) : p.status === 'PEMBAYARAN' ? <div className="text-xs text-slate-500">Menunggu Bendahara mengunggah bukti pembayaran.</div>
            : <div className="text-xs text-slate-600">Nomor BKU <b className="font-mono">{p.bkuNomor || '-'}</b> · dibayar oleh <b>{p.bayarOleh || '-'}</b>{p.selesaiAt ? ` · ${new Date(p.selesaiAt).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}` : ''}{p.bayarCatatan ? ` · ${p.bayarCatatan}` : ''}</div>}
        </section>
      )}

      {/* ======================== T12 Arsip */}
      {p.status === 'SELESAI' && (
        <section className={kartu}>
          <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2"><Archive className="w-4 h-4 text-blue-800" />T12 · Arsip Google Drive</h3>
          {p.arsipUrl ? (
            <div className="flex flex-wrap items-center gap-2 text-sm bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl p-3">
              <CheckCircle2 className="w-4 h-4" /><b>Sudah diarsipkan</b>
              <button type="button" onClick={() => bukaArsip(p.arsipUrl!)} className="inline-flex items-center gap-1 font-bold underline cursor-pointer">{p.arsipUrl.startsWith('demo://') ? 'Buka arsip (demo)' : 'Buka di Google Drive'} <ExternalLink className="w-3.5 h-3.5" /></button>
              {p.arsipAt && <span className="text-xs text-emerald-700">{new Date(p.arsipAt).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>}
            </div>
          ) : <div className="text-xs bg-amber-50 border border-amber-300 text-amber-900 rounded-xl p-3">Belum tersimpan di Google Drive.</div>}
          <div className="flex flex-wrap justify-end gap-2">
            <button onClick={unduhArsip} disabled={sibuk} className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-900 border border-blue-300 bg-white hover:bg-blue-50 rounded-xl px-3 py-2 cursor-pointer disabled:opacity-40"><Download className="w-3.5 h-3.5" />Unduh PDF arsip</button>
            {bolehArsip && <button onClick={() => arsipkan(false)} disabled={sibuk} className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-xl px-4 py-2 cursor-pointer disabled:opacity-40"><Archive className="w-3.5 h-3.5" />{sibuk ? 'Mengirim…' : p.arsipUrl ? 'Kirim ulang ke Google Drive' : 'Simpan ke Google Drive'}</button>}
          </div>
        </section>
      )}

      {/* ======================== Operator Pajak */}
      {p.status === 'SELESAI' && p.berkasPajak.length > 0 && (
        <section className={kartu}>
          <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2"><Receipt className="w-4 h-4 text-violet-700" />Operator Pajak</h3>
          <div className="flex flex-wrap gap-2 text-xs">
            {p.berkasPajak.map(b => <button key={b.path} onClick={() => DataProduksi.bukaBerkas(b.path)} className="inline-flex items-center gap-1 font-semibold text-blue-900 border border-blue-200 bg-blue-50/50 rounded-lg px-2 py-1 cursor-pointer"><FileText className="w-3.5 h-3.5" />{b.nama}</button>)}
            {p.arsipUrl && <button onClick={() => bukaArsip(p.arsipUrl!)} className="inline-flex items-center gap-1 font-semibold text-blue-900 border border-blue-200 bg-blue-50/50 rounded-lg px-2 py-1 cursor-pointer"><ExternalLink className="w-3.5 h-3.5" />PDF arsip lengkap</button>}
          </div>
          {p.pajakSelesaiAt ? (
            <div className="flex flex-wrap items-center gap-2 text-sm bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl p-3">
              <CheckCircle2 className="w-4 h-4" /><b>Sudah diproses</b> oleh {p.pajakOleh || '-'} · {new Date(p.pajakSelesaiAt).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
              {bolehPajak && <button onClick={() => tandaiPajak(true)} disabled={sibuk} className="ml-auto text-[11px] font-bold text-slate-600 underline cursor-pointer">Batalkan tanda</button>}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 text-xs bg-violet-50 border border-violet-200 text-violet-900 rounded-xl p-3">
              <span>Menunggu Operator Pajak memproses bukti potong pajak.</span>
              {bolehPajak && <button onClick={() => tandaiPajak(false)} disabled={sibuk} className="ml-auto inline-flex items-center gap-1.5 text-xs font-bold text-white bg-violet-700 hover:bg-violet-600 rounded-xl px-4 py-2 cursor-pointer disabled:opacity-40"><CheckCircle2 className="w-3.5 h-3.5" />Tandai sudah diproses</button>}
            </div>
          )}
        </section>
      )}

      {/* ======================== Riwayat */}
      <section className={kartu}>
        <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2"><History className="w-4 h-4 text-blue-800" />Riwayat</h3>
        {riwayat.length === 0 ? <p className="text-xs text-slate-400 italic">Belum ada riwayat.</p> : (
          <ul className="space-y-1.5 max-h-72 overflow-y-auto">
            {riwayat.map(r => (
              <li key={r.id} className="text-xs flex gap-2">
                <span className="text-slate-400 shrink-0 w-32">{new Date(r.createdAt).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                <span><b className="text-slate-800">{r.aksi.replace(/_/g, ' ').toLowerCase()}</b> · {r.oleh || '-'}{r.peran ? ` (${r.peran})` : ''}{r.catatan ? ` — ${r.catatan}` : ''}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {modalPengisi && (
        <PengisiModal pengajuanId={p.id} awal={modalPengisi === 'baru' ? null : modalPengisi} urutan={pengisi.length + 1} oleh={namaPengguna}
          onTutup={() => setModalPengisi(null)}
          onTersimpan={async () => { await DataProduksi.catat(p.id, modalPengisi === 'baru' ? 'PENGISI_DITAMBAH' : 'PENGISI_DIUBAH', namaPengguna, 'UM'); setModalPengisi(null); muat(); }} />
      )}
      {ttdModal && ttdModal.jenis !== 'PEJABAT' && (
        <TtdModal judul={ttdModal.jenis === 'PENGISI1' ? 'TTE ke-1 · Surat Penunjukan & Berita Acara' : 'TTE ke-2 · Kuitansi (tanda terima honor)'}
          namaPenanda={`${ttdModal.g.nama} (${ttdModal.g.peran})`}
          keterangan={ttdModal.jenis === 'PENGISI2' ? <>Honor {rupiah(ttdModal.g.honor)}, diterima <b>{rupiah(diterima(ttdModal.g))}</b> setelah PPh.</> : 'Tanda tangan ini dipakai di Surat Penunjukan dan Berita Acara.'}
          onBatal={() => setTtdModal(null)} onKirim={(ttd) => kirimTtdPengisi(ttdModal.jenis as 'PENGISI1' | 'PENGISI2', ttdModal.g, ttd)} />
      )}
      {ttdModal && ttdModal.jenis === 'PEJABAT' && (
        <TtdModal judul={`Persetujuan ${LABEL_TTD[ttdModal.peran]} di perangkat UM`} minta_password
          namaPenanda={pejabatDari(p, ttdModal.peran).nama || LABEL_TTD[ttdModal.peran]}
          keterangan="Dengan tanda tangan ini, pejabat menyetujui seluruh dokumen produksi ini."
          onBatal={() => setTtdModal(null)} onKirim={(ttd, pw) => kirimTtdTablet(ttdModal.peran, ttd, pw)} />
      )}
    </div>
  );
};

/** Tahap D — hasil cek bentrok dengan Bezetting Harian */
const PanelBezetting: React.FC<{ h: HasilCek | null; sibuk: boolean; hidup: boolean; onCek: () => void }> = ({ h, sibuk, hidup, onCek }) => {
  const n = jumlahPeringatan(h);
  return (
    <div className={`rounded-xl border p-3 space-y-2 ${n ? 'bg-amber-50/60 border-amber-300' : 'bg-slate-50 border-slate-200'}`}>
      <div className="flex flex-wrap items-center gap-2">
        <CalendarCheck2 className="w-4 h-4 text-blue-800" />
        <b className="text-xs text-slate-800">Cek bentrok dengan Bezetting</b>
        {sibuk ? <span className="text-[11px] text-slate-500">mengecek…</span>
          : n ? <span className="text-[10px] font-bold bg-amber-500 text-white rounded-full px-2 py-0.5">{n} peringatan</span>
            : h ? <span className="text-[10px] font-bold bg-emerald-600 text-white rounded-full px-2 py-0.5">tidak ada bentrok</span> : null}
        {h && <span className="text-[10px] text-slate-400">{hidup ? 'dicek' : 'hasil saat diajukan'} {new Date(h.waktu).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}{h.jamDicek ? ` · jam ${h.jamDicek}` : ''}</span>}
        {hidup && <button type="button" onClick={onCek} disabled={sibuk} className="ml-auto text-[11px] font-bold text-blue-900 border border-blue-300 bg-white rounded-lg px-2.5 py-1 cursor-pointer disabled:opacity-40">Cek ulang</button>}
      </div>
      {h?.hasil.map(x => (
        <div key={x.tanggal} className="bg-white border border-slate-200 rounded-lg p-2.5 text-xs space-y-1">
          <div className="font-bold text-slate-800 flex items-center gap-2">{tglPanjang(x.tanggal, true)}
            <span className={`text-[10px] rounded-full px-2 py-0.5 border ${x.status === 'AMAN' ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : x.status === 'PERINGATAN' ? 'bg-amber-50 text-amber-800 border-amber-300' : 'bg-slate-100 text-slate-600 border-slate-300'}`}>
              {x.status === 'AMAN' ? 'Aman' : x.status === 'PERINGATAN' ? 'Perlu dicek' : 'Bezetting belum tersedia'}</span>
            {x.jumlahAcara != null && <span className="text-[10px] text-slate-400 font-normal">{x.jumlahAcara} acara di bezetting</span>}
          </div>
          {x.pesan && <div className="text-slate-500">{x.pesan}</div>}
          {x.status !== 'TIDAK_TERSEDIA' && (x.tercantum
            ? <div className="text-emerald-800">✓ Acara ini sudah tercantum di bezetting: <b>{x.tercantum.acara}</b> ({x.tercantum.jam}{x.tercantum.studio ? `, ${x.tercantum.studio}` : ''})</div>
            : <div className="text-slate-500">Acara ini belum tercantum di bezetting tanggal tersebut.</div>)}
          {x.studio.map((s, i) => <div key={'s' + i} className="text-amber-900">⚠ <b>{s.studio}</b> dipakai <b>{s.acara}</b> ({s.jam})</div>)}
          {x.orang.map((o, i) => <div key={'o' + i} className="text-amber-900">⚠ <b>{o.nama}</b> ({o.sebagai}) juga bertugas sebagai {o.peranDiSana} di <b>{o.acara}</b> ({o.jam})</div>)}
        </div>
      ))}
      <p className="text-[10px] text-slate-500">Hanya peringatan; pengajuan tetap bisa dilanjutkan. Data dibaca dari spreadsheet bezetting (sama dengan dashboard).</p>
    </div>
  );
};
