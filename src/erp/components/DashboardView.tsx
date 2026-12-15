import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Clock,
  Factory,
  FolderKanban,
  PackageCheck,
  ShoppingCart,
  Snowflake,
  Truck,
  Users,
} from 'lucide-react';
import type { ErpState, ModuleId } from '../types';
import { tx, type UiLanguage } from '../i18n';

interface DashboardViewProps {
  state: ErpState;
  allowedModules: ModuleId[];
  onNavigate: (mod: ModuleId) => void;
  lang?: UiLanguage;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  state,
  allowedModules,
  onNavigate,
  lang = 'hi',
}) => {
  const today = new Date().toISOString().slice(0, 10);

  const metrics = useMemo(() => {
    const totalOrderedSheets = state.orders.reduce(
      (sum, o) => sum + o.items.reduce((s, i) => s + i.quantity, 0),
      0
    );
    const dispatchedSheets = state.orders
      .filter((o) => o.status === 'Dispatched' || o.dispatchStage9 === 'Delivered')
      .reduce((sum, o) => sum + o.items.reduce((s, i) => s + i.quantity, 0), 0);

    const todayPressSheets = state.pressBatches
      .filter((p) => p.date === today)
      .reduce((s, p) => s + p.sheetsProduced, 0);
    const totalOrders = state.orders.length;
    const pendingOrders = state.orders.filter(
      (o) => o.status !== 'Dispatched' && o.dispatchStage9 !== 'Delivered'
    ).length;
    const availableStock = state.warehouseStock.reduce((s, w) => s + w.godownLooseSheets, 0);
    const readyDispatch = state.warehouseStock.reduce((s, w) => s + w.orderReadySheets, 0);

    const pendingPos = state.purchaseOrders.filter((p) => p.status !== 'Received').length;
    const acRoomSheets = state.acRoomBatches.reduce((s, b) => s + b.availableSheets, 0);
    const activeDesigns = state.designs.filter((d) => d.status === 'Active').length;
    const totalParties = state.parties.length;
    const totalSuppliers = state.parties.filter((p) => p.partyType === 'Supplier').length;

    // Production by Department
    const deptMap = new Map<string, number>();
    state.productionJobs.forEach((j) => {
      deptMap.set(j.department, (deptMap.get(j.department) || 0) + (j.outputQty || j.inputQty));
    });
    const byDepartment = Array.from(deptMap.entries()).map(([dept, sheets]) => ({ dept, sheets }));

    // Production by Press Machine
    const pressMap = new Map<string, number>();
    state.pressBatches.forEach((p) => {
      const key = p.pressNo.includes('#2') || p.pressNo.includes('02') ? 'Press-02 (12 DL)' : 'Press-01 (14 DL)';
      pressMap.set(key, (pressMap.get(key) || 0) + p.sheetsProduced);
    });
    const byPress = Array.from(pressMap.entries()).map(([press, sheets]) => ({ press, sheets }));

    // Thickness breakdown
    const thicknessMap = new Map<string, number>();
    state.pressBatches.forEach((p) => {
      thicknessMap.set(p.thickness, (thicknessMap.get(p.thickness) || 0) + p.sheetsProduced);
    });
    const byThickness = ['0.72mm', '0.82mm', '0.92mm'].map((t) => ({
      thickness: t,
      sheets: thicknessMap.get(t) || 0,
    }));

    const lowStockCount =
      state.rawMaterials.filter((m) => m.stockQty <= m.reorderLevel).length +
      state.godownStocks.filter((g) => g.availableQty <= g.reorderLevel).length;

    return {
      totalOrderedSheets,
      dispatchedSheets,
      todayPressSheets,
      totalOrders,
      pendingOrders,
      availableStock,
      readyDispatch,
      pendingPos,
      acRoomSheets,
      activeDesigns,
      totalParties,
      totalSuppliers,
      byDepartment,
      byPress,
      byThickness,
      lowStockCount,
    };
  }, [state, today]);

  const maxDept = Math.max(1, ...metrics.byDepartment.map((d) => d.sheets));
  const maxPress = Math.max(1, ...metrics.byPress.map((p) => p.sheets));

  const kpiCards: {
    label: string;
    value: string;
    sub: string;
    icon: React.ComponentType<{ className?: string }>;
    target?: ModuleId;
    accent?: boolean;
  }[] = [
    {
      label: tx(lang, 'आज का उत्पादन', "Today's Production"),
      value: `${metrics.todayPressSheets.toLocaleString('en-IN')} ${tx(lang, 'शीट', 'Sh')}`,
      sub: `${state.productionJobs.length} ${tx(lang, 'सक्रिय जॉब्स', 'active 13-step jobs')}`,
      icon: Factory,
      target: 'production_workflow',
      accent: true,
    },
    {
      label: tx(lang, 'कुल ऑर्डर शीट्स', 'Total Ordered Sheets'),
      value: `${metrics.totalOrderedSheets.toLocaleString('en-IN')} ${tx(lang, 'शीट', 'Sh')}`,
      sub: `${metrics.dispatchedSheets.toLocaleString('en-IN')} ${tx(lang, 'डिस्पैच हो चुकीं', 'dispatched')}`,
      icon: Truck,
      target: 'wholesale_orders',
    },
    {
      label: tx(lang, 'कुल ऑर्डर / पेंडिंग', 'Total / Pending Orders'),
      value: `${metrics.totalOrders} / ${metrics.pendingOrders}`,
      sub: tx(lang, '9-चरण डिस्पैच ट्रैकिंग', '9-stage dispatch tracking'),
      icon: PackageCheck,
      target: 'wholesale_orders',
    },
    {
      label: tx(lang, 'उपलब्ध स्टॉक (गोदाम)', 'Available Stock'),
      value: `${metrics.availableStock.toLocaleString('en-IN')} ${tx(lang, 'शीट', 'Sh')}`,
      sub: `${metrics.lowStockCount} ${tx(lang, 'लो-स्टॉक अलर्ट', 'low stock alerts')}`,
      icon: Boxes,
      target: 'inventory_godowns',
    },
    {
      label: tx(lang, 'डिस्पैच हेतु तैयार', 'Ready Dispatch'),
      value: `${metrics.readyDispatch.toLocaleString('en-IN')} ${tx(lang, 'शीट', 'Sh')}`,
      sub: `${state.bundles.length} ${tx(lang, 'QR बंडल तैयार', 'QR bundles packed')}`,
      icon: PackageCheck,
      target: 'qr_traceability',
    },
    {
      label: tx(lang, 'परचेज ऑर्डर (PO / GRN)', 'Purchase Orders (PO)'),
      value: `${state.purchaseOrders.length} PO`,
      sub: `${metrics.pendingPos} ${tx(lang, 'लंबित', 'active')} · ${state.grns.length} GRN`,
      icon: ShoppingCart,
      target: 'purchase_mgmt',
    },
    {
      label: tx(lang, 'AC रूम ट्रीटेड पेपर', 'AC Room Treated Stock'),
      value: `${metrics.acRoomSheets.toLocaleString('en-IN')} ${tx(lang, 'शीट', 'Sh')}`,
      sub: `${state.acRoomBatches.length} ${tx(lang, 'सक्रिय बैच', 'AC batches')}`,
      icon: Snowflake,
      target: 'impregnation_ac',
    },
    {
      label: tx(lang, 'डिज़ाइन व पार्टी मास्टर', 'Designs & Parties'),
      value: `${metrics.activeDesigns} / ${metrics.totalParties}`,
      sub: `${state.folders.length} ${tx(lang, 'फोल्डर', 'folders')} · ${metrics.totalSuppliers} ${tx(lang, 'सप्लायर', 'suppliers')}`,
      icon: metrics.activeDesigns > 0 ? FolderKanban : Users,
      target: 'design_master',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-700">
            Somya Touch Laminate Pvt. Ltd. · Morbi, Gujarat
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
            {tx(lang, 'मुख्य फैक्ट्री डैशबोर्ड (SOMYA TOUCH ERP)', 'Executive Manufacturing Dashboard')}
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            {tx(
              lang,
              'खरीद, 4-गोदाम स्टॉक, 13-चरणीय उत्पादन, 50×25mm QR, पार्टी डायरेक्टरी और डिस्पैच का लाइव विवरण',
              'Live plant visibility across Purchase, 4 Godowns, 13-Step Production, 50×25mm QR, Party Directory & Dispatch'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {allowedModules.includes('production_workflow') && (
            <button
              type="button"
              onClick={() => onNavigate('production_workflow')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 py-2 font-semibold text-white hover:bg-slate-800"
            >
              <Factory className="h-3.5 w-3.5 text-amber-400" />
              {tx(lang, '13-चरण उत्पादन खोलें', 'Open 13-Step Floor')}
            </button>
          )}
          {allowedModules.includes('qr_traceability') && (
            <button
              type="button"
              onClick={() => onNavigate('qr_traceability')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-semibold text-slate-800 hover:bg-slate-50"
            >
              {tx(lang, '50×25mm QR स्टूडियो', '50×25mm QR Studio')}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 8 Enterprise Operational KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          const clickable = card.target && allowedModules.includes(card.target);
          return (
            <button
              key={card.label}
              type="button"
              disabled={!clickable}
              onClick={() => clickable && card.target && onNavigate(card.target)}
              className={`group rounded-xl border p-4 text-left transition-all ${
                card.accent
                  ? 'border-slate-900 bg-[#0F172A] text-white'
                  : 'border-slate-200 bg-white text-slate-900 hover:border-amber-400'
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`text-[11px] font-semibold uppercase tracking-wider ${
                    card.accent ? 'text-amber-400' : 'text-slate-500'
                  }`}
                >
                  {card.label}
                </span>
                <Icon
                  className={`h-4 w-4 ${
                    card.accent ? 'text-amber-400' : 'text-slate-400 group-hover:text-amber-600'
                  }`}
                />
              </div>
              <div className="mt-2.5 font-display text-2xl font-bold tabular-nums tracking-tight">
                {card.value}
              </div>
              <div
                className={`mt-1.5 text-[11px] tabular-nums ${
                  card.accent ? 'text-slate-300' : 'text-slate-500'
                }`}
              >
                {card.sub}
              </div>
            </button>
          );
        })}
      </div>

      {/* Production Analytics: By Department + By Press Machine + By Thickness */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Production by Department */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="font-display text-sm font-bold text-slate-900">
              {tx(lang, 'विभाग अनुसार उत्पादन', 'Production by Department')}
            </h2>
            <span className="font-mono text-[11px] text-slate-500">13-Step Floor</span>
          </div>
          <div className="mt-4 space-y-3">
            {metrics.byDepartment.length === 0 ? (
              <p className="py-4 text-xs text-slate-400">
                {tx(lang, 'अभी कोई उत्पादन जॉब दर्ज नहीं है।', 'No production jobs logged yet.')}
              </p>
            ) : (
              metrics.byDepartment.map((row) => (
                <div key={row.dept}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">{row.dept}</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {row.sheets.toLocaleString('en-IN')} {tx(lang, 'शीट', 'sh')}
                    </span>
                  </div>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-[#0F172A]"
                      style={{ width: `${Math.max(8, Math.round((row.sheets / maxDept) * 100))}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Production by Press Machine */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="font-display text-sm font-bold text-slate-900">
              {tx(lang, 'प्रेस मशीन अनुसार उत्पादन', 'Production by Press Machine')}
            </h2>
            <span className="font-mono text-[11px] text-slate-500">Hot Press</span>
          </div>
          <div className="mt-4 space-y-4">
            {metrics.byPress.length === 0 ? (
              <p className="py-2 text-xs text-slate-400">
                {tx(lang, 'अभी कोई प्रेस बैच दर्ज नहीं है।', 'No press batches logged yet.')}
              </p>
            ) : (
              metrics.byPress.map((row) => (
                <div key={row.press}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">{row.press}</span>
                    <span className="font-mono font-bold text-amber-700 tabular-nums">
                      {row.sheets.toLocaleString('en-IN')} {tx(lang, 'शीट', 'Sheets')}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-amber-600"
                      style={{ width: `${Math.max(12, Math.round((row.sheets / maxPress) * 100))}%` }}
                    />
                  </div>
                </div>
              ))
            )}

            <div className="mt-5 border-t border-slate-100 pt-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {tx(lang, 'मोटाई अनुसार विभाजन', 'Thickness Split')}
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {metrics.byThickness.map((t) => (
                  <div key={t.thickness} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-center">
                    <div className="font-mono text-[11px] font-semibold text-slate-500">{t.thickness}</div>
                    <div className="mt-0.5 font-mono text-sm font-bold text-slate-900 tabular-nums">
                      {t.sheets}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Recent Activities & Audit Feed */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="font-display text-sm font-bold text-slate-900">
              {tx(lang, 'हाल की गतिविधियाँ (Recent Activities)', 'Recent Factory Activities')}
            </h2>
            <Clock className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-3 divide-y divide-slate-100 max-h-64 overflow-y-auto">
            {state.auditLogs.length === 0 ? (
              <p className="py-4 text-xs text-slate-400">
                {tx(lang, 'अभी कोई गतिविधि दर्ज नहीं है।', 'No recent factory activity yet.')}
              </p>
            ) : (
              state.auditLogs.slice(0, 6).map((log) => (
                <div key={log.id} className="py-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-slate-900">{log.entityRef}</span>
                    <span className="font-mono text-[10px] text-slate-400 tabular-nums">{log.timestamp}</span>
                  </div>
                  <p className="mt-0.5 text-slate-600 leading-snug">{log.details}</p>
                  <div className="mt-0.5 text-[10px] text-slate-400">
                    {log.actorName} · {log.action}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Low Stock & Resin Tank Strip */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-900">
              {tx(lang, 'रेज़िन टैंक और AC रूम स्थिति', 'Resin Tanks & AC Room Stock')}
            </span>
            <span className="font-mono text-[11px] text-slate-500">Live Plant Stock</span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-3 text-xs">
            <div className="rounded-lg bg-slate-50 p-3">
              <div className="text-slate-500">Phenolic Tank</div>
              <div className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
                {state.resinStock.phenolicKg.toLocaleString('en-IN')} KG
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <div className="text-slate-500">Melamine Tank</div>
              <div className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
                {state.resinStock.melamineKg.toLocaleString('en-IN')} KG
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <div className="text-slate-500">AC Room Treated</div>
              <div className="mt-1 font-mono text-base font-bold text-amber-700 tabular-nums">
                {state.acRoomBatches.reduce((s, b) => s + b.availableSheets, 0).toLocaleString('en-IN')} Sh
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              {tx(lang, 'लो-स्टॉक चेतावनी (Low Stock Alerts)', 'Low Stock Alerts')}
            </span>
            <span className="font-mono text-xs font-semibold text-amber-700 tabular-nums">
              {metrics.lowStockCount} {tx(lang, 'आइटम', 'items')}
            </span>
          </div>
          <div className="mt-2.5 space-y-1.5 text-xs">
            {state.rawMaterials
              .filter((m) => m.stockQty <= m.reorderLevel)
              .slice(0, 3)
              .map((m) => (
                <div key={m.id} className="flex items-center justify-between rounded-lg bg-amber-50/70 px-3 py-1.5">
                  <span className="font-medium text-slate-800 truncate">{m.name}</span>
                  <span className="font-mono font-semibold text-amber-800 tabular-nums shrink-0 ml-2">
                    {m.stockQty} / {m.reorderLevel} {m.unit}
                  </span>
                </div>
              ))}
            {metrics.lowStockCount === 0 && (
              <p className="text-slate-500 py-2">
                {tx(lang, 'सभी कच्चे माल और गोदाम स्टॉक पर्याप्त स्तर पर हैं।', 'All raw material and godown levels are healthy.')}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
