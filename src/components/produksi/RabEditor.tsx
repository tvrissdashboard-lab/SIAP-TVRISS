/**
 * Editor Rencana / Realisasi Anggaran Biaya — bagian A Pra Produksi, B Produksi,
 * C Kebutuhan Produksi, D Pasca Produksi. Baris template (baku) selalu tampil walau Rp -.
 * Per baris: Uraian · Volume × Harga satuan = Jumlah (otomatis).
 */
import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { BarisRab, KelompokRab, KELOMPOK_RAB, barisRabBaru, jumlahBaris, totalRab, rupiah } from '../../lib/produksi';

const inp = 'w-full bg-slate-50 border border-slate-300 rounded-lg px-2 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none disabled:opacity-70';

export const RabEditor: React.FC<{ rows: BarisRab[]; boleh: boolean; onChange: (rows: BarisRab[]) => void }> = ({ rows, boleh, onChange }) => {
  const ubah = (id: string, k: Partial<BarisRab>) => onChange(rows.map(r => r.id === id ? { ...r, ...k } : r));
  const tambah = (kel: KelompokRab) => {
    const baru = barisRabBaru(kel);
    // sisipkan setelah baris terakhir kelompok yang sama
    let idx = -1; rows.forEach((r, i) => { if (r.kelompok === kel) idx = i; });
    const salin = [...rows]; salin.splice(idx + 1, 0, baru); onChange(salin);
  };
  const hapus = (id: string) => onChange(rows.filter(r => r.id !== id));
  const angka = (v: string) => Math.max(0, Number(String(v).replace(/[^\d.,]/g, '').replace(/\./g, '').replace(',', '.')) || 0);

  return (
    <div className="space-y-3">
      <div className="hidden sm:grid grid-cols-12 gap-2 text-[10px] font-bold text-slate-500 px-1">
        <div className="col-span-2">Akun</div><div className="col-span-4">Kegiatan / uraian</div><div className="col-span-1 text-center">Volume</div>
        <div className="col-span-2 text-right">Harga satuan (Rp)</div><div className="col-span-2 text-right">Jumlah</div><div className="col-span-1" />
      </div>
      {(Object.keys(KELOMPOK_RAB) as KelompokRab[]).map(kel => {
        const isi = rows.filter(r => r.kelompok === kel);
        return (
          <div key={kel} className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between bg-slate-100 px-3 py-1.5 text-xs font-extrabold text-slate-800">
              <span>{kel}. {KELOMPOK_RAB[kel].judul}</span>
              <span className="font-bold text-slate-600">Jumlah: {totalRab(rows, kel) ? rupiah(totalRab(rows, kel)) : 'Rp -'}</span>
            </div>
            <div className="divide-y divide-slate-100">
              {isi.map((r, i) => (
                <div key={r.id} className="grid grid-cols-12 gap-2 items-center px-2 py-1.5">
                  <input disabled={!boleh} value={r.kode} onChange={(e) => ubah(r.id, { kode: e.target.value })} placeholder={KELOMPOK_RAB[kel].kode || 'akun'} className={`${inp} col-span-3 sm:col-span-2`} />
                  <div className="col-span-9 sm:col-span-4 flex items-center gap-1.5">
                    <span className="text-[10px] text-slate-400 w-4 text-right">{i + 1}</span>
                    <input disabled={!boleh} value={r.uraian} onChange={(e) => ubah(r.id, { uraian: e.target.value })} placeholder="Uraian kegiatan" className={inp} />
                  </div>
                  <input disabled={!boleh} inputMode="numeric" value={r.volume || ''} onChange={(e) => ubah(r.id, { volume: angka(e.target.value) })} placeholder="0" className={`${inp} col-span-3 sm:col-span-1 text-center`} />
                  <input disabled={!boleh} inputMode="numeric" value={r.harga ? r.harga.toLocaleString('id-ID') : ''} onChange={(e) => ubah(r.id, { harga: angka(e.target.value) })} placeholder="0" className={`${inp} col-span-4 sm:col-span-2 text-right`} />
                  <div className="col-span-4 sm:col-span-2 text-right text-xs font-bold text-slate-800">{jumlahBaris(r) ? rupiah(jumlahBaris(r)) : 'Rp -'}</div>
                  <div className="col-span-1 text-center">
                    {boleh && !r.baku && <button type="button" onClick={() => hapus(r.id)} className="text-rose-600 cursor-pointer" aria-label="Hapus baris"><Trash2 className="w-3.5 h-3.5" /></button>}
                  </div>
                </div>
              ))}
            </div>
            {boleh && <button type="button" onClick={() => tambah(kel)} className="m-2 inline-flex items-center gap-1 text-[11px] font-bold text-blue-900 border border-blue-300 rounded-lg px-2.5 py-1 cursor-pointer"><Plus className="w-3 h-3" />Tambah baris {kel}</button>}
          </div>
        );
      })}
      <div className="text-right text-sm font-extrabold text-slate-900">Jumlah seluruh: {totalRab(rows) ? rupiah(totalRab(rows)) : 'Rp -'}</div>
    </div>
  );
};
