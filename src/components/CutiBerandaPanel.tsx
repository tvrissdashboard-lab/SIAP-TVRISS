import React from 'react';
import { CalendarPlus, ClipboardCheck, FileCheck2, CalendarDays, Wallet, Users } from 'lucide-react';
import { PengajuanCuti, SaldoCutiAwal, Pegawai } from '../types';
import { getEffectiveTmt } from '../lib/tmt';
import { JENIS_CUTI, formatTanggalCuti, hariIniISO, hitungPemakaian, hitungSaldoTahun, tambahHari } from '../lib/cutiRules';
import { STATUS_CUTI_LABEL, labelStatusCuti, STATUS_CUTI_WARNA } from '../lib/cutiUi';

interface Props {
  peran: 'ADMIN' | 'KEPSTA' | 'PEGAWAI';
  currentPegawai: Pegawai | null;
  pengajuan: PengajuanCuti[];
  saldoBaselines: SaldoCutiAwal[];
  adaHakKatim: boolean;
  onNavigate: (tab: string) => void;
}

const Stat: React.FC<{ label: string; nilai: React.ReactNode; warna?: string; onClick?: () => void }> = ({ label, nilai, warna = 'text-slate-900', onClick }) => (
  <button onClick={onClick} disabled={!onClick} className={`text-left bg-white border border-slate-200 rounded-xl p-3 ${onClick ? 'hover:bg-slate-50 cursor-pointer' : 'cursor-default'}`}>
    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</div>
    <div className={`text-2xl font-black ${warna}`}>{nilai}</div>
  </button>
);

export const CutiBerandaPanel: React.FC<Props> = ({ peran, currentPegawai, pengajuan, saldoBaselines, adaHakKatim, onNavigate }) => {
  const hariIni = hariIniISO();
  const AKTIF = ['MENUNGGU_KATIM', 'MENUNGGU_ADMIN', 'MENUNGGU_TTE', 'SELESAI'];
  const sedangCuti = pengajuan.filter(p => AKTIF.includes(p.status) && p.tanggalPotong.includes(hariIni));
  const pekanDepan = pengajuan.filter(p => AKTIF.includes(p.status) && p.tanggalPotong.some(t => t > hariIni && t <= tambahHari(hariIni, 7)));

  const judul = (
    <div className="flex items-center justify-between gap-2 mb-3">
      <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2"><CalendarPlus className="w-4 h-4 text-blue-700" />Cuti Pegawai</h3>
      <button onClick={() => onNavigate('kalender_cuti')} className="inline-flex items-center gap-1 text-xs font-bold text-blue-800 cursor-pointer"><CalendarDays className="w-3.5 h-3.5" />Kalender cuti</button>
    </div>
  );

  if (peran === 'PEGAWAI') {
    const tahun = new Date().getFullYear();
    const saya = pengajuan.filter(p => p.employeeId === currentPegawai?.id);
    const tmt = currentPegawai ? getEffectiveTmt(currentPegawai) : null;
    const saldo = hitungSaldoTahun({ tahun, statusPegawai: currentPegawai?.statusPegawai, tmtYear: tmt ? tmt.year : null, baselines: saldoBaselines.filter(b => b.employeeId === currentPegawai?.id), pemakaian: hitungPemakaian(saya) });
    const terakhir = saya[0];
    const menungguKatim = pengajuan.filter(p => p.status === 'MENUNGGU_KATIM' && p.employeeId !== currentPegawai?.id).length;
    return (
      <div className="bg-white/70 border border-blue-200/80 rounded-2xl p-5 shadow-sm">
        {judul}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Stat label={`Sisa cuti tahunan ${tahun}`} nilai={saldo ? saldo.sisaEfektif : '-'} warna={saldo && saldo.sisaEfektif <= 0 ? 'text-rose-600' : 'text-emerald-600'} onClick={() => onNavigate('pengajuan_cuti')} />
          <Stat label="Sedang diproses" nilai={saya.filter(p => ['MENUNGGU_KATIM', 'MENUNGGU_ADMIN', 'MENUNGGU_TTE'].includes(p.status)).length} warna="text-amber-600" onClick={() => onNavigate('pengajuan_cuti')} />
          {adaHakKatim && <Stat label="Menunggu persetujuan Anda" nilai={menungguKatim} warna="text-rose-600" onClick={() => onNavigate('persetujuan_cuti')} />}
          <button onClick={() => onNavigate('pengajuan_cuti')} className="bg-blue-900 hover:bg-blue-800 text-white rounded-xl p-3 text-left cursor-pointer flex flex-col justify-between">
            <CalendarPlus className="w-5 h-5 text-amber-300" /><span className="text-sm font-black mt-2">Ajukan Cuti</span>
          </button>
        </div>
        {terakhir && (
          <div className="mt-3 text-xs flex flex-wrap items-center gap-2 text-slate-600">
            Pengajuan terakhir: <b>{JENIS_CUTI[terakhir.jenis].label}</b> · {formatTanggalCuti(terakhir.tanggalPotong)}
            <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${STATUS_CUTI_WARNA[terakhir.status]}`}>{labelStatusCuti(terakhir)}</span>
          </div>
        )}
      </div>
    );
  }

  const perluTindakan = pengajuan.filter(p => p.status === 'MENUNGGU_ADMIN').length;
  const menungguTte = pengajuan.filter(p => p.status === 'MENUNGGU_TTE').length;
  const menungguKatim = pengajuan.filter(p => p.status === 'MENUNGGU_KATIM').length;
  return (
    <div className="bg-white/70 border border-blue-200/80 rounded-2xl p-5 shadow-sm">
      {judul}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {peran === 'ADMIN' ? (
          <>
            <Stat label="Perlu diproses Admin" nilai={perluTindakan} warna="text-rose-600" onClick={() => onNavigate('proses_cuti')} />
            <Stat label="Proses TTE pejabat" nilai={menungguTte} warna="text-indigo-600" onClick={() => onNavigate('proses_cuti')} />
            <Stat label="Menunggu Katim" nilai={menungguKatim} warna="text-amber-600" onClick={() => onNavigate('proses_cuti')} />
          </>
        ) : (
          <>
            <Stat label="Pengajuan diproses" nilai={perluTindakan + menungguTte + menungguKatim} warna="text-amber-600" />
            <Stat label="Menunggu TTE pejabat" nilai={menungguTte} warna="text-indigo-600" />
          </>
        )}
        <Stat label="Sedang cuti hari ini" nilai={sedangCuti.length} warna="text-blue-900" onClick={() => onNavigate('kalender_cuti')} />
        <Stat label="Mulai cuti 7 hari ke depan" nilai={pekanDepan.length} warna="text-blue-900" onClick={() => onNavigate('kalender_cuti')} />
      </div>
      {sedangCuti.length > 0 && (
        <div className="mt-3 text-xs text-slate-600 flex flex-wrap items-center gap-1.5"><Users className="w-3.5 h-3.5 text-slate-400" />Hari ini cuti: {sedangCuti.slice(0, 6).map(p => p.nama).join(', ')}{sedangCuti.length > 6 && ` dan ${sedangCuti.length - 6} lainnya`}</div>
      )}
    </div>
  );
};
