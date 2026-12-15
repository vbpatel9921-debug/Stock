import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Boxes,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Factory,
  FlaskConical,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ScanLine,
  ShieldCheck,
  Snowflake,
  Truck,
  Warehouse,
  X,
} from 'lucide-react';
import type { ModuleId } from './erp/types';
import { useErpStore } from './erp/useErpStore';
import { daysBetween, downloadJsonBackup } from './erp/exportUtils';
import { LoginView } from './erp/components/LoginView';
import { DashboardView } from './erp/components/DashboardView';
import { DesignMasterView } from './erp/components/DesignMasterView';
import { RawMaterialStoreView } from './erp/components/RawMaterialStoreView';
import { ResinKitchenView } from './erp/components/ResinKitchenView';
import { ImpregnationAcRoomView } from './erp/components/ImpregnationAcRoomView';
import { HotPressView } from './erp/components/HotPressView';
import { FinishingQcView } from './erp/components/FinishingQcView';
import { FinishedGoodsView } from './erp/components/FinishedGoodsView';
import { WholesaleOrdersView } from './erp/components/WholesaleOrdersView';
import { UsersPermissionsView } from './erp/components/UsersPermissionsView';
import { QrTraceabilityModal } from './erp/components/QrTraceabilityModal';

interface NavItem {
  id: ModuleId;
  label: string;
  group: 'Overview & Master' | 'Manufacturing & Stores' | 'Warehouse & Wholesale';
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Executive Dashboard', group: 'Overview & Master', icon: LayoutDashboard },
  { id: 'design_master', label: 'Design Master (Folders)', group: 'Overview & Master', icon: FolderKanban },
  { id: 'raw_materials', label: 'Raw Material Store', group: 'Manufacturing & Stores', icon: Boxes },
  { id: 'resin_kitchen', label: 'Resin Kitchen (PF / MF)', group: 'Manufacturing & Stores', icon: FlaskConical },
  { id: 'impregnation_ac', label: 'Dryer Lines & AC Room', group: 'Manufacturing & Stores', icon: Snowflake },
  { id: 'hot_press', label: 'Hot Press & Blind QR', group: 'Manufacturing & Stores', icon: Factory },
  { id: 'sorting_qc', label: '5-Grade Sorting & QC', group: 'Manufacturing & Stores', icon: ClipboardCheck },
  { id: 'warehouse', label: 'Warehouse & Godown', group: 'Warehouse & Wholesale', icon: Warehouse },
  { id: 'wholesale_orders', label: 'Wholesale Orders & Dispatch', group: 'Warehouse & Wholesale', icon: Truck },
  { id: 'users_permissions', label: 'Users & Permissions', group: 'Overview & Master', icon: ShieldCheck },
];

const NAV_GROUPS: NavItem['group'][] = [
  'Overview & Master',
  'Manufacturing & Stores',
  'Warehouse & Wholesale',
];

export default function App() {
  const store = useErpStore();
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);
  const [qrScannerOpen, setQrScannerOpen] = useState(false);
  const [qrInitialToken, setQrInitialToken] = useState<string | undefined>(undefined);

  const currentUser = store.currentUser;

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
  };

  const handleSelectModule = (moduleId: ModuleId) => {
    if (!allowedModules.includes(moduleId)) return;
    setActiveModule(moduleId);
    setMobileMenuOpen(false);
  };

  const navBadges = useMemo(() => {
    const lowRm = store.state.rawMaterials.filter((m) => m.stockQty <= m.reorderLevel).length;
    const agingAc = store.state.acRoomBatches.filter(
      (b) => b.availableSheets > 0 && daysBetween(b.productionDate) > 15
    ).length;
    const pendingQc = store.state.pressBatches.filter(
      (b) => b.finishingStage !== 'Sorted & QC Completed'
    ).length;
    const activeOrders = store.state.orders.filter((o) => o.status !== 'Dispatched').length;
    return { lowRm, agingAc, pendingQc, activeOrders };
  }, [store.state]);

  // Secure Login Gate
  if (!currentUser) {
    return (
      <LoginView
        store={store}
        onLoginSuccess={(msg) => {
          notify(msg, 'success');
        }}
      />
    );
  }

  const currentNavItem = NAV_ITEMS.find((n) => n.id === activeModule);

  const renderSidebarContent = (collapsed: boolean) => (
    <div className="flex h-full flex-col bg-[#0F172A] text-slate-100">
      {/* Brand Header */}
      <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-4">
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
                Somya Touch
              </div>
              <div className="truncate text-[11px] font-medium text-amber-400">
                Morbi Laminate ERP
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5">
        {NAV_GROUPS.map((groupName) => {
          const items = NAV_ITEMS.filter(
            (item) => item.group === groupName && allowedModules.includes(item.id)
          );
          if (items.length === 0) return null;
          return (
            <div key={groupName}>
              {!collapsed && (
                <div className="px-2.5 pb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                  {groupName}
                </div>
              )}
              <div className="space-y-1">
                {items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeModule === item.id;
                  let count: number | null = null;
                  if (item.id === 'raw_materials' && navBadges.lowRm > 0) count = navBadges.lowRm;
                  if (item.id === 'impregnation_ac' && navBadges.agingAc > 0)
                    count = navBadges.agingAc;
                  if (item.id === 'sorting_qc' && navBadges.pendingQc > 0)
                    count = navBadges.pendingQc;
                  if (item.id === 'wholesale_orders' && navBadges.activeOrders > 0)
                    count = navBadges.activeOrders;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={collapsed ? item.label : undefined}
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
                        {!collapsed && <span className="truncate">{item.label}</span>}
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
      <div className="border-t border-slate-800 p-3.5">
        {!collapsed ? (
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Signed In Staff
            </div>
            <div className="mt-1 truncate text-xs font-semibold text-white">
              {currentUser.fullName}
            </div>
            <div className="truncate text-[11px] text-amber-400">{currentUser.roleTitle}</div>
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
        {/* Top Header Bar */}
        <header className="no-print sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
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
              <span className="hidden md:inline font-semibold text-slate-700 whitespace-nowrap">
                Somya Touch Laminate Pvt. Ltd.
              </span>
              <span className="hidden md:inline text-slate-300">/</span>
              <span className="truncate font-semibold text-slate-900">
                {currentNavItem?.label || 'Dashboard'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Prominent Internal ERP QR Traceability Scanner Button (Auth Users Only) */}
            <button
              type="button"
              onClick={() => openQrScanner()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-amber-500 whitespace-nowrap shrink-0"
            >
              <ScanLine className="h-3.5 w-3.5" />
              <span>Scan Internal QR</span>
              <span className="hidden sm:inline text-amber-100 font-normal">(Traceability)</span>
            </button>

            {currentUser.isAdmin && (
              <button
                type="button"
                onClick={() => {
                  downloadJsonBackup(store.state);
                  notify('Factory JSON backup downloaded.', 'success');
                }}
                className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5 text-amber-600" />
                Backup JSON
              </button>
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
              <span className="hidden sm:inline">Logout</span>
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

        {/* Active Module Workspace */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6 lg:p-8">
          {activeModule === 'dashboard' && (
            <DashboardView
              state={store.state}
              allowedModules={allowedModules}
              onNavigate={handleSelectModule}
            />
          )}
          {activeModule === 'design_master' && (
            <DesignMasterView store={store} onNotify={notify} />
          )}
          {activeModule === 'raw_materials' && (
            <RawMaterialStoreView store={store} onNotify={notify} />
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
          {activeModule === 'sorting_qc' && (
            <FinishingQcView
              store={store}
              operatorName={currentUser.fullName}
              onNotify={notify}
              onOpenScanner={openQrScanner}
            />
          )}
          {activeModule === 'warehouse' && <FinishedGoodsView state={store.state} />}
          {activeModule === 'wholesale_orders' && (
            <WholesaleOrdersView
              store={store}
              operatorName={currentUser.fullName}
              onNotify={notify}
            />
          )}
          {activeModule === 'users_permissions' && currentUser.isAdmin && (
            <UsersPermissionsView store={store} onNotify={notify} />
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
    </div>
  );
}
