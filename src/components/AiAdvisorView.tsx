import { useState } from 'react';
import { RefreshCw, Send, Sparkles } from 'lucide-react';
import { createIssueOrder } from '../lib/stockService';
import type {
  AiParsedOrderResponse,
  AiStockInsightsResponse,
  DispatchRecord,
  IssueOrder,
  ReadyBatch,
  StockItem,
} from '../types/inventory';

interface AiAdvisorViewProps {
  uid: string;
  stockItems: StockItem[];
  issueOrders: IssueOrder[];
  readyBatches: ReadyBatch[];
  dispatches: DispatchRecord[];
  onNotify: (msg: string) => void;
}

export function AiAdvisorView({
  uid,
  stockItems,
  issueOrders,
  readyBatches,
  dispatches,
  onNotify,
}: AiAdvisorViewProps) {
  // 1. Stock & Press Insights
  const [insights, setInsights] = useState<AiStockInsightsResponse | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [insightsError, setInsightsError] = useState<string | null>(null);

  // 2. Quick Dealer Text -> Issue Order Parser
  const [orderText, setOrderText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [parsedOrder, setParsedOrder] = useState<AiParsedOrderResponse | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [creatingOrder, setCreatingOrder] = useState(false);

  // 3. Warehouse AI Q&A
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [chatHistory, setChatHistory] = useState<{ q: string; a: string }[]>([]);
  const [chatError, setChatError] = useState<string | null>(null);

  const runWarehouseAnalysis = async () => {
    setAnalyzing(true);
    setInsightsError(null);
    try {
      const resp = await fetch('/api/ai/stock-insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stockItems: stockItems.map((s) => ({
            designCode: s.designCode,
            designName: s.designName,
            finish: s.finish,
            thickness: s.thickness,
            mfgDate: s.mfgDate,
            loadNo: s.loadNo,
            rackLocation: s.rackLocation,
            availableSheets: s.availableSheets,
            readySheets: s.readySheets,
            dispatchedSheets: s.dispatchedSheets,
            reorderLevel: s.reorderLevel,
            status: s.status,
          })),
          issueOrders: issueOrders.map((o) => ({
            orderNo: o.orderNo,
            partyName: o.partyName,
            priority: o.priority,
            status: o.status,
            dueDate: o.dueDate,
            items: o.items,
            totalRequestedSheets: o.totalRequestedSheets,
          })),
          readyBatches: readyBatches.map((r) => ({
            designCode: r.designCode,
            loadNo: r.loadNo,
            quantity: r.quantity,
            stagingBay: r.stagingBay,
            status: r.status,
          })),
          dispatches: dispatches.slice(0, 20).map((d) => ({
            challanNo: d.challanNo,
            designCode: d.designCode,
            loadNo: d.loadNo,
            quantity: d.quantity,
            partyName: d.partyName,
          })),
        }),
      });
      const data = (await resp.json()) as AiStockInsightsResponse & { error?: string };
      if (!resp.ok) throw new Error(data.error || 'Failed to analyze warehouse stock.');
      setInsights(data);
    } catch (err) {
      setInsightsError(err instanceof Error ? err.message : 'Analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleParseOrderText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderText.trim()) return;
    setParsing(true);
    setParseError(null);
    setParsedOrder(null);
    try {
      const resp = await fetch('/api/ai/parse-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderText,
          catalog: stockItems.map((s) => ({
            id: s.id,
            designCode: s.designCode,
            designName: s.designName,
            finish: s.finish,
            thickness: s.thickness,
            loadNo: s.loadNo,
            barcode: s.barcode,
            availableSheets: s.availableSheets,
          })),
        }),
      });
      const data = (await resp.json()) as AiParsedOrderResponse & { error?: string };
      if (!resp.ok) throw new Error(data.error || 'Order parsing failed.');
      setParsedOrder(data);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Order parsing failed.');
    } finally {
      setParsing(false);
    }
  };

  const handleSaveParsedOrder = async () => {
    if (!parsedOrder || parsedOrder.items.length === 0) return;
    setCreatingOrder(true);
    try {
      const ordNo = `ORD-${Date.now().toString().slice(-5)}`;
      await createIssueOrder(uid, {
        orderNo: ordNo,
        partyName: parsedOrder.partyName || 'Walk-in Dealer',
        city: parsedOrder.city,
        priority: parsedOrder.priority || 'normal',
        notes: parsedOrder.notes,
        items: parsedOrder.items.map((it) => ({
          designCode: it.designCode,
          designName: it.designName || it.designCode,
          finish: it.finish || 'Suede (SF)',
          thickness: it.thickness || '1.0mm',
          requestedQty: Math.max(1, it.requestedQty),
          stockItemId: it.matchedStockItemId || undefined,
          loadNo: it.matchedLoadNo || undefined,
          barcode: it.matchedBarcode || undefined,
        })),
      });
      onNotify(`Created Issue Order ${ordNo} for ${parsedOrder.partyName}.`);
      setParsedOrder(null);
      setOrderText('');
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Failed to save Issue Order.');
    } finally {
      setCreatingOrder(false);
    }
  };

  const handleAskCopilot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    const currentQ = question.trim();
    setAsking(true);
    setChatError(null);
    try {
      const resp = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: currentQ,
          context: {
            stockItems: stockItems.slice(0, 50).map((s) => ({
              designCode: s.designCode,
              designName: s.designName,
              finish: s.finish,
              thickness: s.thickness,
              mfgDate: s.mfgDate,
              loadNo: s.loadNo,
              rack: s.rackLocation,
              available: s.availableSheets,
              ready: s.readySheets,
              status: s.status,
            })),
            openOrders: issueOrders
              .filter((o) => o.status === 'pending' || o.status === 'ready')
              .slice(0, 20),
            readyBatches: readyBatches.filter((r) => r.status === 'ready').slice(0, 20),
          },
        }),
      });
      const data = (await resp.json()) as { answer?: string; error?: string };
      if (!resp.ok) throw new Error(data.error || 'AI request failed.');
      setChatHistory((prev) => [{ q: currentQ, a: data.answer || '' }, ...prev]);
      setQuestion('');
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'AI assistant error.');
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Section 1: AI Stock & Press Run Planner */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              AI Press Schedule &amp; Stock Advisor
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Analyzes live rack stock, Sheet Mfg Dates (FIFO aging), pending Issue Orders, and
              dispatch velocity
            </p>
          </div>
          <button
            type="button"
            disabled={analyzing || stockItems.length === 0}
            onClick={() => void runWarehouseAnalysis()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            {analyzing ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            {analyzing ? 'Analyzing Live Stock...' : 'Run Warehouse Analysis'}
          </button>
        </div>

        <div className="p-6">
          {insightsError && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 mb-4">
              {insightsError}
            </div>
          )}

          {!insights ? (
            <div className="py-6 text-center text-xs text-slate-500">
              {stockItems.length === 0
                ? 'Add laminate stock loads first to run AI production and FIFO aging analysis.'
                : 'Click "Run Warehouse Analysis" to generate press batch recommendations, aging load FIFO alerts, and order shortage warnings.'}
            </div>
          ) : (
            <div className="space-y-6">
              <div className="text-sm text-slate-800 leading-relaxed pb-4 border-b border-slate-200">
                {insights.executiveSummary}
              </div>

              <div className="grid lg:grid-cols-3 gap-6">
                <div>
                  <h3 className="text-xs font-semibold text-slate-900 mb-3">
                    Priority Press Recommendations
                  </h3>
                  {insights.pressRecommendations.length === 0 ? (
                    <p className="text-xs text-slate-500">No urgent press runs flagged.</p>
                  ) : (
                    <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                      {insights.pressRecommendations.map((rec, i) => (
                        <div key={i} className="p-3.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900">
                              {rec.designCode} · {rec.thickness}
                            </span>
                            <span className="font-mono font-semibold text-blue-700 tabular-nums">
                              +{rec.suggestedSheets} sh
                            </span>
                          </div>
                          <div className="text-slate-500 mt-0.5">
                            {rec.designName} · {rec.finish} ·{' '}
                            <span
                              className={
                                rec.urgency === 'high'
                                  ? 'text-red-700 font-medium'
                                  : rec.urgency === 'medium'
                                    ? 'text-amber-700 font-medium'
                                    : 'text-slate-600'
                              }
                            >
                              {rec.urgency} priority
                            </span>
                          </div>
                          <p className="text-slate-600 mt-1.5 leading-relaxed">{rec.reason}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-slate-900 mb-3">
                    Aging Loads (FIFO Priority)
                  </h3>
                  {insights.agingLoadAlerts.length === 0 ? (
                    <p className="text-xs text-slate-500">No aging press loads detected.</p>
                  ) : (
                    <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                      {insights.agingLoadAlerts.map((alert, i) => (
                        <div key={i} className="p-3.5 text-xs">
                          <div className="flex items-center justify-between font-mono">
                            <span className="font-semibold text-slate-900">{alert.loadNo}</span>
                            <span className="text-slate-600 tabular-nums">
                              {alert.availableSheets} sh
                            </span>
                          </div>
                          <div className="text-slate-500 mt-0.5">
                            {alert.designCode} · Mfg {alert.mfgDate}
                          </div>
                          <p className="text-slate-600 mt-1.5 leading-relaxed">{alert.action}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-slate-900 mb-3">
                    Order Fulfillment Risks
                  </h3>
                  {insights.fulfillmentRisks.length === 0 ? (
                    <p className="text-xs text-slate-500">All open orders can be fulfilled.</p>
                  ) : (
                    <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                      {insights.fulfillmentRisks.map((risk, i) => (
                        <div key={i} className="p-3.5 text-xs">
                          <div className="font-semibold text-slate-900">
                            {risk.orderNo} — {risk.partyName}
                          </div>
                          <p className="text-red-700 mt-1">{risk.issue}</p>
                          <p className="text-slate-600 mt-1">{risk.recommendation}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Bottom Split: AI Dealer Order Parser + AI Warehouse Q&A */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              AI WhatsApp / Dealer Order Converter
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Paste any English or Hinglish dealer order message to extract SKUs and save directly
              to Issue Orders.
            </p>
          </div>

          <form onSubmit={handleParseOrderText} className="space-y-3">
            <textarea
              rows={3}
              value={orderText}
              onChange={(e) => setOrderText(e.target.value)}
              placeholder="Example: Navrang Laminates Ahmedabad ke liye 35 sheet 1042 SF 1mm aur 20 sheet 5090 WG urgent dispatch karna hai"
              className="w-full p-3 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
            />
            <button
              type="submit"
              disabled={parsing || !orderText.trim()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {parsing ? 'Extracting Order...' : 'Parse Order Message'}
            </button>
          </form>

          {parseError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {parseError}
            </div>
          )}

          {parsedOrder && (
            <div className="border-t border-slate-200 pt-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <div>
                  <span className="font-semibold text-slate-900">{parsedOrder.partyName}</span>
                  {parsedOrder.city ? ` · ${parsedOrder.city}` : ''} ·{' '}
                  <span className="capitalize">{parsedOrder.priority} priority</span>
                </div>
                <button
                  type="button"
                  disabled={creatingOrder}
                  onClick={() => void handleSaveParsedOrder()}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                >
                  {creatingOrder ? 'Saving...' : 'Create Issue Order'}
                </button>
              </div>
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg text-xs">
                {parsedOrder.items.map((it, idx) => (
                  <div key={idx} className="px-3 py-2 flex items-center justify-between">
                    <div>
                      <span className="font-semibold text-slate-900">{it.designCode}</span>{' '}
                      <span className="text-slate-500">
                        {it.finish} · {it.thickness}
                        {it.matchedLoadNo ? ` · Load ${it.matchedLoadNo}` : ''}
                      </span>
                    </div>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {it.requestedQty} sh
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Warehouse AI Assistant</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Ask about live racks, oldest press load dates, or ready material in English or
              Hinglish.
            </p>
          </div>

          <form onSubmit={handleAskCopilot} className="flex gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="e.g. Which press load is oldest and ready for FIFO dispatch?"
              className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
            />
            <button
              type="submit"
              disabled={asking || !question.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              {asking ? 'Thinking...' : 'Ask'}
            </button>
          </form>

          {chatError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {chatError}
            </div>
          )}

          <div className="space-y-3 max-h-72 overflow-y-auto">
            {chatHistory.length === 0 ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {[
                  'Which designs are below reorder level?',
                  'Oldest press load kaunsa hai?',
                  'How many sheets are ready for dispatch?',
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setQuestion(sample)}
                    className="px-2.5 py-1.5 text-xs text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            ) : (
              chatHistory.map((item, idx) => (
                <div key={idx} className="border-t border-slate-200 pt-3 space-y-1.5 text-xs">
                  <div className="font-semibold text-slate-900">Q: {item.q}</div>
                  <div className="text-slate-700 whitespace-pre-line leading-relaxed">{item.a}</div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
