import { SIMULASI } from './simulasi';
/**
 * Pencatat AKTIVITAS untuk logout otomatis setelah 60 menit tidak aktif.
 *
 * Catatan keamanan: file ini TIDAK lagi menentukan siapa yang sedang login.
 * Identitas pengguna kini berasal dari sesi Supabase Auth (token bertanda
 * tangan server) yang tidak bisa dipalsukan dengan mengedit localStorage.
 */
export interface SessionData {
  rememberMe: boolean;
  loginTime: number;
  lastActivityTime: number;
}

const SESSION_KEY = 'siap_sumsel_aktivitas_v2';
export const INACTIVITY_TIMEOUT_MS = 60 * 60 * 1000; // 60 menit
/** Peringatan "Masih di sana?" muncul sekian lama sebelum logout otomatis */
export const PERINGATAN_SESI_MS = 2 * 60 * 1000;

const baca = (): SessionData | null => {
  try {
    const raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) as SessionData : null;
  } catch {
    return null;
  }
};

const tulis = (s: SessionData) => {
  try {
    const str = JSON.stringify(s);
    if (s.rememberMe) { localStorage.setItem(SESSION_KEY, str); sessionStorage.removeItem(SESSION_KEY); }
    else { sessionStorage.setItem(SESSION_KEY, str); localStorage.removeItem(SESSION_KEY); }
  } catch { /* abaikan */ }
};

export const SessionManager = {
  saveSession(rememberMe: boolean) {
    if (SIMULASI) return;
    tulis({ rememberMe, loginTime: Date.now(), lastActivityTime: Date.now() });
  },

  updateActivity() {
    if (SIMULASI) return;
    const s = baca();
    if (s) { s.lastActivityTime = Date.now(); tulis(s); }
  },

  /** null bila belum pernah dicatat atau sudah lewat 60 menit tanpa aktivitas. */
  getValidSession(): SessionData | null {
    if (SIMULASI) return { rememberMe: false, loginTime: Date.now(), lastActivityTime: Date.now() };
    const s = baca();
    if (!s) return null;
    if (Date.now() - s.lastActivityTime > INACTIVITY_TIMEOUT_MS) {
      this.clearSession();
      return null;
    }
    return s;
  },

  /** Sisa waktu (ms) sebelum logout otomatis; null bila tidak ada sesi tercatat. */
  sisaMs(): number | null {
    if (SIMULASI) return null;
    const s = baca();
    return s ? INACTIVITY_TIMEOUT_MS - (Date.now() - s.lastActivityTime) : null;
  },

  clearSession() {
    if (SIMULASI) return;
    try {
      localStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(SESSION_KEY);
      localStorage.removeItem('siap_sumsel_session_v1'); // sisa versi lama
      sessionStorage.removeItem('siap_sumsel_session_v1');
    } catch { /* abaikan */ }
  }
};
