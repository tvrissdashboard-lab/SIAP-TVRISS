import React, { useEffect, useMemo, useState } from 'react';
import { CalendarPlus, History, Wallet, AlertTriangle, CheckCircle2, Paperclip, Ban, ChevronDown, ChevronUp, ExternalLink, Route } from 'lucide-react';
import {
  Pegawai, KatimAccessRecord, LiburNasional, SaldoCutiAwal, PengajuanCuti, JenisCuti, CutiRiwayat, getTimPegawai
} from '../types';
import { Storage } from '../lib/storage';
import { getEffectiveTmt } from '../lib/tmt';
import {
  JENIS_CUTI, jenisTersedia, hitungHariCuti, formatTanggalCuti, formatTanggalPanjang, hitungPemakaian,
  hitungSaldoTahun, validasiPengajuan, cutiSebelumnyaText, hariIniISO, tambahHari, BATAS_MUNDUR_HARI
} from '../lib/cutiRules';
import { STATUS_CUTI_LABEL, labelStatusCuti, STATUS_CUTI_WARNA, langkahProgres, fmtWaktu } from '../lib/cutiUi';
import { kompresGambar } from '../lib/gambar';
import { TandaTanganInput } from './TandaTanganInput';

interface Props {
  currentPegawai: Pegawai | null;
  katimRecords: KatimAccessRecord[];
  libur: LiburNasional[];
  saldoBaselines: SaldoCutiAwal[];
  pengajuanSaya: PengajuanCuti[];
  onRefreshData: () => void;
  onShowSuccess: (data: { title: string; message?: string; badge?: string; type?: 'success' | 'approval' | 'info' }) => void;
}

const MAKS_UKURAN_PDF = 2 * 1024 * 1024;
const inputCls = 'w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 font-medium focus:border-blue-600 focus:bg-white focus:outline-none disabled:opacity-60';

const Kartu: React.FC<{ label: string; nilai: React.ReactNode; warna?: string; catatan?: string }> = ({ label, nilai, warna = 'text-slate-900', catatan }) => (
  <div className="bg-white border border-slate-200 rounded-xl p-3">
    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</div>
    <div className={`text-2xl font-black ${warna}`}>{nilai}</div>
    {catatan && <div className="text-[10px] text-slate-400">{catatan}</div>}
  </div>
);

export const PengajuanCutiView: React.FC<Props> = ({
  currentPegawai, katimRecords, libur, saldoBaselines, pengajuanSaya, onRefreshData, onShowSuccess
}) => {
  const [tab, setTab] = useState<'ajukan' | 'riwayat'>('ajukan');
  const tahunIni = new Date().getFullYear();
  const hariIni = hariIniISO();

  const status = currentPegawai?.statusPegawai;
  const tersedia = useMemo(() => jenisTersedia(status), [status]);

  // ---- saldo
  const tmtInfo = currentPegawai ? getEffectiveTmt(currentPegawai) : null;
  const pemakaian = useMemo(() => hitungPemakaian(pengajuanSaya), [pengajuanSaya]);
  const saldo = useMemo(() => hitungSaldoTahun({
    tahun: tahunIni, statusPegawai: status, tmtYear: tmtInfo ? tmtInfo.year : null, baselines: saldoBaselines, pemakaian
  }), [tahunIni, status, tmtInfo, saldoBaselines, pemakaian]);

  // ---- form
  const [jenis, setJenis] = useState<JenisCuti>('TAHUNAN');
  const [alasan, setAlasan] = useState('');
  const [tujuan, setTujuan] = useState('');
  const [mulai, setMulai] = useState('');
  const [selesai, setSelesai] = useState('');
  const [noHp, setNoHp] = useState(currentPegawai?.noHp || '');
  const [lampiran, setLampiran] = useState<File | null>(null);
  const [kirim, setKirim] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [ulangDari, setUlangDari] = useState<PengajuanCuti | null>(null);
  const [sudahBeritahuKatim, setSudahBeritahuKatim] = useState(false);

  const ajukanUlang = (p: PengajuanCuti) => {
    setUlangDari(p); setJenis(p.jenis); setAlasan(p.jenis === 'SAKIT' ? '' : p.alasan); setTujuan(p.tujuan);
    setMulai(''); setSelesai(''); setLampiran(null); setGalat(null); setSudahBeritahuKatim(false); setTab('ajukan');
  };

  useEffect(() => { if (currentPegawai?.noHp && !noHp) setNoHp(currentPegawai.noHp); /* eslint-disable-next-line */ }, [currentPegawai?.noHp]);
  useEffect(() => { if (!tersedia.includes(jenis)) setJenis(tersedia[0]); }, [tersedia, jenis]);

  const cfg = JENIS_CUTI[jenis];

  // tanda tangan tersimpan
  const [ttd, setTtd] = useState<string | null>(null);
  const [ttdMuat, setTtdMuat] = useState(true);
  const [ttdSimpan, setTtdSimpan] = useState(false);
  useEffect(() => {
    if (!currentPegawai) return; let batal = false;
    Storage.getTandaTangan(currentPegawai.id).then(v => { if (!batal) { setTtd(v); setTtdMuat(false); } });
    return () => { batal = true; };
  }, [currentPegawai?.id]);

  // ---- hitung & validasi langsung
  const hitung = useMemo(() => (mulai && selesai ? hitungHariCuti(mulai, selesai, libur) : null), [mulai, selesai, libur]);
  const validasi = useMemo(() => {
    if (!hitung || !currentPegawai) return null;
    return validasiPengajuan({ jenis, pegawai: currentPegawai, mulai, selesai, hitung, pengajuanSaya, baselines: saldoBaselines, pemakaian });
  }, [hitung, jenis, currentPegawai, mulai, selesai, pengajuanSaya, saldoBaselines, pemakaian]);
  // Sisa saldo per tahun setelah cuti ini (cuti di tahun depan memakai saldo tahun depan)
  const sisaSetelah = useMemo(() => {
    if (!hitung || hitung.error) return [] as { tahun: number; sisa: number }[];
    const perTahun = new Map<number, number>();
    hitung.tanggalPotong.forEach(t => { const y = parseInt(t.slice(0, 4), 10); perTahun.set(y, (perTahun.get(y) || 0) + 1); });
    return Array.from(perTahun.entries()).flatMap(([y, butuh]) => {
      const s = hitungSaldoTahun({ tahun: y, statusPegawai: status, tmtYear: tmtInfo ? tmtInfo.year : null, baselines: saldoBaselines, pemakaian });
      return s ? [{ tahun: y, sisa: s.sisaEfektif - butuh }] : [];
    });
  }, [hitung, status, tmtInfo, saldoBaselines, pemakaian]);
  const cutiSebelumnya = useMemo(() => cutiSebelumnyaText(pengajuanSaya, mulai || hariIni), [pengajuanSaya, mulai, hariIni]);

  // ---- rute persetujuan
  const tim = currentPegawai ? getTimPegawai(currentPegawai) : '';
  const katimAktif = katimRecords.find(r => r.status === 'AKTIF' && r.tim === tim) || null;
  const sayaKatim = !!katimAktif && !!currentPegawai && katimAktif.employeeId === currentPegawai.id;
  // Pengajuan ulang akibat Ditangguhkan/Perubahan dari pejabat: langsung ke Admin (pegawai sudah memberi tahu Katim)
  const ulangLangsung = !!ulangDari && (ulangDari.status === 'DITANGGUHKAN' || ulangDari.status === 'PERLU_REVISI');
  const langsungAdmin = !cfg.perluKatim || sayaKatim || ulangLangsung;
  const katimHilang = cfg.perluKatim && !katimAktif && !langsungAdmin;
  const alasanLangsung = !cfg.perluKatim ? 'Cuti sakit langsung diproses Admin SDM.' : 'Anda adalah Katim tim ini, pengajuan langsung ke Admin SDM.';

  if (!currentPegawai) {
    return <div className="bg-white border border-slate-200 rounded-2xl p-6 text-sm text-slate-600">Akun ini belum terhubung ke data pegawai, sehingga belum bisa mengajukan cuti.</div>;
  }

  const lampiranOk = !cfg.lampiranWajib || !!lampiran;
  const ttdOk = !cfg.perluFormPengajuan || !!ttd;
  const alasanOk = jenis === 'SAKIT' || alasan.trim().length >= 3;
  const tujuanOk = !cfg.perluFormPengajuan || tujuan.trim().length >= 2;
  const hpOk = noHp.replace(/\D/g, '').length >= 9;
  const bisaKirim = !!hitung && !hitung.error && !!validasi && validasi.errors.length === 0 && lampiranOk && ttdOk && alasanOk && tujuanOk && hpOk && !katimHilang && (!ulangLangsung || sudahBeritahuKatim) && !kirim;

  const pilihLampiran = (f: File | null) => {
    setGalat(null);
    if (!f) { setLampiran(null); return; }
    const ok = f.type.startsWith('image/') || f.type === 'application/pdf';
    if (!ok) { setGalat('Lampiran harus berupa foto atau PDF.'); return; }
    if (f.type === 'application/pdf' && f.size > MAKS_UKURAN_PDF) { setGalat('Ukuran PDF maksimal 2 MB. Gunakan foto atau kecilkan PDF-nya.'); return; }
    setLampiran(f);
  };

  const simpanTtd = async (dataUrl: string) => {
    setTtdSimpan(true);
    const ok = await Storage.saveTandaTangan(currentPegawai.id, dataUrl);
    setTtdSimpan(false);
    if (ok) setTtd(dataUrl); else setGalat('Gagal menyimpan tanda tangan. Pastikan migration 005 sudah dijalankan.');
  };

  const kirimPengajuan = async () => {
    if (!bisaKirim || !hitung) return;
    setKirim(true); setGalat(null);
    try {
      let lampiranUrl: string | undefined, lampiranNama: string | undefined;
      if (lampiran) {
        const kecil = await kompresGambar(lampiran);
        const up = await Storage.uploadLampiranFile(kecil, currentPegawai.id);
        if (up.error || !up.url) { setGalat(up.error || 'Gagal mengunggah lampiran.'); return; }
        lampiranUrl = up.url; lampiranNama = kecil.name;
      }
      const sekarang = new Date().toISOString();
      const pengajuan: PengajuanCuti = {
        id: `CUTI_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        employeeId: currentPegawai.id, nama: currentPegawai.nama, nip: currentPegawai.nip, jabatan: currentPegawai.jabatan,
        unitKerja: currentPegawai.unitKerja, tim, statusPegawai: currentPegawai.statusPegawai,
        jenis, alasan: cfg.alasanOtomatis || alasan.trim(), tujuan: cfg.perluFormPengajuan ? tujuan.trim() : '',
        tanggalMulai: mulai, tanggalSelesai: selesai, tanggalPotong: hitung.tanggalPotong, jumlahHari: hitung.jumlahHari,
        cutiSebelumnya, noHp: noHp.trim(), lampiranUrl, lampiranNama,
        status: langsungAdmin ? 'MENUNGGU_ADMIN' : 'MENUNGGU_KATIM',
        katimCatatan: ulangLangsung && ulangDari ? `Pengajuan ulang dari cuti ${formatTanggalCuti(ulangDari.tanggalPotong)} (${STATUS_CUTI_LABEL[ulangDari.status]}); pegawai menyatakan sudah memberi tahu Katim.` : undefined,
        // Pengajuan ulang: data & tanda tangan Katim dibawa dari persetujuan sebelumnya (tanpa persetujuan ulang)
        katimId: ulangLangsung ? ulangDari?.katimId : (!langsungAdmin ? katimAktif?.employeeId : undefined),
        katimNama: ulangLangsung ? ulangDari?.katimNama : (!langsungAdmin ? katimAktif?.employeeNama : undefined),
        katimNip: ulangLangsung ? ulangDari?.katimNip : (!langsungAdmin ? katimAktif?.employeeNip : undefined),
        katimJabatan: ulangLangsung ? ulangDari?.katimJabatan : (!langsungAdmin ? katimAktif?.employeeJabatan : undefined),
        katimJenis: ulangLangsung ? ulangDari?.katimJenis : (!langsungAdmin ? katimAktif?.jenis : undefined),
        katimAt: ulangLangsung ? ulangDari?.katimAt : undefined,
        createdAt: sekarang, updatedAt: sekarang
      };
      const ttdKatimLama = ulangLangsung && ulangDari?.katimNama ? (await Storage.getPengajuanCutiTtd(ulangDari.id)).ttdKatim || null : null;
      const res = await Storage.createPengajuanCuti(pengajuan, cfg.perluFormPengajuan ? ttd : null, ttdKatimLama);
      if (!res.success) { setGalat(res.message); return; }
      if (ulangLangsung && ulangDari) await Storage.addCutiRiwayat(pengajuan.id, 'DIAJUKAN_ULANG', currentPegawai.nama, 'PEGAWAI', `Pengajuan ulang dari ${formatTanggalCuti(ulangDari.tanggalPotong)} (${STATUS_CUTI_LABEL[ulangDari.status]}). Katim sudah diberi tahu pegawai.`);
      if (noHp.trim() !== (currentPegawai.noHp || '')) await Storage.updatePegawaiNoHp(currentPegawai.id, noHp.trim());

      onShowSuccess({
        title: 'Pengajuan Cuti Terkirim',
        message: langsungAdmin ? 'Pengajuan Anda diteruskan ke Admin SDM.' : `Pengajuan Anda menunggu persetujuan Katim (${katimAktif?.employeeNama}).`,
        badge: 'PENGAJUAN CUTI', type: 'success'
      });
      setAlasan(''); setTujuan(''); setMulai(''); setSelesai(''); setLampiran(null);
      setUlangDari(null); onRefreshData(); setTab('riwayat');
    } finally {
      setKirim(false);
    }
  };

  const saldoMerah = !!saldo && saldo.sisaEfektif <= 0;

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-sm">
        <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2"><CalendarPlus className="w-5 h-5 text-blue-700" />Pengajuan Cuti</h2>
        <p className="text-xs text-slate-500 mt-1">Pilih jenis cuti, isi tanggal, dan kirim. Saldo dan alur persetujuan dihitung otomatis.</p>
      </div>

      {/* Saldo */}
      <section>
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 mb-2"><Wallet className="w-3.5 h-3.5" />Saldo Cuti Tahunan {tahunIni}</h3>
        {saldo ? (
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
            <Kartu label="Bawaan" nilai={saldo.bawaan} />
            <Kartu label="Jatah tahun ini" nilai={saldo.jatah} />
            <Kartu label="Tambahan" nilai={saldo.tambahan} />
            <Kartu label="Terpakai" nilai={saldo.terpakai} />
            <Kartu label="Sedang diproses" nilai={saldo.reservasi} warna="text-amber-600" />
            <Kartu label="Sisa tersedia" nilai={saldo.sisaEfektif} warna={saldoMerah ? 'text-rose-600' : 'text-emerald-600'} catatan="hari kerja" />
          </div>
        ) : (
          <div className="flex items-start gap-2 text-xs text-amber-900 bg-amber-50 border border-amber-300 rounded-xl p-3">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>Saldo cuti tahunan Anda belum diinput oleh Admin SDM, sehingga Cuti Tahunan belum bisa diajukan. Jenis cuti lain tetap bisa.</span>
          </div>
        )}
      </section>

      <div className="flex gap-2 text-sm font-bold">
        <button onClick={() => setTab('ajukan')} className={`flex items-center gap-1.5 px-4 py-2 rounded-xl border cursor-pointer ${tab === 'ajukan' ? 'bg-blue-900 text-white border-blue-900' : 'bg-white text-slate-700 border-slate-300'}`}><CalendarPlus className="w-4 h-4" />Ajukan Cuti</button>
        <button onClick={() => setTab('riwayat')} className={`flex items-center gap-1.5 px-4 py-2 rounded-xl border cursor-pointer ${tab === 'riwayat' ? 'bg-blue-900 text-white border-blue-900' : 'bg-white text-slate-700 border-slate-300'}`}><History className="w-4 h-4" />Riwayat Saya ({pengajuanSaya.length})</button>
      </div>

      {tab === 'ajukan' ? (
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-sm space-y-5">
          {ulangDari && (
            <div className="text-xs rounded-xl border border-amber-300 bg-amber-50 p-3 text-amber-900 flex items-start justify-between gap-3">
              <span><b>Pengajuan ulang</b> dari cuti {formatTanggalCuti(ulangDari.tanggalPotong)} ({STATUS_CUTI_LABEL[ulangDari.status]}). Pilih tanggal baru sesuai arahan, lalu kirim. Pengajuan lama tidak memotong saldo.{ulangLangsung && <> Pengajuan ulang ini <b>langsung ke Admin SDM</b>, tanpa persetujuan Katim, dan tanda tangan Katim dari persetujuan sebelumnya tetap dipakai di surat.</>}{ulangDari.catatanAdmin && <> Catatan Admin: "{ulangDari.catatanAdmin}"</>}</span>
              <button onClick={() => setUlangDari(null)} className="font-bold underline cursor-pointer shrink-0">Tutup</button>
            </div>
          )}

          {/* Jenis */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-2">1. Jenis cuti</label>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {tersedia.map(j => (
                <button key={j} type="button" onClick={() => { setJenis(j); setGalat(null); setLampiran(null); }}
                  className={`text-left rounded-xl border p-3 cursor-pointer transition ${jenis === j ? 'border-blue-700 bg-blue-50 ring-2 ring-blue-200' : 'border-slate-300 bg-white hover:bg-slate-50'}`}>
                  <div className="text-sm font-extrabold text-slate-900">{JENIS_CUTI[j].label}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">{JENIS_CUTI[j].petunjuk}</div>
                </button>
              ))}
            </div>
            {normalisasiPPPK(status) && <p className="text-[11px] text-slate-500 mt-2">Keperluan keluarga (misal istri melahirkan) diajukan sebagai <b>Cuti Tahunan</b>.</p>}
          </div>

          {/* Identitas */}
          <div className="grid md:grid-cols-3 gap-3">
            <div><label className="block text-xs font-bold text-slate-700 mb-1">Nama</label><input className={inputCls} value={currentPegawai.nama} disabled /></div>
            <div><label className="block text-xs font-bold text-slate-700 mb-1">NIP</label><input className={inputCls} value={currentPegawai.nip} disabled /></div>
            <div><label className="block text-xs font-bold text-slate-700 mb-1">Jabatan</label><input className={inputCls} value={currentPegawai.jabatan} disabled /></div>
          </div>

          {/* Tanggal */}
          <div className="grid md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">2. Tanggal mulai cuti *</label>
              <input type="date" className={inputCls} value={mulai} min={tambahHari(hariIni, -(BATAS_MUNDUR_HARI[jenis] ?? 0))}
                onChange={(e) => { setMulai(e.target.value); if (!selesai || selesai < e.target.value) setSelesai(e.target.value); }} />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Tanggal selesai cuti *</label>
              <input type="date" className={inputCls} value={selesai} min={mulai || undefined} onChange={(e) => setSelesai(e.target.value)} />
            </div>
          </div>

          {hitung && (
            <div className={`rounded-xl border p-3 text-xs space-y-2 ${validasi && validasi.errors.length ? 'border-rose-300 bg-rose-50/60' : 'border-emerald-200 bg-emerald-50/50'}`}>
              {hitung.error ? <div className="font-semibold text-rose-700">{hitung.error}</div> : (
                <>
                  <div className="font-bold text-slate-800">
                    {hitung.jumlahHari} hari kerja: <span className="font-semibold">{formatTanggalCuti(hitung.tanggalPotong)}</span>
                  </div>
                  <div className="text-slate-500">
                    {hitung.totalKalender} hari kalender, {hitung.akhirPekan} hari Sabtu/Minggu tidak dihitung
                    {hitung.hariLibur.length > 0 && <>, {hitung.hariLibur.length} hari libur tidak dihitung: {hitung.hariLibur.map(h => `${formatTanggalPanjang(h.tanggal)} (${h.keterangan})`).join('; ')}</>}.
                  </div>
                  {jenis === 'TAHUNAN' && validasi && validasi.errors.length === 0 && sisaSetelah.map(x => (
                    <div key={x.tahun} className="text-slate-600">Sisa saldo {x.tahun} setelah cuti ini (jika disetujui): <b>{x.sisa} hari</b>{x.tahun > tahunIni && <> (saldo {x.tahun} = sisa {tahunIni} + jatah 12, berlaku mulai 1 Januari)</>}.</div>
                  ))}
                </>
              )}
              {validasi?.errors.map((e, i) => <div key={i} className="flex gap-1.5 font-semibold text-rose-700"><AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />{e}</div>)}
              {validasi?.warnings.map((w, i) => <div key={i} className="flex gap-1.5 font-semibold text-amber-800"><AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />{w}</div>)}
            </div>
          )}

          {/* Isian */}
          {jenis !== 'SAKIT' && (
            <div className="grid md:grid-cols-2 gap-3">
              <div><label className="block text-xs font-bold text-slate-700 mb-1">3. Alasan cuti *</label>
                <textarea rows={2} className={inputCls} value={alasan} onChange={(e) => setAlasan(e.target.value)} placeholder="Contoh: Keperluan keluarga" /></div>
              <div><label className="block text-xs font-bold text-slate-700 mb-1">Tujuan / lokasi cuti *</label>
                <textarea rows={2} className={inputCls} value={tujuan} onChange={(e) => setTujuan(e.target.value)} placeholder="Contoh: Palembang" /></div>
            </div>
          )}
          <div className="grid md:grid-cols-2 gap-3">
            <div><label className="block text-xs font-bold text-slate-700 mb-1">No. HP aktif *</label>
              <input type="tel" inputMode="tel" className={inputCls} value={noHp} onChange={(e) => setNoHp(e.target.value)} placeholder="08xxxxxxxxxx" />
              <p className="text-[10px] text-slate-400 mt-1">Tersimpan di data Anda dan terisi otomatis pada pengajuan berikutnya.</p></div>
            <div><label className="block text-xs font-bold text-slate-700 mb-1">Cuti sebelumnya</label>
              <input className={inputCls} value={cutiSebelumnya} disabled />
              <p className="text-[10px] text-slate-400 mt-1">Terisi otomatis dari riwayat cuti Anda yang sudah selesai.</p></div>
          </div>

          {/* Lampiran */}
          {cfg.lampiranLabel && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5"><Paperclip className="w-3.5 h-3.5" />{cfg.lampiranLabel} *</label>
              <input type="file" accept="image/*,application/pdf" onChange={(e) => pilihLampiran(e.target.files?.[0] || null)}
                className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-900 file:text-white file:px-3 file:py-1.5 file:font-bold file:cursor-pointer" />
              <p className="text-[10px] text-slate-400 mt-1">Foto (otomatis diperkecil) atau PDF maksimal 2 MB. Hanya dilihat Admin SDM dan pejabat yang memproses.</p>
              {lampiran && <p className="text-xs text-emerald-700 font-semibold mt-1 flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" />{lampiran.name}</p>}
            </div>
          )}

          {/* Tanda tangan */}
          {cfg.perluFormPengajuan && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Tanda tangan pemohon *</label>
              {ttdMuat ? <div className="text-xs text-slate-400">Memuat…</div> : <TandaTanganInput tersimpan={ttd} onSimpan={simpanTtd} menyimpan={ttdSimpan} />}
            </div>
          )}

          {ulangLangsung && (
            <label className="flex items-start gap-2 text-xs font-semibold text-slate-800 bg-amber-50 border border-amber-300 rounded-xl p-3 cursor-pointer">
              <input type="checkbox" checked={sudahBeritahuKatim} onChange={(e) => setSudahBeritahuKatim(e.target.checked)} className="mt-0.5" />
              <span>Saya sudah memberi tahu Katim tentang perubahan jadwal cuti ini. *</span>
            </label>
          )}

          {/* Alur */}
          <div className="flex items-start gap-2 text-xs rounded-xl border border-slate-200 bg-slate-50 p-3">
            <Route className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
            {katimHilang ? (
              <span className="text-rose-700 font-semibold">Tim "{tim}" belum memiliki Katim aktif, sehingga pengajuan belum bisa dikirim. Hubungi Admin SDM.</span>
            ) : langsungAdmin ? (
              <span className="text-slate-700">{ulangLangsung ? 'Pengajuan ulang akibat penangguhan/perubahan, tidak perlu persetujuan Katim lagi.' : alasanLangsung} Alur: <b>Admin SDM → Kasubag TU → Kepala Stasiun</b>.</span>
            ) : (
              <span className="text-slate-700">Alur: <b>Katim ({katimAktif?.employeeNama}) → Admin SDM → Kasubag TU → Kepala Stasiun</b>.</span>
            )}
          </div>

          {galat && <div className="text-xs font-semibold text-rose-700">{galat}</div>}
          <div className="flex justify-end">
            <button onClick={kirimPengajuan} disabled={!bisaKirim}
              className="bg-blue-900 hover:bg-blue-800 text-white text-sm font-bold rounded-xl px-6 py-2.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">
              {kirim ? 'Mengirim…' : 'Kirim Pengajuan'}
            </button>
          </div>
        </div>
      ) : (
        <RiwayatSaya pengajuan={pengajuanSaya} onRefreshData={onRefreshData} onShowSuccess={onShowSuccess} pegawai={currentPegawai} onAjukanUlang={ajukanUlang} />
      )}
    </div>
  );
};

function normalisasiPPPK(status?: string): boolean {
  const s = (status || '').toUpperCase();
  return s === 'PPPK' || s === 'KONTRAK' || s === 'PPNPN';
}

// ------------------------------------------------------------------ Riwayat
const RiwayatSaya: React.FC<{
  pengajuan: PengajuanCuti[]; pegawai: Pegawai; onRefreshData: () => void; onShowSuccess: Props['onShowSuccess']; onAjukanUlang: (p: PengajuanCuti) => void;
}> = ({ pengajuan, pegawai, onRefreshData, onShowSuccess, onAjukanUlang }) => {
  const [buka, setBuka] = useState<string | null>(null);
  const [jejak, setJejak] = useState<CutiRiwayat[]>([]);
  const [sibuk, setSibuk] = useState(false);

  const toggle = async (id: string) => {
    if (buka === id) { setBuka(null); return; }
    setBuka(id); setJejak([]); setJejak(await Storage.getCutiRiwayat(id));
  };

  const batalkan = async (p: PengajuanCuti) => {
    if (!window.confirm('Batalkan pengajuan cuti ini?')) return;
    setSibuk(true);
    const res = await Storage.updateStatusCuti(p.id, p.status, { status: 'DIBATALKAN' }, 'DIBATALKAN', pegawai.nama, 'PEGAWAI');
    setSibuk(false);
    if (res.success) { onRefreshData(); onShowSuccess({ title: 'Pengajuan Dibatalkan', badge: 'PENGAJUAN CUTI', type: 'info' }); }
    else alert(res.message);
  };

  if (pengajuan.length === 0) return <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">Belum ada pengajuan cuti.</div>;

  return (
    <div className="space-y-3">
      {pengajuan.map(p => {
        const cfg = JENIS_CUTI[p.jenis];
        const langkah = langkahProgres(cfg.perluKatim && !!p.katimId);
        const idx = langkah.findIndex(l => l.kunci === p.status);
        const berhenti = ['DITOLAK', 'DIBATALKAN', 'DITANGGUHKAN', 'PERLU_REVISI'].includes(p.status);
        const bisaBatal = p.status === 'MENUNGGU_KATIM' || p.status === 'MENUNGGU_ADMIN';
        return (
          <div key={p.id} className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-sm space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-sm font-extrabold text-slate-900">{cfg.label}{p.nomorSurat && <span className="ml-2 text-[11px] font-semibold text-slate-500">No. {p.nomorSurat}</span>}</div>
                <div className="text-xs text-slate-600">{formatTanggalCuti(p.tanggalPotong)} · <b>{p.jumlahHari} hari kerja</b></div>
                <div className="text-[10px] text-slate-400">Diajukan {fmtWaktu(p.createdAt)}</div>
              </div>
              <span className={`text-[10px] font-black px-2.5 py-1 rounded-full border ${STATUS_CUTI_WARNA[p.status]}`}>{labelStatusCuti(p)}</span>
            </div>

            {!berhenti && p.sumber !== 'MANUAL' && (
              <div className="flex items-center gap-1 text-[10px] font-bold">
                {langkah.map((l, i) => (
                  <React.Fragment key={l.kunci}>
                    <span className={`px-2 py-1 rounded-full ${i < idx || p.status === 'SELESAI' ? 'bg-emerald-100 text-emerald-800' : i === idx ? 'bg-blue-900 text-white' : 'bg-slate-100 text-slate-400'}`}>{l.label}</span>
                    {i < langkah.length - 1 && <span className="text-slate-300">›</span>}
                  </React.Fragment>
                ))}
              </div>
            )}

            {p.status === 'DITOLAK' && p.katimCatatan && !p.katimCatatan.startsWith('Pengajuan ulang') && <div className="text-xs bg-rose-50 border border-rose-200 rounded-lg p-2 text-rose-900"><b>Alasan penolakan:</b> {p.katimCatatan}</div>}
            {p.catatanAdmin && berhenti && <div className="text-xs bg-orange-50 border border-orange-200 rounded-lg p-2 text-orange-900"><b>Catatan Admin SDM:</b> {p.catatanAdmin}</div>}

            {p.sumber === 'MANUAL' && <div className="text-xs bg-blue-50 border border-blue-200 rounded-lg p-2 text-blue-900">Cuti ini <b>dicatat oleh Admin SDM</b> dari pengajuan di luar aplikasi{p.status === 'MENUNGGU_TTE' ? <> dan <b>masih menunggu persetujuan</b>. Saldo sudah dicadangkan, dan akan dikembalikan bila tidak disetujui.</> : p.status === 'SELESAI' ? ' dan sudah disetujui.' : '.'}</div>}

            <div className="flex flex-wrap items-center gap-2">
              {p.status === 'SELESAI' && p.linkDrive && (
                <a href={p.linkDrive} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 rounded-lg px-3 py-1.5"><ExternalLink className="w-3.5 h-3.5" />Unduh surat cuti</a>
              )}
              {['DITANGGUHKAN', 'PERLU_REVISI', 'DITOLAK'].includes(p.status) && <button onClick={() => onAjukanUlang(p)} className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-lg px-3 py-1.5 cursor-pointer"><CalendarPlus className="w-3.5 h-3.5" />Ajukan ulang</button>}
              {bisaBatal && <button disabled={sibuk} onClick={() => batalkan(p)} className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-700 border border-rose-300 bg-rose-50 hover:bg-rose-100 rounded-lg px-3 py-1.5 cursor-pointer disabled:opacity-50"><Ban className="w-3.5 h-3.5" />Batalkan</button>}
              <button onClick={() => toggle(p.id)} className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 cursor-pointer">{buka === p.id ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}Riwayat proses</button>
            </div>

            {buka === p.id && (
              <ol className="text-xs border-l-2 border-slate-200 pl-3 space-y-1.5">
                {jejak.length === 0 ? <li className="text-slate-400">Memuat…</li> : jejak.map(j => (
                  <li key={j.id}><span className="font-bold text-slate-700">{j.aksi.replace(/_/g, ' ')}</span> · {j.oleh} <span className="text-slate-400">({fmtWaktu(j.createdAt)})</span>{j.catatan && <div className="text-slate-500">"{j.catatan}"</div>}</li>
                ))}
              </ol>
            )}
          </div>
        );
      })}
    </div>
  );
};
