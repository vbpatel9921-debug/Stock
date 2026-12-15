import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Boxes,
  CheckCircle2,
  ClipboardCheck,
  Cloud,
  Download,
  Factory,
  FileBarChart2,
  FlaskConical,
  FolderKanban,
  Globe,
  Layers,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  QrCode,
  RefreshCw,
  ScanLine,
  Search,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Snowflake,
  Trash2,
  Truck,
  UserCheck,
  Users,
  Warehouse,
  Workflow,
  X,
} from 'lucide-react';
import type { ModuleId } from './erp/types';
import { useErpStore } from './erp/useErpStore';
import { daysBetween, downloadJsonBackup } from './erp/exportUtils';
import { MODULE_LABELS, NAV_GROUP_LABELS, tx, type UiLanguage } from './erp/i18n';
import { LoginView } from './erp/components/LoginView';
import { DashboardView } from './erp/components/DashboardView';
import { PurchaseManagementView } from './erp/components/PurchaseManagementView';
import { DesignMasterView } from './erp/components/DesignMasterView';
import { RawMaterialStoreView } from './erp/components/RawMaterialStoreView';
import { InventoryGodownView } from './erp/components/InventoryGodownView';
import { ProductionWorkflowView } from './erp/components/ProductionWorkflowView';
import { ResinKitchenView } from './erp/components/ResinKitchenView';
import { ImpregnationAcRoomView } from './erp/components/ImpregnationAcRoomView';
import { HotPressView } from './erp/components/HotPressView';
import { ThermalQrTraceabilityView } from './erp/components/ThermalQrTraceabilityView';
import { FinishingQcView } from './erp/components/FinishingQcView';
import { FinishedGoodsView } from './erp/components/FinishedGoodsView';
import { PartySalesView } from './erp/components/PartySalesView';
import { WholesaleOrdersView } from './erp/components/WholesaleOrdersView';
import { TallyIntegrationView } from './erp/components/TallyIntegrationView';
import { EmployeeHrView } from './erp/components/EmployeeHrView';
import { ReportsCenterView } from './erp/components/ReportsCenterView';
import { UsersPermissionsView } from './erp/components/UsersPermissionsView';
import { SettingsView } from './erp/components/SettingsView';
import { QrTraceabilityModal } from './erp/components/QrTraceabilityModal';

type NavGroupKey = 'overview' | 'purchase_stock' | 'production_qr' | 'sales_accounts' | 'admin_hr';

interface NavItem {
  id: ModuleId;
  group: NavGroupKey;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', group: 'overview', icon: LayoutDashboard },
  { id: 'design_master', group: 'overview', icon: FolderKanban },

  { id: 'purchase_mgmt', group: 'purchase_stock', icon: ShoppingCart },
  { id: 'raw_materials', group: 'purchase_stock', icon: Boxes },
  { id: 'inventory_godowns', group: 'purchase_stock', icon: Layers },

  { id: 'production_workflow', group: 'production_qr', icon: Workflow },
  { id: 'resin_kitchen', group: 'production_qr', icon: FlaskConical },
  { id: 'impregnation_ac', group: 'production_qr', icon: Snowflake },
  { id: 'hot_press', group: 'production_qr', icon: Factory },
  { id: 'qr_traceability', group: 'production_qr', icon: QrCode },
  { id: 'sorting_qc', group: 'production_qr', icon: ClipboardCheck },

  { id: 'warehouse', group: 'sales_accounts', icon: Warehouse },
  { id: 'party_sales', group: 'sales_accounts', icon: Users },
  { id: 'wholesale_orders', group: 'sales_accounts', icon: Truck },
  { id: 'tally_sync', group: 'sales_accounts', icon: RefreshCw },

  { id: 'employees_hr', group: 'admin_hr', icon: UserCheck },
  { id: 'reports_center', group: 'admin_hr', icon: FileBarChart2 },
  { id: 'users_permissions', group: 'admin_hr', icon: ShieldCheck },
  { id: 'settings', group: 'admin_hr', icon: Settings },
];

const NAV_GROUPS: NavGroupKey[] = [
  'overview',
  'purchase_stock',
  'production_qr',
  'sales_accounts',
  'admin_hr',
];

const LANG_STORAGE_KEY = 'somya_touch_erp_lang_v1';

function loadInitialLang(): UiLanguage {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'hi') return saved;
  } catch {
    // ignore
  }
  return 'hi';
}

export default function App() {
  const store = useErpStore();
  const [lang, setLang] = useState<UiLanguage>(loadInitialLang);
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);
  const [qrScannerOpen, setQrScannerOpen] = useState(false);
  const [qrInitialToken, setQrInitialToken] = useState<string | undefined>(undefined);
  const [globalSearch, setGlobalSearch] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [clearDataModalOpen, setClearDataModalOpen] = useState(false);

  const currentUser = store.currentUser;

  useEffect(() => {
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore
    }
  }, [lang]);

  const toggleLang = () => setLang((prev) => (prev === 'hi' ? 'en' : 'hi'));

  const allowedModules = useMemo<ModuleId[]>(() => {
    if (!currentUser) return [];
    const base = [...currentUser.permissions];
    if (!currentUser.isAdmin) {
      return base.filter((m) => m !== 'users_permissions');
    }
    return base;
  }, [currentUser]);

  useEffect(() => {
    if (currentUser && allowedModules.length > 0 && !allowedModules.includes(activeModule)) {
      setActiveModule(allowedModules[0]);
    }
  }, [currentUser, allowedModules, activeModule]);

  const notify = (text: string, tone: 'success' | 'error' = 'success') => {
    setToast({ text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const openQrScanner = (token?: string) => {
    setQrInitialToken(token);
    setQrScannerOpen(true);
    if (token && currentUser) {
      store.logQrScanEvent(
        token,
        'MANUAL_SEARCH',
        currentUser.fullName,
        `Header QR Traceability Lookup (${currentUser.roleTitle})`
      );
    }
  };

  // Support live QR deep-links: https://erp.somyatouchlaminate.com/trace/:code or /bundle/:code
  useEffect(() => {
    if (!currentUser || typeof window === 'undefined') return;
    const match = window.location.pathname.match(/^\/(trace|bundle)\/([^/?#]+)/i);
    if (!match || !match[2]) return;
    const decodedCode = decodeURIComponent(match[2]).trim().toUpperCase();
    if (!decodedCode) return;
    setQrInitialToken(decodedCode);
    setQrScannerOpen(true);
    store.logQrScanEvent(
      decodedCode,
      'CAMERA',
      currentUser.fullName,
      `Live URL Deep-Link Scan (${match[1].toLowerCase()})`
    );
    window.history.replaceState({}, '', '/');
  }, [currentUser]);

  const handleSelectModule = (moduleId: ModuleId) => {
    if (!allowedModules.includes(moduleId)) return;
    setActiveModule(moduleId);
    setMobileMenuOpen(false);
    setNotifOpen(false);
  };

  const navBadges = useMemo(() => {
    const lowRm = store.state.rawMaterials.filter((m) => m.stockQty <= m.reorderLevel).length;
    const pendingPo = store.state.purchaseOrders.filter((p) => p.status === 'Pending Approval').length;
    const agingAc = store.state.acRoomBatches.filter(
      (b) => b.availableSheets > 0 && daysBetween(b.productionDate) > 15
    ).length;
    const pendingQc = store.state.pressBatches.filter(
      (b) => b.finishingStage !== 'Sorted & QC Completed'
    ).length;
    const activeOrders = store.state.orders.filter(
      (o) => o.status !== 'Dispatched' && o.dispatchStage9 !== 'Delivered'
    ).length;
    const pendingTally = store.state.tallySyncQueue.filter(
      (t) => t.status === 'Pending Approval' || t.status === 'Failed'
    ).length;
    return {
      lowRm,
      pendingPo,
      agingAc,
      pendingQc,
      activeOrders,
      pendingTally,
      totalAlerts: lowRm + pendingPo + agingAc + pendingTally,
    };
  }, [store.state]);

  // Quick Global Search matches
  const searchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q || q.length < 2) return [];
    const results: { label: string; sub: string; action: () => void }[] = [];

    for (const d of store.state.designs) {
      if (d.designCode.toLowerCase().includes(q) || d.designName.toLowerCase().includes(q)) {
        results.push({
          label: `${d.designCode} · ${d.designName}`,
          sub: `${d.folder} (${d.category})`,
          action: () => {
            handleSelectModule('design_master');
            setGlobalSearch('');
          },
        });
      }
      if (results.length >= 4) break;
    }

    for (const o of store.state.orders) {
      if (o.orderNo.toLowerCase().includes(q) || o.partyName.toLowerCase().includes(q)) {
        results.push({
          label: `${o.orderNo} · ${o.partyName}`,
          sub: `${o.status} · ${o.dispatchStage9 || ''}`,
          action: () => {
            handleSelectModule('wholesale_orders');
            setGlobalSearch('');
          },
        });
      }
      if (results.length >= 7) break;
    }

    for (const s of store.state.qrStickers) {
      if (
        s.token.toLowerCase().includes(q) ||
        (s.loadQrId && s.loadQrId.toLowerCase().includes(q)) ||
        s.designCode.toLowerCase().includes(q)
      ) {
        results.push({
          label: `QR: ${s.loadQrId || s.token}`,
          sub: `${s.designCode} · ${s.pressNo} · ${s.daylightNo}`,
          action: () => {
            openQrScanner(s.loadQrId || s.token);
            setGlobalSearch('');
          },
        });
      }
      if (results.length >= 10) break;
    }

    return results;
  }, [globalSearch, store.state.designs, store.state.orders, store.state.qrStickers]);

  // Auth Session Loading State
  if (store.authLoading) {
    return (
      <div className="min-h-screen bg-[#F4F7FA] flex flex-col items-center justify-center gap-3 p-6 text-slate-600">
        <Loader2 className="h-7 w-7 animate-spin text-emerald-700" />
        <p className="text-sm font-medium">
          {tx(lang, 'सौम्या टच ERP लोड हो रहा है...', 'Loading SOMYA TOUCH ERP...')}
        </p>
      </div>
    );
  }

  // Secure Firebase Email & Password Login Gate
  if (!currentUser) {
    return (
      <LoginView
        store={store}
        lang={lang}
        onToggleLang={toggleLang}
        onLoginSuccess={(msg) => {
          notify(msg, 'success');
        }}
      />
    );
  }

  const activeModuleTitle =
    lang === 'hi'
      ? MODULE_LABELS[activeModule]?.hi || activeModule
      : MODULE_LABELS[activeModule]?.en || activeModule;

  const renderSidebarContent = (collapsed: boolean) => (
    <div className="flex h-full flex-col bg-[#0F172A] text-slate-100">
      {/* Brand Header */}
      <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-3.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white p-1 shadow-xs">
            <img
              src="/assets/aistudio/Soumuya-AqFjB6Wc_84638f9d.png"
              alt="Somya Touch Logo"
              className="h-full w-full object-contain"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="truncate font-display text-sm font-bold tracking-tight text-white">
                SOMYA TOUCH ERP
              </div>
              <div className="truncate text-[11px] font-medium text-amber-400">
                Morbi · Laminate Mfg
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {NAV_GROUPS.map((groupKey) => {
          const items = NAV_ITEMS.filter(
            (item) => item.group === groupKey && allowedModules.includes(item.id)
          );
          if (items.length === 0) return null;
          const groupLabel =
            lang === 'hi' ? NAV_GROUP_LABELS[groupKey]?.hi : NAV_GROUP_LABELS[groupKey]?.en;

          return (
            <div key={groupKey}>
              {!collapsed && (
                <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                  {groupLabel}
                </div>
              )}
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeModule === item.id;
                  const label =
                    lang === 'hi'
                      ? MODULE_LABELS[item.id]?.hi || item.id
                      : MODULE_LABELS[item.id]?.en || item.id;

                  let count: number | null = null;
                  if (item.id === 'purchase_mgmt' && navBadges.pendingPo > 0) count = navBadges.pendingPo;
                  if (item.id === 'raw_materials' && navBadges.lowRm > 0) count = navBadges.lowRm;
                  if (item.id === 'impregnation_ac' && navBadges.agingAc > 0) count = navBadges.agingAc;
                  if (item.id === 'sorting_qc' && navBadges.pendingQc > 0) count = navBadges.pendingQc;
                  if (item.id === 'wholesale_orders' && navBadges.activeOrders > 0)
                    count = navBadges.activeOrders;
                  if (item.id === 'tally_sync' && navBadges.pendingTally > 0)
                    count = navBadges.pendingTally;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={collapsed ? label : undefined}
                      onClick={() => handleSelectModule(item.id)}
                      className={`group flex w-full items-center ${
                        collapsed ? 'justify-center px-2' : 'justify-between px-2.5'
                      } rounded-lg py-2 text-left text-xs font-semibold transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-amber-600 text-white shadow-xs'
                          : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            isActive ? 'text-white' : 'text-slate-400 group-hover:text-amber-400'
                          }`}
                        />
                        {!collapsed && <span className="truncate">{label}</span>}
                      </span>
                      {!collapsed && count !== null && (
                        <span
                          className={`ml-2 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                            isActive
                              ? 'bg-slate-900/30 text-white'
                              : 'bg-slate-800 text-amber-400'
                          }`}
                        >
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Logged-in User Footer */}
      <div className="border-t border-slate-800 p-3">
        {!collapsed ? (
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {tx(lang, 'लॉग-इन स्टाफ', 'Signed In Staff')}
            </div>
            <div className="mt-0.5 truncate text-xs font-semibold text-white">
              {currentUser.fullName}
            </div>
            <div className="truncate text-[11px] text-amber-400">{currentUser.roleTitle}</div>
            {store.cloudUser?.email && (
              <div className="mt-0.5 truncate font-mono text-[10px] text-emerald-400">
                {store.cloudUser.email}
              </div>
            )}
          </div>
        ) : (
          <div
            title={`${currentUser.fullName} (${currentUser.roleTitle})`}
            className="mx-auto flex h-8 w-8 items-center justify-center rounded-full bg-amber-600 font-mono text-xs font-bold text-white"
          >
            {currentUser.fullName.slice(0, 2).toUpperCase()}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex">
      {/* Desktop Collapsible Navy Sidebar */}
      <aside
        className={`no-print hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block transition-all duration-200 ${
          sidebarCollapsed ? 'lg:w-16' : 'lg:w-64'
        }`}
      >
        {renderSidebarContent(sidebarCollapsed)}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 h-full w-64 max-w-[82vw] shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute right-3 top-3.5 rounded-lg p-1.5 text-slate-300 hover:bg-slate-800"
              aria-label="Close navigation menu"
            >
              <X className="h-5 w-5" />
            </button>
            {renderSidebarContent(false)}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div
        className={`flex min-w-0 flex-1 flex-col transition-all duration-200 ${
          sidebarCollapsed ? 'lg:pl-16' : 'lg:pl-64'
        }`}
      >
        {/* Top Enterprise Header Bar */}
        <header className="no-print sticky top-0 z-20 flex h-14 items-center justify-between gap-2.5 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              className="hidden lg:inline-flex rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
              aria-label="Toggle sidebar"
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-500 min-w-0">
              <span className="hidden xl:inline font-semibold text-slate-700 whitespace-nowrap">
                Somya Touch Laminate Pvt. Ltd.
              </span>
              <span className="hidden xl:inline text-slate-300">/</span>
              <span className="truncate font-semibold text-slate-900">{activeModuleTitle}</span>
            </div>
          </div>

          {/* Global Search Input */}
          <div className="relative hidden md:block w-56 lg:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder={tx(lang, 'डिज़ाइन, ऑर्डर या QR खोजें...', 'Search design, order, QR...')}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:bg-white focus:outline-none"
            />
            {searchResults.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1.5 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl z-40">
                {searchResults.map((r, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={r.action}
                    className="flex w-full flex-col rounded-lg px-2.5 py-2 text-left hover:bg-amber-50"
                  >
                    <span className="text-xs font-semibold text-slate-900">{r.label}</span>
                    <span className="text-[11px] text-slate-500">{r.sub}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right Header Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Language Switcher (Hindi Default / English) */}
            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-amber-500 hover:bg-amber-50 whitespace-nowrap"
              title="Switch Language (Hindi / English)"
            >
              <Globe className="h-3.5 w-3.5 text-amber-600" />
              <span>{lang === 'hi' ? 'EN' : 'हिन्दी'}</span>
            </button>

            {/* Cloud Sync Action */}
            <button
              type="button"
              onClick={async () => {
                const r = await store.syncNowToCloud();
                notify(r.ok ? r.message || 'Cloud synced' : r.error || 'Error', r.ok ? 'success' : 'error');
              }}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-amber-500 whitespace-nowrap"
              title="Firebase Cloud Firestore Sync"
            >
              <Cloud
                className={`h-3.5 w-3.5 ${
                  store.cloudUser ? 'text-emerald-600' : 'text-slate-400'
                }`}
              />
              <span className="hidden xl:inline">
                {store.cloudSyncStatus === 'syncing'
                  ? tx(lang, 'सिंक हो रहा...', 'Syncing...')
                  : tx(lang, 'क्लाउड सिंक', 'Cloud Synced')}
              </span>
            </button>

            {/* Notifications Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                className="relative rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
                aria-label="Alerts"
              >
                <Bell className="h-4 w-4" />
                {navBadges.totalAlerts > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-600 px-1 font-mono text-[10px] font-bold text-white">
                    {navBadges.totalAlerts}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 top-full mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-xl z-40 space-y-2 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="font-bold text-slate-900">
                      {tx(lang, 'फैक्ट्री अलर्ट व सूचनाएँ', 'Factory Alerts')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-slate-400 hover:text-slate-700"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectModule('raw_materials')}
                    className="flex w-full items-center justify-between rounded-lg bg-slate-50 px-3 py-2 hover:bg-amber-50"
                  >
                    <span>{tx(lang, 'कम स्टॉक कच्चा माल', 'Low Stock Materials')}</span>
                    <strong className="font-mono text-rose-700">{navBadges.lowRm}</strong>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectModule('purchase_mgmt')}
                    className="flex w-full items-center justify-between rounded-lg bg-slate-50 px-3 py-2 hover:bg-amber-50"
                  >
                    <span>{tx(lang, 'लंबित PO स्वीकृति', 'Pending PO Approvals')}</span>
                    <strong className="font-mono text-amber-700">{navBadges.pendingPo}</strong>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectModule('impregnation_ac')}
                    className="flex w-full items-center justify-between rounded-lg bg-slate-50 px-3 py-2 hover:bg-amber-50"
                  >
                    <span>{tx(lang, 'AC रूम पुराने बैच (>15 दिन)', 'Aging AC Batches (>15d)')}</span>
                    <strong className="font-mono text-amber-700">{navBadges.agingAc}</strong>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectModule('tally_sync')}
                    className="flex w-full items-center justify-between rounded-lg bg-slate-50 px-3 py-2 hover:bg-amber-50"
                  >
                    <span>{tx(lang, 'टैली सिंक लंबित वाउचर', 'Pending Tally Vouchers')}</span>
                    <strong className="font-mono text-slate-900">{navBadges.pendingTally}</strong>
                  </button>
                </div>
              )}
            </div>

            {/* Camera QR Traceability Scanner Button */}
            <button
              type="button"
              onClick={() => openQrScanner()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-amber-500 whitespace-nowrap shrink-0"
            >
              <ScanLine className="h-3.5 w-3.5" />
              <span>{tx(lang, 'QR स्कैन', 'Scan QR')}</span>
            </button>

            {allowedModules.includes('settings') && (
              <button
                type="button"
                onClick={() => handleSelectModule('settings')}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  activeModule === 'settings'
                    ? 'border-amber-600 bg-amber-600 text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:border-amber-500 hover:bg-amber-50'
                }`}
                title={tx(lang, 'सेटिंग्स व मास्टर कंट्रोल', 'Settings & Master Config')}
              >
                <Settings className={`h-3.5 w-3.5 ${activeModule === 'settings' ? 'text-white' : 'text-amber-600'}`} />
                <span className="hidden lg:inline">{tx(lang, 'सेटिंग्स', 'Settings')}</span>
              </button>
            )}

            {currentUser.isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    downloadJsonBackup(store.state);
                    notify(tx(lang, 'फैक्ट्री JSON बैकअप डाउनलोड हुआ।', 'Factory JSON backup downloaded.'), 'success');
                  }}
                  className="hidden xl:inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5 text-amber-600" />
                  {tx(lang, 'बैकअप', 'Backup')}
                </button>
                <button
                  type="button"
                  onClick={() => setClearDataModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 whitespace-nowrap shrink-0"
                  title={tx(lang, 'सभी डेटा डिलीट करें', 'Delete All Factory Data')}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span className="hidden lg:inline">{tx(lang, 'डेटा डिलीट', 'Delete All')}</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                store.logout();
                setQrScannerOpen(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 whitespace-nowrap shrink-0"
              title="Sign Out"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{tx(lang, 'लॉगआउट', 'Logout')}</span>
            </button>
          </div>
        </header>

        {/* Inline Toast Notification */}
        {toast && (
          <div className="no-print fixed bottom-5 right-5 z-50 max-w-md">
            <div
              className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium shadow-lg ${
                toast.tone === 'error'
                  ? 'border-rose-300 bg-rose-50 text-rose-900'
                  : 'border-slate-800 bg-slate-900 text-white'
              }`}
            >
              {toast.tone === 'error' ? (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              )}
              <span className="leading-relaxed">{toast.text}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="ml-2 opacity-70 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Active Module Workspace (All 18 Modules) */}
        <main className="mx-auto w-full max-w-[1480px] flex-1 p-4 sm:p-6 lg:p-8">
          {activeModule === 'dashboard' && (
            <DashboardView
              state={store.state}
              allowedModules={allowedModules}
              onNavigate={handleSelectModule}
              lang={lang}
            />
          )}
          {activeModule === 'purchase_mgmt' && (
            <PurchaseManagementView
              store={store}
              operatorName={currentUser.fullName}
              onNotify={notify}
              lang={lang}
            />
          )}
          {activeModule === 'design_master' && (
            <DesignMasterView store={store} onNotify={notify} />
          )}
          {activeModule === 'raw_materials' && (
            <RawMaterialStoreView store={store} onNotify={notify} />
          )}
          {activeModule === 'inventory_godowns' && (
            <InventoryGodownView
              store={store}
              operatorName={currentUser.fullName}
              onNotify={notify}
              lang={lang}
            />
          )}
          {activeModule === 'production_workflow' && (
            <ProductionWorkflowView
              store={store}
              operatorName={currentUser.fullName}
              onNotify={notify}
              lang={lang}
            />
          )}
          {activeModule === 'resin_kitchen' && (
            <ResinKitchenView
              store={store}
              operatorName={currentUser.fullName}
              onNotify={notify}
            />
          )}
          {activeModule === 'impregnation_ac' && (
            <ImpregnationAcRoomView
              store={store}
              operatorName={currentUser.fullName}
              onNotify={notify}
            />
          )}
          {activeModule === 'hot_press' && (
            <HotPressView
              store={store}
              operatorName={currentUser.fullName}
              onNotify={notify}
              onOpenScanner={openQrScanner}
            />
          )}
          {activeModule === 'qr_traceability' && (
            <ThermalQrTraceabilityView
              store={store}
              operatorName={currentUser.fullName}
              onNotify={notify}
              onOpenCameraScanner={openQrScanner}
              lang={lang}
            />
          )}
          {activeModule === 'sorting_qc' && (
            <FinishingQcView
              store={store}
              operatorName={currentUser.fullName}
              onNotify={notify}
              onOpenScanner={openQrScanner}
            />
          )}
          {activeModule === 'warehouse' && (
            <FinishedGoodsView
              store={store}
              operatorName={currentUser.fullName}
              onNotify={notify}
              lang={lang}
            />
          )}
          {activeModule === 'party_sales' && (
            <PartySalesView store={store} onNotify={notify} lang={lang} />
          )}
          {activeModule === 'wholesale_orders' && (
            <WholesaleOrdersView
              store={store}
              operatorName={currentUser.fullName}
              onNotify={notify}
            />
          )}
          {activeModule === 'tally_sync' && (
            <TallyIntegrationView
              store={store}
              operatorName={currentUser.fullName}
              onNotify={notify}
              lang={lang}
            />
          )}
          {activeModule === 'employees_hr' && (
            <EmployeeHrView store={store} onNotify={notify} lang={lang} />
          )}
          {activeModule === 'reports_center' && (
            <ReportsCenterView state={store.state} onNotify={notify} lang={lang} />
          )}
          {activeModule === 'users_permissions' && currentUser.isAdmin && (
            <UsersPermissionsView store={store} onNotify={notify} lang={lang} />
          )}
          {activeModule === 'settings' && (
            <SettingsView store={store} onNotify={notify} lang={lang} />
          )}
        </main>
      </div>

      {/* Internal ERP Confidential QR Traceability Scanner Modal */}
      <QrTraceabilityModal
        isOpen={qrScannerOpen}
        initialToken={qrInitialToken}
        state={store.state}
        currentUserName={currentUser.fullName}
        onClose={() => setQrScannerOpen(false)}
      />

      {/* Admin Confirm Delete All Data Modal */}
      {clearDataModalOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="rounded-xl bg-rose-100 p-2 text-rose-700">
                  <Trash2 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900">
                    {tx(lang, 'सभी फैक्ट्री डेटा डिलीट करें?', 'Delete All Factory Data?')}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {tx(lang, 'यह कार्रवाई स्थायी है (बैकअप पहले ले सकते हैं)।', 'This permanently clears operational records.')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setClearDataModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs leading-relaxed text-rose-900">
              {tx(
                lang,
                'सभी डिज़ाइन, स्टॉक, कच्चा माल, रेज़िन, ड्रायर, AC रूम, प्रेस बैच, QR स्टिकर, QC, ऑर्डर, पार्टी, PO, कर्मचारी और लॉग्स स्थायी रूप से मिटा दिए जाएंगे। आपका Firebase लॉगिन सुरक्षित रहेगा।',
                'All designs, stock, raw materials, resin, dryers, AC room, press batches, QR stickers, QC records, orders, parties, POs, employees, and audit logs will be permanently wiped. Your login account stays intact.'
              )}
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setClearDataModalOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {tx(lang, 'रद्द करें', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = store.clearAllData();
                  setClearDataModalOpen(false);
                  notify(res.message || 'All data cleared.', res.ok ? 'success' : 'error');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {tx(lang, 'हाँ, सारा डेटा डिलीट करें', 'Yes, Delete All Data')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
