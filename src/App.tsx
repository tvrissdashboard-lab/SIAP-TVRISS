import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { 
  Pegawai, UserAccount, PengajuanPelatihan, ApprovalHistoryItem, AuditLogItem, Role, SubmissionStatus, SertifikatPelatihan, KepalaStasiunAccessRecord, checkHasKepalaStasiunPrivilege, KatimAccessRecord, KasubagAccessRecord, getTimPegawai, PengajuanCuti, LiburNasional, SaldoCutiAwal
} from './types';
import { Storage, namaBrowser } from './lib/storage';
import { SessionManager, PERINGATAN_SESI_MS } from './lib/session';
import { supabase } from './lib/supabase';
import { demoAktif, onDemoBerubah, personaDemo, keluarDemo } from './lib/demo';
import { SIMULASI } from './lib/simulasi';
import { SimulasiView } from './components/SimulasiView';
import { DemoBar } from './components/DemoBar';
import { GelarSayaModal } from './components/GelarSayaModal';

import { Header } from './components/Header';
import { Sidebar, ActiveTab } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
const DemoView = lazy(() => import('./components/DemoView').then(m => ({ default: m.DemoView })));
const PegawaiView = lazy(() => import('./components/PegawaiView').then(m => ({ default: m.PegawaiView })));
const PengajuanView = lazy(() => import('./components/PengajuanView').then(m => ({ default: m.PengajuanView })));
const ApprovalView = lazy(() => import('./components/ApprovalView').then(m => ({ default: m.ApprovalView })));
const SertifikatPelatihanView = lazy(() => import('./components/SertifikatPelatihanView').then(m => ({ default: m.SertifikatPelatihanView })));
const SertifikatPegawaiView = lazy(() => import('./components/SertifikatPegawaiView').then(m => ({ default: m.SertifikatPegawaiView })));
const AuditLogView = lazy(() => import('./components/AuditLogView').then(m => ({ default: m.AuditLogView })));
const SettingsView = lazy(() => import('./components/SettingsView').then(m => ({ default: m.SettingsView })));
const KepalaStasiunAccessManagementView = lazy(() => import('./components/KepalaStasiunAccessManagementView').then(m => ({ default: m.KepalaStasiunAccessManagementView })));
const HakAksesCutiView = lazy(() => import('./components/HakAksesCutiView').then(m => ({ default: m.HakAksesCutiView })));
const PengajuanCutiView = lazy(() => import('./components/PengajuanCutiView').then(m => ({ default: m.PengajuanCutiView })));
const PersetujuanCutiKatimView = lazy(() => import('./components/PersetujuanCutiKatimView').then(m => ({ default: m.PersetujuanCutiKatimView })));
const SaldoKalenderCutiView = lazy(() => import('./components/SaldoKalenderCutiView').then(m => ({ default: m.SaldoKalenderCutiView })));
const KalenderCutiView = lazy(() => import('./components/KalenderCutiView').then(m => ({ default: m.KalenderCutiView })));
import { CutiBerandaPanel } from './components/CutiBerandaPanel';
import { hariIniISO } from './lib/cutiRules';
import { DataProduksi, RingkasProduksi } from './lib/produksi';
const ProsesCutiAdminView = lazy(() => import('./components/ProsesCutiAdminView').then(m => ({ default: m.ProsesCutiAdminView })));
import { NewFeatureBanner } from './components/NewFeatureBanner';
const InfoDashboardView = lazy(() => import('./components/InfoDashboardView').then(m => ({ default: m.InfoDashboardView })));
const LayarView = lazy(() => import('./components/LayarView').then(m => ({ default: m.LayarView })));
const DashboardTvrissView = lazy(() => import('./components/DashboardTvrissView').then(m => ({ default: m.DashboardTvrissView })));
const ProduksiView = lazy(() => import('./components/produksi/ProduksiView').then(m => ({ default: m.ProduksiView })));
const KelolaProduksiView = lazy(() => import('./components/produksi/KelolaProduksiView').then(m => ({ default: m.KelolaProduksiView })));
const ManajemenPasswordView = lazy(() => import('./components/ManajemenPasswordView').then(m => ({ default: m.ManajemenPasswordView })));
import { LoginPage } from './components/LoginPage';

import { ChangePasswordModal } from './components/ChangePasswordModal';
import { SuratCetakModal } from './components/SuratCetakModal';
import { SuccessModal, SuccessModalState } from './components/SuccessModal';
import { DropdownProvider, useDropdownContext } from './lib/DropdownContext';

import { 
  FileText, Calendar, Building2, MapPin, UserCheck, CheckCircle2,
  XCircle, Clock, ArrowUpRight, Printer, AlertCircle, ShieldCheck, ShieldAlert, X, ArrowLeft
} from 'lucide-react';

/** Tampilan singkat saat potongan halaman sedang diunduh (code splitting). */
const MemuatHalaman: React.FC = () => (
  <div className="flex items-center justify-center py-24 text-slate-500 text-sm font-semibold gap-3">
    <span className="w-5 h-5 border-2 border-blue-900 border-t-transparent rounded-full animate-spin" />
    Memuat halaman…
  </div>
);

function MainAppContent() {
  const { closeAllDropdowns } = useDropdownContext();
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  // Kunci render ulang halaman saat persona demo berganti (state halaman lama dibuang)
  const [demoKunci, setDemoKunci] = useState('asli');
  const [gelarBuka, setGelarBuka] = useState(false);

  // Auto close dropdowns when activeTab changes
  useEffect(() => {
    closeAllDropdowns();
  }, [activeTab, closeAllDropdowns]);

  // Master Data State from Storage
  const [pegawaiList, setPegawaiList] = useState<Pegawai[]>([]);
  const [usersList, setUsersList] = useState<UserAccount[]>([]);
  const [submissions, setSubmissions] = useState<PengajuanPelatihan[]>([]);
  const [approvalHistory, setApprovalHistory] = useState<ApprovalHistoryItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [certificates, setCertificates] = useState<SertifikatPelatihan[]>([]);
  const [activeKepstaRecord, setActiveKepstaRecord] = useState<KepalaStasiunAccessRecord | null>(null);
  const [allAccessRecords, setAllAccessRecords] = useState<KepalaStasiunAccessRecord[]>([]);
  const [katimRecords, setKatimRecords] = useState<KatimAccessRecord[]>([]);
  const [kasubagRecords, setKasubagRecords] = useState<KasubagAccessRecord[]>([]);
  const [pengajuanCuti, setPengajuanCuti] = useState<PengajuanCuti[]>([]);
  const [liburList, setLiburList] = useState<LiburNasional[]>([]);
  const [saldoBaselines, setSaldoBaselines] = useState<SaldoCutiAwal[]>([]);
  const [cutiTick, setCutiTick] = useState(0);
  /** Tanggal rilis fitur cuti untuk non-Admin (YYYY-MM-DD). undefined = belum dimuat, null = tidak diatur (langsung tampil). */
  const [cutiRilis, setCutiRilis] = useState<string | null | undefined>(undefined);
  /** Pengajuan Produksi: ringkasan peran saya & tanggal rilis (dimuat ulang tiap sinkron 30 detik) */
  const [ringkasProduksi, setRingkasProduksi] = useState<RingkasProduksi | null>(null);
  const [produksiRilis, setProduksiRilis] = useState<string | null>(null);
  const [produksiTick, setProduksiTick] = useState(0);

  // Auth State
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [currentPegawai, setCurrentPegawai] = useState<Pegawai | null>(null);
  const [sessionTimeoutMessage, setSessionTimeoutMessage] = useState<string | null>(null);
  const [passwordChangeSuccessMessage, setPasswordChangeSuccessMessage] = useState<string | null>(null);

  // Modals & Overlays
  const [isChangePasswordModalOpen, setIsChangePasswordModalOpen] = useState(false);
  const [selectedDetailSubmission, setSelectedDetailSubmission] = useState<PengajuanPelatihan | null>(null);
  const [printSubmissionModal, setPrintSubmissionModal] = useState<PengajuanPelatihan | null>(null);
  const [autoOpenCreateSubmission, setAutoOpenCreateSubmission] = useState(false);

  // Success Feedback Modal State
  const [successModal, setSuccessModal] = useState<SuccessModalState>({
    isOpen: false,
    title: '',
    message: '',
    badge: 'SIAP SUMSEL',
    type: 'success',
    autoCloseMs: 1800
  });

  const triggerSuccessNotification = (data: {
    title: string;
    message?: string;
    badge?: string;
    type?: 'success' | 'approval' | 'info';
    autoCloseMs?: number;
  }) => {
    setSuccessModal({
      isOpen: true,
      title: data.title,
      message: data.message || '',
      badge: data.badge || 'SIAP SUMSEL',
      type: data.type || 'success',
      autoCloseMs: data.autoCloseMs || 1800
    });
  };

  // Initialize & Synchronize All Data & Session from Storage
  const loadData = async () => {
    // Identitas pengguna berasal dari sesi Supabase Auth (token server), bukan localStorage.
    const akun = await Storage.akunSaya();
    if (!akun) {
      setCurrentUser(null);
      return;
    }
    if (!SessionManager.getValidSession()) {
      // Sesi tersimpan, tetapi sudah lebih dari 60 menit tanpa aktivitas
      await Storage.keluar();
      setCurrentUser(null);
      return;
    }

    const [pList, uList, sList, hList, lList, cList, kepstaActive, kepstaAll, katimAll, kasubagAll] = await Promise.all([
      Storage.getPegawai(),
      Storage.getUsers(),
      Storage.getSubmissions(),
      Storage.getApprovalHistory(),
      Storage.getAuditLogs(),
      Storage.getCertificates(),
      Storage.getActiveKepalaStasiunAccess(),
      Storage.getKepalaStasiunAccessRecords(),
      Storage.getKatimAccessRecords(),
      Storage.getKasubagAccessRecords()
    ]);

    setPegawaiList(pList);
    setUsersList(uList);
    setSubmissions(sList);
    setApprovalHistory(hList);
    setAuditLogs(lList);
    setCertificates(cList);
    setActiveKepstaRecord(kepstaActive);
    setAllAccessRecords(kepstaAll);
    setKatimRecords(katimAll);
    setKasubagRecords(kasubagAll);
    setCutiTick(t => t + 1);
    setCurrentUser(akun);
  };

  // Pengajuan Produksi: ringkasan & tanggal rilis (ikut sinkron 30 detik lewat cutiTick)
  useEffect(() => {
    if (!currentUser) { setRingkasProduksi(null); return; }
    let batal = false;
    Promise.all([DataProduksi.ringkasSaya(), Storage.getAppSetting('PRODUKSI_RILIS')]).then(([r, rilis]) => {
      if (batal) return;
      setRingkasProduksi(r);
      setProduksiRilis(rilis && rilis.trim() ? rilis.trim() : null);
    });
    return () => { batal = true; };
  }, [currentUser?.id, cutiTick, produksiTick]); // eslint-disable-line react-hooks/exhaustive-deps

  // Akun Admin Produksi tidak punya Dashboard SDM: arahkan ke Kelola Produksi
  useEffect(() => {
    if (currentUser?.role === 'ADMIN_PRODUKSI' && activeTab !== 'produksi_admin' && activeTab !== 'produksi' && activeTab !== 'dashboard_tvriss') setActiveTab('produksi_admin');
  }, [currentUser?.role, activeTab]);

  // Bila sesi Supabase berakhir (logout di tab lain, token dicabut Admin), kembali ke halaman login.
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        if (demoAktif()) keluarDemo();
        setCurrentUser(null);
        setCurrentPegawai(null);
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    loadData();
  }, []);

  // Mode Demo (Super Admin): saat demo dimulai / persona diganti / keluar demo,
  // muat ulang semua data dari sumber yang sedang aktif (tiruan atau asli).
  useEffect(() => onDemoBerubah(() => {
    const p = personaDemo();
    loadData().then(() => {
      setDemoKunci(p ? p.id : 'asli');
      setCutiTick(t => t + 1); setProduksiTick(t => t + 1);
      setActiveTab((p ? p.tab : 'demo') as ActiveTab);
    });
  }), []); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-sync: tarik ulang data dari server secara berkala + saat tab kembali aktif,
  // supaya perubahan yang dibuat pengguna lain (mis. pengajuan baru dari Pegawai,
  // approve/reject dari Kepsta, verifikasi sertifikat dari Admin) langsung terlihat
  // tanpa harus refresh manual.
  useEffect(() => {
    if (!currentUser) return;

    const AUTO_SYNC_INTERVAL_MS = 30000; // 30 detik (data juga dimuat ulang saat tab kembali aktif)

    const silentSync = () => {
      // Jangan ganggu jika tab sedang tidak aktif/di-minimize (hemat request & hindari flicker)
      if (document.visibilityState !== 'visible') return;
      loadData();
    };

    const syncTimer = setInterval(silentSync, AUTO_SYNC_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        // Tab baru saja difokuskan kembali -> langsung sinkronkan data terbaru
        loadData();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const handleWindowFocus = () => {
      loadData();
    };
    window.addEventListener('focus', handleWindowFocus);

    return () => {
      clearInterval(syncTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [currentUser]);

  // Strict User Profile Resolution Engine: Ensure profile is linked ONLY via valid employeeId
  useEffect(() => {
    if (!currentUser || !currentUser.employeeId || currentUser.employeeId.trim() === '') {
      setCurrentPegawai(null);
    } else {
      const matched = pegawaiList.find(p => p.id === currentUser.employeeId) || null;
      setCurrentPegawai(matched);
    }
  }, [currentUser, pegawaiList]);

  // Logout otomatis setelah 60 menit tanpa aktivitas, dengan peringatan 2 menit sebelumnya
  const lastInteractionRef = useRef<number>(Date.now());
  const [sisaSesiDetik, setSisaSesiDetik] = useState<number | null>(null);
  useEffect(() => {
    if (!currentUser) return;

    const handleUserActivity = () => {
      lastInteractionRef.current = Date.now();
      SessionManager.updateActivity();
    };

    const activityEvents = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
    activityEvents.forEach(evt => window.addEventListener(evt, handleUserActivity));
    // aktivitas di dalam Dashboard (iframe) juga dihitung
    (window as any).siapAktif = handleUserActivity;

    const timeoutCheckInterval = setInterval(() => {
      const activeSession = SessionManager.getValidSession();
      const sisa = SessionManager.sisaMs();
      setSisaSesiDetik(activeSession && sisa !== null && sisa <= PERINGATAN_SESI_MS ? Math.max(0, Math.ceil(sisa / 1000)) : null);
      if (!activeSession) {
        setSisaSesiDetik(null);
        console.warn('[SESSION TIMEOUT] Inactivity limit reached (60 minutes). Auto-logging out user.');
        
        Storage.addAuditLog({
          userId: currentUser.id,
          userName: currentPegawai?.nama || currentUser.username,
          action: 'AUTO_LOGOUT',
          module: 'AUTH',
          description: 'Sesi berakhir otomatis karena tidak ada aktivitas selama 60 menit',
          status: 'SUCCESS'
        });

        SessionManager.clearSession();
        Storage.keluar();
        setCurrentUser(null);
        setCurrentPegawai(null);
        setSessionTimeoutMessage('Sesi login Anda telah berakhir karena tidak ada aktivitas selama 60 menit. Silakan login kembali.');
      }
    }, 1000); // cek tiap detik (hitung mundur peringatan)

    return () => {
      activityEvents.forEach(evt => window.removeEventListener(evt, handleUserActivity));
      if ((window as any).siapAktif === handleUserActivity) delete (window as any).siapAktif;
      clearInterval(timeoutCheckInterval);
    };
  }, [currentUser, currentPegawai]);

  // Data cuti dimuat sesuai peran: Admin = semua; lainnya = milik sendiri (+ tim bila Katim)
  const timKatimSaya = katimRecords
    .filter(r => r.status === 'AKTIF' && !!currentUser?.employeeId && r.employeeId === currentUser.employeeId)
    .map(r => r.tim);
  const timKatimKey = timKatimSaya.join('|');
  const adaHakKatim = timKatimSaya.length > 0;
  useEffect(() => {
    if (!currentUser) { setPengajuanCuti([]); setSaldoBaselines([]); return; }
    let batal = false;
    const admin = currentUser.role === 'ADMIN_SDM' || currentUser.role === 'SUPER_ADMIN';
    const kepstaNow = currentUser.role === 'KEPALA_STASIUN' || checkHasKepalaStasiunPrivilege(currentPegawai?.id || currentUser.employeeId, activeKepstaRecord, currentPegawai);
    (async () => {
      const semua = admin || kepstaNow;
      const timSendiri = currentPegawai ? getTimPegawai(currentPegawai) : '';
      // Pegawai yang bukan Katim timnya sendiri hanya mendapat versi ringkas
      // cuti rekan setim (untuk kalender), tanpa jenis/alasan cuti.
      const perluKalenderRingkas = !semua && !!timSendiri && !timKatimSaya.includes(timSendiri);
      const [pc, lb, sb, kalTim, rilis] = await Promise.all([
        Storage.getPengajuanCuti(semua ? { all: true } : { employeeId: currentUser.employeeId || undefined, tims: timKatimSaya }),
        Storage.getLiburNasional(),
        (admin || adaHakKatim) ? Storage.getSaldoCutiAwal() : Storage.getSaldoCutiAwal(currentUser.employeeId || '__none__'),
        perluKalenderRingkas ? Storage.getKalenderTimSaya() : Promise.resolve([] as PengajuanCuti[]),
        Storage.getAppSetting('CUTI_RILIS_PEGAWAI')
      ]);
      if (batal) return;
      setCutiRilis(rilis && /^\d{4}-\d{2}-\d{2}$/.test(rilis.trim()) ? rilis.trim() : null);
      const ids = new Set(pc.map(p => p.id));
      setPengajuanCuti([...pc, ...kalTim.filter(p => !ids.has(p.id))]); setLiburList(lb); setSaldoBaselines(sb);
    })();
    return () => { batal = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id, currentUser?.role, currentUser?.employeeId, currentPegawai?.id, activeKepstaRecord?.id, timKatimKey, cutiTick]);

  // Rilis fitur cuti: Admin selalu melihat; pegawai lain mulai tanggal rilis (diatur di Pengaturan System)
  const adminCuti = currentUser?.role === 'ADMIN_SDM' || currentUser?.role === 'SUPER_ADMIN';
  const cutiTerbuka = adminCuti || (cutiRilis !== undefined && (cutiRilis === null || hariIniISO() >= cutiRilis));
  const TAB_CUTI: ActiveTab[] = ['pengajuan_cuti', 'persetujuan_cuti', 'kalender_cuti', 'proses_cuti', 'saldo_cuti'];

  // Rilis Pengajuan Produksi: Admin Produksi/Super Admin selalu; lainnya mulai tanggal rilis & bila terlibat
  const adminProduksi = !!ringkasProduksi?.admin;
  const produksiTerbuka = adminProduksi || (!!produksiRilis && /^\d{4}-\d{2}-\d{2}$/.test(produksiRilis) && hariIniISO() >= produksiRilis);
  const produksiMenu = produksiTerbuka && !!ringkasProduksi &&
    (ringkasProduksi.admin || ringkasProduksi.peran.length > 0 || ringkasProduksi.lihatSemua || ringkasProduksi.terlihat > 0);

  // Role permissions & Special Privilege Access checker
  const isTabAllowed = (tab: ActiveTab, role?: Role) => {
    if (!role) return false;
    if (tab === 'produksi') return produksiMenu;
    if (tab === 'produksi_admin') return adminProduksi;
    if (role === 'ADMIN_PRODUKSI') return tab === 'dashboard_tvriss';
    if (role === 'SUPER_ADMIN' || role === 'ADMIN_SDM') return true;
    if (TAB_CUTI.includes(tab) && !cutiTerbuka) return false;
    if (tab === 'pengajuan_cuti') return role === 'PEGAWAI';
    if (tab === 'kalender_cuti') return true;
    if (tab === 'persetujuan_cuti') return adaHakKatim;

    const hasKepstaPrivilege = checkHasKepalaStasiunPrivilege(currentPegawai?.id || currentUser?.employeeId, activeKepstaRecord, currentPegawai);

    if (role === 'PEGAWAI') {
      if (hasKepstaPrivilege) {
        return ['dashboard', 'dashboard_tvriss', 'pengajuan', 'approval', 'sertifikat_pelatihan', 'sertifikat_pegawai', 'pegawai', 'audit_log'].includes(tab);
      }
      return ['dashboard', 'dashboard_tvriss', 'pengajuan', 'sertifikat_pelatihan', 'audit_log'].includes(tab);
    }

    if (role === 'KEPALA_STASIUN') {
      return ['dashboard', 'dashboard_tvriss', 'pengajuan', 'approval', 'sertifikat_pelatihan', 'sertifikat_pegawai', 'pegawai', 'audit_log'].includes(tab);
    }

    return false;
  };

  // Handlers
  const handleLogout = async () => {
    if (SIMULASI) { keluarDemo(); setCurrentUser(null); setCurrentPegawai(null); return; }
    if (currentUser) {
      await Storage.addAuditLog({
        userId: currentUser.id,
        userName: currentPegawai?.nama || (currentUser.role === 'ADMIN_SDM' ? 'Admin' : currentUser.username),
        action: 'LOGOUT',
        module: 'AUTH',
        description: 'Pengguna keluar dari aplikasi SIAP SUMSEL',
        status: 'SUCCESS'
      });
    }
    SessionManager.clearSession();
    await Storage.keluar();
    setCurrentUser(null);
    setCurrentPegawai(null);
    setSessionTimeoutMessage(null);
  };

  const handleLoginSuccess = async (rememberMe: boolean = true) => {
    SessionManager.saveSession(rememberMe);
    setSessionTimeoutMessage(null);
    setActiveTab('dashboard');

    const akun = await Storage.akunSaya();
    if (!akun) {
      await Storage.keluar();
      SessionManager.clearSession();
      setSessionTimeoutMessage('Akun Anda tidak aktif atau belum terhubung. Hubungi Admin SDM.');
      return;
    }

    if (akun.role === 'ADMIN_PRODUKSI') setActiveTab('produksi_admin');
    await Storage.addAuditLog({
      userId: akun.id,
      userName: akun.username,
      action: 'LOGIN',
      module: 'AUTH',
      description: `Login berhasil ke portal SIAP SUMSEL (Role: ${akun.role})`,
      status: 'SUCCESS',
      browser: namaBrowser(),
      role: akun.role
    });
    await loadData();

    triggerSuccessNotification({
      title: 'Selamat datang di SIAP',
      message: 'Login berhasil. Anda telah terhubung ke portal TVRI Stasiun Sumatera Selatan.',
      badge: 'AUTENTIKASI SUKSES',
      type: 'success'
    });
  };

  const handleSavePegawai = async (pegawai: Pegawai) => {
    await Storage.savePegawai(pegawai);
    await Storage.addAuditLog({
      userId: currentUser?.id || '',
      userName: currentPegawai?.nama || 'Admin',
      action: 'SAVE_PEGAWAI',
      module: 'PEGAWAI',
      description: `Menyimpan data pegawai ${pegawai.nama} (NIP: ${pegawai.nip})`,
      status: 'SUCCESS'
    });
    await loadData();
  };

  const handleDeletePegawai = async (id: string) => {
    const targetEmp = pegawaiList.find(p => p.id === id);
    await Storage.softDeletePegawai(id);
    await Storage.addAuditLog({
      userId: currentUser?.id || '',
      userName: currentPegawai?.nama || 'Admin',
      action: 'DELETE_PEGAWAI',
      module: 'PEGAWAI',
      description: `Menghapus data pegawai ${targetEmp?.nama || id}`,
      status: 'SUCCESS'
    });
    await loadData();
  };

  // Reset password kini dikerjakan server (Storage.resetUserPasswordByAdmin di PegawaiView);
  // di sini cukup memuat ulang data.
  const handleResetPassword = async (_employeeId: string) => {
    await loadData();
  };

  const handleSaveSubmission = async (submission: PengajuanPelatihan, correctionNote?: string) => {
    await Storage.saveSubmission(submission);
    // Sinkronkan juga ke sertifikat (kalau sudah ada) supaya data yang sama tidak "kembar beda isi"
    // antara Pengajuan dan Sertifikat setelah diperbaiki.
    await Storage.syncCertificateFromSubmission(submission);

    if (correctionNote) {
      // Ini adalah Koreksi Data Admin pada pengajuan yang statusnya sudah final —
      // catat sebagai riwayat approval tersendiri (DATA_CORRECTED) supaya jejaknya jelas,
      // terpisah dari riwayat verifikasi/persetujuan normal.
      const historyItem: ApprovalHistoryItem = {
        id: `APH${String(Date.now()).slice(-5)}`,
        submissionId: submission.id,
        actorId: currentUser?.id || '',
        actorNama: currentPegawai?.nama || 'Admin',
        actorRole: currentUser?.role || 'ADMIN_SDM',
        action: 'DATA_CORRECTED',
        note: correctionNote,
        createdAt: new Date().toISOString()
      };
      await Storage.addApprovalHistory(historyItem);

      await Storage.addAuditLog({
        userId: currentUser?.id || '',
        userName: currentPegawai?.nama || 'Admin',
        action: 'ADMIN_CORRECT_SUBMISSION',
        module: 'PENGAJUAN',
        description: `Admin mengoreksi data pengajuan ${submission.nomor} (status tetap ${submission.status}): ${correctionNote}`,
        status: 'SUCCESS'
      });
    } else {
      await Storage.addAuditLog({
        userId: currentUser?.id || '',
        userName: currentPegawai?.nama || 'Pegawai',
        action: 'SAVE_SUBMISSION',
        module: 'PENGAJUAN',
        description: `Membuat/memperbarui pengajuan ${submission.nomor}: ${submission.judulPelatihan}`,
        status: 'SUCCESS'
      });
    }

    await loadData();
  };

  const handleCancelSubmission = async (id: string) => {
    const sub = submissions.find(s => s.id === id);
    await Storage.updateSubmissionStatus(id, 'CANCELLED');
    
    // Create Approval History record for cancellation tracking
    const historyItem: ApprovalHistoryItem = {
      id: `APH${String(Date.now()).slice(-5)}`,
      submissionId: id,
      actorId: currentUser?.id || '',
      actorNama: currentPegawai?.nama || 'Pegawai',
      actorRole: currentUser?.role || 'PEGAWAI',
      action: 'CANCELLED',
      note: 'Pengajuan dibatalkan oleh pemohon / pengguna.',
      createdAt: new Date().toISOString()
    };
    await Storage.addApprovalHistory(historyItem);

    await Storage.addAuditLog({
      userId: currentUser?.id || '',
      userName: currentPegawai?.nama || 'Pegawai',
      action: 'CANCEL_SUBMISSION',
      module: 'PENGAJUAN',
      description: `Membatalkan pengajuan ${sub?.nomor || id}`,
      status: 'SUCCESS'
    });
    await loadData();
  };

  // Hapus permanen pengajuan berstatus CANCELLED atau REJECTED (khusus Admin, untuk rapikan log
  // administrasi). Pengajuan DRAFT/WAITING_APPROVAL/APPROVED sengaja TIDAK bisa dihapus lewat sini.
  const handleDeleteCancelledSubmission = async (id: string) => {
    const sub = submissions.find(s => s.id === id);
    const result = await Storage.deleteCancelledSubmission(id);

    if (result.success) {
      await Storage.addAuditLog({
        userId: currentUser?.id || '',
        userName: currentPegawai?.nama || 'Admin',
        action: 'DELETE_SUBMISSION',
        module: 'PENGAJUAN',
        description: `Menghapus permanen pengajuan (${sub?.status === 'REJECTED' ? 'ditolak' : 'dibatalkan'}): ${sub?.nomor || id} (${sub?.employeeNama || '-'})`,
        status: 'SUCCESS'
      });
      await loadData();
    } else {
      triggerSuccessNotification({
        title: 'Gagal Menghapus',
        message: result.message,
        type: 'info',
        badge: 'PERINGATAN'
      });
    }

    return result;
  };

  const handleUpdateSubmissionStatus = async (
    submissionId: string, 
    newStatus: SubmissionStatus,
    catatanRevisi?: string
  ) => {
    await Storage.updateSubmissionStatus(submissionId, newStatus, catatanRevisi);
    await loadData();
  };

  // CATATAN KEAMANAN: Storage.resetAll() sengaja TIDAK diimplementasikan.
  // Tombol ini adalah sisa fitur demo ("kembalikan ke draf awal") yang akan MENIMPA
  // seluruh data pegawai & pengajuan nyata dengan data dummy jika benar-benar dijalankan.
  // Karena aplikasi ini sekarang dipakai dengan data produksi asli, fitur ini dinonaktifkan
  // agar tidak ada risiko kehilangan data secara tidak sengaja. Tombolnya pun sudah
  // dinonaktifkan di SettingsView.tsx. Hubungi developer jika fitur reset benar-benar
  // dibutuhkan (sebaiknya dengan konfirmasi ketik ulang & pembatasan role SUPER_ADMIN).
  const handleResetDemoData = async () => {
    triggerSuccessNotification({
      title: 'Fitur Dinonaktifkan',
      message: 'Reset data telah dinonaktifkan untuk melindungi data produksi SIAP SUMSEL yang sudah berjalan.',
      badge: 'KEAMANAN DATA',
      type: 'info'
    });
  };

  const handlePasswordChangeSuccess = async (_message: string) => {
    setIsChangePasswordModalOpen(false);
    SessionManager.clearSession();
    await Storage.keluar();
    setCurrentUser(null);
    setCurrentPegawai(null);
    setPasswordChangeSuccessMessage('Silakan login kembali menggunakan password baru Anda.');
  };

  // SIAP Simulasi: tanpa login — halaman pilih simulasi
  if (SIMULASI && !currentUser) return <SimulasiView />;

  // If User is NOT authenticated, display full-page Login Gateway
  if (!currentUser) {
    return (
      <LoginPage
        onLoginSuccess={(rememberMe) => {
          setPasswordChangeSuccessMessage(null);
          handleLoginSuccess(rememberMe);
        }}
        sessionTimeoutMessage={sessionTimeoutMessage}
        successMessage={passwordChangeSuccessMessage}
        onClearTimeoutMessage={() => {
          setSessionTimeoutMessage(null);
          setPasswordChangeSuccessMessage(null);
        }}
      />
    );
  }

  // Badges
  const pendingVerificationsCount = submissions.filter(s => s.status === 'DRAFT').length;
  const pendingApprovalsCount = submissions.filter(s => s.status === 'WAITING_APPROVAL').length;
  const pendingCertificatesCount = certificates.filter(c => c.status === 'SEDANG_DIVERIFIKASI').length;
  const userRole = currentUser.role;

  // Dashboard TVRI Sumsel dibuka sebagai halaman full-screen tersendiri —
  // tanpa header/sidebar SIAP — supaya tampilannya identik dengan versi
  // dashboard yang di-deploy terpisah (tata letak panel "mengambang" di atas
  // peta itu butuh lebar layar penuh; di bawah ~1100px CSS aslinya otomatis
  // memindahkan panelnya ke bawah peta). Tombol "Kembali" ada di dalam
  // DashboardTvrissView sendiri, mengambang di pojok kiri atas.
  if (activeTab === 'dashboard_tvriss' && isTabAllowed(activeTab, userRole)) {
    return (
      <Suspense fallback={<MemuatHalaman />}>
        <DashboardTvrissView onBack={() => setActiveTab('dashboard')} />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100/90 text-slate-900 flex flex-col font-sans antialiased selection:bg-amber-400 selection:text-slate-950">
      {/* App Top Header */}
      <Header
        currentUser={currentUser}
        currentPegawai={currentPegawai}
        activeKepstaRecord={activeKepstaRecord}
        onLogout={handleLogout}
        onChangePasswordClick={() => setIsChangePasswordModalOpen(true)}
        onGelarClick={() => setGelarBuka(true)}
        onResetData={handleResetDemoData}
      />
      {gelarBuka && currentPegawai && <GelarSayaModal pegawai={currentPegawai} onTutup={() => setGelarBuka(false)} onTersimpan={() => { loadData(); }} />}

      <NewFeatureBanner />

      {/* Main Layout Container */}
      <div className="flex-1 max-w-[1800px] w-full mx-auto flex flex-col md:flex-row">
        {/* Left Sidebar */}
        <Sidebar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          role={userRole}
          currentUser={currentUser}
          currentPegawai={currentPegawai}
          activeKepstaRecord={activeKepstaRecord}
          pendingVerificationsCount={pendingVerificationsCount}
          pendingApprovalsCount={pendingApprovalsCount}
          pendingCertificatesCount={pendingCertificatesCount}
          adaHakKatim={adaHakKatim}
          cutiTerbuka={cutiTerbuka}
          produksiMenu={produksiMenu}
          produksiAdmin={adminProduksi}
          produksiBadge={(ringkasProduksi?.perluSetuju || 0) + (ringkasProduksi?.perluPeriksa || 0)}
          demoMenu={userRole === 'SUPER_ADMIN' && !demoAktif()}
          pendingProsesCutiCount={pengajuanCuti.filter(p => p.status === 'MENUNGGU_ADMIN' || p.status === 'MENUNGGU_TTE').length}
          pendingKatimCount={pengajuanCuti.filter(p => p.status === 'MENUNGGU_KATIM' && p.employeeId !== currentUser?.employeeId && timKatimSaya.includes(p.tim)).length}
        />

        {/* Center Main Viewport */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 overflow-y-auto">
          <Suspense key={demoKunci} fallback={<MemuatHalaman />}>
          {(activeTab === 'produksi' || activeTab === 'produksi_admin') && ringkasProduksi === null ? (
            <MemuatHalaman />
          ) : !isTabAllowed(activeTab, userRole) ? (
            /* Access Denied Card */
            <div className="bg-white border border-rose-200 rounded-3xl p-8 sm:p-12 text-center shadow-lg max-w-lg mx-auto my-12 space-y-4">
              <div className="w-16 h-16 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto ring-8 ring-rose-50">
                <ShieldAlert className="w-8 h-8" />
              </div>
              <div>
                <h2 className="text-xl font-black text-slate-900 uppercase tracking-wider">Access Denied</h2>
                <p className="text-xs font-bold text-rose-600 mt-1">
                  Anda tidak memiliki izin untuk membuka halaman ini.
                </p>
                <p className="text-[11px] text-slate-500 mt-2 leading-relaxed font-medium">
                  Halaman ini dibatasi khusus sesuai tingkat wewenang akun Anda dalam struktur TVRI Sumatera Selatan.
                </p>
              </div>
              <button
                onClick={() => setActiveTab('dashboard')}
                className="bg-blue-900 hover:bg-blue-950 text-white font-bold px-6 py-2.5 rounded-xl text-xs shadow-md transition"
              >
                Kembali ke Dashboard Utama
              </button>
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView
                  pegawaiList={pegawaiList}
                  submissions={submissions}
                  certificates={certificates}
                  currentUser={currentUser}
                  currentPegawai={currentPegawai}
                  activeKepstaRecord={activeKepstaRecord}
                  cutiPanel={!cutiTerbuka ? null : (() => {
                    const kepstaNow = userRole === 'KEPALA_STASIUN' || checkHasKepalaStasiunPrivilege(currentPegawai?.id || currentUser?.employeeId, activeKepstaRecord, currentPegawai);
                    const peran = kepstaNow ? 'KEPSTA' : (userRole === 'ADMIN_SDM' || userRole === 'SUPER_ADMIN') ? 'ADMIN' : 'PEGAWAI';
                    return <CutiBerandaPanel peran={peran} currentPegawai={currentPegawai} pengajuan={pengajuanCuti} saldoBaselines={saldoBaselines} adaHakKatim={adaHakKatim} onNavigate={(tab) => setActiveTab(tab as ActiveTab)} />;
                  })()}
                  onNavigate={(tab) => setActiveTab(tab as ActiveTab)}
                  onOpenSubmissionDetail={(sub) => setSelectedDetailSubmission(sub)}
                  onNewSubmission={() => {
                    setAutoOpenCreateSubmission(true);
                    setActiveTab('pengajuan');
                  }}
                />
              )}

              {activeTab === 'pegawai' && (
                <PegawaiView
                  pegawaiList={pegawaiList}
                  usersList={usersList}
                  submissions={submissions}
                  certificates={certificates}
                  currentUser={currentUser}
                  currentPegawai={currentPegawai}
                  activeKepstaRecord={activeKepstaRecord}
                  onSavePegawai={handleSavePegawai}
                  onDeletePegawai={handleDeletePegawai}
                  onResetPassword={handleResetPassword}
                  onShowSuccess={triggerSuccessNotification}
                />
              )}

              {activeTab === 'pengajuan' && (
                <PengajuanView
                  submissions={submissions}
                  pegawaiList={pegawaiList}
                  currentUser={currentUser}
                  currentPegawai={currentPegawai}
                  activeKepstaRecord={activeKepstaRecord}
                  autoOpenCreateModal={autoOpenCreateSubmission}
                  onCloseCreateModal={() => setAutoOpenCreateSubmission(false)}
                  onSaveSubmission={handleSaveSubmission}
                  onCancelSubmission={handleCancelSubmission}
                  onDeleteCancelledSubmission={handleDeleteCancelledSubmission}
                  onOpenDetailModal={(sub) => setSelectedDetailSubmission(sub)}
                  onShowSuccess={triggerSuccessNotification}
                />
              )}

              {activeTab === 'approval' && (
                <ApprovalView
                  submissions={submissions}
                  currentUser={currentUser}
                  currentPegawai={currentPegawai}
                  activeKepstaRecord={activeKepstaRecord}
                  approvalHistory={approvalHistory}
                  onUpdateStatus={handleUpdateSubmissionStatus}
                  onShowSuccess={triggerSuccessNotification}
                />
              )}

              {activeTab === 'sertifikat_pelatihan' && (
                <SertifikatPelatihanView
                  currentPegawai={currentPegawai}
                  certificates={certificates}
                  submissions={submissions}
                  onRefreshData={loadData}
                  onShowSuccess={(title, message) => triggerSuccessNotification({ title, message })}
                />
              )}

              {activeTab === 'sertifikat_pegawai' && (
                <SertifikatPegawaiView
                  pegawaiList={pegawaiList}
                  certificates={certificates}
                  currentUser={currentUser}
                  currentPegawai={currentPegawai}
                  activeKepstaRecord={activeKepstaRecord}
                  onRefreshData={loadData}
                  onShowSuccess={(title, message) => triggerSuccessNotification({ title, message })}
                />
              )}

              {activeTab === 'hak_akses_kepsta' && (
                <KepalaStasiunAccessManagementView
                  pegawaiList={pegawaiList}
                  currentUser={currentUser}
                  currentPegawai={currentPegawai}
                  activeKepstaRecord={activeKepstaRecord}
                  allAccessRecords={allAccessRecords}
                  onRefreshData={loadData}
                  onShowSuccess={triggerSuccessNotification}
                />
              )}

              {activeTab === 'pengajuan_cuti' && (
                <PengajuanCutiView
                  currentPegawai={currentPegawai}
                  katimRecords={katimRecords}
                  libur={liburList}
                  saldoBaselines={saldoBaselines.filter(b => b.employeeId === currentPegawai?.id)}
                  pengajuanSaya={pengajuanCuti.filter(p => p.employeeId === currentPegawai?.id)}
                  onRefreshData={loadData}
                  onShowSuccess={triggerSuccessNotification}
                />
              )}

              {activeTab === 'persetujuan_cuti' && (
                <PersetujuanCutiKatimView
                  currentPegawai={currentPegawai}
                  katimRecords={katimRecords}
                  pegawaiList={pegawaiList}
                  pengajuanTim={pengajuanCuti}
                  libur={liburList}
                  saldoBaselines={saldoBaselines}
                  onRefreshData={loadData}
                  onShowSuccess={triggerSuccessNotification}
                />
              )}

              {activeTab === 'produksi' && isTabAllowed('produksi', userRole) && (
                <ProduksiView currentPegawai={currentPegawai} namaPengguna={currentPegawai?.nama || (currentUser?.role === 'ADMIN_PRODUKSI' ? 'Admin Produksi' : currentUser?.username || 'Pengguna')}
                  ringkas={ringkasProduksi} pegawaiList={pegawaiList} katimRecords={katimRecords}
                  onShowSuccess={triggerSuccessNotification} onRingkasBerubah={() => setProduksiTick(t => t + 1)} />
              )}

              {activeTab === 'demo' && userRole === 'SUPER_ADMIN' && !demoAktif() && <DemoView />}

              {activeTab === 'info_dashboard' && (userRole === 'SUPER_ADMIN' || userRole === 'ADMIN_SDM') && !demoAktif() && (
                <InfoDashboardView isSuperAdmin={userRole === 'SUPER_ADMIN'} onShowSuccess={triggerSuccessNotification} />
              )}

              {activeTab === 'produksi_admin' && isTabAllowed('produksi_admin', userRole) && (
                <KelolaProduksiView currentPegawai={currentPegawai} namaPengguna={currentPegawai?.nama || (currentUser?.role === 'ADMIN_PRODUKSI' ? 'Admin Produksi' : currentUser?.username || 'Admin')}
                  ringkas={ringkasProduksi} pegawaiList={pegawaiList} katimRecords={katimRecords}
                  onShowSuccess={triggerSuccessNotification} onRingkasBerubah={() => setProduksiTick(t => t + 1)} />
              )}

              {activeTab === 'kalender_cuti' && (() => {
                const lihatSemua = userRole === 'ADMIN_SDM' || userRole === 'SUPER_ADMIN' || userRole === 'KEPALA_STASIUN' || checkHasKepalaStasiunPrivilege(currentPegawai?.id || currentUser?.employeeId, activeKepstaRecord, currentPegawai);
                const lihatDetail = lihatSemua || adaHakKatim;
                const daftarTim = Array.from(new Set(pegawaiList.filter(p => p.aktif !== false).map(p => getTimPegawai(p)))).sort();
                return (
                  <KalenderCutiView
                    pengajuan={lihatSemua ? pengajuanCuti : pengajuanCuti.filter(p => adaHakKatim ? true : p.tim === (currentPegawai ? getTimPegawai(currentPegawai) : ''))}
                    libur={liburList}
                    lihatDetail={lihatSemua}
                    timSaya={currentPegawai ? getTimPegawai(currentPegawai) : undefined}
                    daftarTim={lihatDetail ? daftarTim : []}
                  />
                );
              })()}

              {activeTab === 'proses_cuti' && (
                <ProsesCutiAdminView
                  pengajuan={pengajuanCuti}
                  pegawaiList={pegawaiList}
                  saldoBaselines={saldoBaselines}
                  libur={liburList}
                  kasubagRecords={kasubagRecords}
                  activeKepstaRecord={activeKepstaRecord}
                  adminName={currentPegawai?.nama || 'Admin SDM'}
                  onRefreshData={loadData}
                  onShowSuccess={triggerSuccessNotification}
                />
              )}

              {activeTab === 'saldo_cuti' && (
                <SaldoKalenderCutiView
                  pegawaiList={pegawaiList}
                  libur={liburList}
                  saldoBaselines={saldoBaselines}
                  semuaPengajuan={pengajuanCuti}
                  adminName={currentPegawai?.nama || 'Admin'}
                  onRefreshData={loadData}
                  onShowSuccess={triggerSuccessNotification}
                  kepstaId={activeKepstaRecord?.employeeId}
                  kasubagId={kasubagRecords.find(r => r.status === 'AKTIF')?.employeeId}
                />
              )}

              {activeTab === 'hak_akses_cuti' && (
                <HakAksesCutiView
                  pegawaiList={pegawaiList}
                  currentUser={currentUser}
                  currentPegawai={currentPegawai}
                  katimRecords={katimRecords}
                  kasubagRecords={kasubagRecords}
                  onRefreshData={loadData}
                  onShowSuccess={triggerSuccessNotification}
                />
              )}

              {activeTab === 'audit_log' && (
                <AuditLogView logs={auditLogs} currentUser={currentUser} currentPegawai={currentPegawai} />
              )}


              {activeTab === 'settings' && (
                <SettingsView 
                  currentUser={currentUser}
                  currentPegawai={currentPegawai}
                  onChangePasswordClick={() => setIsChangePasswordModalOpen(true)}
                  onResetData={handleResetDemoData} 
                  onShowSuccess={triggerSuccessNotification}
                />
              )}

              {activeTab === 'manajemen_password' && (
                <ManajemenPasswordView
                  pegawaiList={pegawaiList}
                  usersList={usersList}
                  currentUser={currentUser}
                  currentPegawai={currentPegawai}
                  onRefreshData={loadData}
                  onShowSuccess={triggerSuccessNotification}
                />
              )}
            </>
          )}
          </Suspense>
        </main>
      </div>

      {/* Global Animated Success Feedback Modal */}
      <SuccessModal
        state={successModal}
        onClose={() => setSuccessModal(prev => ({ ...prev, isOpen: false }))}
      />

      {/* Ganti password: WAJIB saat login pertama / setelah reset Admin, atau sukarela dari menu (semua peran) */}
      {currentUser && (currentUser.mustChangePassword || currentUser.isFirstLogin) ? (
        <ChangePasswordModal
          currentUser={currentUser}
          isMandatory={true}
          onSuccess={handlePasswordChangeSuccess}
        />
      ) : isChangePasswordModalOpen && currentUser ? (
        <ChangePasswordModal
          currentUser={currentUser}
          isMandatory={false}
          onClose={() => setIsChangePasswordModalOpen(false)}
          onSuccess={handlePasswordChangeSuccess}
        />
      ) : null}

      {/* Detail Submission Overlay Modal */}
      {(() => {
        const activeDetailSubmission = selectedDetailSubmission
          ? submissions.find(s => s.id === selectedDetailSubmission.id) || selectedDetailSubmission
          : null;

        if (!activeDetailSubmission) return null;

        return (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm p-4">
            <div className="min-h-full flex items-center justify-center">
            <div className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full p-6 shadow-2xl space-y-4 my-8 text-slate-800 max-h-[calc(100vh-4rem)] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="space-y-1">
                  <div className="flex items-center space-x-2">
                    <span className="font-mono text-amber-600 font-extrabold text-xs bg-amber-50 px-2 py-0.5 rounded border border-amber-200">{activeDetailSubmission.nomor}</span>
                    {activeDetailSubmission.status === 'APPROVED' && <span className="bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full text-[11px] font-bold border border-emerald-300">Disetujui Kepsta</span>}
                    {activeDetailSubmission.status === 'WAITING_APPROVAL' && <span className="bg-amber-100 text-amber-900 px-2.5 py-0.5 rounded-full text-[11px] font-bold border border-amber-300">Menunggu Kepsta</span>}
                    {activeDetailSubmission.status === 'DRAFT' && <span className="bg-blue-100 text-blue-900 px-2.5 py-0.5 rounded-full text-[11px] font-bold border border-blue-300">Draf Admin</span>}
                    {activeDetailSubmission.status === 'PERLU_REVISI' && <span className="bg-orange-100 text-orange-900 px-2.5 py-0.5 rounded-full text-[11px] font-bold border border-orange-300">Perlu Revisi</span>}
                    {activeDetailSubmission.status === 'REJECTED' && <span className="bg-rose-100 text-rose-800 px-2.5 py-0.5 rounded-full text-[11px] font-bold border border-rose-300">Ditolak</span>}
                    {activeDetailSubmission.status === 'CANCELLED' && <span className="bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-full text-[11px] font-bold border border-slate-300">Dibatalkan</span>}
                  </div>
                  <h3 className="font-bold text-slate-900 text-sm">Rincian Pengajuan Pelatihan</h3>
                </div>
                <button
                  onClick={() => setSelectedDetailSubmission(null)}
                  className="text-slate-400 hover:text-slate-700 text-xl font-bold cursor-pointer"
                >
                  &times;
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div className="bg-blue-50/70 p-3.5 rounded-xl border border-blue-100 space-y-2">
                  <h4 className="font-bold text-blue-950 text-sm">{activeDetailSubmission.judulPelatihan}</h4>
                  <p className="text-amber-800 font-semibold">Jenis Rumpun: {activeDetailSubmission.jenisPelatihan}</p>
                  <p className="text-slate-600 font-medium">Penyelenggara: {activeDetailSubmission.penyelenggara}</p>
                </div>

                <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                  <div>
                    <span className="text-slate-500 block text-[10px] uppercase font-bold">Pemohon:</span>
                    <span className="font-bold text-slate-800">{activeDetailSubmission.employeeNama}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px] uppercase font-bold">Unit Kerja:</span>
                    <span className="font-semibold text-slate-800">{activeDetailSubmission.employeeUnitKerja}</span>
                  </div>
                  <div className="col-span-2 pt-2 border-t border-slate-200">
                    <span className="text-slate-500 block text-[10px] uppercase font-bold">Jadwal Pelaksanaan:</span>
                    <span className="font-semibold text-slate-800">
                      {new Date(activeDetailSubmission.tanggalMulai).toLocaleDateString('id-ID')} s/d {new Date(activeDetailSubmission.tanggalSelesai).toLocaleDateString('id-ID')}
                    </span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-500 block text-[10px] uppercase font-bold">Lokasi:</span>
                    <span className="font-medium text-slate-800">{activeDetailSubmission.lokasi}</span>
                  </div>
                  <div className="col-span-2 pt-2 border-t border-slate-200">
                    <span className="text-slate-500 block text-[10px] uppercase font-bold">Jumlah JP (Jam Pelatihan):</span>
                    <span className="font-bold text-slate-800">{activeDetailSubmission.jumlahJp ? `${activeDetailSubmission.jumlahJp} JP` : 'Belum diisi'}</span>
                  </div>
                </div>

                {activeDetailSubmission.keterangan && (
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                    <span className="text-slate-500 block text-[10px] uppercase font-bold">Keterangan:</span>
                    <p className="text-slate-700 italic">{activeDetailSubmission.keterangan}</p>
                  </div>
                )}

                {/* Timeline History */}
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <span className="text-slate-500 block text-[10px] uppercase font-extrabold tracking-wider">
                    Riwayat Processing & Status:
                  </span>
                  {approvalHistory.filter(h => h.submissionId === activeDetailSubmission.id).length === 0 ? (
                    <p className="text-slate-400 italic text-[11px]">Belum ada catatan riwayat approval.</p>
                  ) : (
                    <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                      {approvalHistory.filter(h => h.submissionId === activeDetailSubmission.id).map(h => (
                        <div key={h.id} className="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5 text-[11px] space-y-0.5">
                          <div className="flex justify-between items-center">
                            <span className="font-bold text-slate-800">{h.actorNama} ({h.actorRole})</span>
                            <span className="text-[10px] text-slate-400 font-mono">{new Date(h.createdAt).toLocaleString('id-ID')}</span>
                          </div>
                          <div className="flex items-center space-x-1.5">
                            <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold ${
                              h.action === 'APPROVED' ? 'bg-emerald-100 text-emerald-800' :
                              h.action === 'VERIFIED' ? 'bg-blue-100 text-blue-800' :
                              h.action === 'CANCELLED' ? 'bg-slate-200 text-slate-700' :
                              'bg-rose-100 text-rose-800'
                            }`}>
                              {h.action === 'APPROVED' && 'DISETUJUI'}
                              {h.action === 'VERIFIED' && 'DIVERIFIKASI ADMIN'}
                              {h.action === 'CANCELLED' && 'DIBATALKAN'}
                              {h.action === 'REJECTED' && 'DITOLAK'}
                            </span>
                            <span className="text-slate-600 italic">"{h.note}"</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                <div>
                  {(activeDetailSubmission.status === 'DRAFT' || activeDetailSubmission.status === 'WAITING_APPROVAL') && (
                    <button
                      onClick={() => {
                        handleCancelSubmission(activeDetailSubmission.id);
                        setSelectedDetailSubmission(null);
                        triggerSuccessNotification({
                          title: 'Pengajuan Dibatalkan',
                          message: `Pengajuan ${activeDetailSubmission.nomor} (${activeDetailSubmission.judulPelatihan}) telah berhasil dibatalkan.`,
                          badge: 'SIAP SUMSEL',
                          type: 'info'
                        });
                      }}
                      className="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold px-3.5 py-2 rounded-xl text-xs transition flex items-center space-x-1.5 cursor-pointer"
                    >
                      <XCircle className="w-4 h-4 text-rose-600" />
                      <span>Batalkan Pengajuan Ini</span>
                    </button>
                  )}
                </div>

                <button
                  onClick={() => setSelectedDetailSubmission(null)}
                  className="bg-slate-200 hover:bg-slate-300 text-slate-800 px-4 py-2 rounded-xl text-xs font-bold transition"
                >
                  Tutup
                </button>
              </div>
            </div>
            </div>
          </div>
        );
      })()}

      {currentUser && sisaSesiDetik !== null && (
        <div className="fixed inset-0 z-[300] bg-slate-900/50 flex items-center justify-center p-4" role="alertdialog" aria-label="Sesi akan berakhir">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6 text-center">
            <div className="text-4xl font-extrabold text-blue-900 tabular-nums">{Math.floor(sisaSesiDetik / 60)}:{String(sisaSesiDetik % 60).padStart(2, '0')}</div>
            <h3 className="font-extrabold text-slate-900 mt-2">Masih di sana?</h3>
            <p className="text-xs text-slate-600 mt-1">Anda akan keluar otomatis karena tidak ada aktivitas hampir 60 menit. Pekerjaan yang belum disimpan bisa hilang.</p>
            <div className="flex gap-2 justify-center mt-4">
              <button onClick={() => { SessionManager.updateActivity(); setSisaSesiDetik(null); }} className="bg-blue-900 hover:bg-blue-800 text-white font-bold text-sm px-5 py-2 rounded-xl cursor-pointer">Tetap masuk</button>
              <button onClick={handleLogout} className="text-slate-600 border border-slate-300 font-bold text-sm px-4 py-2 rounded-xl cursor-pointer">Keluar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const KODE_LAYAR = (() => { try { return new URLSearchParams(window.location.search).get('layar'); } catch { return null; } })();

export default function App() {
  // Mode Layar (TV lobi): Beranda dashboard saja, tanpa login
  if (KODE_LAYAR) return <Suspense fallback={null}><LayarView token={KODE_LAYAR} /></Suspense>;
  return (
    <DropdownProvider>
      <MainAppContent />
      <DemoBar />
    </DropdownProvider>
  );
}

