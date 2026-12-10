import React, { useEffect, useState } from 'react';
import { Rocket, CalendarClock } from 'lucide-react';
import { Storage } from '../lib/storage';
import { hariIniISO, formatTanggalPanjang } from '../lib/cutiRules';

/**
 * Pengaturan tanggal rilis fitur cuti untuk pegawai (selain Admin).
 * Admin SDM selalu bisa memakai fitur cuti. Pegawai, Katim, dan Kepala Stasiun
 * baru melihat menu cuti mulai tanggal ini. Bisa dimajukan (rilis sekarang)
 * atau ditunda kapan saja tanpa deploy ulang.
 */
const KUNCI = 'CUTI_RILIS_PEGAWAI';

export const RilisCutiCard: React.FC<{
  adminName: string;
  onShowSuccess?: (d: { title: string; message?: string; badge?: string; type?: 'success' | 'approval' | 'info' }) => void;
}> = ({ adminName, onShowSuccess }) => {
  const [tersimpan, setTersimpan] = useState<string | null | undefined>(undefined);
  const [tanggal, setTanggal] = useState('');
  const [sibuk, setSibuk] = useState(false);

  useEffect(() => {
    Storage.getAppSetting(KUNCI).then(v => {
      const t = v && /^\d{4}-\d{2}-\d{2}$/.test(v.trim()) ? v.trim() : null;
      setTersimpan(t); setTanggal(t || hariIniISO());
    });
  }, []);

  const simpan = async (nilai: string, judul: string) => {
    setSibuk(true);
    const hasil = await Storage.setAppSetting(KUNCI, nilai, adminName);
    setSibuk(false);
    if (hasil.success) {
      setTersimpan(nilai); setTanggal(nilai);
      onShowSuccess?.({ title: judul, message: nilai <= hariIniISO()
        ? 'Fitur cuti sudah terlihat oleh semua pegawai (setelah mereka memuat ulang halaman).'
        : `Pegawai mulai melihat fitur cuti pada ${formatTanggalPanjang(nilai)}. Admin SDM tetap bisa memakainya sekarang.`, type: 'success', badge: 'RILIS CUTI' });
    } else {
      onShowSuccess?.({ title: 'Gagal Menyimpan', message: hasil.message, type: 'info', badge: 'RILIS CUTI' });
    }
  };

  const hariIni = hariIniISO();
  const sudahRilis = tersimpan === null || (!!tersimpan && tersimpan <= hariIni);

  return (
    <div className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-sm space-y-4">
      <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2 border-b border-slate-100 pb-3">
        <Rocket className="w-4 h-4 text-amber-500" />Rilis Fitur Cuti untuk Pegawai
      </h3>
      {tersimpan === undefined ? <div className="text-xs text-slate-400">Memuat…</div> : (
        <>
          <div className={`text-xs rounded-xl border p-3 ${sudahRilis ? 'bg-emerald-50 border-emerald-300 text-emerald-900' : 'bg-amber-50 border-amber-300 text-amber-900'}`}>
            {tersimpan === null
              ? <><b>Sudah terbuka</b> untuk semua pegawai (tanggal rilis belum diatur).</>
              : sudahRilis
                ? <><b>Sudah rilis</b> sejak {formatTanggalPanjang(tersimpan)}. Semua pegawai melihat menu cuti.</>
                : <><b>Belum rilis.</b> Pegawai, Katim, dan Kepala Stasiun mulai melihat menu cuti pada <b>{formatTanggalPanjang(tersimpan)}</b> pukul 00.00 WIB. Admin SDM sudah bisa memakai semua fitur cuti sekarang.</>}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1"><CalendarClock className="w-3.5 h-3.5" />Tanggal rilis untuk pegawai</label>
              <input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm" />
            </div>
            <button disabled={sibuk || !tanggal || tanggal === tersimpan} onClick={() => simpan(tanggal, 'Tanggal Rilis Disimpan')}
              className="text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-xl px-4 py-2.5 cursor-pointer disabled:opacity-40">Simpan tanggal</button>
            {!sudahRilis && (
              <button disabled={sibuk} onClick={() => { if (window.confirm('Rilis fitur cuti ke semua pegawai sekarang?')) simpan(hariIni, 'Fitur Cuti Dirilis'); }}
                className="text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-600 rounded-xl px-4 py-2.5 cursor-pointer disabled:opacity-40">Rilis sekarang</button>
            )}
          </div>
          <p className="text-[11px] text-slate-500">Bisa dimajukan atau ditunda kapan saja tanpa deploy ulang. Untuk menunda, pilih tanggal yang lebih lambat lalu Simpan. Selama belum rilis, server juga menolak pengajuan cuti dari pegawai.</p>
        </>
      )}
    </div>
  );
};
