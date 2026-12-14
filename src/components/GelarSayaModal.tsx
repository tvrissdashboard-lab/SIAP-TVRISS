/** Pegawai mengisi gelar pendidikannya sendiri — dipakai untuk nama di surat (produksi, dll.) */
import React, { useState } from 'react';
import { GraduationCap, X } from 'lucide-react';
import { Pegawai } from '../types';
import { DataProduksi, namaBergelar } from '../lib/produksi';

export const GelarSayaModal: React.FC<{ pegawai: Pegawai; onTutup: () => void; onTersimpan: () => void }> = ({ pegawai, onTutup, onTersimpan }) => {
  const [depan, setDepan] = useState(pegawai.gelarDepan || '');
  const [belakang, setBelakang] = useState(pegawai.gelarBelakang || '');
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const simpan = async () => {
    setSibuk(true); setGalat(null);
    const h = await DataProduksi.ubahGelar(pegawai.id, depan.trim(), belakang.trim());
    setSibuk(false);
    if (!h.ok) { setGalat(h.pesan || 'Gagal menyimpan.'); return; }
    onTersimpan(); onTutup();
  };
  const inp = 'w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm focus:border-blue-600 focus:bg-white focus:outline-none';
  return (
    <div className="fixed inset-0 z-[80] bg-slate-900/50 flex items-center justify-center p-4" onClick={onTutup}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="font-extrabold text-slate-900 flex items-center gap-2"><GraduationCap className="w-5 h-5 text-blue-800" />Gelar pendidikan saya</h3>
          <button onClick={onTutup} className="text-slate-400 cursor-pointer" aria-label="Tutup"><X className="w-5 h-5" /></button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="block text-xs font-bold text-slate-700 mb-1">Gelar depan</label><input value={depan} onChange={(e) => setDepan(e.target.value)} placeholder="mis. Drs." className={inp} /></div>
          <div><label className="block text-xs font-bold text-slate-700 mb-1">Gelar belakang</label><input value={belakang} onChange={(e) => setBelakang(e.target.value)} placeholder="mis. S.Si, M.M" className={inp} /></div>
        </div>
        <div className="text-xs bg-slate-50 border border-slate-200 rounded-xl p-3">Tercetak di surat: <b>{namaBergelar(pegawai.nama, depan, belakang)}</b></div>
        {galat && <div className="text-xs font-semibold text-rose-700">{galat}</div>}
        <div className="flex justify-end gap-2">
          <button onClick={onTutup} className="text-sm font-bold text-slate-600 px-4 py-2 cursor-pointer">Batal</button>
          <button onClick={simpan} disabled={sibuk} className="text-sm font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-xl px-5 py-2 cursor-pointer disabled:opacity-50">{sibuk ? 'Menyimpan…' : 'Simpan'}</button>
        </div>
      </div>
    </div>
  );
};
