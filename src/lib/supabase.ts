import { createClient } from '@supabase/supabase-js';
import { demoAktif, demoFetch } from './demo';
import { SIMULASI } from './simulasi';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('Variabel Supabase URL atau Anon Key belum terpasang di .env');
}

/**
 * Tempat menyimpan sesi login Supabase.
 * "Ingat saya" dicentang  -> localStorage (tetap login walau browser ditutup)
 * "Ingat saya" tidak      -> sessionStorage (hilang saat tab/browser ditutup)
 */
const INGAT_KEY = 'siap_ingat_saya';

export function setIngatSaya(ingat: boolean) {
  try { localStorage.setItem(INGAT_KEY, ingat ? '1' : '0'); } catch { /* abaikan */ }
}

const penyimpanSesi = {
  getItem(key: string) {
    try { return localStorage.getItem(key) ?? sessionStorage.getItem(key); } catch { return null; }
  },
  setItem(key: string, value: string) {
    try {
      const ingat = localStorage.getItem(INGAT_KEY) !== '0';
      if (ingat) { localStorage.setItem(key, value); sessionStorage.removeItem(key); }
      else { sessionStorage.setItem(key, value); localStorage.removeItem(key); }
    } catch { /* abaikan */ }
  },
  removeItem(key: string) {
    try { localStorage.removeItem(key); sessionStorage.removeItem(key); } catch { /* abaikan */ }
  }
};

/**
 * Mode Demo (Super Admin): permintaan data & berkas dibelokkan ke database tiruan di
 * browser. Permintaan /auth tetap ke server asli supaya sesi login tidak terganggu.
 */
const jsonRes = (data: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } }));
const fetchSiap: typeof fetch = (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (SIMULASI && url.startsWith(supabaseUrl)) {
    // SIAP Simulasi: tidak pernah ada permintaan ke server.
    if (url.includes('/auth/v1/user')) return jsonRes(SESI_SIMULASI.user);
    if (url.includes('/auth/v1/')) return jsonRes({});
    if (demoAktif()) return demoFetch(url, init);
    return jsonRes(url.includes('/rpc/') ? null : []);
  }
  if (demoAktif() && url.startsWith(supabaseUrl) && !url.includes('/auth/v1/')) return demoFetch(url, init);
  return fetch(input, init);
};

/** SIAP Simulasi: sesi palsu (tanpa login) supaya pemeriksaan sesi di aplikasi tetap berjalan */
const SESI_SIMULASI = {
  access_token: 'simulasi', refresh_token: 'simulasi', token_type: 'bearer', expires_in: 60 * 60 * 24 * 365 * 50, expires_at: 4102444800,
  user: { id: 'simulasi', aud: 'authenticated', role: 'authenticated', email: 'simulasi@siap.local', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' },
};
if (SIMULASI) { try { localStorage.setItem('siap-simulasi-auth', JSON.stringify(SESI_SIMULASI)); } catch { /* abaikan */ } }

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  global: { fetch: fetchSiap },
  auth: {
    persistSession: true,
    autoRefreshToken: !SIMULASI,
    detectSessionInUrl: false,
    storageKey: SIMULASI ? 'siap-simulasi-auth' : 'siap-tvriss-auth',
    storage: penyimpanSesi
  }
});
