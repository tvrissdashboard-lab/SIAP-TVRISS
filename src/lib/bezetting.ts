import { SIMULASI } from './simulasi';
/**
 * Cek bentrok jadwal Pengajuan Produksi dengan Bezetting Harian (Tahap D).
 *
 * Data diambil dari Apps Script bezetting yang SAMA dengan panel dashboard
 * (<URL>?action=bezetting_data&tgl=..&bln=..&thn=..). Skrip itu hanya MEMBACA
 * spreadsheet bezetting, jadi tidak ada yang berubah di bezetting.
 *
 * Hasilnya hanya PERINGATAN, tidak melarang UM melanjutkan.
 */
import { supabase } from './supabase';
import type { PengajuanProduksi, PengisiAcara } from './produksi';

/** Sama dengan window.BEZ_API_URL di public/dashboard-tvriss/index.html. Bisa diganti di Kelola Produksi. */
export const BEZETTING_URL_BAWAAN = 'https://script.google.com/macros/s/AKfycby-A1rVkKTxfWGz4diBzDPS2ONV-jY-HLp81L-AL6fsUWM1kj9fwHEjq0BH9rQD8ujp/exec';

export interface ProgBezetting { t: string; s: number | null; e: number | null; live?: boolean; stu?: string; crew: [string, string][]; ex?: string; media?: number }
interface HariBezetting { hari: string; tgl: number; progs: ProgBezetting[] }

export interface TemuanStudio { acara: string; jam: string; studio: string }
export interface TemuanOrang { nama: string; sebagai: string; acara: string; peranDiSana: string; jam: string }
export interface HasilTanggal {
  tanggal: string;
  status: 'TIDAK_TERSEDIA' | 'AMAN' | 'PERINGATAN';
  pesan?: string;
  tercantum?: { acara: string; jam: string; studio: string } | null;
  studio: TemuanStudio[];
  orang: TemuanOrang[];
  jumlahAcara?: number;
}
export interface HasilCek { waktu: string; jamDicek: string; hasil: HasilTanggal[] }

// ---------------------------------------------------------------- utilitas
const fmt = (m: number | null) => m == null ? '' : `${String(Math.floor(m / 60)).padStart(2, '0')}.${String(m % 60).padStart(2, '0')}`;
export const jamProg = (p: { s: number | null; e: number | null }) => p.s == null ? 'jam belum tertulis' : p.e != null ? `${fmt(p.s)}–${fmt(p.e)}` : `${fmt(p.s)}`;

const GELAR = new Set(['SSOS', 'SKOM', 'SIKOM', 'SPD', 'SST', 'SE', 'SH', 'ST', 'SSI', 'AMD', 'MM', 'MSI', 'MKOM', 'MPD', 'MT', 'SAB', 'SIP', 'SHUM', 'DRS', 'IR', 'DR', 'HJ', 'H']);
const kata = (s: string) => String(s || '').toUpperCase().replace(/[^A-Z\s]/g, ' ').split(/\s+/).filter(w => w.length >= 2 && !GELAR.has(w));
const STOP_JUDUL = new Set(['DAN', 'DI', 'KE', 'DARI', 'YANG', 'THE', 'TVRI', 'SUMSEL', 'LIVE', 'STUDIO', 'SEGMEN', 'EPS', 'EPISODE']);

/** Nama orang sama? Toleran gelar, huruf besar/kecil, dan nama panggilan (kata pertama). */
export function namaCocok(a: string, b: string): boolean {
  const ka = kata(a), kb = kata(b);
  if (!ka.length || !kb.length) return false;
  const [pendek, panjang] = ka.length <= kb.length ? [ka, kb] : [kb, ka];
  if (pendek.length === 1) return pendek[0].length >= 4 && panjang[0] === pendek[0];
  return pendek.every(w => panjang.includes(w));
}

/** Judul acara mirip? (untuk mengenali produksi ini sendiri di bezetting) */
export function judulMirip(a: string, b: string): boolean {
  const ka = kata(a).filter(w => w.length >= 3 && !STOP_JUDUL.has(w)), kb = kata(b).filter(w => w.length >= 3 && !STOP_JUDUL.has(w));
  if (!ka.length || !kb.length) return false;
  const [pendek, panjang] = ka.length <= kb.length ? [ka, kb] : [kb, ka];
  const sama = pendek.filter(w => panjang.includes(w)).length;
  return sama / pendek.length >= 0.6;
}

/** "09.00–10.00 WIB" / "09:00 s/d 10.30" / "19.00" + durasi "60 Menit" -> menit [mulai, selesai] */
export function rentangJam(pukul?: string | null, durasi?: string | null): [number, number] | null {
  const t = String(pukul || '');
  const r = /(\d{1,2})[.:](\d{2})\s*(?:WIB)?\s*(?:-|–|—|s\/d|sd|sampai)\s*(\d{1,2})[.:](\d{2})/i.exec(t);
  if (r) return [+r[1] * 60 + +r[2], +r[3] * 60 + +r[4]];
  const m = /(\d{1,2})[.:](\d{2})/.exec(t);
  if (!m) return null;
  const mulai = +m[1] * 60 + +m[2];
  const d = String(durasi || '');
  const jam = /(\d+(?:[.,]\d+)?)\s*jam/i.exec(d), menit = /(\d+)\s*(?:menit|mnt|')/i.exec(d);
  const lama = jam ? Math.round(parseFloat(jam[1].replace(',', '.')) * 60) + (menit ? +menit[1] : 0) : menit ? +menit[1] : 60;
  return [mulai, mulai + Math.max(lama, 15)];
}

const kunciStudio = (s: string) => { const u = String(s || '').toUpperCase(); return /BIG/.test(u) ? 'BIG' : /MINI/.test(u) ? 'MINI' : /ATAS/.test(u) ? 'ATAS' : /MASTER|MCR/.test(u) ? 'MCR' : ''; };
export const PILIHAN_STUDIO = ['Big Studio', 'Mini Studio', 'Studio Atas'];

// ---------------------------------------------------------------- data
export async function urlBezetting(): Promise<string> {
  const { data } = await supabase.from('app_settings').select('value').eq('key', 'PRODUKSI_BEZETTING_URL').maybeSingle();
  const v = ((data as { value?: string } | null)?.value || '').trim();
  return v || BEZETTING_URL_BAWAAN;
}

const cache = new Map<string, { at: number; v: { ok: boolean; day?: HariBezetting; error?: string } }>();
export async function ambilHari(url: string, tanggal: string): Promise<{ ok: boolean; day?: HariBezetting; error?: string }> {
  if (SIMULASI) return { ok: false, error: 'Cek bentrok Bezetting tidak tersedia di simulasi' };
  const kunci = url + '|' + tanggal;
  const c = cache.get(kunci);
  if (c && Date.now() - c.at < 5 * 60 * 1000) return c.v;
  const [y, m, d] = tanggal.split('-').map(Number);
  // bukti izin untuk "satpam" Apps Script (lihat apps-script/SATPAM_DASHBOARD.gs)
  let izin = '';
  try { const { data: ss } = await supabase.auth.getSession(); if (ss.session?.access_token) izin = '&siap_token=' + encodeURIComponent(ss.session.access_token); } catch { /* abaikan */ }
  const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}action=bezetting_data&tgl=${d}&bln=${m}&thn=${y}&_=${Date.now()}${izin}`);
  const j = await res.json() as { ok: boolean; day?: HariBezetting; error?: string };
  const v = j.ok && j.day && j.day.tgl !== d ? { ok: false, error: `Kolom tanggal ${d} tidak ditemukan` } : j;
  cache.set(kunci, { at: Date.now(), v });
  return v;
}

// ---------------------------------------------------------------- cek
export function cekSatuHari(tanggal: string, day: HariBezetting, p: PengajuanProduksi, pengisi: PengisiAcara[]): HasilTanggal {
  const rentang = rentangJam(p.pukul, p.durasi);
  const progs = day.progs || [];
  const tercantumP = progs.find(g => judulMirip(g.t, p.acara)) || null;
  const lain = progs.filter(g => g !== tercantumP);
  const tumpang = (g: ProgBezetting) => {
    if (!rentang || g.s == null) return !rentang; // jam tidak diketahui di salah satu sisi -> anggap perlu dicek bila kita tak punya jam
    const ge = g.e ?? g.s + 60;
    return g.s < rentang[1] && rentang[0] < ge;
  };

  // Studio
  const studio: TemuanStudio[] = [];
  if (p.lokasiJenis === 'STUDIO') {
    const kKita = kunciStudio(p.lokasi || '');
    for (const g of lain) {
      if (!g.stu || !tumpang(g)) continue;
      const kDia = kunciStudio(g.stu);
      if (kKita && kDia && kKita !== kDia) continue; // beda studio
      studio.push({ acara: g.t, jam: jamProg(g), studio: g.stu });
    }
  }

  // Orang: produser + pengisi acara (mis. MC/host internal) yang juga bertugas di acara lain pada jam yang sama
  const kita: { nama: string; sebagai: string }[] = [];
  if (p.produserNama) kita.push({ nama: p.produserNama, sebagai: 'Produser' });
  for (const g of pengisi) kita.push({ nama: g.nama, sebagai: g.peran });
  const orang: TemuanOrang[] = [];
  for (const g of lain) {
    if (!tumpang(g)) continue;
    for (const [peranDiSana, daftar] of g.crew || []) {
      for (const n of String(daftar).split(',').map(x => x.trim()).filter(Boolean)) {
        for (const o of kita) if (namaCocok(o.nama, n) && !orang.some(x => x.nama === o.nama && x.acara === g.t)) {
          orang.push({ nama: o.nama, sebagai: o.sebagai, acara: g.t, peranDiSana, jam: jamProg(g) });
        }
      }
    }
  }
  return {
    tanggal, status: studio.length || orang.length ? 'PERINGATAN' : 'AMAN',
    pesan: rentang ? undefined : 'Jam produksi belum diisi (kolom Pukul), jadi semua acara di hari itu ikut dibandingkan.',
    tercantum: tercantumP ? { acara: tercantumP.t, jam: jamProg(tercantumP), studio: tercantumP.stu || '' } : null,
    studio, orang, jumlahAcara: progs.length
  };
}

export async function cekBezetting(p: PengajuanProduksi, pengisi: PengisiAcara[]): Promise<HasilCek> {
  const url = await urlBezetting();
  const rentang = rentangJam(p.pukul, p.durasi);
  const hasil: HasilTanggal[] = [];
  for (const t of [...(p.tanggalProduksi || [])].sort()) {
    try {
      const r = await ambilHari(url, t);
      if (!r.ok || !r.day) {
        const belum = /tidak ditemukan/i.test(r.error || '');
        hasil.push({ tanggal: t, status: 'TIDAK_TERSEDIA', pesan: belum ? 'Bezetting tanggal ini belum dibuat.' : (r.error || 'Data tidak tersedia.'), studio: [], orang: [] });
      } else hasil.push(cekSatuHari(t, r.day, p, pengisi));
    } catch (e) {
      hasil.push({ tanggal: t, status: 'TIDAK_TERSEDIA', pesan: 'Tidak bisa menghubungi bezetting: ' + (e as Error).message, studio: [], orang: [] });
    }
  }
  return { waktu: new Date().toISOString(), jamDicek: rentang ? `${fmt(rentang[0])}–${fmt(rentang[1])}` : '', hasil };
}

export const jumlahPeringatan = (h?: HasilCek | null) => (h?.hasil || []).reduce((s, x) => s + x.studio.length + x.orang.length, 0);
