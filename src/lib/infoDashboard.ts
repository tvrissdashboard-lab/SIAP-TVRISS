/**
 * Data "Info Dashboard": Agenda kegiatan, Prestasi, dan Kode Layar TV.
 * Disimpan di Supabase (tabel info_agenda, info_prestasi, layar_token — lihat SQL 025).
 * Isinya hanya teks (beberapa KB), tidak memakai kuota Storage file.
 */
import { supabase } from './supabase';

export type JenisAgenda = 'EVENT' | 'RUTIN';
export interface Agenda {
  id: string;
  judul: string;
  jenis: JenisAgenda;
  mulai: string;      // ISO timestamptz
  selesai: string;
  tempat: string | null;
  keterangan: string | null;
  dibuatOleh?: string | null;
}

export type JenisPrestasi = 'JUARA' | 'PENGHARGAAN' | 'SERTIFIKAT';
export type TingkatPrestasi = 'INTERNAL' | 'KABUPATEN_KOTA' | 'PROVINSI' | 'REGIONAL' | 'NASIONAL' | 'INTERNASIONAL';
export interface Prestasi {
  id: string;
  judul: string;
  jenis: JenisPrestasi;
  peringkat: string | null;
  pemberi: string | null;
  tingkat: TingkatPrestasi;
  tanggal: string | null;   // YYYY-MM-DD
  penerima: string | null;
  keterangan: string | null;
  unggulan: boolean;
  tampil: boolean;
}

export interface KodeLayar {
  id: string; nama: string; token: string; aktif: boolean;
  createdAt: string; dicabutAt: string | null; terakhirDipakai: string | null;
}

export const LABEL_JENIS_PRESTASI: Record<JenisPrestasi, string> = { JUARA: 'Juara / Piala', PENGHARGAAN: 'Penghargaan / Plakat', SERTIFIKAT: 'Sertifikat / Apresiasi' };
export const LABEL_TINGKAT: Record<TingkatPrestasi, string> = {
  INTERNAL: 'Internal TVRI', KABUPATEN_KOTA: 'Kabupaten/Kota', PROVINSI: 'Provinsi', REGIONAL: 'Regional', NASIONAL: 'Nasional', INTERNASIONAL: 'Internasional',
};

/** Gabung tanggal (YYYY-MM-DD) + jam (HH:MM) WIB menjadi ISO timestamptz */
export const keIso = (tgl: string, jam: string) => `${tgl}T${jam || '00:00'}:00+07:00`;
/** ISO -> { tgl: YYYY-MM-DD, jam: HH:MM } dalam WIB */
export function dariIso(iso: string): { tgl: string; jam: string } {
  const d = new Date(new Date(iso).getTime() + 7 * 3600 * 1000);
  return { tgl: d.toISOString().slice(0, 10), jam: d.toISOString().slice(11, 16) };
}
export const tampilWaktu = (iso: string) =>
  new Date(iso).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const keAgenda = (r: any): Agenda => ({ id: r.id, judul: r.judul, jenis: r.jenis, mulai: r.mulai, selesai: r.selesai, tempat: r.tempat, keterangan: r.keterangan, dibuatOleh: r.dibuat_oleh });
const kePrestasi = (r: any): Prestasi => ({ id: r.id, judul: r.judul, jenis: r.jenis, peringkat: r.peringkat, pemberi: r.pemberi, tingkat: r.tingkat, tanggal: r.tanggal, penerima: r.penerima, keterangan: r.keterangan, unggulan: !!r.unggulan, tampil: r.tampil !== false });
type Hasil = { ok: boolean; pesan?: string };
const gagal = (e: any): Hasil => ({ ok: false, pesan: /relation .* does not exist|schema cache/i.test(e?.message || '') ? 'Tabel belum ada — jalankan SQL 025 di Supabase.' : (e?.message || 'Gagal') });

export const DataInfo = {
  async daftarAgenda(): Promise<Agenda[]> {
    const { data, error } = await supabase.from('info_agenda').select('*').order('mulai', { ascending: true }).limit(500);
    if (error) throw new Error(gagal(error).pesan);
    return (data || []).map(keAgenda);
  },
  async simpanAgenda(a: Omit<Agenda, 'id'> & { id?: string }): Promise<Hasil> {
    const row = { judul: a.judul.trim(), jenis: a.jenis, mulai: a.mulai, selesai: a.selesai, tempat: a.tempat?.trim() || null, keterangan: a.keterangan?.trim() || null };
    const { error } = a.id ? await supabase.from('info_agenda').update(row).eq('id', a.id) : await supabase.from('info_agenda').insert(row);
    return error ? gagal(error) : { ok: true };
  },
  async simpanBanyakAgenda(list: Omit<Agenda, 'id'>[]): Promise<Hasil> {
    if (!list.length) return { ok: false, pesan: 'Belum ada kegiatan yang diisi.' };
    const { error } = await supabase.from('info_agenda').insert(list.map(a => ({ judul: a.judul.trim(), jenis: a.jenis, mulai: a.mulai, selesai: a.selesai, tempat: a.tempat?.trim() || null, keterangan: a.keterangan?.trim() || null })));
    return error ? gagal(error) : { ok: true };
  },
  async hapusAgenda(id: string): Promise<Hasil> {
    const { error } = await supabase.from('info_agenda').delete().eq('id', id);
    return error ? gagal(error) : { ok: true };
  },

  async daftarPrestasi(): Promise<Prestasi[]> {
    const { data, error } = await supabase.from('info_prestasi').select('*').order('tanggal', { ascending: false, nullsFirst: false }).limit(1000);
    if (error) throw new Error(gagal(error).pesan);
    return (data || []).map(kePrestasi);
  },
  async simpanPrestasi(p: Omit<Prestasi, 'id'> & { id?: string }): Promise<Hasil> {
    const row = {
      judul: p.judul.trim(), jenis: p.jenis, peringkat: p.peringkat?.trim() || null, pemberi: p.pemberi?.trim() || null,
      tingkat: p.tingkat, tanggal: p.tanggal || null, penerima: p.penerima?.trim() || null, keterangan: p.keterangan?.trim() || null,
      unggulan: p.unggulan, tampil: p.tampil,
    };
    const { error } = p.id ? await supabase.from('info_prestasi').update(row).eq('id', p.id) : await supabase.from('info_prestasi').insert(row);
    return error ? gagal(error) : { ok: true };
  },
  async ubahPrestasi(id: string, ubah: Partial<Pick<Prestasi, 'unggulan' | 'tampil'>>): Promise<Hasil> {
    const { error } = await supabase.from('info_prestasi').update(ubah).eq('id', id);
    return error ? gagal(error) : { ok: true };
  },
  async hapusPrestasi(id: string): Promise<Hasil> {
    const { error } = await supabase.from('info_prestasi').delete().eq('id', id);
    return error ? gagal(error) : { ok: true };
  },

  async daftarLayar(): Promise<KodeLayar[]> {
    const { data, error } = await supabase.from('layar_token').select('*').order('created_at', { ascending: false });
    if (error) throw new Error(gagal(error).pesan);
    return (data || []).map((r: any) => ({ id: r.id, nama: r.nama, token: r.token, aktif: r.aktif, createdAt: r.created_at, dicabutAt: r.dicabut_at, terakhirDipakai: r.terakhir_dipakai }));
  },
  async buatLayar(nama: string): Promise<Hasil & { token?: string }> {
    const { data, error } = await supabase.rpc('siap_layar_buat', { p_nama: nama });
    if (error) return gagal(error);
    return data?.ok ? { ok: true, token: data.token } : { ok: false, pesan: data?.pesan };
  },
  async cabutLayar(id: string): Promise<Hasil> {
    const { data, error } = await supabase.rpc('siap_layar_cabut', { p_id: id });
    if (error) return gagal(error);
    return data?.ok ? { ok: true } : { ok: false, pesan: data?.pesan || 'Gagal mencabut' };
  },

  /** Data untuk panel dashboard (pegawai login, atau TV dengan kode layar) */
  async infoDashboard(layar?: string | null): Promise<any> {
    const { data, error } = await supabase.rpc('siap_info_dashboard', { p_layar: layar || null });
    if (error) return { ok: false, pesan: gagal(error).pesan };
    return data;
  },
};

/** Alamat untuk TV: membuka SIAP dalam Mode Layar (Beranda dashboard saja, tanpa login) */
export const alamatLayar = (token: string) => `${window.location.origin}${import.meta.env.BASE_URL}?layar=${token}`;

/** Semua tanggal hari Jumat dalam satu bulan (YYYY-MM) */
export function jumatDalamBulan(bulan: string): string[] {
  const [y, m] = bulan.split('-').map(Number);
  const hasil: string[] = [];
  for (let d = 1; d <= 31; d++) {
    const t = new Date(Date.UTC(y, m - 1, d));
    if (t.getUTCMonth() !== m - 1) break;
    if (t.getUTCDay() === 5) hasil.push(t.toISOString().slice(0, 10));
  }
  return hasil;
}
