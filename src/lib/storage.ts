import { supabase } from './supabase';
import { demoAktif, demoUrlBerkas } from './demo';
import {
  Pegawai,
  UserAccount,
  PengajuanPelatihan,
  ApprovalHistoryItem,
  AuditLogItem,
  SertifikatPelatihan,
  CertificateStatus,
  KepalaStasiunAccessRecord,
  SubmissionStatus,
  KatimAccessRecord,
  KasubagAccessRecord,
  JenisPejabat,
  PengajuanCuti,
  CutiRiwayat,
  LiburNasional,
  SaldoCutiAwal,
  SaldoCutiLog,
  StatusCuti
} from '../types';

// ============================================================================
// HELPER FUNCTIONS (HASHING, PASSWORD, BIRTH DATE PARSER)
// ============================================================================

// CATATAN KEAMANAN: hashing password tidak lagi dilakukan di browser.
// Pengecekan & penyimpanan password ada di server (fungsi SQL siap_login,
// siap_ganti_password_saya, siap_admin_atur_password — migrasi 010) dengan bcrypt.

/** Password sementara acak untuk reset oleh Admin (tanpa huruf/angka yang mirip: 0/O, 1/l/I). */
export function buatPasswordSementara(panjang = 10): string {
  const huruf = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const acak = new Uint32Array(panjang);
  crypto.getRandomValues(acak);
  let hasil = '';
  for (let i = 0; i < panjang; i++) hasil += huruf[acak[i] % huruf.length];
  return hasil;
}

export interface BirthDateInfo {
  day: string;
  month: string;
  year: string;
  formattedDdMmYyyy: string;
  formattedYyyyMmDd: string;
  source: 'TANGGAL_LAHIR' | 'PARSED_NIP' | 'DEFAULT_FALLBACK';
  isValid: boolean;
}

export function parseBirthDateFromNipOrDate(tanggalLahir?: string, nip?: string): BirthDateInfo {
  if (tanggalLahir && tanggalLahir.trim()) {
    const cleanDate = tanggalLahir.trim();
    const parts = cleanDate.split(/[-/.]/);
    if (parts.length === 3) {
      let y = parts[0];
      let m = parts[1];
      let d = parts[2];
      if (y.length <= 2 && d.length === 4) {
        const tmp = y; y = d; d = tmp;
      }
      if (y.length === 4 && m.length <= 2 && d.length <= 2) {
        const yearNum = parseInt(y, 10);
        const monthNum = parseInt(m, 10);
        const dayNum = parseInt(d, 10);
        if (
          !isNaN(yearNum) && yearNum >= 1940 && yearNum <= new Date().getFullYear() &&
          !isNaN(monthNum) && monthNum >= 1 && monthNum <= 12 &&
          !isNaN(dayNum) && dayNum >= 1 && dayNum <= 31
        ) {
          const dd = String(dayNum).padStart(2, '0');
          const mm = String(monthNum).padStart(2, '0');
          const yyyy = String(yearNum);
          return {
            day: dd,
            month: mm,
            year: yyyy,
            formattedDdMmYyyy: `${dd}${mm}${yyyy}`,
            formattedYyyyMmDd: `${yyyy}-${mm}-${dd}`,
            source: 'TANGGAL_LAHIR',
            isValid: true
          };
        }
      }
    }
  }

  if (nip && nip.trim()) {
    const cleanNip = nip.trim().replace(/\D/g, '');
    if (cleanNip.length >= 8) {
      const yyyy = cleanNip.substring(0, 4);
      const mm = cleanNip.substring(4, 6);
      const dd = cleanNip.substring(6, 8);
      const yearNum = parseInt(yyyy, 10);
      const monthNum = parseInt(mm, 10);
      const dayNum = parseInt(dd, 10);
      if (
        !isNaN(yearNum) && yearNum >= 1940 && yearNum <= new Date().getFullYear() &&
        !isNaN(monthNum) && monthNum >= 1 && monthNum <= 12 &&
        !isNaN(dayNum) && dayNum >= 1 && dayNum <= 31
      ) {
        const dateObj = new Date(yearNum, monthNum - 1, dayNum);
        if (
          dateObj.getFullYear() === yearNum &&
          dateObj.getMonth() === monthNum - 1 &&
          dateObj.getDate() === dayNum
        ) {
          const ddStr = String(dayNum).padStart(2, '0');
          const mmStr = String(monthNum).padStart(2, '0');
          const yyyyStr = String(yearNum);
          return {
            day: ddStr,
            month: mmStr,
            year: yyyyStr,
            formattedDdMmYyyy: `${ddStr}${mmStr}${yyyyStr}`,
            formattedYyyyMmDd: `${yyyyStr}-${mmStr}-${ddStr}`,
            source: 'PARSED_NIP',
            isValid: true
          };
        }
      }
    }
  }

  return {
    day: '01',
    month: '01',
    year: '1990',
    formattedDdMmYyyy: '01011990',
    formattedYyyyMmDd: '1990-01-01',
    source: 'DEFAULT_FALLBACK',
    isValid: false
  };
}

export function generateDefaultPassword(tanggalLahir?: string, nip?: string): string {
  const info = parseBirthDateFromNipOrDate(tanggalLahir, nip);
  return info.formattedDdMmYyyy;
}

export function generateId(prefix: string, list: { id: string }[]): string {
  let max = 0;
  list.forEach(item => {
    if (item.id && item.id.startsWith(prefix)) {
      const num = parseInt(item.id.replace(prefix, ''), 10);
      if (!isNaN(num) && num > max) max = num;
    }
  });
  return `${prefix}${String(max + 1).padStart(5, '0')}`;
}

export function generateSubmissionNumber(submissions: PengajuanPelatihan[]): string {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  const dateStr = `${year}${month}${day}`;
  const prefix = `SUB-${dateStr}`;
  const count = submissions.filter(s => s.nomor && s.nomor.startsWith(prefix)).length;
  return `${prefix}-${String(count + 1).padStart(4, '0')}`;
}

export function playNotificationSound() {
  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const now = ctx.currentTime;
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(523.25, now);
    gain1.gain.setValueAtTime(0.18, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.35);

    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(783.99, now + 0.12);
    gain2.gain.setValueAtTime(0.22, now + 0.12);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.12);
    osc2.stop(now + 0.55);
  } catch (e) {
    console.warn('[AUDIO] Notification chime could not play:', e);
  }
}

// ============================================================================
// SUPABASE REALTIME STORAGE API
// ============================================================================

export function namaBrowser(): string {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (ua.includes('Firefox')) return 'Mozilla Firefox';
  if (ua.includes('Edg')) return 'Microsoft Edge';
  if (ua.includes('Chrome')) return 'Google Chrome';
  if (ua.includes('Safari')) return 'Apple Safari';
  return 'Browser lain';
}

const BUCKET_PRIVAT = ['sertifikat-pelatihan', 'lampiran-pengajuan'];

/** Pecah alamat berkas Supabase menjadi {bucket, path}. null = bukan berkas bucket privat aplikasi. */
export function uraiAlamatBerkas(url?: string | null): { bucket: string; path: string } | null {
  if (!url) return null;
  const m = url.match(/\/storage\/v1\/object\/(?:public|sign|authenticated)\/([^/]+)\/([^?]+)/);
  if (!m || !BUCKET_PRIVAT.includes(m[1])) return null;
  return { bucket: m[1], path: decodeURIComponent(m[2]) };
}

/** Ubah alamat berkas tersimpan menjadi link sementara (berlaku 10 menit) yang bisa dibuka. */
export async function urlBerkas(url?: string | null): Promise<string | null> {
  if (!url) return null;
  const urai = uraiAlamatBerkas(url);
  if (!urai) return url; // blob:, data:, atau alamat lain — pakai apa adanya
  if (demoAktif()) return demoUrlBerkas(urai.bucket, urai.path);
  const { data, error } = await supabase.storage.from(urai.bucket).createSignedUrl(urai.path, 600);
  if (error || !data?.signedUrl) {
    console.error('[SUPABASE ERROR] Gagal membuat link berkas:', error);
    return null;
  }
  return data.signedUrl;
}

/** Unduh isi berkas (untuk digabung ke PDF). */
export async function unduhBerkas(url?: string | null): Promise<Blob | null> {
  if (!url) return null;
  const urai = uraiAlamatBerkas(url);
  if (urai) {
    const { data, error } = await supabase.storage.from(urai.bucket).download(urai.path);
    if (error) { console.error('[SUPABASE ERROR] Gagal mengunduh berkas:', error); return null; }
    return data;
  }
  try {
    const res = await fetch(url);
    return res.ok ? await res.blob() : null;
  } catch {
    return null;
  }
}

/** Buka berkas di tab baru (tab dibuka dulu agar tidak diblokir browser). */
export async function bukaBerkas(url?: string | null): Promise<void> {
  if (!url) return;
  const tab = window.open('', '_blank');
  const link = await urlBerkas(url);
  if (!link) {
    tab?.close();
    window.alert('Berkas tidak bisa dibuka. Anda mungkin tidak punya akses, atau berkas sudah dihapus.');
    return;
  }
  if (tab) tab.location.href = link; else window.open(link, '_blank');
}

export const Storage = {
  // Sync Initialization
  async init() {
    console.log('[SUPABASE STORAGE] Connected & Active.');
  },

  // --------------------------------------------------------------------------
  // 0. FILE UPLOAD (Supabase Storage Bucket — PRIVAT sejak migrasi 010)
  // --------------------------------------------------------------------------
  // Alamat yang disimpan di database tetap berformat ".../object/public/<bucket>/<path>"
  // (sama dengan data lama). Untuk membuka berkas, alamat itu diubah menjadi
  // link sementara bertanda tangan lewat urlBerkas() / unduhBerkas().
  async _unggah(bucket: string, file: File, employeeId: string): Promise<{ url: string | null; error: string | null }> {
    const fileExt = file.name.split('.').pop()?.toLowerCase() || 'pdf';
    const safeFileName = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${fileExt}`;
    const filePath = `${employeeId}/${safeFileName}`;

    const { error: uploadError } = await supabase.storage.from(bucket).upload(filePath, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type || undefined
    });
    if (uploadError) {
      console.error(`[SUPABASE ERROR] Gagal mengunggah ke ${bucket}:`, uploadError);
      return { url: null, error: uploadError.message || 'Gagal mengunggah file ke server.' };
    }
    const { data } = supabase.storage.from(bucket).getPublicUrl(filePath);
    return { url: data?.publicUrl || null, error: data?.publicUrl ? null : 'File terunggah tetapi alamatnya tidak ditemukan.' };
  },

  async uploadCertificateFile(file: File, employeeId: string): Promise<{ url: string | null; error: string | null }> {
    return Storage._unggah('sertifikat-pelatihan', file, employeeId);
  },

  async uploadLampiranFile(file: File, employeeId: string): Promise<{ url: string | null; error: string | null }> {
    return Storage._unggah('lampiran-pengajuan', file, employeeId);
  },

  // --------------------------------------------------------------------------
  // 1. PEGAWAI
  // --------------------------------------------------------------------------
  async getPegawai(): Promise<Pegawai[]> {
    const { data, error } = await supabase
      .from('pegawai')
      .select('*')
      .is('deleted_at', null)
      .order('nama', { ascending: true });

    if (error) {
      console.error('[SUPABASE ERROR] Error fetching pegawai:', error);
      return [];
    }

    return (data || []).map((row: any) => ({
      id: row.id,
      nip: row.nip,
      nama: row.nama,
      tanggalLahir: row.tanggal_lahir,
      jabatan: row.jabatan,
      golPangkat: row.gol_pangkat,
      statusPegawai: row.status_pegawai,
      unitKerja: row.unit_kerja,
      timCuti: row.tim_cuti || undefined,
      tmt: row.tmt || undefined,
      noHp: row.no_hp || undefined,
      gelarDepan: row.gelar_depan || undefined,
      gelarBelakang: row.gelar_belakang || undefined,
      email: row.email,
      aktif: row.aktif ?? true,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at
    }));
  },

  async savePegawai(pegawai: Pegawai): Promise<Pegawai | null> {
    const dbPayload: Record<string, unknown> = {
      id: pegawai.id,
      nip: pegawai.nip,
      nama: pegawai.nama,
      tanggal_lahir: pegawai.tanggalLahir,
      jabatan: pegawai.jabatan,
      gol_pangkat: pegawai.golPangkat,
      status_pegawai: pegawai.statusPegawai,
      unit_kerja: pegawai.unitKerja,
      email: pegawai.email,
      aktif: pegawai.aktif,
      updated_at: new Date().toISOString()
    };
    // Kolom fitur cuti (migration 004) hanya dikirim bila ada isinya:
    // undefined = jangan sentuh, '' = kosongkan. Supaya simpan pegawai tetap jalan
    // walau migration belum dijalankan.
    if (pegawai.tmt !== undefined) dbPayload.tmt = pegawai.tmt || null;
    if (pegawai.noHp !== undefined) dbPayload.no_hp = pegawai.noHp || null;
    if (pegawai.timCuti !== undefined) dbPayload.tim_cuti = pegawai.timCuti || null;
    // Gelar (migration 022)
    if (pegawai.gelarDepan !== undefined) dbPayload.gelar_depan = pegawai.gelarDepan || null;
    if (pegawai.gelarBelakang !== undefined) dbPayload.gelar_belakang = pegawai.gelarBelakang || null;

    const { error } = await supabase.from('pegawai').upsert([dbPayload]);

    if (error) {
      console.error('[SUPABASE ERROR] Error saving pegawai:', error);
      return null;
    }

    // Buat akun login bila belum ada. Akun yang SUDAH ADA tidak disentuh
    // password maupun perannya (dulu: setiap simpan data pegawai, password ikut
    // ter-reset ke tanggal lahir dan peran kembali ke PEGAWAI — bug).
    const { data: sinkron, error: sinkronError } = await supabase.rpc('siap_admin_sinkron_akun_pegawai', {
      p_employee_id: pegawai.id,
      p_nip: pegawai.nip,
      p_aktif: pegawai.aktif !== false,
      p_password_awal: generateDefaultPassword(pegawai.tanggalLahir, pegawai.nip)
    });
    if (sinkronError || (sinkron && sinkron.ok === false)) {
      console.error('[SUPABASE ERROR] Gagal menyinkronkan akun login pegawai:', sinkronError || sinkron);
    }
    return pegawai;
  },

  async softDeletePegawai(id: string): Promise<boolean> {
    const { error } = await supabase
      .from('pegawai')
      .update({ deleted_at: new Date().toISOString(), aktif: false })
      .eq('id', id);

    if (error) {
      console.error('[SUPABASE ERROR] Error soft deleting pegawai:', error);
      return false;
    }

    await supabase.from('users_account').update({ is_active: false }).eq('employee_id', id);
    return true;
  },

  // --------------------------------------------------------------------------
  // 2. USERS ACCOUNT & AUTH (Supabase Auth — migrasi 010)
  // --------------------------------------------------------------------------
  // Kolom yang boleh dibaca aplikasi. password_hash sengaja TIDAK ada (server menolak).
  _userCols: 'id,employee_id,username,role,is_first_login,must_change_password,is_active,last_login,created_at',

  _mapUser(row: any): UserAccount {
    return {
      id: row.id,
      employeeId: row.employee_id || '',
      username: row.username,
      role: row.role,
      isFirstLogin: row.is_first_login ?? false,
      mustChangePassword: row.must_change_password ?? false,
      isActive: row.is_active ?? true,
      lastLogin: row.last_login,
      createdAt: row.created_at
    };
  },

  /** Admin/Kepsta: semua akun. Pegawai: hanya akunnya sendiri (diatur server). */
  async getUsers(): Promise<UserAccount[]> {
    const { data, error } = await supabase.from('users_account').select((Storage as any)._userCols);
    if (error) {
      console.error('[SUPABASE ERROR] Error fetching users:', error);
      return [];
    }
    return (data || []).map((row: any) => (Storage as any)._mapUser(row));
  },

  /**
   * Login 2 langkah:
   *  1. siap_login (server) — cek password, kunci 15 menit setelah 5x salah,
   *     pindahkan akun lama ke Supabase Auth.
   *  2. signInWithPassword — Supabase memberi token sesi resmi.
   */
  async masuk(username: string, password: string): Promise<{ ok: boolean; pesan?: string; terkunci?: boolean; sisaDetik?: number }> {
    const { data, error } = await supabase.rpc('siap_login', { p_username: username, p_password: password });
    if (error) {
      console.error('[LOGIN] siap_login error:', error);
      return { ok: false, pesan: 'Server login belum siap. Pastikan migrasi 010 sudah dijalankan, lalu coba lagi.' };
    }
    if (!data?.ok) {
      return { ok: false, pesan: data?.pesan || 'Login gagal.', terkunci: !!data?.terkunci, sisaDetik: data?.sisa_detik };
    }
    const { error: authError } = await supabase.auth.signInWithPassword({ email: data.email, password });
    if (authError) {
      console.error('[LOGIN] signInWithPassword error:', authError);
      return { ok: false, pesan: 'Password benar, tetapi sesi login gagal dibuat. Coba lagi beberapa saat lagi.' };
    }
    return { ok: true };
  },

  async keluar(): Promise<void> {
    await supabase.auth.signOut().catch(() => {});
  },

  /** Akun milik sesi Supabase yang sedang aktif (null = belum login / akun nonaktif). */
  async akunSaya(): Promise<UserAccount | null> {
    const { data: sesi } = await supabase.auth.getSession();
    const uid = sesi?.session?.user?.id;
    if (!uid) return null;
    const { data, error } = await supabase
      .from('users_account')
      .select((Storage as any)._userCols)
      .eq('auth_user_id', uid)
      .maybeSingle();
    if (error || !data) return null;
    const akun = (Storage as any)._mapUser(data) as UserAccount;
    return akun.isActive ? akun : null;
  },

  async changeUserPassword(
    _userId: string,
    oldPass: string,
    newPass: string,
    _isMandatory: boolean = false
  ): Promise<{ success: boolean; message: string }> {
    const { data, error } = await supabase.rpc('siap_ganti_password_saya', { p_lama: oldPass.trim(), p_baru: newPass.trim() });
    if (error) {
      console.error('[SUPABASE ERROR] Ganti password:', error);
      return { success: false, message: 'Gagal menghubungi server. Coba lagi.' };
    }
    return { success: !!data?.ok, message: data?.pesan || (data?.ok ? 'Password berhasil diperbarui.' : 'Gagal memperbarui password.') };
  },

  /** Reset oleh Admin: password sementara ACAK (bukan tanggal lahir), pegawai wajib menggantinya saat login. */
  async resetUserPasswordByAdmin(
    employeeId: string,
    _adminName: string = 'Admin'
  ): Promise<{ success: boolean; temporaryPassword: string; message: string }> {
    const tempPass = buatPasswordSementara();
    const { data, error } = await supabase.rpc('siap_admin_atur_password', {
      p_employee_id: employeeId, p_password: tempPass, p_wajib_ganti: true
    });
    if (error || !data?.ok) {
      console.error('[SUPABASE ERROR] Reset password error:', error || data);
      return { success: false, temporaryPassword: '', message: data?.pesan || 'Gagal mereset password di server.' };
    }
    return { success: true, temporaryPassword: tempPass, message: 'Password berhasil di-reset. Berikan password sementara ini kepada pegawai.' };
  },

  async adminSetPegawaiPassword(
    employeeId: string,
    newPassword: string,
    _adminName: string = 'Admin'
  ): Promise<{ success: boolean; message: string }> {
    if (!newPassword || newPassword.trim().length < 8) {
      return { success: false, message: 'Password baru minimal 8 karakter.' };
    }
    const { data, error } = await supabase.rpc('siap_admin_atur_password', {
      p_employee_id: employeeId, p_password: newPassword.trim(), p_wajib_ganti: false
    });
    if (error || !data?.ok) {
      console.error('[SUPABASE ERROR] Admin set password error:', error || data);
      return { success: false, message: data?.pesan || 'Gagal memperbarui password di server.' };
    }
    return { success: true, message: 'Password akun pegawai berhasil diperbarui.' };
  },

  // --------------------------------------------------------------------------
  // 3. PENGAJUAN PELATIHAN
  // --------------------------------------------------------------------------
  async getSubmissions(): Promise<PengajuanPelatihan[]> {
    const { data, error } = await supabase
      .from('pengajuan_pelatihan')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[SUPABASE ERROR] Error fetching submissions:', error);
      return [];
    }

    return (data || []).map((row: any) => ({
      id: row.id,
      nomor: row.nomor,
      employeeId: row.employee_id,
      employeeNama: row.employee_nama,
      employeeNip: row.employee_nip,
      employeeUnitKerja: row.employee_unit_kerja,
      employeeJabatan: row.employee_jabatan,
      employeeGolPangkat: row.employee_gol_pangkat,
      employeeStatusPegawai: row.employee_status_pegawai,
      judulPelatihan: row.judul_pelatihan,
      jenisPelatihan: row.jenis_pelatihan,
      penyelenggara: row.penyelenggara,
      tanggalMulai: row.tanggal_mulai,
      tanggalSelesai: row.tanggal_selesai,
      lokasi: row.lokasi,
      keterangan: row.keterangan,
      jumlahJp: row.jumlah_jp != null ? Number(row.jumlah_jp) : undefined,
      status: row.status as SubmissionStatus,
      catatanRevisi: row.catatan_revisi ?? undefined,
      lampiranNama: row.lampiran_nama,
      lampiranUrl: row.lampiran_url,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }));
  },

  async saveSubmission(submission: PengajuanPelatihan): Promise<PengajuanPelatihan | null> {
    const payload = {
      id: submission.id,
      nomor: submission.nomor,
      employee_id: submission.employeeId,
      employee_nama: submission.employeeNama,
      employee_nip: submission.employeeNip,
      employee_unit_kerja: submission.employeeUnitKerja,
      employee_jabatan: submission.employeeJabatan,
      employee_gol_pangkat: submission.employeeGolPangkat,
      employee_status_pegawai: submission.employeeStatusPegawai,
      judul_pelatihan: submission.judulPelatihan,
      jenis_pelatihan: submission.jenisPelatihan,
      penyelenggara: submission.penyelenggara,
      tanggal_mulai: submission.tanggalMulai,
      tanggal_selesai: submission.tanggalSelesai,
      lokasi: submission.lokasi,
      keterangan: submission.keterangan,
      jumlah_jp: submission.jumlahJp ?? null,
      status: submission.status,
      catatan_revisi: submission.catatanRevisi ?? null,
      lampiran_nama: submission.lampiranNama,
      lampiran_url: submission.lampiranUrl,
      updated_at: new Date().toISOString()
    };

    const { error } = await supabase.from('pengajuan_pelatihan').upsert([payload]);

    if (error) {
      console.error('[SUPABASE ERROR] Error saving submission:', error);
      return null;
    }
    return submission;
  },

  async updateSubmissionStatus(id: string, newStatus: SubmissionStatus, catatanRevisi?: string): Promise<boolean> {
    const payload: any = { status: newStatus, updated_at: new Date().toISOString() };
    // catatan_revisi diisi saat diminta revisi, dan dikosongkan lagi begitu pegawai mengedit ulang (status balik ke DRAFT)
    if (newStatus === 'PERLU_REVISI') {
      payload.catatan_revisi = catatanRevisi ?? '';
    } else if (newStatus === 'DRAFT') {
      payload.catatan_revisi = null;
    }

    const { error } = await supabase
      .from('pengajuan_pelatihan')
      .update(payload)
      .eq('id', id);

    if (error) {
      console.error('[SUPABASE ERROR] Error updating status:', error);
      return false;
    }
    return true;
  },

  // Hapus permanen pengajuan berstatus DIBATALKAN atau DITOLAK (untuk rapikan log administrasi).
  // Sengaja HANYA mengizinkan 2 status ini sebagai jaring pengaman terakhir di level data —
  // pengajuan APPROVED/WAITING_APPROVAL/DRAFT tidak boleh dihapus lewat sini.
  async deleteCancelledSubmission(id: string): Promise<{ success: boolean; message: string }> {
    const { data: existing, error: fetchError } = await supabase
      .from('pengajuan_pelatihan')
      .select('id, status')
      .eq('id', id)
      .maybeSingle();

    if (fetchError || !existing) {
      return { success: false, message: 'Data pengajuan tidak ditemukan.' };
    }
    if (existing.status !== 'CANCELLED' && existing.status !== 'REJECTED') {
      return { success: false, message: 'Hanya pengajuan berstatus DIBATALKAN atau DITOLAK yang boleh dihapus.' };
    }

    // Bersihkan riwayat approval yang menempel pada pengajuan ini juga, supaya tidak ada data "yatim"
    await supabase.from('approval_history').delete().eq('submission_id', id);

    const { error } = await supabase.from('pengajuan_pelatihan').delete().eq('id', id);
    if (error) {
      console.error('[SUPABASE ERROR] Error deleting submission:', error);
      return { success: false, message: `Gagal menghapus: ${error.message}` };
    }
    return { success: true, message: 'Pengajuan berhasil dihapus permanen.' };
  },

  // --------------------------------------------------------------------------
  // 4. APPROVAL HISTORY
  // --------------------------------------------------------------------------
  async getApprovalHistory(submissionId?: string): Promise<ApprovalHistoryItem[]> {
    let query = supabase.from('approval_history').select('*').order('created_at', { ascending: false });
    if (submissionId) {
      query = query.eq('submission_id', submissionId);
    }

    const { data, error } = await query;
    if (error) {
      console.error('[SUPABASE ERROR] Error fetching approval history:', error);
      return [];
    }

    return (data || []).map((row: any) => ({
      id: row.id,
      submissionId: row.submission_id,
      actorId: row.actor_id,
      actorNama: row.actor_nama,
      actorRole: row.actor_role,
      action: row.action,
      note: row.note,
      createdAt: row.created_at
    }));
  },

  async addApprovalHistory(history: ApprovalHistoryItem): Promise<boolean> {
    const payload = {
      id: history.id,
      submission_id: history.submissionId,
      actor_id: history.actorId,
      actor_nama: history.actorNama,
      actor_role: history.actorRole,
      action: history.action,
      note: history.note
    };

    const { error } = await supabase.from('approval_history').insert([payload]);
    if (error) {
      console.error('[SUPABASE ERROR] Error adding approval history:', error);
      return false;
    }
    return true;
  },

  // --------------------------------------------------------------------------
  // 5. AUDIT LOGS
  // --------------------------------------------------------------------------
  // Batas jumlah baris audit log yang disimpan. Setiap kali log baru
  // ditambahkan, baris TERLAMA di luar batas ini otomatis dihapus (lihat
  // trigger server, migrasi 010) — supaya tabel ini tidak terus membesar tanpa
  // batas, dan halaman Audit Log tidak menarik seluruh riwayat setiap kali
  // dibuka/refresh.
  AUDIT_LOG_MAX_ROWS: 200,

  async getAuditLogs(): Promise<AuditLogItem[]> {
    const { data, error } = await supabase
      .from('audit_logs')
      .select('*')
      // Urut berdasarkan id (format "LOG_<timestamp_ms>"), BUKAN kolom
      // "datetime" yang berupa teks hasil format lokal Indonesia ("dd/mm/yyyy,
      // HH.mm.ss") — teks seperti itu tidak terurut secara kronologis kalau
      // diurutkan sebagai string (mis. "9/1/2026" vs "10/1/2026"). Karena id
      // selalu diisi dari Date.now() yang panjang digitnya konsisten, urutan
      // string id justru selalu sama dengan urutan waktu sebenarnya.
      .order('id', { ascending: false })
      .limit(this.AUDIT_LOG_MAX_ROWS);

    if (error) {
      console.error('[SUPABASE ERROR] Error fetching audit logs:', error);
      return [];
    }

    return (data || []).map((row: any) => ({
      id: row.id,
      datetime: row.datetime,
      userId: row.user_id,
      userName: row.user_nama,
      action: row.action,
      module: row.module,
      description: row.description,
      status: row.status as 'SUCCESS' | 'FAILED',
      ipAddress: row.ip_address,
      browser: row.browser,
      role: row.role
    }));
  },

  async addAuditLog(log: Omit<AuditLogItem, 'id' | 'datetime'>): Promise<boolean> {
    const payload = {
      id: `LOG_${Date.now()}`,
      datetime: new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }),
      user_id: log.userId,
      user_nama: log.userName,
      action: log.action,
      module: log.module,
      description: log.description,
      status: log.status,
      ip_address: log.ipAddress || '-',
      browser: log.browser || namaBrowser(),
      role: log.role
    };

    const { error } = await supabase.from('audit_logs').insert([payload]);
    if (error) {
      console.error('[SUPABASE ERROR] Error adding audit log:', error);
      return false;
    }

    // Pemangkasan ke 200 baris terbaru kini dilakukan otomatis oleh server
    // (trigger trg_siap_pangkas_audit, migrasi 010).

    return true;
  },

  // --------------------------------------------------------------------------
  // 6. SERTIFIKAT PELATIHAN
  // --------------------------------------------------------------------------
  async getCertificates(): Promise<SertifikatPelatihan[]> {
    const { data, error } = await supabase
      .from('sertifikat_pelatihan')
      .select('*')
      .order('uploaded_at', { ascending: false });

    if (error) {
      console.error('[SUPABASE ERROR] Error fetching certificates:', error);
      return [];
    }

    return (data || []).map((row: any) => ({
      id: row.id,
      employeeId: row.employee_id,
      employeeNama: row.employee_nama,
      employeeNip: row.employee_nip,
      employeeUnitKerja: row.employee_unit_kerja,
      employeeJabatan: row.employee_jabatan,
      submissionId: row.submission_id,
      judulPelatihan: row.judul_pelatihan,
      jenisPelatihan: row.jenis_pelatihan,
      penyelenggara: row.penyelenggara,
      tanggalPelatihan: row.tanggal_pelatihan,
      statusPelatihan: row.status_pelatihan,
      nomorSertifikat: row.nomor_sertifikat,
      tanggalSertifikat: row.tanggal_sertifikat,
      jumlahJp: row.jumlah_jp != null ? Number(row.jumlah_jp) : undefined,
      fileNama: row.file_nama,
      fileUrl: row.file_url,
      fileType: row.file_type,
      fileSizeMb: row.file_size_mb,
      status: row.status as CertificateStatus,
      catatanRevisi: row.catatan_revisi,
      uploadedAt: row.uploaded_at,
      verifiedAt: row.verified_at,
      verifiedBy: row.verified_by
    }));
  },

  async saveCertificate(cert: SertifikatPelatihan): Promise<SertifikatPelatihan | null> {
    const payload = {
      id: cert.id,
      employee_id: cert.employeeId,
      employee_nama: cert.employeeNama,
      employee_nip: cert.employeeNip,
      employee_unit_kerja: cert.employeeUnitKerja,
      employee_jabatan: cert.employeeJabatan,
      submission_id: cert.submissionId,
      judul_pelatihan: cert.judulPelatihan,
      jenis_pelatihan: cert.jenisPelatihan,
      penyelenggara: cert.penyelenggara,
      tanggal_pelatihan: cert.tanggalPelatihan,
      status_pelatihan: cert.statusPelatihan,
      nomor_sertifikat: cert.nomorSertifikat,
      tanggal_sertifikat: cert.tanggalSertifikat,
      jumlah_jp: cert.jumlahJp ?? null,
      file_nama: cert.fileNama,
      file_url: cert.fileUrl,
      file_type: cert.fileType,
      file_size_mb: cert.fileSizeMb,
      status: cert.status,
      catatan_revisi: cert.catatanRevisi,
      uploaded_at: cert.uploadedAt || new Date().toISOString()
    };

    const { error } = await supabase.from('sertifikat_pelatihan').upsert([payload]);
    if (error) {
      console.error('[SUPABASE ERROR] Error saving certificate:', error);
      return null;
    }
    return cert;
  },

  // Sinkronkan data yang sudah "menempel" (copy) di sertifikat dengan data pengajuan terbaru,
  // supaya kalau Admin mengoreksi data pengajuan (misal typo nama lembaga) setelah sertifikat
  // dibuat/diunggah, sertifikat yang sudah ada ikut ter-update — bukan cuma data pengajuannya saja.
  async syncCertificateFromSubmission(submission: PengajuanPelatihan): Promise<void> {
    const tanggalPelatihan = `${new Date(submission.tanggalMulai).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })} - ${new Date(submission.tanggalSelesai).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}`;

    const { error } = await supabase
      .from('sertifikat_pelatihan')
      .update({
        judul_pelatihan: submission.judulPelatihan,
        jenis_pelatihan: submission.jenisPelatihan,
        penyelenggara: submission.penyelenggara,
        tanggal_pelatihan: tanggalPelatihan,
        jumlah_jp: submission.jumlahJp ?? null,
        employee_nama: submission.employeeNama,
        employee_nip: submission.employeeNip,
        employee_unit_kerja: submission.employeeUnitKerja,
        employee_jabatan: submission.employeeJabatan
      })
      .eq('submission_id', submission.id);

    if (error) {
      // Tidak fatal: kalau memang belum ada sertifikat untuk pengajuan ini, update ini wajar 0 baris.
      console.error('[SUPABASE ERROR] Gagal menyinkronkan data sertifikat dari pengajuan:', error);
    }
  },

  async updateCertificateStatus(
    id: string,
    status: CertificateStatus,
    verifiedBy?: string,
    catatanRevisi?: string
  ): Promise<boolean> {
    const payload: any = {
      status,
      verified_at: new Date().toISOString()
    };
    if (verifiedBy) payload.verified_by = verifiedBy;
    if (catatanRevisi !== undefined) payload.catatan_revisi = catatanRevisi;

    const { error } = await supabase
      .from('sertifikat_pelatihan')
      .update(payload)
      .eq('id', id);

    if (error) {
      console.error('[SUPABASE ERROR] Error updating certificate status:', error);
      return false;
    }
    return true;
  },

  // --------------------------------------------------------------------------
  // 7. KEPALA STASIUN SPECIAL PRIVILEGE
  // --------------------------------------------------------------------------
  async getKepalaStasiunAccessRecords(): Promise<KepalaStasiunAccessRecord[]> {
    const { data, error } = await supabase
      .from('kepala_stasiun_access')
      .select('*')
      .order('granted_at', { ascending: false });

    if (error) {
      console.error('[SUPABASE ERROR] Error fetching kepsta access:', error);
      return [];
    }

    return (data || []).map((row: any) => ({
      id: row.id,
      employeeId: row.employee_id,
      employeeNama: row.employee_nama,
      employeeNip: row.employee_nip,
      employeeJabatan: row.employee_jabatan,
      status: row.status,
      grantedAt: row.granted_at,
      grantedBy: row.granted_by,
      revokedAt: row.revoked_at,
      revokedBy: row.revoked_by
    }));
  },

  async getActiveKepalaStasiunAccess(): Promise<KepalaStasiunAccessRecord | null> {
    const records = await this.getKepalaStasiunAccessRecords();
    return records.find(r => r.status === 'AKTIF') || null;
  },

  async grantKepalaStasiunAccess(emp: Pegawai, adminName: string): Promise<{ success: boolean; message: string }> {
    const payload = {
      id: `KEPSTA_${Date.now()}`,
      employee_id: emp.id,
      employee_nama: emp.nama,
      employee_nip: emp.nip,
      employee_jabatan: emp.jabatan || '',
      status: 'AKTIF',
      granted_at: new Date().toISOString(),
      granted_by: adminName
    };

    const { error } = await supabase.from('kepala_stasiun_access').insert([payload]);

    if (error) {
      console.error('[SUPABASE ERROR] Error granting kepsta access:', error);
      return { success: false, message: 'Gagal memberikan hak akses Kepala Stasiun. Silakan coba lagi.' };
    }

    return { success: true, message: `Hak akses Kepala Stasiun berhasil diberikan kepada ${emp.nama}.` };
  },

  async revokeKepalaStasiunAccess(adminName: string): Promise<{ success: boolean; message: string }> {
    const { error } = await supabase
      .from('kepala_stasiun_access')
      .update({
        status: 'TIDAK_AKTIF',
        revoked_at: new Date().toISOString(),
        revoked_by: adminName
      })
      .eq('status', 'AKTIF');

    if (error) {
      console.error('[SUPABASE ERROR] Error revoking kepsta access:', error);
      return { success: false, message: 'Gagal mencabut hak akses Kepala Stasiun. Silakan coba lagi.' };
    }

    return { success: true, message: 'Hak akses Kepala Stasiun berhasil dicabut.' };
  },

  // --------------------------------------------------------------------------
  // 7a3. HAK KATIM & KASUBAG TU (fitur Pengajuan Cuti)
  // --------------------------------------------------------------------------
  async getKatimAccessRecords(): Promise<KatimAccessRecord[]> {
    const { data, error } = await supabase
      .from('katim_access')
      .select('*')
      .order('granted_at', { ascending: false });

    if (error) {
      console.error('[SUPABASE ERROR] Error fetching katim access:', error);
      return [];
    }

    return (data || []).map((row: any) => ({
      id: row.id,
      employeeId: row.employee_id,
      employeeNama: row.employee_nama,
      employeeNip: row.employee_nip,
      employeeJabatan: row.employee_jabatan,
      tim: row.tim,
      jenis: (row.jenis || 'DEFINITIF') as JenisPejabat,
      status: row.status,
      grantedAt: row.granted_at,
      grantedBy: row.granted_by,
      revokedAt: row.revoked_at,
      revokedBy: row.revoked_by
    }));
  },

  /** Hanya 1 Katim AKTIF per tim: hak yang sedang aktif di tim itu dicabut dulu, lalu hak baru diberikan. */
  async grantKatimAccess(emp: Pegawai, tim: string, jenis: JenisPejabat, adminName: string): Promise<{ success: boolean; message: string }> {
    const { error: revokeError } = await supabase
      .from('katim_access')
      .update({ status: 'TIDAK_AKTIF', revoked_at: new Date().toISOString(), revoked_by: adminName })
      .eq('tim', tim)
      .eq('status', 'AKTIF');

    if (revokeError) {
      console.error('[SUPABASE ERROR] Error revoking previous katim access:', revokeError);
      return { success: false, message: 'Gagal memperbarui hak Katim. Pastikan migration 004 sudah dijalankan di Supabase.' };
    }

    const { error } = await supabase.from('katim_access').insert([{
      id: `KATIM_${Date.now()}`,
      employee_id: emp.id,
      employee_nama: emp.nama,
      employee_nip: emp.nip,
      employee_jabatan: emp.jabatan || '',
      tim,
      jenis,
      status: 'AKTIF',
      granted_at: new Date().toISOString(),
      granted_by: adminName
    }]);

    if (error) {
      console.error('[SUPABASE ERROR] Error granting katim access:', error);
      return { success: false, message: 'Gagal memberikan hak akses Katim. Silakan coba lagi.' };
    }

    return { success: true, message: `${emp.nama} sekarang menjadi ${jenis === 'PLH' ? 'Plh. ' : ''}Katim untuk tim "${tim}".` };
  },

  async revokeKatimAccess(recordId: string, adminName: string): Promise<{ success: boolean; message: string }> {
    const { error } = await supabase
      .from('katim_access')
      .update({ status: 'TIDAK_AKTIF', revoked_at: new Date().toISOString(), revoked_by: adminName })
      .eq('id', recordId);

    if (error) {
      console.error('[SUPABASE ERROR] Error revoking katim access:', error);
      return { success: false, message: 'Gagal mencabut hak akses Katim. Silakan coba lagi.' };
    }
    return { success: true, message: 'Hak akses Katim berhasil dicabut.' };
  },

  async getKasubagAccessRecords(): Promise<KasubagAccessRecord[]> {
    const { data, error } = await supabase
      .from('kasubag_access')
      .select('*')
      .order('granted_at', { ascending: false });

    if (error) {
      console.error('[SUPABASE ERROR] Error fetching kasubag access:', error);
      return [];
    }

    return (data || []).map((row: any) => ({
      id: row.id,
      employeeId: row.employee_id,
      employeeNama: row.employee_nama,
      employeeNip: row.employee_nip,
      employeeJabatan: row.employee_jabatan,
      jenis: (row.jenis || 'DEFINITIF') as JenisPejabat,
      status: row.status,
      grantedAt: row.granted_at,
      grantedBy: row.granted_by,
      revokedAt: row.revoked_at,
      revokedBy: row.revoked_by
    }));
  },

  /** Hanya 1 pemegang AKTIF: hak yang sedang aktif dicabut dulu, lalu hak baru diberikan. */
  async grantKasubagAccess(emp: Pegawai, jenis: JenisPejabat, adminName: string): Promise<{ success: boolean; message: string }> {
    const { error: revokeError } = await supabase
      .from('kasubag_access')
      .update({ status: 'TIDAK_AKTIF', revoked_at: new Date().toISOString(), revoked_by: adminName })
      .eq('status', 'AKTIF');

    if (revokeError) {
      console.error('[SUPABASE ERROR] Error revoking previous kasubag access:', revokeError);
      return { success: false, message: 'Gagal memperbarui hak akses Kasubag TU. Pastikan migration 004 sudah dijalankan di Supabase.' };
    }

    const { error } = await supabase.from('kasubag_access').insert([{
      id: `KASUBAG_${Date.now()}`,
      employee_id: emp.id,
      employee_nama: emp.nama,
      employee_nip: emp.nip,
      employee_jabatan: emp.jabatan || '',
      jenis,
      status: 'AKTIF',
      granted_at: new Date().toISOString(),
      granted_by: adminName
    }]);

    if (error) {
      console.error('[SUPABASE ERROR] Error granting kasubag access:', error);
      return { success: false, message: 'Gagal memberikan hak akses Kasubag TU. Silakan coba lagi.' };
    }
    return { success: true, message: `${emp.nama} sekarang menjadi ${jenis === 'PLH' ? 'Plh. ' : ''}Kasubag Tata Usaha.` };
  },

  async revokeKasubagAccess(adminName: string): Promise<{ success: boolean; message: string }> {
    const { error } = await supabase
      .from('kasubag_access')
      .update({ status: 'TIDAK_AKTIF', revoked_at: new Date().toISOString(), revoked_by: adminName })
      .eq('status', 'AKTIF');

    if (error) {
      console.error('[SUPABASE ERROR] Error revoking kasubag access:', error);
      return { success: false, message: 'Gagal mencabut hak akses Kasubag TU. Silakan coba lagi.' };
    }
    return { success: true, message: 'Hak akses Kasubag TU berhasil dicabut.' };
  },

  // --------------------------------------------------------------------------
  // 7a4. PENGAJUAN CUTI (kalender, saldo, pengajuan, riwayat, tanda tangan)
  // --------------------------------------------------------------------------
  // Kolom daftar TANPA tanda tangan (gambar besar) supaya sinkronisasi berkala tetap ringan.
  _cutiCols: 'id,employee_id,nama,nip,jabatan,unit_kerja,tim,status_pegawai,jenis,alasan,tujuan,tanggal_mulai,tanggal_selesai,tanggal_potong,jumlah_hari,cuti_sebelumnya,no_hp,lampiran_url,lampiran_nama,status,katim_id,katim_nama,katim_nip,katim_jabatan,katim_jenis,katim_at,katim_catatan,nomor_surat,tanggal_surat,admin_nama,admin_at,catatan_admin,tte_kasubag_at,tte_kepsta_at,keputusan_kasubag,keputusan_kepsta,link_drive,dikunci,kasubag_nama,kasubag_nip,kasubag_plh,kepsta_nama,kepsta_nip,kepsta_plh,created_at,updated_at',

  _mapCuti(row: any): PengajuanCuti {
    return {
      id: row.id,
      employeeId: row.employee_id,
      nama: row.nama,
      nip: row.nip,
      jabatan: row.jabatan || '',
      unitKerja: row.unit_kerja || '',
      tim: row.tim || '',
      statusPegawai: row.status_pegawai || '',
      jenis: row.jenis,
      alasan: row.alasan || '',
      tujuan: row.tujuan || '',
      tanggalMulai: row.tanggal_mulai,
      tanggalSelesai: row.tanggal_selesai,
      tanggalPotong: Array.isArray(row.tanggal_potong) ? row.tanggal_potong : [],
      jumlahHari: row.jumlah_hari || 0,
      cutiSebelumnya: row.cuti_sebelumnya || '-',
      noHp: row.no_hp || '',
      lampiranUrl: row.lampiran_url || undefined,
      lampiranNama: row.lampiran_nama || undefined,
      ttdPegawai: row.ttd_pegawai || undefined,
      status: row.status,
      katimId: row.katim_id || undefined,
      katimNama: row.katim_nama || undefined,
      katimNip: row.katim_nip || undefined,
      katimJabatan: row.katim_jabatan || undefined,
      katimJenis: row.katim_jenis || undefined,
      katimAt: row.katim_at || undefined,
      katimCatatan: row.katim_catatan || undefined,
      ttdKatim: row.ttd_katim || undefined,
      nomorSurat: row.nomor_surat || undefined,
      tanggalSurat: row.tanggal_surat || undefined,
      adminNama: row.admin_nama || undefined,
      adminAt: row.admin_at || undefined,
      catatanAdmin: row.catatan_admin || undefined,
      tteKasubagAt: row.tte_kasubag_at || undefined,
      tteKepsatAt: row.tte_kepsta_at || undefined,
      keputusanKasubag: row.keputusan_kasubag || undefined,
      keputusanKepsta: row.keputusan_kepsta || undefined,
      linkDrive: row.link_drive || undefined,
      dikunci: !!row.dikunci,
      kasubagNama: row.kasubag_nama || undefined,
      kasubagNip: row.kasubag_nip || undefined,
      kasubagPlh: !!row.kasubag_plh,
      kepstaNama: row.kepsta_nama || undefined,
      kepstaNip: row.kepsta_nip || undefined,
      kepstaPlh: !!row.kepsta_plh,
      sumber: row.sumber === 'MANUAL' ? 'MANUAL' : 'APLIKASI',
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  },

  async getLiburNasional(): Promise<LiburNasional[]> {
    const { data, error } = await supabase.from('libur_nasional').select('*').order('tanggal', { ascending: true });
    if (error) { console.error('[SUPABASE ERROR] Error fetching libur_nasional:', error); return []; }
    return (data || []).map((r: any) => ({ tanggal: r.tanggal, keterangan: r.keterangan, jenis: r.jenis }));
  },

  async saveLiburNasional(l: LiburNasional): Promise<boolean> {
    const { error } = await supabase.from('libur_nasional').upsert([{ tanggal: l.tanggal, keterangan: l.keterangan, jenis: l.jenis }]);
    if (error) { console.error('[SUPABASE ERROR] Error saving libur:', error); return false; }
    return true;
  },

  async deleteLiburNasional(tanggal: string): Promise<boolean> {
    const { error } = await supabase.from('libur_nasional').delete().eq('tanggal', tanggal);
    if (error) { console.error('[SUPABASE ERROR] Error deleting libur:', error); return false; }
    return true;
  },

  async getSaldoCutiAwal(employeeId?: string): Promise<SaldoCutiAwal[]> {
    let q = supabase.from('saldo_cuti_awal').select('*');
    if (employeeId) q = q.eq('employee_id', employeeId);
    const { data, error } = await q;
    if (error) { console.error('[SUPABASE ERROR] Error fetching saldo_cuti_awal:', error); return []; }
    return (data || []).map((r: any) => ({
      id: r.id, employeeId: r.employee_id, tahun: r.tahun,
      bawaan: Number(r.bawaan) || 0, terpakai: Number(r.terpakai) || 0, tambahan: Number(r.tambahan) || 0,
      catatan: r.catatan || undefined, updatedBy: r.updated_by || undefined, updatedAt: r.updated_at || undefined
    }));
  },

  /** Simpan saldo awal + catat setiap perubahan ke saldo_cuti_log. Hanya baris yang benar-benar berubah yang dicatat. */
  async upsertSaldoCutiAwal(
    rows: Array<Omit<SaldoCutiAwal, 'id'>>, adminName: string,
    opts: { info?: Record<string, { nama: string; nip: string }>; alasan?: string; sumber?: 'MANUAL' | 'IMPORT' } = {}
  ): Promise<{ ok: boolean; logOk: boolean; berubah: number }> {
    if (rows.length === 0) return { ok: true, logOk: true, berubah: 0 };
    const ids = Array.from(new Set(rows.map(r => r.employeeId)));
    const { data: lama } = await supabase.from('saldo_cuti_awal').select('employee_id,tahun,bawaan,terpakai,tambahan').in('employee_id', ids);
    const lamaMap = new Map<string, any>((lama || []).map((r: any) => [`${r.employee_id}|${r.tahun}`, r]));

    const payload = rows.map(r => ({
      id: `SALDO_${r.employeeId}_${r.tahun}`,
      employee_id: r.employeeId, tahun: r.tahun,
      bawaan: r.bawaan, terpakai: r.terpakai, tambahan: r.tambahan,
      catatan: r.catatan || null, updated_by: adminName, updated_at: new Date().toISOString()
    }));
    const { error } = await supabase.from('saldo_cuti_awal').upsert(payload, { onConflict: 'employee_id,tahun' });
    if (error) { console.error('[SUPABASE ERROR] Error saving saldo_cuti_awal:', error); return { ok: false, logOk: false, berubah: 0 }; }

    const logs: any[] = [];
    rows.forEach(r => {
      const o = lamaMap.get(`${r.employeeId}|${r.tahun}`);
      const sama = o && Number(o.bawaan) === r.bawaan && Number(o.terpakai) === r.terpakai && Number(o.tambahan) === r.tambahan;
      if (sama) return;
      const inf = opts.info?.[r.employeeId];
      logs.push({
        id: `SL_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        employee_id: r.employeeId, employee_nama: inf?.nama || null, employee_nip: inf?.nip || null, tahun: r.tahun,
        bawaan_lama: o ? Number(o.bawaan) : null, bawaan_baru: r.bawaan,
        terpakai_lama: o ? Number(o.terpakai) : null, terpakai_baru: r.terpakai,
        tambahan_lama: o ? Number(o.tambahan) : null, tambahan_baru: r.tambahan,
        catatan: r.catatan || null, alasan: opts.alasan || null, sumber: opts.sumber || 'MANUAL', oleh: adminName
      });
    });
    if (logs.length === 0) return { ok: true, logOk: true, berubah: 0 };
    const { error: logErr } = await supabase.from('saldo_cuti_log').insert(logs);
    if (logErr) console.error('[SUPABASE ERROR] Error writing saldo_cuti_log:', logErr);
    return { ok: true, logOk: !logErr, berubah: logs.length };
  },

  async getSaldoCutiLog(limit = 500): Promise<SaldoCutiLog[]> {
    const { data, error } = await supabase.from('saldo_cuti_log').select('*').order('created_at', { ascending: false }).limit(limit);
    if (error) { console.error('[SUPABASE ERROR] Error fetching saldo_cuti_log:', error); return []; }
    return (data || []).map((r: any) => ({
      id: r.id, employeeId: r.employee_id, nama: r.employee_nama || '', nip: r.employee_nip || '', tahun: r.tahun,
      bawaanLama: r.bawaan_lama == null ? null : Number(r.bawaan_lama), bawaanBaru: Number(r.bawaan_baru),
      terpakaiLama: r.terpakai_lama == null ? null : Number(r.terpakai_lama), terpakaiBaru: Number(r.terpakai_baru),
      tambahanLama: r.tambahan_lama == null ? null : Number(r.tambahan_lama), tambahanBaru: Number(r.tambahan_baru),
      catatan: r.catatan || undefined, alasan: r.alasan || undefined, sumber: r.sumber, oleh: r.oleh, createdAt: r.created_at
    }));
  },

  /** all = semua pengajuan (Admin). Selain itu: milik employeeId dan/atau milik tim-tim yang dipegang Katim. */
  // null = belum dicek; true/false = kolom "sumber" (migrasi 011) tersedia atau belum
  _adaKolomSumber: null as boolean | null,

  async getPengajuanCuti(filter: { all?: boolean; employeeId?: string; tims?: string[] }): Promise<PengajuanCuti[]> {
    const dasar = (Storage as any)._cutiCols as string;
    if ((Storage as any)._adaKolomSumber === null) {
      // Kode ini tetap berjalan walau SQL 011 belum dijalankan (kolom sumber belum ada).
      const uji = await supabase.from('pengajuan_cuti').select('sumber').limit(1);
      (Storage as any)._adaKolomSumber = !uji.error;
      if (uji.error) console.warn('[CUTI] Kolom "sumber" belum tersedia. Jalankan migrations/011_catat_cuti_manual.sql agar fitur Catat Cuti Manual aktif.');
    }
    const cols = (Storage as any)._adaKolomSumber ? `${dasar},sumber` : dasar;
    const queries: any[] = [];
    if (filter.all) {
      queries.push(supabase.from('pengajuan_cuti').select(cols).order('created_at', { ascending: false }));
    } else {
      if (filter.employeeId) queries.push(supabase.from('pengajuan_cuti').select(cols).eq('employee_id', filter.employeeId).order('created_at', { ascending: false }));
      if (filter.tims && filter.tims.length > 0) queries.push(supabase.from('pengajuan_cuti').select(cols).in('tim', filter.tims).order('created_at', { ascending: false }));
    }
    const results = await Promise.all(queries);
    const byId = new Map<string, PengajuanCuti>();
    for (const res of results) {
      if (res.error) { console.error('[SUPABASE ERROR] Error fetching pengajuan_cuti:', res.error); continue; }
      (res.data || []).forEach((r: any) => byId.set(r.id, (Storage as any)._mapCuti(r)));
    }
    return Array.from(byId.values()).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  },

  async getPengajuanCutiTtd(id: string): Promise<{ ttdPegawai?: string; ttdKatim?: string }> {
    // Kolom tanda tangan tidak bisa dibaca langsung; server memeriksa hak akses dulu.
    const { data, error } = await supabase.rpc('siap_ttd_pengajuan', { p_id: id });
    if (error || !data) return {};
    return { ttdPegawai: data.ttd_pegawai || undefined, ttdKatim: data.ttd_katim || undefined };
  },

  /** Kalender tim untuk pegawai biasa: siapa yang cuti (tanpa jenis/alasan — privasi). */
  async getKalenderTimSaya(): Promise<PengajuanCuti[]> {
    const { data, error } = await supabase.rpc('siap_kalender_tim_saya');
    if (error) { console.error('[SUPABASE ERROR] Error fetching kalender tim:', error); return []; }
    return (data || []).map((r: any) => ({
      ...(Storage as any)._mapCuti({ ...r, jenis: 'TAHUNAN' }),
      ringkas: true
    }));
  },

  async createPengajuanCuti(p: PengajuanCuti, ttdPegawai: string | null, ttdKatim?: string | null): Promise<{ success: boolean; message: string }> {
    const { error } = await supabase.from('pengajuan_cuti').insert([{
      id: p.id, employee_id: p.employeeId, nama: p.nama, nip: p.nip, jabatan: p.jabatan, unit_kerja: p.unitKerja,
      tim: p.tim, status_pegawai: p.statusPegawai, jenis: p.jenis, alasan: p.alasan, tujuan: p.tujuan,
      tanggal_mulai: p.tanggalMulai, tanggal_selesai: p.tanggalSelesai, tanggal_potong: p.tanggalPotong,
      jumlah_hari: p.jumlahHari, cuti_sebelumnya: p.cutiSebelumnya, no_hp: p.noHp || null,
      lampiran_url: p.lampiranUrl || null, lampiran_nama: p.lampiranNama || null, ttd_pegawai: ttdPegawai,
      status: p.status, katim_id: p.katimId || null, katim_nama: p.katimNama || null, katim_nip: p.katimNip || null,
      katim_jabatan: p.katimJabatan || null, katim_jenis: p.katimJenis || null, katim_catatan: p.katimCatatan || null,
      katim_at: p.katimAt || null, ttd_katim: ttdKatim || null
    }]);
    if (error) {
      console.error('[SUPABASE ERROR] Error creating pengajuan_cuti:', error);
      return { success: false, message: 'Gagal menyimpan pengajuan cuti. Pastikan migration 005 sudah dijalankan di Supabase.' };
    }
    await Storage.addCutiRiwayat(p.id, 'DIAJUKAN', p.nama, 'PEGAWAI', undefined);
    return { success: true, message: 'Pengajuan cuti berhasil dikirim.' };
  },

  /** Ubah status hanya bila status saat ini masih sesuai (mencegah dua orang memutuskan bersamaan). */
  async updateStatusCuti(id: string, dariStatus: StatusCuti, fields: Record<string, unknown>, aksi: string, oleh: string, peran: string, catatan?: string): Promise<{ success: boolean; message: string }> {
    const { data, error } = await supabase
      .from('pengajuan_cuti')
      .update({ ...fields, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('status', dariStatus)
      .select('id');
    if (error) {
      console.error('[SUPABASE ERROR] Error updating pengajuan_cuti:', error);
      return { success: false, message: 'Gagal memperbarui pengajuan. Silakan coba lagi.' };
    }
    if (!data || data.length === 0) {
      return { success: false, message: 'Status pengajuan sudah berubah (mungkin sudah diproses pihak lain). Muat ulang halaman.' };
    }
    await Storage.addCutiRiwayat(id, aksi, oleh, peran, catatan);
    return { success: true, message: 'Berhasil.' };
  },

  /**
   * Admin mencatat cuti yang SUDAH DISETUJUI di luar aplikasi (migrasi 011).
   * Langsung berstatus SELESAI: tampil di kalender & memotong saldo, tanpa PDF/TTE.
   */
  async catatCutiManual(p: PengajuanCuti, adminNama: string, dasar: string, sudahDisetujui = true): Promise<{ success: boolean; message: string }> {
    const { error } = await supabase.from('pengajuan_cuti').insert([{
      id: p.id, employee_id: p.employeeId, nama: p.nama, nip: p.nip, jabatan: p.jabatan, unit_kerja: p.unitKerja,
      tim: p.tim, status_pegawai: p.statusPegawai, jenis: p.jenis, alasan: p.alasan || null, tujuan: null,
      tanggal_mulai: p.tanggalMulai, tanggal_selesai: p.tanggalSelesai, tanggal_potong: p.tanggalPotong,
      jumlah_hari: p.jumlahHari, cuti_sebelumnya: '-', no_hp: null,
      status: sudahDisetujui ? 'SELESAI' : 'MENUNGGU_TTE', sumber: 'MANUAL',
      nomor_surat: p.nomorSurat || null, tanggal_surat: p.tanggalSurat || null,
      admin_nama: adminNama, admin_at: new Date().toISOString(), catatan_admin: dasar, dikunci: true
    }]);
    if (error) {
      console.error('[SUPABASE ERROR] Gagal mencatat cuti manual:', error);
      const belum011 = /sumber/i.test(error.message || '');
      return { success: false, message: belum011
        ? 'Kolom penanda belum ada di database. Jalankan migrations/011_catat_cuti_manual.sql terlebih dahulu.'
        : 'Gagal menyimpan catatan cuti. Coba lagi.' };
    }
    await Storage.addCutiRiwayat(p.id, sudahDisetujui ? 'DICATAT_MANUAL' : 'DICATAT_MANUAL_MENUNGGU', adminNama, 'ADMIN_SDM', dasar);
    return { success: true, message: 'Cuti berhasil dicatat.' };
  },

  async addCutiRiwayat(pengajuanId: string, aksi: string, oleh: string, peran?: string, catatan?: string): Promise<void> {
    const { error } = await supabase.from('cuti_riwayat').insert([{
      id: `CR_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      pengajuan_id: pengajuanId, aksi, oleh, peran: peran || null, catatan: catatan || null
    }]);
    if (error) console.error('[SUPABASE ERROR] Error adding cuti_riwayat:', error);
  },

  async getCutiRiwayat(pengajuanId: string): Promise<CutiRiwayat[]> {
    const { data, error } = await supabase.from('cuti_riwayat').select('*').eq('pengajuan_id', pengajuanId).order('created_at', { ascending: true });
    if (error) { console.error('[SUPABASE ERROR] Error fetching cuti_riwayat:', error); return []; }
    return (data || []).map((r: any) => ({ id: r.id, pengajuanId: r.pengajuan_id, aksi: r.aksi, oleh: r.oleh, peran: r.peran || undefined, catatan: r.catatan || undefined, createdAt: r.created_at }));
  },

  async getTandaTangan(employeeId: string): Promise<string | null> {
    const { data, error } = await supabase.from('tanda_tangan_pegawai').select('data_url').eq('employee_id', employeeId).maybeSingle();
    if (error) { console.error('[SUPABASE ERROR] Error fetching tanda tangan:', error); return null; }
    return data?.data_url || null;
  },

  async saveTandaTangan(employeeId: string, dataUrl: string): Promise<boolean> {
    const { error } = await supabase.from('tanda_tangan_pegawai').upsert([{ employee_id: employeeId, data_url: dataUrl, updated_at: new Date().toISOString() }]);
    if (error) { console.error('[SUPABASE ERROR] Error saving tanda tangan:', error); return false; }
    return true;
  },

  async updatePegawaiNoHp(employeeId: string, noHp: string): Promise<boolean> {
    const { error } = await supabase.from('pegawai').update({ no_hp: noHp || null }).eq('id', employeeId);
    if (error) { console.error('[SUPABASE ERROR] Error updating no_hp:', error); return false; }
    return true;
  },

  // --------------------------------------------------------------------------
  // 7b. APP SETTINGS (toggle on/off yang bisa diubah dari halaman Pengaturan,
  //     tanpa perlu edit kode / deploy ulang. Contoh: buka/tutup batasan
  //     tanggal mundur pada form Pengajuan Pelatihan)
  // --------------------------------------------------------------------------
  async getAppSetting(key: string): Promise<string | null> {
    const { data, error } = await supabase
      .from('app_settings')
      .select('value')
      .eq('key', key)
      .maybeSingle();

    if (error) {
      console.error(`[SUPABASE ERROR] Gagal mengambil setting "${key}":`, error);
      return null;
    }

    return data?.value ?? null;
  },

  async setAppSetting(key: string, value: string, adminName: string): Promise<{ success: boolean; message: string }> {
    const { error } = await supabase
      .from('app_settings')
      .upsert({
        key,
        value,
        updated_at: new Date().toISOString(),
        updated_by: adminName
      });

    if (error) {
      console.error(`[SUPABASE ERROR] Gagal menyimpan setting "${key}":`, error);
      return { success: false, message: `Gagal menyimpan pengaturan: ${error.message}` };
    }

    return { success: true, message: 'Pengaturan berhasil disimpan.' };
  },

  // --------------------------------------------------------------------------
  // 8. BACKUP & FACTORY RESET
  // --------------------------------------------------------------------------
  /**
   * Mengambil seluruh isi database (real data dari Supabase, bukan localStorage)
   * untuk keperluan Ekspor Backup Data di SettingsView.
   */
  async exportFullBackup(): Promise<Record<string, unknown>> {
    const [pegawai, users, submissions, approvalHistory, auditLogs, certificates, kepstaAccess] = await Promise.all([
      this.getPegawai(),
      this.getUsers(),
      this.getSubmissions(),
      this.getApprovalHistory(),
      this.getAuditLogs(),
      this.getCertificates(),
      this.getKepalaStasiunAccessRecords()
    ]);

    return {
      exportedAt: new Date().toISOString(),
      source: 'SIAP TVRI Sumsel - Supabase',
      pegawai,
      users,
      submissions,
      approvalHistory,
      auditLogs,
      certificates,
      kepalaStasiunAccess: kepstaAccess
    };
  },

  /**
   * Menghapus SELURUH data transaksional & pegawai pada database Supabase.
   * SANGAT DESTRUKTIF — hanya dipanggil dari SettingsView setelah melewati
   * flag `VITE_ENABLE_FACTORY_RESET=true` dan konfirmasi mengetik "RESET" oleh Admin.
   * Akun 'users_account' TIDAK dihapus otomatis agar Admin tidak terkunci dari sistemnya sendiri.
   */
  async factoryReset(): Promise<{ success: boolean; message: string }> {
    const tables = [
      'approval_history',
      'audit_logs',
      'sertifikat_pelatihan',
      'pengajuan_pelatihan',
      'kepala_stasiun_access',
      'pegawai'
    ];

    for (const table of tables) {
      // Trik "delete all rows": kolom id pasti tidak pernah kosong string ''
      const { error } = await supabase.from(table).delete().neq('id', '');
      if (error) {
        console.error(`[SUPABASE ERROR] Gagal reset tabel ${table}:`, error);
        return { success: false, message: `Gagal mereset tabel "${table}": ${error.message}` };
      }
    }

    return { success: true, message: 'Seluruh data pegawai, pengajuan, sertifikat, dan riwayat berhasil direset ke kondisi kosong.' };
  }
};