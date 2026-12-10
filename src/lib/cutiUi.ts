import { StatusCuti, PengajuanCuti } from '../types';

export const STATUS_CUTI_LABEL: Record<StatusCuti, string> = {
  MENUNGGU_KATIM: 'Menunggu Katim',
  MENUNGGU_ADMIN: 'Menunggu Admin SDM',
  MENUNGGU_TTE: 'Proses TTE Pejabat',
  SELESAI: 'Selesai',
  DITOLAK: 'Ditolak',
  DITANGGUHKAN: 'Ditangguhkan',
  DIBATALKAN: 'Dibatalkan',
  PERLU_REVISI: 'Perlu Revisi',
};

export const STATUS_CUTI_WARNA: Record<StatusCuti, string> = {
  MENUNGGU_KATIM: 'bg-amber-100 text-amber-900 border-amber-300',
  MENUNGGU_ADMIN: 'bg-blue-100 text-blue-900 border-blue-300',
  MENUNGGU_TTE: 'bg-indigo-100 text-indigo-900 border-indigo-300',
  SELESAI: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  DITOLAK: 'bg-rose-100 text-rose-900 border-rose-300',
  DITANGGUHKAN: 'bg-orange-100 text-orange-900 border-orange-300',
  DIBATALKAN: 'bg-slate-100 text-slate-600 border-slate-300',
  PERLU_REVISI: 'bg-yellow-100 text-yellow-900 border-yellow-300',
};

/** Label status untuk satu pengajuan. Cuti manual yang belum diputus tampil "Menunggu Persetujuan". */
export function labelStatusCuti(p: Pick<PengajuanCuti, 'status' | 'sumber'>): string {
  if (p.sumber === 'MANUAL' && p.status === 'MENUNGGU_TTE') return 'Menunggu Persetujuan';
  return STATUS_CUTI_LABEL[p.status];
}

/** Langkah progres yang ditampilkan ke pegawai. */
export function langkahProgres(perluKatim: boolean): { kunci: StatusCuti; label: string }[] {
  return [
    { kunci: 'MENUNGGU_KATIM', label: 'Katim' },
    { kunci: 'MENUNGGU_ADMIN', label: 'Admin SDM' },
    { kunci: 'MENUNGGU_TTE', label: 'TTE Pejabat' },
    { kunci: 'SELESAI', label: 'Selesai' },
  ].filter(l => perluKatim || l.kunci !== 'MENUNGGU_KATIM') as { kunci: StatusCuti; label: string }[];
}

export function fmtWaktu(iso?: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '-' : d.toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
