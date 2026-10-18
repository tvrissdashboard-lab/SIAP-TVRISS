import { supabase } from './supabase';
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
  LogbookHarian,
  LogbookKegiatan,
  AdminUnorAccessRecord
} from '../types';

// ============================================================================
// HELPER FUNCTIONS (HASHING, PASSWORD, BIRTH DATE PARSER)
// ============================================================================

// Pure Standard SHA-256 Hashing Algorithm
export function sha256(ascii: string): string {
  function rightRotate(value: number, amount: number) {
    return (value >>> amount) | (value << (32 - amount));
  }
  const lengthProperty = 'length';
  let i, j;
  let result = '';
  const words: number[] = [];
  const asciiLength = ascii[lengthProperty] * 8;
  let hash = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
  ];
  const k = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];
  for (i = 0; i < ascii[lengthProperty]; i++) {
    j = ascii.charCodeAt(i);
    words[i >> 2] |= j << ((3 - (i % 4)) * 8);
  }
  words[ascii[lengthProperty] >> 2] |= 0x80 << ((3 - (ascii[lengthProperty] % 4)) * 8);
  words[(((ascii[lengthProperty] + 8) >> 6) << 4) + 15] = asciiLength;
  for (i = 0; i < words[lengthProperty]; i += 16) {
    const w = words.slice(i, i + 16);
    const oldHash = hash.slice(0);
    for (j = 0; j < 64; j++) {
      const w15 = w[j - 15], w2 = w[j - 2];
      const s0 = rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3);
      const s1 = rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10);
      w[j] = (j < 16) ? w[j] : (w[j - 16] + s0 + w[j - 7] + s1) | 0;
      const a = hash[0], e = hash[4];
      const temp1 = hash[7] + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) + k[j] + (w[j] | 0);
      const temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
      hash = [(temp1 + temp2) | 0, hash[0], hash[1], hash[2], (hash[3] + temp1) | 0, hash[4], hash[5], hash[6]];
    }
    for (j = 0; j < 8; j++) {
      hash[j] = (hash[j] + oldHash[j]) | 0;
    }
  }
  for (j = 0; j < 8; j++) {
    for (i = 3; i >= 0; i--) {
      const b = (hash[j] >> (i * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

export function hashPassword(text: string): string {
  return sha256(text);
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

export const Storage = {
  // Sync Initialization
  async init() {
    console.log('[SUPABASE STORAGE] Connected & Active.');
  },

  // --------------------------------------------------------------------------
  // 0. FILE UPLOAD (Supabase Storage Bucket)
  // --------------------------------------------------------------------------
  async uploadCertificateFile(file: File, employeeId: string): Promise<{ url: string | null; error: string | null }> {
    const fileExt = file.name.split('.').pop()?.toLowerCase() || 'pdf';
    const safeFileName = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${fileExt}`;
    const filePath = `${employeeId}/${safeFileName}`;

    const { error: uploadError } = await supabase
      .storage
      .from('sertifikat-pelatihan')
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: false,
        contentType: file.type || undefined
      });

    if (uploadError) {
      console.error('[SUPABASE ERROR] Error uploading certificate file:', uploadError);
      return { url: null, error: uploadError.message || 'Gagal mengunggah file ke server.' };
    }

    const { data: publicUrlData } = supabase
      .storage
      .from('sertifikat-pelatihan')
      .getPublicUrl(filePath);

    if (!publicUrlData?.publicUrl) {
      return { url: null, error: 'File terunggah tetapi URL publik tidak ditemukan.' };
    }

    return { url: publicUrlData.publicUrl, error: null };
  },

  async uploadLampiranFile(file: File, employeeId: string): Promise<{ url: string | null; error: string | null }> {
    const fileExt = file.name.split('.').pop()?.toLowerCase() || 'pdf';
    const safeFileName = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${fileExt}`;
    const filePath = `${employeeId}/${safeFileName}`;

    const { error: uploadError } = await supabase
      .storage
      .from('lampiran-pengajuan')
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: false,
        contentType: file.type || undefined
      });

    if (uploadError) {
      console.error('[SUPABASE ERROR] Error uploading lampiran file:', uploadError);
      return { url: null, error: uploadError.message || 'Gagal mengunggah lampiran ke server.' };
    }

    const { data: publicUrlData } = supabase
      .storage
      .from('lampiran-pengajuan')
      .getPublicUrl(filePath);

    if (!publicUrlData?.publicUrl) {
      return { url: null, error: 'Lampiran terunggah tetapi URL publik tidak ditemukan.' };
    }

    return { url: publicUrlData.publicUrl, error: null };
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
      kelompokRekap: row.kelompok_rekap || row.unit_kerja,
      email: row.email,
      aktif: row.aktif ?? true,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at
    }));
  },

  async savePegawai(pegawai: Pegawai): Promise<Pegawai | null> {
    const dbPayload = {
      id: pegawai.id,
      nip: pegawai.nip,
      nama: pegawai.nama,
      tanggal_lahir: pegawai.tanggalLahir,
      jabatan: pegawai.jabatan,
      gol_pangkat: pegawai.golPangkat,
      status_pegawai: pegawai.statusPegawai,
      unit_kerja: pegawai.unitKerja,
      kelompok_rekap: pegawai.kelompokRekap || pegawai.unitKerja,
      email: pegawai.email,
      aktif: pegawai.aktif,
      updated_at: new Date().toISOString()
    };

    const { error } = await supabase.from('pegawai').upsert([dbPayload]);

    if (error) {
      console.error('[SUPABASE ERROR] Error saving pegawai:', error);
      return null;
    }

    // Auto-sync UserAccount for this pegawai
    const defaultPass = generateDefaultPassword(pegawai.tanggalLahir, pegawai.nip);
    const userPayload = {
      id: `USR_${pegawai.id}`,
      employee_id: pegawai.id,
      username: pegawai.nip,
      password_hash: sha256(defaultPass),
      role: 'PEGAWAI',
      is_first_login: true,
      is_active: pegawai.aktif !== false
    };

    await supabase.from('users_account').upsert([userPayload], { onConflict: 'username' });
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
  // 2. USERS ACCOUNT & AUTH
  // --------------------------------------------------------------------------
  async getUsers(): Promise<UserAccount[]> {
    const { data, error } = await supabase.from('users_account').select('*');

    if (error) {
      console.error('[SUPABASE ERROR] Error fetching users:', error);
      return [];
    }

    return (data || []).map((row: any) => ({
      id: row.id,
      employeeId: row.employee_id || '',
      username: row.username,
      passwordHash: row.password_hash,
      role: row.role,
      isFirstLogin: row.is_first_login ?? false,
      mustChangePassword: row.must_change_password ?? false,
      isActive: row.is_active ?? true,
      lastLogin: row.last_login,
      createdAt: row.created_at
    }));
  },

  async saveUser(user: UserAccount): Promise<boolean> {
    const payload = {
      id: user.id,
      employee_id: user.employeeId || null,
      username: user.username,
      password_hash: user.passwordHash,
      role: user.role,
      is_first_login: user.isFirstLogin,
      must_change_password: user.mustChangePassword,
      is_active: user.isActive,
      last_login: user.lastLogin
    };

    const { error } = await supabase.from('users_account').upsert([payload]);
    if (error) {
      console.error('[SUPABASE ERROR] Error saving user:', error);
      return false;
    }
    return true;
  },

  async changeUserPassword(
    userId: string,
    oldPass: string,
    newPass: string,
    isMandatory: boolean = false
  ): Promise<{ success: boolean; message: string }> {
    const users = await this.getUsers();
    const user = users.find(u => u.id === userId);

    if (!user) {
      return { success: false, message: 'Akun pengguna tidak ditemukan.' };
    }

    if (!isMandatory) {
      // CATATAN KEAMANAN (diperbaiki 2026-08-18): sebelumnya '1234' dan 'admin'
      // berlaku sebagai "password lama" universal yang lolos verifikasi untuk
      // akun manapun, artinya siapa saja bisa mengganti password akun orang
      // lain tanpa tahu password aslinya. Sudah dihapus.
      const oldHash = hashPassword(oldPass.trim());
      const isOldMatch = user.passwordHash === oldHash;
      if (!isOldMatch) {
        return { success: false, message: 'Password lama yang Anda masukkan tidak sesuai.' };
      }
    }

    if (newPass.length < 8) {
      return { success: false, message: 'Password baru minimal 8 karakter.' };
    }

    const newHash = hashPassword(newPass.trim());
    if (newHash === user.passwordHash || newPass.trim() === oldPass.trim()) {
      return { success: false, message: 'Password baru tidak boleh sama dengan password lama.' };
    }

    user.passwordHash = newHash;
    user.isFirstLogin = false;
    user.mustChangePassword = false;

    await this.saveUser(user);

    await this.addAuditLog({
      userId: user.id,
      userName: user.username,
      action: 'CHANGE_PASSWORD',
      module: 'AUTH',
      description: 'Pengguna berhasil memperbarui password akun',
      status: 'SUCCESS'
    });

    return {
      success: true,
      message: 'Password berhasil diperbarui. Silakan login kembali menggunakan password baru Anda.'
    };
  },

  async resetUserPasswordByAdmin(
    employeeId: string,
    adminName: string = 'Admin'
  ): Promise<{ success: boolean; temporaryPassword: string; message: string }> {
    const pegawaiList = await this.getPegawai();
    const emp = pegawaiList.find(p => p.id === employeeId || p.nip === employeeId);

    if (!emp) {
      return { success: false, temporaryPassword: '', message: 'Pegawai tidak ditemukan.' };
    }

    const tempPass = generateDefaultPassword(emp.tanggalLahir, emp.nip);
    const tempHash = hashPassword(tempPass);

    const { error } = await supabase
      .from('users_account')
      .update({
        password_hash: tempHash,
        must_change_password: true,
        is_first_login: true
      })
      .eq('employee_id', emp.id);

    if (error) {
      console.error('[SUPABASE ERROR] Reset password error:', error);
      return { success: false, temporaryPassword: '', message: 'Gagal mereset password di database.' };
    }

    await this.addAuditLog({
      userId: emp.id,
      userName: adminName,
      action: 'RESET_PASSWORD_ADMIN',
      module: 'PEGAWAI',
      description: `Admin mereset password akun pegawai ${emp.nama} (NIP: ${emp.nip}). Password sementara: ${tempPass}`,
      status: 'SUCCESS'
    });

    return {
      success: true,
      temporaryPassword: tempPass,
      message: `Password akun pegawai ${emp.nama} berhasil di-reset.`
    };
  },

  async adminSetPegawaiPassword(
    employeeId: string,
    newPassword: string,
    adminName: string = 'Admin'
  ): Promise<{ success: boolean; message: string }> {
    if (!newPassword || newPassword.trim().length < 8) {
      return { success: false, message: 'Password baru minimal 8 karakter.' };
    }

    const newHash = hashPassword(newPassword.trim());
    const { error } = await supabase
      .from('users_account')
      .update({
        password_hash: newHash,
        is_first_login: false,
        must_change_password: false
      })
      .eq('employee_id', employeeId);

    if (error) {
      console.error('[SUPABASE ERROR] Admin set password error:', error);
      return { success: false, message: 'Gagal memperbarui password di database.' };
    }

    await this.addAuditLog({
      userId: employeeId,
      userName: adminName,
      action: 'ADMIN_CHANGE_PASSWORD',
      module: 'MANAJEMEN_PASSWORD',
      description: `Admin (${adminName}) memperbarui password akun pegawai (ID: ${employeeId})`,
      status: 'SUCCESS'
    });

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
  // pruneAuditLogs di bawah) — supaya tabel ini tidak terus membesar tanpa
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
      ip_address: log.ipAddress || '192.168.10.42',
      browser: log.browser || 'Google Chrome',
      role: log.role
    };

    const { error } = await supabase.from('audit_logs').insert([payload]);
    if (error) {
      console.error('[SUPABASE ERROR] Error adding audit log:', error);
      return false;
    }

    // Jaga jumlah baris tetap di bawah AUDIT_LOG_MAX_ROWS — hapus yang
    // paling lama kalau sudah kelebihan. Dijalankan tiap kali insert supaya
    // tabel tidak pernah tumbuh tanpa batas; kalau gagal, tidak masalah
    // (best-effort), insert log utama di atas tetap berhasil.
    this.pruneAuditLogs().catch(() => {});

    return true;
  },

  async pruneAuditLogs(): Promise<void> {
    const maxRows = this.AUDIT_LOG_MAX_ROWS;
    const { count, error: countError } = await supabase
      .from('audit_logs')
      .select('id', { count: 'exact', head: true });

    if (countError || count === null || count === undefined || count <= maxRows) {
      return;
    }

    const excess = count - maxRows;
    const { data: oldestRows, error: fetchError } = await supabase
      .from('audit_logs')
      .select('id')
      .order('id', { ascending: true }) // paling lama dulu
      .limit(excess);

    if (fetchError || !oldestRows || oldestRows.length === 0) {
      return;
    }

    const idsToDelete = oldestRows.map((r: any) => r.id);
    const { error: deleteError } = await supabase.from('audit_logs').delete().in('id', idsToDelete);
    if (deleteError) {
      console.error('[SUPABASE ERROR] Error pruning audit logs:', deleteError);
    }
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
  // 7a2. ADMIN UNOR SPECIAL PRIVILEGE (rekap logbook per Kelompok Rekap)
  // --------------------------------------------------------------------------
  async getAdminUnorAccessRecords(): Promise<AdminUnorAccessRecord[]> {
    const { data, error } = await supabase
      .from('admin_unor_access')
      .select('*')
      .order('granted_at', { ascending: false });

    if (error) {
      console.error('[SUPABASE ERROR] Error fetching admin unor access:', error);
      return [];
    }

    return (data || []).map((row: any) => ({
      id: row.id,
      employeeId: row.employee_id,
      employeeNama: row.employee_nama,
      employeeNip: row.employee_nip,
      employeeJabatan: row.employee_jabatan,
      kelompokRekap: row.kelompok_rekap,
      status: row.status,
      grantedAt: row.granted_at,
      grantedBy: row.granted_by,
      revokedAt: row.revoked_at,
      revokedBy: row.revoked_by
    }));
  },

  async grantAdminUnorAccess(emp: Pegawai, kelompokRekap: string, adminName: string): Promise<{ success: boolean; message: string }> {
    const payload = {
      id: `ADMINUNOR_${Date.now()}`,
      employee_id: emp.id,
      employee_nama: emp.nama,
      employee_nip: emp.nip,
      employee_jabatan: emp.jabatan || '',
      kelompok_rekap: kelompokRekap,
      status: 'AKTIF',
      granted_at: new Date().toISOString(),
      granted_by: adminName
    };

    const { error } = await supabase.from('admin_unor_access').insert([payload]);

    if (error) {
      console.error('[SUPABASE ERROR] Error granting admin unor access:', error);
      return { success: false, message: 'Gagal memberikan hak akses Admin Unor. Silakan coba lagi.' };
    }

    return { success: true, message: `Hak akses rekap "${kelompokRekap}" berhasil diberikan kepada ${emp.nama}.` };
  },

  async revokeAdminUnorAccess(recordId: string, adminName: string): Promise<{ success: boolean; message: string }> {
    const { error } = await supabase
      .from('admin_unor_access')
      .update({
        status: 'TIDAK_AKTIF',
        revoked_at: new Date().toISOString(),
        revoked_by: adminName
      })
      .eq('id', recordId);

    if (error) {
      console.error('[SUPABASE ERROR] Error revoking admin unor access:', error);
      return { success: false, message: 'Gagal mencabut hak akses Admin Unor. Silakan coba lagi.' };
    }

    return { success: true, message: 'Hak akses Admin Unor berhasil dicabut.' };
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
  // 7c. LOGBOOK HARIAN (REALISASI BEZZETING)
  // --------------------------------------------------------------------------
  /** Ambil (atau null jika belum ada) record harian pegawai untuk 1 tanggal tertentu. */
  async getLogbookHarian(employeeId: string, tanggal: string): Promise<LogbookHarian | null> {
    const { data, error } = await supabase
      .from('logbook_harian')
      .select('*')
      .eq('employee_id', employeeId)
      .eq('tanggal', tanggal)
      .maybeSingle();

    if (error) {
      console.error('[SUPABASE ERROR] Error fetching logbook_harian:', error);
      return null;
    }
    if (!data) return null;

    return {
      id: data.id,
      employeeId: data.employee_id,
      tanggal: data.tanggal,
      linkEviden: data.link_eviden ?? undefined,
      createdAt: data.created_at,
      updatedAt: data.updated_at
    };
  },

  /** Riwayat record harian milik 1 pegawai (untuk halaman riwayat/rekap, dipakai mulai tahap A4). */
  async getLogbookHarianForEmployee(employeeId: string): Promise<LogbookHarian[]> {
    const { data, error } = await supabase
      .from('logbook_harian')
      .select('*')
      .eq('employee_id', employeeId)
      .order('tanggal', { ascending: false });

    if (error) {
      console.error('[SUPABASE ERROR] Error fetching logbook_harian list:', error);
      return [];
    }

    return (data || []).map((row: any) => ({
      id: row.id,
      employeeId: row.employee_id,
      tanggal: row.tanggal,
      linkEviden: row.link_eviden ?? undefined,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }));
  },

  /**
   * Pastikan record logbook_harian untuk (employeeId, tanggal) ada, lalu kembalikan.
   * Dipanggil otomatis saat pegawai pertama kali submit kegiatan di tanggal tsb,
   * atau saat menyimpan link eviden harian.
   */
  async ensureLogbookHarian(employeeId: string, tanggal: string): Promise<LogbookHarian | null> {
    const existing = await this.getLogbookHarian(employeeId, tanggal);
    if (existing) return existing;

    const payload = {
      id: `LOGH_${employeeId}_${tanggal}`,
      employee_id: employeeId,
      tanggal,
      updated_at: new Date().toISOString()
    };

    const { error } = await supabase.from('logbook_harian').upsert([payload], { onConflict: 'employee_id,tanggal' });
    if (error) {
      console.error('[SUPABASE ERROR] Error creating logbook_harian:', error);
      return null;
    }
    return this.getLogbookHarian(employeeId, tanggal);
  },

  /** Simpan/perbarui link eviden harian (1 link untuk seluruh kegiatan di tanggal tsb). */
  async saveLogbookLinkEviden(employeeId: string, tanggal: string, linkEviden: string): Promise<boolean> {
    await this.ensureLogbookHarian(employeeId, tanggal);

    const { error } = await supabase
      .from('logbook_harian')
      .update({ link_eviden: linkEviden, updated_at: new Date().toISOString() })
      .eq('employee_id', employeeId)
      .eq('tanggal', tanggal);

    if (error) {
      console.error('[SUPABASE ERROR] Error saving link eviden:', error);
      return false;
    }
    return true;
  },

  /** Semua baris kegiatan untuk 1 logbook_harian_id, terurut berdasarkan jam mulai. */
  async getLogbookKegiatan(logbookHarianId: string): Promise<LogbookKegiatan[]> {
    const { data, error } = await supabase
      .from('logbook_kegiatan')
      .select('*')
      .eq('logbook_harian_id', logbookHarianId)
      .order('jam_mulai', { ascending: true });

    if (error) {
      console.error('[SUPABASE ERROR] Error fetching logbook_kegiatan:', error);
      return [];
    }

    return (data || []).map((row: any) => ({
      id: row.id,
      logbookHarianId: row.logbook_harian_id,
      jamMulai: (row.jam_mulai as string)?.slice(0, 5),
      jamSelesai: (row.jam_selesai as string)?.slice(0, 5),
      rincian: row.rincian,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }));
  },

  /** Tambah kegiatan baru untuk (employeeId, tanggal). Otomatis membuat record harian jika belum ada. */
  async addLogbookKegiatan(
    employeeId: string,
    tanggal: string,
    kegiatan: { jamMulai: string; jamSelesai: string; rincian: string }
  ): Promise<LogbookKegiatan | null> {
    const harian = await this.ensureLogbookHarian(employeeId, tanggal);
    if (!harian) return null;

    const id = `LOGK_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const payload = {
      id,
      logbook_harian_id: harian.id,
      jam_mulai: kegiatan.jamMulai,
      jam_selesai: kegiatan.jamSelesai,
      rincian: kegiatan.rincian,
      updated_at: new Date().toISOString()
    };

    const { error } = await supabase.from('logbook_kegiatan').insert([payload]);
    if (error) {
      console.error('[SUPABASE ERROR] Error adding logbook_kegiatan:', error);
      return null;
    }

    return {
      id,
      logbookHarianId: harian.id,
      jamMulai: kegiatan.jamMulai,
      jamSelesai: kegiatan.jamSelesai,
      rincian: kegiatan.rincian,
      createdAt: new Date().toISOString()
    };
  },

  /** Edit 1 baris kegiatan yang sudah ada (dipanggil hanya jika tanggalnya masih editable — dicek di komponen). */
  async updateLogbookKegiatan(
    id: string,
    kegiatan: { jamMulai: string; jamSelesai: string; rincian: string }
  ): Promise<boolean> {
    const { error } = await supabase
      .from('logbook_kegiatan')
      .update({
        jam_mulai: kegiatan.jamMulai,
        jam_selesai: kegiatan.jamSelesai,
        rincian: kegiatan.rincian,
        updated_at: new Date().toISOString()
      })
      .eq('id', id);

    if (error) {
      console.error('[SUPABASE ERROR] Error updating logbook_kegiatan:', error);
      return false;
    }
    return true;
  },

  async deleteLogbookKegiatan(id: string): Promise<boolean> {
    const { error } = await supabase.from('logbook_kegiatan').delete().eq('id', id);
    if (error) {
      console.error('[SUPABASE ERROR] Error deleting logbook_kegiatan:', error);
      return false;
    }
    return true;
  },

  /**
   * Rekap logbook 1 kelompok rekap (lihat Pegawai.kelompokRekap) dalam rentang tanggal
   * tertentu, untuk panel admin (tahap A5, disesuaikan ke Kelompok Rekap di tahap A6).
   * Memakai embedded query Supabase (foreign key logbook_harian.employee_id -> pegawai.id,
   * dan logbook_kegiatan.logbook_harian_id -> logbook_harian.id) supaya 1 kali round-trip.
   */
  async getLogbookRekapForKelompok(
    kelompokRekap: string,
    startDate: string,
    endDate: string
  ): Promise<Array<{ harian: LogbookHarian; pegawaiNama: string; pegawaiNip: string; kegiatan: LogbookKegiatan[] }>> {
    const { data, error } = await supabase
      .from('logbook_harian')
      .select('*, pegawai!inner(nama, nip, unit_kerja, kelompok_rekap), logbook_kegiatan(*)')
      .eq('pegawai.kelompok_rekap', kelompokRekap)
      .gte('tanggal', startDate)
      .lte('tanggal', endDate)
      .order('tanggal', { ascending: false });

    if (error) {
      console.error('[SUPABASE ERROR] Error fetching logbook rekap:', error);
      return [];
    }

    return (data || []).map((row: any) => ({
      harian: {
        id: row.id,
        employeeId: row.employee_id,
        tanggal: row.tanggal,
        linkEviden: row.link_eviden ?? undefined,
        createdAt: row.created_at,
        updatedAt: row.updated_at
      },
      pegawaiNama: row.pegawai?.nama || '',
      pegawaiNip: row.pegawai?.nip || '',
      kegiatan: ((row.logbook_kegiatan || []) as any[])
        .map(k => ({
          id: k.id,
          logbookHarianId: k.logbook_harian_id,
          jamMulai: (k.jam_mulai as string)?.slice(0, 5),
          jamSelesai: (k.jam_selesai as string)?.slice(0, 5),
          rincian: k.rincian,
          createdAt: k.created_at,
          updatedAt: k.updated_at
        }))
        .sort((a, b) => a.jamMulai.localeCompare(b.jamMulai))
    }));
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