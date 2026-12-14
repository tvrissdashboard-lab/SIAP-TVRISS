import React, { useEffect, useState } from 'react';
import { Rocket, CalendarClock } from 'lucide-react';
import { Storage } from '../lib/storage';
import { hariIniISO, formatTanggalPanjang } from '../lib/cutiRules';

/**
 * Kartu rilis fitur (dipakai untuk setiap fitur baru: Cuti, Produksi, dst).
 * Admin fitur itu selalu bisa memakainya; pengguna lain baru melihat menunya
 * mulai tanggal rilis. Bisa dimajukan ("Rilis sekarang"), ditunda, atau
 * ditarik kembali kapan saja tanpa deploy ulang.
 */
type OnShow = (d: { title: string; message?: string; badge?: string; type?: 'success' | 'approval' | 'info' }) => void;

export const RilisFiturCard: React.FC<{
  kunci: string;            // kunci di app_settings, mis. CUTI_RILIS_PEGAWAI
  judul: string;            // mis. "Rilis Fitur Cuti untuk Pegawai"
  namaFitur: string;        // mis. "menu cuti"
  pengguna: string;         // mis. "Pegawai, Katim, dan Kepala Stasiun"
  admin: string;            // mis. "Admin SDM"
  adminName: string;
  onShowSuccess?: OnShow;
}> = ({ kunci: KUNCI, judul, namaFitur, pengguna, admin, adminName, onShowSuccess }) => {
  const [tersimpan, setTersimpan] = useState<string | null | undefined>(undefined);
  const [tanggal, setTanggal] = useState('');
  const [sibuk, setSibuk] = useState(false);

  useEffect(() => {
    Storage.getAppSetting(KUNCI).then(v => {
      const t = v && /^\d{4}-\d{2}-\d{2}$/.test(v.trim()) ? v.trim() : null;
      setTersimpan(t); setTanggal(t && t < '2099-01-01' ? t : hariIniISO());
    });
  }, [KUNCI]);

  const simpan = async (nilai: string, judul: string) => {
    setSibuk(true);
    const hasil = await Storage.setAppSetting(KUNCI, nilai, adminName);
    setSibuk(false);
    if (hasil.success) {
      setTersimpan(nilai); setTanggal(nilai);
      onShowSuccess?.({ title: judul, message: nilai <= hariIniISO()
        ? `${namaFitur[0].toUpperCase() + namaFitur.slice(1)} sudah terlihat oleh ${pengguna} (paling lambat 30 detik).`
        : `${pengguna} mulai melihat ${namaFitur} pada ${formatTanggalPanjang(nilai)}. ${admin} tetap bisa memakainya sekarang.`, type: 'success', badge: 'RILIS FITUR' });
    } else {
      onShowSuccess?.({ title: 'Gagal Menyimpan', message: hasil.message, type: 'info', badge: 'RILIS FITUR' });
    }
  };

  const hariIni = hariIniISO();
  const sudahRilis = tersimpan === null || (!!tersimpan && tersimpan <= hariIni);
  const belumDijadwalkan = !!tersimpan && tersimpan >= '2099-01-01';
  const tarik = () => {
    if (window.confirm(`Tarik kembali ${namaFitur}? ${pengguna} tidak akan melihatnya sampai dirilis lagi.`)) simpan('2099-12-31', 'Fitur Ditarik');
  };

  return (
    <div className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-sm space-y-4">
      <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2 border-b border-slate-100 pb-3">
        <Rocket className="w-4 h-4 text-amber-500" />{judul}
      </h3>
      {tersimpan === undefined ? <div className="text-xs text-slate-400">Memuat…</div> : (
        <>
          <div className={`text-xs rounded-xl border p-3 ${sudahRilis ? 'bg-emerald-50 border-emerald-300 text-emerald-900' : 'bg-amber-50 border-amber-300 text-amber-900'}`}>
            {tersimpan === null
              ? <><b>Sudah terbuka</b> untuk {pengguna} (tanggal rilis belum diatur).</>
              : sudahRilis
                ? <><b>Sudah rilis</b> sejak {formatTanggalPanjang(tersimpan)}. {pengguna} melihat {namaFitur}.</>
                : belumDijadwalkan
                  ? <><b>Belum rilis</b> dan belum dijadwalkan. Hanya {admin} yang bisa memakai {namaFitur} untuk saat ini.</>
                  : <><b>Belum rilis.</b> {pengguna} mulai melihat {namaFitur} pada <b>{formatTanggalPanjang(tersimpan)}</b> pukul 00.00 WIB. {admin} sudah bisa memakainya sekarang.</>}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1"><CalendarClock className="w-3.5 h-3.5" />Tanggal rilis</label>
              <input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm" />
            </div>
            <button disabled={sibuk || !tanggal || tanggal === tersimpan} onClick={() => simpan(tanggal, 'Tanggal Rilis Disimpan')}
              className="text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-xl px-4 py-2.5 cursor-pointer disabled:opacity-40">Simpan tanggal</button>
            {!sudahRilis && (
              <button disabled={sibuk} onClick={() => { if (window.confirm(`Rilis ${namaFitur} ke ${pengguna} sekarang?`)) simpan(hariIni, 'Fitur Dirilis'); }}
                className="text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-600 rounded-xl px-4 py-2.5 cursor-pointer disabled:opacity-40">Rilis sekarang</button>
            )}
            {sudahRilis && (
              <button disabled={sibuk} onClick={tarik}
                className="text-xs font-bold text-rose-700 border border-rose-300 bg-white hover:bg-rose-50 rounded-xl px-4 py-2.5 cursor-pointer disabled:opacity-40">Tarik kembali</button>
            )}
          </div>
          <p className="text-[11px] text-slate-500">Bisa dimajukan, ditunda, atau ditarik kembali kapan saja tanpa deploy ulang. Selama belum rilis, server juga menolak pengajuan baru dari {pengguna}.</p>
        </>
      )}
    </div>
  );
};

/** Kartu rilis Cuti (di Pengaturan System, untuk Admin SDM). */
export const RilisCutiCard: React.FC<{ adminName: string; onShowSuccess?: OnShow }> = (p) => (
  <RilisFiturCard kunci="CUTI_RILIS_PEGAWAI" judul="Rilis Fitur Cuti untuk Pegawai" namaFitur="menu cuti"
    pengguna="Pegawai, Katim, dan Kepala Stasiun" admin="Admin SDM" {...p} />
);
