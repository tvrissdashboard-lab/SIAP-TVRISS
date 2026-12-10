import React, { useEffect, useMemo, useState } from 'react';
import { ClipboardCheck, CheckCircle2, XCircle, AlertTriangle, Paperclip, Users, History } from 'lucide-react';
import { Pegawai, KatimAccessRecord, LiburNasional, SaldoCutiAwal, PengajuanCuti } from '../types';
import { Storage } from '../lib/storage';
import { getEffectiveTmt } from '../lib/tmt';
import { JENIS_CUTI, formatTanggalCuti, hitungPemakaian, hitungSaldoTahun } from '../lib/cutiRules';
import { STATUS_CUTI_LABEL, labelStatusCuti, STATUS_CUTI_WARNA, fmtWaktu } from '../lib/cutiUi';
import { TandaTanganInput } from './TandaTanganInput';
import { BerkasLink } from './BerkasLink';

interface Props {
  currentPegawai: Pegawai | null;
  katimRecords: KatimAccessRecord[];
  pegawaiList: Pegawai[];
  pengajuanTim: PengajuanCuti[];       // pengajuan semua anggota tim yang dipegang
  libur: LiburNasional[];
  saldoBaselines: SaldoCutiAwal[];
  onRefreshData: () => void;
  onShowSuccess: (data: { title: string; message?: string; badge?: string; type?: 'success' | 'approval' | 'info' }) => void;
}

export const PersetujuanCutiKatimView: React.FC<Props> = ({
  currentPegawai, katimRecords, pegawaiList, pengajuanTim, saldoBaselines, onRefreshData, onShowSuccess
}) => {
  const [tab, setTab] = useState<'menunggu' | 'riwayat'>('menunggu');
  const [terpilih, setTerpilih] = useState<string | null>(null);
  const [catatan, setCatatan] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [ttd, setTtd] = useState<string | null>(null);
  const [ttdMuat, setTtdMuat] = useState(true);
  const [ttdSimpan, setTtdSimpan] = useState(false);
  const [ttdPemohon, setTtdPemohon] = useState<string | undefined>();

  const tahun = new Date().getFullYear();
  const timSaya = useMemo(
    () => katimRecords.filter(r => r.status === 'AKTIF' && currentPegawai && r.employeeId === currentPegawai.id),
    [katimRecords, currentPegawai]
  );
  const namaTim = timSaya.map(r => r.tim);

  // hanya pengajuan anggota lain yang menunggu Katim ini
  const untukSaya = useMemo(
    () => pengajuanTim.filter(p => currentPegawai && p.employeeId !== currentPegawai.id && namaTim.includes(p.tim)),
    [pengajuanTim, namaTim, currentPegawai]
  );
  const menunggu = untukSaya.filter(p => p.status === 'MENUNGGU_KATIM');
  const riwayat = untukSaya.filter(p => p.status !== 'MENUNGGU_KATIM' && p.katimId === currentPegawai?.id && !!p.katimAt);
  const detail = untukSaya.find(p => p.id === terpilih) || null;

  useEffect(() => {
    if (!currentPegawai) return; let batal = false;
    Storage.getTandaTangan(currentPegawai.id).then(v => { if (!batal) { setTtd(v); setTtdMuat(false); } });
    return () => { batal = true; };
  }, [currentPegawai?.id]);

  useEffect(() => {
    setCatatan(''); setGalat(null); setTtdPemohon(undefined);
    if (!terpilih) return; let batal = false;
    Storage.getPengajuanCutiTtd(terpilih).then(r => { if (!batal) setTtdPemohon(r.ttdPegawai); });
    return () => { batal = true; };
  }, [terpilih]);

  // saldo pemohon & anggota tim yang cuti di tanggal beririsan
  const saldoPemohon = useMemo(() => {
    if (!detail) return null;
    const peg = pegawaiList.find(p => p.id === detail.employeeId);
    const miliknya = pengajuanTim.filter(p => p.employeeId === detail.employeeId);
    const tmt = peg ? getEffectiveTmt(peg) : null;
    return hitungSaldoTahun({
      tahun: parseInt(detail.tanggalMulai.slice(0, 4), 10) || tahun, statusPegawai: detail.statusPegawai,
      tmtYear: tmt ? tmt.year : null, baselines: saldoBaselines.filter(b => b.employeeId === detail.employeeId),
      pemakaian: hitungPemakaian(miliknya)
    });
  }, [detail, pegawaiList, pengajuanTim, saldoBaselines, tahun]);

  const bentrok = useMemo(() => {
    if (!detail) return [];
    const set = new Set(detail.tanggalPotong.length ? detail.tanggalPotong : []);
    return pengajuanTim.filter(p =>
      p.id !== detail.id && p.tim === detail.tim && ['MENUNGGU_KATIM', 'MENUNGGU_ADMIN', 'MENUNGGU_TTE', 'SELESAI'].includes(p.status) &&
      (p.tanggalPotong.some(t => set.has(t)) || (p.tanggalMulai <= detail.tanggalSelesai && p.tanggalSelesai >= detail.tanggalMulai))
    );
  }, [detail, pengajuanTim]);

  if (!currentPegawai || timSaya.length === 0) {
    return <div className="bg-white border border-slate-200 rounded-2xl p-6 text-sm text-slate-600">Anda tidak memegang hak Katim aktif.</div>;
  }

  const simpanTtd = async (dataUrl: string) => {
    setTtdSimpan(true);
    const ok = await Storage.saveTandaTangan(currentPegawai.id, dataUrl);
    setTtdSimpan(false);
    if (ok) setTtd(dataUrl); else setGalat('Gagal menyimpan tanda tangan.');
  };

  const setujui = async () => {
    if (!detail || !ttd) return;
    const rec = timSaya.find(r => r.tim === detail.tim);
    setSibuk(true); setGalat(null);
    const res = await Storage.updateStatusCuti(detail.id, 'MENUNGGU_KATIM', {
      status: 'MENUNGGU_ADMIN', katim_id: currentPegawai.id, katim_nama: currentPegawai.nama, katim_nip: currentPegawai.nip,
      katim_jabatan: currentPegawai.jabatan, katim_jenis: rec?.jenis || null, katim_at: new Date().toISOString(),
      katim_catatan: catatan.trim() || null, ttd_katim: ttd
    }, 'DISETUJUI_KATIM', currentPegawai.nama, 'KATIM', catatan.trim() || undefined);
    setSibuk(false);
    if (!res.success) { setGalat(res.message); onRefreshData(); return; }
    onShowSuccess({ title: 'Cuti Disetujui', message: `Pengajuan ${detail.nama} diteruskan ke Admin SDM.`, badge: 'PERSETUJUAN CUTI', type: 'approval' });
    setTerpilih(null); onRefreshData();
  };

  const tolak = async () => {
    if (!detail) return;
    if (catatan.trim().length < 3) { setGalat('Isi alasan penolakan agar pegawai tahu penyebabnya.'); return; }
    if (!window.confirm(`Tolak pengajuan cuti ${detail.nama}?`)) return;
    setSibuk(true); setGalat(null);
    const res = await Storage.updateStatusCuti(detail.id, 'MENUNGGU_KATIM', {
      status: 'DITOLAK', katim_id: currentPegawai.id, katim_nama: currentPegawai.nama, katim_nip: currentPegawai.nip,
      katim_jabatan: currentPegawai.jabatan, katim_at: new Date().toISOString(), katim_catatan: catatan.trim()
    }, 'DITOLAK_KATIM', currentPegawai.nama, 'KATIM', catatan.trim());
    setSibuk(false);
    if (!res.success) { setGalat(res.message); onRefreshData(); return; }
    onShowSuccess({ title: 'Pengajuan Ditolak', message: `Pengajuan ${detail.nama} ditolak.`, badge: 'PERSETUJUAN CUTI', type: 'info' });
    setTerpilih(null); onRefreshData();
  };

  const daftar = tab === 'menunggu' ? menunggu : riwayat;

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-sm">
        <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2"><ClipboardCheck className="w-5 h-5 text-emerald-700" />Persetujuan Cuti Tim</h2>
        <p className="text-xs text-slate-500 mt-1">Katim tim: <b>{namaTim.join(', ')}</b>. Setelah Anda setujui, pengajuan diteruskan ke Admin SDM.</p>
      </div>

      <div className="flex gap-2 text-sm font-bold">
        <button onClick={() => { setTab('menunggu'); setTerpilih(null); }} className={`flex items-center gap-1.5 px-4 py-2 rounded-xl border cursor-pointer ${tab === 'menunggu' ? 'bg-blue-900 text-white border-blue-900' : 'bg-white text-slate-700 border-slate-300'}`}><ClipboardCheck className="w-4 h-4" />Menunggu ({menunggu.length})</button>
        <button onClick={() => { setTab('riwayat'); setTerpilih(null); }} className={`flex items-center gap-1.5 px-4 py-2 rounded-xl border cursor-pointer ${tab === 'riwayat' ? 'bg-blue-900 text-white border-blue-900' : 'bg-white text-slate-700 border-slate-300'}`}><History className="w-4 h-4" />Sudah Saya Proses ({riwayat.length})</button>
      </div>

      <div className="grid lg:grid-cols-5 gap-4">
        <div className="lg:col-span-2 space-y-2">
          {daftar.length === 0 && <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-sm text-slate-500">{tab === 'menunggu' ? 'Tidak ada pengajuan yang menunggu.' : 'Belum ada riwayat.'}</div>}
          {daftar.map(p => (
            <button key={p.id} onClick={() => setTerpilih(p.id)}
              className={`w-full text-left bg-white border rounded-xl p-3 cursor-pointer transition ${terpilih === p.id ? 'border-blue-700 ring-2 ring-blue-200' : 'border-slate-200 hover:bg-slate-50'}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="text-sm font-extrabold text-slate-900">{p.nama}</div>
                <span className={`text-[9px] font-black px-2 py-0.5 rounded-full border ${STATUS_CUTI_WARNA[p.status]}`}>{labelStatusCuti(p)}</span>
              </div>
              <div className="text-xs text-slate-600">{JENIS_CUTI[p.jenis].label} · {p.jumlahHari} hari</div>
              <div className="text-[11px] text-slate-500">{formatTanggalCuti(p.tanggalPotong)}</div>
            </button>
          ))}
        </div>

        <div className="lg:col-span-3">
          {!detail ? (
            <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center text-sm text-slate-400">Pilih pengajuan di sebelah kiri untuk melihat detail.</div>
          ) : (
            <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-sm space-y-4">
              <div>
                <div className="text-lg font-black text-slate-900">{detail.nama}</div>
                <div className="text-xs text-slate-500">{detail.jabatan} · NIP {detail.nip} · {detail.noHp || 'No. HP -'}</div>
              </div>

              <dl className="grid grid-cols-2 gap-3 text-xs">
                <div><dt className="font-bold text-slate-400 uppercase text-[10px]">Jenis</dt><dd className="font-semibold text-slate-800">{JENIS_CUTI[detail.jenis].label}</dd></div>
                <div><dt className="font-bold text-slate-400 uppercase text-[10px]">Lama</dt><dd className="font-semibold text-slate-800">{detail.jumlahHari} hari kerja</dd></div>
                <div className="col-span-2"><dt className="font-bold text-slate-400 uppercase text-[10px]">Tanggal</dt><dd className="font-semibold text-slate-800">{formatTanggalCuti(detail.tanggalPotong)}</dd></div>
                <div><dt className="font-bold text-slate-400 uppercase text-[10px]">Alasan</dt><dd className="text-slate-800">{detail.alasan || '-'}</dd></div>
                <div><dt className="font-bold text-slate-400 uppercase text-[10px]">Tujuan</dt><dd className="text-slate-800">{detail.tujuan || '-'}</dd></div>
                <div className="col-span-2"><dt className="font-bold text-slate-400 uppercase text-[10px]">Cuti sebelumnya</dt><dd className="text-slate-800">{detail.cutiSebelumnya || '-'}</dd></div>
              </dl>

              {detail.jenis === 'TAHUNAN' && (
                <div className="text-xs rounded-xl bg-slate-50 border border-slate-200 p-3">
                  {saldoPemohon ? <>Saldo cuti tahunan pemohon: sisa <b>{saldoPemohon.sisaEfektif}</b> hari (termasuk pengajuan ini yang sedang diproses {saldoPemohon.reservasi} hari).</> : 'Saldo pemohon belum diinput Admin SDM.'}
                </div>
              )}

              {bentrok.length > 0 && (
                <div className="text-xs rounded-xl bg-amber-50 border border-amber-300 p-3 text-amber-900 space-y-1">
                  <div className="font-bold flex items-center gap-1.5"><Users className="w-3.5 h-3.5" />Anggota tim lain yang cuti di tanggal beririsan:</div>
                  {bentrok.map(b => <div key={b.id}>• {b.nama}: {formatTanggalCuti(b.tanggalPotong.length ? b.tanggalPotong : [b.tanggalMulai])} ({JENIS_CUTI[b.jenis].label})</div>)}
                </div>
              )}

              {detail.lampiranUrl && (
                <BerkasLink url={detail.lampiranUrl} className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-800 underline cursor-pointer"><Paperclip className="w-3.5 h-3.5" />{detail.lampiranNama || 'Lihat lampiran'}</BerkasLink>
              )}

              {ttdPemohon && (
                <div className="text-xs"><div className="font-bold text-slate-400 uppercase text-[10px] mb-1">Tanda tangan pemohon</div>
                  <img src={ttdPemohon} alt="Tanda tangan pemohon" className="h-16 bg-white border border-slate-200 rounded-lg p-1" /></div>
              )}

              {detail.status === 'MENUNGGU_KATIM' ? (
                <div className="space-y-3 border-t border-slate-200 pt-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Catatan (wajib bila menolak)</label>
                    <textarea rows={2} value={catatan} onChange={(e) => setCatatan(e.target.value)} className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm focus:border-blue-600 focus:bg-white focus:outline-none" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Tanda tangan Katim *</label>
                    {ttdMuat ? <div className="text-xs text-slate-400">Memuat…</div> : <TandaTanganInput tersimpan={ttd} onSimpan={simpanTtd} menyimpan={ttdSimpan} />}
                  </div>
                  {galat && <div className="flex gap-1.5 text-xs font-semibold text-rose-700"><AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />{galat}</div>}
                  <div className="flex flex-wrap gap-2 justify-end">
                    <button onClick={tolak} disabled={sibuk} className="inline-flex items-center gap-1.5 text-sm font-bold text-rose-700 border border-rose-300 bg-rose-50 hover:bg-rose-100 rounded-xl px-4 py-2 cursor-pointer disabled:opacity-40"><XCircle className="w-4 h-4" />Tolak</button>
                    <button onClick={setujui} disabled={sibuk || !ttd} className="inline-flex items-center gap-1.5 text-sm font-bold text-white bg-emerald-700 hover:bg-emerald-600 rounded-xl px-5 py-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"><CheckCircle2 className="w-4 h-4" />Setujui</button>
                  </div>
                </div>
              ) : (
                <div className="border-t border-slate-200 pt-3 text-xs text-slate-600">
                  Status: <b>{labelStatusCuti(detail)}</b>{detail.katimAt && <> · diproses {fmtWaktu(detail.katimAt)}</>}
                  {detail.katimCatatan && <div className="mt-1 text-slate-500">Catatan: "{detail.katimCatatan}"</div>}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
