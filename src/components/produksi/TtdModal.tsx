import React, { useState } from 'react';
import { X, KeyRound, ShieldCheck } from 'lucide-react';
import { TandaTanganInput } from '../TandaTanganInput';

/**
 * Jendela tanda tangan di perangkat UM.
 * - Pengisi acara: cukup tanda tangan (tanpa password).
 * - Pejabat (mode tablet): mengetik password SIAP-nya sendiri, lalu tanda tangan langsung.
 *   Password dicek di server; tanda tangan tersimpan pejabat TIDAK dipakai dari sini.
 */
export const TtdModal: React.FC<{
  judul: string;
  keterangan?: React.ReactNode;
  minta_password?: boolean;
  namaPenanda: string;
  onBatal: () => void;
  onKirim: (ttd: string, password?: string) => Promise<{ ok: boolean; pesan?: string }>;
}> = ({ judul, keterangan, minta_password, namaPenanda, onBatal, onKirim }) => {
  const [password, setPassword] = useState('');
  const [pesan, setPesan] = useState<string | null>(null);
  const [sibuk, setSibuk] = useState(false);

  const simpan = async (ttd: string) => {
    if (minta_password && !password) { setPesan(`Isi password SIAP milik ${namaPenanda} terlebih dahulu.`); return; }
    setSibuk(true); setPesan(null);
    const h = await onKirim(ttd, minta_password ? password : undefined);
    setSibuk(false);
    if (!h.ok) { setPesan(h.pesan || 'Gagal menyimpan.'); setPassword(''); }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 bg-blue-950 text-white">
          <div className="font-extrabold text-sm flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-amber-300" />{judul}</div>
          <button onClick={onBatal} className="p-1 rounded hover:bg-white/10 cursor-pointer" aria-label="Tutup"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-5 space-y-3">
          <div className="text-sm font-bold text-slate-900">{namaPenanda}</div>
          {keterangan && <div className="text-xs text-slate-600">{keterangan}</div>}
          {minta_password && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1"><KeyRound className="w-3.5 h-3.5" />Password SIAP {namaPenanda}</label>
              <input type="password" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm" placeholder="Diketik sendiri oleh yang bersangkutan" />
              <p className="text-[11px] text-slate-500 mt-1">Password dicek oleh server dan tidak disimpan di perangkat ini.</p>
            </div>
          )}
          <TandaTanganInput tersimpan={null} onSimpan={simpan} menyimpan={sibuk} />
          {pesan && <p className="text-xs font-semibold text-rose-700">{pesan}</p>}
        </div>
      </div>
    </div>
  );
};
