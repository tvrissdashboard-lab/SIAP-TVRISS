import { SIMULASI } from '../lib/simulasi';
import React from 'react';
import { LayoutDashboard, Users, FileText, CheckSquare, History, Settings as SettingsIcon, Award, FileCheck, ShieldCheck, Crown, Key, Sparkles, BarChart3, UserCog, CalendarPlus, ClipboardCheck, Wallet, FileCheck2, CalendarDays, Clapperboard, Settings2, FlaskConical, CalendarHeart } from 'lucide-react';
import { Role, UserAccount, Pegawai, KepalaStasiunAccessRecord, checkHasKepalaStasiunPrivilege } from '../types';

export type ActiveTab = 'dashboard' | 'dashboard_tvriss' | 'pegawai' | 'pengajuan' | 'approval' | 'sertifikat_pelatihan' | 'sertifikat_pegawai' | 'audit_log' | 'settings' | 'hak_akses_kepsta' | 'hak_akses_cuti' | 'pengajuan_cuti' | 'persetujuan_cuti' | 'saldo_cuti' | 'proses_cuti' | 'kalender_cuti' | 'manajemen_password' | 'produksi' | 'produksi_admin' | 'demo' | 'info_dashboard';

type MenuGroup = 'MENU_UTAMA' | 'MONITORING' | 'PELATIHAN' | 'CUTI' | 'PRODUKSI' | 'ADMINISTRASI';

const GROUP_LABELS: Record<MenuGroup, string> = {
  MENU_UTAMA: 'Menu Utama',
  MONITORING: 'Monitoring & Informasi',
  PELATIHAN: 'Pelatihan Pegawai',
  CUTI: 'Cuti Pegawai',
  PRODUKSI: 'Produksi Acara',
  ADMINISTRASI: 'Administrasi',
};

interface SidebarProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  role: Role;
  currentUser?: UserAccount | null;
  currentPegawai?: Pegawai | null;
  activeKepstaRecord?: KepalaStasiunAccessRecord | null;
  pendingVerificationsCount: number;
  pendingApprovalsCount: number;
  pendingCertificatesCount?: number;
  adaHakKatim?: boolean;
  pendingKatimCount?: number;
  pendingProsesCutiCount?: number;
  /** false = fitur cuti belum dirilis untuk pengguna ini (menu cuti disembunyikan). */
  cutiTerbuka?: boolean;
  /** Menu Pengajuan Produksi (sudah rilis & pengguna terlibat) */
  produksiMenu?: boolean;
  /** Menu Kelola Produksi (Admin Produksi / Super Admin) */
  produksiAdmin?: boolean;
  produksiBadge?: number;
  /** Menu Mode Demo (khusus Super Admin, di luar demo) */
  demoMenu?: boolean;
  onNewSubmissionClick?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  role,
  currentUser,
  currentPegawai,
  activeKepstaRecord,
  pendingVerificationsCount,
  pendingApprovalsCount,
  pendingCertificatesCount = 0,
  adaHakKatim = false,
  pendingKatimCount = 0,
  pendingProsesCutiCount = 0,
  cutiTerbuka = true,
  produksiMenu = false,
  produksiAdmin = false,
  produksiBadge = 0,
  demoMenu = false
}) => {
  const isKepsta = checkHasKepalaStasiunPrivilege(currentPegawai?.id || currentUser?.employeeId, activeKepstaRecord, currentPegawai) || role === 'KEPALA_STASIUN';
  const isAdmin = (currentUser?.role === 'ADMIN_SDM' || currentUser?.role === 'SUPER_ADMIN' || role === 'ADMIN_SDM' || role === 'SUPER_ADMIN') && !isKepsta;
  const isPegawai = currentUser?.role === 'PEGAWAI' || role === 'PEGAWAI';

  const menuItems: Array<{
    id: ActiveTab;
    label: string;
    icon: any;
    badge: number | null;
    badgeColor?: string;
    isNew?: boolean;
    show: boolean;
    group: MenuGroup;
  }> = [
    {
      id: 'dashboard',
      label: isAdmin ? 'Dashboard Admin' : (isKepsta ? 'Dashboard Monitoring' : 'Dashboard Pegawai'),
      icon: LayoutDashboard,
      badge: null,
      show: true,
      group: 'MENU_UTAMA',
    },
    {
      id: 'dashboard_tvriss',
      label: 'Dashboard TVRI Sumsel',
      icon: BarChart3,
      badge: null,
      isNew: true,
      show: true,
      group: 'MONITORING',
    },
    {
      id: 'info_dashboard',
      label: 'Agenda & Prestasi',
      icon: CalendarHeart,
      badge: null,
      isNew: true,
      show: isAdmin,
      group: 'MONITORING',
    },
    {
      id: 'pengajuan',
      label: isAdmin ? 'Data Pelatihan Pegawai' : (isKepsta ? 'Monitoring Pelatihan' : 'Riwayat Pelatihan Saya'),
      icon: FileText,
      badge: null,
      show: true,
      group: 'PELATIHAN',
    },
    {
      id: 'approval',
      label: isKepsta ? 'Persetujuan Kepsta' : 'Verifikasi & Approval',
      icon: CheckSquare,
      badge: isKepsta ? (pendingApprovalsCount > 0 ? pendingApprovalsCount : null) : (isAdmin && pendingVerificationsCount > 0 ? pendingVerificationsCount : null),
      badgeColor: isKepsta ? 'bg-amber-500 text-slate-950 font-bold' : 'bg-blue-600 text-white font-bold',
      show: isAdmin || isKepsta,
      group: 'PELATIHAN',
    },
    {
      id: 'sertifikat_pegawai',
      label: isKepsta ? 'Monitoring Sertifikat' : 'Verifikasi Sertifikat',
      icon: FileCheck,
      badge: isAdmin && pendingCertificatesCount > 0 ? pendingCertificatesCount : null,
      badgeColor: 'bg-amber-500 text-slate-950 font-bold',
      show: isAdmin || isKepsta,
      group: 'PELATIHAN',
    },
    {
      id: 'sertifikat_pelatihan',
      label: 'Sertifikat Pelatihan',
      icon: Award,
      badge: null,
      show: isPegawai,
      group: 'PELATIHAN',
    },
    {
      id: 'pengajuan_cuti',
      label: 'Pengajuan Cuti',
      icon: CalendarPlus,
      badge: null,
      isNew: true,
      show: isPegawai && !isKepsta && cutiTerbuka,
      group: 'CUTI',
    },
    {
      id: 'persetujuan_cuti',
      label: 'Persetujuan Cuti Tim',
      icon: ClipboardCheck,
      badge: pendingKatimCount > 0 ? pendingKatimCount : null,
      badgeColor: 'bg-amber-500 text-slate-950 font-bold',
      show: adaHakKatim && !isKepsta && !isAdmin && cutiTerbuka,
      group: 'CUTI',
    },
    {
      id: 'proses_cuti',
      label: 'Proses Cuti Pegawai',
      icon: FileCheck2,
      badge: pendingProsesCutiCount > 0 ? pendingProsesCutiCount : null,
      badgeColor: 'bg-blue-600 text-white font-bold',
      isNew: true,
      show: isAdmin,
      group: 'CUTI',
    },
    {
      id: 'kalender_cuti',
      label: 'Kalender Cuti',
      icon: CalendarDays,
      badge: null,
      show: cutiTerbuka,
      group: 'CUTI',
    },
    {
      id: 'saldo_cuti',
      label: 'Saldo & Kalender Cuti',
      icon: Wallet,
      badge: null,
      show: isAdmin,
      group: 'CUTI',
    },
    {
      id: 'produksi',
      label: 'Pengajuan Produksi',
      icon: Clapperboard,
      badge: produksiBadge > 0 ? produksiBadge : null,
      isNew: true,
      show: produksiMenu,
      group: 'PRODUKSI',
    },
    {
      id: 'produksi_admin',
      label: 'Kelola Produksi',
      icon: Settings2,
      badge: null,
      show: produksiAdmin,
      group: 'PRODUKSI',
    },
    {
      id: 'demo',
      label: 'Mode Demo',
      icon: FlaskConical,
      badge: null,
      show: demoMenu,
      group: 'ADMINISTRASI',
    },
    {
      id: 'pegawai',
      label: isKepsta ? 'Monitoring Data Pegawai' : 'Data Pegawai TVRI',
      icon: Users,
      badge: null,
      show: isAdmin || isKepsta,
      group: 'ADMINISTRASI',
    },
    {
      id: 'manajemen_password',
      label: 'Manajemen Password Pegawai',
      icon: Key,
      badge: null,
      show: isAdmin,
      group: 'ADMINISTRASI',
    },
    {
      id: 'hak_akses_kepsta',
      label: 'Hak Akses Kepala Stasiun',
      icon: Crown,
      badge: null,
      show: isAdmin,
      group: 'ADMINISTRASI',
    },
    {
      id: 'hak_akses_cuti',
      label: 'Hak Akses Pejabat Cuti',
      icon: UserCog,
      badge: null,
      show: isAdmin,
      group: 'ADMINISTRASI',
    },
    {
      id: 'audit_log',
      label: 'Audit Log & Keamanan System',
      icon: History,
      badge: null,
      show: isAdmin || isKepsta,
      group: 'ADMINISTRASI',
    },
    {
      id: 'settings',
      label: 'Pengaturan System',
      icon: SettingsIcon,
      badge: null,
      show: isAdmin,
      group: 'ADMINISTRASI',
    }
  ];

  const groupOrder: MenuGroup[] = ['MENU_UTAMA', 'MONITORING', 'PELATIHAN', 'CUTI', 'PRODUKSI', 'ADMINISTRASI'];
  // Akun Admin Produksi hanya melihat menu produksi (+ Dashboard TVRI Sumsel)
  const khususProduksi = currentUser?.role === 'ADMIN_PRODUKSI';

  return (
    <aside className="w-full md:w-64 bg-white border-r border-slate-200/80 shrink-0 flex flex-col justify-between py-5 shadow-sm">
      <div className="space-y-5 overflow-y-auto">
        {/* Navigation Sections */}
        <div className="px-3 space-y-4">
          {groupOrder.map((groupKey) => {
            const itemsInGroup = menuItems.filter(item => item.group === groupKey && item.show && !(SIMULASI && ['dashboard_tvriss', 'info_dashboard', 'demo'].includes(item.id)) && (!khususProduksi || item.group === 'PRODUKSI' || item.id === 'dashboard_tvriss'));
            if (itemsInGroup.length === 0) return null;

            return (
              <div key={groupKey} className="space-y-1">
                <p className="px-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">
                  {GROUP_LABELS[groupKey]}
                </p>
                {itemsInGroup.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      id={`nav-item-${item.id}`}
                      onClick={() => setActiveTab(item.id)}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs transition-all duration-150 cursor-pointer ${
                        isActive
                          ? 'bg-gradient-to-r from-blue-950 via-blue-900 to-indigo-900 text-white font-extrabold shadow-md shadow-blue-950/20 border border-blue-800/80 ring-1 ring-blue-700/40'
                          : 'text-slate-600 hover:bg-slate-100/90 hover:text-slate-900 font-semibold'
                      }`}
                    >
                      <div className="flex items-center space-x-2.5 min-w-0">
                        <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-amber-300' : 'text-slate-500'}`} />
                        <span className="truncate">{item.label}</span>
                        {item.isNew && (
                          <span className={`flex items-center space-x-0.5 text-[9px] px-1.5 py-0.5 rounded-full font-black shrink-0 ${
                            isActive ? 'bg-amber-300 text-blue-950' : 'bg-amber-400 text-slate-950'
                          }`}>
                            <Sparkles className="w-2.5 h-2.5" />
                            <span>BARU</span>
                          </span>
                        )}
                      </div>
                      {item.badge !== null && item.badge > 0 && (
                        <span className={`text-[10px] px-2 py-0.5 rounded-full shadow-sm shrink-0 ${item.badgeColor || 'bg-amber-400 text-slate-950 font-black'}`}>
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      {/* Footer Info Box */}
      <div className="px-4 pt-4 border-t border-slate-100 space-y-2">
        {isKepsta && (
          <div className="bg-gradient-to-r from-amber-500/10 via-amber-500/20 to-amber-600/10 border border-amber-400/50 rounded-xl p-2.5 text-xs text-amber-950 flex items-center space-x-2 shadow-sm">
            <Crown className="w-4 h-4 text-amber-600 shrink-0" />
            <div>
              <p className="font-extrabold text-[11px] text-amber-900 leading-tight">Hak Akses: Kepala Stasiun</p>
              <p className="text-[10px] text-amber-800 font-medium">Special Privilege Access Aktif</p>
            </div>
          </div>
        )}

        <div className="bg-blue-50/70 rounded-xl p-3 border border-blue-100 text-[11px] text-slate-600 space-y-1">
          <div className="flex items-center space-x-1.5 text-blue-900 font-bold">
            <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
            <span>TVRI SUMSEL SIAP</span>
          </div>
          <p className="text-[10px] text-slate-500 leading-relaxed">
            Sistem Informasi Akselerasi Pelayanan TVRI Stasiun Sumatera Selatan.
          </p>
        </div>
      </div>
    </aside>
  );
};
