/**
 * Pencatat AKTIVITAS untuk logout otomatis setelah 15 menit tidak aktif.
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
export const INACTIVITY_TIMEOUT_MS = 15 * 60 * 1000; // 15 menit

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
    tulis({ rememberMe, loginTime: Date.now(), lastActivityTime: Date.now() });
  },

  updateActivity() {
    const s = baca();
    if (s) { s.lastActivityTime = Date.now(); tulis(s); }
  },

  /** null bila belum pernah dicatat atau sudah lewat 15 menit tanpa aktivitas. */
  getValidSession(): SessionData | null {
    const s = baca();
    if (!s) return null;
    if (Date.now() - s.lastActivityTime > INACTIVITY_TIMEOUT_MS) {
      this.clearSession();
      return null;
    }
    return s;
  },

  clearSession() {
    try {
      localStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(SESSION_KEY);
      localStorage.removeItem('siap_sumsel_session_v1'); // sisa versi lama
      sessionStorage.removeItem('siap_sumsel_session_v1');
    } catch { /* abaikan */ }
  }
};
