import React, { useMemo, useState } from 'react';
import { ClipboardPlus, X, AlertTriangle, Info } from 'lucide-react';
import { Pegawai, PengajuanCuti, SaldoCutiAwal, LiburNasional, JenisCuti, getTimPegawai } from '../types';
import { Storage } from '../lib/storage';
import { getEffectiveTmt } from '../lib/tmt';
import {
  JENIS_CUTI, URUTAN_JENIS, jenisTersedia, hitungHariCuti, hitungPemakaian, hitungSaldoTahun, formatTanggalCuti, hariIniISO
} from '../lib/cutiRules';

/**
 * Admin SDM mencatat cuti yang diajukan di luar aplikasi (misalnya lewat kertas).
 * - Sudah disetujui  -> status Selesai: tampil di kalender dan memotong saldo.
 * - Masih menunggu   -> status Menunggu Persetujuan: tampil di kalender, saldo dicadangkan;
 *                       nanti Admin menandai Disetujui (saldo terpotong) atau Tidak Disetujui (saldo kembali).
 * Tanpa PDF dan tanpa tanda tangan di aplikasi.
 */
interface Props {
  pegawaiList: Pegawai[];
  pengajuan: PengajuanCuti[];
  saldoBaselines: SaldoCutiAwal[];
  libur: LiburNasional[];
  adminName: string;
  onClose: () => void;
  onSaved: (id: string, nama: string, disetujui: boolean) => void;
}

const AKTIF = ['MENUNGGU_KATIM', 'MENUNGGU_ADMIN', 'MENUNGGU_TTE', 'SELESAI'];
const inputCls = 'w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm focus:border-blue-600 focus:bg-white focus:outline-none';

export const CatatCutiManual: React.FC<Props> = ({ pegawaiList, pengajuan, saldoBaselines, libur, adminName, onClose, onSaved }) => {
  const [cari, setCari] = useState('');
  const [pegawaiId, setPegawaiId] = useState('');
  const [jenis, setJenis] = useState<JenisCuti>('TAHUNAN');
  const [mulai, setMulai] = useState('');
  const [selesai, setSelesai] = useState('');
  const [nomor, setNomor] = useState('');
  const [tglSurat, setTglSurat] = useState('');
  const [alasan, setAlasan] = useState('');
  const [disetujui, setDisetujui] = useState(true);
  const [dasar, setDasar] = useState('Diajukan di luar aplikasi');
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);

  const aktif = useMemo(() => pegawaiList.filter(p => p.aktif !== false && !p.deletedAt)
    .sort((a, b) => a.nama.localeCompare(b.nama)), [pegawaiList]);
  const hasilCari = useMemo(() => {
    const q = cari.trim().toLowerCase();
    if (!q) return [];
    return aktif.filter(p => p.nama.toLowerCase().includes(q) || p.nip.replace(/\s/g, '').includes(q.replace(/\s/g, ''))).slice(0, 8);
  }, [aktif, cari]);

  const peg = aktif.find(p => p.id === pegawaiId) || null;
  const pilihanJenis = peg ? jenisTersedia(peg.statusPegawai) : URUTAN_JENIS;
  const hitung = useMemo(() => (mulai && selesai ? hitungHariCuti(mulai, selesai, libur) : null), [mulai, selesai, libur]);

  // Bentrok dengan cuti lain pegawai ini yang masih aktif
  const bentrok = useMemo(() => {
    if (!peg || !hitung || hitung.error) return [];
    const tgl = new Set(hitung.tanggalPotong);
    return pengajuan.filter(p => p.employeeId === peg.id && AKTIF.includes(p.status) && p.tanggalPotong.some(t => tgl.has(t)));
  }, [peg, hitung, pengajuan]);

  // Saldo (khusus Cuti Tahunan)
  const saldo = useMemo(() => {
    if (!peg || !hitung || hitung.error || !JENIS_CUTI[jenis].memotongSaldo) return null;
    const tmt = getEffectiveTmt(peg);
    const milik = pengajuan.filter(p => p.employeeId === peg.id);
    const perTahun = new Map<number, number>();
    hitung.tanggalPotong.forEach(t => { const y = parseInt(t.slice(0, 4), 10); perTahun.set(y, (perTahun.get(y) || 0) + 1); });
    return Array.from(perTahun.entries()).map(([tahun, butuh]) => {
      const s = hitungSaldoTahun({
        tahun, statusPegawai: peg.statusPegawai, tmtYear: tmt ? tmt.year : null,
        baselines: saldoBaselines.filter(b => b.employeeId === peg.id), pemakaian: hitungPemakaian(milik)
      });
      return { tahun, butuh, sisa: s ? s.sisaEfektif : null };
    });
  }, [peg, hitung, jenis, pengajuan, saldoBaselines]);
  const saldoKurang = !!saldo && saldo.some(s => s.sisa !== null && s.sisa < s.butuh);

  const simpan = async () => {
    setGalat(null);
    if (!peg) { setGalat('Pilih pegawai terlebih dahulu.'); return; }
    if (!hitung || hitung.error) { setGalat(hitung?.error || 'Isi tanggal mulai dan selesai.'); return; }
    if (hitung.jumlahHari === 0) { setGalat('Rentang tanggal ini tidak berisi hari kerja.'); return; }
    if (bentrok.length > 0) { setGalat('Tanggal ini bentrok dengan cuti lain milik pegawai yang sama.'); return; }
    if (!dasar.trim()) { setGalat('Isi dasar pencatatan (misalnya nomor surat atau "disetujui SDM").'); return; }
    if (saldoKurang && !window.confirm('Saldo cuti tahunan pegawai ini tidak cukup. Tetap catat?')) return;

    setSibuk(true);
    const id = `CUTI_M_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const p: PengajuanCuti = {
      id, employeeId: peg.id, nama: peg.nama, nip: peg.nip, jabatan: peg.jabatan || '', unitKerja: peg.unitKerja || '',
      tim: getTimPegawai(peg), statusPegawai: peg.statusPegawai || '', jenis, alasan: alasan.trim(), tujuan: '',
      tanggalMulai: mulai, tanggalSelesai: selesai, tanggalPotong: hitung.tanggalPotong, jumlahHari: hitung.jumlahHari,
      cutiSebelumnya: '-', noHp: '', status: disetujui ? 'SELESAI' : 'MENUNGGU_TTE', sumber: 'MANUAL',
      nomorSurat: nomor.trim() || undefined, tanggalSurat: tglSurat || undefined,
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
    };
    const hasil = await Storage.catatCutiManual(p, adminName, dasar.trim(), disetujui);
    setSibuk(false);
    if (!hasil.success) { setGalat(hasil.message); return; }
    await Storage.addAuditLog({
      userId: '', userName: adminName, action: 'CATAT_CUTI_MANUAL', module: 'CUTI',
      description: `Mencatat ${JENIS_CUTI[jenis].label} ${peg.nama} [${disetujui ? 'sudah disetujui' : 'menunggu persetujuan'}] (${formatTanggalCuti(hitung.tanggalPotong)}, ${hitung.jumlahHari} hari) — ${dasar.trim()}`,
      status: 'SUCCESS', role: 'ADMIN_SDM'
    });
    onSaved(id, peg.nama, disetujui);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-start justify-center overflow-y-auto p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl my-8">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2"><ClipboardPlus className="w-5 h-5 text-blue-700" />Catat Cuti Manual</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 cursor-pointer"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex gap-2 text-xs bg-blue-50 border border-blue-200 text-blue-900 rounded-xl p-3">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <span>Untuk cuti yang <b>diajukan di luar aplikasi</b> (misalnya lewat kertas). Langsung tampil di kalender. Tidak ada PDF atau tanda tangan di aplikasi.</span>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Pegawai *</label>
            {peg ? (
              <div className="flex items-center justify-between bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm">
                <span><b>{peg.nama}</b> <span className="text-slate-500">· NIP {peg.nip} · {getTimPegawai(peg)}</span></span>
                <button onClick={() => { setPegawaiId(''); setCari(''); }} className="text-xs font-bold text-blue-700 cursor-pointer">Ganti</button>
              </div>
            ) : (
              <>
                <input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Ketik nama atau NIP" className={inputCls} autoFocus />
                {hasilCari.length > 0 && (
                  <div className="mt-1 border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-56 overflow-y-auto">
                    {hasilCari.map(p => (
                      <button key={p.id} onClick={() => { setPegawaiId(p.id); setJenis(jenisTersedia(p.statusPegawai)[0] || 'TAHUNAN'); }} className="w-full text-left px-3 py-2 text-sm hover:bg-blue-50 cursor-pointer">
                        <b>{p.nama}</b> <span className="text-xs text-slate-500">· {p.nip} · {getTimPegawai(p)}</span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Jenis cuti *</label>
            <select value={jenis} onChange={(e) => setJenis(e.target.value as JenisCuti)} className={inputCls}>
              {pilihanJenis.map(j => <option key={j} value={j}>{JENIS_CUTI[j].label}</option>)}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div><label className="block text-xs font-bold text-slate-700 mb-1">Tanggal mulai *</label>
              <input type="date" value={mulai} onChange={(e) => { setMulai(e.target.value); if (!selesai || e.target.value > selesai) setSelesai(e.target.value); }} className={inputCls} /></div>
            <div><label className="block text-xs font-bold text-slate-700 mb-1">Tanggal selesai *</label>
              <input type="date" value={selesai} min={mulai || undefined} onChange={(e) => setSelesai(e.target.value)} className={inputCls} /></div>
          </div>

          {hitung && (
            hitung.error ? <div className="text-xs font-semibold text-rose-700">{hitung.error}</div> : (
              <div className="text-xs bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1">
                <div><b>{hitung.jumlahHari} hari kerja</b>: {formatTanggalCuti(hitung.tanggalPotong) || '-'}</div>
                {hitung.hariLibur.length > 0 && <div className="text-slate-500">Tidak dihitung (libur): {hitung.hariLibur.map(h => h.keterangan).join(', ')}</div>}
                {saldo && saldo.map(s => (
                  <div key={s.tahun} className={s.sisa !== null && s.sisa < s.butuh ? 'text-rose-700 font-semibold' : 'text-emerald-800'}>
                    Saldo {s.tahun}: {s.sisa === null ? 'belum diinput' : <>sisa {s.sisa} hari → setelah dicatat {s.sisa - s.butuh} hari{disetujui ? '' : ' (dicadangkan)'}</>}
                  </div>
                ))}
              </div>
            )
          )}

          {bentrok.length > 0 && (
            <div className="flex gap-1.5 text-xs bg-rose-50 border border-rose-300 text-rose-900 rounded-xl p-3">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Bentrok dengan cuti yang sudah ada: {bentrok.map(b => `${JENIS_CUTI[b.jenis].label} ${formatTanggalCuti(b.tanggalPotong)}`).join('; ')}.</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Status persetujuan *</label>
            <div className="grid grid-cols-2 gap-2">
              {([[true, 'Sudah disetujui', 'Saldo langsung terpotong (Cuti Tahunan).'], [false, 'Masih menunggu', 'Saldo dicadangkan dulu. Kembali bila tidak disetujui.']] as const).map(([v, judul, ket]) => (
                <button key={judul} type="button" onClick={() => setDisetujui(v)}
                  className={`text-left rounded-xl border p-2.5 cursor-pointer ${disetujui === v ? (v ? 'border-emerald-600 bg-emerald-50 ring-2 ring-emerald-200' : 'border-amber-500 bg-amber-50 ring-2 ring-amber-200') : 'border-slate-300 bg-white'}`}>
                  <div className="text-sm font-bold text-slate-900">{judul}</div>
                  <div className="text-[11px] text-slate-600">{ket}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div><label className="block text-xs font-bold text-slate-700 mb-1">Nomor surat (opsional)</label>
              <input value={nomor} onChange={(e) => setNomor(e.target.value)} placeholder="jika ada" className={inputCls} /></div>
            <div><label className="block text-xs font-bold text-slate-700 mb-1">Tanggal surat (opsional)</label>
              <input type="date" value={tglSurat} max={hariIniISO()} onChange={(e) => setTglSurat(e.target.value)} className={inputCls} /></div>
          </div>
          <div><label className="block text-xs font-bold text-slate-700 mb-1">Alasan cuti (opsional)</label>
            <input value={alasan} onChange={(e) => setAlasan(e.target.value)} className={inputCls} /></div>
          <div><label className="block text-xs font-bold text-slate-700 mb-1">Dasar pencatatan * (tercatat di riwayat)</label>
            <input value={dasar} onChange={(e) => setDasar(e.target.value)} className={inputCls} /></div>

          {galat && <div className="flex gap-1.5 text-xs font-semibold text-rose-700"><AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />{galat}</div>}
        </div>

        <div className="flex justify-end gap-2 px-5 py-4 border-t border-slate-200">
          <button onClick={onClose} className="text-sm font-bold text-slate-600 border border-slate-300 rounded-xl px-4 py-2 cursor-pointer">Batal</button>
          <button onClick={simpan} disabled={sibuk} className="text-sm font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-xl px-5 py-2 cursor-pointer disabled:opacity-50">{sibuk ? 'Menyimpan…' : 'Catat Cuti'}</button>
        </div>
      </div>
    </div>
  );
};
