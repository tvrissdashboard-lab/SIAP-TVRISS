// ============================================================================
// MESIN ATURAN CUTI — fungsi murni (tanpa akses database) agar mudah diuji.
// Semua tanggal berformat 'YYYY-MM-DD'. Perhitungan hari memakai UTC supaya
// tidak terpengaruh zona waktu perangkat.
// ============================================================================
import { JenisCuti, PengajuanCuti, SaldoCutiAwal, LiburNasional } from '../types';
import { getEffectiveTmt } from './tmt';

// ---------------------------------------------------------------- Konfigurasi
export interface JenisCutiConfig {
  label: string;
  memotongSaldo: boolean;     // hanya Cuti Tahunan yang memotong saldo
  perluKatim: boolean;        // Cuti Sakit langsung ke Admin SDM
  perluFormPengajuan: boolean; // memakai Form Pengajuan (tanda tangan pegawai & Katim)
  lampiranWajib: boolean;
  lampiranLabel?: string;
  alasanOtomatis?: string;
  petunjuk: string;
}

export const JENIS_CUTI: Record<JenisCuti, JenisCutiConfig> = {
  TAHUNAN: {
    label: 'Cuti Tahunan', memotongSaldo: true, perluKatim: true, perluFormPengajuan: true, lampiranWajib: false,
    petunjuk: 'Memotong saldo cuti tahunan. Sabtu, Minggu, dan hari libur tidak dihitung.'
  },
  SAKIT: {
    label: 'Cuti Sakit', memotongSaldo: false, perluKatim: false, perluFormPengajuan: false, lampiranWajib: true,
    lampiranLabel: 'Surat keterangan dokter', alasanOtomatis: 'SAKIT',
    petunjuk: 'Tidak memotong saldo. Wajib melampirkan surat keterangan dokter. Langsung diproses Admin SDM.'
  },
  MELAHIRKAN: {
    label: 'Cuti Melahirkan', memotongSaldo: false, perluKatim: true, perluFormPengajuan: true, lampiranWajib: true,
    lampiranLabel: 'Surat keterangan dokter (HPL sesuai tanggal cuti)',
    petunjuk: 'Tidak memotong saldo. Wajib melampirkan surat keterangan dokter yang memuat HPL pada tanggal cuti.'
  },
  ALASAN_PENTING: {
    label: 'Cuti karena Alasan Penting', memotongSaldo: false, perluKatim: true, perluFormPengajuan: true, lampiranWajib: false,
    petunjuk: 'Tidak memotong saldo cuti tahunan.'
  },
  BESAR: {
    label: 'Cuti Besar', memotongSaldo: false, perluKatim: true, perluFormPengajuan: true, lampiranWajib: false,
    petunjuk: 'Tidak memotong saldo cuti tahunan.'
  },
  CLTN: {
    label: 'Cuti di Luar Tanggungan Negara', memotongSaldo: false, perluKatim: true, perluFormPengajuan: true, lampiranWajib: false,
    petunjuk: 'Tidak memotong saldo cuti tahunan.'
  },
};

export const URUTAN_JENIS: JenisCuti[] = ['TAHUNAN', 'SAKIT', 'MELAHIRKAN', 'ALASAN_PENTING', 'BESAR', 'CLTN'];

export const JATAH_TAHUNAN = 12;
export const BAWAAN_MAKS_BIASA = 6;
export const BAWAAN_MAKS_DUA_TAHUN_TIDAK_CUTI = 12; // total 24 = 12 jatah + 12 bawaan
/** Berapa hari ke belakang tanggal mulai masih boleh diajukan (0 = tidak boleh mundur). */
export const BATAS_MUNDUR_HARI: Partial<Record<JenisCuti, number>> = { SAKIT: 30 };

export function normalisasiStatus(status?: string | null): 'PNS' | 'PPPK' | 'KONTRAK' {
  const s = (status || 'PNS').toUpperCase();
  if (s === 'PPPK') return 'PPPK';
  if (s === 'KONTRAK' || s === 'PPNPN') return 'KONTRAK';
  return 'PNS';
}

/** Jenis cuti yang tersedia. PNS: semua. PPPK & kontrak: Tahunan, Sakit, Melahirkan
 *  (keperluan keluarga diajukan sebagai Cuti Tahunan, sesuai contoh formulir SDM). */
export function jenisTersedia(statusPegawai?: string | null): JenisCuti[] {
  return normalisasiStatus(statusPegawai) === 'PNS' ? URUTAN_JENIS : ['TAHUNAN', 'SAKIT', 'MELAHIRKAN'];
}

// ------------------------------------------------------------------- Tanggal
const BULAN = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
const MS_HARI = 86400000;

export function parseTanggal(iso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? dt : null;
}
export function formatISO(dt: Date): string {
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}
/** Tanggal hari ini menurut waktu setempat perangkat, dalam format YYYY-MM-DD. */
export function hariIniISO(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
export function tambahHari(iso: string, n: number): string {
  const dt = parseTanggal(iso)!; return formatISO(new Date(dt.getTime() + n * MS_HARI));
}
export function selisihHari(a: string, b: string): number {
  return Math.round((parseTanggal(b)!.getTime() - parseTanggal(a)!.getTime()) / MS_HARI);
}
export function formatTanggalPanjang(iso: string): string {
  const dt = parseTanggal(iso); if (!dt) return iso;
  return `${dt.getUTCDate()} ${BULAN[dt.getUTCMonth()]} ${dt.getUTCFullYear()}`;
}

// ------------------------------------------------------------ Hitung hari cuti
export interface HasilHitungHari {
  tanggalPotong: string[];                         // hari kerja yang dihitung cuti
  jumlahHari: number;
  totalKalender: number;                           // semua hari dari mulai s.d. selesai
  akhirPekan: number;                              // jumlah Sabtu/Minggu dalam rentang
  hariLibur: { tanggal: string; keterangan: string }[]; // libur (hari kerja) dalam rentang
  error?: string;
}

export function hitungHariCuti(mulai: string, selesai: string, libur: LiburNasional[] | Map<string, string>): HasilHitungHari {
  const kosong: HasilHitungHari = { tanggalPotong: [], jumlahHari: 0, totalKalender: 0, akhirPekan: 0, hariLibur: [] };
  const a = parseTanggal(mulai), b = parseTanggal(selesai);
  if (!a || !b) return { ...kosong, error: 'Tanggal belum lengkap.' };
  if (b < a) return { ...kosong, error: 'Tanggal selesai tidak boleh sebelum tanggal mulai.' };
  const total = selisihHari(mulai, selesai) + 1;
  if (total > 400) return { ...kosong, error: 'Rentang tanggal terlalu panjang.' };

  const mapLibur = libur instanceof Map ? libur : new Map(libur.map(l => [l.tanggal, l.keterangan]));
  const hasil: HasilHitungHari = { ...kosong, totalKalender: total };
  for (let i = 0; i < total; i++) {
    const dt = new Date(a.getTime() + i * MS_HARI);
    const iso = formatISO(dt);
    const dow = dt.getUTCDay(); // 0 = Minggu, 6 = Sabtu
    if (dow === 0 || dow === 6) { hasil.akhirPekan++; continue; }
    if (mapLibur.has(iso)) { hasil.hariLibur.push({ tanggal: iso, keterangan: mapLibur.get(iso) || 'Hari libur' }); continue; }
    hasil.tanggalPotong.push(iso);
  }
  hasil.jumlahHari = hasil.tanggalPotong.length;
  return hasil;
}

/** Cetak tanggal seperti di formulir: berurutan -> "29 - 30 September 2026";
 *  terputus akhir pekan -> "9, 10, 11, 12, 13, 16 November 2026". */
export function formatTanggalCuti(tanggalPotong: string[]): string {
  const list = [...tanggalPotong].sort();
  if (list.length === 0) return '-';
  const berurutan = list.every((t, i) => i === 0 || selisihHari(list[i - 1], t) === 1);
  const pecah = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return { y, m, d }; };
  if (berurutan) {
    const f = pecah(list[0]), l = pecah(list[list.length - 1]);
    if (list.length === 1) return `${f.d} ${BULAN[f.m - 1]} ${f.y}`;
    if (f.y === l.y && f.m === l.m) return `${f.d} - ${l.d} ${BULAN[f.m - 1]} ${f.y}`;
    return `${f.d} ${BULAN[f.m - 1]} ${f.y} - ${l.d} ${BULAN[l.m - 1]} ${l.y}`;
  }
  const kelompok = new Map<string, number[]>();
  list.forEach(t => { const { y, m, d } = pecah(t); const k = `${y}-${m}`; kelompok.set(k, [...(kelompok.get(k) || []), d]); });
  return Array.from(kelompok.entries()).map(([k, hari]) => {
    const [y, m] = k.split('-').map(Number);
    return `${hari.join(', ')} ${BULAN[m - 1]} ${y}`;
  }).join(' dan ');
}

// ------------------------------------------------------------------ Masa kerja
export interface HasilMasaKerja { pasti: boolean; layakMulai: string | null; keterangan: string }

/** Syarat 1 tahun pertama (PNS & PPPK yang benar-benar baru). Kontrak tidak dikenai syarat ini. */
export function layakCutiTahunanMulai(p: { nip?: string; statusPegawai?: string; tmt?: string | null }, now: Date = new Date()): HasilMasaKerja {
  if (normalisasiStatus(p.statusPegawai) === 'KONTRAK') return { pasti: true, layakMulai: null, keterangan: 'Tenaga kontrak tidak dikenai syarat masa kerja 1 tahun.' };
  const tmt = getEffectiveTmt(p, now);
  if (!tmt) return { pasti: false, layakMulai: null, keterangan: 'TMT tidak diketahui; syarat masa kerja tidak bisa diperiksa otomatis.' };
  if (tmt.precision === 'TANGGAL') return { pasti: true, layakMulai: `${tmt.year + 1}-${String(tmt.month).padStart(2, '0')}-${String(tmt.day).padStart(2, '0')}`, keterangan: 'Dihitung dari TMT.' };
  if (tmt.precision === 'BULAN') return { pasti: true, layakMulai: `${tmt.year + 1}-${String(tmt.month).padStart(2, '0')}-01`, keterangan: 'Dihitung dari bulan TMT pada NIP.' };
  return { pasti: false, layakMulai: `${tmt.year + 1}-01-01`, keterangan: `Hanya tahun TMT (${tmt.year}) yang diketahui; bulan belum pasti.` };
}

// ----------------------------------------------------------------------- Saldo
export interface PemakaianTahun { terpakai: number; reservasi: number }

const STATUS_BERJALAN = ['MENUNGGU_KATIM', 'MENUNGGU_ADMIN', 'MENUNGGU_TTE'];

/** Pemakaian cuti tahunan per tahun dari daftar pengajuan satu pegawai.
 *  SELESAI = terpakai; sedang diproses = reservasi; ditolak/batal/ditangguhkan = diabaikan
 *  (jadi saldo otomatis kembali bila pengajuan dibatalkan). */
export function hitungPemakaian(pengajuan: Pick<PengajuanCuti, 'jenis' | 'status' | 'tanggalPotong'>[]): Map<number, PemakaianTahun> {
  const map = new Map<number, PemakaianTahun>();
  for (const p of pengajuan) {
    if (!JENIS_CUTI[p.jenis]?.memotongSaldo) continue;
    const selesai = p.status === 'SELESAI';
    const berjalan = STATUS_BERJALAN.includes(p.status);
    if (!selesai && !berjalan) continue;
    for (const t of p.tanggalPotong) {
      const y = parseInt(t.slice(0, 4), 10);
      const cur = map.get(y) || { terpakai: 0, reservasi: 0 };
      if (selesai) cur.terpakai += 1; else cur.reservasi += 1;
      map.set(y, cur);
    }
  }
  return map;
}

export interface RingkasanSaldo {
  tahun: number;
  bawaan: number;
  jatah: number;
  tambahan: number;
  terpakai: number;
  sisa: number;          // setelah cuti SELESAI
  reservasi: number;     // pengajuan yang masih diproses
  sisaEfektif: number;   // sisa dikurangi reservasi
  dariBaseline: boolean; // true = bawaan diinput Admin, false = dihitung dari tahun sebelumnya
}

function jatahTahun(status: 'PNS' | 'PPPK' | 'KONTRAK', tmtYear: number | null, tahun: number): number {
  if (status === 'KONTRAK' || tmtYear === null) return JATAH_TAHUNAN;
  return tahun <= tmtYear ? 0 : JATAH_TAHUNAN; // tahun pertama bekerja belum ada hak cuti tahunan
}

/** Saldo cuti tahunan suatu tahun. null = belum ada saldo awal yang diinput Admin (tidak bisa dihitung). */
export function hitungSaldoTahun(input: {
  tahun: number;
  statusPegawai?: string | null;
  tmtYear: number | null;
  baselines: SaldoCutiAwal[];
  pemakaian: Map<number, PemakaianTahun>;
}): RingkasanSaldo | null {
  const status = normalisasiStatus(input.statusPegawai);
  const base = new Map(input.baselines.map(b => [b.tahun, b]));
  if (base.size === 0) return null;
  const tahunAwal = Math.min(...Array.from(base.keys()));
  if (input.tahun < tahunAwal) return null;

  const hasil = new Map<number, RingkasanSaldo>();
  for (let y = tahunAwal; y <= input.tahun; y++) {
    const b = base.get(y);
    const pak = input.pemakaian.get(y) || { terpakai: 0, reservasi: 0 };
    const jatah = jatahTahun(status, input.tmtYear, y);
    let bawaan = 0, tambahan = 0, terpakaiBase = 0;
    if (b) {
      bawaan = b.bawaan; tambahan = b.tambahan; terpakaiBase = b.terpakai;
    } else if (status !== 'KONTRAK') {
      const prev = hasil.get(y - 1)!;
      const prev2 = hasil.get(y - 2);
      const duaTahunTidakCuti = !!prev2 && prev.jatah > 0 && prev.terpakai === 0 && prev2.jatah > 0 && prev2.terpakai === 0;
      const batas = duaTahunTidakCuti ? BAWAAN_MAKS_DUA_TAHUN_TIDAK_CUTI : BAWAAN_MAKS_BIASA;
      bawaan = Math.min(Math.max(prev.sisa, 0), batas);
    }
    const terpakai = terpakaiBase + pak.terpakai;
    const sisa = bawaan + jatah + tambahan - terpakai;
    hasil.set(y, {
      tahun: y, bawaan, jatah, tambahan, terpakai, sisa,
      reservasi: pak.reservasi, sisaEfektif: sisa - pak.reservasi, dariBaseline: !!b
    });
  }
  return hasil.get(input.tahun)!;
}

// ------------------------------------------------------------------- Validasi
export interface HasilValidasi { errors: string[]; warnings: string[] }

export function validasiPengajuan(input: {
  jenis: JenisCuti;
  pegawai: { nip?: string; statusPegawai?: string; tmt?: string | null };
  mulai: string;
  selesai: string;
  hitung: HasilHitungHari;
  pengajuanSaya: Pick<PengajuanCuti, 'id' | 'status' | 'tanggalPotong'>[]; // pengajuan lain milik pegawai ini
  baselines: SaldoCutiAwal[];
  pemakaian: Map<number, PemakaianTahun>;
  now?: Date;
}): HasilValidasi {
  const errors: string[] = [];
  const warnings: string[] = [];
  const now = input.now || new Date();
  const { jenis, hitung } = input;

  if (hitung.error) { errors.push(hitung.error); return { errors, warnings }; }
  if (hitung.jumlahHari === 0) {
    errors.push('Rentang tanggal tidak memuat hari kerja (hanya Sabtu, Minggu, atau hari libur).');
    return { errors, warnings };
  }

  const mundur = BATAS_MUNDUR_HARI[jenis] ?? 0;
  if (selisihHari(hariIniISO(now), input.mulai) < -mundur) {
    errors.push(mundur > 0
      ? `Tanggal mulai tidak boleh lebih dari ${mundur} hari yang lalu.`
      : 'Tanggal mulai tidak boleh sebelum hari ini.');
  }

  const aktif = input.pengajuanSaya.filter(p => !['DITOLAK', 'DIBATALKAN', 'DITANGGUHKAN'].includes(p.status));
  const bentrok = aktif.find(p => p.tanggalPotong.some(t => hitung.tanggalPotong.includes(t)));
  if (bentrok) errors.push('Tanggal ini bertabrakan dengan pengajuan cuti Anda yang lain (yang masih diproses atau sudah disetujui).');

  if (jenis === 'TAHUNAN') {
    const mk = layakCutiTahunanMulai(input.pegawai, now);
    if (mk.layakMulai && input.mulai < mk.layakMulai) {
      if (mk.pasti) errors.push(`Cuti tahunan baru bisa diambil mulai ${formatTanggalPanjang(mk.layakMulai)} (setelah 1 tahun masa kerja).`);
      else warnings.push(`${mk.keterangan} Admin SDM akan memeriksa syarat 1 tahun masa kerja.`);
    } else if (!mk.layakMulai && !mk.pasti) {
      warnings.push(`${mk.keterangan} Admin SDM akan memeriksa syarat masa kerja.`);
    }

    // Kebutuhan hari per tahun (cuti yang melewati pergantian tahun)
    const perTahun = new Map<number, number>();
    hitung.tanggalPotong.forEach(t => { const y = parseInt(t.slice(0, 4), 10); perTahun.set(y, (perTahun.get(y) || 0) + 1); });
    const tmtInfo = getEffectiveTmt(input.pegawai, now);
    for (const [y, butuh] of perTahun) {
      const s = hitungSaldoTahun({ tahun: y, statusPegawai: input.pegawai.statusPegawai, tmtYear: tmtInfo ? tmtInfo.year : null, baselines: input.baselines, pemakaian: input.pemakaian });
      if (!s) { errors.push(`Saldo cuti tahun ${y} belum diinput oleh Admin SDM.`); continue; }
      if (butuh > s.sisaEfektif) errors.push(`Saldo cuti tahun ${y} tidak cukup: sisa ${s.sisaEfektif} hari (sudah termasuk pengajuan yang sedang diproses), dibutuhkan ${butuh} hari.`);
      if (y > now.getFullYear()) warnings.push(`Saldo tahun ${y} adalah perkiraan karena tahun ${now.getFullYear()} belum berakhir.`);
    }
  }
  return { errors, warnings };
}

/** Teks "Cuti sebelumnya" untuk formulir: tanggal cuti terakhir yang sudah SELESAI, atau "-". */
export function cutiSebelumnyaText(riwayat: Pick<PengajuanCuti, 'status' | 'tanggalPotong'>[], sebelumTanggal: string): string {
  const selesai = riwayat
    .filter(p => p.status === 'SELESAI' && p.tanggalPotong.length > 0 && [...p.tanggalPotong].sort()[0] < sebelumTanggal)
    .sort((a, b) => [...b.tanggalPotong].sort()[0].localeCompare([...a.tanggalPotong].sort()[0]));
  return selesai.length ? formatTanggalCuti(selesai[0].tanggalPotong) : '-';
}
