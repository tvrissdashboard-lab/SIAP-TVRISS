import React, { useEffect, useMemo, useState } from 'react';
import { LayoutDashboard, CheckCircle2, Loader2, XCircle, Receipt, Wallet, RefreshCw, AlertTriangle } from 'lucide-react';
import { DataProduksi, PengajuanProduksi, StatusProduksi, LABEL_STATUS, WARNA_STATUS, JENIS_KATIM, totalRab } from '../../lib/produksi';

/**
 * Dashboard Admin Produksi / Super Admin:
 * ringkasan jumlah pengajuan, posisi tahap yang sedang berjalan, tren per bulan,
 * sebaran per tim, dan daftar yang sedang diproses (paling lama tertahan di atas).
 */
const TAHAP_PROSES: StatusProduksi[] = ['DRAF', 'DOKUMEN', 'SIAP_SIMKEU', 'KEMBALI_T6', 'VERIFIKASI', 'CEK_BENDAHARA', 'INPUT_SAKTI', 'CEK_PPK', 'PEMBAYARAN'];
const NAMA_BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const rupiah = (n: number) => 'Rp' + Math.round(n).toLocaleString('id-ID');
const hariSejak = (iso: string) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000));
const tahunDari = (p: PengajuanProduksi) => (p.tanggalProduksi[0] || p.createdAt).slice(0, 4);
const bulanDari = (p: PengajuanProduksi) => Number((p.tanggalProduksi[0] || p.createdAt).slice(5, 7)) - 1;

export const DashboardProduksi: React.FC<{ onBukaPantau: () => void }> = ({ onBukaPantau }) => {
  const [data, setData] = useState<PengajuanProduksi[] | null>(null);
  const [tahun, setTahun] = useState(() => String(new Date().getFullYear()));
  const muat = async () => { setData(null); setData(await DataProduksi.daftar()); };
  useEffect(() => { muat(); }, []);

  const tahunAda = useMemo(() => {
    const s = new Set((data || []).map(tahunDari)); s.add(String(new Date().getFullYear()));
    return [...s].sort().reverse();
  }, [data]);
  const d = useMemo(() => (data || []).filter(p => tahun === 'SEMUA' || tahunDari(p) === tahun), [data, tahun]);

  const selesai = d.filter(p => p.status === 'SELESAI');
  const batal = d.filter(p => p.status === 'DIBATALKAN');
  const proses = d.filter(p => p.status !== 'SELESAI' && p.status !== 'DIBATALKAN');
  const pajakBelum = selesai.filter(p => !p.pajakSelesaiAt && p.berkasPajak.length > 0);
  const nilaiRab = d.filter(p => p.status !== 'DIBATALKAN').reduce((a, p) => a + totalRab(p.rab || []), 0);
  const nilaiCair = selesai.reduce((a, p) => a + totalRab((p.biaya && p.biaya.length ? p.biaya : p.rab) || []), 0);

  const perTahap = TAHAP_PROSES.map(s => ({ s, n: proses.filter(p => p.status === s).length }));
  const maxTahap = Math.max(1, ...perTahap.map(x => x.n));
  const perBulan = NAMA_BULAN.map((b, i) => ({ b, selesai: selesai.filter(p => bulanDari(p) === i).length, lain: d.filter(p => bulanDari(p) === i && p.status !== 'SELESAI' && p.status !== 'DIBATALKAN').length }));
  const maxBulan = Math.max(1, ...perBulan.map(x => x.selesai + x.lain));
  const perTim = (Object.keys(JENIS_KATIM) as (keyof typeof JENIS_KATIM)[]).map(k => {
    const x = d.filter(p => p.jenisKatim === k && p.status !== 'DIBATALKAN');
    return { k, label: JENIS_KATIM[k].label, total: x.length, selesai: x.filter(p => p.status === 'SELESAI').length };
  });
  const tanpaTim = d.filter(p => !p.jenisKatim && p.status !== 'DIBATALKAN').length;
  const maxTim = Math.max(1, ...perTim.map(x => x.total), tanpaTim);
  const antrian = [...proses].sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));

  if (!data) return <div className="p-10 text-center text-xs text-slate-400"><Loader2 className="w-5 h-5 animate-spin inline mr-2" />Memuat dashboard…</div>;

  const Tile = ({ ikon, label, nilai, ket, warna }: { ikon: React.ReactNode; label: string; nilai: string | number; ket?: string; warna: string }) => (
    <div className="bg-white border border-slate-200 rounded-2xl p-4">
      <div className="flex items-center gap-2 text-xs font-bold text-slate-500">{ikon}{label}</div>
      <div className={`text-2xl font-extrabold mt-1 ${warna}`}>{nilai}</div>
      {ket && <div className="text-[11px] text-slate-500 mt-0.5">{ket}</div>}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2 mr-auto"><LayoutDashboard className="w-4 h-4 text-blue-800" />Dashboard Pengajuan Produksi</h3>
        <label className="text-xs text-slate-600">Tahun produksi</label>
        <select value={tahun} onChange={(e) => setTahun(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1 text-xs bg-white">
          {tahunAda.map(t => <option key={t} value={t}>{t}</option>)}
          <option value="SEMUA">Semua tahun</option>
        </select>
        <button onClick={muat} className="inline-flex items-center gap-1 text-xs font-bold text-blue-900 border border-blue-300 rounded-lg px-2.5 py-1 cursor-pointer bg-white"><RefreshCw className="w-3.5 h-3.5" />Muat ulang</button>
      </div>

      {d.length === 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-900">
          Belum ada pengajuan produksi untuk tahun ini. Dashboard akan terisi otomatis begitu UM membuat pengajuan.
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Tile ikon={<LayoutDashboard className="w-4 h-4" />} label="Total pengajuan" nilai={d.length} ket={`${batal.length} dibatalkan`} warna="text-slate-900" />
        <Tile ikon={<Loader2 className="w-4 h-4" />} label="Sedang diproses" nilai={proses.length} ket="belum dibayar" warna="text-blue-800" />
        <Tile ikon={<CheckCircle2 className="w-4 h-4" />} label="Selesai (dibayar)" nilai={selesai.length} ket={d.length - batal.length ? `${Math.round(selesai.length / (d.length - batal.length) * 100)}% dari pengajuan aktif` : undefined} warna="text-emerald-700" />
        <Tile ikon={<Receipt className="w-4 h-4" />} label="Pajak belum diproses" nilai={pajakBelum.length} ket="sudah selesai bayar, menunggu Operator Pajak" warna={pajakBelum.length ? 'text-amber-700' : 'text-slate-900'} />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Tile ikon={<Wallet className="w-4 h-4" />} label="Nilai RAB diajukan" nilai={rupiah(nilaiRab)} ket="semua pengajuan kecuali yang dibatalkan" warna="text-slate-900" />
        <Tile ikon={<Wallet className="w-4 h-4" />} label="Nilai sudah dibayar" nilai={rupiah(nilaiCair)} ket="realisasi pengajuan yang selesai" warna="text-emerald-700" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Posisi tahap */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <h4 className="font-extrabold text-xs text-slate-900">Yang sedang diproses ada di tahap mana?</h4>
          <p className="text-[11px] text-slate-500 mb-3">Jumlah pengajuan per tahap saat ini (T1 → T11).</p>
          <div className="space-y-1.5" role="table" aria-label="Jumlah pengajuan per tahap">
            {perTahap.map(({ s, n }) => (
              <div key={s} role="row" className="grid grid-cols-[minmax(0,11rem)_1fr_2rem] items-center gap-2 text-[11px] group" title={`${LABEL_STATUS[s]}: ${n} pengajuan`}>
                <span role="cell" className="text-slate-700 truncate">{LABEL_STATUS[s]}</span>
                <span role="cell" className="h-4 bg-slate-100 rounded">
                  <span className={`block h-4 rounded-r ${s === 'KEMBALI_T6' ? 'bg-orange-500' : 'bg-blue-700'} group-hover:opacity-80`} style={{ width: n ? `${Math.max(4, n / maxTahap * 100)}%` : 0 }} />
                </span>
                <span role="cell" className="text-right font-bold text-slate-900 tabular-nums">{n}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Per bulan */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <h4 className="font-extrabold text-xs text-slate-900">Pengajuan per bulan produksi {tahun === 'SEMUA' ? '(semua tahun)' : tahun}</h4>
          <div className="flex items-center gap-3 text-[11px] text-slate-600 mt-1 mb-3">
            <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-600" />Selesai</span>
            <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-blue-300" />Sedang diproses</span>
          </div>
          <div className="flex items-end gap-1.5 h-40 border-b border-slate-200">
            {perBulan.map(x => (
              <div key={x.b} className="flex-1 h-full flex flex-col justify-end group cursor-default" title={`${x.b}: ${x.selesai} selesai, ${x.lain} diproses`}>
                {x.selesai + x.lain > 0 && <div className="text-[10px] text-center font-bold text-slate-700 tabular-nums">{x.selesai + x.lain}</div>}
                <div className="w-full flex flex-col gap-[2px] group-hover:opacity-80">
                  {x.lain > 0 && <div className="bg-blue-300 rounded-t" style={{ height: `${x.lain / maxBulan * 128}px` }} />}
                  {x.selesai > 0 && <div className={`bg-emerald-600 ${x.lain ? '' : 'rounded-t'}`} style={{ height: `${x.selesai / maxBulan * 128}px` }} />}
                </div>
              </div>
            ))}
          </div>
          <div className="flex gap-1.5 mt-1">{perBulan.map(x => <div key={x.b} className="flex-1 text-center text-[10px] text-slate-500">{x.b}</div>)}</div>
        </div>
      </div>

      {/* Per tim */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4">
        <h4 className="font-extrabold text-xs text-slate-900 mb-3">Per tim (Ketua Tim)</h4>
        <div className="space-y-1.5">
          {[...perTim, ...(tanpaTim ? [{ k: 'X', label: 'Belum dipilih', total: tanpaTim, selesai: 0 }] : [])].map(x => (
            <div key={x.k} className="grid grid-cols-[8rem_1fr_6rem] items-center gap-2 text-[11px]" title={`${x.label}: ${x.total} pengajuan, ${x.selesai} selesai`}>
              <span className="text-slate-700">{x.label}</span>
              <span className="h-4 bg-slate-100 rounded flex gap-[2px] overflow-hidden">
                {x.selesai > 0 && <span className="h-4 bg-emerald-600" style={{ width: `${x.selesai / maxTim * 100}%` }} />}
                {x.total - x.selesai > 0 && <span className="h-4 bg-blue-300 rounded-r" style={{ width: `${(x.total - x.selesai) / maxTim * 100}%` }} />}
              </span>
              <span className="text-right text-slate-700 tabular-nums"><b className="text-slate-900">{x.total}</b> ({x.selesai} selesai)</span>
            </div>
          ))}
        </div>
      </div>

      {/* Daftar yang sedang berjalan */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-2">
          <h4 className="font-extrabold text-xs text-slate-900 mr-auto">Sedang diproses — paling lama tertahan di atas</h4>
          <button onClick={onBukaPantau} className="text-xs font-bold text-blue-900 underline cursor-pointer">Buka detail di "Pantau semua pengajuan"</button>
        </div>
        {antrian.length === 0 ? <div className="p-6 text-center text-xs text-slate-400">Tidak ada pengajuan yang sedang diproses.</div> : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600"><tr>
                <th className="text-left px-4 py-2">Acara</th><th className="text-left px-2 py-2">UM</th><th className="text-left px-2 py-2">Tanggal produksi</th>
                <th className="text-left px-2 py-2">Posisi tahap</th><th className="text-right px-4 py-2">Tanpa perubahan</th>
              </tr></thead>
              <tbody>
                {antrian.map(p => {
                  const h = hariSejak(p.updatedAt);
                  return (
                    <tr key={p.id} className="border-t border-slate-100">
                      <td className="px-4 py-2"><div className="font-bold text-slate-900">{p.acara || '(tanpa judul)'}</div><div className="text-[10px] text-slate-500">{p.nomor}</div></td>
                      <td className="px-2 py-2 text-slate-700">{p.umNama || '-'}</td>
                      <td className="px-2 py-2 text-slate-700">{p.tanggalProduksi[0] || '-'}{p.tanggalProduksi.length > 1 ? ` (+${p.tanggalProduksi.length - 1})` : ''}</td>
                      <td className="px-2 py-2"><span className={`inline-block text-[10px] font-bold border rounded-full px-2 py-0.5 ${WARNA_STATUS[p.status]}`}>{LABEL_STATUS[p.status]}</span></td>
                      <td className={`px-4 py-2 text-right tabular-nums ${h >= 7 ? 'text-rose-700 font-bold' : 'text-slate-700'}`}>
                        {h >= 7 && <AlertTriangle className="w-3.5 h-3.5 inline mr-1" />}{h} hari
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {batal.length > 0 && <p className="text-[11px] text-slate-500 flex items-center gap-1"><XCircle className="w-3.5 h-3.5" />{batal.length} pengajuan dibatalkan tidak dihitung di grafik tahap & nilai.</p>}
    </div>
  );
};
