/**
 * PENGAJUAN PRODUKSI — data & aturan (Tahap A: T1–T4)
 * Server: migrations/016_pengajuan_produksi_tahap_a.sql
 */
import { supabase } from './supabase';
import { demoAktif, demoUrlBerkas, demoSimpanArsip, bukaAlamatDemo } from './demo';

export type PeranProduksi = 'UM' | 'PRODUSER' | 'VERIFIKATOR' | 'BENDAHARA' | 'OPERATOR_SAKTI' | 'PPK' | 'OPERATOR_PAJAK';
export type PeranTtd = 'PRODUSER' | 'KATIM' | 'UM' | 'PPK' | 'BENDAHARA';
export type StatusProduksi = 'DRAF' | 'DOKUMEN' | 'SIAP_SIMKEU' | 'KEMBALI_T6' | 'VERIFIKASI' | 'CEK_BENDAHARA' | 'INPUT_SAKTI' | 'CEK_PPK' | 'PEMBAYARAN' | 'SELESAI' | 'DIBATALKAN';
export type JenisKatim = 'PROGRAM' | 'BERITA' | 'KMB';

export const LABEL_PERAN: Record<PeranProduksi, string> = {
  UM: 'Unit Manager (UM)', PRODUSER: 'Produser', VERIFIKATOR: 'Verifikator', BENDAHARA: 'Bendahara', OPERATOR_SAKTI: 'Operator SAKTI',
  PPK: 'PPK (Pejabat Pembuat Komitmen)', OPERATOR_PAJAK: 'Operator Pajak'
};
export const LABEL_TTD: Record<PeranTtd, string> = {
  PRODUSER: 'Produser', KATIM: 'Ketua Tim', UM: 'Unit Manager', PPK: 'PPK-Program', BENDAHARA: 'Bendahara'
};
export const URUTAN_TTD: PeranTtd[] = ['PRODUSER', 'KATIM', 'UM', 'PPK', 'BENDAHARA'];
export const LABEL_STATUS: Record<StatusProduksi, string> = {
  DRAF: 'Perencanaan (T1–T2)', DOKUMEN: 'Dokumen & Tanda Tangan (T3)', SIAP_SIMKEU: 'Proses SIMKEU (T4–T6)',
  KEMBALI_T6: 'Dikembalikan ke T6', VERIFIKASI: 'Menunggu Verifikator (T7)', CEK_BENDAHARA: 'Cek Bendahara (T8)',
  INPUT_SAKTI: 'Menunggu Input SAKTI (T9)', CEK_PPK: 'Cek PPK (T10)', PEMBAYARAN: 'Pembayaran (T11)', SELESAI: 'Selesai', DIBATALKAN: 'Dibatalkan'
};
export const WARNA_STATUS: Record<StatusProduksi, string> = {
  DRAF: 'bg-slate-100 text-slate-700 border-slate-300',
  DOKUMEN: 'bg-amber-50 text-amber-800 border-amber-300',
  SIAP_SIMKEU: 'bg-sky-50 text-sky-800 border-sky-300',
  KEMBALI_T6: 'bg-orange-50 text-orange-800 border-orange-300',
  VERIFIKASI: 'bg-violet-50 text-violet-800 border-violet-300',
  CEK_BENDAHARA: 'bg-indigo-50 text-indigo-800 border-indigo-300',
  INPUT_SAKTI: 'bg-teal-50 text-teal-800 border-teal-300',
  CEK_PPK: 'bg-cyan-50 text-cyan-800 border-cyan-300',
  PEMBAYARAN: 'bg-lime-50 text-lime-800 border-lime-300',
  SELESAI: 'bg-emerald-600 text-white border-emerald-700',
  DIBATALKAN: 'bg-rose-50 text-rose-700 border-rose-300'
};
export const JENIS_KATIM: Record<JenisKatim, { label: string; kata: string; jabatan: string; ppk: string }> = {
  PROGRAM: { label: 'Program', kata: 'PROGRAM', jabatan: 'Ketua Tim PP & Penyiaran Program', ppk: 'PPK-Program' },
  BERITA: { label: 'Berita', kata: 'BERITA', jabatan: 'Ketua Tim PP & Penyiaran Berita', ppk: 'PPK-Program Berita' },
  KMB: { label: 'KMB', kata: 'KMB', jabatan: 'Ketua Tim KMB', ppk: 'PPK-KMB' }
};
export const PERAN_PENGISI = ['Pembawa Acara', 'Narasumber', 'Pengisi Acara', 'Bintang Tamu', 'Penyanyi', 'Pemusik'];

export interface Berkas { path: string; nama: string; ukuran: number; tipe: string; dibuat?: string }

// ------------------------------------------------------------------ RAB (Rencana / Realisasi Anggaran Biaya)
export type KelompokRab = 'A' | 'B' | 'C' | 'D';
export interface BarisRab { id: string; kelompok: KelompokRab; kode: string; uraian: string; volume: number; harga: number; baku?: boolean }
export const KELOMPOK_RAB: Record<KelompokRab, { judul: string; kode: string }> = {
  A: { judul: 'PRA PRODUKSI', kode: '521213' },
  B: { judul: 'PRODUKSI', kode: '' },
  C: { judul: 'KEBUTUHAN PRODUKSI', kode: '522151' },
  D: { judul: 'PASCA PRODUKSI', kode: '521213' }
};
const idBaris = () => 'r' + Math.random().toString(36).slice(2, 9);
/** Template baku RAB (tampil walau nilainya kosong / Rp -) */
export function templateRab(): BarisRab[] {
  const b = (kelompok: KelompokRab, uraian: string, kode = ''): BarisRab => ({ id: idBaris(), kelompok, kode, uraian, volume: 0, harga: 0, baku: true });
  return [
    b('A', ''), b('A', ''),
    ...['Penanggung Jawab', 'Produser Eksekutif', 'Produser', 'P D', 'Kameramen', 'Reporter', 'U M', 'Editor', 'Pengemudi'].map(u => b('B', u)),
    b('C', 'Honor Pembawa Acara', '522151'), b('C', 'Honor Narsum', '522151'),
    b('D', 'Pengarah Acara'), b('D', 'Editor')
  ];
}
export const barisRabBaru = (kelompok: KelompokRab): BarisRab => ({ id: idBaris(), kelompok, kode: kelompok === 'C' ? '522151' : '', uraian: '', volume: 1, harga: 0 });
export const jumlahBaris = (b: BarisRab) => Math.round((Number(b.volume) || 0) * (Number(b.harga) || 0));
export const totalRab = (rows: BarisRab[], kelompok?: KelompokRab) => rows.filter(b => !kelompok || b.kelompok === kelompok).reduce((s, b) => s + jumlahBaris(b), 0);
/** Data lama (Tahap A: kelompok A/B, rincian, jumlah) diubah ke bentuk baru */
function rapikanRab(rows: unknown): BarisRab[] {
  if (!Array.isArray(rows)) return [];
  return rows.map((r: Record<string, unknown>) => {
    if ('harga' in r || 'volume' in r) return { id: String(r.id || idBaris()), kelompok: (['A', 'B', 'C', 'D'].includes(String(r.kelompok)) ? r.kelompok : 'B') as KelompokRab, kode: String(r.kode || ''), uraian: String(r.uraian || ''), volume: Number(r.volume) || 0, harga: Number(r.harga) || 0, baku: !!r.baku };
    return { id: idBaris(), kelompok: r.kelompok === 'A' ? 'A' : 'B', kode: String(r.kode || ''), uraian: [r.uraian, r.rincian].filter(Boolean).join(' — '), volume: 1, harga: Number(r.jumlah) || 0 };
  });
}

// ------------------------------------------------------------------ Live / Rekaman, pukul & durasi
export type JenisProduksi = 'LIVE' | 'REKAMAN';
export const PILIHAN_DURASI = [5, 10, 15, 20, 25, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300, 360, 480];
export const PILIHAN_JAM = Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, '0')}.${String((i % 4) * 15).padStart(2, '0')}`);
export const teksDurasi = (m: number) => m >= 60 && m % 60 === 0 ? `${m} Menit (${m / 60} jam)` : `${m} Menit`;
/** Ambil jam mulai & lama (menit) dari teks pukul/durasi yang tersimpan */
export function uraiWaktu(pukul?: string | null, durasi?: string | null): { mulai: string; menit: number } {
  const m = /(\d{1,2})[.:](\d{2})/.exec(pukul || '');
  const mulai = m ? `${m[1].padStart(2, '0')}.${m[2]}` : '';
  const d = /(\d+)/.exec(durasi || '');
  return { mulai, menit: d ? Number(d[1]) : 0 };
}
export function susunPukul(mulai: string, menit: number): string {
  if (!mulai) return '';
  const [h, mm] = mulai.split('.').map(Number);
  if (!menit) return `${mulai} WIB`;
  const akhir = (h * 60 + mm + menit) % (24 * 60);
  return `${mulai}–${String(Math.floor(akhir / 60)).padStart(2, '0')}.${String(akhir % 60).padStart(2, '0')} WIB`;
}
/** Tanggal siaran efektif: Live = tanggal produksi */
export const tanggalSiaranEfektif = (p: Pick<PengajuanProduksi, 'jenisProduksi' | 'tanggalProduksi' | 'tanggalSiaran'>) =>
  p.jenisProduksi === 'LIVE' ? p.tanggalProduksi : (p.tanggalSiaran || []);

// ------------------------------------------------------------------ gelar pendidikan
/** "Drs. Abdur Rahman, S.Si" */
export function namaBergelar(nama?: string | null, depan?: string | null, belakang?: string | null): string {
  const n = (nama || '').trim(); if (!n) return '';
  const d = (depan || '').trim(), b = (belakang || '').trim();
  if ((d && n.startsWith(d)) || (b && n.includes(',' ))) return n; // sudah bergelar
  return `${d ? d + ' ' : ''}${n}${b ? ', ' + b : ''}`;
}

/** 7 langkah di SIMKEU (T5) — dicentang UM, jam tercatat */
export const LANGKAH_SIMKEU: { k: string; label: string }[] = [
  { k: '1', label: 'Input data di SIMKEU' }, { k: '2', label: 'Upload berkas' }, { k: '3', label: 'TTE UM' },
  { k: '4', label: 'TTE Kasubbag' }, { k: '5', label: 'TTE PPK & Bendahara' }, { k: '6', label: 'TTE KPA' },
  { k: '7', label: 'Download hasil SIMKEU' }
];
export interface Pemeriksaan {
  id: string; pengajuanId: string; tahap: 'VERIFIKATOR' | 'BENDAHARA' | 'PPK'; keputusan: 'ACC' | 'TOLAK'; tujuan?: 'T9' | 'T6' | 'T3' | null;
  catatan?: string | null; coretanPath?: string | null; employeeId?: string | null; nama?: string | null; createdAt: string;
}

export interface AksesProduksi {
  id: string; employeeId: string; employeeNama: string; employeeNip: string; peran: PeranProduksi;
  jabatanLabel?: string | null; status: 'AKTIF' | 'TIDAK_AKTIF'; grantedAt: string; grantedBy?: string | null;
}

export interface PengajuanProduksi {
  id: string; nomor: string; status: StatusProduksi;
  umId: string; umNama?: string | null; umNip?: string | null;
  nodinNomor?: string | null; nodinTanggal?: string | null; kodePembeda?: string | null;
  acara: string; jumlahPaket: number; tanggalProduksi: string[];
  durasi?: string | null; pukul?: string | null; lokasiJenis: 'STUDIO' | 'LUAR'; lokasi?: string | null; siaran?: string | null;
  jenisProduksi: JenisProduksi; tanggalSiaran: string[]; rab: BarisRab[];
  kodeMak?: string | null; tanggalSurat?: string | null;
  produserId?: string | null; produserNama?: string | null; produserNip?: string | null;
  jenisKatim?: JenisKatim | null; katimId?: string | null; katimNama?: string | null; katimNip?: string | null; katimJabatan?: string | null;
  ppkId?: string | null; ppkNama?: string | null; ppkNip?: string | null; ppkJabatan?: string | null;
  bendaharaId?: string | null; bendaharaNama?: string | null; bendaharaNip?: string | null;
  berkasT1: Berkas[]; berkasKak: Berkas[]; berkasSpkp: Berkas[]; berkasTreatment: Berkas[]; berkasGeotag: Berkas[]; berkasPajak: Berkas[];
  /** Realisasi anggaran (format sama dengan RAB) */
  biaya: BarisRab[];
  hasilAudio: string; hasilVideo: string; hasilSiaran: string;
  simkeuCeklis: Record<string, string>; berkasScreenshot: Berkas[]; berkasSimkeu: Berkas[]; berkasDukung: Berkas[];
  berkasGabungan?: Berkas | null; dikirimAt?: string | null; pernahVerifikasi?: boolean;
  saktiNomor?: string | null; saktiCatatan?: string | null; saktiOleh?: string | null; saktiAt?: string | null;
  berkasBayar: Berkas[]; bayarCatatan?: string | null; bayarOleh?: string | null; selesaiAt?: string | null;
  arsipUrl?: string | null; arsipAt?: string | null;
  bkuNomor?: string | null; pajakSelesaiAt?: string | null; pajakOleh?: string | null;
  cekBezetting?: import('./bezetting').HasilCek | null;
  alasanBatal?: string | null; createdAt: string; updatedAt: string;
}

export interface PengisiAcara {
  id: string; pengajuanId: string; urutan: number; orangId?: string | null;
  nama: string; peran: string; alamat?: string | null; nik?: string | null; bank?: string | null; noRek?: string | null; npwp?: string | null;
  ktpPath?: string | null; honor: number; pphPersen: number;
  ttd1?: string | null; ttd1At?: string | null; ttd2?: string | null; ttd2At?: string | null;
}

export interface OrangProduksi { id: string; nama: string; alamat?: string | null; nik?: string | null; bank?: string | null; noRek?: string | null; npwp?: string | null; ktpPath?: string | null }
export interface Persetujuan { id: string; pengajuanId: string; peran: PeranTtd; employeeId: string; nama?: string | null; nip?: string | null; ttd: string; cara: 'AKUN' | 'TABLET'; createdAt: string }
export interface RiwayatProduksi { id: string; pengajuanId: string; aksi: string; oleh?: string | null; peran?: string | null; catatan?: string | null; createdAt: string }
export interface RingkasProduksi { peran: PeranProduksi[]; admin: boolean; lihatSemua: boolean; perluSetuju: number; perluPeriksa?: number; terlihat: number }

// ------------------------------------------------------------------ pemetaan
const keCamel = (s: string) => s.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());
const keSnake = (s: string) => s.replace(/[A-Z]/g, c => '_' + c.toLowerCase());
function dariDb<T>(row: Record<string, unknown>): T {
  const o: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) o[keCamel(k)] = v;
  return o as T;
}
// Kolom teks yang WAJIB terisi (NOT NULL) di database: teks kosong tetap dikirim sebagai '' (bukan null)
const TETAP_TEKS = new Set(['acara', 'nama', 'peran', 'hasil_audio', 'hasil_video', 'hasil_siaran', 'employee_nama', 'employee_nip']);
function keDb(obj: Record<string, unknown>): Record<string, unknown> {
  const o: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    const kk = keSnake(k);
    o[kk] = v === '' && !TETAP_TEKS.has(kk) ? null : v;
  }
  return o;
}
const angka = (v: unknown) => (v === null || v === undefined || v === '' ? 0 : Number(v));
const pesanGalat = (e: { message?: string } | null) => (e?.message || 'Terjadi kesalahan.').replace(/^.*?ERROR:\s*/, '');
export const idBaru = (awal: string) => `${awal}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

function rapikanPengajuan(r: Record<string, unknown>): PengajuanProduksi {
  const p = dariDb<PengajuanProduksi>(r);
  p.tanggalProduksi = Array.isArray(p.tanggalProduksi) ? p.tanggalProduksi : [];
  p.berkasT1 = p.berkasT1 || []; p.berkasKak = p.berkasKak || []; p.berkasSpkp = p.berkasSpkp || [];
  p.berkasScreenshot = p.berkasScreenshot || []; p.berkasSimkeu = p.berkasSimkeu || []; p.berkasDukung = p.berkasDukung || [];
  p.simkeuCeklis = p.simkeuCeklis || {}; p.berkasBayar = p.berkasBayar || [];
  p.berkasTreatment = p.berkasTreatment || []; p.berkasGeotag = p.berkasGeotag || []; p.berkasPajak = p.berkasPajak || [];
  p.jenisProduksi = p.jenisProduksi === 'LIVE' ? 'LIVE' : 'REKAMAN';
  p.tanggalSiaran = Array.isArray(p.tanggalSiaran) ? p.tanggalSiaran : [];
  p.rab = rapikanRab(p.rab); p.biaya = rapikanRab(p.biaya);
  p.jumlahPaket = angka(p.jumlahPaket) || 1;
  return p;
}
function rapikanPengisi(r: Record<string, unknown>): PengisiAcara {
  const g = dariDb<PengisiAcara>(r);
  g.honor = angka(g.honor); g.pphPersen = angka(g.pphPersen);
  return g;
}

// ------------------------------------------------------------------ uang & teks
export const rupiah = (n: number) => 'Rp' + Math.round(n || 0).toLocaleString('id-ID');
export const rupiahSurat = (n: number) => 'Rp. ' + Math.round(n || 0).toLocaleString('id-ID');
export const hitungPph = (honor: number, persen: number) => Math.round((honor || 0) * (persen || 0) / 100);
export const diterima = (g: Pick<PengisiAcara, 'honor' | 'pphPersen'>) => (g.honor || 0) - hitungPph(g.honor, g.pphPersen);

const SATUAN = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
function terbilangDasar(n: number): string {
  n = Math.floor(Math.abs(n));
  if (n < 12) return SATUAN[n];
  if (n < 20) return terbilangDasar(n - 10) + ' belas';
  if (n < 100) return terbilangDasar(Math.floor(n / 10)) + ' puluh' + (n % 10 ? ' ' + terbilangDasar(n % 10) : '');
  if (n < 200) return 'seratus' + (n - 100 ? ' ' + terbilangDasar(n - 100) : '');
  if (n < 1000) return terbilangDasar(Math.floor(n / 100)) + ' ratus' + (n % 100 ? ' ' + terbilangDasar(n % 100) : '');
  if (n < 2000) return 'seribu' + (n - 1000 ? ' ' + terbilangDasar(n - 1000) : '');
  if (n < 1e6) return terbilangDasar(Math.floor(n / 1000)) + ' ribu' + (n % 1000 ? ' ' + terbilangDasar(n % 1000) : '');
  if (n < 1e9) return terbilangDasar(Math.floor(n / 1e6)) + ' juta' + (n % 1e6 ? ' ' + terbilangDasar(n % 1e6) : '');
  if (n < 1e12) return terbilangDasar(Math.floor(n / 1e9)) + ' miliar' + (n % 1e9 ? ' ' + terbilangDasar(n % 1e9) : '');
  return terbilangDasar(Math.floor(n / 1e12)) + ' triliun' + (n % 1e12 ? ' ' + terbilangDasar(n % 1e12) : '');
}
/** "Seratus tujuh puluh lima ribu rupiah" */
export function terbilang(n: number): string {
  const t = Math.round(n || 0) === 0 ? 'nol' : terbilangDasar(Math.round(n));
  return t.charAt(0).toUpperCase() + t.slice(1) + ' rupiah';
}

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
export function tglPanjang(iso?: string | null, denganHari = false): string {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(y, m - 1, d);
  return `${denganHari ? HARI[dt.getDay()] + ', ' : ''}${d} ${BULAN[m - 1]} ${y}`;
}
/** "20 dan 21 November 2026" / "20 November 2026" */
export function daftarTanggal(list: string[], denganHari = false): string {
  const t = [...list].filter(Boolean).sort();
  if (t.length === 0) return '-';
  if (t.length === 1) return tglPanjang(t[0], denganHari);
  const bagian = t.map(x => tglPanjang(x, denganHari));
  return bagian.slice(0, -1).join(', ') + ' dan ' + bagian[bagian.length - 1];
}
export const tanggalAkhir = (p: PengajuanProduksi) => [...p.tanggalProduksi].sort().pop() || null;
export const tanggalAwal = (p: PengajuanProduksi) => [...p.tanggalProduksi].sort()[0] || null;

/** Total honor pengisi + biaya tambahan */
/** Total realisasi = jumlah baris Realisasi (format RAB). Honor pengisi dicatat di baris C (akun 522151). */
export function totalRealisasi(p: PengajuanProduksi, _pengisi?: PengisiAcara[]): number {
  return totalRab(barisRealisasi(p));
}
/** Selisih honor pengisi (kuitansi) dengan baris akun 522151 di Realisasi — untuk peringatan */
export function selisihHonor(p: PengajuanProduksi, pengisi: PengisiAcara[]): { honor: number; baris522151: number } {
  return { honor: pengisi.reduce((s, g) => s + (g.honor || 0), 0), baris522151: barisRealisasi(p).filter(b => b.kode.trim() === '522151').reduce((s, b) => s + jumlahBaris(b), 0) };
}

/** Apa saja yang masih kurang sebelum lanjut ke tahap berikutnya */
export function kekuranganT1(p: PengajuanProduksi): string[] {
  const k: string[] = [];
  if (!p.acara?.trim()) k.push('Mata acara');
  if (!p.nodinNomor?.trim()) k.push('Nomor Nota Dinas');
  if (p.tanggalProduksi.length === 0) k.push('Tanggal produksi');
  if (!p.pukul?.trim()) k.push('Pukul');
  if (!p.durasi?.trim()) k.push('Durasi');
  if (p.jenisProduksi !== 'LIVE' && (p.tanggalSiaran || []).length === 0) k.push('Tanggal siaran');
  if (!p.lokasi?.trim()) k.push('Lokasi');
  if (!p.produserId) k.push('Produser');
  if (!p.katimId) k.push('Ketua Tim');
  if (!p.ppkId) k.push('PPK-Program');
  if (!p.bendaharaId) k.push('Bendahara (atur di Kelola Produksi)');
  if (p.berkasT1.length === 0) k.push('Berkas T1 (Disposisi & Nota Dinas)');
  if (totalRab(p.rab) <= 0) k.push('Rencana Anggaran Biaya (isi minimal 1 nilai)');
  if (p.berkasKak.length === 0) k.push('KAK');
  return k;
}

// ------------------------------------------------------------------ akses data
/** Buka link arsip; di mode demo link demo:// dibuka dari browser. */
export function bukaArsip(url: string) { if (!bukaAlamatDemo(url)) window.open(url, '_blank', 'noopener'); }

export const DataProduksi = {
  async ringkasSaya(): Promise<RingkasProduksi | null> {
    const { data, error } = await supabase.rpc('siap_produksi_ringkas_saya');
    if (error) { console.warn('[PRODUKSI] ringkas:', error.message); return null; }
    return data as RingkasProduksi;
  },

  // ---- hak akses peran
  async akses(): Promise<AksesProduksi[]> {
    const { data, error } = await supabase.from('produksi_akses').select('*').order('granted_at', { ascending: false });
    if (error) { console.warn('[PRODUKSI] akses:', error.message); return []; }
    return (data || []).map(r => dariDb<AksesProduksi>(r));
  },
  async beriAkses(a: Omit<AksesProduksi, 'id' | 'status' | 'grantedAt'>, oleh: string) {
    const { error } = await supabase.from('produksi_akses').insert(keDb({ ...a, id: idBaru('PA'), status: 'AKTIF', grantedBy: oleh }));
    return error ? { success: false, message: /uq_produksi_peran_tunggal/.test(error.message) ? 'Peran ini sudah dipegang orang lain. Cabut dulu yang lama.' : /uq_produksi_akses_aktif/.test(error.message) ? 'Pegawai ini sudah memegang peran tersebut.' : pesanGalat(error) } : { success: true, message: 'Hak diberikan.' };
  },
  async cabutAkses(id: string, oleh: string) {
    const { error } = await supabase.from('produksi_akses').update({ status: 'TIDAK_AKTIF', revoked_at: new Date().toISOString(), revoked_by: oleh }).eq('id', id);
    return error ? { success: false, message: pesanGalat(error) } : { success: true, message: 'Hak dicabut.' };
  },

  // ---- pengajuan
  async daftar(): Promise<PengajuanProduksi[]> {
    const { data, error } = await supabase.from('produksi_pengajuan').select('*').order('created_at', { ascending: false });
    if (error) { console.warn('[PRODUKSI] daftar:', error.message); return []; }
    return (data || []).map(rapikanPengajuan);
  },
  async satu(id: string): Promise<PengajuanProduksi | null> {
    const { data, error } = await supabase.from('produksi_pengajuan').select('*').eq('id', id).maybeSingle();
    if (error || !data) return null;
    return rapikanPengajuan(data);
  },
  async buat(p: Partial<PengajuanProduksi>): Promise<{ success: boolean; message: string; data?: PengajuanProduksi }> {
    const id = idBaru('PRD');
    const { data, error } = await supabase.from('produksi_pengajuan').insert(keDb({ ...p, id } as Record<string, unknown>)).select('*').single();
    if (error) return { success: false, message: pesanGalat(error) };
    return { success: true, message: 'Pengajuan dibuat.', data: rapikanPengajuan(data) };
  },
  async simpan(id: string, ubah: Partial<PengajuanProduksi>): Promise<{ success: boolean; message: string; data?: PengajuanProduksi }> {
    const isi = keDb(ubah as Record<string, unknown>);
    delete isi.id; delete isi.nomor; delete isi.created_at; delete isi.updated_at; delete isi.pernah_verifikasi; delete isi.dikirim_at;
    for (const k of ['sakti_nomor', 'sakti_catatan', 'sakti_oleh', 'sakti_at', 'berkas_bayar', 'bayar_catatan', 'bayar_oleh', 'selesai_at', 'arsip_url', 'arsip_at', 'bku_nomor', 'pajak_selesai_at', 'pajak_oleh']) delete isi[k];
    const { data, error } = await supabase.from('produksi_pengajuan').update(isi).eq('id', id).select('*').single();
    if (error) return { success: false, message: pesanGalat(error) };
    return { success: true, message: 'Tersimpan.', data: rapikanPengajuan(data) };
  },

  // ---- pengisi acara
  async pengisiBanyak(ids: string[]): Promise<PengisiAcara[]> {
    if (!ids.length) return [];
    const { data, error } = await supabase.from('produksi_pengisi').select('*').in('pengajuan_id', ids).order('urutan');
    if (error) return [];
    return (data || []).map(rapikanPengisi);
  },
  async pengisi(pengajuanId: string): Promise<PengisiAcara[]> {
    const { data, error } = await supabase.from('produksi_pengisi').select('*').eq('pengajuan_id', pengajuanId).order('urutan');
    if (error) return [];
    return (data || []).map(rapikanPengisi);
  },
  async simpanPengisi(g: PengisiAcara): Promise<{ success: boolean; message: string }> {
    const { error } = await supabase.from('produksi_pengisi').upsert(keDb(g as unknown as Record<string, unknown>));
    return error ? { success: false, message: pesanGalat(error) } : { success: true, message: 'Tersimpan.' };
  },
  async hapusPengisi(id: string) {
    const { error } = await supabase.from('produksi_pengisi').delete().eq('id', id);
    return error ? { success: false, message: pesanGalat(error) } : { success: true, message: 'Dihapus.' };
  },

  // ---- data orang (panggil ulang)
  async cariOrang(kata: string): Promise<OrangProduksi[]> {
    const q = supabase.from('produksi_orang').select('*').order('updated_at', { ascending: false }).limit(8);
    const { data, error } = kata.trim() ? await q.ilike('nama', `%${kata.trim()}%`) : await q;
    if (error) return [];
    return (data || []).map(r => dariDb<OrangProduksi>(r));
  },
  async simpanOrang(o: OrangProduksi, oleh: string) {
    const { error } = await supabase.from('produksi_orang').upsert(keDb({ ...o, dibuatOleh: oleh, updatedAt: new Date().toISOString() } as Record<string, unknown>));
    return error ? { success: false, message: pesanGalat(error) } : { success: true, message: 'Tersimpan.' };
  },

  // ---- persetujuan & riwayat
  async persetujuan(pengajuanId: string): Promise<Persetujuan[]> {
    const { data } = await supabase.from('produksi_persetujuan').select('*').eq('pengajuan_id', pengajuanId);
    return (data || []).map(r => dariDb<Persetujuan>(r));
  },
  async persetujuanUntuk(ids: string[]): Promise<{ pengajuanId: string; peran: PeranTtd }[]> {
    if (ids.length === 0) return [];
    const { data } = await supabase.from('produksi_persetujuan').select('pengajuan_id, peran').in('pengajuan_id', ids);
    return (data || []).map(r => ({ pengajuanId: r.pengajuan_id as string, peran: r.peran as PeranTtd }));
  },
  async setujuAkun(pengajuanId: string, peran: PeranTtd, ttd?: string | null): Promise<{ ok: boolean; pesan?: string }> {
    const { data, error } = await supabase.rpc('siap_produksi_setuju_akun', { p_id: pengajuanId, p_peran: peran, p_ttd: ttd || null });
    if (error) return { ok: false, pesan: pesanGalat(error) };
    return data as { ok: boolean; pesan?: string };
  },
  async setujuTablet(pengajuanId: string, peran: PeranTtd, password: string, ttd: string): Promise<{ ok: boolean; pesan?: string }> {
    const { data, error } = await supabase.rpc('siap_produksi_setuju_tablet', { p_id: pengajuanId, p_peran: peran, p_password: password, p_ttd: ttd });
    if (error) return { ok: false, pesan: pesanGalat(error) };
    return data as { ok: boolean; pesan?: string };
  },
  async batalSetuju(pengajuanId: string, peran: PeranTtd): Promise<{ ok: boolean; pesan?: string }> {
    const { data, error } = await supabase.rpc('siap_produksi_batal_setuju', { p_id: pengajuanId, p_peran: peran });
    if (error) return { ok: false, pesan: pesanGalat(error) };
    return data as { ok: boolean; pesan?: string };
  },
  async pemeriksaan(pengajuanId: string): Promise<Pemeriksaan[]> {
    const { data } = await supabase.from('produksi_pemeriksaan').select('*').eq('pengajuan_id', pengajuanId).order('created_at', { ascending: false });
    return (data || []).map(r => dariDb<Pemeriksaan>(r));
  },
  async sakti(pengajuanId: string, nomor: string, catatan: string): Promise<{ ok: boolean; pesan?: string; status?: string }> {
    const { data, error } = await supabase.rpc('siap_produksi_sakti', { p_id: pengajuanId, p_nomor: nomor, p_catatan: catatan || null });
    if (error) return { ok: false, pesan: pesanGalat(error) };
    return data as { ok: boolean; pesan?: string; status?: string };
  },
  async bayar(pengajuanId: string, berkas: Berkas[], catatan: string, selesai: boolean, bku = ''): Promise<{ ok: boolean; pesan?: string; status?: string }> {
    const { data, error } = await supabase.rpc('siap_produksi_bayar', { p_id: pengajuanId, p_berkas: berkas, p_catatan: catatan || null, p_selesai: selesai, p_bku: bku || null });
    if (error) return { ok: false, pesan: pesanGalat(error) };
    return data as { ok: boolean; pesan?: string; status?: string };
  },
  async pajakSelesai(pengajuanId: string, batal = false): Promise<{ ok: boolean; pesan?: string }> {
    const { data, error } = await supabase.rpc('siap_produksi_pajak_selesai', { p_id: pengajuanId, p_batal: batal });
    if (error) return { ok: false, pesan: pesanGalat(error) };
    return data as { ok: boolean; pesan?: string };
  },
  /** Isi gelar pendidikan pegawai (Admin SDM / pegawai sendiri / UM bila masih kosong) */
  async ubahGelar(employeeId: string, depan: string, belakang: string): Promise<{ ok: boolean; pesan?: string }> {
    const { data, error } = await supabase.rpc('siap_ubah_gelar', { p_employee_id: employeeId, p_depan: depan, p_belakang: belakang });
    if (error) return { ok: false, pesan: pesanGalat(error) };
    return data as { ok: boolean; pesan?: string };
  },
  async setArsip(pengajuanId: string, url: string): Promise<{ ok: boolean; pesan?: string }> {
    const { data, error } = await supabase.rpc('siap_produksi_set_arsip', { p_id: pengajuanId, p_url: url });
    if (error) return { ok: false, pesan: pesanGalat(error) };
    return data as { ok: boolean; pesan?: string };
  },
  async urlArsip(): Promise<string> {
    const { data } = await supabase.from('app_settings').select('value').eq('key', 'PRODUKSI_ARSIP_URL').maybeSingle();
    return ((data as { value?: string } | null)?.value || '').trim();
  },
  async simpanUrlArsip(url: string, oleh: string): Promise<{ ok: boolean; pesan?: string }> {
    const { error } = await supabase.from('app_settings').upsert({ key: 'PRODUKSI_ARSIP_URL', value: url.trim(), updated_at: new Date().toISOString(), updated_by: oleh });
    return error ? { ok: false, pesan: pesanGalat(error) } : { ok: true };
  },
  /** Kirim PDF ke Apps Script arsip. Skrip memeriksa token login ke Supabase sebelum menyimpan. */
  async kirimKeDrive(p: PengajuanProduksi, pdf: Uint8Array, namaFile: string): Promise<{ ok: boolean; pesan?: string; url?: string }> {
    if (demoAktif()) {
      // Demo: PDF arsip disimpan di browser, bukan ke Google Drive
      const url = demoSimpanArsip(namaFile, pdf);
      const s = await this.setArsip(p.id, url);
      return s.ok ? { ok: true, url } : { ok: false, pesan: s.pesan };
    }
    const alamat = await this.urlArsip();
    if (!/^https:\/\/script\.google\.com\//.test(alamat)) return { ok: false, pesan: 'Alamat Apps Script arsip belum diatur oleh Admin Produksi.' };
    const { data: sesi } = await supabase.auth.getSession();
    const token = sesi.session?.access_token;
    if (!token) return { ok: false, pesan: 'Sesi login habis. Silakan login ulang.' };
    let b64 = ''; const pot = 0x8000;
    for (let i = 0; i < pdf.length; i += pot) b64 += String.fromCharCode(...pdf.subarray(i, i + pot));
    b64 = btoa(b64);
    try {
      const res = await fetch(alamat, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ aksi: 'arsip', token, id: p.id, nomor: p.nomor, acara: p.acara, tanggal: (p.tanggalProduksi || [])[0] || '', namaFile, pdf: b64 })
      });
      const j = await res.json() as { ok: boolean; pesan?: string; url?: string };
      if (!j.ok || !j.url) return { ok: false, pesan: j.pesan || 'Apps Script menolak berkas.' };
      const s = await this.setArsip(p.id, j.url);
      return s.ok ? { ok: true, url: j.url } : { ok: false, pesan: s.pesan };
    } catch (e) {
      return { ok: false, pesan: 'Tidak bisa menghubungi Apps Script arsip: ' + (e as Error).message };
    }
  },
  async ujiArsip(alamat: string): Promise<{ ok: boolean; pesan: string }> {
    if (demoAktif()) return { ok: true, pesan: 'Mode demo: arsip disimpan di browser (tidak ke Google Drive).' };
    try {
      const res = await fetch(alamat + (alamat.includes('?') ? '&' : '?') + 'aksi=cek');
      const j = await res.json() as { ok: boolean; pesan?: string; folder?: string };
      return { ok: !!j.ok, pesan: j.ok ? `Tersambung. Folder arsip: ${j.folder || '-'}` : (j.pesan || 'Gagal.') };
    } catch (e) { return { ok: false, pesan: 'Tidak bisa menghubungi: ' + (e as Error).message }; }
  },
  async periksa(pengajuanId: string, keputusan: 'ACC' | 'TOLAK', tujuan: 'T9' | 'T6' | 'T3' | null, catatan: string, coretanPath: string | null): Promise<{ ok: boolean; pesan?: string; status?: string }> {
    const { data, error } = await supabase.rpc('siap_produksi_periksa', { p_id: pengajuanId, p_keputusan: keputusan, p_tujuan: tujuan, p_catatan: catatan || null, p_coretan: coretanPath });
    if (error) return { ok: false, pesan: pesanGalat(error) };
    return data as { ok: boolean; pesan?: string; status?: string };
  },
  async riwayat(pengajuanId: string): Promise<RiwayatProduksi[]> {
    const { data } = await supabase.from('produksi_riwayat').select('*').eq('pengajuan_id', pengajuanId).order('created_at', { ascending: false });
    return (data || []).map(r => dariDb<RiwayatProduksi>(r));
  },
  async catat(pengajuanId: string, aksi: string, oleh: string, peran: string, catatan?: string) {
    await supabase.from('produksi_riwayat').insert({ id: idBaru('PR'), pengajuan_id: pengajuanId, aksi, oleh, peran, catatan: catatan || null });
  },

  // ---- berkas (bucket privat "produksi")
  async unggah(folder: string, file: File | Blob, nama: string): Promise<{ success: boolean; message: string; berkas?: Berkas }> {
    const aman = nama.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(-80);
    const path = `${folder}/${Date.now().toString(36)}_${aman}`;
    const tipe = (file as File).type || 'application/octet-stream';
    const { error } = await supabase.storage.from('produksi').upload(path, file, { contentType: tipe, upsert: false });
    if (error) return { success: false, message: pesanGalat(error) };
    return { success: true, message: 'Terunggah.', berkas: { path, nama, ukuran: file.size, tipe } };
  },
  async hapusBerkas(path: string) { await supabase.storage.from('produksi').remove([path]); },
  async ambilBerkas(path: string): Promise<Uint8Array | null> {
    const { data, error } = await supabase.storage.from('produksi').download(path);
    if (error || !data) return null;
    return new Uint8Array(await data.arrayBuffer());
  },
  async urlBerkas(path: string): Promise<string | null> {
    if (demoAktif()) return demoUrlBerkas('produksi', path);
    const { data } = await supabase.storage.from('produksi').createSignedUrl(path, 600);
    return data?.signedUrl || null;
  },
  async bukaBerkas(path: string) {
    if (demoAktif()) { const u = demoUrlBerkas('produksi', path); if (u) window.open(u, '_blank', 'noopener'); return; }
    const { data } = await supabase.storage.from('produksi').createSignedUrl(path, 600);
    if (data?.signedUrl) window.open(data.signedUrl, '_blank', 'noopener');
  }
};

/** Teks "Siaran" untuk surat: Live = tanggal produksi (Live); Rekaman = tanggal siaran */
export function siaranOtomatis(p: Pick<PengajuanProduksi, 'jenisProduksi' | 'tanggalProduksi' | 'tanggalSiaran'>): string {
  const t = tanggalSiaranEfektif(p);
  return t.length ? daftarTanggal(t, true) + (p.jenisProduksi === 'LIVE' ? ' (Live)' : '') : '';
}
/** Baris yang dipakai sebagai Realisasi: data realisasi, atau salinan RAB bila belum diubah */
export const barisRealisasi = (p: PengajuanProduksi): BarisRab[] => p.biaya.length ? p.biaya : p.rab;

/**
 * Berkas yang sedang berlaku untuk diperiksa / diarsipkan: berkas gabungan terakhir
 * beserta SEMUA coretan pemeriksa sesudahnya (Verifikator → Bendahara → PPK).
 * Coretan tiap tahap ditumpuk di atas coretan tahap sebelumnya, lalu ikut ke arsip.
 * Bila UM mengirim ulang berkas gabungan baru, coretan lama tidak dipakai lagi.
 */
export function berkasTerkini(p: Pick<PengajuanProduksi, 'berkasGabungan' | 'dikirimAt' | 'nomor'>, periksa: Pemeriksaan[]): Berkas | null {
  if (!p.berkasGabungan) return null;
  const batas = p.dikirimAt || p.berkasGabungan.dibuat || '';
  const c = periksa.filter(m => m.coretanPath && (!batas || m.createdAt >= batas)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  return c ? { path: c.coretanPath!, nama: `${p.nomor}_berkas_dengan_coretan.pdf`, ukuran: 0, tipe: 'application/pdf', dibuat: c.createdAt } : p.berkasGabungan;
}
/** Tanggal dari kotak tanggal dianggap lengkap (mencegah tahun setengah diketik, mis. 0202) */
export const tanggalSah = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && Number(v.slice(0, 4)) >= 2020 && Number(v.slice(0, 4)) <= 2100;
