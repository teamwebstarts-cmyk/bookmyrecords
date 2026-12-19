
// Global crash prevention for dev/production server stability
process.on('uncaughtException', (err) => {
  console.error('[BookMyRecords Server] Handled Uncaught Exception:', err.message || err);
});
process.on('unhandledRejection', (reason) => {
  console.error('[BookMyRecords Server] Handled Unhandled Rejection:', reason && reason.message ? reason.message : reason);
});

/**
 * BookMyRecords Production & Development API Server
 * Render-ready server providing:
 *   - POST /api/checkup/analyze
 *   - GET  /api/checkup/health
 *   - POST /api/checkup/submit
 *   - POST /api/checkup/booking
 *   - POST /api/checkup/booking-webhook
 *   - GET  /api/checkup/report/:id/pdf
 *   - GET  /api/checkup/report/:id/status
 *   - POST /api/admin/login
 *   - GET  /api/admin/leads
 */

'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const analyzeHandler = require('./api/checkup/analyze');
const healthHandler = require('./api/checkup/health');
const submitHandler = require('./api/checkup/submit');
const booking = require('./api/checkup/booking');
const storage = require('./api/checkup/storage');
const aiConfigStore = require('./api/checkup/ai-config');
const aiClient = require('./api/checkup/ai');

// Dependency-free .env loader
function loadEnvFile() {
  try {
    const content = fs.readFileSync(path.join(__dirname, '.env'), 'utf8');
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq < 1) continue;
      const key = trimmed.slice(0, eq).trim();
      const value = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      if (key && process.env[key] === undefined) process.env[key] = value;
    }
  } catch (_) { /* no .env file — environment variables only */ }
}
loadEnvFile();

const PORT = parseInt(process.env.PORT || '8765', 10);
const PUBLIC_DIR = __dirname;

const DASHBOARD_PORT = parseInt(process.env.DASHBOARD_PORT || '3100', 10);
const DASHBOARD_DIR = path.join(__dirname, 'dashboard');
const DASHBOARD_NEXT_BIN = path.join(DASHBOARD_DIR, 'node_modules', 'next', 'dist', 'bin', 'next');

// Public page markup lives in pages/ so the repo root stays readable. The home
// page and the static assets stay at the root because they are served from "/".
const PAGES_DIR = 'pages';

/**
 * Maps a request pathname to a file path relative to PUBLIC_DIR.
 *
 *   /               -> index.html
 *   /about          -> pages/about.html
 *   /assets/js/x.js -> assets/js/x.js
 *   /about.html     -> pages/about.html  (the caller redirects the .html form away first)
 */
function resolvePublicPath(pathname) {
  const trimmed = pathname.replace(/^\/+/, '');

  if (!trimmed) {
    return 'index.html';
  }

  // Serve the file exactly when the request already carries an extension,
  // except for .html, which belongs to the pages folder.
  const extension = path.extname(trimmed);
  if (extension && extension !== '.html') {
    return trimmed;
  }

  if (extension === '.html') {
    return path.posix.join(PAGES_DIR, trimmed);
  }

  return path.posix.join(PAGES_DIR, `${trimmed}.html`);
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.eot': 'application/vnd.ms-fontobject',
  '.pdf': 'application/pdf',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.csv': 'text/csv; charset=utf-8'
};

function wrapResponse(res) {
  if (!res.status) {
    res.status = function (code) {
      this.statusCode = code;
      return this;
    };
  }
  if (!res.json) {
    res.json = function (obj) {
      this.setHeader('Content-Type', 'application/json; charset=utf-8');
      this.end(JSON.stringify(obj));
      return this;
    };
  }
  return res;
}

async function readRequestBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch (_) {
    return { raw };
  }
}

const server = http.createServer(async (req, res) => {
  wrapResponse(res);

  // Enable Full CORS for Vercel Frontend and Client Deployments
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PATCH, PUT');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-admin-token, x-cal-signature');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url, 'http://localhost');
  const pathname = parsedUrl.pathname;

  // 0. Public BookMyRecords chatbot API (same Node server; public-mode only)
  if (pathname === '/api/chat/message') {
    try {
      const chat = require('./api/chat');
      await chat.handleChat(req, res);
    } catch (err) {
      console.error('[Chatbot] route error:', err.name || 'Error');
      if (!res.writableEnded) res.status(500).json({ error: 'Chat service unavailable. Please try again.' });
    }
    return;
  }

  if (pathname === '/api/chat/session/clear') {
    try {
      const chat = require('./api/chat');
      await chat.clearSessionHandler(req, res);
    } catch (err) {
      if (!res.writableEnded) res.status(500).json({ error: 'Unable to clear chat memory.' });
    }
    return;
  }

  if (pathname === '/api/chat/transcribe') {
    try {
      const { handleTranscribe } = require('./api/chat/transcribe');
      await handleTranscribe(req, res);
    } catch (err) {
      console.error('[Chatbot] transcribe route error:', err.name || 'Error');
      if (!res.writableEnded) res.status(500).json({ error: 'Voice service unavailable. Please type your message.' });
    }
    return;
  }

  // 1. Core Checkup Endpoints
  if (pathname === '/api/checkup/analyze') {
    try {
      await analyzeHandler(req, res);
    } catch (err) {
      console.error('API Error /api/checkup/analyze:', err);
      if (!res.writableEnded) {
        res.status(500).json({ error: 'Internal Server Error', message: err.message });
      }
    }
    return;
  }

  if (pathname === '/api/checkup/health') {
    try {
      await healthHandler(req, res);
    } catch (err) {
      console.error('API Error /api/checkup/health:', err);
      if (!res.writableEnded) {
        res.status(500).json({ error: 'Internal Server Error', message: err.message });
      }
    }
    return;
  }

  if (pathname === '/api/checkup/submit') {
    try { await submitHandler(req, res); }
    catch (err) { console.error('API Error /api/checkup/submit:', err); if (!res.writableEnded) res.status(500).json({ error: 'Internal Server Error', message: err.message }); }
    return;
  }

  if (pathname === '/api/checkup/booking') {
    try { await booking.clientHandler(req, res); }
    catch (err) { console.error('API Error /api/checkup/booking:', err); if (!res.writableEnded) res.status(500).json({ error: 'Internal Server Error', message: err.message }); }
    return;
  }

  if (pathname === '/api/checkup/booking-webhook') {
    try { await booking.webhookHandler(req, res); }
    catch (err) { console.error('API Error /api/checkup/booking-webhook:', err); if (!res.writableEnded) res.status(500).json({ error: 'Internal Server Error', message: err.message }); }
    return;
  }

  // 2. Report PDF Serving
  const reportPdfMatch = pathname.match(/^\/api\/checkup\/report\/([A-Za-z0-9_-]+)\/pdf$/);
  if (reportPdfMatch) {
    try {
      const buffer = await storage.getPdfBuffer(reportPdfMatch[1]);
      if (!buffer) { res.statusCode = 404; res.end('PDF not found'); return; }
      res.writeHead(200, { 
        'Content-Type': 'application/pdf', 
        'Content-Length': buffer.length,
        'Content-Disposition': `inline; filename="${reportPdfMatch[1]}.pdf"`
      });
      res.end(buffer);
    } catch (err) {
      console.error('Error fetching PDF:', err.message);
      if (!res.writableEnded) { res.statusCode = 500; res.end('Error retrieving PDF'); }
    }
    return;
  }

  // Safe status endpoint used by the browser poller
  const statusMatch = pathname.match(/^\/api\/checkup\/report\/([A-Za-z0-9_-]+)\/status$/);
  if (statusMatch) {
    try {
      const record = await storage.getRecord(statusMatch[1]);
      if (!record) { res.status(404).json({ error: 'Not Found' }); return; }
      res.status(200).json({
        status: record.status,
        pdfAvailable: !!(record.pdf && record.pdf.stored),
        pdfUrl: record.pdf && record.pdf.stored ? (record.pdf.url || `/api/checkup/report/${statusMatch[1]}/pdf`) : null
      });
    } catch (err) {
      console.error('Error fetching report status:', err.message);
      if (!res.writableEnded) res.status(500).json({ error: 'Internal Server Error' });
    }
    return;
  }

  // 3. Admin Authentication & Dashboard Endpoints
  const adminPassword = process.env.ADMIN_PASSWORD || process.env.ADMIN_TOKEN || 'admin123';

  if (pathname === '/api/admin/login' && req.method === 'POST') {
    try {
      const body = await readRequestBody(req);
      const password = String(body.password || '').trim();
      if (password === adminPassword) {
        res.status(200).json({ ok: true, token: adminPassword });
      } else {
        res.status(401).json({ ok: false, error: 'Invalid password' });
      }
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
    return;
  }

  if (pathname === '/api/admin/leads') {
    const provided = String(req.headers['x-admin-token'] || req.headers['authorization'] || '').replace(/^Bearer\s+/i, '');
    if (provided !== adminPassword) {
      res.status(401).json({ error: 'Unauthorized', message: 'Valid admin token or password required.' });
      return;
    }
    try {
      const records = await storage.listRecords();
      res.status(200).json({ ok: true, count: records.length, leads: records });
    } catch (err) {
      console.error('Error fetching admin leads:', err);
      res.status(500).json({ error: 'Failed to load leads', message: err.message });
    }
    return;
  }

  // Server-side AI Report Configuration & Prompt Studio
  if (pathname === '/api/admin/ai-config') {
    const provided = String(req.headers['x-admin-token'] || req.headers['authorization'] || '').replace(/^Bearer\s+/i, '');
    if (provided !== adminPassword) {
      res.status(401).json({ error: 'Unauthorized', message: 'Valid admin token or password required.' });
      return;
    }
    if (req.method === 'GET') {
      res.status(200).json({ ok: true, config: aiConfigStore.getPublicConfig() });
      return;
    }
    if (req.method === 'PUT' || req.method === 'POST') {
      try {
        const body = await readRequestBody(req);
        const updated = aiConfigStore.saveConfig(body);
        res.status(200).json({ ok: true, config: updated });
      } catch (err) {
        res.status(500).json({ error: 'Failed to save AI config', message: err.message });
      }
      return;
    }
  }

  // Test AI Report Generation directly from Admin Panel
  if (pathname === '/api/admin/ai-config/test' && req.method === 'POST') {
    const provided = String(req.headers['x-admin-token'] || req.headers['authorization'] || '').replace(/^Bearer\s+/i, '');
    if (provided !== adminPassword) {
      res.status(401).json({ error: 'Unauthorized', message: 'Valid admin token or password required.' });
      return;
    }
    const startedAt = Date.now();
    try {
      const body = await readRequestBody(req);
      const sample = {
        company_name: body.company_name || 'Shreeji Precision Components Pvt Ltd',
        industry: body.industry || 'Manufacturing & Engineering',
        turnover_band: body.turnover_band || '₹5 Cr – ₹25 Cr',
        gst_filing: body.gst_filing || 'Occasionally delayed',
        bookkeeping: body.bookkeeping || 'Quarterly in Tally, un-reconciled',
        cash_flow: body.cash_flow || 'Tight receivables (75+ days)',
        notes: body.notes || 'Seeking bank CC limit expansion and cleaner MIS reporting.',
      };

      const cfg = aiClient.getAiConfig();
      const publicCfg = aiConfigStore.getPublicConfig();

      if (cfg.enabled) {
        const userPrompt = `Generate a ${publicCfg.reportStyle} Indian business health diagnostic JSON report for:\n${JSON.stringify(sample, null, 2)}\nReturn JSON with: overall_score (0-100), category_scores ({financial_health, compliance_readiness, operational_efficiency, growth_readiness}), executive_summary, key_findings (string[]), top_risks (string[]), recommendations ([{title, description, priority}]).`;
        const aiResult = await aiClient.callAiJson({ user: userPrompt, timeoutMs: 60000 });
        res.status(200).json({
          ok: true,
          mode: 'live_ai',
          provider: cfg.provider,
          model: cfg.model,
          reportStyle: publicCfg.reportStyle,
          durationMs: Date.now() - startedAt,
          input: sample,
          report: aiResult,
        });
        return;
      }

      // Structured preview when Mock Mode is active or no live API key is configured yet
      const mockReport = {
        overall_score: 64,
        category_scores: {
          financial_health: 58,
          compliance_readiness: 62,
          operational_efficiency: 68,
          growth_readiness: 70,
        },
        executive_summary: `[${publicCfg.reportStyle.toUpperCase()} PREVIEW — Model: ${publicCfg.model}] ${sample.company_name} (${sample.industry}, ${sample.turnover_band}) shows solid core demand but faces preventable working-capital drag and statutory compliance exposure. Tightening monthly Tally/GST reconciliation and receivables discipline can unlock bank credit readiness within 60 days.`,
        key_findings: [
          `Bookkeeping cadence (${sample.bookkeeping}) delays monthly P&L visibility and bank MIS readiness.`,
          `GST compliance status (${sample.gst_filing}) increases late-fee and ITC mismatch risk under GSTR-2B.`,
          `Working capital pressure (${sample.cash_flow}) restricts cash conversion cycle.`,
        ],
        top_risks: [
          'GSTR-1 / GSTR-3B & 2B mismatches may trigger automated GST notices and ITC reversal.',
          'Un-reconciled books weaken CMA data for CC limit / working capital financing.',
          'Delayed receivables ageing beyond 60 days strains vendor payments and statutory TDS deposits.',
        ],
        recommendations: [
          {
            title: 'Move to Monthly Bookkeeping & GSTR-2B Reconciliation',
            description: 'Close books by the 7th of every month with automated GST/TDS reconciliation to eliminate statutory penalties.',
            priority: 'High',
          },
          {
            title: 'Implement 13-Week Cash Flow & Receivables Ageing Tracker',
            description: 'Track top-20 debtors weekly and enforce credit limits to bring DSO under 45 days.',
            priority: 'High',
          },
          {
            title: 'Bank-Ready CMA & Financial Project Reports',
            description: 'Prepare investor/bank-grade monthly MIS and CMA projections to support credit limit expansion.',
            priority: 'Medium',
          },
        ],
        applied_training_guidelines: publicCfg.trainingGuidelines,
      };

      res.status(200).json({
        ok: true,
        mode: 'synthetic_preview',
        provider: publicCfg.provider,
        model: publicCfg.model,
        reportStyle: publicCfg.reportStyle,
        durationMs: Date.now() - startedAt,
        input: sample,
        report: mockReport,
      });
    } catch (err) {
      res.status(500).json({ error: 'Test report generation failed', message: err.message });
    }
    return;
  }

  // Single report fetch for admin
  const reportMatch = pathname.match(/^\/api\/checkup\/report\/([A-Za-z0-9_-]+)$/);
  if (reportMatch) {
    const provided = String(req.headers['x-admin-token'] || req.headers['authorization'] || '').replace(/^Bearer\s+/i, '');
    if (provided !== adminPassword) {
      res.status(401).json({ error: 'Unauthorized', message: 'Admin password/token required.' });
      return;
    }
    const record = await storage.getRecord(reportMatch[1]);
    if (!record) { res.status(404).json({ error: 'Not Found' }); return; }
    res.status(200).json(record);
    return;
  }

  // 3.5 Proxy Dashboard routes (/admin, /client, /partner, /portal, /api/portal, /_next)
  // to the Next.js dashboard. DASHBOARD_PORT selects its port (default 3100).
  const isDashboardRoute =
    pathname === '/admin' ||
    pathname.startsWith('/admin/') ||
    pathname === '/client' ||
    pathname.startsWith('/client/') ||
    pathname === '/partner' ||
    pathname.startsWith('/partner/') ||
    pathname === '/portal' ||
    pathname.startsWith('/portal/') ||
    pathname.startsWith('/api/portal/') ||
    pathname === '/api/health' ||
    pathname.startsWith('/_next/');

  if (isDashboardRoute) {
    const targetPath = req.url;
    // Optional: when the dashboard runs on its own origin (e.g. local dev on
    // :3100), redirect instead of proxying — Next dev HMR/hydration is more
    // reliable over a direct origin.
    const dashboardOrigin = String(process.env.DASHBOARD_ORIGIN || '').replace(/\/+$/, '');
    if (dashboardOrigin) {
      res.writeHead(302, { Location: dashboardOrigin + targetPath });
      res.end();
      return;
    }
    const proxyReq = http.request(
      {
        hostname: '127.0.0.1',
        port: DASHBOARD_PORT,
        path: targetPath,
        method: req.method,
        headers: { ...req.headers, host: `127.0.0.1:${DASHBOARD_PORT}` },
      },
      (proxyRes) => {
        res.writeHead(proxyRes.statusCode || 200, proxyRes.headers);
        proxyRes.pipe(res);
      }
    );
    proxyReq.on('error', (err) => {
      console.error('[Dashboard Proxy] Error:', err.message);
      if (!res.writableEnded) {
        res.status(502).json({
          error: 'Dashboard server unavailable',
          message: err.message,
          hint: 'The Next.js dashboard must be running on DASHBOARD_PORT. On Render run scripts/start-production.sh.',
        });
      }
    });
    req.pipe(proxyReq);
    return;
  }

  // 4. Static file serving (clean URLs — no .html in the address bar)
  const requestQuery = parsedUrl.search || '';
  if (pathname.endsWith('.html') && !pathname.startsWith('/api/')) {
    const without = pathname.slice(0, -5) || '/index';
    // /index.html and /pages/<page>.html both collapse to their clean form.
    const cleanPath = without.replace(/^\/pages\//, '/');
    const location = (cleanPath === '/index' ? '/' : cleanPath) + requestQuery;
    res.writeHead(301, { Location: location, 'Cache-Control': 'no-store' });
    res.end();
    return;
  }

  // Public pages live in pages/, the home page and assets/ stay at the root.
  const relativePath = resolvePublicPath(pathname);

  let safePath = path.normalize(path.join(PUBLIC_DIR, relativePath));
  if (safePath !== PUBLIC_DIR && !safePath.startsWith(PUBLIC_DIR + path.sep)) {
    res.statusCode = 403;
    res.end('Forbidden');
    return;
  }

  fs.stat(safePath, (err, stats) => {
    if (err || !stats.isFile()) {
      if (stats && stats.isDirectory()) {
        const indexPath = path.join(safePath, 'index.html');
        if (fs.existsSync(indexPath)) {
          safePath = indexPath;
        } else {
          res.statusCode = 404;
          res.end('Not Found');
          return;
        }
      } else {
        res.statusCode = 404;
        res.end('404 Not Found');
        return;
      }
    }

    const ext = path.extname(safePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    // When BMR_REMOTE_API_URL is set (e.g. local frontend talking to the EC2 API),
    // inject the API base into served HTML pages so checkup.js and bmr-chatbot.js
    // call the remote backend instead of the local origin.
    const remoteApiUrl = String(process.env.BMR_REMOTE_API_URL || '').trim().replace(/\/+$/, '');
    if (ext === '.html' && remoteApiUrl) {
      try {
        let html = fs.readFileSync(safePath, 'utf8');
        const safeUrl = JSON.stringify(remoteApiUrl).replace(/</g, '\\u003c');
        const snippet = `<script>window.BMR_API_URL=${safeUrl};window.BMR_CHAT_CONFIG=Object.assign({},window.BMR_CHAT_CONFIG||{},{apiBase:${safeUrl}});</script>`;
        if (/<\/head>/i.test(html)) {
          html = html.replace(/<\/head>/i, `${snippet}\n</head>`);
        } else {
          html = snippet + html;
        }
        const buf = Buffer.from(html, 'utf8');
        res.writeHead(200, {
          'Content-Type': contentType,
          'Content-Length': buf.length,
          'Cache-Control': 'no-store'
        });
        res.end(buf);
        return;
      } catch (_) { /* fall through to static stream */ }
    }

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': fs.statSync(safePath).size
    });

    const stream = fs.createReadStream(safePath);
    stream.pipe(res);
  });
});

/**
 * Starts the Next.js portal (`dashboard/`) as a child process and proxies
 * /admin, /client, /partner and /portal to it.
 *
 * Render runs exactly one process per web service (`npm start`), so without
 * this supervisor the proxy target never exists and every portal route would
 * answer 502. Set DASHBOARD_AUTOSTART=0 when the portal runs as its own service.
 */
function startDashboardServer() {
  if (process.env.DASHBOARD_AUTOSTART === '0') {
    console.log('[Dashboard] Autostart disabled (DASHBOARD_AUTOSTART=0).');
    return;
  }
  if (process.env.DASHBOARD_ORIGIN) {
    console.log(`[Dashboard] Redirecting to DASHBOARD_ORIGIN=${process.env.DASHBOARD_ORIGIN}`);
    return;
  }
  if (!fs.existsSync(DASHBOARD_NEXT_BIN)) {
    console.warn('[Dashboard] next binary not found — portal is not installed. Run scripts/build-dashboard.js.');
    return;
  }
  if (!fs.existsSync(path.join(DASHBOARD_DIR, '.next', 'BUILD_ID'))) {
    console.warn('[Dashboard] No production build found — run scripts/build-dashboard.js before starting.');
    return;
  }

  const child = spawn(
    process.execPath,
    [DASHBOARD_NEXT_BIN, 'start', '--port', String(DASHBOARD_PORT), '--hostname', '0.0.0.0'],
    {
      cwd: DASHBOARD_DIR,
      stdio: ['ignore', 'inherit', 'inherit'],
      env: { ...process.env, NODE_ENV: 'production', PORT: String(DASHBOARD_PORT) },
    }
  );

  child.on('error', (err) => {
    console.error('[Dashboard] Failed to start Next.js portal:', err.message);
  });
  child.on('exit', (code, signal) => {
    console.error(`[Dashboard] Next.js portal exited (code=${code}, signal=${signal}).`);
  });
  console.log(`[Dashboard] Next.js portal starting on 127.0.0.1:${DASHBOARD_PORT} (pid ${child.pid}).`);

  // Never leave an orphaned Next.js process behind when the API server stops.
  const stopChild = () => {
    if (!child.killed) child.kill('SIGTERM');
  };
  process.on('exit', stopChild);
  process.on('SIGINT', () => { stopChild(); process.exit(0); });
  process.on('SIGTERM', () => { stopChild(); process.exit(0); });
}

const HOST = '0.0.0.0'; // Essential for Render and Docker cloud deployments!
server.listen(PORT, HOST, () => {
  console.log(`[BookMyRecords Server] Listening on http://${HOST}:${PORT}`);
  console.log(`  Storage Driver: ${storage.driver()}`);
  console.log(`  Admin Dashboard: http://localhost:${PORT}/admin`);
  startDashboardServer();
});
