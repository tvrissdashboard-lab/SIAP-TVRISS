import React, { useEffect, useState } from 'react';
import { bukaBerkas, urlBerkas } from '../lib/storage';

/**
 * Berkas (sertifikat, lampiran, surat dokter) disimpan di bucket PRIVAT.
 * Alamat di database tidak bisa dibuka langsung; komponen ini membuat
 * link sementara (10 menit) yang hanya berhasil bila pengguna berhak.
 */

/** Tautan <a> yang membuka berkas privat di tab baru. */
export const BerkasLink: React.FC<{ url?: string | null; className?: string; title?: string; children: React.ReactNode }> = ({ url, className, title, children }) => (
  <a
    href="#"
    title={title}
    className={className}
    onClick={(e) => { e.preventDefault(); e.stopPropagation(); bukaBerkas(url); }}
  >
    {children}
  </a>
);

/** Untuk <iframe>/<img>: menghasilkan link sementara. undefined = masih memuat, null = gagal. */
export function useUrlBerkas(url?: string | null): string | null | undefined {
  const [hasil, setHasil] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let batal = false;
    setHasil(undefined);
    if (!url) { setHasil(null); return; }
    urlBerkas(url).then(u => { if (!batal) setHasil(u); });
    return () => { batal = true; };
  }, [url]);
  return hasil;
}

/** Pratinjau berkas privat (gambar atau PDF) di dalam halaman. */
export const PratinjauBerkas: React.FC<{ url: string; gambar: boolean; judul: string }> = ({ url, gambar, judul }) => {
  const link = useUrlBerkas(url);
  if (link === undefined) {
    return <div className="w-full h-[40vh] rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center text-xs text-slate-500">Memuat berkas…</div>;
  }
  if (link === null) {
    return <div className="w-full h-[20vh] rounded-xl border border-rose-200 bg-rose-50 flex items-center justify-center text-xs text-rose-700 font-semibold p-4 text-center">Berkas tidak bisa dibuka. Anda mungkin tidak punya akses, atau berkas sudah dihapus.</div>;
  }
  return gambar ? (
    <img src={link} alt={judul} className="w-full max-h-[65vh] object-contain rounded-xl border border-slate-200 bg-slate-50" />
  ) : (
    <iframe src={link} title={judul} className="w-full h-[65vh] rounded-xl border border-slate-200 bg-slate-50" />
  );
};
