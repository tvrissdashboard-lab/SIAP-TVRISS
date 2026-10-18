import React, { useState, useEffect, useCallback } from 'react';
import { ClipboardList, Plus, Link2, Save, Pencil, Trash2, X, Check, Lock, AlertTriangle, Clock, CalendarDays, ListChecks } from 'lucide-react';
import { Pegawai, LogbookKegiatan } from '../types';
import { Storage } from '../lib/storage';
import {
  getSelectableLogbookDates,
  isLogbookDateEditable,
  totalDurationMinutes,
  formatDurationLabel
} from '../lib/logbookTime';
import { LogbookRiwayatView } from './LogbookRiwayatView';

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

/**
 * Pengganti <input type="time"> bawaan browser. Dipakai supaya konsisten di semua
 * browser/OS dan tidak ada kesan "cuma bisa isi jam sekarang" (beberapa browser
 * memulai spinner input time bawaan dari jam aktual perangkat). Bebas pilih jam
 * berapa pun dalam 1 hari, termasuk jam yang sudah lewat jauh.
 */
const TimeSelect: React.FC<{ value: string; onChange: (v: string) => void; className?: string }> = ({ value, onChange, className }) => {
  const [h, m] = value ? value.split(':') : ['', ''];
  return (
    <div className={`flex items-center space-x-1 ${className || ''}`}>
      <select
        value={h}
        onChange={e => onChange(`${e.target.value}:${m || '00'}`)}
        className="px-2 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-900/20 bg-white"
      >
        <option value="" disabled>Jam</option>
        {HOURS.map(hh => <option key={hh} value={hh}>{hh}</option>)}
      </select>
      <span className="text-slate-400 text-xs">:</span>
      <select
        value={m}
        onChange={e => onChange(`${h || '00'}:${e.target.value}`)}
        className="px-2 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-900/20 bg-white"
      >
        <option value="" disabled>Menit</option>
        {MINUTES.map(mm => <option key={mm} value={mm}>{mm}</option>)}
      </select>
    </div>
  );
};

interface LogbookViewProps {
  currentPegawai: Pegawai | null;
  onShowSuccess?: (data: { title: string; message?: string; badge?: string; type?: 'success' | 'approval' | 'info' }) => void;
}

const DAY_TARGET_MINUTES = 8 * 60;

function formatTanggalLabel(tanggal: string): string {
  const [y, m, d] = tanggal.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

export const LogbookView: React.FC<LogbookViewProps> = ({ currentPegawai, onShowSuccess }) => {
  const [activeSubTab, setActiveSubTab] = useState<'ISI' | 'RIWAYAT'>('ISI');
  const [selectableDates, setSelectableDates] = useState<string[]>(() => getSelectableLogbookDates());
  const [selectedDate, setSelectedDate] = useState<string>(() => getSelectableLogbookDates()[0]);
  const [kegiatanList, setKegiatanList] = useState<LogbookKegiatan[]>([]);
  const [linkEviden, setLinkEviden] = useState<string>('');
  const [linkEvidenInput, setLinkEvidenInput] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSavingLink, setIsSavingLink] = useState(false);

  const [jamMulai, setJamMulai] = useState('');
  const [jamSelesai, setJamSelesai] = useState('');
  const [rincian, setRincian] = useState('');
  const [formError, setFormError] = useState('');
  const [isSubmittingKegiatan, setIsSubmittingKegiatan] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editJamMulai, setEditJamMulai] = useState('');
  const [editJamSelesai, setEditJamSelesai] = useState('');
  const [editRincian, setEditRincian] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<LogbookKegiatan | null>(null);

  // Re-cek daftar tanggal yang boleh diisi tiap menit, supaya kalau pengguna
  // membiarkan halaman terbuka melewati jam cutoff, statusnya ikut ter-update.
  useEffect(() => {
    const timer = setInterval(() => {
      const dates = getSelectableLogbookDates();
      setSelectableDates(dates);
      setSelectedDate(prev => (dates.includes(prev) ? prev : dates[0]));
    }, 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  const isEditable = isLogbookDateEditable(selectedDate);

  const loadForDate = useCallback(async () => {
    if (!currentPegawai) return;
    setIsLoading(true);
    const harian = await Storage.getLogbookHarian(currentPegawai.id, selectedDate);
    setLinkEviden(harian?.linkEviden || '');
    setLinkEvidenInput(harian?.linkEviden || '');
    if (harian) {
      const items = await Storage.getLogbookKegiatan(harian.id);
      setKegiatanList(items);
    } else {
      setKegiatanList([]);
    }
    setIsLoading(false);
  }, [currentPegawai, selectedDate]);

  useEffect(() => {
    loadForDate();
    setEditingId(null);
    setFormError('');
  }, [loadForDate]);

  const totalMinutes = totalDurationMinutes(kegiatanList);
  const sisaMinutes = Math.max(0, DAY_TARGET_MINUTES - totalMinutes);

  const handleAddKegiatan = async () => {
    if (!currentPegawai) return;
    setFormError('');

    if (!jamMulai || !jamSelesai) {
      setFormError('Jam mulai dan jam selesai wajib diisi.');
      return;
    }
    if (jamSelesai <= jamMulai) {
      setFormError('Jam selesai harus lebih besar dari jam mulai.');
      return;
    }
    if (!rincian.trim()) {
      setFormError('Rincian kegiatan wajib diisi.');
      return;
    }

    setIsSubmittingKegiatan(true);
    const result = await Storage.addLogbookKegiatan(currentPegawai.id, selectedDate, {
      jamMulai,
      jamSelesai,
      rincian: rincian.trim()
    });
    setIsSubmittingKegiatan(false);

    if (!result) {
      setFormError('Gagal menyimpan kegiatan. Silakan coba lagi.');
      return;
    }

    setJamMulai('');
    setJamSelesai('');
    setRincian('');
    await loadForDate();
    onShowSuccess?.({ title: 'Kegiatan tersimpan', message: 'Kegiatan berhasil ditambahkan ke logbook.', type: 'success' });
  };

  const startEdit = (item: LogbookKegiatan) => {
    setEditingId(item.id);
    setEditJamMulai(item.jamMulai);
    setEditJamSelesai(item.jamSelesai);
    setEditRincian(item.rincian);
  };

  const cancelEdit = () => {
    setEditingId(null);
  };

  const saveEdit = async () => {
    if (!editingId) return;
    if (!editJamMulai || !editJamSelesai || editJamSelesai <= editJamMulai || !editRincian.trim()) {
      return;
    }
    const success = await Storage.updateLogbookKegiatan(editingId, {
      jamMulai: editJamMulai,
      jamSelesai: editJamSelesai,
      rincian: editRincian.trim()
    });
    if (success) {
      setEditingId(null);
      await loadForDate();
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const success = await Storage.deleteLogbookKegiatan(deleteTarget.id);
    setDeleteTarget(null);
    if (success) {
      await loadForDate();
    }
  };

  const handleSaveLink = async () => {
    if (!currentPegawai) return;
    setIsSavingLink(true);
    const success = await Storage.saveLogbookLinkEviden(currentPegawai.id, selectedDate, linkEvidenInput.trim());
    setIsSavingLink(false);
    if (success) {
      setLinkEviden(linkEvidenInput.trim());
      onShowSuccess?.({ title: 'Link eviden tersimpan', type: 'success' });
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-blue-950 flex items-center justify-center shrink-0">
            <ClipboardList className="w-5 h-5 text-amber-300" />
          </div>
          <div>
            <h1 className="text-sm font-extrabold text-slate-900">Logbook Harian</h1>
            <p className="text-xs text-slate-500">Catatan realisasi kegiatan harian sesuai jadwal bezzeting yang ditetapkan.</p>
          </div>
        </div>
      </div>

      {/* Sub-tab switcher */}
      <div className="flex space-x-2">
        <button
          onClick={() => setActiveSubTab('ISI')}
          className={`flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeSubTab === 'ISI' ? 'bg-blue-950 text-white shadow-md' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          <ListChecks className="w-3.5 h-3.5" />
          <span>Isi Logbook</span>
        </button>
        <button
          onClick={() => setActiveSubTab('RIWAYAT')}
          className={`flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeSubTab === 'RIWAYAT' ? 'bg-blue-950 text-white shadow-md' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          <CalendarDays className="w-3.5 h-3.5" />
          <span>Riwayat Saya</span>
        </button>
      </div>

      {activeSubTab === 'RIWAYAT' ? (
        currentPegawai && <LogbookRiwayatView employeeId={currentPegawai.id} />
      ) : (
      <>
      {/* Pemilihan tanggal */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 space-y-3">
        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Tanggal Logbook</p>
        <div className="flex flex-wrap gap-2">
          {selectableDates.map(tgl => (
            <button
              key={tgl}
              onClick={() => setSelectedDate(tgl)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                selectedDate === tgl
                  ? 'bg-gradient-to-r from-blue-950 via-blue-900 to-indigo-900 text-white shadow-md'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {formatTanggalLabel(tgl)}
            </button>
          ))}
        </div>
        {selectableDates.length > 1 && (
          <div className="flex items-start space-x-2 bg-amber-50 border border-amber-200 rounded-xl p-2.5 text-[11px] text-amber-900">
            <Clock className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-600" />
            <p>Ini jam 00:00–00:59, jadi Anda masih bisa memilih tanggal kemarin untuk menyelesaikan logbook shift yang menyambung ke tengah malam.</p>
          </div>
        )}
        {!isEditable && (
          <div className="flex items-start space-x-2 bg-slate-100 border border-slate-200 rounded-xl p-2.5 text-[11px] text-slate-600">
            <Lock className="w-3.5 h-3.5 mt-0.5 shrink-0 text-slate-500" />
            <p>Logbook tanggal ini sudah melewati batas waktu (01:00 dini hari keesokan harinya) dan tidak bisa diubah lagi.</p>
          </div>
        )}
      </div>

      {/* Link Eviden */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 space-y-3">
        <div className="flex items-center space-x-2">
          <Link2 className="w-4 h-4 text-blue-900" />
          <p className="text-xs font-extrabold text-slate-900">Link Eviden Harian</p>
          <span className="text-[10px] text-slate-400 font-medium">(1 link untuk seluruh kegiatan tanggal ini)</span>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={linkEvidenInput}
            onChange={e => setLinkEvidenInput(e.target.value)}
            disabled={!isEditable}
            placeholder="Tempel link Google Drive / dokumen eviden di sini..."
            className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-900/20 disabled:bg-slate-50 disabled:text-slate-400"
          />
          <button
            onClick={handleSaveLink}
            disabled={!isEditable || isSavingLink || linkEvidenInput.trim() === linkEviden}
            className="flex items-center justify-center space-x-1.5 px-4 py-2 rounded-xl bg-blue-950 text-white text-xs font-bold hover:bg-blue-900 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{isSavingLink ? 'Menyimpan...' : 'Simpan Link'}</span>
          </button>
        </div>
      </div>

      {/* Form tambah kegiatan */}
      {isEditable && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 space-y-3">
          <p className="text-xs font-extrabold text-slate-900">Tambah Kegiatan</p>
          <div className="grid grid-cols-1 sm:grid-cols-[140px_140px_1fr] gap-3">
            <div>
              <label className="text-[10px] font-bold text-slate-500 uppercase">Jam Mulai</label>
              <TimeSelect value={jamMulai} onChange={setJamMulai} className="mt-1" />
            </div>
            <div>
              <label className="text-[10px] font-bold text-slate-500 uppercase">Jam Selesai</label>
              <TimeSelect value={jamSelesai} onChange={setJamSelesai} className="mt-1" />
            </div>
            <div>
              <label className="text-[10px] font-bold text-slate-500 uppercase">Rincian Kegiatan</label>
              <input type="text" value={rincian} onChange={e => setRincian(e.target.value)}
                placeholder="Contoh: Rapat koordinasi liputan..."
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-900/20" />
            </div>
          </div>
          {formError && (
            <p className="text-[11px] text-red-600 font-semibold flex items-center space-x-1">
              <AlertTriangle className="w-3.5 h-3.5" /><span>{formError}</span>
            </p>
          )}
          <button
            onClick={handleAddKegiatan}
            disabled={isSubmittingKegiatan}
            className="flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300 transition-all disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isSubmittingKegiatan ? 'Menyimpan...' : 'Tambah Kegiatan'}</span>
          </button>
        </div>
      )}

      {/* Tabel kegiatan */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-5 pb-3 flex items-center justify-between flex-wrap gap-2">
          <p className="text-xs font-extrabold text-slate-900">Daftar Kegiatan — {formatTanggalLabel(selectedDate)}</p>
          <div className={`text-[11px] font-bold px-3 py-1 rounded-full ${totalMinutes >= DAY_TARGET_MINUTES ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
            Total: {formatDurationLabel(totalMinutes)} {sisaMinutes > 0 ? `(kurang ${formatDurationLabel(sisaMinutes)} dari target 8 jam)` : '— target 8 jam tercapai'}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500 text-[10px] uppercase font-bold">
              <tr>
                <th className="px-5 py-2.5 text-left">No</th>
                <th className="px-3 py-2.5 text-left">Jam</th>
                <th className="px-3 py-2.5 text-left">Rincian Kegiatan</th>
                {isEditable && <th className="px-5 py-2.5 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading && (
                <tr><td colSpan={4} className="px-5 py-6 text-center text-slate-400">Memuat data...</td></tr>
              )}
              {!isLoading && kegiatanList.length === 0 && (
                <tr><td colSpan={4} className="px-5 py-6 text-center text-slate-400">Belum ada kegiatan tercatat untuk tanggal ini.</td></tr>
              )}
              {!isLoading && kegiatanList.map((item, idx) => (
                <tr key={item.id} className="hover:bg-slate-50/60">
                  {editingId === item.id ? (
                    <>
                      <td className="px-5 py-2.5 text-slate-400">{idx + 1}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center space-x-1">
                          <TimeSelect value={editJamMulai} onChange={setEditJamMulai} />
                          <span className="text-slate-400">-</span>
                          <TimeSelect value={editJamSelesai} onChange={setEditJamSelesai} />
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <input type="text" value={editRincian} onChange={e => setEditRincian(e.target.value)}
                          className="w-full px-2 py-1 rounded-lg border border-slate-200 text-xs" />
                      </td>
                      <td className="px-5 py-2.5">
                        <div className="flex items-center justify-end space-x-1.5">
                          <button onClick={saveEdit} className="p-1.5 rounded-lg bg-emerald-100 text-emerald-700 hover:bg-emerald-200">
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button onClick={cancelEdit} className="p-1.5 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200">
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="px-5 py-2.5 text-slate-400">{idx + 1}</td>
                      <td className="px-3 py-2.5 font-bold text-slate-700 whitespace-nowrap">{item.jamMulai} - {item.jamSelesai}</td>
                      <td className="px-3 py-2.5 text-slate-700">{item.rincian}</td>
                      {isEditable && (
                        <td className="px-5 py-2.5">
                          <div className="flex items-center justify-end space-x-1.5">
                            <button onClick={() => startEdit(item)} className="p-1.5 rounded-lg bg-blue-50 text-blue-900 hover:bg-blue-100">
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button onClick={() => setDeleteTarget(item)} className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Konfirmasi hapus */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-5 space-y-3">
            <p className="text-sm font-extrabold text-slate-900">Hapus kegiatan ini?</p>
            <p className="text-xs text-slate-500">
              "{deleteTarget.rincian}" ({deleteTarget.jamMulai}-{deleteTarget.jamSelesai}) akan dihapus permanen dari logbook.
            </p>
            <div className="flex justify-end space-x-2 pt-1">
              <button onClick={() => setDeleteTarget(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 text-xs font-bold hover:bg-slate-200">
                Batal
              </button>
              <button onClick={confirmDelete} className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700">
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}
      </>
      )}
    </div>
  );
};
