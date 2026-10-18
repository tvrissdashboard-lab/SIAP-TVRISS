import React, { useState, useMemo } from 'react';
import { Users2, UserCheck, ShieldAlert, Check, History, XCircle } from 'lucide-react';
import { Pegawai, UserAccount, AdminUnorAccessRecord } from '../types';
import { Storage } from '../lib/storage';

interface AdminUnorAccessManagementViewProps {
  pegawaiList: Pegawai[];
  currentUser: UserAccount | null;
  currentPegawai?: Pegawai | null;
  allAccessRecords: AdminUnorAccessRecord[];
  onRefreshData: () => void;
  onShowSuccess: (data: { title: string; message?: string; badge?: string; type?: 'success' | 'approval' | 'info' }) => void;
}

export const AdminUnorAccessManagementView: React.FC<AdminUnorAccessManagementViewProps> = ({
  pegawaiList,
  currentUser,
  currentPegawai,
  allAccessRecords,
  onRefreshData,
  onShowSuccess
}) => {
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [selectedKelompok, setSelectedKelompok] = useState('');
  const [revokeTarget, setRevokeTarget] = useState<AdminUnorAccessRecord | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const activePegawaiList = pegawaiList.filter(p => p.aktif !== false);
  const kelompokOptions = useMemo(() => {
    const set = new Set<string>();
    pegawaiList.forEach(p => set.add(p.kelompokRekap || p.unitKerja));
    return Array.from(set).sort();
  }, [pegawaiList]);

  const activeRecords = allAccessRecords.filter(r => r.status === 'AKTIF');
  const historyRecords = allAccessRecords.filter(r => r.status !== 'AKTIF');

  const adminName = currentUser?.username === 'admin' ? 'Admin System' : (currentPegawai?.nama || 'Admin');

  const handleGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmployeeId || !selectedKelompok) return;
    const emp = pegawaiList.find(p => p.id === selectedEmployeeId);
    if (!emp) return;

    setIsSubmitting(true);
    const res = await Storage.grantAdminUnorAccess(emp, selectedKelompok, adminName);
    setIsSubmitting(false);

    if (res.success) {
      onRefreshData();
      setSelectedEmployeeId('');
      setSelectedKelompok('');
      onShowSuccess({
        title: 'Hak Akses Admin Unor Diberikan',
        message: res.message,
        badge: 'ADMIN UNOR',
        type: 'success'
      });
    }
  };

  const confirmRevoke = async () => {
    if (!revokeTarget) return;
    const res = await Storage.revokeAdminUnorAccess(revokeTarget.id, adminName);
    setRevokeTarget(null);
    if (res.success) {
      onRefreshData();
      onShowSuccess({ title: 'Hak Akses Dicabut', message: res.message, type: 'info' });
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-blue-950 flex items-center justify-center shrink-0">
            <Users2 className="w-5 h-5 text-amber-300" />
          </div>
          <div>
            <h1 className="text-sm font-extrabold text-slate-900">Hak Akses Admin Unor</h1>
            <p className="text-xs text-slate-500">
              Berikan/cabut akses lihat "Rekap Logbook Per Unor" untuk pegawai tertentu, terkunci ke 1 Kelompok Rekap.
              Pegawai tetap login pakai akunnya sendiri — tidak ada akun baru.
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
        <div className="flex items-center space-x-2 mb-3">
          <UserCheck className="w-3.5 h-3.5 text-slate-500" />
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Berikan Akses Baru</p>
        </div>
        <form onSubmit={handleGrant} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-end">
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase">Pegawai</label>
            <select value={selectedEmployeeId} onChange={e => setSelectedEmployeeId(e.target.value)} required
              className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-900/20">
              <option value="">-- Pilih pegawai --</option>
              {activePegawaiList.map(p => (
                <option key={p.id} value={p.id}>{p.nama} ({p.nip}) — {p.unitKerja}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase">Kelompok Rekap</label>
            <select value={selectedKelompok} onChange={e => setSelectedKelompok(e.target.value)} required
              className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-900/20">
              <option value="">-- Pilih kelompok --</option>
              {kelompokOptions.map(k => <option key={k} value={k}>{k}</option>)}
            </select>
          </div>
          <button type="submit" disabled={isSubmitting}
            className="flex items-center justify-center space-x-1.5 px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300 disabled:opacity-50">
            <Check className="w-3.5 h-3.5" />
            <span>Berikan Akses</span>
          </button>
        </form>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-5 pb-3">
          <p className="text-xs font-extrabold text-slate-900">Akses Aktif ({activeRecords.length})</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500 text-[10px] uppercase font-bold">
              <tr>
                <th className="px-5 py-2.5 text-left">Pegawai</th>
                <th className="px-3 py-2.5 text-left">Kelompok Rekap</th>
                <th className="px-3 py-2.5 text-left">Diberikan Sejak</th>
                <th className="px-5 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeRecords.length === 0 && (
                <tr><td colSpan={4} className="px-5 py-6 text-center text-slate-400">Belum ada akses Admin Unor yang diberikan.</td></tr>
              )}
              {activeRecords.map(r => (
                <tr key={r.id} className="hover:bg-slate-50/60">
                  <td className="px-5 py-2.5">
                    <p className="font-bold text-slate-800">{r.employeeNama}</p>
                    <p className="text-[10px] text-slate-400">{r.employeeNip}</p>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-blue-50 text-blue-900">{r.kelompokRekap}</span>
                  </td>
                  <td className="px-3 py-2.5 text-slate-500">{new Date(r.grantedAt).toLocaleDateString('id-ID')}</td>
                  <td className="px-5 py-2.5 text-right">
                    <button onClick={() => setRevokeTarget(r)}
                      className="flex items-center space-x-1 ml-auto px-3 py-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 font-bold">
                      <XCircle className="w-3.5 h-3.5" /><span>Cabut</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {historyRecords.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="p-5 pb-3 flex items-center space-x-2">
            <History className="w-3.5 h-3.5 text-slate-400" />
            <p className="text-xs font-extrabold text-slate-900">Riwayat Dicabut ({historyRecords.length})</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <tbody className="divide-y divide-slate-100">
                {historyRecords.map(r => (
                  <tr key={r.id} className="text-slate-400">
                    <td className="px-5 py-2">{r.employeeNama} — {r.kelompokRekap}</td>
                    <td className="px-3 py-2">Dicabut {r.revokedAt ? new Date(r.revokedAt).toLocaleDateString('id-ID') : ''} oleh {r.revokedBy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {revokeTarget && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-5 space-y-3">
            <div className="flex items-center space-x-2 text-amber-600">
              <ShieldAlert className="w-5 h-5" />
              <p className="text-sm font-extrabold text-slate-900">Cabut hak akses ini?</p>
            </div>
            <p className="text-xs text-slate-500">
              {revokeTarget.employeeNama} tidak akan bisa lagi melihat rekap logbook kelompok "{revokeTarget.kelompokRekap}" setelah ini.
            </p>
            <div className="flex justify-end space-x-2 pt-1">
              <button onClick={() => setRevokeTarget(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 text-xs font-bold hover:bg-slate-200">
                Batal
              </button>
              <button onClick={confirmRevoke} className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700">
                Ya, Cabut
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
