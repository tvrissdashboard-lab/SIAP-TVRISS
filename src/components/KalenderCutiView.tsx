import React, { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { PengajuanCuti, LiburNasional, JenisCuti } from '../types';
import { JENIS_CUTI, URUTAN_JENIS, tambahHari, hariIniISO } from '../lib/cutiRules';

interface Props {
  pengajuan: PengajuanCuti[];
  libur: LiburNasional[];
  /** true = tampilkan jenis cuti & semua tim (Admin, Kepsta); false = hanya nama + tim sendiri */
  lihatDetail: boolean;
  timSaya?: string;
  daftarTim: string[];
}

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const HARI = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const AKTIF = ['MENUNGGU_KATIM', 'MENUNGGU_ADMIN', 'MENUNGGU_TTE', 'SELESAI'];
const pad = (n: number) => String(n).padStart(2, '0');

/** Warna per jenis cuti (mengikuti kebiasaan rekap SDM: hijau = cuti tahunan, pink = sakit, kuning = menunggu). */
export const WARNA_JENIS: Record<JenisCuti, { solid: string; border: string; teks: string; singkat: string }> = {
  TAHUNAN:        { solid: 'bg-emerald-600', border: 'border-emerald-600', teks: 'text-emerald-800', singkat: 'Tahunan' },
  SAKIT:          { solid: 'bg-pink-500',    border: 'border-pink-500',    teks: 'text-pink-700',    singkat: 'Sakit' },
  MELAHIRKAN:     { solid: 'bg-sky-600',     border: 'border-sky-600',     teks: 'text-sky-800',     singkat: 'Melahirkan' },
  ALASAN_PENTING: { solid: 'bg-violet-600',  border: 'border-violet-600',  teks: 'text-violet-800',  singkat: 'Alasan Penting' },
  BESAR:          { solid: 'bg-orange-600',  border: 'border-orange-600',  teks: 'text-orange-800',  singkat: 'Cuti Besar' },
  CLTN:           { solid: 'bg-slate-600',   border: 'border-slate-600',   teks: 'text-slate-700',   singkat: 'CLTN' },
};
const disetujui = (p: PengajuanCuti) => p.status === 'SELESAI';

export const KalenderCutiView: React.FC<Props> = ({ pengajuan, libur, lihatDetail, timSaya, daftarTim }) => {
  const now = new Date();
  const [tahun, setTahun] = useState(now.getFullYear());
  const [bulan, setBulan] = useState(now.getMonth());
  const [tim, setTim] = useState<string>(lihatDetail ? '' : (timSaya || ''));
  const [pilih, setPilih] = useState<string | null>(hariIniISO());

  const liburMap = useMemo(() => new Map(libur.map(l => [l.tanggal, l])), [libur]);
  const perHari = useMemo(() => {
    const m = new Map<string, PengajuanCuti[]>();
    pengajuan.filter(p => AKTIF.includes(p.status) && (!tim || p.tim === tim)).forEach(p => {
      // hari yang ditampilkan = seluruh rentang kalender, kecuali Sabtu/Minggu/libur (tidak dihitung cuti)
      const hari = p.tanggalPotong.length ? p.tanggalPotong : [p.tanggalMulai];
      hari.forEach(t => m.set(t, [...(m.get(t) || []), p]));
    });
    return m;
  }, [pengajuan, tim]);

  const geser = (d: number) => {
    let b = bulan + d, t = tahun;
    if (b < 0) { b = 11; t--; } else if (b > 11) { b = 0; t++; }
    setBulan(b); setTahun(t);
  };

  // sel kalender (Senin awal pekan)
  const sel: (string | null)[] = [];
  const hariPertama = new Date(Date.UTC(tahun, bulan, 1)).getUTCDay(); // 0=Min
  const offset = (hariPertama + 6) % 7;
  for (let i = 0; i < offset; i++) sel.push(null);
  const jumlah = new Date(Date.UTC(tahun, bulan + 1, 0)).getUTCDate();
  for (let d = 1; d <= jumlah; d++) sel.push(`${tahun}-${pad(bulan + 1)}-${pad(d)}`);
  while (sel.length % 7 !== 0) sel.push(null);

  const hariIni = hariIniISO();
  const daftarPilih = pilih ? (perHari.get(pilih) || []) : [];
  const liburPilih = pilih ? liburMap.get(pilih) : undefined;

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-sm flex flex-wrap items-center gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2"><CalendarDays className="w-5 h-5 text-blue-700" />Kalender Cuti</h2>
          <p className="text-xs text-slate-500 mt-1">{lihatDetail ? 'Siapa saja yang cuti, per hari.' : `Rekan satu tim (${timSaya || '-'}) yang cuti, per hari.`} Kotak <b>berwarna penuh</b> = sudah disetujui, kotak <b>kuning</b> = masih menunggu persetujuan.</p>
        </div>
        {lihatDetail && (
          <select value={tim} onChange={(e) => setTim(e.target.value)} className="ml-auto bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold">
            <option value="">Semua tim</option>
            {daftarTim.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        )}
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white border border-slate-200/90 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <button onClick={() => geser(-1)} className="p-2 rounded-lg hover:bg-slate-100 cursor-pointer" aria-label="Bulan sebelumnya"><ChevronLeft className="w-4 h-4" /></button>
            <div className="text-sm font-extrabold text-slate-900">{BULAN[bulan]} {tahun}</div>
            <button onClick={() => geser(1)} className="p-2 rounded-lg hover:bg-slate-100 cursor-pointer" aria-label="Bulan berikutnya"><ChevronRight className="w-4 h-4" /></button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-slate-400 mb-1">{HARI.map(h => <div key={h}>{h}</div>)}</div>
          <div className="grid grid-cols-7 gap-1">
            {sel.map((t, i) => {
              if (!t) return <div key={i} />;
              const dow = (i % 7); // 5,6 = Sabtu, Minggu
              const lib = liburMap.get(t);
              const cuti = perHari.get(t) || [];
              const libur_ = dow >= 5 || !!lib;
              // kelompok: per jenis (bila boleh lihat detail) x sudah disetujui / menunggu
              const grup: { kunci: string; jumlah: number; ok: boolean; jenis?: JenisCuti }[] = [];
              const urut = lihatDetail ? URUTAN_JENIS : [undefined];
              urut.forEach(j => [true, false].forEach(ok => {
                const n = cuti.filter(c => disetujui(c) === ok && (!j || c.jenis === j)).length;
                if (n > 0) grup.push({ kunci: `${j || 'semua'}_${ok}`, jumlah: n, ok, jenis: j });
              }));
              return (
                <button key={t} onClick={() => setPilih(t)}
                  className={`min-h-[52px] rounded-lg border p-1 text-left cursor-pointer transition ${pilih === t ? 'border-blue-700 ring-2 ring-blue-200' : 'border-slate-200'} ${libur_ ? 'bg-rose-50/60' : 'bg-white'} ${t === hariIni ? 'outline outline-2 outline-amber-400' : ''}`}>
                  <div className={`text-[11px] font-bold ${libur_ ? 'text-rose-600' : 'text-slate-700'}`}>{parseInt(t.slice(8), 10)}</div>
                  <div className="flex flex-wrap gap-0.5 mt-0.5">
                    {grup.map(g => {
                      const w = g.jenis ? WARNA_JENIS[g.jenis] : null;
                      const cls = g.ok
                        ? `${w ? w.solid : 'bg-blue-900'} text-white border-transparent`
                        : `bg-amber-200 text-amber-900 ${w ? w.border : 'border-amber-500'}`;
                      return <span key={g.kunci} title={`${g.jenis ? JENIS_CUTI[g.jenis].label : 'Cuti'} · ${g.ok ? 'disetujui' : 'menunggu persetujuan'}`} className={`text-[9px] font-black rounded px-1 border ${cls}`}>{g.jumlah}</span>;
                    })}
                  </div>
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1.5 mt-3 pt-3 border-t border-slate-100 text-[10px] font-semibold text-slate-600">
            {lihatDetail
              ? URUTAN_JENIS.map(j => <span key={j} className="inline-flex items-center gap-1"><span className={`w-3 h-3 rounded-sm ${WARNA_JENIS[j].solid}`} />{WARNA_JENIS[j].singkat}</span>)
              : <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-blue-900" />Cuti (disetujui)</span>}
            <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-amber-200 border border-amber-500" />Menunggu persetujuan</span>
            <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-rose-100 border border-rose-300" />Sabtu, Minggu, libur</span>
            <span className="text-slate-400">Angka = jumlah pegawai.</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-sm space-y-3">
          <div className="text-sm font-extrabold text-slate-900">{pilih ? new Date(pilih + 'T00:00:00Z').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : 'Pilih tanggal'}</div>
          {liburPilih && <div className="text-xs bg-rose-50 border border-rose-200 text-rose-800 rounded-lg p-2 font-semibold">{liburPilih.keterangan} ({liburPilih.jenis === 'CUTI_BERSAMA' ? 'cuti bersama' : 'libur nasional'})</div>}
          {daftarPilih.length === 0 ? <div className="text-xs text-slate-400">Tidak ada yang cuti pada tanggal ini.</div> : (
            <ul className="space-y-2">
              {daftarPilih.map(c => (
                <li key={c.id} className={`text-xs border rounded-lg p-2 ${disetujui(c) ? 'border-slate-200' : 'border-amber-300 bg-amber-50'}`}>
                  <div className="font-bold text-slate-800 flex items-center gap-1.5">
                    <span className={`inline-block w-2.5 h-2.5 rounded-sm ${disetujui(c) ? (lihatDetail ? WARNA_JENIS[c.jenis].solid : 'bg-blue-900') : 'bg-amber-300'}`} />{c.nama}
                  </div>
                  <div className="text-slate-500">
                    {lihatDetail ? <><span className={`font-semibold ${WARNA_JENIS[c.jenis].teks}`}>{JENIS_CUTI[c.jenis].label}</span> · Tim {c.tim || c.unitKerja}</> : 'Cuti'}
                    {!disetujui(c) && <span className="font-semibold text-amber-800"> · menunggu persetujuan</span>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
