/**
 * MODE DEMO (khusus Super Admin)
 * ============================================================================
 * Saat demo aktif, SEMUA permintaan data aplikasi ke Supabase (tabel, fungsi RPC,
 * dan berkas Storage) dibelokkan ke "database tiruan" di browser ini. Data demo
 * disimpan di IndexedDB browser, TIDAK pernah dikirim ke Supabase asli, sehingga
 * data dan storage Supabase tetap bersih.
 *
 * Yang tetap memakai jaringan asli:
 *  - /auth (sesi login Super Admin tetap utuh; demo tidak mengubahnya)
 *  - Bezetting (Apps Script, hanya MEMBACA)
 *
 * Dua demo terpisah: CUTI dan PRODUKSI, masing-masing punya data sendiri.
 * Di dalam demo, pengguna bisa "menjadi" siapa saja (persona) tanpa login ulang.
 * ============================================================================
 */

export type JenisDemo = 'CUTI' | 'PRODUKSI';
type Row = Record<string, any>;
interface Berkas { data: Uint8Array; type: string }
interface DemoDb { versi: number; persona: string; nomor: number; tables: Record<string, Row[]>; files: Record<string, Berkas>; arsip: Record<string, Berkas> }
export interface Persona { id: string; nama: string; ket: string; role: string; employeeId: string | null; tab: string }

import { SIMULASI } from './simulasi';
const VERSI = 6;
const PASSWORD_DEMO = 'demo123';

// ---------------------------------------------------------------- state
let aktif: JenisDemo | null = null;
const dbs: Partial<Record<JenisDemo, DemoDb>> = {};
const pendengar = new Set<() => void>();
export const demoAktif = () => aktif !== null;
// Untuk pemeriksaan/uji: lihat isi data demo dari konsol browser (hanya data tiruan)
if (typeof window !== 'undefined') (window as unknown as Record<string, unknown>).__siapDemo = () => (aktif ? dbs[aktif] : null);
export const jenisDemo = () => aktif;
export const onDemoBerubah = (fn: () => void) => { pendengar.add(fn); return () => { pendengar.delete(fn); }; };
const kabari = () => pendengar.forEach(fn => { try { fn(); } catch { /* abaikan */ } });
const db = () => dbs[aktif as JenisDemo] as DemoDb;

// ---------------------------------------------------------------- IndexedDB
const IDB = SIMULASI ? 'siap-simulasi' : 'siap-demo';
function idb(): Promise<IDBDatabase> {
  return new Promise((ok, gagal) => {
    const r = indexedDB.open(IDB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('demo');
    r.onsuccess = () => ok(r.result); r.onerror = () => gagal(r.error);
  });
}
async function idbAmbil(k: string): Promise<DemoDb | undefined> {
  try { const d = await idb(); return await new Promise(ok => { const q = d.transaction('demo').objectStore('demo').get(k); q.onsuccess = () => ok(q.result); q.onerror = () => ok(undefined); }); }
  catch { return undefined; }
}
async function idbSimpan(k: string, v: DemoDb | null) {
  try { const d = await idb(); await new Promise(ok => { const t = d.transaction('demo', 'readwrite'); if (v) t.objectStore('demo').put(v, k); else t.objectStore('demo').delete(k); t.oncomplete = () => ok(null); t.onerror = () => ok(null); }); }
  catch { /* abaikan */ }
}
let tundaSimpan: ReturnType<typeof setTimeout> | null = null;
const simpanNanti = () => {
  if (!aktif) return;
  const j = aktif;
  if (tundaSimpan) clearTimeout(tundaSimpan);
  tundaSimpan = setTimeout(() => { const d = dbs[j]; if (d) idbSimpan(j, d); }, 300);
};

// ---------------------------------------------------------------- data awal
const now = () => new Date().toISOString();
const PEG_CUTI: Row[] = [
  { id: 'DC1', nip: '199001012015011001', nama: 'Budi Santoso', jabatan: 'Teknisi Siaran', gol_pangkat: 'III/b', status_pegawai: 'PNS', unit_kerja: 'TIM TEKNIK', tmt: '2015-01-01', tanggal_lahir: '1990-01-01', no_hp: '081200000001' },
  { id: 'DC2', nip: '199507072023212001', nama: 'Nadia Putri', jabatan: 'Penata Kamera', gol_pangkat: 'IX', status_pegawai: 'PPPK', unit_kerja: 'TIM TEKNIK', tmt: '2023-07-01', tanggal_lahir: '1995-07-07', no_hp: '081200000002' },
  { id: 'DC3', nip: '197805052005011003', nama: 'Hendro Wibowo', jabatan: 'Ketua Tim Teknik', gol_pangkat: 'III/d', status_pegawai: 'PNS', unit_kerja: 'TIM TEKNIK', tmt: '2005-01-01', tanggal_lahir: '1978-05-05', no_hp: '081200000003' },
  { id: 'DC4', nip: '198303032008012004', nama: 'Siti Aminah', jabatan: 'Analis SDM', gol_pangkat: 'III/c', status_pegawai: 'PNS', unit_kerja: 'TIM UMUM & SDM', tmt: '2008-01-01', tanggal_lahir: '1983-03-03', no_hp: '081200000004' },
  { id: 'DC5', nip: '197001011995031005', nama: 'Bambang Hartono', jabatan: 'Kepala Stasiun', gol_pangkat: 'IV/b', status_pegawai: 'PNS', unit_kerja: 'PIMPINAN', tmt: '1995-03-01', tanggal_lahir: '1970-01-01', no_hp: '081200000005' },
  { id: 'DC6', nip: '197504042000031006', nama: 'Rahmat Hidayat', jabatan: 'Kepala Subbagian Tata Usaha', gol_pangkat: 'IV/a', status_pegawai: 'PNS', unit_kerja: 'TIM UMUM & SDM', tmt: '2000-03-01', tanggal_lahir: '1975-04-04', no_hp: '081200000006' }
];
// Nama pendek, dimiripkan dengan pemegang peran sebenarnya (NIP dummy)
const PEG_PRODUKSI: Row[] = [
  { id: 'DP1', nip: '199001012015011011', nama: 'Sandra', jabatan: 'Unit Manager', status_pegawai: 'PNS', unit_kerja: 'UNOR PROGRAM' },
  { id: 'DP2', nip: '198805122014022012', nama: 'Rita', jabatan: 'Produser', status_pegawai: 'PNS', unit_kerja: 'UNOR BERITA' },
  { id: 'DP3', nip: '197503032000031013', nama: 'Eko', jabatan: 'Ketua Tim PP & Penyiaran Berita', status_pegawai: 'PNS', unit_kerja: 'UNOR BERITA' },
  { id: 'DP4', nip: '197706062002121014', nama: 'Ria', jabatan: 'Ketua Tim PP & Penyiaran Program', status_pegawai: 'PNS', unit_kerja: 'UNOR PROGRAM' },
  { id: 'DP5', nip: '198102022006042015', nama: 'Yeni', jabatan: 'Ketua Tim KMB', status_pegawai: 'PNS', unit_kerja: 'UNOR KMB' },
  { id: 'DP10', nip: '199608092020121020', nama: 'Rahman', jabatan: 'Pejabat Pembuat Komitmen', status_pegawai: 'PNS', unit_kerja: 'UNOR KEUANGAN', gelar_belakang: 'S.Si' },
  { id: 'DP7', nip: '199201012019032017', nama: 'Devi', jabatan: 'Verifikator', status_pegawai: 'PNS', unit_kerja: 'UNOR KEUANGAN' },
  { id: 'DP8', nip: '198709032012031018', nama: 'Rengga', jabatan: 'Bendahara Pengeluaran', status_pegawai: 'PNS', unit_kerja: 'UNOR KEUANGAN' },
  { id: 'DP9', nip: '199301012019031019', nama: 'Anjas', jabatan: 'Operator SAKTI', status_pegawai: 'PNS', unit_kerja: 'UNOR KEUANGAN' },
  { id: 'DP12', nip: '199408082020122022', nama: 'Yeni', jabatan: 'Operator Pajak', status_pegawai: 'PNS', unit_kerja: 'UNOR KEUANGAN' },
  { id: 'DP11', nip: '199505052020122021', nama: 'Maya', jabatan: 'Pembawa Acara', status_pegawai: 'PNS', unit_kerja: 'UNOR PROGRAM' }
];

/** Di SIAP Simulasi (link publik) nama orang diganti nama peran */
const NAMA_PERAN: Record<string, string> = {
  DC1: 'Pegawai PNS', DC2: 'Pegawai PPPK', DC3: 'Ketua Tim Teknik', DC4: 'Admin SDM', DC5: 'Kepala Stasiun', DC6: 'Kasubag TU',
  DP1: 'Unit Manager', DP2: 'Produser', DP3: 'Ketua Tim Berita', DP4: 'Ketua Tim Program', DP5: 'Ketua Tim KMB', DP10: 'PPK',
  DP7: 'Verifikator', DP8: 'Bendahara', DP9: 'Operator SAKTI', DP12: 'Operator Pajak', DP11: 'Pembawa Acara',
};
if (SIMULASI) {
  for (const g of [...PEG_CUTI, ...PEG_PRODUKSI]) { if (NAMA_PERAN[g.id as string]) { g.nama = NAMA_PERAN[g.id as string]; delete g.gelar_belakang; } }
}
export const PERSONA: Record<JenisDemo, Persona[]> = {
  CUTI: [
    { id: 'DC1', nama: 'Budi Santoso', ket: 'Pegawai PNS — mengajukan cuti', role: 'PEGAWAI', employeeId: 'DC1', tab: 'pengajuan_cuti' },
    { id: 'DC2', nama: 'Nadia Putri', ket: 'Pegawai PPPK — mengajukan cuti', role: 'PEGAWAI', employeeId: 'DC2', tab: 'pengajuan_cuti' },
    { id: 'DC3', nama: 'Hendro Wibowo', ket: 'Ketua Tim Teknik — menyetujui cuti tim', role: 'PEGAWAI', employeeId: 'DC3', tab: 'persetujuan_cuti' },
    { id: 'DC4', nama: 'Siti Aminah', ket: 'Admin SDM — proses surat, saldo, libur, catat manual', role: 'ADMIN_SDM', employeeId: 'DC4', tab: 'proses_cuti' },
    { id: 'DC5', nama: 'Bambang Hartono', ket: 'Kepala Stasiun — memantau kalender cuti', role: 'PEGAWAI', employeeId: 'DC5', tab: 'kalender_cuti' }
  ],
  PRODUKSI: [
    { id: 'DP1', nama: 'Sandra', ket: 'UM — membuat pengajuan (T1–T6)', role: 'PEGAWAI', employeeId: 'DP1', tab: 'produksi' },
    { id: 'DP2', nama: 'Rita', ket: 'Produser — TTE di T3', role: 'PEGAWAI', employeeId: 'DP2', tab: 'produksi' },
    { id: 'DP3', nama: 'Eko', ket: 'Katim Berita — TTE di T3 (jenis Berita)', role: 'PEGAWAI', employeeId: 'DP3', tab: 'produksi' },
    { id: 'DP4', nama: 'Ria', ket: 'Katim Program — TTE di T3 (jenis Program)', role: 'PEGAWAI', employeeId: 'DP4', tab: 'produksi' },
    { id: 'DP5', nama: 'Yeni', ket: 'Katim KMB — TTE di T3 (jenis KMB)', role: 'PEGAWAI', employeeId: 'DP5', tab: 'produksi' },
    { id: 'DP10', nama: 'Rahman', ket: 'PPK — TTE PPK-Program di T3, cek di T10', role: 'PEGAWAI', employeeId: 'DP10', tab: 'produksi' },
    { id: 'DP7', nama: 'Devi', ket: 'Verifikator — T7 (coret PDF)', role: 'PEGAWAI', employeeId: 'DP7', tab: 'produksi' },
    { id: 'DP8', nama: 'Rengga', ket: 'Bendahara — TTE T3, cek T8, bayar T11', role: 'PEGAWAI', employeeId: 'DP8', tab: 'produksi' },
    { id: 'DP9', nama: 'Anjas', ket: 'Operator SAKTI — input SPBy (T9)', role: 'PEGAWAI', employeeId: 'DP9', tab: 'produksi' },
    { id: 'DP12', nama: 'Yeni', ket: 'Operator Pajak (bukan Yeni KMB) — tandai pajak sudah diproses', role: 'PEGAWAI', employeeId: 'DP12', tab: 'produksi' },
    { id: 'DPADM', nama: 'Admin Produksi', ket: 'Admin Produksi — hak peran, rilis, arsip', role: 'ADMIN_PRODUKSI', employeeId: null, tab: 'produksi_admin' }
  ]
};

if (SIMULASI) {
  for (const j of ['CUTI', 'PRODUKSI'] as JenisDemo[]) for (const p of PERSONA[j]) {
    if (NAMA_PERAN[p.id]) p.nama = NAMA_PERAN[p.id];
    p.ket = p.ket.replace(' (bukan Yeni KMB)', '').replace(/^Katim /, 'Ketua Tim ');
  }
}
function akun(p: Persona): Row {
  const g = [...PEG_CUTI, ...PEG_PRODUKSI].find(x => x.id === p.employeeId);
  return { id: 'DEMO_' + p.id, employee_id: p.employeeId, username: g?.nip || p.id.toLowerCase(), role: p.role, is_first_login: false, must_change_password: false, is_active: true, last_login: now(), created_at: '2026-01-01T00:00:00Z' };
}
function pegawaiRows(list: Row[]): Row[] {
  return list.map(x => ({ email: null, tim_cuti: null, gelar_depan: null, gelar_belakang: null, gol_pangkat: null, tanggal_lahir: null, tmt: null, no_hp: null, aktif: true, deleted_at: null, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', ...x }));
}
const aksesProd = (id: string, emp: string, peran: string): Row => {
  const g = PEG_PRODUKSI.find(x => x.id === emp)!;
  return { id, employee_id: emp, employee_nama: g.nama, employee_nip: g.nip, peran, jabatan_label: null, status: 'AKTIF', granted_at: '2026-12-01T00:00:00Z', granted_by: 'Demo', revoked_at: null, revoked_by: null };
};
const katimRow = (id: string, g: Row, tim: string): Row => ({ id, employee_id: g.id, employee_nama: g.nama, employee_nip: g.nip, employee_jabatan: g.jabatan, tim, jenis: 'DEFINITIF', status: 'AKTIF', granted_at: '2026-01-01T00:00:00Z', granted_by: 'Demo', revoked_at: null, revoked_by: null });

function dataAwal(j: JenisDemo): DemoDb {
  const tahun = new Date().getFullYear();
  const base = {
    app_settings: [
      { key: 'CUTI_RILIS_PEGAWAI', value: '2026-01-01' }, { key: 'PRODUKSI_RILIS', value: '2026-01-01' },
      { key: 'PRODUKSI_ARSIP_URL', value: 'demo://arsip' }, { key: 'PRODUKSI_BEZETTING_URL', value: '' }
    ],
    audit_logs: [], approval_history: [], pengajuan_pelatihan: [], sertifikat_pelatihan: [], tanda_tangan_pegawai: [], kasubag_access: []
  } as Record<string, Row[]>;
  if (j === 'CUTI') {
    const k = PEG_CUTI.find(x => x.id === 'DC3')!;
    const ks = PEG_CUTI.find(x => x.id === 'DC5')!;
    return {
      versi: VERSI, persona: 'DC1', nomor: 0, files: {}, arsip: {},
      tables: {
        ...base,
        pegawai: pegawaiRows(PEG_CUTI),
        users_account: PERSONA.CUTI.map(akun),
        katim_access: [katimRow('DK1', k, 'TIM TEKNIK')],
        kepala_stasiun_access: [{ id: 'DKS1', employee_id: ks.id, employee_nama: ks.nama, employee_nip: ks.nip, employee_jabatan: ks.jabatan, jenis: 'DEFINITIF', status: 'AKTIF', granted_at: '2026-01-01T00:00:00Z', granted_by: 'Demo' }],
        kasubag_access: [katimRow('DKB1', PEG_CUTI.find(x => x.id === 'DC6')!, '')].map(r => ({ ...r, tim: undefined })),
        pengajuan_cuti: [], cuti_riwayat: [], saldo_cuti_log: [],
        saldo_cuti_awal: PEG_CUTI.flatMap(g => [tahun - 1, tahun, tahun + 1].map(t => ({ employee_id: g.id, tahun: t, bawaan: t === tahun ? 6 : 0, terpakai: 0, tambahan: 0, updated_at: now(), updated_by: 'Demo' }))),
        libur_nasional: [
          { tanggal: `${tahun}-12-25`, keterangan: 'Hari Raya Natal', jenis: 'LIBUR' }, { tanggal: `${tahun}-12-26`, keterangan: 'Cuti Bersama Natal', jenis: 'CUTI_BERSAMA' },
          { tanggal: `${tahun + 1}-01-01`, keterangan: 'Tahun Baru Masehi', jenis: 'LIBUR' }
        ]
      }
    };
  }
  return {
    versi: VERSI, persona: 'DP1', nomor: 0, files: {}, arsip: {},
    tables: {
      ...base,
      pegawai: pegawaiRows(PEG_PRODUKSI),
      users_account: PERSONA.PRODUKSI.map(akun),
      katim_access: [katimRow('DK1', PEG_PRODUKSI[2], 'TIM PP & PENYIARAN BERITA'), katimRow('DK2', PEG_PRODUKSI[3], 'TIM PP & PENYIARAN PROGRAM'), katimRow('DK3', PEG_PRODUKSI[4], 'TIM KMB')],
      kepala_stasiun_access: [],
      produksi_akses: [aksesProd('DA1', 'DP1', 'UM'), aksesProd('DA2', 'DP7', 'VERIFIKATOR'), aksesProd('DA3', 'DP8', 'BENDAHARA'), aksesProd('DA4', 'DP9', 'OPERATOR_SAKTI'), aksesProd('DA5', 'DP10', 'PPK'),
        aksesProd('DA6', 'DP2', 'PRODUSER'), aksesProd('DA8', 'DP12', 'OPERATOR_PAJAK')],
      produksi_pengajuan: [], produksi_pengisi: [], produksi_orang: [], produksi_persetujuan: [], produksi_riwayat: [], produksi_pemeriksaan: []
    }
  };
}

// ---------------------------------------------------------------- API publik
export async function mulaiDemo(j: JenisDemo) {
  if (!dbs[j]) {
    const simpan = await idbAmbil(j);
    dbs[j] = simpan && simpan.versi === VERSI ? simpan : dataAwal(j);
  }
  aktif = j; kabari();
}
export function keluarDemo() { if (tundaSimpan && aktif) { const d = dbs[aktif]; if (d) idbSimpan(aktif, d); } aktif = null; kabari(); }
export async function resetDemo(j: JenisDemo) { dbs[j] = dataAwal(j); await idbSimpan(j, dbs[j]!); if (aktif === j) kabari(); }
export const personaDemo = (): Persona | null => aktif ? (PERSONA[aktif].find(p => p.id === db().persona) || PERSONA[aktif][0]) : null;
export function pilihPersona(id: string) { if (!aktif) return; db().persona = id; simpanNanti(); kabari(); }
export const PASSWORD_TTE_DEMO = PASSWORD_DEMO;

/** Link untuk membuka berkas demo (blob:) */
export function demoUrlBerkas(bucket: string, path: string): string | null {
  if (!aktif) return null;
  const f = db().files[bucket + '/' + path] || (bucket === 'arsip' ? db().arsip[path] : undefined);
  if (!f) return null;
  return URL.createObjectURL(new Blob([f.data as BlobPart], { type: f.type || 'application/octet-stream' }));
}
/** Pengganti Apps Script arsip saat demo: simpan PDF di browser, kembalikan alamat demo:// */
export function demoSimpanArsip(nama: string, pdf: Uint8Array): string {
  db().arsip[nama] = { data: pdf, type: 'application/pdf' }; simpanNanti();
  return 'demo://arsip/' + encodeURIComponent(nama);
}
export function bukaAlamatDemo(url: string): boolean {
  if (!url.startsWith('demo://arsip/')) return false;
  const u = demoUrlBerkas('arsip', decodeURIComponent(url.slice('demo://arsip/'.length)));
  if (u) window.open(u, '_blank', 'noopener');
  return true;
}

// ---------------------------------------------------------------- emulator PostgREST
const jawab = (status: number, body?: unknown, headers: Record<string, string> = {}) =>
  new Response(body === undefined || status === 204 ? null : (body instanceof Uint8Array ? (body as BlobPart) : JSON.stringify(body)),
    { status, headers: { 'content-type': body instanceof Uint8Array ? (headers['content-type'] || 'application/octet-stream') : 'application/json', ...headers } });
const galat = (status: number, message: string, code = 'DEMO') => jawab(status, { message, code, details: null, hint: null });

const PK: Record<string, string[]> = { tanda_tangan_pegawai: ['employee_id'], app_settings: ['key'], libur_nasional: ['tanggal'], saldo_cuti_awal: ['employee_id', 'tahun'], produksi_nomor: ['bulan'] };
const NOT_NULL: Record<string, string[]> = { produksi_pengajuan: ['acara'], produksi_pengisi: ['nama', 'peran'], produksi_orang: ['nama'] };

function bandingkan(x: unknown, op: string, v: string): boolean {
  if (op === 'is') return v === 'null' ? x === null || x === undefined : String(x) === v;
  if (op === 'in') return v.replace(/^\(|\)$/g, '').split(',').map(s => s.trim().replace(/^"|"$/g, '')).includes(String(x));
  if (op === 'like' || op === 'ilike') {
    const rx = new RegExp('^' + v.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/[*%]/g, '.*') + '$', op === 'ilike' ? 'i' : '');
    return rx.test(String(x ?? ''));
  }
  if (x === null || x === undefined) return op === 'neq';
  const xs = String(x), num = !isNaN(Number(xs)) && !isNaN(Number(v)) && xs.trim() !== '' && v.trim() !== '';
  const a: number | string = num ? Number(xs) : xs, b: number | string = num ? Number(v) : v;
  switch (op) {
    case 'eq': return a === b; case 'neq': return a !== b;
    case 'gt': return a > b; case 'gte': return a >= b; case 'lt': return a < b; case 'lte': return a <= b;
    case 'cs': try { const arr = JSON.parse(v.replace(/^\{/, '[').replace(/\}$/, ']')); return Array.isArray(x) && arr.every((e: unknown) => (x as unknown[]).includes(e)); } catch { return false; }
  }
  return true;
}
function cocok(row: Row, q: URLSearchParams): boolean {
  for (const [k, raw] of q.entries()) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(k)) continue;
    let v = raw, neg = false;
    if (v.startsWith('not.')) { neg = true; v = v.slice(4); }
    const i = v.indexOf('.'); const op = v.slice(0, i), val = decodeURIComponent(v.slice(i + 1));
    const hasil = bandingkan(row[k], op, val);
    if (neg ? hasil : !hasil) return false;
  }
  return true;
}
function urutkan(rows: Row[], order: string | null): Row[] {
  if (!order) return rows;
  const kunci = order.split(',').map(s => { const [c, arah] = s.split('.'); return { c, desc: arah === 'desc' }; });
  return [...rows].sort((a, b) => {
    for (const { c, desc } of kunci) {
      const x = a[c], y = b[c];
      if (x === y) continue;
      if (x === null || x === undefined) return 1;
      if (y === null || y === undefined) return -1;
      const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
      if (r) return desc ? -r : r;
    }
    return 0;
  });
}

// ---- aturan bisnis yang di server asli dijalankan oleh trigger/fungsi SQL
const me = () => personaDemo()?.employeeId || null;
const peranProd = () => (db().tables.produksi_akses || []).filter(a => a.status === 'AKTIF' && a.employee_id === me()).map(a => a.peran as string);
const namaSaya = () => (db().tables.pegawai || []).find(g => g.id === me())?.nama || 'Admin Produksi';
const pejabat = (p: Row, r: string) => ({ PRODUSER: p.produser_id, KATIM: p.katim_id, UM: p.um_id, PPK: p.ppk_id, BENDAHARA: p.bendahara_id } as Row)[r];
const catatRiwayat = (pid: string, aksi: string, peran: string, catatan: string, oleh = namaSaya()) =>
  db().tables.produksi_riwayat.push({ id: 'PR_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), pengajuan_id: pid, aksi, oleh, peran, catatan, created_at: now() });

function jagaProduksi(lama: Row, baru: Row): string | null {
  if (baru.status === lama.status) return null;
  if (baru.status === 'SIAP_SIMKEU' && lama.status === 'DOKUMEN') {
    const kurang = ['PRODUSER', 'KATIM', 'UM', 'PPK', 'BENDAHARA'].filter(r => !db().tables.produksi_persetujuan.find(s => s.pengajuan_id === lama.id && s.peran === r));
    if (kurang.length) return 'Tanda tangan pejabat belum lengkap: ' + kurang.join(', ');
    if (!(baru.berkas_geotag || []).length) return 'Foto dokumentasi kegiatan (geotag) wajib diunggah di Laporan Hasil.';
  }
  if (baru.status === 'VERIFIKASI') {
    if (Object.keys(baru.simkeu_ceklis || {}).length < 7) return 'Ceklis SIMKEU belum lengkap (7 langkah).';
    if (!(baru.berkas_screenshot || []).length) return 'Screenshot SIMKEU wajib diunggah.';
    if (!(baru.berkas_simkeu || []).length) return 'File hasil SIMKEU wajib diunggah.';
    if (!baru.berkas_gabungan) return 'Berkas gabungan belum dibuat.';
    baru.pernah_verifikasi = true; baru.dikirim_at = now();
  }
  if (baru.status === 'DIBATALKAN' && !String(baru.alasan_batal || '').trim()) return 'Alasan pembatalan wajib diisi.';
  if (['CEK_PPK', 'PEMBAYARAN', 'SELESAI', 'CEK_BENDAHARA', 'INPUT_SAKTI'].includes(baru.status)) return 'Status ini hanya bisa diubah lewat tombol di SIAP.';
  return null;
}

function bawaanBaris(tbl: string, r: Row): Row {
  const t = now();
  const x: Row = { created_at: t, updated_at: t, ...r };
  if (tbl === 'produksi_pengajuan') {
    const bln = t.slice(0, 7).replace('-', '');
    db().nomor += 1;
    Object.assign(x, {
      nomor: `PRD-${bln}-${String(db().nomor).padStart(4, '0')}`, status: 'DRAF', acara: x.acara ?? '', jumlah_paket: x.jumlah_paket ?? 1,
      tanggal_produksi: x.tanggal_produksi ?? [], lokasi_jenis: x.lokasi_jenis ?? 'STUDIO', berkas_t1: x.berkas_t1 ?? [], berkas_kak: x.berkas_kak ?? [],
      berkas_spkp: x.berkas_spkp ?? [], biaya: x.biaya ?? [], hasil_audio: x.hasil_audio ?? 'BAIK', hasil_video: x.hasil_video ?? 'BAIK',
      hasil_siaran: x.hasil_siaran ?? 'LAYAK', simkeu_ceklis: x.simkeu_ceklis ?? {}, berkas_screenshot: [], berkas_simkeu: [], berkas_dukung: [],
      berkas_gabungan: null, berkas_bayar: [], pernah_verifikasi: false,
      jenis_produksi: x.jenis_produksi ?? 'REKAMAN', tanggal_siaran: x.tanggal_siaran ?? [], rab: x.rab ?? [], berkas_treatment: [], berkas_geotag: [], berkas_pajak: [],
      bku_nomor: null, pajak_selesai_at: null, pajak_oleh: null
    });
  }
  if (tbl === 'produksi_akses') Object.assign(x, { status: x.status ?? 'AKTIF', granted_at: x.granted_at ?? t });
  if (tbl === 'produksi_pengisi') Object.assign(x, { peran: x.peran ?? 'Narasumber', honor: x.honor ?? 0, pph_persen: x.pph_persen ?? 0 });
  return x;
}

function tabel(method: string, tbl: string, q: URLSearchParams, headers: Headers, body: unknown): Response {
  const T = db().tables;
  if (!T[tbl]) T[tbl] = [];
  const obj = (headers.get('accept') || '').includes('pgrst.object');
  const prefer = headers.get('prefer') || '';
  const balas = (rows: Row[], status = 200) => {
    if (method !== 'GET' && !prefer.includes('return=representation')) return jawab(status === 200 ? 204 : status);
    if (obj) return rows.length === 1 ? jawab(200, rows[0]) : galat(406, 'JSON object requested, multiple (or no) rows returned', 'PGRST116');
    return jawab(status, rows);
  };
  if (method === 'GET' || method === 'HEAD') {
    // akun yang sedang login = persona aktif
    if (tbl === 'users_account' && q.has('auth_user_id')) {
      const p = personaDemo(); const r = T.users_account.find(u => u.id === 'DEMO_' + p?.id);
      return obj ? (r ? jawab(200, r) : galat(406, 'no rows', 'PGRST116')) : jawab(200, r ? [r] : []);
    }
    let rows = T[tbl].filter(r => cocok(r, q));
    rows = urutkan(rows, q.get('order'));
    const off = Number(q.get('offset') || 0), lim = q.get('limit');
    rows = rows.slice(off, lim ? off + Number(lim) : undefined);
    return obj ? (rows.length === 1 ? jawab(200, rows[0]) : galat(406, 'no rows', 'PGRST116')) : jawab(200, rows);
  }
  if (method === 'POST') {
    const masuk = ([] as Row[]).concat((body as Row | Row[]) || []);
    const upsert = prefer.includes('resolution=merge-duplicates') || prefer.includes('resolution=ignore-duplicates');
    const pk = (q.get('on_conflict') || '').split(',').filter(Boolean);
    const kunci = pk.length ? pk : (PK[tbl] || ['id']);
    const hasil: Row[] = [];
    for (const r of masuk) {
      for (const k of NOT_NULL[tbl] || []) if (k in r && (r[k] === null || r[k] === undefined)) return galat(400, `null value in column "${k}" of relation "${tbl}" violates not-null constraint`, '23502');
      const i = T[tbl].findIndex(x => kunci.every(k => String(x[k]) === String(r[k])));
      if (i >= 0) {
        if (!upsert) return galat(409, `duplicate key value violates unique constraint "${tbl}_pkey"`, '23505');
        T[tbl][i] = { ...T[tbl][i], ...r, updated_at: now() }; hasil.push(T[tbl][i]);
      } else {
        if (tbl === 'produksi_akses' && !['UM', 'PRODUSER'].includes(r.peran) && T[tbl].some(a => a.status === 'AKTIF' && a.peran === r.peran)) return galat(409, `Peran ${r.peran} sudah dipegang orang lain. Cabut dulu.`, '23505');
        const baru = bawaanBaris(tbl, r); T[tbl].push(baru); hasil.push(baru);
      }
    }
    simpanNanti();
    return balas(hasil, 201);
  }
  if (method === 'PATCH') {
    const rows = T[tbl].filter(r => cocok(r, q));
    const ubah = (body as Row) || {};
    for (const k of NOT_NULL[tbl] || []) if (k in ubah && (ubah[k] === null || ubah[k] === undefined)) return galat(400, `null value in column "${k}" violates not-null constraint`, '23502');
    for (const r of rows) {
      const baru = { ...r, ...ubah, updated_at: now() };
      if (tbl === 'produksi_pengajuan') { const e = jagaProduksi(r, baru); if (e) return galat(400, e, 'P0001'); }
      Object.assign(r, baru);
    }
    simpanNanti();
    return balas(rows);
  }
  if (method === 'DELETE') {
    const hapus = T[tbl].filter(r => cocok(r, q));
    T[tbl] = T[tbl].filter(r => !hapus.includes(r));
    simpanNanti();
    return balas(hapus);
  }
  return galat(405, 'Metode tidak didukung di demo');
}

// ---------------------------------------------------------------- fungsi (RPC)
function rpc(nama: string, b: Row): Response {
  const T = db().tables;
  const p = b.p_id ? (T.produksi_pengajuan || []).find(x => x.id === b.p_id) : undefined;
  const ok = (x: Row = {}) => jawab(200, { ok: true, ...x });
  const tolak = (pesan: string) => jawab(200, { ok: false, pesan });
  const simpanSetuju = (pp: Row, peran: string, emp: string, ttd: string, cara: string) => {
    T.produksi_persetujuan = T.produksi_persetujuan.filter(s => !(s.pengajuan_id === pp.id && s.peran === peran));
    const g = T.pegawai.find(x => x.id === emp);
    T.produksi_persetujuan.push({ id: `PS_${pp.id}_${peran}`, pengajuan_id: pp.id, peran, employee_id: emp, nama: g?.nama, nip: g?.nip, ttd, cara, created_at: now() });
    catatRiwayat(pp.id, 'DISETUJUI', peran, cara === 'TABLET' ? 'TTE di perangkat UM' : 'TTE dari akun sendiri', g?.nama);
  };
  let hasil: Response;
  switch (nama) {
    case 'siap_produksi_ringkas_saya': {
      const persona = personaDemo(); const admin = persona?.role === 'ADMIN_PRODUKSI'; const peran = peranProd(); const m = me();
      const lihatSemua = admin || peran.some(r => ['PPK', 'BENDAHARA'].includes(r));
      const terlihat = (T.produksi_pengajuan || []).filter(x => lihatSemua || [x.um_id, x.produser_id, x.katim_id, x.ppk_id, x.bendahara_id].includes(m)
        || (x.pernah_verifikasi && peran.includes('VERIFIKATOR')) || (['INPUT_SAKTI', 'CEK_PPK', 'PEMBAYARAN', 'SELESAI'].includes(x.status) && peran.includes('OPERATOR_SAKTI'))
        || (x.status === 'SELESAI' && (x.berkas_pajak || []).length > 0 && peran.includes('OPERATOR_PAJAK'))).length;
      let perlu = 0;
      for (const x of T.produksi_pengajuan || []) if (x.status === 'DOKUMEN') for (const r of ['PRODUSER', 'KATIM', 'UM', 'PPK', 'BENDAHARA']) if (m && pejabat(x, r) === m && !T.produksi_persetujuan.find(s => s.pengajuan_id === x.id && s.peran === r)) perlu++;
      const perluPeriksa = (T.produksi_pengajuan || []).filter(x => (x.status === 'VERIFIKASI' && peran.includes('VERIFIKATOR')) || (['CEK_BENDAHARA', 'PEMBAYARAN'].includes(x.status) && peran.includes('BENDAHARA'))
        || (x.status === 'INPUT_SAKTI' && peran.includes('OPERATOR_SAKTI')) || (x.status === 'CEK_PPK' && peran.includes('PPK'))
        || (x.status === 'SELESAI' && !x.pajak_selesai_at && (x.berkas_pajak || []).length > 0 && peran.includes('OPERATOR_PAJAK'))).length;
      return jawab(200, { peran, admin, lihatSemua, perluSetuju: perlu, perluPeriksa, terlihat });
    }
    case 'siap_produksi_setuju_akun': {
      if (!p || p.status !== 'DOKUMEN') return tolak('Pengajuan tidak sedang di tahap tanda tangan.');
      if (pejabat(p, b.p_peran) !== me()) return tolak('Anda bukan pejabat untuk peran ini di pengajuan tersebut.');
      let ttd = b.p_ttd as string | null; const ada = T.tanda_tangan_pegawai.find(t => t.employee_id === me());
      if (!ttd) { if (!ada) return tolak('BELUM_ADA_TTD'); ttd = ada.data_url; }
      else if (!ada) T.tanda_tangan_pegawai.push({ employee_id: me(), data_url: ttd, updated_at: now() });
      simpanSetuju(p, b.p_peran, me()!, ttd!, 'AKUN'); hasil = ok(); break;
    }
    case 'siap_produksi_setuju_tablet': {
      if (!p || p.status !== 'DOKUMEN') return tolak('Pengajuan tidak sedang di tahap tanda tangan.');
      const emp = pejabat(p, b.p_peran); const g = T.pegawai.find(x => x.id === emp);
      if (!emp) return tolak('Pejabat untuk peran ini belum diisi.');
      if (b.p_password !== PASSWORD_DEMO) return tolak(`Password ${g?.nama || ''} salah. (Di demo, password semua orang: ${PASSWORD_DEMO})`);
      simpanSetuju(p, b.p_peran, emp, b.p_ttd, 'TABLET'); hasil = ok(); break;
    }
    case 'siap_produksi_batal_setuju': {
      T.produksi_persetujuan = T.produksi_persetujuan.filter(s => !(s.pengajuan_id === b.p_id && s.peran === b.p_peran));
      if (p) catatRiwayat(p.id, 'PERSETUJUAN_DIBATALKAN', b.p_peran, ''); hasil = ok(); break;
    }
    case 'siap_produksi_periksa': {
      if (!p) return tolak('Pengajuan tidak ditemukan.');
      const peran = peranProd();
      const tahap = p.status === 'VERIFIKASI' && peran.includes('VERIFIKATOR') ? 'VERIFIKATOR' : p.status === 'CEK_BENDAHARA' && peran.includes('BENDAHARA') ? 'BENDAHARA' : p.status === 'CEK_PPK' && peran.includes('PPK') ? 'PPK' : null;
      if (!tahap) return tolak('Berkas ini tidak sedang menunggu pemeriksaan Anda.');
      if (b.p_keputusan === 'TOLAK' && (!['T6', 'T3', 'T9'].includes(b.p_tujuan) || (b.p_tujuan === 'T9' && tahap !== 'PPK'))) return tolak('Pilih tujuan pengembalian yang sah.');
      if (b.p_coretan && !String(b.p_coretan).startsWith(`p/${p.id}/coretan/`)) return tolak('Lokasi berkas coretan tidak sah.');
      if (b.p_keputusan === 'ACC') p.status = tahap === 'VERIFIKATOR' ? 'CEK_BENDAHARA' : tahap === 'BENDAHARA' ? 'INPUT_SAKTI' : 'PEMBAYARAN';
      else if (b.p_tujuan === 'T9') Object.assign(p, { status: 'INPUT_SAKTI', sakti_nomor: null, sakti_catatan: null, sakti_oleh: null, sakti_at: null });
      else if (b.p_tujuan === 'T6') Object.assign(p, { status: 'KEMBALI_T6' }, tahap === 'PPK' ? { sakti_nomor: null, sakti_oleh: null, sakti_at: null } : {});
      else Object.assign(p, { status: 'DOKUMEN', simkeu_ceklis: {}, berkas_gabungan: null, sakti_nomor: null, sakti_oleh: null, sakti_at: null });
      p.updated_at = now();
      T.produksi_pemeriksaan.unshift({ id: 'PM_' + Date.now().toString(36), pengajuan_id: p.id, tahap, keputusan: b.p_keputusan, tujuan: b.p_keputusan === 'TOLAK' ? b.p_tujuan : null, catatan: b.p_catatan || null, coretan_path: b.p_coretan || null, employee_id: me(), nama: namaSaya(), created_at: now() });
      catatRiwayat(p.id, b.p_keputusan === 'ACC' ? 'DIPERIKSA_ACC' : 'DIPERIKSA_TOLAK', tahap, (b.p_keputusan === 'ACC' ? 'Lolos pemeriksaan' : 'Dikembalikan ke ' + b.p_tujuan) + (b.p_catatan ? ' — ' + b.p_catatan : ''));
      hasil = ok({ status: p.status }); break;
    }
    case 'siap_produksi_sakti': {
      if (!p) return tolak('Pengajuan tidak ditemukan.');
      if (!peranProd().includes('OPERATOR_SAKTI') && personaDemo()?.role !== 'ADMIN_PRODUKSI') return tolak('Hanya Operator SAKTI yang bisa mengisi data SAKTI.');
      if (p.status !== 'INPUT_SAKTI') return tolak('Pengajuan tidak sedang menunggu Input SAKTI.');
      if (!String(b.p_nomor || '').trim()) return tolak('Nomor pembayaran / nomor upload SAKTI wajib diisi.');
      Object.assign(p, { status: 'CEK_PPK', sakti_nomor: String(b.p_nomor).trim(), sakti_catatan: b.p_catatan || null, sakti_oleh: namaSaya(), sakti_at: now(), updated_at: now() });
      catatRiwayat(p.id, 'INPUT_SAKTI', 'OPERATOR_SAKTI', 'Nomor SAKTI: ' + p.sakti_nomor); hasil = ok({ status: 'CEK_PPK' }); break;
    }
    case 'siap_produksi_bayar': {
      if (!p || p.status !== 'PEMBAYARAN' || !(peranProd().includes('BENDAHARA') || personaDemo()?.role === 'ADMIN_PRODUKSI')) return tolak('Pengajuan tidak sedang menunggu pembayaran oleh Anda.');
      const berkas = (b.p_berkas || []) as Row[];
      if (berkas.some(x => !String(x.path || '').startsWith(`p/${p.id}/bayar/`))) return tolak('Lokasi bukti bayar tidak sah.');
      if (b.p_selesai && !berkas.length) return tolak('Unggah minimal 1 bukti pembayaran.');
      if (b.p_selesai && !String(b.p_bku || '').trim()) return tolak('Nomor BKU wajib diisi.');
      Object.assign(p, { berkas_bayar: berkas, bayar_catatan: b.p_catatan || null, bku_nomor: String(b.p_bku || '').trim() || null, bayar_oleh: namaSaya(), updated_at: now() });
      if (b.p_selesai) { p.status = 'SELESAI'; p.selesai_at = now(); catatRiwayat(p.id, 'DIBAYAR', 'BENDAHARA', `BKU ${p.bku_nomor} · ${berkas.length} bukti pembayaran`); }
      hasil = ok({ status: p.status }); break;
    }
    case 'siap_produksi_pajak_selesai': {
      if (!p) return tolak('Pengajuan tidak ditemukan.');
      if (!peranProd().includes('OPERATOR_PAJAK') && personaDemo()?.role !== 'ADMIN_PRODUKSI') return tolak('Hanya Operator Pajak yang bisa menandai.');
      if (p.status !== 'SELESAI' || !(p.berkas_pajak || []).length) return tolak('Pengajuan ini tidak menunggu proses pajak.');
      Object.assign(p, b.p_batal ? { pajak_selesai_at: null, pajak_oleh: null } : { pajak_selesai_at: now(), pajak_oleh: namaSaya() });
      catatRiwayat(p.id, b.p_batal ? 'PAJAK_DIBATALKAN' : 'PAJAK_DIPROSES', 'OPERATOR_PAJAK', b.p_batal ? 'Tanda dibatalkan' : 'Pajak sudah diproses'); hasil = ok(); break;
    }
    case 'siap_ubah_gelar': {
      const g = T.pegawai.find(x => x.id === b.p_employee_id);
      if (!g) return tolak('Pegawai tidak ditemukan.');
      const role = personaDemo()?.role;
      const kosong = !String(g.gelar_depan || '').trim() && !String(g.gelar_belakang || '').trim();
      if (!(role === 'ADMIN_SDM' || g.id === me() || ((peranProd().includes('UM') || role === 'ADMIN_PRODUKSI') && kosong))) return tolak('Gelar pegawai ini sudah terisi. Perubahan hanya oleh Admin SDM atau pegawai yang bersangkutan.');
      Object.assign(g, { gelar_depan: String(b.p_depan || '').trim() || null, gelar_belakang: String(b.p_belakang || '').trim() || null, updated_at: now() });
      hasil = ok(); break;
    }
    case 'siap_produksi_set_arsip': {
      if (!p || p.status !== 'SELESAI') return tolak('Arsip hanya untuk pengajuan yang sudah selesai.');
      Object.assign(p, { arsip_url: b.p_url, arsip_at: now() }); catatRiwayat(p.id, 'DIARSIPKAN', 'ARSIP', 'Tersimpan (demo)'); hasil = ok(); break;
    }
    case 'siap_ttd_pengajuan': {
      const c = (T.pengajuan_cuti || []).find(x => x.id === b.p_id);
      return jawab(200, c ? { ttd_pegawai: c.ttd_pegawai || null, ttd_katim: c.ttd_katim || null } : {});
    }
    case 'siap_kalender_tim_saya': {
      const g = T.pegawai.find(x => x.id === me()); const tim = g ? ((g.tim_cuti || '').trim() || g.unit_kerja) : '';
      return jawab(200, (T.pengajuan_cuti || []).filter(c => c.tim === tim && ['MENUNGGU_KATIM', 'MENUNGGU_ADMIN', 'MENUNGGU_TTE', 'SELESAI'].includes(c.status))
        .map(c => ({ id: c.id, employee_id: c.employee_id, nama: c.nama, nip: c.nip, jabatan: c.jabatan, unit_kerja: c.unit_kerja, tim: c.tim, status: c.status, tanggal_mulai: c.tanggal_mulai, tanggal_selesai: c.tanggal_selesai, tanggal_potong: c.tanggal_potong, jumlah_hari: c.jumlah_hari, created_at: c.created_at, updated_at: c.updated_at })));
    }
    case 'siap_ganti_password_saya': case 'siap_admin_atur_password':
      return jawab(200, { ok: true, pesan: 'Mode demo: password tidak benar-benar diubah.' });
    case 'siap_admin_sinkron_akun_pegawai':
      return jawab(200, { ok: true, pesan: 'Mode demo: akun tidak disinkronkan.' });
    default:
      return jawab(200, []);
  }
  simpanNanti();
  return hasil;
}

// ---------------------------------------------------------------- Storage
async function storage(method: string, path: string, init?: RequestInit): Promise<Response> {
  const F = db().files;
  let m = path.match(/^\/object\/sign\/([^/]+)\/(.+)$/);
  if (m) return jawab(200, { signedURL: `/object/sign/${m[1]}/${m[2]}?token=demo` });
  m = path.match(/^\/object\/(?:authenticated\/|public\/)?([^/]+)\/(.+)$/);
  if (m) {
    const key = m[1] + '/' + decodeURIComponent(m[2]);
    if (method === 'POST' || method === 'PUT') {
      let isi: Blob | null = null;
      const b = init?.body;
      if (b instanceof FormData) { for (const [, v] of b.entries()) if (v instanceof Blob) isi = v; }
      else if (b instanceof Blob) isi = b;
      else if (b instanceof ArrayBuffer || ArrayBuffer.isView(b)) isi = new Blob([b as BlobPart]);
      if (!isi) return galat(400, 'Berkas kosong');
      const type = isi.type || new Headers(init?.headers).get('content-type') || 'application/octet-stream';
      F[key] = { data: new Uint8Array(await isi.arrayBuffer()), type };
      simpanNanti();
      return jawab(200, { Key: key, Id: key });
    }
    if (method === 'GET') { const f = F[key]; return f ? jawab(200, f.data, { 'content-type': f.type }) : galat(404, 'Object not found'); }
    if (method === 'DELETE') { delete F[key]; simpanNanti(); return jawab(200, {}); }
  }
  m = path.match(/^\/object\/([^/]+)$/);
  if (m && method === 'DELETE') {
    const b = init?.body ? JSON.parse(String(init.body)) : {};
    for (const pref of (b.prefixes || []) as string[]) delete F[m[1] + '/' + pref];
    simpanNanti();
    return jawab(200, []);
  }
  return galat(404, 'Tidak didukung di demo');
}

// ---------------------------------------------------------------- pintu masuk
/** Dipanggil oleh klien Supabase (lihat lib/supabase.ts) untuk setiap permintaan saat demo aktif. */
export async function demoFetch(url: string, init?: RequestInit): Promise<Response> {
  const u = new URL(url);
  const method = (init?.method || 'GET').toUpperCase();
  const headers = new Headers(init?.headers);
  try {
    if (u.pathname.startsWith('/rest/v1/rpc/')) {
      const b = init?.body ? JSON.parse(String(init.body)) : {};
      return rpc(u.pathname.slice('/rest/v1/rpc/'.length), b);
    }
    if (u.pathname.startsWith('/rest/v1/')) {
      const body = init?.body && typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
      return tabel(method, decodeURIComponent(u.pathname.slice('/rest/v1/'.length)), u.searchParams, headers, body);
    }
    if (u.pathname.startsWith('/storage/v1/')) return storage(method, u.pathname.slice('/storage/v1'.length), init);
    return galat(404, 'Alamat tidak dikenal di mode demo');
  } catch (e) {
    console.error('[DEMO]', e);
    return galat(500, 'Kesalahan mode demo: ' + (e as Error).message);
  }
}
