import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, ArrowLeft } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { DataInfo } from '../lib/infoDashboard';

/**
 * Jembatan SIAP -> dashboard (dibaca oleh public/dashboard-tvriss/index.html lewat window.parent.SIAP_DASH):
 *  - izinParam(): bukti izin yang ditempel ke setiap permintaan ke Apps Script ("satpam" Apps Script mengeceknya)
 *  - info(): agenda & prestasi dari Supabase
 */
export function pasangJembatanDashboard(layar?: string | null) {
  (window as any).SIAP_DASH = layar
    ? { mode: 'layar', izinParam: async () => '&layar=' + encodeURIComponent(layar), info: () => DataInfo.infoDashboard(layar) }
    : {
        mode: 'login',
        izinParam: async () => {
          try { const { data } = await supabase.auth.getSession(); const t = data.session?.access_token; return t ? '&siap_token=' + encodeURIComponent(t) : ''; }
          catch { return ''; }
        },
        info: () => DataInfo.infoDashboard(null),
      };
}

interface DashboardTvrissViewProps {
  onBack: () => void;
}

/**
 * Dashboard TVRI Sumsel — dashboard monitoring terpisah (UMUM, KMB, BMN, SDM,
 * KEUANGAN, TRANSMISI) yang sebelumnya berjalan sebagai HTML statis mandiri
 * dengan login sendiri. Sistem login-nya sudah dihapus oleh tim dashboard,
 * jadi sekarang cukup ditampilkan lewat iframe begitu tab ini dibuka —
 * "satu pintu": pegawai hanya login sekali ke SIAP, lalu bisa langsung
 * membuka tab ini tanpa autentikasi tambahan apa pun.
 *
 * Ditampilkan FULL LAYAR (tanpa sidebar/header SIAP) karena tata letak asli
 * dashboard ini (panel grafik yang "mengambang" di atas peta) dirancang untuk
 * lebar layar penuh — di bawah ~1100px lebar, panelnya otomatis pindah ke
 * bawah peta (lihat breakpoint CSS di file dashboard aslinya). App.tsx
 * merender komponen ini di luar layout Sidebar/Header supaya lebar penuh ini
 * selalu tercapai.
 *
 * Versi 10 Des 2026: sudah terintegrasi panel Bezetting Harian (data live dari
 * Apps Script bezetting), nameplate Kepala Stasiun, ticker ulang tahun, dan
 * panel Pegawai per Unor. Kanvas tetap 1920x1080 yang diskalakan otomatis.
 *
 * Asset HTML aslinya disimpan apa adanya di public/dashboard-tvriss/index.html
 * (dengan seluruh CSS/JS/CDN dependency-nya sendiri: Chart.js, Leaflet, dll)
 * supaya tampilan & fungsinya identik dengan versi final yang sudah dirapikan.
 */
export const DashboardTvrissView: React.FC<DashboardTvrissViewProps> = ({ onBack }) => {
  pasangJembatanDashboard(null); // dipasang sebelum iframe memuat
  const [reloadKey, setReloadKey] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const frameRef = useRef<HTMLIFrameElement>(null);

  const src = `${import.meta.env.BASE_URL}dashboard-tvriss/index.html`;

  // Tombol Back browser: buka dashboard = satu langkah riwayat, sehingga Back
  // kembali ke SIAP (bukan keluar ke tab kosong).
  useEffect(() => {
    if (!(window.history.state && window.history.state.siapDash)) {
      window.history.pushState({ ...(window.history.state || {}), siapDash: true }, '');
    }
    const onPop = () => onBack();
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [onBack]);

  const kembali = useCallback(() => {
    if (window.history.state && window.history.state.siapDash) window.history.back(); // memicu popstate -> onBack
    else onBack();
  }, [onBack]);

  // Tombol Esc (juga saat fokus ada di dalam dashboard)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') kembali(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [kembali]);

  const handleLoad = () => {
    setIsLoading(false);
    const win = frameRef.current?.contentWindow;
    const doc = frameRef.current?.contentDocument;
    if (!win || !doc) return;
    try {
      // Beri ruang di atas panel Bezetting untuk tombol SIAP (file dashboard tidak diubah).
      if (!doc.getElementById('siap-embed-style')) {
        const st = doc.createElement('style');
        st.id = 'siap-embed-style';
        st.textContent = '#bezPane{padding-top:64px;box-sizing:border-box}';
        doc.head.appendChild(st);
      }
      win.addEventListener('keydown', (e: KeyboardEvent) => { if (e.key === 'Escape') kembali(); });
    } catch { /* dashboard dari domain lain: abaikan */ }
  };

  const handleReload = () => {
    setIsLoading(true);
    setReloadKey(k => k + 1);
  };

  return (
    <div className="fixed inset-0 z-50 bg-white">
      <iframe
        ref={frameRef}
        key={reloadKey}
        src={src}
        title="Dashboard TVRI Sumsel"
        className="w-full h-full border-0 block"
        onLoad={handleLoad}
      />

      {/* Tombol SIAP: kapsul kaca di kiri atas, di ruang kosong di atas panel Bezetting */}
      <div className="absolute top-3 left-3 z-10 flex items-center gap-1 p-1 rounded-full bg-white/70 backdrop-blur-xl border border-white/80 shadow-[0_8px_24px_rgba(30,60,130,0.18)]">
        <button
          onClick={kembali}
          title="Kembali ke SIAP (Esc)"
          className="group flex items-center gap-1.5 pl-2.5 pr-3.5 py-1.5 rounded-full bg-gradient-to-r from-blue-950 to-blue-800 text-white text-xs font-bold shadow-md hover:from-blue-900 hover:to-blue-700 transition-all cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" />
          <span>SIAP</span>
        </button>
        <button
          onClick={handleReload}
          title="Muat ulang data dashboard"
          className="flex items-center justify-center w-8 h-8 rounded-full text-blue-900 hover:bg-white transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
        </button>
        <span className="hidden md:inline pr-2.5 pl-0.5 text-[10px] font-semibold text-slate-500 select-none">
          <kbd className="font-mono bg-slate-100 border border-slate-200 rounded px-1 py-px">Esc</kbd> untuk kembali
        </span>
      </div>

      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-white z-20">
          <div className="flex flex-col items-center space-y-2">
            <RefreshCw className="w-6 h-6 text-blue-900 animate-spin" />
            <p className="text-xs font-bold text-slate-500">Memuat dashboard...</p>
          </div>
        </div>
      )}
    </div>
  );
};
