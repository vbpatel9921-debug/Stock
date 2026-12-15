import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  Download,
  Flame,
  Layers,
  ShieldCheck,
  Snowflake,
  Thermometer,
  X,
} from 'lucide-react';
import type { ErpStore } from '../useErpStore';
import { daysBetween, downloadCsv, formatDateShort } from '../exportUtils';

interface ImpregnationAcRoomViewProps {
  store: ErpStore;
  operatorName: string;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export const ImpregnationAcRoomView: React.FC<ImpregnationAcRoomViewProps> = ({
  store,
  operatorName,
  onNotify,
}) => {
  const {
    state,
    masterSettings,
    runImpregnationLineA,
    runImpregnationLineB,
    logClimateCheck,
    createPressIssueSlip,
  } = store;
  const today = new Date().toISOString().slice(0, 10);

  const [activeSubTab, setActiveSubTab] = useState<'kraft_dryer' | 'design_dryer' | 'ac_room'>(
    'kraft_dryer'
  );
  const [ledgerTab, setLedgerTab] = useState<'kraft_ledger' | 'design_ledger' | 'dryer_runs'>(
    'kraft_ledger'
  );

  // Ledger Filters
  const [filterDate, setFilterDate] = useState('');
  const [filterShift, setFilterShift] = useState<'ALL' | 'Day' | 'Night'>('ALL');
  const [filterDesign, setFilterDesign] = useState('');

  // AC Room Press Issue Modal
  const [showIssueModal, setShowIssueModal] = useState(false);

  const kraftRolls = useMemo(
    () => state.rawMaterials.filter((m) => m.category === 'kraft_rolls'),
    [state.rawMaterials]
  );

  const designAndTissueRolls = useMemo(
    () => state.rawMaterials.filter((m) => m.category === 'design_tissue_rolls'),
    [state.rawMaterials]
  );

  const activeDesigns = useMemo(
    () => state.designs.filter((d) => d.status === 'Active'),
    [state.designs]
  );

  // --- TAB A: KRAFT DRYER FORM ---
  const [kraftForm, setKraftForm] = useState({
    runNo: `KD-${today.slice(2, 7).replace('-', '')}-${String(state.impregnationRuns.length + 10)}`,
    date: today,
    shift: 'Day' as 'Day' | 'Night',
    operator: operatorName,
    sourceMaterialId: kraftRolls.find((r) => r.stockQty > 0)?.id || kraftRolls[0]?.id || '',
    rollWeightUsedKg: 800,
    resinUsedKg: 410,
    ovenTempC: 144,
    machineSpeedMpm: 28,
    volatilePercent: 5.8,
    outputSheets: 1550,
    wastageKg: 14,
  });

  const selectedKraftRoll = useMemo(
    () => kraftRolls.find((r) => r.id === kraftForm.sourceMaterialId),
    [kraftRolls, kraftForm.sourceMaterialId]
  );

  const kraftLiveCalc = useMemo(() => {
    const avail = selectedKraftRoll?.stockQty ?? 0;
    const used = Math.max(0, Number(kraftForm.rollWeightUsedKg) || 0);
    const resin = Math.max(0, Number(kraftForm.resinUsedKg) || 0);
    const sheets = Math.max(0, Number(kraftForm.outputSheets) || 0);
    const waste = Math.max(0, Number(kraftForm.wastageKg) || 0);
    const remaining = Number(Math.max(0, avail - used).toFixed(2));
    const yieldRatio = used > 0 ? Number((sheets / used).toFixed(2)) : 0;
    const pickupPct = used + resin > 0 ? Number(((resin / (used + resin)) * 100).toFixed(1)) : 0;
    const wastagePct = used > 0 ? Number(((waste / used) * 100).toFixed(2)) : 0;
    return {
      avail,
      remaining,
      willFinish: avail > 0 && remaining <= 0.01,
      yieldRatio,
      pickupPct,
      wastagePct,
    };
  }, [selectedKraftRoll, kraftForm]);

  const handleSubmitKraftDryer = (e: React.FormEvent) => {
    e.preventDefault();
    const res = runImpregnationLineA(kraftForm);
    if (!res.ok) {
      onNotify(res.error || 'Could not log Kraft Dryer run.', 'error');
      return;
    }
    onNotify(res.message || 'Kraft Dryer run logged.', 'success');
    setKraftForm((prev) => ({
      ...prev,
      runNo: `KD-${today.slice(2, 7).replace('-', '')}-${String(
        state.impregnationRuns.length + 11
      )}`,
    }));
  };

  // --- TAB B: DESIGN DRYER FORM ---
  const [designDryerForm, setDesignDryerForm] = useState({
    runNo: `DD-${today.slice(2, 7).replace('-', '')}-${String(state.impregnationRuns.length + 16)}`,
    date: today,
    shift: 'Day' as 'Day' | 'Night',
    operator: operatorName,
    paperType: 'design' as 'design' | 'tissue',
    folder: activeDesigns[0]?.folder || state.folders[0]?.name || 'Senzo Fab',
    designCode: activeDesigns[0]?.designCode || 'ST-1042',
    sourceMaterialId:
      designAndTissueRolls.find((r) => r.paperSubType === 'design' && r.stockQty > 0)?.id ||
      designAndTissueRolls[0]?.id ||
      '',
    rollWeightUsedKg: 180,
    resinUsedKg: 205,
    ovenTempC: 146,
    machineSpeedMpm: 22,
    volatilePercent: 6.1,
    outputSheets: 680,
    wastageKg: 4.5,
    acBatchId: `ACR-1042-${String(state.acRoomBatches.length + 1).padStart(2, '0')}`,
    rackLocation: 'AC Zone A · Rack 02',
  });

  const matchingDesignRolls = useMemo(() => {
    return designAndTissueRolls.filter((r) =>
      designDryerForm.paperType === 'tissue'
        ? r.paperSubType === 'tissue'
        : r.paperSubType === 'design'
    );
  }, [designAndTissueRolls, designDryerForm.paperType]);

  const selectedDesignRoll = useMemo(
    () => designAndTissueRolls.find((r) => r.id === designDryerForm.sourceMaterialId),
    [designAndTissueRolls, designDryerForm.sourceMaterialId]
  );

  const designLiveCalc = useMemo(() => {
    const avail = selectedDesignRoll?.stockQty ?? 0;
    const used = Math.max(0, Number(designDryerForm.rollWeightUsedKg) || 0);
    const resin = Math.max(0, Number(designDryerForm.resinUsedKg) || 0);
    const sheets = Math.max(0, Number(designDryerForm.outputSheets) || 0);
    const waste = Math.max(0, Number(designDryerForm.wastageKg) || 0);
    const remaining = Number(Math.max(0, avail - used).toFixed(2));
    const yieldRatio = used > 0 ? Number((sheets / used).toFixed(2)) : 0;
    const pickupPct = used + resin > 0 ? Number(((resin / (used + resin)) * 100).toFixed(1)) : 0;
    const wastagePct = used > 0 ? Number(((waste / used) * 100).toFixed(2)) : 0;
    return {
      avail,
      remaining,
      willFinish: avail > 0 && remaining <= 0.01,
      yieldRatio,
      pickupPct,
      wastagePct,
    };
  }, [selectedDesignRoll, designDryerForm]);

  const handlePaperTypeSwitch = (nextType: 'design' | 'tissue') => {
    const firstRoll = designAndTissueRolls.find((r) =>
      nextType === 'tissue' ? r.paperSubType === 'tissue' : r.paperSubType === 'design'
    );
    const code =
      nextType === 'tissue'
        ? 'OVL'
        : (firstRoll?.designCode || activeDesigns[0]?.designCode || 'DES').replace('ST-', '');
    setDesignDryerForm((prev) => ({
      ...prev,
      paperType: nextType,
      sourceMaterialId: firstRoll?.id || '',
      folder:
        nextType === 'tissue'
          ? 'Overlay / Tissue'
          : firstRoll?.folder || activeDesigns[0]?.folder || prev.folder,
      designCode:
        nextType === 'tissue'
          ? `OVL-${masterSettings.defaultTissueGsm}`
          : firstRoll?.designCode || activeDesigns[0]?.designCode || prev.designCode,
      acBatchId: `ACR-${code}-${String(state.acRoomBatches.length + 1).padStart(2, '0')}`,
      rackLocation:
        nextType === 'tissue' ? 'AC Zone C · Overlay Rack 02' : 'AC Zone A · Rack 02',
    }));
  };

  const handleSelectDesignMaster = (designCode: string) => {
    const d = activeDesigns.find((x) => x.designCode === designCode);
    const matchingRoll = designAndTissueRolls.find(
      (r) => r.paperSubType === 'design' && r.designCode === designCode
    );
    setDesignDryerForm((prev) => ({
      ...prev,
      designCode,
      folder: d?.folder || prev.folder,
      sourceMaterialId: matchingRoll?.id || prev.sourceMaterialId,
      acBatchId: `ACR-${designCode.replace('ST-', '')}-${String(
        state.acRoomBatches.length + 1
      ).padStart(2, '0')}`,
    }));
  };

  const handleSubmitDesignDryer = (e: React.FormEvent) => {
    e.preventDefault();
    const res = runImpregnationLineB(designDryerForm);
    if (!res.ok) {
      onNotify(res.error || 'Could not log Design Dryer run.', 'error');
      return;
    }
    onNotify(res.message || 'Design Dryer run routed to AC Room.', 'success');
    setDesignDryerForm((prev) => ({
      ...prev,
      runNo: `DD-${today.slice(2, 7).replace('-', '')}-${String(
        state.impregnationRuns.length + 17
      )}`,
      acBatchId: `ACR-${(prev.paperType === 'tissue' ? 'OVL' : prev.designCode.replace('ST-', ''))}-${String(
        state.acRoomBatches.length + 2
      ).padStart(2, '0')}`,
    }));
  };

  // --- TAB C: AC ROOM CLIMATE & PRESS ISSUE ---
  const [climateForm, setClimateForm] = useState({
    date: today,
    time: new Date().toTimeString().slice(0, 5),
    shift: 'Morning' as 'Morning' | 'Evening' | 'Night',
    temperatureC: 20.5,
    humidityPercent: 45,
    checkedBy: operatorName,
    remarks: '',
  });

  const designBatchesAvail = useMemo(
    () =>
      state.acRoomBatches.filter(
        (b) => b.paperType === 'Design Paper' && b.availableSheets > 0
      ),
    [state.acRoomBatches]
  );

  const tissueBatchesAvail = useMemo(
    () =>
      state.acRoomBatches.filter(
        (b) => b.paperType === 'Tissue/Overlay' && b.availableSheets > 0
      ),
    [state.acRoomBatches]
  );

  const [issueForm, setIssueForm] = useState({
    slipNo: `AC-ISS-${today.slice(2, 7).replace('-', '')}-${String(
      state.pressIssueSlips.length + 1
    ).padStart(2, '0')}`,
    pressBatchId: `PL-${today.slice(2, 7).replace('-', '')}-${String(
      state.pressBatches.length + 43
    )}`,
    date: today,
    shift: 'Morning' as 'Morning' | 'Evening' | 'Night',
    designBatchId: designBatchesAvail[0]?.id || '',
    issuedDesignSheets: 120,
    tissueBatchId: tissueBatchesAvail[0]?.id || '',
    issuedTissueSheets: 120,
    issuedBy: operatorName,
    receivedBy: 'Press #1 Collation Floor',
  });

  const openIssueModal = (preselectedDesignBatchId?: string) => {
    const dId = preselectedDesignBatchId || designBatchesAvail[0]?.id || '';
    const tId = tissueBatchesAvail[0]?.id || '';
    const dBatch = state.acRoomBatches.find((b) => b.id === dId);
    const defaultQty = Math.min(120, dBatch?.availableSheets || 100);
    setIssueForm({
      slipNo: `AC-ISS-${today.slice(2, 7).replace('-', '')}-${String(
        state.pressIssueSlips.length + 1
      ).padStart(2, '0')}`,
      pressBatchId: `PL-${today.slice(2, 7).replace('-', '')}-${String(
        state.pressBatches.length + 43
      )}`,
      date: today,
      shift: 'Morning',
      designBatchId: dId,
      issuedDesignSheets: defaultQty,
      tissueBatchId: tId,
      issuedTissueSheets: defaultQty,
      issuedBy: operatorName,
      receivedBy: 'Press #1 Collation Floor',
    });
    setShowIssueModal(true);
  };

  const handleClimateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = logClimateCheck(climateForm);
    if (res.ok) {
      onNotify(res.message || 'AC climate logged.', 'success');
      setClimateForm((prev) => ({ ...prev, remarks: '' }));
    }
  };

  const handleIssueSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createPressIssueSlip(issueForm);
    if (!res.ok) {
      onNotify(res.error || 'Could not issue sheets to Press.', 'error');
      return;
    }
    onNotify(res.message || 'Issued sheets to Press Floor WIP.', 'success');
    setShowIssueModal(false);
  };

  // --- COMPLETE DRYER OUTPUT & PAPER MOVEMENT LEDGER (विस्तृत हिसाब) ---
  const ledgerMetrics = useMemo(() => {
    const kraftProducedTotal = state.impregnationRuns
      .filter((r) => r.paperKind === 'kraft')
      .reduce((s, r) => s + r.outputSheets, 0);
    const kraftConsumedPressTotal = state.pressBatches.reduce((s, p) => s + p.kraftSheetsUsed, 0);

    const acBatchLedger = state.acRoomBatches.map((batch) => {
      const issuedToPress = state.pressIssueSlips.reduce((sum, slip) => {
        if (batch.paperType === 'Design Paper' && slip.designBatchId === batch.id) {
          return sum + slip.issuedDesignSheets;
        }
        if (batch.paperType === 'Tissue/Overlay' && slip.tissueBatchId === batch.id) {
          return sum + slip.issuedTissueSheets;
        }
        return sum;
      }, 0);
      const linkedRun = state.impregnationRuns.find((r) => r.acBatchId === batch.batchId);
      return {
        batch,
        shift: linkedRun?.shift || 'Day',
        issuedToPress,
      };
    });

    const filteredRuns = state.impregnationRuns.filter((r) => {
      if (filterDate && r.date !== filterDate) return false;
      if (filterShift !== 'ALL' && r.shift !== filterShift) return false;
      if (filterDesign.trim()) {
        const q = filterDesign.toLowerCase();
        const match =
          (r.designCode && r.designCode.toLowerCase().includes(q)) ||
          (r.folder && r.folder.toLowerCase().includes(q)) ||
          r.sourceMaterialName.toLowerCase().includes(q) ||
          r.rollBatchNo.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });

    const filteredAcLedger = acBatchLedger.filter((row) => {
      if (filterDate && row.batch.productionDate !== filterDate) return false;
      if (filterShift !== 'ALL' && row.shift !== filterShift) return false;
      if (filterDesign.trim()) {
        const q = filterDesign.toLowerCase();
        const match =
          row.batch.designCode.toLowerCase().includes(q) ||
          row.batch.designName.toLowerCase().includes(q) ||
          row.batch.folder.toLowerCase().includes(q) ||
          row.batch.batchId.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });

    const acTotalDesign = state.acRoomBatches
      .filter((b) => b.paperType === 'Design Paper')
      .reduce((s, b) => s + b.availableSheets, 0);
    const acTotalTissue = state.acRoomBatches
      .filter((b) => b.paperType === 'Tissue/Overlay')
      .reduce((s, b) => s + b.availableSheets, 0);

    return {
      kraftProducedTotal,
      kraftConsumedPressTotal,
      filteredRuns,
      filteredAcLedger,
      acTotalDesign,
      acTotalTissue,
    };
  }, [state, filterDate, filterShift, filterDesign]);

  const handleExportDryerReport = () => {
    downloadCsv(
      `SomyaTouch_DryerReport_${today}.csv`,
      [
        'Run No',
        'Date',
        'Shift',
        'Dryer Line',
        'Roll Batch No',
        'Source Roll',
        'Folder / Design',
        'Roll Used (KG)',
        'Roll Remaining (KG)',
        'Roll Status',
        'Resin Used (KG)',
        'Resin Pick-Up %',
        'Oven Temp (C)',
        'Speed (m/min)',
        'Wastage (KG)',
        'Wastage %',
        'Yield (Sh/KG)',
        'Net Output Sheets',
        'Destination',
        'Dryer / AC Batch ID',
        'Operator',
      ],
      ledgerMetrics.filteredRuns.map((r) => [
        r.runNo,
        r.date,
        r.shift,
        r.line,
        r.rollBatchNo,
        r.sourceMaterialName,
        r.designCode ? `${r.folder || ''} / ${r.designCode}` : 'Kraft Core',
        r.rollWeightUsedKg,
        r.rollRemainingKg,
        r.rollStatusAfterRun,
        r.resinUsedKg,
        r.resinPickupPercent,
        r.ovenTempC,
        r.machineSpeedMpm,
        r.wastageKg,
        r.wastagePercent,
        r.yieldSheetsPerKg,
        r.outputSheets,
        r.destination,
        r.acBatchId || '-',
        r.operator,
      ])
    );
    onNotify('Exported Dryer Production & Wastage Report (CSV).', 'success');
  };

  return (
    <div className="space-y-6">
      {/* Module Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-700">
            Module 05 · Dryer Machines, AC Room &amp; Treated Paper Ledger
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
            Dryer Lines (Kraft &amp; Design Dryer) &amp; AC Room
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Roll-to-sheet dryer accountability, partial roll tracking, strict AC Room conditioning, and full treated paper movement reconciliation.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportDryerReport}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Download className="h-3.5 w-3.5 text-amber-400" />
          Export Dryer Report (CSV)
        </button>
      </div>

      {/* Top Live Balance Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Standard Kraft Store
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {state.standardKraftSheets.toLocaleString('en-IN')}{' '}
            <span className="text-xs text-slate-500">Sh</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Phenolic Tank: <strong className="font-mono">{state.resinStock.phenolicKg} KG</strong>
          </div>
        </div>

        <div className="rounded-xl border border-sky-200 bg-sky-50/40 p-4 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-sky-900">
            <span>AC Room Design Stock</span>
            <Snowflake className="h-4 w-4 text-sky-600" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {ledgerMetrics.acTotalDesign.toLocaleString('en-IN')}{' '}
            <span className="text-xs text-slate-500">Sh</span>
          </div>
          <div className="mt-1 text-xs text-sky-900/80">
            Melamine Tank: <strong className="font-mono">{state.resinStock.melamineKg} KG</strong>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            AC Room Tissue / Overlay
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {ledgerMetrics.acTotalTissue.toLocaleString('en-IN')}{' '}
            <span className="text-xs text-slate-500">Sh</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {masterSettings.defaultTissueGsm} GSM wear-resistant overlay
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 text-white shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
            Press Floor WIP Ready
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-amber-400">
            {state.pressIssueSlips
              .reduce((s, p) => s + p.remainingDesignWip, 0)
              .toLocaleString('en-IN')}{' '}
            <span className="text-xs text-slate-300">Sh</span>
          </div>
          <div className="mt-1 text-xs text-slate-300">Issued from AC Room to Press</div>
        </div>
      </div>

      {/* Primary Machine Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveSubTab('kraft_dryer')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activeSubTab === 'kraft_dryer'
              ? 'bg-slate-900 text-white'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Flame className="h-3.5 w-3.5 text-amber-400" />
          1) Kraft Dryer Line (Phenolic)
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('design_dryer')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activeSubTab === 'design_dryer'
              ? 'bg-amber-600 text-white'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          2) Design Dryer Line (Melamine → AC Room)
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('ac_room')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activeSubTab === 'ac_room'
              ? 'bg-sky-700 text-white'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Snowflake className="h-3.5 w-3.5" />
          3) AC Room Stock, Climate &amp; Press Issue Slips
        </button>
      </div>

      {/* TAB A: KRAFT DRYER (PHENOLIC IMPREGNATION LINE) */}
      {activeSubTab === 'kraft_dryer' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-col gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Kraft Dryer Machine — Run Entry Form (Phenolic Impregnation Line)
              </h2>
              <p className="text-xs text-slate-500">
                Consumes Ambient Kraft Roll KG + Phenolic Tank Resin → Auto-routes Output Treated 8×4 Kraft Sheets strictly into{' '}
                <strong className="text-slate-800">Standard Kraft Store</strong> (NEVER AC Room).
              </p>
            </div>
            <span className="font-mono text-xs font-bold text-slate-700 bg-slate-100 px-3 py-1 rounded-md self-start sm:self-auto">
              Auto-Route → Standard Kraft Store
            </span>
          </div>

          <form onSubmit={handleSubmitKraftDryer} className="mt-5 space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Dryer Run No.</label>
                <input
                  type="text"
                  required
                  value={kraftForm.runNo}
                  onChange={(e) => setKraftForm({ ...kraftForm, runNo: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Date</label>
                <input
                  type="date"
                  required
                  value={kraftForm.date}
                  onChange={(e) => setKraftForm({ ...kraftForm, date: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Shift</label>
                <select
                  value={kraftForm.shift}
                  onChange={(e) =>
                    setKraftForm({ ...kraftForm, shift: e.target.value as 'Day' | 'Night' })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold"
                >
                  <option value="Day">Day Shift</option>
                  <option value="Night">Night Shift</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Operator Name</label>
                <input
                  type="text"
                  required
                  value={kraftForm.operator}
                  onChange={(e) => setKraftForm({ ...kraftForm, operator: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            {/* Raw Kraft Roll Selector & Auto-Display */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-end">
                <div className="lg:col-span-6">
                  <label className="block text-xs font-semibold text-slate-700">
                    Select Raw Kraft Roll (Ambient Paper Godown)
                  </label>
                  <select
                    value={kraftForm.sourceMaterialId}
                    onChange={(e) =>
                      setKraftForm({ ...kraftForm, sourceMaterialId: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
                  >
                    {kraftRolls.map((r) => (
                      <option key={r.id} value={r.id}>
                        [{r.rollBatchNo || r.sku}] {r.name} — Avail: {r.stockQty} KG{' '}
                        {r.stockQty <= 0.01 ? '(Finished)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="lg:col-span-6 grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                    <div className="text-[10px] font-bold uppercase text-slate-400">Roll Batch</div>
                    <div className="mt-0.5 font-mono font-bold text-slate-900">
                      {selectedKraftRoll?.rollBatchNo || '—'}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                    <div className="text-[10px] font-bold uppercase text-slate-400">GSM / Width</div>
                    <div className="mt-0.5 font-mono font-bold text-slate-900">
                      {selectedKraftRoll?.gsm || '-'} GSM · {selectedKraftRoll?.rollWidthMm || 1260}mm
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                    <div className="text-[10px] font-bold uppercase text-slate-400">Available KG</div>
                    <div className="mt-0.5 font-mono font-bold text-emerald-700">
                      {kraftLiveCalc.avail.toLocaleString('en-IN')} KG
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Process Parameters & Output */}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Roll Weight Used (KG)
                </label>
                <input
                  type="number"
                  min="1"
                  step="any"
                  required
                  value={kraftForm.rollWeightUsedKg}
                  onChange={(e) =>
                    setKraftForm({ ...kraftForm, rollWeightUsedKg: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Phenolic Resin (KG)
                </label>
                <input
                  type="number"
                  min="1"
                  step="any"
                  required
                  value={kraftForm.resinUsedKg}
                  onChange={(e) =>
                    setKraftForm({ ...kraftForm, resinUsedKg: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Oven Temp (°C)</label>
                <input
                  type="number"
                  min="120"
                  max="170"
                  required
                  value={kraftForm.ovenTempC}
                  onChange={(e) =>
                    setKraftForm({ ...kraftForm, ovenTempC: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Machine Speed (m/m)
                </label>
                <input
                  type="number"
                  min="5"
                  max="80"
                  required
                  value={kraftForm.machineSpeedMpm}
                  onChange={(e) =>
                    setKraftForm({ ...kraftForm, machineSpeedMpm: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Output 8×4 Sheets
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={kraftForm.outputSheets}
                  onChange={(e) =>
                    setKraftForm({ ...kraftForm, outputSheets: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-bold text-emerald-800"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Side-Trim / Waste (KG)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={kraftForm.wastageKg}
                  onChange={(e) =>
                    setKraftForm({ ...kraftForm, wastageKg: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
            </div>

            {/* Live Auto-Calculated Telemetry Bar */}
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-900 p-4 text-white sm:grid-cols-4">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400">
                  Remaining Roll Balance
                </div>
                <div className="mt-0.5 font-mono text-base font-bold">
                  {kraftLiveCalc.remaining.toLocaleString('en-IN')} KG{' '}
                  <span
                    className={`text-xs ${
                      kraftLiveCalc.willFinish ? 'text-amber-400' : 'text-emerald-400'
                    }`}
                  >
                    ({kraftLiveCalc.willFinish ? 'Finished' : 'Open Roll'})
                  </span>
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400">
                  Yield Ratio (Sheets/KG)
                </div>
                <div className="mt-0.5 font-mono text-base font-bold text-amber-400">
                  {kraftLiveCalc.yieldRatio} Sh / KG
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400">
                  Resin Pick-Up %
                </div>
                <div className="mt-0.5 font-mono text-base font-bold">
                  {kraftLiveCalc.pickupPct}%
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400">
                  Trim Wastage %
                </div>
                <div className="mt-0.5 font-mono text-base font-bold text-rose-300">
                  {kraftLiveCalc.wastagePct}%
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Flame className="h-4 w-4 text-amber-400" />
                Post Kraft Dryer Run → Standard Kraft Store
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB B: DESIGN DRYER (MELAMINE IMPREGNATION LINE) */}
      {activeSubTab === 'design_dryer' && (
        <div className="rounded-xl border border-amber-200 bg-white p-6 shadow-xs">
          <div className="flex flex-col gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Design Dryer Machine — Run Entry Form (Melamine Impregnation Line)
              </h2>
              <p className="text-xs text-slate-500">
                Consumes Dry Paper Roll KG + Melamine Tank Resin → Transfers 100% of Output Treated 8×4 Sheets{' '}
                <strong className="text-sky-700">directly into AC Room Inventory</strong> with a unique Dryer Batch ID.
              </p>
            </div>
            <span className="font-mono text-xs font-bold text-sky-800 bg-sky-50 border border-sky-200 px-3 py-1 rounded-md self-start sm:self-auto">
              Auto-Route → AC Room Inventory
            </span>
          </div>

          <form onSubmit={handleSubmitDesignDryer} className="mt-5 space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Dryer Run No.</label>
                <input
                  type="text"
                  required
                  value={designDryerForm.runNo}
                  onChange={(e) =>
                    setDesignDryerForm({ ...designDryerForm, runNo: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Date</label>
                <input
                  type="date"
                  required
                  value={designDryerForm.date}
                  onChange={(e) => setDesignDryerForm({ ...designDryerForm, date: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Shift</label>
                <select
                  value={designDryerForm.shift}
                  onChange={(e) =>
                    setDesignDryerForm({
                      ...designDryerForm,
                      shift: e.target.value as 'Day' | 'Night',
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold"
                >
                  <option value="Day">Day Shift</option>
                  <option value="Night">Night Shift</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Paper Type</label>
                <select
                  value={designDryerForm.paperType}
                  onChange={(e) =>
                    handlePaperTypeSwitch(e.target.value as 'design' | 'tissue')
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold"
                >
                  <option value="design">Decorative Design Paper</option>
                  <option value="tissue">Tissue / Overlay Paper</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Operator Name</label>
                <input
                  type="text"
                  required
                  value={designDryerForm.operator}
                  onChange={(e) =>
                    setDesignDryerForm({ ...designDryerForm, operator: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            {/* Design Master Sync + Raw Roll Selector */}
            <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 space-y-4">
              {designDryerForm.paperType === 'design' && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Design Code &amp; Name (Synced with Design Master)
                    </label>
                    <select
                      value={designDryerForm.designCode}
                      onChange={(e) => handleSelectDesignMaster(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold"
                    >
                      {activeDesigns.map((d) => (
                        <option key={d.id} value={d.designCode}>
                          {d.designCode} — {d.designName} ({d.folder} · {d.category})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Catalog Folder / Brand
                    </label>
                    <select
                      value={designDryerForm.folder}
                      onChange={(e) =>
                        setDesignDryerForm({ ...designDryerForm, folder: e.target.value })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      {state.folders.map((f) => (
                        <option key={f.id} value={f.name}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-end">
                <div className="lg:col-span-6">
                  <label className="block text-xs font-semibold text-slate-700">
                    Select Raw {designDryerForm.paperType === 'tissue' ? 'Tissue' : 'Design'} Roll
                    (Dry Paper Store)
                  </label>
                  <select
                    value={designDryerForm.sourceMaterialId}
                    onChange={(e) =>
                      setDesignDryerForm({ ...designDryerForm, sourceMaterialId: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
                  >
                    {matchingDesignRolls.map((r) => (
                      <option key={r.id} value={r.id}>
                        [{r.rollBatchNo || r.sku}] {r.name} — Avail: {r.stockQty} KG{' '}
                        {r.stockQty <= 0.01 ? '(Finished)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="lg:col-span-6 grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-lg border border-amber-200 bg-white px-3 py-2">
                    <div className="text-[10px] font-bold uppercase text-slate-400">Roll Batch</div>
                    <div className="mt-0.5 font-mono font-bold text-slate-900">
                      {selectedDesignRoll?.rollBatchNo || '—'}
                    </div>
                  </div>
                  <div className="rounded-lg border border-amber-200 bg-white px-3 py-2">
                    <div className="text-[10px] font-bold uppercase text-slate-400">Available KG</div>
                    <div className="mt-0.5 font-mono font-bold text-emerald-700">
                      {designLiveCalc.avail.toLocaleString('en-IN')} KG
                    </div>
                  </div>
                  <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2">
                    <div className="text-[10px] font-bold uppercase text-sky-700">AC Batch ID</div>
                    <input
                      type="text"
                      required
                      value={designDryerForm.acBatchId}
                      onChange={(e) =>
                        setDesignDryerForm({ ...designDryerForm, acBatchId: e.target.value })
                      }
                      className="mt-0.5 w-full bg-transparent font-mono font-bold text-sky-900 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Process Parameters & Output */}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Roll Weight Used (KG)
                </label>
                <input
                  type="number"
                  min="1"
                  step="any"
                  required
                  value={designDryerForm.rollWeightUsedKg}
                  onChange={(e) =>
                    setDesignDryerForm({
                      ...designDryerForm,
                      rollWeightUsedKg: Number(e.target.value),
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Melamine Resin (KG)
                </label>
                <input
                  type="number"
                  min="1"
                  step="any"
                  required
                  value={designDryerForm.resinUsedKg}
                  onChange={(e) =>
                    setDesignDryerForm({ ...designDryerForm, resinUsedKg: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Oven (130–160°C)
                </label>
                <input
                  type="number"
                  min="130"
                  max="160"
                  required
                  value={designDryerForm.ovenTempC}
                  onChange={(e) =>
                    setDesignDryerForm({ ...designDryerForm, ovenTempC: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Speed (m/min)
                </label>
                <input
                  type="number"
                  min="5"
                  max="60"
                  required
                  value={designDryerForm.machineSpeedMpm}
                  onChange={(e) =>
                    setDesignDryerForm({
                      ...designDryerForm,
                      machineSpeedMpm: Number(e.target.value),
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Output 8×4 Sheets
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={designDryerForm.outputSheets}
                  onChange={(e) =>
                    setDesignDryerForm({
                      ...designDryerForm,
                      outputSheets: Number(e.target.value),
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-bold text-sky-800"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Wastage (KG)</label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={designDryerForm.wastageKg}
                  onChange={(e) =>
                    setDesignDryerForm({ ...designDryerForm, wastageKg: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
            </div>

            {/* Live Design Dryer Telemetry */}
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-900 p-4 text-white sm:grid-cols-4">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400">
                  Remaining Roll Balance
                </div>
                <div className="mt-0.5 font-mono text-base font-bold">
                  {designLiveCalc.remaining.toLocaleString('en-IN')} KG{' '}
                  <span
                    className={`text-xs ${
                      designLiveCalc.willFinish ? 'text-amber-400' : 'text-emerald-400'
                    }`}
                  >
                    ({designLiveCalc.willFinish ? 'Finished' : 'Open Roll'})
                  </span>
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400">
                  Yield Ratio
                </div>
                <div className="mt-0.5 font-mono text-base font-bold text-amber-400">
                  {designLiveCalc.yieldRatio} Sh / KG
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400">
                  Melamine Pick-Up %
                </div>
                <div className="mt-0.5 font-mono text-base font-bold">
                  {designLiveCalc.pickupPct}%
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400">
                  Wastage %
                </div>
                <div className="mt-0.5 font-mono text-base font-bold text-rose-300">
                  {designLiveCalc.wastagePct}%
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <label className="font-semibold">AC Room Rack:</label>
                <input
                  type="text"
                  value={designDryerForm.rackLocation}
                  onChange={(e) =>
                    setDesignDryerForm({ ...designDryerForm, rackLocation: e.target.value })
                  }
                  className="rounded-md border border-slate-300 px-2.5 py-1 text-xs"
                />
              </div>

              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-amber-700"
              >
                <Snowflake className="h-4 w-4" />
                Post Design Dryer → Auto-Transfer to AC Room
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB C: STRICT AC ROOM STORAGE, CLIMATE & PRESS ISSUE SLIPS */}
      {activeSubTab === 'ac_room' && (
        <div className="space-y-6">
          <div className="flex flex-col gap-3 rounded-xl border border-sky-200 bg-sky-50/70 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5 text-xs text-sky-950">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
              <span>
                <strong>STRICT AC ROOM STORAGE RULE:</strong> Contains{' '}
                <strong>ONLY Melamine-Treated Design Paper &amp; Tissue/Overlay Sheets</strong>.
                ZERO Kraft Paper and ZERO Chemicals/Resins are ever stored inside the AC Room.
              </span>
            </div>
            <button
              type="button"
              onClick={() => openIssueModal()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              <ArrowRightLeft className="h-3.5 w-3.5 text-amber-400" />
              Issue from AC Room to Press
            </button>
          </div>

          {/* AC Room Live Stock Table */}
          <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="font-display text-base font-semibold text-slate-900">
                AC Room Live Inventory (Melamine-Treated Design &amp; Tissue Only)
              </h2>
              <p className="text-xs text-slate-500">
                Batches stored &gt;15 days show a Shelf-Life Ageing warning for FIFO press priority.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Dryer Batch ID &amp; Rack</th>
                    <th className="px-4 py-3">Folder / Brand &amp; Design</th>
                    <th className="px-4 py-3">Batch Date &amp; Shelf-Life</th>
                    <th className="px-4 py-3 text-right">Available Sheets</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {state.acRoomBatches.map((b) => {
                    const ageDays = daysBetween(b.productionDate);
                    const isAging = ageDays > 15 && b.availableSheets > 0;
                    return (
                      <tr key={b.id} className={isAging ? 'bg-amber-50/60' : 'hover:bg-slate-50/70'}>
                        <td className="px-5 py-3.5">
                          <div className="font-mono font-bold text-slate-900">{b.batchId}</div>
                          <div className="text-xs text-slate-500">
                            {b.rackLocation} · Run {b.sourceRunNo}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-slate-900">
                            {b.folder} · <span className="font-mono">{b.designCode}</span> —{' '}
                            {b.designName}
                          </div>
                          <div className="text-xs text-slate-500">
                            {b.paperType} · {b.category} · Pick-up {b.resinPickupPercent}%
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <div>{formatDateShort(b.productionDate)}</div>
                          <div
                            className={`font-mono font-semibold ${
                              isAging ? 'text-amber-800' : 'text-slate-500'
                            }`}
                          >
                            {ageDays}d old {isAging ? '· >15d SHELF-LIFE WARNING' : '· Fresh'}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono font-bold text-slate-900">
                          {b.availableSheets.toLocaleString('en-IN')}{' '}
                          <span className="text-xs font-normal text-slate-400">
                            / {b.initialSheets}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          {b.paperType === 'Design Paper' && b.availableSheets > 0 ? (
                            <button
                              type="button"
                              onClick={() => openIssueModal(b.id)}
                              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 hover:border-amber-500 hover:bg-amber-50 whitespace-nowrap shrink-0"
                            >
                              Issue to Press →
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">
                              {b.availableSheets === 0 ? 'Depleted' : 'Paired on Issue'}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Climate Log + Active Press Issue Slips */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
              <div className="flex items-center gap-2">
                <Thermometer className="h-4 w-4 text-amber-600" />
                <h3 className="font-display text-sm font-bold text-slate-900">
                  AC Room Temperature (°C) &amp; RH (%) Shift Log
                </h3>
              </div>
              <form
                onSubmit={handleClimateSubmit}
                className="mt-3 space-y-2.5 rounded-lg bg-slate-50 p-3"
              >
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={climateForm.shift}
                    onChange={(e) =>
                      setClimateForm({
                        ...climateForm,
                        shift: e.target.value as 'Morning' | 'Evening' | 'Night',
                      })
                    }
                    className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs"
                  >
                    <option value="Morning">Morning</option>
                    <option value="Evening">Evening</option>
                    <option value="Night">Night</option>
                  </select>
                  <input
                    type="number"
                    step="0.1"
                    value={climateForm.temperatureC}
                    onChange={(e) =>
                      setClimateForm({ ...climateForm, temperatureC: Number(e.target.value) })
                    }
                    placeholder="Temp °C"
                    className="rounded-md border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs"
                  />
                  <input
                    type="number"
                    value={climateForm.humidityPercent}
                    onChange={(e) =>
                      setClimateForm({ ...climateForm, humidityPercent: Number(e.target.value) })
                    }
                    placeholder="RH %"
                    className="rounded-md border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Chiller / humidity notes..."
                    value={climateForm.remarks}
                    onChange={(e) => setClimateForm({ ...climateForm, remarks: e.target.value })}
                    className="flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    Log Shift
                  </button>
                </div>
              </form>
              <div className="mt-3 divide-y divide-slate-100">
                {state.climateLogs.slice(0, 5).map((log) => (
                  <div key={log.id} className="flex items-center justify-between py-2 text-xs">
                    <div>
                      <div className="font-semibold text-slate-800">
                        {formatDateShort(log.date)} · {log.shift} ({log.time})
                      </div>
                      <div className="text-slate-500">{log.checkedBy}</div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="font-bold text-slate-900">
                        {log.temperatureC}°C / {log.humidityPercent}%
                      </div>
                      <div
                        className={
                          log.status === 'Optimal'
                            ? 'text-emerald-700 font-semibold'
                            : 'text-amber-700 font-semibold'
                        }
                      >
                        {log.status}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden lg:col-span-7">
              <div className="border-b border-slate-200 px-5 py-3.5">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Press Issue Slips (Press Floor WIP)
                </h3>
                <p className="text-xs text-slate-500">
                  Sheets issued from AC Room staged for Hydraulic Hot Press
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Press Batch / Slip</th>
                      <th className="px-4 py-2.5">Design &amp; Folder</th>
                      <th className="px-4 py-2.5 text-right">Issued</th>
                      <th className="px-4 py-2.5 text-right">WIP Left</th>
                      <th className="px-4 py-2.5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {state.pressIssueSlips.map((s) => (
                      <tr key={s.id}>
                        <td className="px-4 py-2.5 font-mono">
                          <div className="font-bold text-slate-900">{s.pressBatchId}</div>
                          <div className="text-slate-400">{s.slipNo}</div>
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-slate-900">
                            {s.designCode} · {s.designName}
                          </div>
                          <div className="text-slate-500">{s.folder}</div>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono">
                          {s.issuedDesignSheets} D / {s.issuedTissueSheets} T
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900">
                          {s.remainingDesignWip} D / {s.remainingTissueWip} T
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold">
                          <span
                            className={
                              s.status === 'Consumed'
                                ? 'text-slate-400'
                                : s.status === 'Partially Pressed'
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                            }
                          >
                            {s.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* COMPLETE DRYER OUTPUT & PAPER MOVEMENT LEDGER (विस्तृत हिसाब)         */}
      {/* ==================================================================== */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="border-b border-slate-200 bg-slate-50/80 px-5 py-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Dryer Output &amp; Paper Movement Ledger (विस्तृत हिसाब)
            </h2>
            <p className="text-xs text-slate-500">
              Complete sheet-by-sheet accountability: Kraft Dryer vs Hot Press Consumption &amp; Design Dryer vs AC Room Press Issues.
            </p>
          </div>

          {/* Date / Shift / Design Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
            <select
              value={filterShift}
              onChange={(e) => setFilterShift(e.target.value as 'ALL' | 'Day' | 'Night')}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
            >
              <option value="ALL">All Shifts</option>
              <option value="Day">Day Shift</option>
              <option value="Night">Night Shift</option>
            </select>
            <input
              type="text"
              value={filterDesign}
              onChange={(e) => setFilterDesign(e.target.value)}
              placeholder="Filter design, folder, roll..."
              className="w-44 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
            {(filterDate || filterShift !== 'ALL' || filterDesign) && (
              <button
                type="button"
                onClick={() => {
                  setFilterDate('');
                  setFilterShift('ALL');
                  setFilterDesign('');
                }}
                className="text-xs font-semibold text-amber-700 hover:underline"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Ledger Sub-Navigation */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-5 py-3 bg-white">
          <button
            type="button"
            onClick={() => setLedgerTab('kraft_ledger')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
              ledgerTab === 'kraft_ledger'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Kraft Paper Ledger (Dryer vs Press)
          </button>
          <button
            type="button"
            onClick={() => setLedgerTab('design_ledger')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
              ledgerTab === 'design_ledger'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Design &amp; Tissue Ledger (AC Room Traceability)
          </button>
          <button
            type="button"
            onClick={() => setLedgerTab('dryer_runs')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
              ledgerTab === 'dryer_runs'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            All Dryer Machine Runs ({ledgerMetrics.filteredRuns.length})
          </button>
        </div>

        {/* SUB-LEDGER 1: KRAFT PAPER RECONCILIATION */}
        {ledgerTab === 'kraft_ledger' && (
          <div className="p-5 space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                  Produced by Kraft Dryer (+)
                </div>
                <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-900">
                  +{ledgerMetrics.kraftProducedTotal.toLocaleString('en-IN')} Sh
                </div>
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                  Issued / Consumed by Hot Press (−)
                </div>
                <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-amber-900">
                  −{ledgerMetrics.kraftConsumedPressTotal.toLocaleString('en-IN')} Sh
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-900 p-4 text-white">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Current Standard Kraft Store Balance (=)
                </div>
                <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-amber-400">
                  {state.standardKraftSheets.toLocaleString('en-IN')} Sh
                </div>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Date / Ref</th>
                    <th className="px-4 py-2.5">Movement Type</th>
                    <th className="px-4 py-2.5">Roll / Press Details</th>
                    <th className="px-4 py-2.5 text-right">Sheets In (+)</th>
                    <th className="px-4 py-2.5 text-right">Sheets Out (−)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ledgerMetrics.filteredRuns
                    .filter((r) => r.paperKind === 'kraft')
                    .map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-mono">
                          <div className="font-bold text-slate-900">{r.runNo}</div>
                          <div className="text-slate-400">
                            {formatDateShort(r.date)} · {r.shift}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-emerald-700">
                          Kraft Dryer Output → Standard Store
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">
                          {r.rollBatchNo} · {r.rollWeightUsedKg} KG ({r.yieldSheetsPerKg} sh/kg ·{' '}
                          {r.wastageKg} KG waste)
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold text-emerald-700">
                          +{r.outputSheets.toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-slate-400">—</td>
                      </tr>
                    ))}
                  {state.pressBatches
                    .filter((p) => (!filterDate ? true : p.date === filterDate))
                    .map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-mono">
                          <div className="font-bold text-slate-900">{p.pressBatchId}</div>
                          <div className="text-slate-400">{formatDateShort(p.date)}</div>
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-amber-800">
                          Hot Press Auto-BOM Consumption
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">
                          {p.folder} · {p.designCode} · {p.thickness} ({p.sheetsProduced} laminate sh)
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-slate-400">—</td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold text-amber-800">
                          −{p.kraftSheetsUsed.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SUB-LEDGER 2: DESIGN & TISSUE AC ROOM TRACEABILITY */}
        {ledgerTab === 'design_ledger' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Dryer / AC Batch ID</th>
                  <th className="px-4 py-3">Folder &amp; Design Code</th>
                  <th className="px-4 py-3">Prod. Date / Age</th>
                  <th className="px-4 py-3 text-right">Produced by Dryer (+)</th>
                  <th className="px-4 py-3 text-right">Issued to Press (−)</th>
                  <th className="px-5 py-3 text-right">Current AC Balance (=)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ledgerMetrics.filteredAcLedger.map(({ batch, issuedToPress }) => {
                  const age = daysBetween(batch.productionDate);
                  return (
                    <tr key={batch.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono">
                        <div className="font-bold text-slate-900">{batch.batchId}</div>
                        <div className="text-slate-400">Run {batch.sourceRunNo}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">
                          {batch.folder} · <span className="font-mono">{batch.designCode}</span> —{' '}
                          {batch.designName}
                        </div>
                        <div className="text-slate-500">
                          {batch.paperType} · {batch.rackLocation}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div>{formatDateShort(batch.productionDate)}</div>
                        <div
                          className={`font-mono ${
                            age > 15 && batch.availableSheets > 0
                              ? 'font-bold text-amber-700'
                              : 'text-slate-400'
                          }`}
                        >
                          {age} days old
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700">
                        +{batch.initialSheets.toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-amber-700">
                        −{issuedToPress.toLocaleString('en-IN')}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-sm font-bold text-slate-900">
                        {batch.availableSheets.toLocaleString('en-IN')} sh
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* SUB-LEDGER 3: ALL DRYER MACHINE RUNS (ROLL KG, WASTAGE %, YIELD) */}
        {ledgerTab === 'dryer_runs' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Run / Shift</th>
                  <th className="px-4 py-3">Machine &amp; Roll Batch</th>
                  <th className="px-4 py-3 text-right">Roll Used / Left</th>
                  <th className="px-4 py-3 text-right">Resin &amp; Pick-Up</th>
                  <th className="px-4 py-3 text-right">Oven &amp; Speed</th>
                  <th className="px-4 py-3 text-right">Waste / Yield</th>
                  <th className="px-5 py-3 text-right">Output &amp; Routing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ledgerMetrics.filteredRuns.map((run) => (
                  <tr key={run.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-mono">
                      <div className="font-bold text-slate-900">{run.runNo}</div>
                      <div className="text-slate-500">
                        {formatDateShort(run.date)} · {run.shift}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{run.sourceMaterialName}</div>
                      <div className="text-slate-500">
                        {run.line} · Batch <span className="font-mono">{run.rollBatchNo}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      <div className="font-bold text-slate-900">{run.rollWeightUsedKg} KG</div>
                      <div
                        className={
                          run.rollStatusAfterRun === 'Finished'
                            ? 'text-amber-700 font-semibold'
                            : 'text-slate-400'
                        }
                      >
                        {run.rollStatusAfterRun === 'Finished'
                          ? 'Roll Finished'
                          : `${run.rollRemainingKg} KG left`}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      <div>
                        {run.resinUsedKg} KG {run.resinType === 'Phenolic' ? 'PF' : 'MF'}
                      </div>
                      <div className="text-slate-500">{run.resinPickupPercent}% PU</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      <div>{run.ovenTempC}°C</div>
                      <div className="text-slate-500">{run.machineSpeedMpm} m/min</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      <div className="text-rose-700">
                        {run.wastageKg} KG ({run.wastagePercent}%)
                      </div>
                      <div className="font-semibold text-slate-800">
                        {run.yieldSheetsPerKg} sh/KG
                      </div>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="font-mono font-bold text-emerald-700">
                        +{run.outputSheets.toLocaleString('en-IN')} sh
                      </div>
                      <div
                        className={`text-[11px] font-semibold ${
                          run.destination === 'AC Room Inventory'
                            ? 'text-sky-700'
                            : 'text-slate-600'
                        }`}
                      >
                        → {run.destination}
                        {run.acBatchId ? ` (${run.acBatchId})` : ''}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* AC Room to Press Issue Slip Modal */}
      {showIssueModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Issue from AC Room to Press Floor (WIP)
                </h3>
                <p className="text-xs text-slate-500">
                  Deducts Treated Design &amp; Tissue sheets from AC Room and opens Press WIP
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIssueModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleIssueSubmit} className="space-y-4 p-6">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Issue Slip No.</label>
                  <input
                    type="text"
                    required
                    value={issueForm.slipNo}
                    onChange={(e) => setIssueForm({ ...issueForm, slipNo: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Press Batch ID
                  </label>
                  <input
                    type="text"
                    required
                    value={issueForm.pressBatchId}
                    onChange={(e) => setIssueForm({ ...issueForm, pressBatchId: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  AC Room Design Paper Batch
                </label>
                <select
                  value={issueForm.designBatchId}
                  onChange={(e) => setIssueForm({ ...issueForm, designBatchId: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {designBatchesAvail.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.batchId} · {b.folder} · {b.designCode} {b.designName} (Avail:{' '}
                      {b.availableSheets} sh)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  AC Room Tissue / Overlay Batch
                </label>
                <select
                  value={issueForm.tissueBatchId}
                  onChange={(e) => setIssueForm({ ...issueForm, tissueBatchId: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {tissueBatchesAvail.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.batchId} · {b.designName} (Avail: {b.availableSheets} sh)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Design Sheets Issued
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={issueForm.issuedDesignSheets}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setIssueForm({
                        ...issueForm,
                        issuedDesignSheets: val,
                        issuedTissueSheets: val,
                      });
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Tissue Sheets Issued
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={issueForm.issuedTissueSheets}
                    onChange={(e) =>
                      setIssueForm({ ...issueForm, issuedTissueSheets: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-bold"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowIssueModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Issue to Press Floor WIP
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
