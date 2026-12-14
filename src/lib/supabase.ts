import { createClient } from '@supabase/supabase-js';
import { demoAktif, demoFetch } from './demo';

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
const fetchSiap: typeof fetch = (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (demoAktif() && url.startsWith(supabaseUrl) && !url.includes('/auth/v1/')) return demoFetch(url, init);
  return fetch(input, init);
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  global: { fetch: fetchSiap },
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    storageKey: 'siap-tvriss-auth',
    storage: penyimpanSesi
  }
});
