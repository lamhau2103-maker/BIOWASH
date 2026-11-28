import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  CloudUpload,
  Copy,
  Database,
  History,
  LayoutDashboard,
  LogOut,
  Settings,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { supabase } from './lib/supabase';
import { repository } from './lib/repository';
import { SUPABASE_SCHEMA_AND_RLS_SQL } from './lib/supabaseSchemaSql';
import { clearOfflineQueue } from './lib/offlineQueue';
import { useAppData } from './hooks/useAppData';
import { useDevice } from './hooks/useDevice';
import { NavTabId, useUIPreferences } from './hooks/useUIPreferences';
import { AppSettings, Profile, Site } from './types/database';
import { GlassSkeleton, PWAInstallButton } from './components/CommonUI';
import { LoginScreen } from './components/LoginScreen';
import { DashboardView } from './components/DashboardView';
import { InspectionView } from './components/InspectionView';
import { CorrectiveActionsView } from './components/CorrectiveActionsView';
import { HistoryView } from './components/HistoryView';
import { SettingsView } from './components/SettingsView';
import { SiteManagementModal } from './components/SiteManagementModal';
import { ItemManagerModal } from './components/ItemManagerModal';

const NAV_ICON_MAP: Record<NavTabId, React.FC<{ className?: string }>> = {
  overview: LayoutDashboard,
  inspect: ClipboardCheck,
  actions: AlertTriangle,
  history: History,
  settings: Settings,
};

export default function App() {
  const { deviceType, prefersReducedMotion } = useDevice();
  const {
    prefs: uiPrefs,
    updatePrefs: updateUIPrefs,
    resetToDefault: resetUIPrefs,
    applyPresetLayout,
    exportPrefsToCSV,
    importPrefsFromCSV,
  } = useUIPreferences(deviceType, prefersReducedMotion);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<NavTabId>(uiPrefs.defaultTab || 'overview');
  const [selectedSiteId, setSelectedSiteId] = useState<string | null>(null);
  const [historySiteFilter, setHistorySiteFilter] = useState<string | null>(null);
  const [actionsSiteFilter, setActionsSiteFilter] = useState<string | null>(null);

  // Modals & Legacy Sync State
  const [showSiteModal, setShowSiteModal] = useState(false);
  const [initialEditSite, setInitialEditSite] = useState<Site | null>(null);
  const [managingItemsSite, setManagingItemsSite] = useState<Site | null>(null);
  const [showSqlModal, setShowSqlModal] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);
  const [isSyncingLegacy, setIsSyncingLegacy] = useState(false);
  const [hasLegacyData, setHasLegacyData] = useState<boolean>(() =>
    repository.hasLegacyLocalData()
  );

  // Search Input Ref for '/' keyboard shortcut
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Business logic thresholds & contact time (in-memory)
  const [settings, setSettings] = useState<AppSettings>({
    thresholdGood: 90,
    thresholdWarning: 75,
    defaultContactMinutes: 20,
    theme: uiPrefs.themeMode === 'light' ? 'light' : 'dark',
  });

  const isAuthenticated = !!profile;
  const {
    isOnline,
    overview,
    sites,
    checklistItems,
    inspections,
    inspectionResults,
    correctiveActions,
    vehicleWashes,
    loading,
    error,
    toastMessage,
    pendingOfflineCount,
    showToast,
    refreshAll,
  } = useAppData(isAuthenticated);

  const handleLogout = useCallback(async (reason?: string) => {
    await supabase.auth.signOut().catch(() => {});
    await clearOfflineQueue();
    setProfile(null);
    if (reason) {
      setAuthNotice(reason);
    }
  }, []);

  const handleSyncLegacyData = useCallback(async () => {
    if (isSyncingLegacy) return;
    setIsSyncingLegacy(true);
    try {
      const { syncedCount, errors } = await repository.syncLegacyLocalDataToSupabase({
        sites,
        checklistItems,
        inspections,
        inspectionResults,
        correctiveActions,
        vehicleWashes,
      });
      setHasLegacyData(repository.hasLegacyLocalData());
      await refreshAll();
      if (errors.length > 0) {
        showToast(
          `Đã đẩy ${syncedCount} bản ghi. Lưu ý RLS Supabase: ${errors[0]}`
        );
      } else {
        showToast(
          syncedCount > 0
            ? `Đã đồng bộ thành công ${syncedCount} bản ghi dữ liệu lên các bảng Supabase!`
            : 'Dữ liệu trên trình duyệt đã đồng bộ hoàn toàn với Supabase!'
        );
      }
    } catch (e) {
      showToast(
        e instanceof Error
          ? `Lỗi đồng bộ lên Supabase: ${e.message}`
          : 'Không thể đồng bộ dữ liệu lên Supabase.'
      );
    } finally {
      setIsSyncingLegacy(false);
    }
  }, [
    isSyncingLegacy,
    sites,
    checklistItems,
    inspections,
    inspectionResults,
    correctiveActions,
    vehicleWashes,
    refreshAll,
    showToast,
  ]);

  // Laptop/Desktop Keyboard Shortcuts: G+D (Overview), G+L (History), N (New Inspection), / (Search)
  const lastKeyGRef = useRef<number>(0);

  useEffect(() => {
    if (!isAuthenticated) return;
    setHasLegacyData(repository.hasLegacyLocalData());
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isInput) return;

      const key = e.key.toLowerCase();
      const now = Date.now();

      if (key === 'g') {
        lastKeyGRef.current = now;
        return;
      }

      if (now - lastKeyGRef.current < 1000) {
        if (key === 'd') {
          e.preventDefault();
          setActiveTab('overview');
          lastKeyGRef.current = 0;
          return;
        }
        if (key === 'l') {
          e.preventDefault();
          setActiveTab('history');
          lastKeyGRef.current = 0;
          return;
        }
      }

      if (key === 'n') {
        e.preventDefault();
        setActiveTab('inspect');
        return;
      }

      if (e.key === '/') {
        e.preventDefault();
        setActiveTab('overview');
        window.setTimeout(() => {
          searchInputRef.current?.focus();
        }, 50);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAuthenticated]);

  // Mandatory Login Screen when not authenticated
  if (!profile) {
    return (
      <LoginScreen
        onLoginSuccess={(prof) => {
          setAuthNotice(null);
          setProfile(prof);
          setActiveTab(uiPrefs.defaultTab || 'overview');
        }}
        externalMessage={authNotice}
      />
    );
  }

  const openActionsCount = correctiveActions.filter((a) => a.status !== 'closed').length;
  const visibleNavItems = uiPrefs.navItems.filter((n) => n.visible).slice(0, 5);

  return (
    <div className="biowash-mesh-bg w-full relative overflow-x-hidden text-slate-900">
      {/* Realtime / Sync Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-24 md:bottom-6 right-4 z-50 rounded-xl bg-slate-900 text-white px-4 py-3 text-xs sm:text-sm font-semibold shadow-xl border border-slate-700 max-w-sm">
          {toastMessage}
        </div>
      )}

      {/* TOP NAVIGATION BAR */}
      <header className="sticky top-0 z-30 glass-panel rounded-none border-x-0 border-t-0 px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-4">
        {/* Zone 1: Single-line Brand Wordmark */}
        <div className="flex items-center gap-2.5 shrink-0 min-w-0">
          <div className="w-9 h-9 rounded-lg logo-3d-shimmer flex items-center justify-center p-1 shrink-0">
            <img
              src="/assets/aistudio/23-logo-thai-viet-corporation-removebg-preview__1__370dbc13.png"
              alt="THAI VIET CORPORATION Logo"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="flex flex-col leading-tight shrink-0">
            <span className="font-bold text-sm sm:text-[15px] tracking-tight whitespace-nowrap uppercase text-slate-900">
              THAI VIET CORPORATION
            </span>
            <span className="text-[11px] font-medium text-slate-500 hidden lg:inline whitespace-nowrap">
              Giám Sát An Toàn Sinh Học & Sát Khuẩn
            </span>
          </div>
        </div>

        {/* Zone 2: Live Connection Status & User Profile */}
        <div className="flex items-center gap-3 sm:gap-4 text-xs overflow-hidden">
          <div className="flex items-center gap-1.5 whitespace-nowrap shrink-0 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200/80">
            {isOnline ? (
              <>
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <Wifi className="w-3.5 h-3.5 text-emerald-600 hidden sm:inline" />
                <span className="font-semibold text-emerald-700">Supabase Trực tuyến</span>
              </>
            ) : (
              <>
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                <WifiOff className="w-3.5 h-3.5 text-amber-600" />
                <span className="font-semibold text-amber-700">
                  Ngoại tuyến {pendingOfflineCount > 0 ? `(Chờ ĐB: ${pendingOfflineCount})` : ''}
                </span>
              </>
            )}
          </div>

          <div className="hidden md:flex items-center gap-1.5 truncate text-slate-700">
            <span className="font-bold text-slate-900 truncate">{profile.full_name}</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="text-sky-700 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-md font-bold uppercase text-[10px]">
              {profile.role}
            </span>
          </div>
        </div>

        {/* Zone 3: Primary Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={handleSyncLegacyData}
            disabled={isSyncingLegacy}
            className="min-h-[38px] px-2.5 sm:px-3 rounded-lg glass-tool text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 disabled:opacity-50"
            title="Đẩy dữ liệu hiện có trong trình duyệt (localStorage / bộ nhớ tạm) lên các bảng Supabase"
          >
            <CloudUpload className="w-3.5 h-3.5 text-sky-600 shrink-0" />
            <span className="hidden sm:inline">
              {isSyncingLegacy ? 'Đang đồng bộ...' : 'Đồng bộ dữ liệu cũ lên Supabase'}
            </span>
            <span className="sm:hidden">
              {isSyncingLegacy ? 'Đang ĐB...' : 'Đồng bộ'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowSqlModal(true)}
            className="min-h-[38px] px-2.5 sm:px-3 rounded-lg glass-tool text-xs font-semibold hidden xl:flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
            title="Xem mã SQL tạo bảng và Policy RLS trên Supabase"
          >
            <Database className="w-3.5 h-3.5 text-slate-600 shrink-0" />
            <span>SQL & RLS</span>
          </button>

          <div className="hidden lg:block">
            <PWAInstallButton compact />
          </div>
          <button
            type="button"
            onClick={() => handleLogout()}
            className="min-h-[38px] px-2.5 sm:px-3 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Đăng xuất</span>
          </button>
        </div>
      </header>

      {/* ADAPTIVE WORKSPACE CONTAINER (max 1600px centered, 100dvh compliant) */}
      <div className="max-w-[1600px] mx-auto flex min-h-[calc(100dvh-3.5rem)]">
        {/* TABLET (640-1024px): Left Icon Rail */}
        {deviceType === 'tablet' && (
          <aside className="w-20 shrink-0 p-2.5">
            <div className="glass-card p-2 space-y-1.5 sticky top-18 flex flex-col items-center">
              {visibleNavItems.map((item) => {
                const Icon = NAV_ICON_MAP[item.id];
                const isActive = activeTab === item.id;
                const badge =
                  item.id === 'actions' && openActionsCount > 0 ? openActionsCount : undefined;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`w-14 min-h-[54px] rounded-xl flex flex-col items-center justify-center relative transition ${
                      isActive
                        ? 'glass-tab-active'
                        : 'glass-tool text-slate-700'
                    }`}
                    title={item.label}
                  >
                    <Icon className="w-5 h-5" />
                    <span className="text-[10px] font-bold mt-1 truncate max-w-[50px]">
                      {item.label}
                    </span>
                    {badge !== undefined && (
                      <span className="absolute -top-1 -right-1 bg-rose-600 text-white text-[10px] font-mono font-bold px-1.5 rounded-full">
                        {badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </aside>
        )}

        {/* LAPTOP / DESKTOP (>1024px): Collapsible Left Sidebar */}
        {deviceType === 'desktop' && (
          <aside
            className={`shrink-0 p-4 transition-all duration-200 ${
              uiPrefs.sidebarCollapsed ? 'w-22' : 'w-60'
            }`}
          >
            <div className="glass-card p-3 space-y-1.5 sticky top-18">
              <div className="flex items-center justify-between px-1.5 pb-2 border-b border-slate-200">
                {!uiPrefs.sidebarCollapsed && (
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Điều hướng
                  </span>
                )}
                <button
                  type="button"
                  onClick={() =>
                    updateUIPrefs({ sidebarCollapsed: !uiPrefs.sidebarCollapsed })
                  }
                  className="min-h-[34px] min-w-[34px] rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 ml-auto"
                  title={uiPrefs.sidebarCollapsed ? 'Mở rộng sidebar' : 'Thu gọn sidebar'}
                >
                  {uiPrefs.sidebarCollapsed ? (
                    <ChevronRight className="w-4 h-4" />
                  ) : (
                    <ChevronLeft className="w-4 h-4" />
                  )}
                </button>
              </div>

              {visibleNavItems.map((item) => {
                const Icon = NAV_ICON_MAP[item.id];
                const isActive = activeTab === item.id;
                const badge =
                  item.id === 'actions' && openActionsCount > 0 ? openActionsCount : undefined;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`w-full min-h-[44px] px-3 rounded-xl text-sm font-semibold flex items-center justify-between transition whitespace-nowrap shrink-0 relative ${
                      isActive
                        ? 'glass-tab-active font-bold'
                        : 'glass-tab-idle'
                    }`}
                    title={item.label}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 shrink-0" />
                      {!uiPrefs.sidebarCollapsed && <span>{item.label}</span>}
                    </span>
                    {badge !== undefined && (
                      <span
                        className={`text-xs font-mono font-bold px-2 py-0.5 rounded-md ${
                          uiPrefs.sidebarCollapsed
                            ? 'absolute -top-1 -right-1 bg-rose-600 text-white text-[10px]'
                            : isActive
                            ? 'bg-white/25 text-white'
                            : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </aside>
        )}

        {/* MAIN VIEWPORT CONTENT */}
        <main
          className={`flex-1 p-3 sm:p-5 min-w-0 ${
            deviceType === 'mobile' ? 'pb-safe-dock' : 'pb-10'
          } ${uiPrefs.oneHandedMode && deviceType === 'mobile' ? 'pt-14' : ''}`}
        >
          {/* Banner notification when legacy localStorage data is detected in this browser */}
          {hasLegacyData && (
            <div className="mb-4 glass-card p-3.5 sm:p-4 border border-sky-400/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs sm:text-sm font-bold text-white">
                  Phát hiện dữ liệu cũ lưu trong trình duyệt này (localStorage)
                </p>
                <p className="text-xs text-white/80">
                  Nhấn nút bên phải để đẩy toàn bộ dữ liệu hiện có trong trình duyệt lên các bảng Supabase giúp các máy khác cùng xem và cập nhật được.
                </p>
              </div>
              <button
                type="button"
                onClick={handleSyncLegacyData}
                disabled={isSyncingLegacy}
                className="min-h-[44px] px-4 rounded-xl btn-accent text-xs font-bold flex items-center justify-center gap-2 shrink-0 disabled:opacity-50"
              >
                <CloudUpload className="w-4 h-4" />
                <span>
                  {isSyncingLegacy
                    ? 'Đang đồng bộ lên Supabase...'
                    : 'Đồng bộ dữ liệu cũ lên Supabase'}
                </span>
              </button>
            </div>
          )}

          {error && (
            <div className="mb-4 glass-card p-4 border border-rose-400/50 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-rose-100">
              <span>{error}</span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowSqlModal(true)}
                  className="min-h-[42px] px-3.5 rounded-xl glass-tool text-xs font-bold flex items-center gap-1.5"
                >
                  <Database className="w-3.5 h-3.5" />
                  <span>Xem SQL & RLS</span>
                </button>
                <button
                  type="button"
                  onClick={refreshAll}
                  className="min-h-[42px] px-4 rounded-xl bg-rose-600 text-white text-xs font-bold shrink-0"
                >
                  Thử lại
                </button>
              </div>
            </div>
          )}

          {loading && sites.length === 0 ? (
            <GlassSkeleton count={6} />
          ) : (
            <>
              {activeTab === 'overview' && (
                <DashboardView
                  deviceType={deviceType}
                  uiPrefs={uiPrefs}
                  overview={overview}
                  sites={sites}
                  checklistItems={checklistItems}
                  inspections={inspections}
                  inspectionResults={inspectionResults}
                  correctiveActions={correctiveActions}
                  vehicleWashes={vehicleWashes}
                  settings={settings}
                  userRole={profile.role}
                  searchInputRef={searchInputRef}
                  onStartInspection={(sId) => {
                    setSelectedSiteId(sId);
                    setActiveTab('inspect');
                  }}
                  onNavigateTab={(tab, sId) => {
                    if (tab === 'history') {
                      setHistorySiteFilter(sId || null);
                    }
                    if (tab === 'actions') {
                      setActionsSiteFilter(sId || null);
                    }
                    setActiveTab(tab);
                  }}
                  onOpenManageSites={(editSite?: Site) => {
                    setInitialEditSite(editSite || null);
                    setShowSiteModal(true);
                  }}
                  onOpenManageItems={(s) => setManagingItemsSite(s)}
                  onRefresh={refreshAll}
                  onShowToast={showToast}
                  onSyncLegacyData={handleSyncLegacyData}
                  isSyncingLegacy={isSyncingLegacy}
                  onOpenSqlModal={() => setShowSqlModal(true)}
                />
              )}

              {activeTab === 'inspect' && (
                <InspectionView
                  profile={profile}
                  sites={sites}
                  checklistItems={checklistItems}
                  selectedSiteId={selectedSiteId}
                  onSelectSiteId={setSelectedSiteId}
                  settings={settings}
                  onRefresh={refreshAll}
                  onShowToast={showToast}
                  onOpenManageItems={(s) => setManagingItemsSite(s)}
                  onOpenManageSites={() => setShowSiteModal(true)}
                />
              )}

              {activeTab === 'actions' && (
                <CorrectiveActionsView
                  actions={correctiveActions}
                  sites={sites}
                  userRole={profile.role}
                  initialFilterSiteId={actionsSiteFilter}
                  onRefresh={refreshAll}
                  onShowToast={showToast}
                />
              )}

              {activeTab === 'history' && (
                <HistoryView
                  sites={sites}
                  inspections={inspections}
                  inspectionResults={inspectionResults}
                  correctiveActions={correctiveActions}
                  vehicleWashes={vehicleWashes}
                  initialSiteFilter={historySiteFilter}
                  userRole={profile.role}
                  onRefresh={refreshAll}
                  onShowToast={showToast}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsView
                  profile={profile}
                  deviceType={deviceType}
                  sites={sites}
                  settings={settings}
                  uiPrefs={uiPrefs}
                  onUpdateSettings={(patch) =>
                    setSettings((prev) => ({ ...prev, ...patch }))
                  }
                  onUpdateUIPrefs={updateUIPrefs}
                  onResetUIPrefs={resetUIPrefs}
                  onApplyPreset={applyPresetLayout}
                  onExportUICSV={exportPrefsToCSV}
                  onImportUICSV={importPrefsFromCSV}
                  onOpenManageSites={() => setShowSiteModal(true)}
                  onShowToast={showToast}
                  onLogout={() => handleLogout()}
                  onSyncLegacyData={handleSyncLegacyData}
                  isSyncingLegacy={isSyncingLegacy}
                  onOpenSqlModal={() => setShowSqlModal(true)}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* MOBILE (<640px) FLOATING DOCK */}
      {deviceType === 'mobile' && (
        <nav className="fixed left-3 right-3 dock-safe-bottom z-40 glass-panel px-2 py-1.5 shadow-xl">
          <div
            className="grid items-center gap-1"
            style={{
              gridTemplateColumns: `repeat(${Math.max(1, visibleNavItems.length)}, minmax(0, 1fr))`,
            }}
          >
            {visibleNavItems.map((item) => {
              const Icon = NAV_ICON_MAP[item.id];
              const isActive = activeTab === item.id;
              const badge =
                item.id === 'actions' && openActionsCount > 0 ? openActionsCount : undefined;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`min-h-[50px] flex flex-col items-center justify-center rounded-xl relative transition ${
                    isActive
                      ? 'glass-tab-active font-bold'
                      : 'glass-tab-idle font-semibold'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-[11px] mt-0.5 whitespace-nowrap truncate max-w-[64px]">
                    {item.label}
                  </span>
                  {badge !== undefined && (
                    <span className="absolute top-1 right-2.5 bg-rose-600 text-white text-[10px] font-mono font-bold px-1.5 rounded-full">
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* SITE MANAGEMENT MODAL */}
      {showSiteModal && (
        <SiteManagementModal
          sites={sites}
          userRole={profile.role}
          initialEditSite={initialEditSite}
          onClose={() => {
            setShowSiteModal(false);
            setInitialEditSite(null);
          }}
          onSaved={refreshAll}
          onNotify={showToast}
          onManageItems={(s) => {
            setShowSiteModal(false);
            setInitialEditSite(null);
            setManagingItemsSite(s);
          }}
        />
      )}

      {/* CHECKLIST ITEM MANAGEMENT MODAL */}
      {managingItemsSite && (
        <ItemManagerModal
          site={managingItemsSite}
          allSites={sites}
          items={checklistItems}
          userRole={profile.role}
          onClose={() => setManagingItemsSite(null)}
          onChanged={refreshAll}
        />
      )}

      {/* SUPABASE SQL & RLS POLICY MODAL */}
      {showSqlModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center glass-modal-backdrop p-3 sm:p-5">
          <div className="glass-panel w-full max-w-4xl p-5 sm:p-6 max-h-[88dvh] flex flex-col gap-4 text-white">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/30">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                  <Database className="w-5 h-5 text-teal-300" />
                  <span>Mã SQL Tạo Bảng & Policy RLS Trên Supabase</span>
                </h3>
                <p className="text-xs text-white/80 mt-0.5">
                  Dán đoạn mã SQL này vào mục SQL Editor trên Supabase Dashboard rồi nhấn Run để khởi tạo đầy đủ các bảng, View, Storage bucket và quyền đọc/ghi (authenticated).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSqlModal(false)}
                className="min-h-[42px] min-w-[42px] rounded-xl glass-tool flex items-center justify-center shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white/85">
                Hỗ trợ các bảng: sites, checklist_items, inspections, inspection_results, corrective_actions, vehicle_washes, storage.objects (bucket evidence)
              </span>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(SUPABASE_SCHEMA_AND_RLS_SQL);
                    setCopiedSql(true);
                    showToast('Đã sao chép toàn bộ mã SQL & Policy RLS vào bộ nhớ tạm!');
                    window.setTimeout(() => setCopiedSql(false), 3000);
                  } catch {
                    showToast('Hãy bôi đen và nhấn Ctrl+C để sao chép SQL.');
                  }
                }}
                className="min-h-[42px] px-4 rounded-xl btn-accent text-xs font-bold flex items-center gap-1.5"
              >
                {copiedSql ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedSql ? 'Đã sao chép SQL!' : 'Sao chép toàn bộ SQL & RLS'}</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto rounded-2xl bg-white/55 border border-white/80 p-3.5">
              <pre className="text-xs font-mono text-slate-900 whitespace-pre-wrap break-words select-all">
                {SUPABASE_SCHEMA_AND_RLS_SQL}
              </pre>
            </div>
          </div>
        </div>
      )}
      {/* Author signature at bottom-right corner */}
      <div
        className={`fixed right-3.5 z-30 pointer-events-none select-none text-[11px] font-semibold text-slate-700/85 tracking-wide ${
          deviceType === 'mobile' ? 'bottom-20' : 'bottom-2.5'
        }`}
      >
        by Phuc Hau HR
      </div>
    </div>
  );
}

