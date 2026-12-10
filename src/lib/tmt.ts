// ============================================================================
// TMT (Tanggal Mulai Tugas) — dibaca dari NIP atau dari isian manual SDM.
//
// Format NIP 18 digit:  YYYYMMDD (lahir) + YYYYMM (TMT) + J (jenis kelamin) + NNN
//  - PNS  : digit 9-14 = tahun + bulan TMT  -> presisi BULAN
//  - PPPK : digit 9-12 = tahun TMT, digit 13-14 = kode (bukan bulan) -> presisi TAHUN
//  - Kontrak / NIP bukan 18 digit : tidak bisa dibaca -> null
// TMT manual (kolom pegawai.tmt, diisi SDM) selalu didahulukan karena paling akurat.
// ============================================================================

export type TmtPrecision = 'TANGGAL' | 'BULAN' | 'TAHUN';

export interface TmtInfo {
  year: number;
  month: number | null; // 1-12, null bila tidak diketahui
  day: number | null;   // 1-31, hanya bila TMT manual
  precision: TmtPrecision;
  source: 'MANUAL' | 'NIP';
}

export function deriveTmtFromNip(nip: string | undefined | null, statusPegawai?: string | null, now: Date = new Date()): TmtInfo | null {
  const digits = (nip || '').replace(/\s+/g, '');
  if (!/^\d{18}$/.test(digits)) return null;

  const birthYear = parseInt(digits.slice(0, 4), 10);
  const year = parseInt(digits.slice(8, 12), 10);
  const monthCode = parseInt(digits.slice(12, 14), 10);

  if (year < 1970 || year > now.getFullYear() + 1) return null;
  if (year - birthYear < 15) return null; // TMT tidak masuk akal (terlalu muda)

  if ((statusPegawai || '').toUpperCase() === 'PPPK') {
    return { year, month: null, day: null, precision: 'TAHUN', source: 'NIP' };
  }
  if (monthCode >= 1 && monthCode <= 12) {
    return { year, month: monthCode, day: null, precision: 'BULAN', source: 'NIP' };
  }
  return { year, month: null, day: null, precision: 'TAHUN', source: 'NIP' };
}

/** TMT yang dipakai sistem: isian manual (YYYY-MM-DD) bila ada, kalau tidak dari NIP. */
export function getEffectiveTmt(p: { nip?: string; statusPegawai?: string; tmt?: string | null }, now: Date = new Date()): TmtInfo | null {
  if (p.tmt && /^\d{4}-\d{2}-\d{2}$/.test(p.tmt)) {
    const [y, m, d] = p.tmt.split('-').map(Number);
    return { year: y, month: m, day: d, precision: 'TANGGAL', source: 'MANUAL' };
  }
  return deriveTmtFromNip(p.nip, p.statusPegawai, now);
}

const BULAN = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];

export function formatTmt(info: TmtInfo | null): string {
  if (!info) return 'Tidak diketahui';
  if (info.precision === 'TANGGAL') return `${info.day} ${BULAN[(info.month as number) - 1]} ${info.year}`;
  if (info.precision === 'BULAN') return `${BULAN[(info.month as number) - 1]} ${info.year}`;
  return `Tahun ${info.year} (bulan belum diketahui)`;
}
