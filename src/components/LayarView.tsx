import React, { useEffect, useRef, useState } from 'react';
import { Maximize, Tv } from 'lucide-react';
import { pasangJembatanDashboard } from './DashboardTvrissView';
import { DataInfo } from '../lib/infoDashboard';

/**
 * MODE LAYAR (TV lobi) — dibuka lewat alamat  .../?layar=KODE
 * - Tanpa login & tanpa batas waktu; hanya Beranda dashboard (tanpa menu tab).
 * - Kode dicek ke Supabase; kode yang dicabut Super Admin langsung berhenti berlaku.
 * - Halaman dimuat ulang otomatis tiap 6 jam (menjaga browser TV tetap ringan saat menyala 24 jam).
 */
export const LayarView: React.FC<{ token: string }> = ({ token }) => {
  pasangJembatanDashboard(token);
  const [status, setStatus] = useState<'cek' | 'ok' | 'tolak'>('cek');
  const [tombol, setTombol] = useState(true);
  const [kunci, setKunci] = useState(0);
  const tHide = useRef<number | undefined>(undefined);

  useEffect(() => {
    document.title = 'Dashboard TVRI Sumatera Selatan';
    const cek = async () => {
      const d = await DataInfo.infoDashboard(token);
      if (d?.ok) setStatus('ok');
      else if (d && d.ok === false && /berhak/i.test(d.pesan || '')) setStatus('tolak');
      else setStatus(s => (s === 'cek' ? 'ok' : s)); // gangguan jaringan: tetap tampilkan dashboard
    };
    cek();
    const iCek = window.setInterval(cek, 10 * 60 * 1000);
    const iMuat = window.setInterval(() => setKunci(k => k + 1), 6 * 60 * 60 * 1000);
    return () => { clearInterval(iCek); clearInterval(iMuat); };
  }, [token]);

  // tombol layar penuh tampil saat ada gerakan, sembunyi setelah 8 detik
  useEffect(() => {
    const tampil = () => { setTombol(true); clearTimeout(tHide.current); tHide.current = window.setTimeout(() => setTombol(false), 8000); };
    tampil();
    ['mousemove', 'keydown', 'touchstart'].forEach(e => window.addEventListener(e, tampil));
    return () => ['mousemove', 'keydown', 'touchstart'].forEach(e => window.removeEventListener(e, tampil));
  }, []);

  const layarPenuh = () => { const el: any = document.documentElement; (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el); };

  if (status === 'tolak') return (
    <div className="fixed inset-0 bg-slate-950 text-white flex flex-col items-center justify-center text-center p-8">
      <Tv className="w-14 h-14 text-slate-500" />
      <h1 className="text-2xl font-extrabold mt-4">Kode layar tidak berlaku</h1>
      <p className="text-slate-400 mt-2 max-w-md">Kode ini sudah dicabut atau salah. Minta Super Admin SIAP membuat kode layar baru (menu Agenda &amp; Prestasi → Kode Layar TV).</p>
    </div>
  );

  return (
    <div className="fixed inset-0 bg-slate-950">
      {status === 'ok' && (
        <iframe key={kunci} src={`${import.meta.env.BASE_URL}dashboard-tvriss/index.html`} title="Dashboard TVRI Sumsel" className="w-full h-full border-0 block"
          onLoad={(e) => { try { (e.currentTarget.contentWindow as any)?.focus(); } catch { /* abaikan */ } }} />
      )}
      {status === 'cek' && <div className="absolute inset-0 flex items-center justify-center text-slate-400 text-sm">Memuat dashboard…</div>}
      <button onClick={layarPenuh} title="Layar penuh"
        className={`absolute bottom-4 right-4 z-10 inline-flex items-center gap-2 rounded-full bg-white/85 text-blue-950 font-bold text-sm px-4 py-2 shadow-lg transition-opacity duration-500 cursor-pointer ${tombol ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
        <Maximize className="w-4 h-4" />Layar penuh
      </button>
    </div>
  );
};
