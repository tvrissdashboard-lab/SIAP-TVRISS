import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Users2, Download, Filter, Link2, AlertTriangle, Lock } from 'lucide-react';
import { Storage } from '../lib/storage';
import { Pegawai, LogbookHarian, LogbookKegiatan } from '../types';
import { totalDurationMinutes, formatDurationLabel } from '../lib/logbookTime';

interface LogbookAdminViewProps {
  pegawaiList: Pegawai[];
  /** Kalau terisi (akun dengan hak akses Admin Unor, bukan Admin/Kepsta penuh),
   *  dropdown dikunci hanya ke kelompok-kelompok dalam daftar ini. */
  allowedKelompokList?: string[];
}

type RekapRow = { harian: LogbookHarian; pegawaiNama: string; pegawaiNip: string; kegiatan: LogbookKegiatan[] };

const DAY_TARGET_MINUTES = 8 * 60;

function formatDateLocalInput(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function defaultStartOfMonth(): string {
  const now = new Date();
  return formatDateLocalInput(new Date(now.getFullYear(), now.getMonth(), 1));
}

function csvEscape(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export const LogbookAdminView: React.FC<LogbookAdminViewProps> = ({ pegawaiList, allowedKelompokList }) => {
  const kelompokOptions = useMemo(() => {
    const set = new Set<string>();
    pegawaiList.forEach(p => set.add(p.kelompokRekap || p.unitKerja));
    const all = Array.from(set).sort();
    if (allowedKelompokList && allowedKelompokList.length > 0) {
      return all.filter(k => allowedKelompokList.includes(k));
    }
    return all;
  }, [pegawaiList, allowedKelompokList]);

  const isLocked = !!allowedKelompokList && allowedKelompokList.length === 1;
  const [kelompokRekap, setKelompokRekap] = useState<string>(kelompokOptions[0] || '');
  const [startDate, setStartDate] = useState<string>(defaultStartOfMonth());
  const [endDate, setEndDate] = useState<string>(formatDateLocalInput(new Date()));
  const [rows, setRows] = useState<RekapRow[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  const loadRekap = useCallback(async () => {
    if (!kelompokRekap) return;
    setIsLoading(true);
    setHasSearched(true);
    const data = await Storage.getLogbookRekapForKelompok(kelompokRekap, startDate, endDate);
    setRows(data);
    setIsLoading(false);
  }, [kelompokRekap, startDate, endDate]);

  useEffect(() => {
    loadRekap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleExportCsv = () => {
    const header = ['Nama Pegawai', 'NIP', 'Tanggal', 'Jam Mulai', 'Jam Selesai', 'Rincian Kegiatan', 'Total Durasi Hari Itu', 'Link Eviden'];
    const lines: string[] = [header.join(',')];

    rows.forEach(row => {
      const totalLabel = formatDurationLabel(totalDurationMinutes(row.kegiatan));
      if (row.kegiatan.length === 0) {
        lines.push([
          csvEscape(row.pegawaiNama), csvEscape(row.pegawaiNip), row.harian.tanggal,
          '', '', '(belum ada kegiatan tercatat)', totalLabel, csvEscape(row.harian.linkEviden || '')
        ].join(','));
      } else {
        row.kegiatan.forEach(k => {
          lines.push([
            csvEscape(row.pegawaiNama), csvEscape(row.pegawaiNip), row.harian.tanggal,
            k.jamMulai, k.jamSelesai, csvEscape(k.rincian), totalLabel, csvEscape(row.harian.linkEviden || '')
          ].join(','));
        });
      }
    });

    const csvContent = '\uFEFF' + lines.join('\n'); // BOM biar Excel baca UTF-8 dengan benar
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `logbook_${kelompokRekap.replace(/\s+/g, '_')}_${startDate}_sd_${endDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-blue-950 flex items-center justify-center shrink-0">
            <Users2 className="w-5 h-5 text-amber-300" />
          </div>
          <div>
            <h1 className="text-sm font-extrabold text-slate-900">Rekap Logbook Per Unit Kerja</h1>
            <p className="text-xs text-slate-500">Lihat & ekspor realisasi logbook harian pegawai per unor untuk diolah lebih lanjut.</p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
        <div className="flex items-center space-x-2 mb-3">
          <Filter className="w-3.5 h-3.5 text-slate-500" />
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Filter</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px_140px_auto] gap-3 items-end">
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase">Kelompok Rekap</label>
            {isLocked ? (
              <div className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-600 flex items-center space-x-1.5">
                <Lock className="w-3 h-3 text-slate-400" />
                <span>{kelompokRekap}</span>
              </div>
            ) : (
              <select value={kelompokRekap} onChange={e => setKelompokRekap(e.target.value)}
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-900/20">
                {kelompokOptions.map(u => <option key={u} value={u}>{u}</option>)}
              </select>
            )}
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase">Dari Tanggal</label>
            <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)}
              className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-900/20" />
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase">Sampai Tanggal</label>
            <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)}
              className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-900/20" />
          </div>
          <button onClick={loadRekap} disabled={isLoading}
            className="px-4 py-2 rounded-xl bg-blue-950 text-white text-xs font-bold hover:bg-blue-900 disabled:opacity-50">
            {isLoading ? 'Memuat...' : 'Tampilkan'}
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-5 pb-3 flex items-center justify-between flex-wrap gap-2">
          <p className="text-xs font-extrabold text-slate-900">
            Hasil — {kelompokRekap} ({rows.length} entri harian)
          </p>
          <button onClick={handleExportCsv} disabled={rows.length === 0}
            className="flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300 disabled:opacity-40 disabled:cursor-not-allowed">
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500 text-[10px] uppercase font-bold">
              <tr>
                <th className="px-5 py-2.5 text-left">Pegawai</th>
                <th className="px-3 py-2.5 text-left">Tanggal</th>
                <th className="px-3 py-2.5 text-left">Jumlah Kegiatan</th>
                <th className="px-3 py-2.5 text-left">Total Durasi</th>
                <th className="px-3 py-2.5 text-left">Eviden</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!isLoading && hasSearched && rows.length === 0 && (
                <tr><td colSpan={5} className="px-5 py-6 text-center text-slate-400">Tidak ada data logbook untuk filter ini.</td></tr>
              )}
              {rows.map(row => {
                const minutes = totalDurationMinutes(row.kegiatan);
                return (
                  <tr key={row.harian.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-2.5">
                      <p className="font-bold text-slate-800">{row.pegawaiNama}</p>
                      <p className="text-[10px] text-slate-400">{row.pegawaiNip}</p>
                    </td>
                    <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">{row.harian.tanggal}</td>
                    <td className="px-3 py-2.5 text-slate-600">{row.kegiatan.length} kegiatan</td>
                    <td className="px-3 py-2.5">
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${minutes >= DAY_TARGET_MINUTES ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                        {formatDurationLabel(minutes)}
                        {minutes < DAY_TARGET_MINUTES && ' (kurang dari 8 jam)'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      {row.harian.linkEviden ? (
                        <a href={row.harian.linkEviden} target="_blank" rel="noopener noreferrer"
                          className="flex items-center space-x-1 text-blue-700 hover:underline">
                          <Link2 className="w-3 h-3" /><span>Lihat</span>
                        </a>
                      ) : (
                        <span className="flex items-center space-x-1 text-slate-400">
                          <AlertTriangle className="w-3 h-3" /><span>Belum ada</span>
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
