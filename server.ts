import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

import {
  buildTallyVoucherXml,
  verifyTallyXmlResponse,
  type TallyVoucherPayload,
} from './tally-connector/somya-tally-bridge.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const LIVE_APP_URL = (process.env.APP_URL || 'https://erp.somyatouchlaminate.com').replace(/\/+$/, '');
const AI_MODEL = 'gemini-4-hydrogen';

function loadFirebaseProjectId(): string {
  try {
    const raw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    return parsed.projectId || process.env.FIREBASE_PROJECT_ID || '';
  } catch {
    return process.env.FIREBASE_PROJECT_ID || '';
  }
}

const FIREBASE_PROJECT_ID = loadFirebaseProjectId();
const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts && cachedCerts.expiresAt > now) {
    return cachedCerts.certs;
  }
  const resp = await fetch(FIREBASE_CERTS_URL);
  if (!resp.ok) {
    throw new Error(`Failed to fetch Firebase public keys (${resp.status})`);
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = { certs, expiresAt: now + Math.max(60, maxAgeSec) * 1000 };
  return certs;
}

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  signInProvider: string;
}

interface AuthenticatedRequest extends Request {
  firebaseUser?: VerifiedFirebaseUser;
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseUser> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Firebase ID token.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token signing algorithm.');
  }

  const certs = await getFirebasePublicCerts();
  const cert = certs[header.kid];
  if (!cert) {
    throw new Error('Unknown Firebase token key ID.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signature = Buffer.from(sigB64, 'base64url');
  if (!verifier.verify(cert, signature)) {
    throw new Error('Invalid Firebase ID token signature.');
  }

  const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    firebase?: { sign_in_provider?: string };
  };

  const nowSec = Math.floor(Date.now() / 1000);
  if (FIREBASE_PROJECT_ID) {
    if (payload.aud !== FIREBASE_PROJECT_ID) {
      throw new Error('Firebase token audience mismatch.');
    }
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
      throw new Error('Firebase token issuer mismatch.');
    }
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Firebase token missing subject.');
  }
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error('Firebase ID token has expired. Please sign in again.');
  }
  if (payload.iat && payload.iat > nowSec + 300) {
    throw new Error('Firebase ID token issued-at time is invalid.');
  }

  const signInProvider = payload.firebase?.sign_in_provider || 'password';
  if (signInProvider === 'anonymous') {
    throw new Error('Anonymous access is not permitted.');
  }

  // Email/Password users manually managed in Firebase Console get full access (no email_verified gate)
  return {
    uid: payload.sub,
    email: payload.email || '',
    signInProvider,
  };
}

async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in with Email & Password.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing Firebase ID token.' });
    return;
  }
  try {
    req.firebaseUser = await verifyFirebaseIdToken(token);
    next();
  } catch (err) {
    res.status(401).json({ error: getErrorMessage(err) });
  }
}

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
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  const allowedOrigins = new Set([
    LIVE_APP_URL,
    'https://erp.somyatouchlaminate.com',
    'http://localhost:3000',
  ]);

  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    }
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      erp: 'SOMYA TOUCH ERP',
      company: 'Somya Touch Laminate Pvt. Ltd.',
      location: 'Morbi, Gujarat, India',
      liveUrl: LIVE_APP_URL,
      timestamp: new Date().toISOString(),
    });
  });

  // SOMYA TOUCH ERP — TallyPrime XML Voucher Generator (validates & escapes XML safely)
  app.post('/api/tally/build-xml', requireFirebaseAuth, (req, res) => {
    try {
      const body = req.body as Partial<TallyVoucherPayload>;
      const allowedTypes = ['Sales', 'Purchase', 'Receipt', 'Payment', 'Credit Note', 'Debit Note'];
      if (!body.voucherType || !allowedTypes.includes(body.voucherType)) {
        res.status(400).json({ error: 'Valid Tally voucherType is required.' });
        return;
      }
      if (!body.voucherNo || !body.partyLedgerName || !body.counterLedgerName) {
        res.status(400).json({ error: 'voucherNo, partyLedgerName, and counterLedgerName are required.' });
        return;
      }
      const amount = Number(body.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        res.status(400).json({ error: 'Amount must be a positive number.' });
        return;
      }
      const dateYyyymmdd =
        typeof body.dateYyyymmdd === 'string' && /^\d{8}$/.test(body.dateYyyymmdd)
          ? body.dateYyyymmdd
          : new Date().toISOString().slice(0, 10).replace(/-/g, '');

      const xml = buildTallyVoucherXml({
        idempotencyKey: String(body.idempotencyKey || `ST-${body.voucherNo}`),
        voucherType: body.voucherType as TallyVoucherPayload['voucherType'],
        voucherNo: String(body.voucherNo),
        dateYyyymmdd,
        partyLedgerName: String(body.partyLedgerName),
        counterLedgerName: String(body.counterLedgerName),
        amount,
        gstAmount: Number(body.gstAmount || 0),
        cgstLedger: body.cgstLedger ? String(body.cgstLedger) : undefined,
        sgstLedger: body.sgstLedger ? String(body.sgstLedger) : undefined,
        narration: String(body.narration || `Somya Touch ERP Voucher ${body.voucherNo}`),
        companyName: body.companyName ? String(body.companyName) : 'Somya Touch Laminate Pvt. Ltd.',
      });

      res.json({ ok: true, xml, voucherNo: body.voucherNo, idempotencyKey: body.idempotencyKey });
    } catch (err) {
      res.status(500).json({ error: getErrorMessage(err) });
    }
  });

  // SOMYA TOUCH ERP — Strict TallyPrime XML Response Verifier
  app.post('/api/tally/verify-response', requireFirebaseAuth, (req, res) => {
    try {
      const { responseXml } = req.body ?? {};
      if (typeof responseXml !== 'string' || responseXml.trim().length < 5) {
        res.status(400).json({ error: 'Raw TallyPrime XML response string is required.' });
        return;
      }
      const verification = verifyTallyXmlResponse(responseXml);
      res.json({ ok: true, ...verification });
    } catch (err) {
      res.status(500).json({ error: getErrorMessage(err) });
    }
  });

  // ERP Metadata Endpoint
  app.get('/api/erp/info', (_req, res) => {
    res.json({
      name: 'SOMYA TOUCH ERP',
      company: 'Somya Touch Laminate Pvt. Ltd.',
      location: 'Morbi, Gujarat, India',
      liveUrl: LIVE_APP_URL,
      defaultLanguage: 'hi',
      qrLabelDimensionsMm: { width: 50, height: 25 },
      productionStepsCount: 13,
      dispatchStagesCount: 9,
      rolesCount: 12,
      godownsCount: 4,
      prismaTablesCount: 30,
    });
  });

  // 1. AI Warehouse Stock & Production Advisor
  app.post('/api/ai/stock-insights', requireFirebaseAuth, async (req, res) => {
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
  app.post('/api/ai/parse-order', requireFirebaseAuth, async (req, res) => {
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
  app.post('/api/ai/assistant', requireFirebaseAuth, async (req, res) => {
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
    console.log(`SOMYA TOUCH ERP server running on http://0.0.0.0:${PORT} (Live URL: ${LIVE_APP_URL})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
