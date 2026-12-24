/**
 * Halaman Mode Demo — hanya untuk akun SUPER_ADMIN.
 * Demo berjalan di browser ini saja (IndexedDB), tidak menyentuh data/storage Supabase.
 */
import React, { useState } from 'react';
import { FlaskConical, CalendarDays, Clapperboard, RotateCcw, Play, Download, ShieldCheck } from 'lucide-react';
import { JenisDemo, mulaiDemo, resetDemo, PERSONA, PASSWORD_TTE_DEMO } from '../lib/demo';

const BERKAS: { f: string; ket: string; untuk: JenisDemo[] }[] = [
  { f: '1_Berkas_T1_Disposisi_Nodin_RAB.pdf', ket: 'Berkas T1 (disposisi, nota dinas)', untuk: ['PRODUKSI'] },
  { f: '2_KAK.pdf', ket: 'KAK', untuk: ['PRODUKSI'] },
  { f: '3_Screenshot_SIMKEU.png', ket: 'Screenshot SIMKEU', untuk: ['PRODUKSI'] },
  { f: '4_Hasil_SIMKEU.pdf', ket: 'File hasil SIMKEU', untuk: ['PRODUKSI'] },
  { f: '5_Bukti_Bayar_CMS.pdf', ket: 'Bukti pembayaran CMS', untuk: ['PRODUKSI'] },
  { f: '6_Foto_KTP_contoh.png', ket: 'Foto KTP pengisi (contoh)', untuk: ['PRODUKSI'] },
  { f: '7_Data_dukung_foto_kegiatan.jpg', ket: 'Data dukung / foto kegiatan', untuk: ['PRODUKSI'] },
  { f: '10_Foto_geotag_contoh_1.jpg', ket: 'Foto geotag 1', untuk: ['PRODUKSI'] },
  { f: '11_Foto_geotag_contoh_2.jpg', ket: 'Foto geotag 2', untuk: ['PRODUKSI'] },
  { f: '9_Bukti_potong_pajak_contoh.pdf', ket: 'Bukti potong pajak', untuk: ['PRODUKSI'] },
  { f: '8_Surat_keterangan_dokter_contoh.pdf', ket: 'Lampiran cuti sakit (contoh)', untuk: ['CUTI'] }
];

export const DemoView: React.FC<{ simulasi?: boolean }> = ({ simulasi = false }) => {
  const [sibuk, setSibuk] = useState<string | null>(null);
  const [pesan, setPesan] = useState<string | null>(null);
  const mulai = async (j: JenisDemo) => { setSibuk(j); await mulaiDemo(j); setSibuk(null); };
  const reset = async (j: JenisDemo) => {
    if (!window.confirm(`Hapus semua data ${simulasi ? 'Simulasi' : 'Demo'} ${j === 'CUTI' ? 'Cuti' : 'Produksi'} di browser ini dan mulai dari awal?`)) return;
    setSibuk('r' + j); await resetDemo(j); setSibuk(null); setPesan(`Data ${simulasi ? 'Simulasi' : 'Demo'} ${j === 'CUTI' ? 'Cuti' : 'Produksi'} sudah dikembalikan ke awal.`);
  };
  const Kartu: React.FC<{ j: JenisDemo; judul: string; ikon: React.ReactNode; isi: string[] }> = ({ j, judul, ikon, isi }) => (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3 flex flex-col">
      <h3 className="font-extrabold text-slate-900 flex items-center gap-2">{ikon}{judul}</h3>
      <ul className="text-xs text-slate-600 list-disc pl-5 space-y-1">{isi.map(x => <li key={x}>{x}</li>)}</ul>
      <div className="text-[11px] text-slate-500"><b>Peran:</b> {PERSONA[j].map(p => p.nama).join(', ')}</div>
      <div className="mt-auto pt-2 space-y-2">
        <div className="text-[11px] font-bold text-slate-700">Berkas contoh untuk diunggah:</div>
        <div className="flex flex-wrap gap-1.5">
          {BERKAS.filter(b => b.untuk.includes(j)).map(b => (
            <a key={b.f} href={`${import.meta.env.BASE_URL}demo-berkas/${b.f}`} download className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-900 border border-blue-200 bg-blue-50/50 rounded-lg px-2 py-1"><Download className="w-3 h-3" />{b.ket}</a>
          ))}
        </div>
        <div className="flex gap-2 pt-1">
          <button onClick={() => mulai(j)} disabled={!!sibuk} className="flex-1 inline-flex items-center justify-center gap-1.5 text-sm font-bold text-white bg-fuchsia-600 hover:bg-fuchsia-500 rounded-xl px-4 py-2.5 cursor-pointer disabled:opacity-50"><Play className="w-4 h-4" />{sibuk === j ? 'Menyiapkan…' : simulasi ? 'Mulai simulasi' : 'Mulai demo'}</button>
          <button onClick={() => reset(j)} disabled={!!sibuk} title="Kosongkan data demo" className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-700 border border-rose-200 rounded-xl px-3 py-2 cursor-pointer disabled:opacity-50"><RotateCcw className="w-3.5 h-3.5" />Reset</button>
        </div>
      </div>
    </div>
  );
  return (
    <div className="space-y-5">
      {!simulasi && <div>
        <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2"><FlaskConical className="w-5 h-5 text-fuchsia-600" />Mode Demo</h2>
        <p className="text-xs text-slate-500">Uji coba fitur sebagai siapa saja tanpa login ulang. Khusus Super Admin.</p>
      </div>}
      <div className="text-xs bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl p-3 flex gap-2">
        <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
        {simulasi
          ? <div>Simulasi ini <b>tidak tersambung ke database SIAP</b>. Semua data adalah data contoh yang tersimpan <b>hanya di browser ini</b>, dan dapat dikembalikan ke awal dengan tombol <b>Reset</b>. Ganti peran kapan saja lewat tombol <b>"Sebagai: …"</b> di bagian bawah layar. Kata sandi untuk tanda tangan elektronik di simulasi: <b>{PASSWORD_TTE_DEMO}</b>.</div>
          : <div>Semua data demo (pengajuan, tanda tangan, berkas, PDF) disimpan <b>hanya di browser ini</b>. Tidak ada yang dikirim ke database atau storage Supabase, jadi data asli tetap bersih. Cek bentrok bezetting tetap membaca bezetting asli (hanya membaca). Password untuk "TTE di perangkat ini" di demo: <b>{PASSWORD_TTE_DEMO}</b>.</div>}
      </div>
      {pesan && <div className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl p-3">{pesan}</div>}
      <div className="grid md:grid-cols-2 gap-5">
        <Kartu j="CUTI" judul={simulasi ? 'Simulasi Pengajuan Cuti' : 'Demo Pengajuan Cuti'} ikon={<CalendarDays className="w-5 h-5 text-blue-800" />} isi={[
          'Pegawai PNS & PPPK mengajukan cuti (tahunan, sakit, alasan penting, dll.) dengan tanda tangan',
          'Ketua Tim menyetujui / menolak / menangguhkan',
          'Admin SDM: nomor surat, PDF surat cuti, tandai TTE, selesai; catat cuti manual; saldo & hari libur',
          'Kalender cuti tim & Kepala Stasiun'
        ]} />
        <Kartu j="PRODUKSI" judul={simulasi ? 'Simulasi Pengajuan Produksi' : 'Demo Pengajuan Produksi'} ikon={<Clapperboard className="w-5 h-5 text-blue-800" />} isi={[
          'Alur lengkap T1–T12: perencanaan, TTE 5 pejabat & pengisi, PDF dokumen',
          'Proses SIMKEU, berkas gabungan, coret PDF oleh Verifikator / Bendahara / PPK',
          'RAB A–D, Live/Rekaman, foto geotag, gelar di surat',
          'Input SPBy, pembayaran + Nomor BKU, Operator Pajak, arsip PDF (di browser), rekap Excel',
          'Kelola Produksi sebagai Admin Produksi'
        ]} />
      </div>
    </div>
  );
};
