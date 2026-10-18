import React, { useState } from 'react';
import { RefreshCw, ArrowLeft } from 'lucide-react';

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
 * Asset HTML aslinya disimpan apa adanya di public/dashboard-tvriss/index.html
 * (dengan seluruh CSS/JS/CDN dependency-nya sendiri: Chart.js, Leaflet, dll)
 * supaya tampilan & fungsinya identik dengan versi final yang sudah dirapikan.
 */
export const DashboardTvrissView: React.FC<DashboardTvrissViewProps> = ({ onBack }) => {
  const [reloadKey, setReloadKey] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  const src = `${import.meta.env.BASE_URL}dashboard-tvriss/index.html`;

  const handleReload = () => {
    setIsLoading(true);
    setReloadKey(k => k + 1);
  };

  return (
    <div className="fixed inset-0 z-50 bg-white">
      <iframe
        key={reloadKey}
        src={src}
        title="Dashboard TVRI Sumsel"
        className="w-full h-full border-0 block"
        onLoad={() => setIsLoading(false)}
      />

      {/* Tombol kembali — mengambang di pojok kiri atas, di atas iframe */}
      <button
        onClick={onBack}
        className="absolute top-4 left-4 z-10 flex items-center space-x-1.5 px-3.5 py-2 rounded-full bg-blue-950/90 backdrop-blur text-white text-xs font-bold shadow-lg hover:bg-blue-900 transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Kembali ke SIAP</span>
      </button>

      {/* Tombol muat ulang — mengambang di pojok kanan atas */}
      <button
        onClick={handleReload}
        title="Muat ulang data dashboard"
        className="absolute top-4 right-4 z-10 flex items-center justify-center w-9 h-9 rounded-full bg-white/90 backdrop-blur text-slate-700 shadow-lg hover:bg-white transition-colors border border-slate-200"
      >
        <RefreshCw className="w-4 h-4" />
      </button>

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
