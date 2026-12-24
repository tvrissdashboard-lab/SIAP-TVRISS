import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, Trophy, Medal, Award, Tv, Plus, Pencil, Trash2, Star, Eye, EyeOff, Copy, Loader2, CalendarRange, X, Info } from 'lucide-react';
import {
  DataInfo, Agenda, Prestasi, KodeLayar, JenisAgenda, JenisPrestasi, TingkatPrestasi,
  LABEL_JENIS_PRESTASI, LABEL_TINGKAT, keIso, dariIso, tampilWaktu, jumatDalamBulan, alamatLayar,
} from '../lib/infoDashboard';

type OnShow = (d: { title: string; message?: string; badge?: string; type?: 'success' | 'approval' | 'info' }) => void;
const inputCls = 'w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm';
const lblCls = 'block text-[11px] font-bold text-slate-600 mb-1';
const hariIni = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);

export const IKON_PRESTASI: Record<JenisPrestasi, { Ikon: typeof Trophy; warna: string; bg: string }> = {
  JUARA: { Ikon: Trophy, warna: 'text-amber-600', bg: 'bg-amber-50 border-amber-200' },
  PENGHARGAAN: { Ikon: Medal, warna: 'text-blue-800', bg: 'bg-blue-50 border-blue-200' },
  SERTIFIKAT: { Ikon: Award, warna: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-200' },
};

/** Halaman Admin: isi Agenda & Prestasi yang tampil di Dashboard, dan Kode Layar TV (Super Admin). */
export const InfoDashboardView: React.FC<{ isSuperAdmin: boolean; onShowSuccess: OnShow }> = ({ isSuperAdmin, onShowSuccess }) => {
  const [tab, setTab] = useState<'agenda' | 'prestasi' | 'layar'>('agenda');
  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-5">
        <h2 className="font-extrabold text-slate-900 flex items-center gap-2"><CalendarDays className="w-5 h-5 text-blue-800" />Agenda & Prestasi Dashboard</h2>
        <p className="text-xs text-slate-500 mt-1">Isi di sini, tampil otomatis di Beranda Dashboard TVRI Sumsel untuk semua pegawai (dan layar TV bila ada).</p>
        <div className="flex flex-wrap gap-2 mt-4">
          {([['agenda', 'Agenda kegiatan', CalendarDays], ['prestasi', 'Prestasi & penghargaan', Trophy], ...(isSuperAdmin ? [['layar', 'Kode Layar TV', Tv]] : [])] as [string, string, typeof Tv][]).map(([k, l, I]) => (
            <button key={k} onClick={() => setTab(k as any)} className={`inline-flex items-center gap-1.5 text-xs font-bold rounded-xl px-3 py-2 cursor-pointer ${tab === k ? 'bg-blue-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}><I className="w-4 h-4" />{l}</button>
          ))}
        </div>
      </div>
      {tab === 'agenda' && <AgendaPanel onShowSuccess={onShowSuccess} />}
      {tab === 'prestasi' && <PrestasiPanel onShowSuccess={onShowSuccess} />}
      {tab === 'layar' && isSuperAdmin && <LayarPanel onShowSuccess={onShowSuccess} />}
    </div>
  );
};

/* ============================== AGENDA ============================== */
const agendaKosong = () => ({ id: undefined as string | undefined, judul: '', jenis: 'EVENT' as JenisAgenda, tgl: hariIni(), tglSelesai: '', jamMulai: '08:00', jamSelesai: '12:00', tempat: '', keterangan: '' });

const AgendaPanel: React.FC<{ onShowSuccess: OnShow }> = ({ onShowSuccess }) => {
  const [list, setList] = useState<Agenda[] | null>(null);
  const [err, setErr] = useState('');
  const [f, setF] = useState<ReturnType<typeof agendaKosong> | null>(null);
  const [massal, setMassal] = useState(false);
  const [lihatLalu, setLihatLalu] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const muat = useCallback(async () => { try { setErr(''); setList(await DataInfo.daftarAgenda()); } catch (e: any) { setErr(e.message); setList([]); } }, []);
  useEffect(() => { muat(); }, [muat]);
  const now = Date.now();
  const datang = (list || []).filter(a => new Date(a.selesai).getTime() > now);
  const lalu = (list || []).filter(a => new Date(a.selesai).getTime() <= now).reverse().slice(0, 30);

  const simpan = async () => {
    if (!f) return;
    if (!f.judul.trim()) return setErr('Nama kegiatan wajib diisi.');
    const mulai = keIso(f.tgl, f.jamMulai), selesai = keIso(f.tglSelesai || f.tgl, f.jamSelesai);
    if (new Date(selesai) <= new Date(mulai)) return setErr('Waktu selesai harus setelah waktu mulai.');
    setSibuk(true);
    const h = await DataInfo.simpanAgenda({ id: f.id, judul: f.judul, jenis: f.jenis, mulai, selesai, tempat: f.tempat, keterangan: f.keterangan });
    setSibuk(false);
    if (!h.ok) return setErr(h.pesan || 'Gagal menyimpan');
    setF(null); muat(); onShowSuccess({ title: 'Agenda disimpan', message: f.judul, type: 'success', badge: 'DASHBOARD' });
  };
  const hapus = async (a: Agenda) => {
    if (!confirm(`Hapus agenda "${a.judul}"?`)) return;
    const h = await DataInfo.hapusAgenda(a.id); if (!h.ok) return setErr(h.pesan || ''); muat();
  };
  const edit = (a: Agenda) => {
    const m = dariIso(a.mulai), s = dariIso(a.selesai);
    setMassal(false);
    setF({ id: a.id, judul: a.judul, jenis: a.jenis, tgl: m.tgl, tglSelesai: s.tgl !== m.tgl ? s.tgl : '', jamMulai: m.jam, jamSelesai: s.jam, tempat: a.tempat || '', keterangan: a.keterangan || '' });
  };

  const Baris = ({ a }: { a: Agenda }) => (
    <div className="flex items-start gap-3 px-4 py-3 border-t border-slate-100">
      <span className={`mt-0.5 text-[10px] font-extrabold rounded-full px-2 py-0.5 border ${a.jenis === 'EVENT' ? 'bg-amber-50 text-amber-800 border-amber-300' : 'bg-sky-50 text-sky-800 border-sky-200'}`}>{a.jenis === 'EVENT' ? 'EVENT' : 'RUTIN'}</span>
      <div className="flex-1 min-w-0">
        <div className="font-bold text-sm text-slate-900">{a.judul}</div>
        <div className="text-[11px] text-slate-500">{tampilWaktu(a.mulai)} – {tampilWaktu(a.selesai).split(', ').pop()}{a.tempat ? ` · ${a.tempat}` : ''}</div>
        {a.keterangan && <div className="text-[11px] text-slate-600 mt-0.5">{a.keterangan}</div>}
      </div>
      <button onClick={() => edit(a)} className="p-1.5 text-slate-500 hover:text-blue-800 cursor-pointer" title="Ubah"><Pencil className="w-4 h-4" /></button>
      <button onClick={() => hapus(a)} className="p-1.5 text-slate-500 hover:text-rose-700 cursor-pointer" title="Hapus"><Trash2 className="w-4 h-4" /></button>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="bg-sky-50 border border-sky-200 rounded-2xl p-3 text-xs text-sky-900 flex gap-2"><Info className="w-4 h-4 shrink-0 mt-0.5" />
        <span><b>Event</b> tampil dengan hitung mundur (H-5, H-1, Hari ini). <b>Rutin</b> (mis. kegiatan Jumat) tampil tanpa hitung mundur. Setiap agenda <b>hilang otomatis</b> dari dashboard setelah jam selesainya lewat.</span></div>
      <div className="flex flex-wrap gap-2">
        <button onClick={() => { setMassal(false); setF(agendaKosong()); setErr(''); }} className="inline-flex items-center gap-1.5 bg-blue-900 text-white text-xs font-bold rounded-xl px-3 py-2 cursor-pointer"><Plus className="w-4 h-4" />Tambah agenda</button>
        <button onClick={() => { setF(null); setMassal(true); setErr(''); }} className="inline-flex items-center gap-1.5 bg-white border border-blue-300 text-blue-900 text-xs font-bold rounded-xl px-3 py-2 cursor-pointer"><CalendarRange className="w-4 h-4" />Isi kegiatan Jumat sebulan</button>
      </div>
      {err && <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">{err}</div>}

      {f && (
        <div className="bg-white border border-blue-200 rounded-2xl p-4 space-y-3">
          <div className="flex items-center"><h3 className="font-extrabold text-sm mr-auto">{f.id ? 'Ubah agenda' : 'Agenda baru'}</h3><button onClick={() => setF(null)} className="cursor-pointer text-slate-500"><X className="w-4 h-4" /></button></div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2"><label className={lblCls}>Nama kegiatan *</label><input className={inputCls} value={f.judul} onChange={e => setF({ ...f, judul: e.target.value })} placeholder="mis. Fashion Show Wastra BUMN & TVRI Sumsel" /></div>
            <div><label className={lblCls}>Jenis</label>
              <select className={inputCls} value={f.jenis} onChange={e => setF({ ...f, jenis: e.target.value as JenisAgenda })}><option value="EVENT">Event (hitung mundur)</option><option value="RUTIN">Rutin (tanpa hitung mundur)</option></select></div>
            <div><label className={lblCls}>Tanggal mulai *</label><input type="date" className={inputCls} value={f.tgl} onChange={e => setF({ ...f, tgl: e.target.value })} /></div>
            <div><label className={lblCls}>Jam mulai</label><input type="time" className={inputCls} value={f.jamMulai} onChange={e => setF({ ...f, jamMulai: e.target.value })} /></div>
            <div><label className={lblCls}>Jam selesai</label><input type="time" className={inputCls} value={f.jamSelesai} onChange={e => setF({ ...f, jamSelesai: e.target.value })} /></div>
            <div><label className={lblCls}>Tanggal selesai (bila lebih dari 1 hari)</label><input type="date" className={inputCls} value={f.tglSelesai} min={f.tgl} onChange={e => setF({ ...f, tglSelesai: e.target.value })} /></div>
            <div className="sm:col-span-2"><label className={lblCls}>Tempat</label><input className={inputCls} value={f.tempat} onChange={e => setF({ ...f, tempat: e.target.value })} placeholder="mis. Studio 1 / Halaman TVRI Sumsel" /></div>
            <div className="sm:col-span-3"><label className={lblCls}>Keterangan singkat (opsional)</label><input className={inputCls} value={f.keterangan} onChange={e => setF({ ...f, keterangan: e.target.value })} placeholder='mis. Tema "Ibu Keren, Cerdas dan Kuat" · kolaborasi Garuda & Telkom' /></div>
          </div>
          <button disabled={sibuk} onClick={simpan} className="bg-emerald-700 text-white text-xs font-bold rounded-xl px-4 py-2 cursor-pointer disabled:opacity-50">{sibuk ? 'Menyimpan…' : 'Simpan agenda'}</button>
        </div>
      )}

      {massal && <AgendaMassal onSelesai={(n) => { setMassal(false); muat(); if (n) onShowSuccess({ title: 'Agenda Jumat disimpan', message: `${n} kegiatan`, type: 'success', badge: 'DASHBOARD' }); }} />}

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 font-extrabold text-sm">Akan datang & sedang berlangsung ({datang.length})</div>
        {list === null ? <div className="p-6 text-center text-xs text-slate-400"><Loader2 className="w-4 h-4 animate-spin inline mr-1" />Memuat…</div>
          : datang.length === 0 ? <div className="p-6 text-center text-xs text-slate-400 border-t border-slate-100">Belum ada agenda mendatang.</div>
          : datang.map(a => <Baris key={a.id} a={a} />)}
      </div>
      {lalu.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <button onClick={() => setLihatLalu(v => !v)} className="w-full text-left px-4 py-3 font-bold text-xs text-slate-600 cursor-pointer">{lihatLalu ? '▾' : '▸'} Sudah lewat (tidak tampil di dashboard) — {lalu.length} terakhir</button>
          {lihatLalu && <div className="opacity-70">{lalu.map(a => <Baris key={a.id} a={a} />)}</div>}
        </div>
      )}
    </div>
  );
};

const AgendaMassal: React.FC<{ onSelesai: (n: number) => void }> = ({ onSelesai }) => {
  const [bulan, setBulan] = useState(() => hariIni().slice(0, 7));
  const [jamMulai, setJamMulai] = useState('07:30');
  const [jamSelesai, setJamSelesai] = useState('09:00');
  const [tempat, setTempat] = useState('');
  const [isi, setIsi] = useState<Record<string, string>>({});
  const [err, setErr] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const jumat = useMemo(() => jumatDalamBulan(bulan), [bulan]);
  const simpan = async () => {
    const list = jumat.filter(t => (isi[t] || '').trim()).map(t => ({ judul: isi[t], jenis: 'RUTIN' as JenisAgenda, mulai: keIso(t, jamMulai), selesai: keIso(t, jamSelesai), tempat, keterangan: null }));
    if (!list.length) return setErr('Isi minimal satu kegiatan.');
    if (jamSelesai <= jamMulai) return setErr('Jam selesai harus setelah jam mulai.');
    setSibuk(true); const h = await DataInfo.simpanBanyakAgenda(list); setSibuk(false);
    if (!h.ok) return setErr(h.pesan || 'Gagal'); onSelesai(list.length);
  };
  return (
    <div className="bg-white border border-blue-200 rounded-2xl p-4 space-y-3">
      <div className="flex items-center"><h3 className="font-extrabold text-sm mr-auto">Isi kegiatan Jumat sebulan sekaligus</h3><button onClick={() => onSelesai(0)} className="cursor-pointer text-slate-500"><X className="w-4 h-4" /></button></div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div><label className={lblCls}>Bulan</label><input type="month" className={inputCls} value={bulan} onChange={e => setBulan(e.target.value)} /></div>
        <div><label className={lblCls}>Jam mulai</label><input type="time" className={inputCls} value={jamMulai} onChange={e => setJamMulai(e.target.value)} /></div>
        <div><label className={lblCls}>Jam selesai</label><input type="time" className={inputCls} value={jamSelesai} onChange={e => setJamSelesai(e.target.value)} /></div>
        <div><label className={lblCls}>Tempat (opsional)</label><input className={inputCls} value={tempat} onChange={e => setTempat(e.target.value)} placeholder="Halaman TVRI" /></div>
      </div>
      <div className="space-y-2">
        {jumat.map(t => (
          <div key={t} className="grid grid-cols-[9rem_1fr] gap-2 items-center">
            <span className="text-xs font-bold text-slate-700">{new Date(t + 'T00:00:00').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short' })}</span>
            <input className={inputCls} value={isi[t] || ''} onChange={e => setIsi({ ...isi, [t]: e.target.value })} placeholder="mis. Senam bersama / Ceramah agama / Babaso (kosongkan bila tidak ada)" />
          </div>
        ))}
      </div>
      {err && <div className="text-xs text-rose-700">{err}</div>}
      <button disabled={sibuk} onClick={simpan} className="bg-emerald-700 text-white text-xs font-bold rounded-xl px-4 py-2 cursor-pointer disabled:opacity-50">{sibuk ? 'Menyimpan…' : 'Simpan semua'}</button>
    </div>
  );
};

/* ============================== PRESTASI ============================== */
const prestasiKosong = () => ({ id: undefined as string | undefined, judul: '', jenis: 'PENGHARGAAN' as JenisPrestasi, peringkat: '', pemberi: '', tingkat: 'NASIONAL' as TingkatPrestasi, tanggal: hariIni(), penerima: 'TVRI Sumatera Selatan', keterangan: '', unggulan: false, tampil: true });

const PrestasiPanel: React.FC<{ onShowSuccess: OnShow }> = ({ onShowSuccess }) => {
  const [list, setList] = useState<Prestasi[] | null>(null);
  const [err, setErr] = useState('');
  const [f, setF] = useState<ReturnType<typeof prestasiKosong> | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const muat = useCallback(async () => { try { setErr(''); setList(await DataInfo.daftarPrestasi()); } catch (e: any) { setErr(e.message); setList([]); } }, []);
  useEffect(() => { muat(); }, [muat]);
  const simpan = async () => {
    if (!f) return;
    if (!f.judul.trim()) return setErr('Judul prestasi wajib diisi.');
    setSibuk(true); const h = await DataInfo.simpanPrestasi(f); setSibuk(false);
    if (!h.ok) return setErr(h.pesan || 'Gagal');
    setF(null); muat(); onShowSuccess({ title: 'Prestasi disimpan', message: f.judul, type: 'success', badge: 'DASHBOARD' });
  };
  const toggle = async (p: Prestasi, k: 'unggulan' | 'tampil') => { const h = await DataInfo.ubahPrestasi(p.id, { [k]: !p[k] }); if (!h.ok) setErr(h.pesan || ''); muat(); };
  const hapus = async (p: Prestasi) => { if (!confirm(`Hapus prestasi "${p.judul}"?`)) return; const h = await DataInfo.hapusPrestasi(p.id); if (!h.ok) setErr(h.pesan || ''); muat(); };

  return (
    <div className="space-y-4">
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-xs text-amber-900 flex gap-2"><Info className="w-4 h-4 shrink-0 mt-0.5" />
        <span>Tampilan dibedakan menurut <b>jenis</b> (Juara · Penghargaan · Sertifikat), bukan peringkat gengsi. Centang <b>⭐ Unggulan</b> untuk prestasi yang ingin paling ditonjolkan di dashboard. Prestasi unggulan + 3 terbaru tampil bergantian; semua prestasi bisa dilihat lewat tombol "Lihat semua".</span></div>
      <button onClick={() => { setF(prestasiKosong()); setErr(''); }} className="inline-flex items-center gap-1.5 bg-blue-900 text-white text-xs font-bold rounded-xl px-3 py-2 cursor-pointer"><Plus className="w-4 h-4" />Tambah prestasi</button>
      {err && <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">{err}</div>}
      {f && (
        <div className="bg-white border border-blue-200 rounded-2xl p-4 space-y-3">
          <div className="flex items-center"><h3 className="font-extrabold text-sm mr-auto">{f.id ? 'Ubah prestasi' : 'Prestasi baru'}</h3><button onClick={() => setF(null)} className="cursor-pointer text-slate-500"><X className="w-4 h-4" /></button></div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-3"><label className={lblCls}>Judul prestasi / penghargaan *</label><input className={inputCls} value={f.judul} onChange={e => setF({ ...f, judul: e.target.value })} placeholder="mis. Stasiun Terbaik Kategori Program Daerah" /></div>
            <div><label className={lblCls}>Jenis</label><select className={inputCls} value={f.jenis} onChange={e => setF({ ...f, jenis: e.target.value as JenisPrestasi })}>{(Object.keys(LABEL_JENIS_PRESTASI) as JenisPrestasi[]).map(k => <option key={k} value={k}>{LABEL_JENIS_PRESTASI[k]}</option>)}</select></div>
            <div><label className={lblCls}>Peringkat (opsional)</label><input className={inputCls} value={f.peringkat} onChange={e => setF({ ...f, peringkat: e.target.value })} placeholder="mis. Juara 1 / Terbaik / Harapan 2" /></div>
            <div><label className={lblCls}>Tingkat</label><select className={inputCls} value={f.tingkat} onChange={e => setF({ ...f, tingkat: e.target.value as TingkatPrestasi })}>{(Object.keys(LABEL_TINGKAT) as TingkatPrestasi[]).map(k => <option key={k} value={k}>{LABEL_TINGKAT[k]}</option>)}</select></div>
            <div className="sm:col-span-2"><label className={lblCls}>Pemberi / penyelenggara</label><input className={inputCls} value={f.pemberi} onChange={e => setF({ ...f, pemberi: e.target.value })} placeholder="mis. LPP TVRI Pusat / KPID Sumsel" /></div>
            <div><label className={lblCls}>Tanggal diterima</label><input type="date" className={inputCls} value={f.tanggal} onChange={e => setF({ ...f, tanggal: e.target.value })} /></div>
            <div className="sm:col-span-2"><label className={lblCls}>Penerima</label><input className={inputCls} value={f.penerima} onChange={e => setF({ ...f, penerima: e.target.value })} placeholder="TVRI Sumatera Selatan / nama unit / nama pegawai" /></div>
            <div className="flex items-end gap-4 text-xs font-bold text-slate-700">
              <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={f.unggulan} onChange={e => setF({ ...f, unggulan: e.target.checked })} />⭐ Unggulan</label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={f.tampil} onChange={e => setF({ ...f, tampil: e.target.checked })} />Tampilkan</label>
            </div>
            <div className="sm:col-span-3"><label className={lblCls}>Keterangan singkat (opsional)</label><input className={inputCls} value={f.keterangan} onChange={e => setF({ ...f, keterangan: e.target.value })} /></div>
          </div>
          <button disabled={sibuk} onClick={simpan} className="bg-emerald-700 text-white text-xs font-bold rounded-xl px-4 py-2 cursor-pointer disabled:opacity-50">{sibuk ? 'Menyimpan…' : 'Simpan prestasi'}</button>
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {list === null ? <div className="p-6 text-xs text-slate-400"><Loader2 className="w-4 h-4 animate-spin inline mr-1" />Memuat…</div>
          : list.length === 0 ? <div className="p-6 text-xs text-slate-400 bg-white rounded-2xl border border-slate-200">Belum ada prestasi.</div>
          : list.map(p => { const { Ikon, warna, bg } = IKON_PRESTASI[p.jenis]; return (
            <div key={p.id} className={`rounded-2xl border p-4 flex gap-3 ${bg} ${p.tampil ? '' : 'opacity-50'}`}>
              <Ikon className={`w-9 h-9 shrink-0 ${warna}`} />
              <div className="flex-1 min-w-0">
                <div className="font-extrabold text-sm text-slate-900">{p.unggulan && '⭐ '}{p.judul}</div>
                <div className="text-[11px] text-slate-600">{[p.peringkat, LABEL_TINGKAT[p.tingkat], p.pemberi].filter(Boolean).join(' · ')}</div>
                <div className="text-[11px] text-slate-500">{[p.penerima, p.tanggal && new Date(p.tanggal + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })].filter(Boolean).join(' · ')}</div>
                <div className="flex gap-1 mt-2">
                  <button onClick={() => toggle(p, 'unggulan')} title="Unggulan" className={`p-1.5 rounded-lg cursor-pointer ${p.unggulan ? 'text-amber-500' : 'text-slate-400'}`}><Star className="w-4 h-4" fill={p.unggulan ? 'currentColor' : 'none'} /></button>
                  <button onClick={() => toggle(p, 'tampil')} title={p.tampil ? 'Sembunyikan dari dashboard' : 'Tampilkan'} className="p-1.5 rounded-lg text-slate-500 cursor-pointer">{p.tampil ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}</button>
                  <button onClick={() => { setF({ id: p.id, judul: p.judul, jenis: p.jenis, peringkat: p.peringkat || '', pemberi: p.pemberi || '', tingkat: p.tingkat, tanggal: p.tanggal || '', penerima: p.penerima || '', keterangan: p.keterangan || '', unggulan: p.unggulan, tampil: p.tampil }); window.scrollTo({ top: 0, behavior: 'smooth' }); }} title="Ubah" className="p-1.5 text-slate-500 cursor-pointer"><Pencil className="w-4 h-4" /></button>
                  <button onClick={() => hapus(p)} title="Hapus" className="p-1.5 text-slate-500 hover:text-rose-700 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            </div>
          ); })}
      </div>
    </div>
  );
};

/* ============================== KODE LAYAR ============================== */
const LayarPanel: React.FC<{ onShowSuccess: OnShow }> = ({ onShowSuccess }) => {
  const [list, setList] = useState<KodeLayar[] | null>(null);
  const [nama, setNama] = useState('TV Lobi');
  const [err, setErr] = useState('');
  const muat = useCallback(async () => { try { setErr(''); setList(await DataInfo.daftarLayar()); } catch (e: any) { setErr(e.message); setList([]); } }, []);
  useEffect(() => { muat(); }, [muat]);
  const salin = (t: string) => { navigator.clipboard?.writeText(alamatLayar(t)); onShowSuccess({ title: 'Alamat layar disalin', type: 'info', badge: 'LAYAR' }); };
  const buat = async () => { const h = await DataInfo.buatLayar(nama); if (!h.ok) return setErr(h.pesan || 'Gagal'); muat(); onShowSuccess({ title: 'Kode layar dibuat', message: nama, type: 'success', badge: 'LAYAR' }); };
  const cabut = async (k: KodeLayar) => { if (!confirm(`Cabut kode "${k.nama}"? Layar yang memakai alamat ini akan langsung berhenti menampilkan data.`)) return; const h = await DataInfo.cabutLayar(k.id); if (!h.ok) setErr(h.pesan || ''); muat(); };
  return (
    <div className="space-y-4">
      <div className="bg-sky-50 border border-sky-200 rounded-2xl p-3 text-xs text-sky-900 space-y-1">
        <p><b>Kode Layar</b> membuka <b>Beranda Dashboard saja</b> di TV tanpa login dan tanpa batas waktu. Buka alamatnya sekali di browser TV, simpan sebagai bookmark/beranda.</p>
        <p>Rahasiakan alamatnya. Bila bocor, klik <b>Cabut</b> — alamat itu langsung tidak berlaku — lalu buat kode baru.</p>
      </div>
      <div className="flex gap-2"><input className={inputCls + ' max-w-xs'} value={nama} onChange={e => setNama(e.target.value)} placeholder="Nama layar, mis. TV Lobi" />
        <button onClick={buat} className="inline-flex items-center gap-1.5 bg-blue-900 text-white text-xs font-bold rounded-xl px-3 py-2 cursor-pointer whitespace-nowrap"><Plus className="w-4 h-4" />Buat kode</button></div>
      {err && <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">{err}</div>}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {list === null ? <div className="p-6 text-xs text-slate-400"><Loader2 className="w-4 h-4 animate-spin inline mr-1" />Memuat…</div>
          : list.length === 0 ? <div className="p-6 text-xs text-slate-400">Belum ada kode layar.</div>
          : list.map(k => (
            <div key={k.id} className={`px-4 py-3 border-t border-slate-100 first:border-t-0 ${k.aktif ? '' : 'opacity-50'}`}>
              <div className="flex items-center gap-2">
                <Tv className="w-4 h-4 text-blue-800" /><b className="text-sm">{k.nama}</b>
                <span className={`text-[10px] font-bold rounded-full px-2 py-0.5 ${k.aktif ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>{k.aktif ? 'AKTIF' : 'DICABUT'}</span>
                <span className="ml-auto text-[10px] text-slate-500">{k.terakhirDipakai ? `terakhir dipakai ${tampilWaktu(k.terakhirDipakai)}` : 'belum pernah dipakai'}</span>
              </div>
              {k.aktif && <div className="flex gap-2 items-center mt-2">
                <code className="flex-1 text-[10px] bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 truncate">{alamatLayar(k.token)}</code>
                <button onClick={() => salin(k.token)} className="inline-flex items-center gap-1 text-xs font-bold text-blue-900 border border-blue-300 rounded-lg px-2.5 py-1.5 cursor-pointer"><Copy className="w-3.5 h-3.5" />Salin</button>
                <a href={alamatLayar(k.token)} target="_blank" rel="noreferrer" className="text-xs font-bold text-slate-700 border border-slate-300 rounded-lg px-2.5 py-1.5">Coba buka</a>
                <button onClick={() => cabut(k)} className="text-xs font-bold text-rose-700 border border-rose-300 rounded-lg px-2.5 py-1.5 cursor-pointer">Cabut</button>
              </div>}
            </div>
          ))}
      </div>
    </div>
  );
};
