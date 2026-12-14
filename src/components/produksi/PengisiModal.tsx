import React, { useEffect, useState } from 'react';
import { X, Search, UserPlus, Upload, FileImage } from 'lucide-react';
import { DataProduksi, OrangProduksi, PengisiAcara, PERAN_PENGISI, idBaru, rupiah, hitungPph, diterima } from '../../lib/produksi';
import { kompresGambar } from '../../lib/gambar';

const inputCls = 'w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200';

/** Tambah / ubah data pengisi acara. Data orang disimpan agar bisa dipanggil ulang di produksi berikutnya. */
export const PengisiModal: React.FC<{
  pengajuanId: string;
  awal: PengisiAcara | null;
  urutan: number;
  oleh: string;
  onTutup: () => void;
  onTersimpan: () => void;
}> = ({ pengajuanId, awal, urutan, oleh, onTutup, onTersimpan }) => {
  const [g, setG] = useState<PengisiAcara>(awal || {
    id: idBaru('PG'), pengajuanId, urutan, nama: '', peran: 'Narasumber', alamat: 'Palembang', honor: 0, pphPersen: 0
  });
  const [cari, setCari] = useState('');
  const [hasilCari, setHasilCari] = useState<OrangProduksi[]>([]);
  const [sibuk, setSibuk] = useState(false);
  const [pesan, setPesan] = useState<string | null>(null);
  const ubah = (k: Partial<PengisiAcara>) => setG(x => ({ ...x, ...k }));

  useEffect(() => {
    if (awal) return;
    const t = setTimeout(() => { DataProduksi.cariOrang(cari).then(setHasilCari); }, 250);
    return () => clearTimeout(t);
  }, [cari, awal]);

  const pakaiOrang = (o: OrangProduksi) => {
    ubah({ orangId: o.id, nama: o.nama, alamat: o.alamat || 'Palembang', nik: o.nik, bank: o.bank, noRek: o.noRek, npwp: o.npwp, ktpPath: o.ktpPath });
    setCari(''); setHasilCari([]);
  };

  const unggahKtp = async (file: File) => {
    setSibuk(true); setPesan(null);
    const kecil = file.type.startsWith('image/') ? await kompresGambar(file, 1400, 0.75) : file;
    const orangId = g.orangId || idBaru('PO');
    const h = await DataProduksi.unggah(`o/${orangId}`, kecil, `ktp_${(kecil as File).name || file.name}`);
    setSibuk(false);
    if (!h.success || !h.berkas) { setPesan(h.message); return; }
    ubah({ orangId, ktpPath: h.berkas.path });
  };

  const simpan = async () => {
    if (!g.nama.trim()) { setPesan('Nama wajib diisi.'); return; }
    if (g.honor < 0 || g.pphPersen < 0 || g.pphPersen > 100) { setPesan('Periksa honor dan persentase PPh.'); return; }
    setSibuk(true); setPesan(null);
    const orangId = g.orangId || idBaru('PO');
    const o = await DataProduksi.simpanOrang({ id: orangId, nama: g.nama.trim(), alamat: g.alamat, nik: g.nik, bank: g.bank, noRek: g.noRek, npwp: g.npwp, ktpPath: g.ktpPath }, oleh);
    if (!o.success) { setSibuk(false); setPesan(o.message); return; }
    const h = await DataProduksi.simpanPengisi({ ...g, orangId, nama: g.nama.trim() });
    setSibuk(false);
    if (!h.success) { setPesan(h.message); return; }
    onTersimpan();
  };

  const pph = hitungPph(g.honor, g.pphPersen);

  return (
    <div className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 flex items-center justify-between px-5 py-3 bg-blue-950 text-white z-10">
          <div className="font-extrabold text-sm flex items-center gap-2"><UserPlus className="w-4 h-4 text-amber-300" />{awal ? 'Ubah Pengisi Acara' : 'Tambah Pengisi Acara'}</div>
          <button onClick={onTutup} className="p-1 rounded hover:bg-white/10 cursor-pointer" aria-label="Tutup"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-5 space-y-4">
          {!awal && (
            <div className="relative">
              <label className="block text-xs font-bold text-slate-700 mb-1">Panggil data orang yang pernah mengisi acara</label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Ketik nama…" className={`${inputCls} pl-9`} />
              </div>
              {cari && hasilCari.length > 0 && (
                <div className="absolute z-20 mt-1 w-full bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
                  {hasilCari.map(o => (
                    <button key={o.id} type="button" onClick={() => pakaiOrang(o)} className="w-full text-left px-3 py-2 text-sm hover:bg-blue-50 cursor-pointer">
                      <b>{o.nama}</b> <span className="text-xs text-slate-500">{[o.bank, o.noRek, o.ktpPath ? 'KTP ✓' : ''].filter(Boolean).join(' · ')}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-3">
            <div><label className="block text-xs font-bold text-slate-700 mb-1">Nama lengkap *</label><input value={g.nama} onChange={(e) => ubah({ nama: e.target.value })} className={inputCls} /></div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Peran *</label>
              <input list="peran-pengisi" value={g.peran} onChange={(e) => ubah({ peran: e.target.value })} className={inputCls} />
              <datalist id="peran-pengisi">{PERAN_PENGISI.map(x => <option key={x} value={x} />)}</datalist>
            </div>
            <div><label className="block text-xs font-bold text-slate-700 mb-1">Alamat (kota)</label><input value={g.alamat || ''} onChange={(e) => ubah({ alamat: e.target.value })} className={inputCls} /></div>
            <div><label className="block text-xs font-bold text-slate-700 mb-1">NIK</label><input value={g.nik || ''} onChange={(e) => ubah({ nik: e.target.value.replace(/\D/g, '').slice(0, 16) })} inputMode="numeric" className={inputCls} /></div>
            <div><label className="block text-xs font-bold text-slate-700 mb-1">Bank</label><input value={g.bank || ''} onChange={(e) => ubah({ bank: e.target.value })} placeholder="mis. BNI" className={inputCls} /></div>
            <div><label className="block text-xs font-bold text-slate-700 mb-1">No. rekening</label><input value={g.noRek || ''} onChange={(e) => ubah({ noRek: e.target.value })} className={inputCls} /></div>
            <div><label className="block text-xs font-bold text-slate-700 mb-1">NPWP (opsional)</label><input value={g.npwp || ''} onChange={(e) => ubah({ npwp: e.target.value })} className={inputCls} /></div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Foto KTP</label>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-900 border border-blue-300 bg-white hover:bg-blue-50 rounded-lg px-3 py-2 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />{g.ktpPath ? 'Ganti' : 'Unggah'}
                  <input type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) unggahKtp(f); e.target.value = ''; }} />
                </label>
                {g.ktpPath && <button type="button" onClick={() => DataProduksi.bukaBerkas(g.ktpPath!)} className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 cursor-pointer"><FileImage className="w-3.5 h-3.5" />KTP tersimpan</button>}
              </div>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3 border-t border-slate-100 pt-4">
            <div><label className="block text-xs font-bold text-slate-700 mb-1">Honor (Rp) *</label>
              <input type="number" min={0} step={1000} value={g.honor || ''} onChange={(e) => ubah({ honor: Math.max(0, parseInt(e.target.value || '0', 10)) })} className={inputCls} placeholder="0 bila tidak dibayar" /></div>
            <div><label className="block text-xs font-bold text-slate-700 mb-1">PPh (%) — ditentukan UM</label>
              <input type="number" min={0} max={100} step={0.5} value={g.pphPersen || ''} onChange={(e) => ubah({ pphPersen: parseFloat(e.target.value || '0') })} className={inputCls} placeholder="mis. 2,5 (5% × 50%)" /></div>
          </div>
          <div className="text-xs bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-700">
            Honor {rupiah(g.honor)} − PPh {rupiah(pph)} = <b>diterima {rupiah(diterima(g))}</b>
          </div>

          {pesan && <p className="text-xs font-semibold text-rose-700">{pesan}</p>}
          <div className="flex justify-end gap-2">
            <button onClick={onTutup} className="text-xs font-bold text-slate-600 border border-slate-300 rounded-xl px-4 py-2 cursor-pointer">Batal</button>
            <button onClick={simpan} disabled={sibuk} className="text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-xl px-5 py-2 cursor-pointer disabled:opacity-40">{sibuk ? 'Menyimpan…' : 'Simpan'}</button>
          </div>
        </div>
      </div>
    </div>
  );
};
