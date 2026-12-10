import React, { useEffect, useMemo, useState } from 'react';
import { Wallet, CalendarDays, Save, Trash2, Plus, ClipboardPaste, Search, ScrollText } from 'lucide-react';
import { Pegawai, LiburNasional, SaldoCutiAwal, PengajuanCuti, SaldoCutiLog } from '../types';
import { Storage } from '../lib/storage';
import { getEffectiveTmt, formatTmt } from '../lib/tmt';
import { fmtWaktu } from '../lib/cutiUi';
import { hitungPemakaian, hitungSaldoTahun, formatTanggalPanjang } from '../lib/cutiRules';

interface Props {
  /** Pegawai yang memegang jabatan Kepala Stasiun / Kasubag TU aktif (ditampilkan paling atas). */
  kepstaId?: string;
  kasubagId?: string;
  pegawaiList: Pegawai[];
  libur: LiburNasional[];
  saldoBaselines: SaldoCutiAwal[];
  semuaPengajuan: PengajuanCuti[];
  adminName: string;
  onRefreshData: () => void;
  onShowSuccess: (data: { title: string; message?: string; badge?: string; type?: 'success' | 'approval' | 'info' }) => void;
}

interface Baris { bawaan: string; terpakai: string; tambahan: string; catatan: string }
const num = (s: string) => { const n = parseFloat(s.replace(',', '.')); return isNaN(n) ? 0 : n; };
const cell = 'w-16 bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs text-center focus:border-blue-600 focus:outline-none';

export const SaldoKalenderCutiView: React.FC<Props> = ({ pegawaiList, libur, saldoBaselines, semuaPengajuan, adminName, onRefreshData, onShowSuccess, kepstaId, kasubagId }) => {
  const [tab, setTab] = useState<'saldo' | 'libur' | 'log'>('saldo');
  const tahunIni = new Date().getFullYear();
  const [tahun, setTahun] = useState(tahunIni);
  const [cari, setCari] = useState('');
  const [edit, setEdit] = useState<Record<string, Baris>>({});
  const [sibuk, setSibuk] = useState(false);
  const [tempel, setTempel] = useState('');
  const [infoTempel, setInfoTempel] = useState<string | null>(null);
  const [alasan, setAlasan] = useState('');
  const [dariImport, setDariImport] = useState<Set<string>>(new Set());
  const [log, setLog] = useState<SaldoCutiLog[]>([]);
  const [logMuat, setLogMuat] = useState(false);
  const [cariLog, setCariLog] = useState('');
  const muatLog = async () => { setLogMuat(true); setLog(await Storage.getSaldoCutiLog()); setLogMuat(false); };
  useEffect(() => { if (tab === 'log') muatLog(); /* eslint-disable-next-line */ }, [tab]);

  // Urutan: Kepala Stasiun, Kasubag TU, lalu pegawai lain sesuai abjad
  const aktif = useMemo(() => {
    const urut = (p: Pegawai) => (kepstaId && p.id === kepstaId ? 0 : kasubagId && p.id === kasubagId ? 1 : 2);
    return pegawaiList.filter(p => p.aktif !== false)
      .sort((a, b) => urut(a) - urut(b) || a.nama.localeCompare(b.nama, 'id'));
  }, [pegawaiList, kepstaId, kasubagId]);
  const pemakaianPer = useMemo(() => {
    const m = new Map<string, PengajuanCuti[]>();
    semuaPengajuan.forEach(p => { const a = m.get(p.employeeId) || []; a.push(p); m.set(p.employeeId, a); });
    return m;
  }, [semuaPengajuan]);

  const baseDari = (id: string): Baris => {
    const b = saldoBaselines.find(x => x.employeeId === id && x.tahun === tahun);
    return b ? { bawaan: String(b.bawaan), terpakai: String(b.terpakai), tambahan: String(b.tambahan), catatan: b.catatan || '' } : { bawaan: '', terpakai: '', tambahan: '', catatan: '' };
  };
  const nilai = (id: string): Baris => edit[id] || baseDari(id);
  const ubah = (id: string, k: keyof Baris, v: string) => { setDariImport(prev => { const n = new Set(prev); n.delete(id); return n; }); setEdit(prev => ({ ...prev, [id]: { ...nilai(id), [k]: v } })); };

  const terfilter = aktif.filter(p => !cari || p.nama.toLowerCase().includes(cari.toLowerCase()) || p.nip.includes(cari));
  const jumlahBelum = aktif.filter(p => !saldoBaselines.some(b => b.employeeId === p.id)).length;

  const simpan = async () => {
    const rows = Object.entries(edit).map(([employeeId, b]) => ({
      employeeId, tahun, bawaan: num(b.bawaan), terpakai: num(b.terpakai), tambahan: num(b.tambahan), catatan: b.catatan.trim() || undefined
    }));
    if (rows.length === 0) return;
    const info: Record<string, { nama: string; nip: string }> = {};
    rows.forEach(r => { const p = pegawaiList.find(x => x.id === r.employeeId); if (p) info[r.employeeId] = { nama: p.nama, nip: p.nip }; });
    setSibuk(true);
    const hasil = await Storage.upsertSaldoCutiAwal(rows, adminName, { info, alasan: alasan.trim() || undefined, sumber: dariImport.size === rows.length ? 'IMPORT' : 'MANUAL' });
    setSibuk(false);
    if (!hasil.ok) { alert('Gagal menyimpan. Pastikan migration 005 sudah dijalankan.'); return; }
    setEdit({}); setAlasan(''); setDariImport(new Set()); onRefreshData();
    if (!hasil.logOk) alert('Saldo tersimpan, tetapi catatan log gagal ditulis. Pastikan migration 006 sudah dijalankan.');
    onShowSuccess({ title: 'Saldo Cuti Disimpan', message: hasil.berubah === 0 ? 'Tidak ada angka yang berubah.' : `${hasil.berubah} perubahan saldo tahun ${tahun} dicatat di log.`, badge: 'SALDO CUTI', type: 'success' });
  };

  // Tempel dari Excel: NIP <tab/koma/titik-koma> bawaan <..> terpakai <..> tambahan
  const proses = () => {
    const baru: Record<string, Baris> = { ...edit };
    let ok = 0; const gagal: string[] = []; const imp = new Set(dariImport);
    tempel.split(/\r?\n/).map(l => l.trim()).filter(Boolean).forEach(l => {
      const kol = l.split(/[\t;,]+/).map(s => s.trim());
      const nip = (kol[0] || '').replace(/\s/g, '');
      if (!/^\d{5,}$/.test(nip)) return; // lewati baris judul
      const peg = aktif.find(p => p.nip.replace(/\s/g, '') === nip);
      if (!peg) { gagal.push(nip); return; }
      baru[peg.id] = { bawaan: kol[1] || '0', terpakai: kol[2] || '0', tambahan: kol[3] || '0', catatan: kol[4] || '' };
      imp.add(peg.id); ok++;
    });
    setEdit(baru); setDariImport(imp);
    setInfoTempel(`${ok} baris terbaca${gagal.length ? `, NIP tidak ditemukan: ${gagal.join(', ')}` : ''}. Periksa tabel lalu klik Simpan.`);
    if (ok) setTempel('');
  };

  // --- libur
  const [lTgl, setLTgl] = useState('');
  const [lKet, setLKet] = useState('');
  const [lJenis, setLJenis] = useState<LiburNasional['jenis']>('LIBUR_NASIONAL');
  const liburTahun = libur.filter(l => l.tanggal.startsWith(String(tahun))).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  const tambahLibur = async () => {
    if (!lTgl || !lKet.trim()) return;
    if (!await Storage.saveLiburNasional({ tanggal: lTgl, keterangan: lKet.trim(), jenis: lJenis })) { alert('Gagal menyimpan.'); return; }
    setLTgl(''); setLKet(''); onRefreshData();
  };
  const hapusLibur = async (t: string) => {
    if (!window.confirm(`Hapus hari libur ${formatTanggalPanjang(t)}?`)) return;
    if (await Storage.deleteLiburNasional(t)) onRefreshData(); else alert('Gagal menghapus.');
  };

  const adaEdit = Object.keys(edit).length > 0;

  const LogPanel = () => {
    const f = log.filter(l => !cariLog || l.nama.toLowerCase().includes(cariLog.toLowerCase()) || l.nip.includes(cariLog));
    const d = (lama: number | null, baru: number) => lama === null ? <span className="text-emerald-700 font-bold">{baru} <span className="font-normal text-slate-400">(baru)</span></span> : lama === baru ? <span className="text-slate-400">{baru}</span> : <span className="font-bold text-slate-800">{lama} <span className="text-slate-400">→</span> {baru} <span className={baru > lama ? 'text-emerald-700' : 'text-rose-600'}>({baru > lama ? '+' : ''}{Math.round((baru - lama) * 10) / 10})</span></span>;
    return (
      <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input value={cariLog} onChange={(e) => setCariLog(e.target.value)} placeholder="Cari nama / NIP" className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-blue-600" />
          </div>
          <button onClick={muatLog} className="ml-auto text-xs font-bold text-blue-800 border border-blue-200 bg-blue-50 rounded-lg px-3 py-2 cursor-pointer">Muat ulang</button>
        </div>
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500"><tr>
              <th className="text-left px-3 py-2">Waktu</th><th className="text-left px-2 py-2">Pegawai</th><th className="px-2 py-2">Tahun</th>
              <th className="px-2 py-2">Bawaan</th><th className="px-2 py-2">Terpakai awal</th><th className="px-2 py-2">Tambahan</th>
              <th className="text-left px-2 py-2">Alasan</th><th className="text-left px-2 py-2">Oleh</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {logMuat && <tr><td colSpan={8} className="px-3 py-6 text-center text-slate-400">Memuat…</td></tr>}
              {!logMuat && f.length === 0 && <tr><td colSpan={8} className="px-3 py-6 text-center text-slate-400">Belum ada perubahan tercatat.</td></tr>}
              {f.map(l => (
                <tr key={l.id}>
                  <td className="px-3 py-1.5 whitespace-nowrap text-slate-600">{fmtWaktu(l.createdAt)}</td>
                  <td className="px-2"><div className="font-bold text-slate-800">{l.nama || '-'}</div><div className="text-[10px] text-slate-400">{l.nip}</div></td>
                  <td className="px-2 text-center">{l.tahun}</td>
                  <td className="px-2 text-center">{d(l.bawaanLama, l.bawaanBaru)}</td>
                  <td className="px-2 text-center">{d(l.terpakaiLama, l.terpakaiBaru)}</td>
                  <td className="px-2 text-center">{d(l.tambahanLama, l.tambahanBaru)}</td>
                  <td className="px-2 text-slate-600">{l.alasan || '-'}{l.catatan && <div className="text-[10px] text-slate-400">Catatan: {l.catatan}</div>}{l.sumber === 'IMPORT' && <div className="text-[10px] text-indigo-600 font-bold">Isi massal</div>}</td>
                  <td className="px-2 text-slate-600">{l.oleh}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[10px] text-slate-400">Log mencatat perubahan angka saldo awal oleh Admin (isi baru atau ubah). Pemakaian dari pengajuan cuti tercatat terpisah di riwayat tiap pengajuan.</p>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-sm">
        <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2"><Wallet className="w-5 h-5 text-blue-700" />Saldo & Kalender Cuti</h2>
        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
          Isi saldo awal tiap pegawai (bawaan dari tahun lalu, cuti yang sudah terpakai sebelum aplikasi ini, dan tambahan manual). Sisa saldo dihitung otomatis dari data ini ditambah pengajuan di aplikasi.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm font-bold">
        <button onClick={() => setTab('saldo')} className={`flex items-center gap-1.5 px-4 py-2 rounded-xl border cursor-pointer ${tab === 'saldo' ? 'bg-blue-900 text-white border-blue-900' : 'bg-white text-slate-700 border-slate-300'}`}><Wallet className="w-4 h-4" />Saldo Pegawai</button>
        <button onClick={() => setTab('libur')} className={`flex items-center gap-1.5 px-4 py-2 rounded-xl border cursor-pointer ${tab === 'libur' ? 'bg-blue-900 text-white border-blue-900' : 'bg-white text-slate-700 border-slate-300'}`}><CalendarDays className="w-4 h-4" />Hari Libur</button>
        <button onClick={() => setTab('log')} className={`flex items-center gap-1.5 px-4 py-2 rounded-xl border cursor-pointer ${tab === 'log' ? 'bg-blue-900 text-white border-blue-900' : 'bg-white text-slate-700 border-slate-300'}`}><ScrollText className="w-4 h-4" />Log Perubahan</button>
        <select value={tahun} onChange={(e) => { setTahun(parseInt(e.target.value, 10)); setEdit({}); }} className="ml-auto bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold">
          {[tahunIni - 1, tahunIni, tahunIni + 1].map(y => <option key={y} value={y}>Tahun {y}</option>)}
        </select>
      </div>

      {tab === 'log' ? (
        <LogPanel />
      ) : tab === 'saldo' ? (
        <>
          {jumlahBelum > 0 && <div className="text-xs bg-amber-50 border border-amber-300 text-amber-900 rounded-xl p-3"><b>{jumlahBelum}</b> pegawai aktif belum punya saldo sama sekali. Mereka belum bisa mengajukan Cuti Tahunan sampai saldonya diisi (isi 0 bila memang tidak ada bawaan).</div>}

          <details className="bg-white border border-slate-200 rounded-2xl p-4">
            <summary className="text-sm font-bold text-slate-800 cursor-pointer flex items-center gap-1.5 inline-flex"><ClipboardPaste className="w-4 h-4" />Isi massal dari Excel</summary>
            <div className="mt-3 space-y-2">
              <p className="text-xs text-slate-500">Salin kolom dari Excel dengan urutan: <b>NIP, bawaan, terpakai, tambahan</b> (catatan opsional), lalu tempel di bawah. Data masuk ke tabel dulu, baru disimpan setelah Anda klik Simpan.</p>
              <textarea rows={5} value={tempel} onChange={(e) => setTempel(e.target.value)} placeholder={'198001012005011001\t6\t3\t0'} className="w-full font-mono text-xs bg-slate-50 border border-slate-300 rounded-xl p-2 focus:outline-none focus:border-blue-600" />
              <button onClick={proses} disabled={!tempel.trim()} className="bg-slate-800 text-white text-xs font-bold rounded-lg px-4 py-2 cursor-pointer disabled:opacity-40">Baca data</button>
              {infoTempel && <div className="text-xs text-slate-700">{infoTempel}</div>}
            </div>
          </details>

          <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-sm space-y-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1 max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari nama / NIP" className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-blue-600" />
              </div>
              <input value={alasan} onChange={(e) => setAlasan(e.target.value)} placeholder="Alasan perubahan (tercatat di log)" className="flex-1 min-w-0 max-w-sm px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-blue-600" />
              <button onClick={simpan} disabled={!adaEdit || sibuk} className="inline-flex items-center gap-1.5 bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold rounded-xl px-4 py-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">
                <Save className="w-3.5 h-3.5" />{sibuk ? 'Menyimpan…' : `Simpan${adaEdit ? ` (${Object.keys(edit).length})` : ''}`}
              </button>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="text-left px-3 py-2">Pegawai</th>
                    <th className="px-2 py-2">Status</th>
                    <th className="px-2 py-2">TMT</th>
                    <th className="px-2 py-2">Bawaan</th>
                    <th className="px-2 py-2">Terpakai (awal)</th>
                    <th className="px-2 py-2">Tambahan</th>
                    <th className="px-2 py-2 text-left">Catatan</th>
                    <th className="px-2 py-2">Sisa {tahun}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {terfilter.map(p => {
                    const v = nilai(p.id);
                    const tmt = getEffectiveTmt(p);
                    const adaBase = saldoBaselines.some(b => b.employeeId === p.id);
                    const base = [
                      ...saldoBaselines.filter(b => b.employeeId === p.id && b.tahun !== tahun),
                      ...(edit[p.id] || adaBase ? [{ id: '', employeeId: p.id, tahun, bawaan: num(v.bawaan), terpakai: num(v.terpakai), tambahan: num(v.tambahan) }] : [])
                    ];
                    const ring = hitungSaldoTahun({ tahun, statusPegawai: p.statusPegawai, tmtYear: tmt ? tmt.year : null, baselines: base, pemakaian: hitungPemakaian(pemakaianPer.get(p.id) || []) });
                    return (
                      <tr key={p.id} className={edit[p.id] ? 'bg-amber-50/50' : ''}>
                        <td className="px-3 py-1.5"><div className="font-bold text-slate-800">{p.nama}</div><div className="text-[10px] text-slate-400">{p.nip}</div></td>
                        <td className="px-2 text-center text-slate-600">{p.statusPegawai}</td>
                        <td className="px-2 text-center text-slate-500">{formatTmt(tmt)}</td>
                        <td className="px-2 text-center"><input className={cell} value={v.bawaan} onChange={(e) => ubah(p.id, 'bawaan', e.target.value)} inputMode="decimal" /></td>
                        <td className="px-2 text-center"><input className={cell} value={v.terpakai} onChange={(e) => ubah(p.id, 'terpakai', e.target.value)} inputMode="decimal" /></td>
                        <td className="px-2 text-center"><input className={cell} value={v.tambahan} onChange={(e) => ubah(p.id, 'tambahan', e.target.value)} inputMode="decimal" /></td>
                        <td className="px-2"><input className="w-40 bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs focus:border-blue-600 focus:outline-none" value={v.catatan} onChange={(e) => ubah(p.id, 'catatan', e.target.value)} /></td>
                        <td className="px-2 text-center font-black">{ring ? <span className={ring.sisaEfektif <= 0 ? 'text-rose-600' : 'text-emerald-700'}>{ring.sisaEfektif}</span> : <span className="text-slate-300">-</span>}</td>
                      </tr>
                    );
                  })}
                  {terfilter.length === 0 && <tr><td colSpan={8} className="px-3 py-6 text-center text-slate-400">Tidak ada pegawai.</td></tr>}
                </tbody>
              </table>
            </div>
            <p className="text-[10px] text-slate-400">Isi tahun paling awal yang ingin dihitung (misal 2025) agar aturan bawaan 24 hari dapat dinilai. Tahun-tahun berikutnya dihitung otomatis dari tahun sebelumnya kecuali Anda isi manual.</p>
          </div>
        </>
      ) : (
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-sm space-y-4">
          <p className="text-xs text-slate-500">Hari libur nasional dan cuti bersama tidak dihitung sebagai hari cuti. Data 2026 dan 2027 sudah diisi dari SKB 3 Menteri; tambahkan bila ada perubahan.</p>
          <div className="grid sm:grid-cols-5 gap-2 items-end">
            <input type="date" value={lTgl} onChange={(e) => setLTgl(e.target.value)} className="sm:col-span-1 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs" />
            <input value={lKet} onChange={(e) => setLKet(e.target.value)} placeholder="Keterangan" className="sm:col-span-2 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs" />
            <select value={lJenis} onChange={(e) => setLJenis(e.target.value as LiburNasional['jenis'])} className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs">
              <option value="LIBUR_NASIONAL">Libur nasional</option><option value="CUTI_BERSAMA">Cuti bersama</option>
            </select>
            <button onClick={tambahLibur} disabled={!lTgl || !lKet.trim()} className="inline-flex items-center justify-center gap-1 bg-blue-900 text-white text-xs font-bold rounded-xl px-3 py-2 cursor-pointer disabled:opacity-40"><Plus className="w-3.5 h-3.5" />Tambah</button>
          </div>
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
            {liburTahun.length === 0 && <div className="p-4 text-xs text-slate-400 text-center">Belum ada data untuk {tahun}.</div>}
            {liburTahun.map(l => (
              <div key={l.tanggal} className="flex items-center gap-3 px-3 py-2 text-xs">
                <span className="w-40 font-semibold text-slate-800">{formatTanggalPanjang(l.tanggal)}</span>
                <span className="flex-1 text-slate-600">{l.keterangan}</span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${l.jenis === 'CUTI_BERSAMA' ? 'bg-indigo-100 text-indigo-800' : 'bg-rose-100 text-rose-800'}`}>{l.jenis === 'CUTI_BERSAMA' ? 'Cuti bersama' : 'Libur nasional'}</span>
                <button onClick={() => hapusLibur(l.tanggal)} className="text-rose-600 hover:bg-rose-50 rounded p-1 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
