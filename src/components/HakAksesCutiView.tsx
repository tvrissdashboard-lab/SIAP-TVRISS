import React, { useMemo, useState } from 'react';
import { UserCog, Crown, Users, AlertTriangle, History, UserX, Stamp } from 'lucide-react';
import {
  Pegawai, UserAccount, KatimAccessRecord, KasubagAccessRecord, JenisPejabat, getTimPegawai
} from '../types';
import { Storage } from '../lib/storage';

interface HakAksesCutiViewProps {
  pegawaiList: Pegawai[];
  currentUser: UserAccount | null;
  currentPegawai?: Pegawai | null;
  katimRecords: KatimAccessRecord[];
  kasubagRecords: KasubagAccessRecord[];
  onRefreshData: () => void;
  onShowSuccess: (data: { title: string; message?: string; badge?: string; type?: 'success' | 'approval' | 'info' }) => void;
}

const fmtDate = (iso?: string) => {
  if (!iso) return '-';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '-' : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
};

const JenisBadge: React.FC<{ jenis: JenisPejabat }> = ({ jenis }) =>
  jenis === 'PLH' ? (
    <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 font-black">PLH</span>
  ) : (
    <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-900 border border-blue-300 font-black">DEFINITIF</span>
  );

/** Kotak pilih pegawai: kolom cari + dropdown yang ikut tersaring. */
const PegawaiPicker: React.FC<{
  pegawaiList: Pegawai[];
  value: string;
  onChange: (id: string) => void;
}> = ({ pegawaiList, value, onChange }) => {
  const [filter, setFilter] = useState('');
  const options = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return pegawaiList
      .filter(p => p.aktif !== false)
      .filter(p => !q || p.nama.toLowerCase().includes(q) || p.nip.includes(q))
      .sort((a, b) => a.nama.localeCompare(b.nama));
  }, [pegawaiList, filter]);

  return (
    <div className="space-y-1.5">
      <input
        type="text"
        placeholder="Cari nama atau NIP…"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
      />
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
      >
        <option value="">— Pilih pegawai ({options.length}) —</option>
        {options.map(p => (
          <option key={p.id} value={p.id}>{p.nama} — {p.nip}</option>
        ))}
      </select>
    </div>
  );
};

const JenisSelector: React.FC<{ value: JenisPejabat; onChange: (j: JenisPejabat) => void }> = ({ value, onChange }) => (
  <div className="flex items-center space-x-4 text-xs font-semibold text-slate-700">
    <label className="flex items-center space-x-1.5 cursor-pointer">
      <input type="radio" checked={value === 'DEFINITIF'} onChange={() => onChange('DEFINITIF')} />
      <span>Definitif</span>
    </label>
    <label className="flex items-center space-x-1.5 cursor-pointer">
      <input type="radio" checked={value === 'PLH'} onChange={() => onChange('PLH')} />
      <span>Plh. (pengganti sementara)</span>
    </label>
  </div>
);

export const HakAksesCutiView: React.FC<HakAksesCutiViewProps> = ({
  pegawaiList, currentUser, currentPegawai, katimRecords, kasubagRecords, onRefreshData, onShowSuccess
}) => {
  const adminName = currentUser?.username === 'admin' ? 'Admin System' : (currentPegawai?.nama || 'Admin');

  // ---- Kasubag
  const activeKasubag = kasubagRecords.find(r => r.status === 'AKTIF') || null;
  const [kasubagEmpId, setKasubagEmpId] = useState('');
  const [kasubagJenis, setKasubagJenis] = useState<JenisPejabat>('DEFINITIF');
  const [busy, setBusy] = useState(false);

  const handleGrantKasubag = async () => {
    const emp = pegawaiList.find(p => p.id === kasubagEmpId);
    if (!emp) return;
    if (activeKasubag && activeKasubag.employeeId !== emp.id) {
      const ok = window.confirm(
        `Saat ini ${activeKasubag.employeeNama} memegang hak Kasubag TU. Hak tersebut akan dicabut dan diberikan kepada ${emp.nama}. Lanjutkan?`
      );
      if (!ok) return;
    }
    setBusy(true);
    const res = await Storage.grantKasubagAccess(emp, kasubagJenis, adminName);
    setBusy(false);
    if (res.success) {
      setKasubagEmpId('');
      onRefreshData();
      onShowSuccess({ title: 'Hak Kasubag TU Diperbarui', message: res.message, badge: 'HAK KASUBAG TU', type: 'success' });
    } else {
      alert(res.message);
    }
  };

  const handleRevokeKasubag = async () => {
    if (!activeKasubag) return;
    if (!window.confirm(`Cabut hak Kasubag TU dari ${activeKasubag.employeeNama}?`)) return;
    setBusy(true);
    const res = await Storage.revokeKasubagAccess(adminName);
    setBusy(false);
    if (res.success) {
      onRefreshData();
      onShowSuccess({ title: 'Hak Kasubag TU Dicabut', message: res.message, badge: 'HAK DICABUT', type: 'info' });
    } else {
      alert(res.message);
    }
  };

  // ---- Katim
  const timSummary = useMemo(() => {
    const map = new Map<string, number>();
    pegawaiList.filter(p => p.aktif !== false).forEach(p => {
      const t = getTimPegawai(p);
      map.set(t, (map.get(t) || 0) + 1);
    });
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [pegawaiList]);

  const activeKatim = katimRecords.filter(r => r.status === 'AKTIF');
  const [katimTim, setKatimTim] = useState('');
  const [katimEmpId, setKatimEmpId] = useState('');
  const [katimJenis, setKatimJenis] = useState<JenisPejabat>('DEFINITIF');

  const handleGrantKatim = async () => {
    const emp = pegawaiList.find(p => p.id === katimEmpId);
    if (!emp || !katimTim) return;
    const lama = activeKatim.find(r => r.tim === katimTim);
    if (lama && !window.confirm(`Tim "${katimTim}" sudah memiliki Katim aktif (${lama.employeeNama}). Satu tim hanya boleh 1 Katim, jadi hak ${lama.employeeNama} akan dicabut dan dialihkan ke ${emp.nama}. Lanjutkan?`)) return;
    setBusy(true);
    const res = await Storage.grantKatimAccess(emp, katimTim, katimJenis, adminName);
    setBusy(false);
    if (res.success) {
      setKatimEmpId('');
      onRefreshData();
      onShowSuccess({ title: 'Hak Katim Diberikan', message: res.message, badge: 'HAK KATIM', type: 'success' });
    } else {
      alert(res.message);
    }
  };

  const handleRevokeKatim = async (rec: KatimAccessRecord) => {
    if (!window.confirm(`Cabut hak Katim tim "${rec.tim}" dari ${rec.employeeNama}?`)) return;
    setBusy(true);
    const res = await Storage.revokeKatimAccess(rec.id, adminName);
    setBusy(false);
    if (res.success) {
      onRefreshData();
      onShowSuccess({ title: 'Hak Katim Dicabut', message: res.message, badge: 'HAK DICABUT', type: 'info' });
    } else {
      alert(res.message);
    }
  };

  // ---- Riwayat gabungan
  const history = useMemo(() => {
    const rows = [
      ...katimRecords.map(r => ({ key: r.id, jabatan: `Katim — ${r.tim}`, nama: r.employeeNama, jenis: r.jenis, status: r.status, grantedAt: r.grantedAt, revokedAt: r.revokedAt, by: r.status === 'AKTIF' ? r.grantedBy : (r.revokedBy || r.grantedBy) })),
      ...kasubagRecords.map(r => ({ key: r.id, jabatan: 'Kasubag Tata Usaha', nama: r.employeeNama, jenis: r.jenis, status: r.status, grantedAt: r.grantedAt, revokedAt: r.revokedAt, by: r.status === 'AKTIF' ? r.grantedBy : (r.revokedBy || r.grantedBy) })),
    ];
    return rows.sort((a, b) => (b.grantedAt || '').localeCompare(a.grantedAt || '')).slice(0, 12);
  }, [katimRecords, kasubagRecords]);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-sm">
        <h2 className="text-xl font-extrabold text-slate-900 flex items-center space-x-2">
          <UserCog className="w-5 h-5 text-blue-700" />
          <span>Hak Akses Pejabat Cuti</span>
        </h2>
        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
          Menentukan siapa Katim tiap tim dan siapa Kasubag Tata Usaha pada formulir cuti. Hak bisa dialihkan ke pejabat Plh
          kapan saja; nama dan NIP pejabat pada PDF mengikuti pemegang hak yang aktif.
        </p>
      </div>

      {/* KASUBAG */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-sm space-y-4">
        <h3 className="text-sm font-extrabold text-slate-900 flex items-center space-x-2">
          <Stamp className="w-4 h-4 text-indigo-600" />
          <span>Kasubag Tata Usaha</span>
          <span className="text-[10px] font-semibold text-slate-400">(1 pemegang aktif)</span>
        </h3>

        {activeKasubag ? (
          <div className="flex flex-wrap items-center justify-between gap-3 bg-indigo-50/60 border border-indigo-200 rounded-xl p-3">
            <div className="min-w-0">
              <div className="flex items-center space-x-2">
                <span className="font-extrabold text-sm text-slate-900">{activeKasubag.employeeNama}</span>
                <JenisBadge jenis={activeKasubag.jenis} />
              </div>
              <div className="text-[11px] text-slate-600">NIP {activeKasubag.employeeNip} · {activeKasubag.employeeJabatan || '-'}</div>
              <div className="text-[10px] text-slate-400">Aktif sejak {fmtDate(activeKasubag.grantedAt)} · oleh {activeKasubag.grantedBy}</div>
            </div>
            <button
              onClick={handleRevokeKasubag}
              disabled={busy}
              className="flex items-center space-x-1.5 text-xs font-bold text-rose-700 border border-rose-300 bg-rose-50 hover:bg-rose-100 rounded-lg px-3 py-1.5 cursor-pointer disabled:opacity-50"
            >
              <UserX className="w-3.5 h-3.5" /><span>Cabut</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center space-x-2 text-xs text-amber-900 bg-amber-50 border border-amber-300 rounded-xl p-3">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Belum ada Kasubag TU aktif. Pengajuan cuti belum bisa diproses sampai hak ini ditetapkan.</span>
          </div>
        )}

        <div className="grid md:grid-cols-2 gap-4">
          <PegawaiPicker pegawaiList={pegawaiList} value={kasubagEmpId} onChange={setKasubagEmpId} />
          <div className="space-y-3">
            <JenisSelector value={kasubagJenis} onChange={setKasubagJenis} />
            <button
              onClick={handleGrantKasubag}
              disabled={!kasubagEmpId || busy}
              className="bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold rounded-xl px-4 py-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {activeKasubag ? 'Alihkan Hak Kasubag TU' : 'Tetapkan Kasubag TU'}
            </button>
          </div>
        </div>
      </section>

      {/* KATIM */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-sm space-y-4">
        <h3 className="text-sm font-extrabold text-slate-900 flex items-center space-x-2">
          <Users className="w-4 h-4 text-emerald-600" />
          <span>Katim per Tim</span>
          <span className="text-[10px] font-semibold text-slate-400">(1 pemegang aktif per tim)</span>
        </h3>

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500 text-[10px] uppercase tracking-wider">
              <tr>
                <th className="text-left px-3 py-2">Tim</th>
                <th className="text-left px-3 py-2">Anggota</th>
                <th className="text-left px-3 py-2">Katim aktif</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {timSummary.map(([tim, count]) => {
                const holders = activeKatim.filter(r => r.tim === tim);
                return (
                  <tr key={tim}>
                    <td className="px-3 py-2 font-bold text-slate-800">{tim}</td>
                    <td className="px-3 py-2 text-slate-600">{count}</td>
                    <td className="px-3 py-2">
                      {holders.length === 0 ? (
                        <span className="inline-flex items-center space-x-1 text-amber-800 font-semibold">
                          <AlertTriangle className="w-3 h-3" /><span>Belum ada Katim</span>
                        </span>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {holders.map(h => (
                            <span key={h.id} className="inline-flex items-center space-x-1.5 bg-emerald-50 border border-emerald-200 rounded-lg pl-2 pr-1 py-1">
                              <span className="font-bold text-slate-800">{h.employeeNama}</span>
                              <JenisBadge jenis={h.jenis} />
                              <button
                                onClick={() => handleRevokeKatim(h)}
                                disabled={busy}
                                title="Cabut hak"
                                className="text-rose-600 hover:bg-rose-100 rounded p-0.5 cursor-pointer disabled:opacity-50"
                              >
                                <UserX className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="grid md:grid-cols-2 gap-4 pt-1">
          <div className="space-y-3">
            <select
              value={katimTim}
              onChange={(e) => setKatimTim(e.target.value)}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              <option value="">— Pilih tim —</option>
              {timSummary.map(([tim]) => <option key={tim} value={tim}>{tim}</option>)}
            </select>
            <JenisSelector value={katimJenis} onChange={setKatimJenis} />
          </div>
          <div className="space-y-3">
            <PegawaiPicker pegawaiList={pegawaiList} value={katimEmpId} onChange={setKatimEmpId} />
            <button
              onClick={handleGrantKatim}
              disabled={!katimEmpId || !katimTim || busy}
              className="bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold rounded-xl px-4 py-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Tetapkan Katim
            </button>
          </div>
        </div>
      </section>

      {/* KEPSTA INFO */}
      <section className="bg-amber-50/60 border border-amber-200 rounded-2xl p-4 text-xs text-amber-950 flex items-start space-x-2">
        <Crown className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <span className="font-bold">Kepala Stasiun</span> tetap diatur di menu <span className="font-bold">Hak Akses Kepala Stasiun</span>.
          Pemegang hak aktif di sana yang akan tercetak sebagai penandatangan keputusan pada formulir cuti.
        </p>
      </section>

      {/* RIWAYAT */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-sm space-y-3">
        <h3 className="text-sm font-extrabold text-slate-900 flex items-center space-x-2">
          <History className="w-4 h-4 text-slate-500" /><span>Riwayat Terbaru</span>
        </h3>
        {history.length === 0 ? (
          <p className="text-xs text-slate-400">Belum ada riwayat.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="text-slate-500 text-[10px] uppercase tracking-wider">
                <tr>
                  <th className="text-left py-1.5 pr-3">Jabatan</th>
                  <th className="text-left py-1.5 pr-3">Pemegang</th>
                  <th className="text-left py-1.5 pr-3">Diberikan</th>
                  <th className="text-left py-1.5 pr-3">Dicabut</th>
                  <th className="text-left py-1.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map(h => (
                  <tr key={h.key}>
                    <td className="py-1.5 pr-3 font-semibold text-slate-700">{h.jabatan}</td>
                    <td className="py-1.5 pr-3"><span className="mr-1.5">{h.nama}</span><JenisBadge jenis={h.jenis} /></td>
                    <td className="py-1.5 pr-3 text-slate-500">{fmtDate(h.grantedAt)}</td>
                    <td className="py-1.5 pr-3 text-slate-500">{fmtDate(h.revokedAt)}</td>
                    <td className="py-1.5">
                      <span className={h.status === 'AKTIF' ? 'text-emerald-700 font-bold' : 'text-slate-400'}>
                        {h.status === 'AKTIF' ? 'Aktif' : 'Dicabut'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
