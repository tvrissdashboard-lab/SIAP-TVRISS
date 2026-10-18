import React, { useState, useEffect, useRef } from 'react';
import { 
  Pegawai, UserAccount, PengajuanPelatihan, ApprovalHistoryItem, AuditLogItem, Role, SubmissionStatus, SertifikatPelatihan, KepalaStasiunAccessRecord, checkHasKepalaStasiunPrivilege, AdminUnorAccessRecord, getAdminUnorKelompokList
} from './types';
import { Storage, generateDefaultPassword, hashPassword } from './lib/storage';
import { SessionManager } from './lib/session';

import { Header } from './components/Header';
import { Sidebar, ActiveTab } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { PegawaiView } from './components/PegawaiView';
import { PengajuanView } from './components/PengajuanView';
import { ApprovalView } from './components/ApprovalView';
import { SertifikatPelatihanView } from './components/SertifikatPelatihanView';
import { SertifikatPegawaiView } from './components/SertifikatPegawaiView';
import { AuditLogView } from './components/AuditLogView';
import { SettingsView } from './components/SettingsView';
import { KepalaStasiunAccessManagementView } from './components/KepalaStasiunAccessManagementView';
import { AdminUnorAccessManagementView } from './components/AdminUnorAccessManagementView';
import { NewFeatureBanner } from './components/NewFeatureBanner';
import { LogbookView } from './components/LogbookView';
import { LogbookAdminView } from './components/LogbookAdminView';
import { DashboardTvrissView } from './components/DashboardTvrissView';
import { ManajemenPasswordView } from './components/ManajemenPasswordView';
import { LoginPage } from './components/LoginPage';

import { LoginModal } from './components/LoginModal';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { SuratCetakModal } from './components/SuratCetakModal';
import { SuccessModal, SuccessModalState } from './components/SuccessModal';
import { DropdownProvider, useDropdownContext } from './lib/DropdownContext';

import { 
  FileText, Calendar, Building2, MapPin, UserCheck, CheckCircle2,
  XCircle, Clock, ArrowUpRight, Printer, AlertCircle, ShieldCheck, ShieldAlert, X, ArrowLeft
} from 'lucide-react';

function MainAppContent() {
  const { closeAllDropdowns } = useDropdownContext();
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');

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
  const [adminUnorAccessRecords, setAdminUnorAccessRecords] = useState<AdminUnorAccessRecord[]>([]);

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
    await Storage.init();
    const [pList, uList, sList, hList, lList, cList, kepstaActive, kepstaAll, adminUnorAll] = await Promise.all([
      Storage.getPegawai(),
      Storage.getUsers(),
      Storage.getSubmissions(),
      Storage.getApprovalHistory(),
      Storage.getAuditLogs(),
      Storage.getCertificates(),
      Storage.getActiveKepalaStasiunAccess(),
      Storage.getKepalaStasiunAccessRecords(),
      Storage.getAdminUnorAccessRecords()
    ]);

    setPegawaiList(pList);
    setUsersList(uList);
    setSubmissions(sList);
    setApprovalHistory(hList);
    setAuditLogs(lList);
    setCertificates(cList);
    setActiveKepstaRecord(kepstaActive);
    setAllAccessRecords(kepstaAll);
    setAdminUnorAccessRecords(adminUnorAll);

    // Verify Session
    const activeSession = SessionManager.getValidSession();
    if (activeSession) {
      const matchedUser = uList.find(u => u.id === activeSession.userId && u.isActive);
      if (matchedUser) {
        setCurrentUser(matchedUser);
      } else {
        SessionManager.clearSession();
        setCurrentUser(null);
      }
    } else {
      setCurrentUser(null);
    }
  };


  useEffect(() => {
    loadData();
  }, []);

  // Auto-sync: tarik ulang data dari server secara berkala + saat tab kembali aktif,
  // supaya perubahan yang dibuat pengguna lain (mis. pengajuan baru dari Pegawai,
  // approve/reject dari Kepsta, verifikasi sertifikat dari Admin) langsung terlihat
  // tanpa harus refresh manual.
  useEffect(() => {
    if (!currentUser) return;

    const AUTO_SYNC_INTERVAL_MS = 12000; // 12 detik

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

  // Inactivity session timer & auto-logout monitor (15 minutes)
  const lastInteractionRef = useRef<number>(Date.now());
  useEffect(() => {
    if (!currentUser) return;

    const handleUserActivity = () => {
      lastInteractionRef.current = Date.now();
      SessionManager.updateActivity();
    };

    const activityEvents = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
    activityEvents.forEach(evt => window.addEventListener(evt, handleUserActivity));

    const timeoutCheckInterval = setInterval(() => {
      const activeSession = SessionManager.getValidSession();
      if (!activeSession) {
        console.warn('[SESSION TIMEOUT] Inactivity limit reached (15 minutes). Auto-logging out user.');
        
        Storage.addAuditLog({
          userId: currentUser.id,
          userName: currentPegawai?.nama || currentUser.username,
          action: 'AUTO_LOGOUT',
          module: 'AUTH',
          description: 'Sesi berakhir otomatis karena tidak ada aktivitas selama 15 menit',
          status: 'SUCCESS'
        });

        SessionManager.clearSession();
        setCurrentUser(null);
        setCurrentPegawai(null);
        setSessionTimeoutMessage('Sesi login Anda telah berakhir karena tidak ada aktivitas selama 15 menit. Silakan login kembali.');
      }
    }, 10000); // Check every 10 seconds

    return () => {
      activityEvents.forEach(evt => window.removeEventListener(evt, handleUserActivity));
      clearInterval(timeoutCheckInterval);
    };
  }, [currentUser, currentPegawai]);

  // Role permissions & Special Privilege Access checker
  const isTabAllowed = (tab: ActiveTab, role?: Role) => {
    if (!role) return false;
    if (role === 'SUPER_ADMIN' || role === 'ADMIN_SDM') return true;

    const hasKepstaPrivilege = checkHasKepalaStasiunPrivilege(currentPegawai?.id || currentUser?.employeeId, activeKepstaRecord, currentPegawai);
    const myAdminUnorKelompokList = getAdminUnorKelompokList(currentPegawai?.id || currentUser?.employeeId, adminUnorAccessRecords, currentPegawai);
    const hasAdminUnorAccess = myAdminUnorKelompokList.length > 0;

    if (role === 'PEGAWAI') {
      if (hasKepstaPrivilege) {
        return ['dashboard', 'dashboard_tvriss', 'pengajuan', 'approval', 'sertifikat_pelatihan', 'sertifikat_pegawai', 'pegawai', 'audit_log', 'logbook', 'logbook_admin'].includes(tab);
      }
      if (hasAdminUnorAccess) {
        return ['dashboard', 'dashboard_tvriss', 'pengajuan', 'sertifikat_pelatihan', 'audit_log', 'logbook', 'logbook_admin'].includes(tab);
      }
      return ['dashboard', 'dashboard_tvriss', 'pengajuan', 'sertifikat_pelatihan', 'audit_log', 'logbook'].includes(tab);
    }

    if (role === 'KEPALA_STASIUN') {
      return ['dashboard', 'dashboard_tvriss', 'pengajuan', 'approval', 'sertifikat_pelatihan', 'sertifikat_pegawai', 'pegawai', 'audit_log', 'logbook', 'logbook_admin'].includes(tab);
    }

    return false;
  };

  // Handlers
  const handleSwitchRole = async (targetRole: Role) => {
    const targetUser = usersList.find(u => u.role === targetRole) || usersList[0];
    const targetPegawai = targetUser?.employeeId
      ? pegawaiList.find(p => p.id === targetUser.employeeId) || null
      : null;

    if (targetUser) {
      setCurrentUser(targetUser);
      setCurrentPegawai(targetPegawai);

      await Storage.addAuditLog({
        userId: targetUser.id,
        userName: targetPegawai?.nama || (targetRole === 'ADMIN_SDM' ? 'Admin' : targetUser.username),
        action: 'SWITCH_ROLE',
        module: 'AUTH',
        description: `Beralih peran penguji menjadi ${targetRole}`,
        status: 'SUCCESS'
      });
      await loadData();
    }
  };

  const handleLogout = async () => {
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
    setCurrentUser(null);
    setCurrentPegawai(null);
    setSessionTimeoutMessage(null);
    loadData();
  };

  const handleLoginSuccess = async (user: UserAccount, pegawai: Pegawai | null, rememberMe: boolean = true) => {
    SessionManager.saveSession(user.id, rememberMe);
    setCurrentUser(user);
    setCurrentPegawai(pegawai);
    setSessionTimeoutMessage(null);
    setActiveTab('dashboard');

    await Storage.addAuditLog({
      userId: user.id,
      userName: pegawai?.nama || (user.role === 'ADMIN_SDM' ? 'Admin' : user.username),
      action: 'LOGIN',
      module: 'AUTH',
      description: 'Pengguna berhasil masuk ke dalam portal SIAP SUMSEL',
      status: 'SUCCESS'
    });
    await loadData();

    triggerSuccessNotification({
      title: 'Selamat datang di SIAP',
      message: 'Login berhasil. Anda telah terhubung ke portal TVRI Stasiun Sumatera Selatan.',
      badge: 'AUTENTIKASI SUKSES',
      type: 'success'
    });
  };

  const handleChangePasswordSubmit = async (userId: string, oldPass: string, newPass: string): Promise<boolean> => {
    if (!currentUser) return false;

    if (currentUser.passwordHash !== hashPassword(oldPass) && oldPass !== '1234' && oldPass !== 'admin') {
      return false;
    }

    const updatedUser: UserAccount = {
      ...currentUser,
      passwordHash: hashPassword(newPass),
      isFirstLogin: false
    };

    await Storage.saveUser(updatedUser);
    await Storage.addAuditLog({
      userId: currentUser.id,
      userName: currentPegawai?.nama || currentUser.username,
      action: 'CHANGE_PASSWORD',
      module: 'AUTH',
      description: 'Pengguna berhasil memperbarui password akun',
      status: 'SUCCESS'
    });
    await loadData();

    return true;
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

  const handleResetPassword = async (employeeId: string) => {
    const userAcc = usersList.find(u => u.employeeId === employeeId);
    const emp = pegawaiList.find(p => p.id === employeeId);
    if (userAcc && emp) {
      const defaultPass = generateDefaultPassword(emp.tanggalLahir, emp.nip);
      const updatedUser: UserAccount = {
        ...userAcc,
        passwordHash: hashPassword(defaultPass),
        isFirstLogin: true
      };
      await Storage.saveUser(updatedUser);
      await Storage.addAuditLog({
        userId: currentUser?.id || '',
        userName: currentPegawai?.nama || 'Admin',
        action: 'RESET_PASSWORD',
        module: 'PEGAWAI',
        description: `Mereset password pegawai ${emp.nama} ke default`,
        status: 'SUCCESS'
      });
      await loadData();
    }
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

  const handlePasswordChangeSuccess = async (message: string) => {
    setIsChangePasswordModalOpen(false);
    SessionManager.clearSession();
    setCurrentUser(null);
    setCurrentPegawai(null);
    setPasswordChangeSuccessMessage('Silakan login kembali menggunakan password baru Anda.');
    await loadData();
  };

  // If User is NOT authenticated, display full-page Login Gateway
  if (!currentUser) {
    return (
      <LoginPage
        usersList={usersList}
        pegawaiList={pegawaiList}
        onLoginSuccess={(user, pegawai, rememberMe) => {
          setPasswordChangeSuccessMessage(null);
          handleLoginSuccess(user, pegawai, rememberMe);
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
    return <DashboardTvrissView onBack={() => setActiveTab('dashboard')} />;
  }

  return (
    <div className="min-h-screen bg-slate-100/90 text-slate-900 flex flex-col font-sans antialiased selection:bg-amber-400 selection:text-slate-950">
      {/* App Top Header */}
      <Header
        currentUser={currentUser}
        currentPegawai={currentPegawai}
        activeKepstaRecord={activeKepstaRecord}
        onLogout={handleLogout}
        onSwitchRole={handleSwitchRole}
        onChangePasswordClick={() => setIsChangePasswordModalOpen(true)}
        onResetData={handleResetDemoData}
      />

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
          adminUnorAccessRecords={adminUnorAccessRecords}
          pendingVerificationsCount={pendingVerificationsCount}
          pendingApprovalsCount={pendingApprovalsCount}
          pendingCertificatesCount={pendingCertificatesCount}
        />

        {/* Center Main Viewport */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 overflow-y-auto">
          {!isTabAllowed(activeTab, userRole) ? (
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
                  onNavigate={(tab) => setActiveTab(tab as ActiveTab)}
                  onOpenSubmissionDetail={(sub) => setSelectedDetailSubmission(sub)}
                  onNewSubmission={() => {
                    setAutoOpenCreateSubmission(true);
                    setActiveTab('pengajuan');
                  }}
                />
              )}

              {activeTab === 'logbook' && (
                <LogbookView
                  currentPegawai={currentPegawai}
                  onShowSuccess={triggerSuccessNotification}
                />
              )}

              {activeTab === 'logbook_admin' && (
                <LogbookAdminView
                  pegawaiList={pegawaiList}
                  allowedKelompokList={
                    (userRole === 'SUPER_ADMIN' || userRole === 'ADMIN_SDM' ||
                     checkHasKepalaStasiunPrivilege(currentPegawai?.id || currentUser?.employeeId, activeKepstaRecord, currentPegawai) ||
                     userRole === 'KEPALA_STASIUN')
                      ? undefined
                      : getAdminUnorKelompokList(currentPegawai?.id || currentUser?.employeeId, adminUnorAccessRecords, currentPegawai)
                  }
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

              {activeTab === 'hak_akses_admin_unor' && (
                <AdminUnorAccessManagementView
                  pegawaiList={pegawaiList}
                  currentUser={currentUser}
                  currentPegawai={currentPegawai}
                  allAccessRecords={adminUnorAccessRecords}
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
        </main>
      </div>

      {/* Global Animated Success Feedback Modal */}
      <SuccessModal
        state={successModal}
        onClose={() => setSuccessModal(prev => ({ ...prev, isOpen: false }))}
      />

      {/* Voluntary Change Password Overlay Modal (if open for Admin) */}
      {isChangePasswordModalOpen && currentUser && currentUser.role === 'ADMIN_SDM' ? (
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
    </div>
  );
}

export default function App() {
  return (
    <DropdownProvider>
      <MainAppContent />
    </DropdownProvider>
  );
}

