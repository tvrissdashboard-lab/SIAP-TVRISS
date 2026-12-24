import React from 'react';
import { FileText, ExternalLink, MonitorPlay } from 'lucide-react';
import { DemoView } from './DemoView';

/** Halaman pembuka SIAP Simulasi (tanpa login). */
export const SimulasiView: React.FC = () => (
  <div className="min-h-screen bg-gradient-to-b from-blue-950 via-blue-900 to-slate-100">
    <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-8 pb-16">
      <div className="flex items-center gap-3">
        <div className="bg-white rounded-xl px-3 py-1.5"><img src={`${import.meta.env.BASE_URL}logo-tvri-sumsel.png`} alt="TVRI Sumatera Selatan" className="h-9" /></div>
        <span className="text-[11px] font-bold tracking-widest text-amber-300">SIMULASI · DATA CONTOH</span>
      </div>
      <h1 className="text-3xl sm:text-4xl font-extrabold text-white mt-6 leading-tight">SIAP TVRI Sumatera Selatan</h1>
      <p className="text-blue-100 mt-2 max-w-2xl">Coba langsung alur paperless <b className="text-white">pengajuan cuti</b> dan <b className="text-white">pengajuan produksi</b> dari berbagai peran — pegawai, ketua tim, SDM, unit manager, hingga keuangan — tanpa login.</p>
      <div className="flex flex-wrap gap-2 mt-5">
        <a href={`${import.meta.env.BASE_URL}contoh-output/`} className="inline-flex items-center gap-2 bg-amber-400 hover:bg-amber-300 text-blue-950 font-bold text-sm rounded-xl px-4 py-2.5"><FileText className="w-4 h-4" />Lihat contoh output sistem<ExternalLink className="w-3.5 h-3.5" /></a>
        <span className="inline-flex items-center gap-2 text-blue-100 text-xs"><MonitorPlay className="w-4 h-4" />Paling nyaman dibuka di laptop/komputer</span>
      </div>
      <div className="bg-slate-50 rounded-3xl p-4 sm:p-6 mt-8 shadow-2xl">
        <DemoView simulasi />
      </div>
      <p className="text-center text-[11px] text-slate-500 mt-6">Simulasi ini tidak terhubung dengan data asli SIAP. Semua nama adalah nama peran, dan data hanya tersimpan di browser Anda.</p>
    </div>
  </div>
);
