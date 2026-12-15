import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const AI_MODEL = 'gemini-4-hydrogen';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured. Please check Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // 1. AI Warehouse Stock & Production Advisor
  app.post('/api/ai/stock-insights', async (req, res) => {
    try {
      const { stockItems, issueOrders, readyBatches, dispatches } = req.body ?? {};
      if (!Array.isArray(stockItems)) {
        res.status(400).json({ error: 'stockItems array is required.' });
        return;
      }

      const ai = getGeminiClient();
      const todayStr = new Date().toISOString().slice(0, 10);

      const snapshot = {
        today: todayStr,
        stockItems: stockItems.slice(0, 60),
        pendingOrders: Array.isArray(issueOrders)
          ? issueOrders.filter((o: { status?: string }) => o.status === 'pending' || o.status === 'ready').slice(0, 30)
          : [],
        readyBatches: Array.isArray(readyBatches)
          ? readyBatches.filter((r: { status?: string }) => r.status === 'ready').slice(0, 30)
          : [],
        recentDispatches: Array.isArray(dispatches) ? dispatches.slice(0, 30) : [],
      };

      const response = await ai.models.generateContent({
        model: AI_MODEL,
        contents: `Analyze this mica laminate warehouse live state and generate practical production, rack aging, and order fulfillment recommendations:\n\n${JSON.stringify(snapshot)}`,
        config: {
          systemInstruction:
            'You are a senior Mica / HPL Laminate Factory & Warehouse Operations Advisor. Analyze real stock quantities, press manufacturing dates (mfgDate), load numbers (loadNo), pending dealer issue orders, ready material batches, and dispatch velocity. Be concise, specific, and reference exact design codes, load numbers, and quantities from the provided data. Never invent SKUs not present in the data.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              executiveSummary: {
                type: Type.STRING,
                description: '2-3 sentence plain-language summary of current warehouse health and top priority action.',
              },
              pressRecommendations: {
                type: Type.ARRAY,
                description: 'Up to 5 priority laminate designs to press or restock next.',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    designCode: { type: Type.STRING },
                    designName: { type: Type.STRING },
                    finish: { type: Type.STRING },
                    thickness: { type: Type.STRING },
                    suggestedSheets: { type: Type.INTEGER },
                    urgency: { type: Type.STRING, enum: ['high', 'medium', 'low'] },
                    reason: { type: Type.STRING },
                  },
                  required: ['designCode', 'designName', 'finish', 'thickness', 'suggestedSheets', 'urgency', 'reason'],
                },
              },
              agingLoadAlerts: {
                type: Type.ARRAY,
                description: 'Up to 4 older press loads (by mfgDate) still holding available sheets that should be prioritized FIFO.',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    loadNo: { type: Type.STRING },
                    designCode: { type: Type.STRING },
                    mfgDate: { type: Type.STRING },
                    availableSheets: { type: Type.INTEGER },
                    action: { type: Type.STRING },
                  },
                  required: ['loadNo', 'designCode', 'mfgDate', 'availableSheets', 'action'],
                },
              },
              fulfillmentRisks: {
                type: Type.ARRAY,
                description: 'Up to 4 pending issue orders facing low stock or shortage risks.',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    orderNo: { type: Type.STRING },
                    partyName: { type: Type.STRING },
                    issue: { type: Type.STRING },
                    recommendation: { type: Type.STRING },
                  },
                  required: ['orderNo', 'partyName', 'issue', 'recommendation'],
                },
              },
            },
            required: ['executiveSummary', 'pressRecommendations', 'agingLoadAlerts', 'fulfillmentRisks'],
          },
        },
      });

      const raw = (response.text ?? '{}').trim();
      const parsed = JSON.parse(raw);
      res.json(parsed);
    } catch (err) {
      console.error('AI stock-insights error:', err);
      res.status(500).json({ error: getErrorMessage(err) });
    }
  });

  // 2. AI Quick Order Parser (English / Hinglish dealer message -> structured Issue Order)
  app.post('/api/ai/parse-order', async (req, res) => {
    try {
      const { orderText, catalog } = req.body ?? {};
      if (typeof orderText !== 'string' || orderText.trim().length < 3) {
        res.status(400).json({ error: 'Please enter an order message to parse.' });
        return;
      }

      const ai = getGeminiClient();
      const compactCatalog = Array.isArray(catalog) ? catalog.slice(0, 80) : [];

      const response = await ai.models.generateContent({
        model: AI_MODEL,
        contents: `Warehouse Stock Catalog:\n${JSON.stringify(compactCatalog)}\n\nDealer Order Message:\n${orderText.trim()}`,
        config: {
          systemInstruction:
            'You extract structured mica laminate dealer issue orders from plain English or Hinglish WhatsApp/phone messages (e.g., "Patel Plywood Rajkot 50 sheet 1042 SF 1mm urgent"). Match each requested laminate item to the closest matching stock item in the provided catalog when possible (filling matchedStockItemId, matchedLoadNo, barcode, finish, thickness). If no exact catalog match exists, still extract the designCode, finish, thickness, and requestedQty cleanly and set matchedStockItemId to empty string.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              partyName: { type: Type.STRING, description: 'Dealer or customer name. Default to "Walk-in Dealer" if missing.' },
              city: { type: Type.STRING, description: 'City or transport destination if mentioned, else empty string.' },
              priority: { type: Type.STRING, enum: ['normal', 'urgent'] },
              notes: { type: Type.STRING, description: 'Any special packing, transport, or shade instructions.' },
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    designCode: { type: Type.STRING },
                    designName: { type: Type.STRING },
                    finish: { type: Type.STRING },
                    thickness: { type: Type.STRING },
                    requestedQty: { type: Type.INTEGER },
                    matchedStockItemId: { type: Type.STRING },
                    matchedLoadNo: { type: Type.STRING },
                    matchedBarcode: { type: Type.STRING },
                  },
                  required: ['designCode', 'designName', 'finish', 'thickness', 'requestedQty'],
                },
              },
            },
            required: ['partyName', 'city', 'priority', 'notes', 'items'],
          },
        },
      });

      const raw = (response.text ?? '{}').trim();
      const parsed = JSON.parse(raw);
      res.json(parsed);
    } catch (err) {
      console.error('AI parse-order error:', err);
      res.status(500).json({ error: getErrorMessage(err) });
    }
  });

  // 3. AI Warehouse Copilot Q&A
  app.post('/api/ai/assistant', async (req, res) => {
    try {
      const { question, context } = req.body ?? {};
      if (typeof question !== 'string' || question.trim().length < 2) {
        res.status(400).json({ error: 'Question is required.' });
        return;
      }

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: AI_MODEL,
        contents: `Live Warehouse Data:\n${JSON.stringify(context ?? {})}\n\nStaff Question: ${question.trim()}`,
        config: {
          systemInstruction:
            'You are LamiTrack AI, a helpful warehouse assistant for a mica laminate factory. Answer questions clearly and concisely in the same language style as the user (English or simple Hinglish). Always cite exact Design Codes, Load Nos, Sheet Mfg Dates (Sheet Banne Ki Date), Rack Locations, and sheet quantities from the live warehouse data provided. Keep answers direct and scannable (under 180 words).',
        },
      });

      res.json({ answer: (response.text ?? '').trim() });
    } catch (err) {
      console.error('AI assistant error:', err);
      res.status(500).json({ error: getErrorMessage(err) });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });

    // When HMR is disabled in middlewareMode, serve a clean /@vite/client stub
    // so CSS injection works normally without opening a doomed WebSocket connection.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  if (typeof document === 'undefined') return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (typeof document === 'undefined') return;
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay {}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LamiTrack server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
