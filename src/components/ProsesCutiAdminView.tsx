import React, { useEffect, useMemo, useState } from 'react';
import {
  FileCheck2, Search, Download, Paperclip, CheckCircle2, XCircle, AlertTriangle, Link2, Ban, Undo2, Stamp, ChevronDown, ChevronUp, ClipboardPlus
} from 'lucide-react';
import {
  Pegawai, PengajuanCuti, SaldoCutiAwal, KasubagAccessRecord, KepalaStasiunAccessRecord, StatusCuti, LiburNasional
} from '../types';
import { Storage } from '../lib/storage';
import { getEffectiveTmt } from '../lib/tmt';
import { JENIS_CUTI, formatTanggalCuti, hariIniISO, hitungPemakaian, hitungSaldoTahun } from '../lib/cutiRules';
import { STATUS_CUTI_LABEL, labelStatusCuti, STATUS_CUTI_WARNA, fmtWaktu } from '../lib/cutiUi';
import type { PejabatPdf } from '../lib/cutiPdf';
// Pustaka pembuat PDF (~1,3 MB) baru diunduh saat Admin membuat/mengunduh PDF.
const muatCutiPdf = () => import('../lib/cutiPdf');
import { BerkasLink } from './BerkasLink';
import { CatatCutiManual } from './CatatCutiManual';

interface Props {
  pengajuan: PengajuanCuti[];
  pegawaiList: Pegawai[];
  saldoBaselines: SaldoCutiAwal[];
  libur: LiburNasional[];
  kasubagRecords: KasubagAccessRecord[];
  activeKepstaRecord: KepalaStasiunAccessRecord | null;
  adminName: string;
  onRefreshData: () => void;
  onShowSuccess: (data: { title: string; message?: string; badge?: string; type?: 'success' | 'approval' | 'info' }) => void;
}

type Filter = 'tindakan' | 'katim' | 'selesai' | 'lain' | 'semua';
const FILTER_LABEL: Record<Filter, string> = { tindakan: 'Perlu Tindakan', katim: 'Menunggu Katim', selesai: 'Selesai', lain: 'Ditolak / Batal', semua: 'Semua' };
const cocok = (f: Filter, s: StatusCuti) =>
  f === 'semua' || (f === 'tindakan' && (s === 'MENUNGGU_ADMIN' || s === 'MENUNGGU_TTE')) || (f === 'katim' && s === 'MENUNGGU_KATIM') ||
  (f === 'selesai' && s === 'SELESAI') || (f === 'lain' && ['DITOLAK', 'DIBATALKAN', 'DITANGGUHKAN', 'PERLU_REVISI'].includes(s));

const inputCls = 'w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm focus:border-blue-600 focus:bg-white focus:outline-none';

export const ProsesCutiAdminView: React.FC<Props> = ({
  pengajuan, pegawaiList, saldoBaselines, libur, kasubagRecords, activeKepstaRecord, adminName, onRefreshData, onShowSuccess
}) => {
  const [filter, setFilter] = useState<Filter>('tindakan');
  const [cari, setCari] = useState('');
  const [terpilih, setTerpilih] = useState<string | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);

  const [nomor, setNomor] = useState('');
  const [tglSurat, setTglSurat] = useState(hariIniISO());
  const [catatan, setCatatan] = useState('');
  const [linkDrive, setLinkDrive] = useState('');
  const [keputusanDari, setKeputusanDari] = useState<'KASUBAG' | 'KEPSTA'>('KASUBAG');
  const [keputusanJenis, setKeputusanJenis] = useState<'PERUBAHAN' | 'DITANGGUHKAN' | 'TIDAK_DISETUJUI'>('TIDAK_DISETUJUI');
  const [jejak, setJejak] = useState<{ id: string; aksi: string; oleh: string; catatan?: string; createdAt: string }[]>([]);
  const [bukaJejak, setBukaJejak] = useState(false);
  const [bukaCatat, setBukaCatat] = useState(false);

  const detail = pengajuan.find(p => p.id === terpilih) || null;
  const aktifKasubag = kasubagRecords.find(r => r.status === 'AKTIF') || null;

  const hitungJumlah = (f: Filter) => pengajuan.filter(p => cocok(f, p.status)).length;
  const daftar = useMemo(() => pengajuan.filter(p => cocok(filter, p.status) &&
    (!cari || p.nama.toLowerCase().includes(cari.toLowerCase()) || p.nip.includes(cari) || (p.nomorSurat || '').toLowerCase().includes(cari.toLowerCase()))),
  [pengajuan, filter, cari]);

  useEffect(() => {
    setGalat(null); setCatatan(''); setBukaJejak(false); setJejak([]);
    if (!detail) return;
    setNomor(detail.nomorSurat || ''); setTglSurat(detail.tanggalSurat || hariIniISO()); setLinkDrive(detail.linkDrive || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [terpilih]);

  // saldo pemohon sebelum pengajuan ini (hanya Cuti Tahunan)
  const saldoInfo = useMemo(() => {
    if (!detail || detail.jenis !== 'TAHUNAN') return null;
    const peg = pegawaiList.find(p => p.id === detail.employeeId);
    const lain = pengajuan.filter(p => p.employeeId === detail.employeeId && p.id !== detail.id);
    const tmt = peg ? getEffectiveTmt(peg) : null;
    const perTahun = new Map<number, number>();
    detail.tanggalPotong.forEach(t => { const y = parseInt(t.slice(0, 4), 10); perTahun.set(y, (perTahun.get(y) || 0) + 1); });
    return Array.from(perTahun.entries()).map(([tahun, butuh]) => {
      const s = hitungSaldoTahun({
        tahun, statusPegawai: detail.statusPegawai, tmtYear: tmt ? tmt.year : null,
        baselines: saldoBaselines.filter(b => b.employeeId === detail.employeeId), pemakaian: hitungPemakaian(lain)
      });
      return { tahun, butuh, sisaSebelum: s ? s.sisa - s.reservasi : null };
    });
  }, [detail, pegawaiList, pengajuan, saldoBaselines]);

  const saldoKurang = !!saldoInfo && saldoInfo.some(s => s.sisaSebelum === null || s.butuh > s.sisaSebelum);

  const bukaDaftarJejak = async () => {
    if (!detail) return;
    const baru = !bukaJejak; setBukaJejak(baru);
    if (baru) setJejak(await Storage.getCutiRiwayat(detail.id));
  };

  // ---------- PDF
  const susunPdf = async (p: PengajuanCuti, bolehPejabatSaatIni: boolean) => {
    const { ambilBerkas, ambilFontSurat, ambilLogoKop, buatPdfCuti } = await muatCutiPdf();
    const ttd = await Storage.getPengajuanCutiTtd(p.id);
    const lamp = JENIS_CUTI[p.jenis].lampiranLabel ? await ambilBerkas(p.lampiranUrl) : null;
    const logo = await ambilLogoKop();
    const fonts = await ambilFontSurat();
    const kasubag: PejabatPdf | null = p.kasubagNama ? { nama: p.kasubagNama, nip: p.kasubagNip || '', plh: !!p.kasubagPlh }
      : (bolehPejabatSaatIni && aktifKasubag ? { nama: aktifKasubag.employeeNama, nip: aktifKasubag.employeeNip, plh: aktifKasubag.jenis === 'PLH' } : null);
    const kepsta: PejabatPdf | null = p.kepstaNama ? { nama: p.kepstaNama, nip: p.kepstaNip || '', plh: !!p.kepstaPlh }
      : (bolehPejabatSaatIni && activeKepstaRecord ? { nama: activeKepstaRecord.employeeNama, nip: activeKepstaRecord.employeeNip } : null);
    const peg = pegawaiList.find(x => x.id === p.employeeId);
    const lain = pengajuan.filter(x => x.employeeId === p.employeeId && x.id !== p.id);
    const tmt = peg ? getEffectiveTmt(peg) : null;
    const tahunList = Array.from(new Set(p.tanggalPotong.map(t => parseInt(t.slice(0, 4), 10))));
    const sisaPerTahun = p.jenis !== 'TAHUNAN' ? [] : tahunList.map(tahun => {
      const s = hitungSaldoTahun({ tahun, statusPegawai: p.statusPegawai, tmtYear: tmt ? tmt.year : null, baselines: saldoBaselines.filter(b => b.employeeId === p.employeeId), pemakaian: hitungPemakaian(lain) });
      return s ? { tahun, sisa: s.sisa } : null;
    }).filter(Boolean) as { tahun: number; sisa: number }[];
    const hasil = await buatPdfCuti({
      p: { ...p, tanggalSurat: p.tanggalSurat || tglSurat, nomorSurat: p.nomorSurat || nomor },
      ttdPegawai: ttd.ttdPegawai, ttdKatim: ttd.ttdKatim, kasubag, kepsta, sisaPerTahun, logoBytes: logo, lampiran: lamp, fonts
    });
    const peringatan = [...hasil.peringatan];
    if (JENIS_CUTI[p.jenis].lampiranLabel && p.lampiranUrl && !lamp) peringatan.push('Lampiran tidak bisa diunduh dari penyimpanan, PDF dibuat tanpa lampiran.');
    if (!kasubag) peringatan.push('Kasubag TU aktif belum ditetapkan (menu Hak Akses Pejabat Cuti).');
    if (!kepsta) peringatan.push('Kepala Stasiun aktif belum ditetapkan (menu Hak Akses Kepala Stasiun).');
    return { bytes: hasil.bytes, peringatan };
  };

  const unduh = async (p: PengajuanCuti, pratinjau: boolean) => {
    setSibuk(true); setGalat(null);
    try {
      const { bytes, peringatan } = await susunPdf(p, pratinjau || !p.kasubagNama);
      const nama = `Cuti_${p.nama.replace(/[^A-Za-z0-9]+/g, '_')}_${p.tanggalMulai}${pratinjau ? '_PRATINJAU' : ''}.pdf`;
      (await muatCutiPdf()).unduhPdf(bytes, nama);
      if (peringatan.length) setGalat(peringatan.join(' '));
    } catch (e) {
      console.error(e); setGalat('Gagal membuat PDF. Coba lagi.');
    } finally { setSibuk(false); }
  };

  // ---------- aksi
  const ubahStatus = async (p: PengajuanCuti, dari: StatusCuti, fields: Record<string, unknown>, aksi: string, cat?: string, judul?: string, pesan?: string) => {
    setSibuk(true); setGalat(null);
    const res = await Storage.updateStatusCuti(p.id, dari, fields, aksi, adminName, 'ADMIN', cat);
    setSibuk(false);
    if (!res.success) { setGalat(res.message); onRefreshData(); return false; }
    onRefreshData();
    onShowSuccess({ title: judul || 'Berhasil', message: pesan, badge: 'PROSES CUTI', type: 'success' });
    return true;
  };

  const teruskan = async () => {
    if (!detail) return;
    if (!nomor.trim()) { setGalat('Nomor surat wajib diisi sebelum diteruskan.'); return; }
    if (!tglSurat) { setGalat('Tanggal surat wajib diisi.'); return; }
    if (!aktifKasubag) { setGalat('Kasubag TU aktif belum ditetapkan. Atur di menu Hak Akses Pejabat Cuti.'); return; }
    if (!activeKepstaRecord) { setGalat('Kepala Stasiun aktif belum ditetapkan. Atur di menu Hak Akses Kepala Stasiun.'); return; }
    if (saldoKurang && !window.confirm('Saldo pemohon tidak mencukupi atau belum diinput. Tetap teruskan?')) return;
    const dupe = pengajuan.find(x => x.id !== detail.id && (x.nomorSurat || '').trim().toLowerCase() === nomor.trim().toLowerCase());
    if (dupe) { setGalat(`Nomor surat ini sudah dipakai untuk pengajuan ${dupe.nama}.`); return; }
    const ok = await ubahStatus(detail, 'MENUNGGU_ADMIN', {
      status: 'MENUNGGU_TTE', nomor_surat: nomor.trim(), tanggal_surat: tglSurat, admin_nama: adminName, admin_at: new Date().toISOString(),
      catatan_admin: catatan.trim() || null, dikunci: true,
      kasubag_nama: aktifKasubag.employeeNama, kasubag_nip: aktifKasubag.employeeNip, kasubag_plh: aktifKasubag.jenis === 'PLH',
      kepsta_nama: activeKepstaRecord.employeeNama, kepsta_nip: activeKepstaRecord.employeeNip, kepsta_plh: false
    }, 'DITERUSKAN_TTE', `No. ${nomor.trim()}`, 'Diteruskan ke TTE', `Pengajuan ${detail.nama} siap diunduh dan ditandatangani Kasubag TU dan Kepala Stasiun.`);
    if (ok) setCatatan('');
  };

  const tolak = async () => {
    if (!detail) return;
    if (catatan.trim().length < 3) { setGalat('Isi alasan penolakan agar pegawai tahu penyebabnya.'); return; }
    if (!window.confirm(`Tolak pengajuan cuti ${detail.nama}?`)) return;
    await ubahStatus(detail, detail.status, { status: 'DITOLAK', admin_nama: adminName, admin_at: new Date().toISOString(), catatan_admin: catatan.trim() }, 'DITOLAK_ADMIN', catatan.trim(), 'Pengajuan Ditolak');
  };

  const tandaiTte = async (jenis: 'KASUBAG' | 'KEPSTA', sudah: boolean) => {
    if (!detail) return;
    const kolom = jenis === 'KASUBAG' ? 'tte_kasubag_at' : 'tte_kepsta_at';
    await ubahStatus(detail, 'MENUNGGU_TTE', { [kolom]: sudah ? new Date().toISOString() : null },
      `${sudah ? 'TTE' : 'BATAL_TTE'}_${jenis}`, undefined, sudah ? 'TTE Ditandai' : 'Tanda TTE Dibatalkan');
  };

  const selesaikan = async () => {
    if (!detail) return;
    if (!detail.tteKasubagAt || !detail.tteKepsatAt) { setGalat('Tandai dulu bahwa Kasubag TU dan Kepala Stasiun sudah menandatangani (TTE).'); return; }
    if (!/^https?:\/\//i.test(linkDrive.trim())) { setGalat('Isi link Drive yang valid (diawali https://).'); return; }
    await ubahStatus(detail, 'MENUNGGU_TTE', { status: 'SELESAI', link_drive: linkDrive.trim() }, 'SELESAI', linkDrive.trim(), 'Cuti Selesai',
      detail.jenis === 'TAHUNAN' ? `Saldo ${detail.nama} berkurang ${detail.jumlahHari} hari.` : undefined);
  };

  const catatKeputusan = async () => {
    if (!detail) return;
    if (catatan.trim().length < 3) { setGalat('Isi catatan keputusan agar jelas untuk pegawai.'); return; }
    const label = { PERUBAHAN: 'Perubahan', DITANGGUHKAN: 'Ditangguhkan', TIDAK_DISETUJUI: 'Tidak disetujui' }[keputusanJenis];
    if (!window.confirm(`Catat keputusan "${label}" dari ${keputusanDari === 'KASUBAG' ? 'Kasubag TU' : 'Kepala Stasiun'}? Status pengajuan akan berubah dan saldo dikembalikan.`)) return;
    const status: StatusCuti = keputusanJenis === 'DITANGGUHKAN' ? 'DITANGGUHKAN' : keputusanJenis === 'PERUBAHAN' ? 'PERLU_REVISI' : 'DITOLAK';
    const kolom = keputusanDari === 'KASUBAG' ? 'keputusan_kasubag' : 'keputusan_kepsta';
    await ubahStatus(detail, 'MENUNGGU_TTE', { status, [kolom]: label, catatan_admin: catatan.trim() }, `KEPUTUSAN_${keputusanDari}_${keputusanJenis}`, catatan.trim(), 'Keputusan Dicatat', 'Jangan lupa mengonfirmasi ke pegawai.');
  };

  // ---- Cuti manual yang masih menunggu persetujuan (keputusan diambil di luar aplikasi)
  const setujuiManual = async () => {
    if (!detail) return;
    const link = linkDrive.trim();
    if (link && !/^https?:\/\//i.test(link)) { setGalat('Link Drive harus diawali https:// (atau kosongkan).'); return; }
    const no = nomor.trim();
    if (no) {
      const dupe = pengajuan.find(x => x.id !== detail.id && (x.nomorSurat || '').trim().toLowerCase() === no.toLowerCase());
      if (dupe) { setGalat(`Nomor surat ini sudah dipakai untuk pengajuan ${dupe.nama}.`); return; }
    }
    if (!window.confirm(`Tandai cuti ${detail.nama} sudah DISETUJUI?${detail.jenis === 'TAHUNAN' ? ` Saldo terpotong ${detail.jumlahHari} hari.` : ''}`)) return;
    const ok = await ubahStatus(detail, 'MENUNGGU_TTE', {
      status: 'SELESAI', link_drive: link || null, nomor_surat: no || detail.nomorSurat || null,
      tanggal_surat: no ? (tglSurat || null) : (detail.tanggalSurat || null)
    }, 'DISETUJUI_MANUAL', catatan.trim() || undefined, 'Cuti Disetujui',
      detail.jenis === 'TAHUNAN' ? `Saldo ${detail.nama} terpotong ${detail.jumlahHari} hari.` : undefined);
    if (ok) setCatatan('');
  };

  const tolakManual = async () => {
    if (!detail) return;
    if (catatan.trim().length < 3) { setGalat('Isi catatan keputusan agar jelas untuk pegawai.'); return; }
    const ditangguhkan = keputusanJenis === 'DITANGGUHKAN';
    if (!window.confirm(`Tandai cuti ${detail.nama} ${ditangguhkan ? 'DITANGGUHKAN' : 'TIDAK DISETUJUI'}? Saldo yang dicadangkan dikembalikan.`)) return;
    const ok = await ubahStatus(detail, 'MENUNGGU_TTE', {
      status: ditangguhkan ? 'DITANGGUHKAN' : 'DITOLAK',
      keputusan_kepsta: ditangguhkan ? 'Ditangguhkan' : 'Tidak disetujui', catatan_admin: catatan.trim()
    }, ditangguhkan ? 'DITANGGUHKAN_MANUAL' : 'TIDAK_DISETUJUI_MANUAL', catatan.trim(), 'Keputusan Dicatat', 'Saldo dikembalikan. Jangan lupa mengonfirmasi ke pegawai.');
    if (ok) setCatatan('');
  };

  const batalkanSelesai = async () => {
    if (!detail) return;
    if (catatan.trim().length < 3) { setGalat('Isi alasan pembatalan (tercatat di riwayat).'); return; }
    if (!window.confirm(`Batalkan cuti ${detail.nama} yang sudah selesai? Saldo cuti tahunan akan dikembalikan.`)) return;
    await ubahStatus(detail, 'SELESAI', { status: 'DIBATALKAN', catatan_admin: catatan.trim() }, 'DIBATALKAN_SETELAH_SELESAI', catatan.trim(), 'Cuti Dibatalkan',
      detail.jenis === 'TAHUNAN' ? 'Saldo dikembalikan.' : undefined);
  };

  const simpanLink = async () => {
    if (!detail) return;
    if (!/^https?:\/\//i.test(linkDrive.trim())) { setGalat('Isi link Drive yang valid (diawali https://).'); return; }
    await ubahStatus(detail, 'SELESAI', { link_drive: linkDrive.trim() }, 'LINK_DIPERBARUI', linkDrive.trim(), 'Link Diperbarui');
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2"><FileCheck2 className="w-5 h-5 text-blue-700" />Proses Cuti Pegawai</h2>
          <button onClick={() => setBukaCatat(true)} className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-900 border border-blue-300 bg-blue-50 hover:bg-blue-100 rounded-xl px-3 py-2 cursor-pointer">
            <ClipboardPlus className="w-4 h-4" />Catat Cuti Manual
          </button>
        </div>
        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
          Alur: cek kelengkapan dan saldo → isi nomor surat → teruskan → unduh PDF untuk TTE Kasubag TU dan Kepala Stasiun → tandai TTE → isi link Drive → selesai.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 text-xs font-bold">
        {(Object.keys(FILTER_LABEL) as Filter[]).map(f => (
          <button key={f} onClick={() => { setFilter(f); setTerpilih(null); }} className={`px-3 py-2 rounded-xl border cursor-pointer ${filter === f ? 'bg-blue-900 text-white border-blue-900' : 'bg-white text-slate-700 border-slate-300'}`}>
            {FILTER_LABEL[f]} ({hitungJumlah(f)})
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-5 gap-4">
        <div className="lg:col-span-2 space-y-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari nama / NIP / nomor surat" className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-blue-600" />
          </div>
          {daftar.length === 0 && <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-sm text-slate-500">Tidak ada pengajuan.</div>}
          {daftar.map(p => (
            <button key={p.id} onClick={() => setTerpilih(p.id)} className={`w-full text-left bg-white border rounded-xl p-3 cursor-pointer transition ${terpilih === p.id ? 'border-blue-700 ring-2 ring-blue-200' : 'border-slate-200 hover:bg-slate-50'}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="text-sm font-extrabold text-slate-900">{p.nama}</div>
                <span className={`text-[9px] font-black px-2 py-0.5 rounded-full border whitespace-nowrap ${STATUS_CUTI_WARNA[p.status]}`}>{labelStatusCuti(p)}</span>
              </div>
              <div className="text-xs text-slate-600">{JENIS_CUTI[p.jenis].label} · {p.jumlahHari} hari{p.sumber === 'MANUAL' && <span className="ml-1.5 text-[9px] font-black text-blue-800 bg-blue-50 border border-blue-200 rounded-full px-1.5 py-0.5">MANUAL</span>}</div>
              <div className="text-[11px] text-slate-500">{formatTanggalCuti(p.tanggalPotong)}</div>
              {p.nomorSurat && <div className="text-[10px] text-slate-400">No. {p.nomorSurat}</div>}
            </button>
          ))}
        </div>

        <div className="lg:col-span-3">
          {!detail ? (
            <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center text-sm text-slate-400">Pilih pengajuan untuk diproses.</div>
          ) : (
            <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-lg font-black text-slate-900">{detail.nama}</div>
                  <div className="text-xs text-slate-500">{detail.jabatan} · NIP {detail.nip} · Tim {detail.tim || detail.unitKerja} · {detail.statusPegawai}</div>
                </div>
                <span className={`text-[10px] font-black px-2.5 py-1 rounded-full border ${STATUS_CUTI_WARNA[detail.status]}`}>{labelStatusCuti(detail)}</span>
              </div>

              <dl className="grid grid-cols-2 gap-3 text-xs">
                <div><dt className="font-bold text-slate-400 uppercase text-[10px]">Jenis</dt><dd className="font-semibold text-slate-800">{JENIS_CUTI[detail.jenis].label}</dd></div>
                <div><dt className="font-bold text-slate-400 uppercase text-[10px]">Lama</dt><dd className="font-semibold text-slate-800">{detail.jumlahHari} hari kerja</dd></div>
                <div className="col-span-2"><dt className="font-bold text-slate-400 uppercase text-[10px]">Tanggal</dt><dd className="font-semibold text-slate-800">{formatTanggalCuti(detail.tanggalPotong)}</dd></div>
                <div><dt className="font-bold text-slate-400 uppercase text-[10px]">Alasan</dt><dd className="text-slate-800">{detail.alasan || '-'}</dd></div>
                <div><dt className="font-bold text-slate-400 uppercase text-[10px]">Tujuan</dt><dd className="text-slate-800">{detail.tujuan || '-'}</dd></div>
                <div><dt className="font-bold text-slate-400 uppercase text-[10px]">No. HP</dt><dd className="text-slate-800">{detail.noHp || '-'}</dd></div>
                <div><dt className="font-bold text-slate-400 uppercase text-[10px]">Cuti sebelumnya</dt><dd className="text-slate-800">{detail.cutiSebelumnya || '-'}</dd></div>
                {(detail.katimCatatan || '').startsWith('Pengajuan ulang') && <div className="col-span-2 text-amber-900 bg-amber-50 border border-amber-300 rounded-lg p-2"><b>Pengajuan ulang:</b> {detail.katimCatatan}</div>}
                {detail.katimNama && <div className="col-span-2"><dt className="font-bold text-slate-400 uppercase text-[10px]">Persetujuan Katim</dt><dd className="text-slate-800">{detail.katimNama} · {fmtWaktu(detail.katimAt)}{detail.katimCatatan && !detail.katimCatatan.startsWith('Pengajuan ulang') ? ` · "${detail.katimCatatan}"` : ''}{(detail.katimCatatan || '').startsWith('Pengajuan ulang') ? ' (dibawa dari persetujuan sebelumnya)' : ''}</dd></div>}
              </dl>

              {saldoInfo && (
                <div className={`text-xs rounded-xl border p-3 ${saldoKurang ? 'bg-rose-50 border-rose-300 text-rose-900' : 'bg-emerald-50 border-emerald-200 text-emerald-900'}`}>
                  {saldoInfo.map(s => (
                    <div key={s.tahun}>
                      Saldo {s.tahun}: {s.sisaSebelum === null ? <b>belum diinput</b> : <>sisa sebelum cuti ini <b>{s.sisaSebelum}</b> hari, dipakai <b>{s.butuh}</b> hari, sisa setelahnya <b>{s.sisaSebelum - s.butuh}</b> hari</>}
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap gap-2 items-center">
                {detail.lampiranUrl && <BerkasLink url={detail.lampiranUrl} className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-800 border border-blue-200 bg-blue-50 rounded-lg px-3 py-1.5 cursor-pointer"><Paperclip className="w-3.5 h-3.5" />{detail.lampiranNama || 'Lampiran'}</BerkasLink>}
                {detail.sumber !== 'MANUAL' && <button disabled={sibuk} onClick={() => unduh(detail, detail.status === 'MENUNGGU_ADMIN' || detail.status === 'MENUNGGU_KATIM')} className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-slate-800 hover:bg-slate-700 rounded-lg px-3 py-1.5 cursor-pointer disabled:opacity-50">
                  <Download className="w-3.5 h-3.5" />{sibuk ? 'Menyiapkan…' : (detail.status === 'MENUNGGU_ADMIN' || detail.status === 'MENUNGGU_KATIM') ? 'Pratinjau PDF' : 'Unduh PDF'}
                </button>}
              </div>

              {/* ---- MENUNGGU ADMIN */}
              {detail.status === 'MENUNGGU_ADMIN' && (
                <div className="space-y-3 border-t border-slate-200 pt-4">
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div><label className="block text-xs font-bold text-slate-700 mb-1">Nomor surat * (isi manual)</label>
                      <input value={nomor} onChange={(e) => setNomor(e.target.value)} placeholder="322/KP.09.02/II.5/XI/2026" className={inputCls} /></div>
                    <div><label className="block text-xs font-bold text-slate-700 mb-1">Tanggal surat *</label>
                      <input type="date" value={tglSurat} onChange={(e) => setTglSurat(e.target.value)} className={inputCls} /></div>
                  </div>
                  <div><label className="block text-xs font-bold text-slate-700 mb-1">Catatan (wajib bila menolak)</label>
                    <textarea rows={2} value={catatan} onChange={(e) => setCatatan(e.target.value)} className={inputCls} /></div>
                  <div className="text-[11px] text-slate-500">Pejabat penandatangan saat diteruskan: Kasubag TU <b>{aktifKasubag ? aktifKasubag.employeeNama : '(belum ditetapkan)'}</b>, Kepala Stasiun <b>{activeKepstaRecord ? activeKepstaRecord.employeeNama : '(belum ditetapkan)'}</b>.</div>
                  <div className="flex flex-wrap gap-2 justify-end">
                    <button onClick={tolak} disabled={sibuk} className="inline-flex items-center gap-1.5 text-sm font-bold text-rose-700 border border-rose-300 bg-rose-50 hover:bg-rose-100 rounded-xl px-4 py-2 cursor-pointer disabled:opacity-40"><XCircle className="w-4 h-4" />Tolak</button>
                    <button onClick={teruskan} disabled={sibuk} className="inline-flex items-center gap-1.5 text-sm font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-xl px-5 py-2 cursor-pointer disabled:opacity-40"><CheckCircle2 className="w-4 h-4" />Teruskan ke TTE</button>
                  </div>
                </div>
              )}

              {/* ---- CUTI MANUAL: MENUNGGU PERSETUJUAN */}
              {detail.status === 'MENUNGGU_TTE' && detail.sumber === 'MANUAL' && (
                <div className="space-y-4 border-t border-slate-200 pt-4">
                  <div className="text-xs bg-amber-50 border border-amber-300 rounded-xl p-3 text-amber-900 space-y-1">
                    <div><b>Cuti manual, menunggu persetujuan</b> · dicatat oleh {detail.adminNama || 'Admin'} · {fmtWaktu(detail.adminAt)}</div>
                    <div>Dasar: {detail.catatanAdmin || '-'}</div>
                    <div className="text-amber-800/80">Sudah tampil di kalender. {detail.jenis === 'TAHUNAN' ? <>Saldo <b>{detail.jumlahHari} hari dicadangkan</b>: terpotong bila disetujui, kembali bila tidak disetujui.</> : 'Jenis cuti ini tidak memotong saldo.'}</div>
                  </div>

                  <div className="rounded-xl border border-emerald-300 bg-emerald-50/40 p-3 space-y-2">
                    <div className="text-xs font-bold text-emerald-900">Sudah disetujui pimpinan?</div>
                    <div className="grid sm:grid-cols-2 gap-2">
                      <input value={nomor} onChange={(e) => setNomor(e.target.value)} placeholder="Nomor surat (opsional)" className={inputCls} />
                      <input type="date" value={tglSurat} onChange={(e) => setTglSurat(e.target.value)} title="Tanggal surat (dipakai bila nomor surat diisi)" className={inputCls} />
                    </div>
                    <input value={linkDrive} onChange={(e) => setLinkDrive(e.target.value)} placeholder="Link Drive surat cuti (opsional)" className={inputCls} />
                    <div className="flex justify-end">
                      <button onClick={setujuiManual} disabled={sibuk} className="inline-flex items-center gap-1.5 text-sm font-bold text-white bg-emerald-700 hover:bg-emerald-600 rounded-xl px-5 py-2 cursor-pointer disabled:opacity-40"><CheckCircle2 className="w-4 h-4" />Tandai Disetujui</button>
                    </div>
                  </div>

                  <details className="border border-orange-200 bg-orange-50/50 rounded-xl p-3">
                    <summary className="text-xs font-bold text-orange-900 cursor-pointer">Tidak disetujui / ditangguhkan?</summary>
                    <div className="mt-3 space-y-2">
                      <select value={keputusanJenis === 'DITANGGUHKAN' ? 'DITANGGUHKAN' : 'TIDAK_DISETUJUI'} onChange={(e) => setKeputusanJenis(e.target.value as typeof keputusanJenis)} className={inputCls}><option value="TIDAK_DISETUJUI">Tidak disetujui</option><option value="DITANGGUHKAN">Ditangguhkan</option></select>
                      <textarea rows={2} value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Catatan untuk pegawai (wajib)" className={inputCls} />
                      <button onClick={tolakManual} disabled={sibuk} className="text-xs font-bold text-white bg-orange-700 hover:bg-orange-600 rounded-lg px-4 py-2 cursor-pointer disabled:opacity-50">Catat keputusan</button>
                      <p className="text-[10px] text-slate-500">Cuti hilang dari kalender dan saldo yang dicadangkan dikembalikan.</p>
                    </div>
                  </details>
                </div>
              )}

              {/* ---- MENUNGGU TTE */}
              {detail.status === 'MENUNGGU_TTE' && detail.sumber !== 'MANUAL' && (
                <div className="space-y-4 border-t border-slate-200 pt-4">
                  <div className="text-xs bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1">
                    <div>No. surat: <b>{detail.nomorSurat}</b> · Tanggal: <b>{detail.tanggalSurat}</b></div>
                    <div>Diteruskan oleh {detail.adminNama} · {fmtWaktu(detail.adminAt)}</div>
                    <div className="text-slate-500">Unduh PDF di atas, kirim ke Kasubag TU dan Kepala Stasiun untuk TTE di luar aplikasi (urutan bebas), lalu tandai di bawah.</div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3">
                    {([['KASUBAG', 'Kasubag TU', detail.kasubagNama, detail.tteKasubagAt], ['KEPSTA', 'Kepala Stasiun', detail.kepstaNama, detail.tteKepsatAt]] as const).map(([k, label, nama, at]) => (
                      <div key={k} className={`rounded-xl border p-3 text-xs ${at ? 'bg-emerald-50 border-emerald-300' : 'bg-white border-slate-300'}`}>
                        <div className="font-bold text-slate-800 flex items-center gap-1.5"><Stamp className="w-3.5 h-3.5" />{label}</div>
                        <div className="text-slate-600">{nama || '-'}</div>
                        {at ? (
                          <div className="mt-2 flex items-center justify-between"><span className="text-emerald-800 font-bold">Sudah TTE · {fmtWaktu(at)}</span>
                            <button disabled={sibuk} onClick={() => tandaiTte(k, false)} className="text-[10px] font-bold text-slate-500 inline-flex items-center gap-1 cursor-pointer"><Undo2 className="w-3 h-3" />Batalkan</button></div>
                        ) : (
                          <button disabled={sibuk} onClick={() => tandaiTte(k, true)} className="mt-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-600 rounded-lg px-3 py-1.5 cursor-pointer disabled:opacity-50">Tandai sudah TTE</button>
                        )}
                      </div>
                    ))}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5"><Link2 className="w-3.5 h-3.5" />Link Drive PDF final *</label>
                    <input value={linkDrive} onChange={(e) => setLinkDrive(e.target.value)} placeholder="https://drive.google.com/..." className={inputCls} />
                    <p className="text-[10px] text-slate-400 mt-1">Pegawai akan melihat tombol unduh surat cuti dari link ini setelah status selesai.</p>
                  </div>
                  <div className="flex justify-end">
                    <button onClick={selesaikan} disabled={sibuk} className="inline-flex items-center gap-1.5 text-sm font-bold text-white bg-emerald-700 hover:bg-emerald-600 rounded-xl px-5 py-2 cursor-pointer disabled:opacity-40"><CheckCircle2 className="w-4 h-4" />Selesaikan Cuti</button>
                  </div>

                  <details className="border border-orange-200 bg-orange-50/50 rounded-xl p-3">
                    <summary className="text-xs font-bold text-orange-900 cursor-pointer">Pejabat memilih Perubahan / Ditangguhkan / Tidak Disetujui?</summary>
                    <div className="mt-3 space-y-2">
                      <div className="grid sm:grid-cols-2 gap-2">
                        <select value={keputusanDari} onChange={(e) => setKeputusanDari(e.target.value as 'KASUBAG' | 'KEPSTA')} className={inputCls}><option value="KASUBAG">Dari Kasubag TU</option><option value="KEPSTA">Dari Kepala Stasiun</option></select>
                        <select value={keputusanJenis} onChange={(e) => setKeputusanJenis(e.target.value as typeof keputusanJenis)} className={inputCls}><option value="TIDAK_DISETUJUI">Tidak disetujui</option><option value="DITANGGUHKAN">Ditangguhkan</option><option value="PERUBAHAN">Perubahan</option></select>
                      </div>
                      <textarea rows={2} value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Catatan untuk pegawai (wajib)" className={inputCls} />
                      <button onClick={catatKeputusan} disabled={sibuk} className="text-xs font-bold text-white bg-orange-700 hover:bg-orange-600 rounded-lg px-4 py-2 cursor-pointer disabled:opacity-50">Catat keputusan</button>
                      <p className="text-[10px] text-slate-500">Status berubah dan saldo kembali. Konfirmasi ke pegawai secara langsung.</p>
                    </div>
                  </details>
                </div>
              )}

              {/* ---- SELESAI */}
              {detail.status === 'SELESAI' && (
                <div className="space-y-3 border-t border-slate-200 pt-4">
                  {detail.sumber === 'MANUAL' ? (
                    <div className="text-xs bg-blue-50 border border-blue-200 rounded-xl p-3 text-blue-900">
                      <b>Dicatat manual</b> oleh {detail.adminNama || 'Admin'} · {fmtWaktu(detail.adminAt)}{detail.nomorSurat ? <> · No. surat <b>{detail.nomorSurat}</b></> : null}
                      <div className="text-blue-800/80 mt-0.5">Dasar: {detail.catatanAdmin || '-'}</div>
                    </div>
                  ) : (
                    <div className="text-xs bg-emerald-50 border border-emerald-200 rounded-xl p-3">No. surat <b>{detail.nomorSurat}</b> · TTE Kasubag {fmtWaktu(detail.tteKasubagAt)} · TTE Kepsta {fmtWaktu(detail.tteKepsatAt)}</div>
                  )}
                  <div className="flex gap-2">
                    <input value={linkDrive} onChange={(e) => setLinkDrive(e.target.value)} placeholder="Link Drive" className={inputCls} />
                    <button onClick={simpanLink} disabled={sibuk || linkDrive.trim() === (detail.linkDrive || '')} className="text-xs font-bold text-white bg-blue-900 rounded-xl px-4 cursor-pointer disabled:opacity-40">Simpan link</button>
                  </div>
                  <details className="border border-rose-200 bg-rose-50/50 rounded-xl p-3">
                    <summary className="text-xs font-bold text-rose-900 cursor-pointer">Batalkan cuti yang sudah selesai</summary>
                    <div className="mt-3 space-y-2">
                      <textarea rows={2} value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Alasan pembatalan (tercatat di riwayat)" className={inputCls} />
                      <button onClick={batalkanSelesai} disabled={sibuk} className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-rose-700 hover:bg-rose-600 rounded-lg px-4 py-2 cursor-pointer disabled:opacity-50"><Ban className="w-3.5 h-3.5" />Batalkan dan kembalikan saldo</button>
                    </div>
                  </details>
                </div>
              )}

              {['DITOLAK', 'DIBATALKAN', 'DITANGGUHKAN', 'PERLU_REVISI'].includes(detail.status) && (detail.catatanAdmin || detail.katimCatatan) && (
                <div className="text-xs bg-orange-50 border border-orange-200 rounded-lg p-3 text-orange-900">{detail.catatanAdmin || detail.katimCatatan}</div>
              )}

              {galat && <div className="flex gap-1.5 text-xs font-semibold text-rose-700"><AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />{galat}</div>}

              <button onClick={bukaDaftarJejak} className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 cursor-pointer">{bukaJejak ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}Riwayat proses</button>
              {bukaJejak && (
                <ol className="text-xs border-l-2 border-slate-200 pl-3 space-y-1.5">
                  {jejak.length === 0 ? <li className="text-slate-400">Memuat…</li> : jejak.map(j => (
                    <li key={j.id}><span className="font-bold text-slate-700">{j.aksi.replace(/_/g, ' ')}</span> · {j.oleh} <span className="text-slate-400">({fmtWaktu(j.createdAt)})</span>{j.catatan && <div className="text-slate-500">"{j.catatan}"</div>}</li>
                  ))}
                </ol>
              )}
            </div>
          )}
        </div>
      </div>

      {bukaCatat && (
        <CatatCutiManual
          pegawaiList={pegawaiList}
          pengajuan={pengajuan}
          saldoBaselines={saldoBaselines}
          libur={libur}
          adminName={adminName}
          onClose={() => setBukaCatat(false)}
          onSaved={(id, nama, disetujui) => {
            setBukaCatat(false);
            setFilter(disetujui ? 'selesai' : 'tindakan');
            setTerpilih(id);
            onRefreshData();
            onShowSuccess({ title: 'Cuti Dicatat', message: disetujui ? `Cuti ${nama} tercatat sebagai Selesai dan sudah tampil di kalender.` : `Cuti ${nama} tercatat sebagai Menunggu Persetujuan. Saldo dicadangkan. Tandai Disetujui / Tidak Disetujui setelah ada keputusan.`, badge: 'CATAT CUTI MANUAL', type: 'success' });
          }}
        />
      )}
    </div>
  );
};
