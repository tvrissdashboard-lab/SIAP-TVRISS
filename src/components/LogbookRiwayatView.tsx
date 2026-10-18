import React, { useState, useEffect, useCallback } from 'react';
import { ChevronDown, ChevronRight, Link2, Clock, CalendarDays } from 'lucide-react';
import { LogbookHarian, LogbookKegiatan } from '../types';
import { Storage } from '../lib/storage';
import { totalDurationMinutes, formatDurationLabel } from '../lib/logbookTime';

interface LogbookRiwayatViewProps {
  employeeId: string;
}

const DAY_TARGET_MINUTES = 8 * 60;

function formatTanggalLabel(tanggal: string): string {
  const [y, m, d] = tanggal.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

export const LogbookRiwayatView: React.FC<LogbookRiwayatViewProps> = ({ employeeId }) => {
  const [harianList, setHarianList] = useState<LogbookHarian[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [kegiatanByHarianId, setKegiatanByHarianId] = useState<Record<string, LogbookKegiatan[]>>({});
  const [loadingDetailId, setLoadingDetailId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    const list = await Storage.getLogbookHarianForEmployee(employeeId);
    setHarianList(list);
    setIsLoading(false);
  }, [employeeId]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleExpand = async (harian: LogbookHarian) => {
    if (expandedId === harian.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(harian.id);
    if (!kegiatanByHarianId[harian.id]) {
      setLoadingDetailId(harian.id);
      const items = await Storage.getLogbookKegiatan(harian.id);
      setKegiatanByHarianId(prev => ({ ...prev, [harian.id]: items }));
      setLoadingDetailId(null);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
      <div className="p-5 pb-3 flex items-center space-x-2">
        <CalendarDays className="w-4 h-4 text-blue-900" />
        <p className="text-xs font-extrabold text-slate-900">Riwayat Logbook Saya</p>
      </div>

      {isLoading && <p className="px-5 pb-5 text-xs text-slate-400">Memuat riwayat...</p>}

      {!isLoading && harianList.length === 0 && (
        <p className="px-5 pb-5 text-xs text-slate-400">Belum ada riwayat logbook tercatat.</p>
      )}

      {!isLoading && harianList.length > 0 && (
        <div className="divide-y divide-slate-100">
          {harianList.map(harian => {
            const isExpanded = expandedId === harian.id;
            const items = kegiatanByHarianId[harian.id];
            const totalMinutes = items ? totalDurationMinutes(items) : null;

            return (
              <div key={harian.id}>
                <button
                  onClick={() => toggleExpand(harian)}
                  className="w-full flex items-center justify-between px-5 py-3 hover:bg-slate-50 transition-all text-left"
                >
                  <div className="flex items-center space-x-2.5 min-w-0">
                    {isExpanded ? <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                    <span className="text-xs font-bold text-slate-800">{formatTanggalLabel(harian.tanggal)}</span>
                  </div>
                  <div className="flex items-center space-x-2 shrink-0">
                    {harian.linkEviden && (
                      <span className="flex items-center space-x-1 text-[10px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full font-bold">
                        <Link2 className="w-3 h-3" /><span>Eviden</span>
                      </span>
                    )}
                    {totalMinutes !== null && (
                      <span className={`flex items-center space-x-1 text-[10px] px-2 py-0.5 rounded-full font-bold ${
                        totalMinutes >= DAY_TARGET_MINUTES ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                      }`}>
                        <Clock className="w-3 h-3" /><span>{formatDurationLabel(totalMinutes)}</span>
                      </span>
                    )}
                  </div>
                </button>

                {isExpanded && (
                  <div className="px-5 pb-4 pl-11 space-y-2">
                    {harian.linkEviden && (
                      <a href={harian.linkEviden} target="_blank" rel="noopener noreferrer"
                        className="text-[11px] text-blue-700 underline break-all block mb-2">
                        {harian.linkEviden}
                      </a>
                    )}
                    {loadingDetailId === harian.id && <p className="text-xs text-slate-400">Memuat kegiatan...</p>}
                    {items && items.length === 0 && <p className="text-xs text-slate-400">Tidak ada kegiatan tercatat.</p>}
                    {items && items.map(item => (
                      <div key={item.id} className="flex items-start space-x-2 text-xs">
                        <span className="font-bold text-slate-500 whitespace-nowrap">{item.jamMulai}-{item.jamSelesai}</span>
                        <span className="text-slate-700">{item.rincian}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
