'use strict';

// Standalone demo server (no external web framework).
// Run: node server.js  ->  http://localhost:4321

const http = require('http');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { runDemo } = require('./lib/pipeline');

const PORT = Number(process.env.PORT || 4321);
const HOST = process.env.BMR_DEMO_HOST || '127.0.0.1';
const PUBLIC_DIR = path.join(__dirname, 'public');
const ENGINE_DIR = path.join(__dirname, '..', '..', 'tools', 'bmr-engine');
const MOCK_SAMPLE_DIR = path.join(ENGINE_DIR, 'demo', 'samples');
const REAL_SAMPLE_DIR = path.join(__dirname, 'real-samples', 'haniya');
const SAMPLE_DIR = fs.existsSync(REAL_SAMPLE_DIR) ? REAL_SAMPLE_DIR : MOCK_SAMPLE_DIR;
const MAX_BODY = 120 * 1024 * 1024;

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (c) => {
      total += c.length;
      if (total > MAX_BODY) {
        reject(new Error('Request body too large (demo limit 120 MB)'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function decodeBase64(s) {
  const clean = String(s || '').replace(/^data:[^,]*,/, '');
  return Buffer.from(clean, 'base64');
}

function prepareAnalyze(raw) {
  let payload;
  try {
    payload = JSON.parse(raw.toString('utf8'));
  } catch (err) {
    return { status: 400, error: 'Invalid JSON body' };
  }
  const client = payload.client && typeof payload.client === 'object' ? payload.client : {};
  const incoming = Array.isArray(payload.files) ? payload.files : [];
  if (incoming.length > 25) {
    return { status: 400, error: 'Too many files (demo limit 25)' };
  }
  const files = [];
  for (const f of incoming) {
    if (!f || !f.name || !f.dataBase64) continue;
    const buf = decodeBase64(f.dataBase64);
    if (buf.length > 30 * 1024 * 1024) {
      return { status: 400, error: `File too large (30 MB demo limit): ${f.name}` };
    }
    files.push({ name: path.basename(String(f.name)), buffer: buf });
  }
  if (!files.length) {
    return { status: 400, error: 'No files provided' };
  }
  return { client, files, ocr: payload.ocr !== false };
}

async function getOllamaStatus() {
  const url = process.env.BMR_DEMO_OLLAMA_URL;
  const configuredModel = process.env.BMR_DEMO_OLLAMA_MODEL || 'qwen3.5:2b-q4_K_M';
  if (!url) {
    return {
      configured: false, url: null, model: configuredModel,
      reachable: false, models: [], error: 'BMR_DEMO_OLLAMA_URL not configured',
    };
  }
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(url.replace(/\/$/, '') + '/api/tags', { signal: controller.signal });
    if (!res.ok) {
      return {
        configured: true, url, model: configuredModel, reachable: false, models: [],
        error: `HTTP ${res.status}`, latencyMs: Date.now() - started,
      };
    }
    const data = await res.json();
    const models = (Array.isArray(data.models) ? data.models : [])
      .map((m) => m.name || m.model)
      .filter(Boolean);
    return {
      configured: true, url, model: configuredModel, reachable: true, models,
      latencyMs: Date.now() - started,
    };
  } catch (err) {
    const aborted = err && err.name === 'AbortError';
    return {
      configured: true, url, model: configuredModel, reachable: false, models: [],
      error: aborted ? 'timeout' : (err.message || String(err)),
      latencyMs: Date.now() - started,
    };
  } finally {
    clearTimeout(timer);
  }
}

function listSamples() {
  if (!fs.existsSync(SAMPLE_DIR)) return [];
  return fs.readdirSync(SAMPLE_DIR).filter((f) => !f.startsWith('.') && fs.statSync(path.join(SAMPLE_DIR, f)).isFile());
}

function checkParsers() {
  const mods = ['pdfjs-dist', 'xlsx', 'mammoth', 'tesseract.js'];
  const modules = {};
  for (const m of mods) {
    try {
      require.resolve(m);
      modules[m] = true;
    } catch (_) {
      modules[m] = false;
    }
  }
  let pythonPymupdf = { ok: false, interpreter: null, info: null };
  for (const py of ['python3', 'python']) {
    try {
      const out = execFileSync(py, ['-c', 'import fitz; print("pymupdf-ok")'], { timeout: 4000, stdio: ['ignore', 'pipe', 'ignore'] });
      pythonPymupdf = { ok: true, interpreter: py, info: String(out || '').trim().slice(0, 80) };
      break;
    } catch (_) { /* try next */ }
  }
  let tesseractBin = null;
  try {
    const out = execFileSync('tesseract', ['--version'], { timeout: 3000, stdio: ['ignore', 'pipe', 'ignore'] });
    tesseractBin = String(out || '').trim().split('\n')[0];
  } catch (_) { /* not installed */ }
  return { modules, pythonPymupdf, tesseractBin };
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://localhost:${PORT}`);

    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      const html = fs.readFileSync(path.join(PUBLIC_DIR, 'index.html'));
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(html);
      return;
    }

    if (req.method === 'GET' && url.pathname === '/api/health') {
      sendJson(res, 200, { ok: true, service: 'bmr-demo', time: new Date().toISOString() });
      return;
    }

    if (req.method === 'GET' && url.pathname === '/api/system') {
      const ollama = await getOllamaStatus();
      const sampleNames = listSamples();
      const parsers = checkParsers();
      sendJson(res, 200, {
        service: 'bmr-demo',
        time: new Date().toISOString(),
        node: process.version,
        platform: process.platform,
        uptimeSec: Math.round(process.uptime()),
        ollama,
        parsers,
        engine: {
          dir: ENGINE_DIR,
          extract: fs.existsSync(path.join(ENGINE_DIR, 'extract.js')),
          questions: fs.existsSync(path.join(ENGINE_DIR, 'questions.js')),
          score: fs.existsSync(path.join(ENGINE_DIR, 'score.js')),
        },
        samples: { dir: SAMPLE_DIR, count: sampleNames.length, files: sampleNames },
        limits: { maxFiles: 25, maxFileMb: 30, maxBodyMb: 120 },
      });
      return;
    }

    if (req.method === 'GET' && url.pathname === '/api/samples') {
      if (!fs.existsSync(SAMPLE_DIR)) {
        sendJson(res, 404, { error: 'Built-in sample folder not found: ' + SAMPLE_DIR });
        return;
      }
      const names = listSamples();
      const files = names.map((f) => ({
        name: f,
        dataBase64: fs.readFileSync(path.join(SAMPLE_DIR, f)).toString('base64'),
      }));
      sendJson(res, 200, { files });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/analyze/stream') {
      const raw = await readBody(req);
      const prep = prepareAnalyze(raw);
      if (prep.error) {
        sendJson(res, prep.status, { error: prep.error });
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'application/x-ndjson; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'X-Accel-Buffering': 'no',
      });
      const send = (ev) => {
        try {
          if (!res.writableEnded) res.write(JSON.stringify(ev) + '\n');
        } catch (_) {}
      };
      const started = Date.now();
      try {
        const result = await runDemo({ client: prep.client, files: prep.files, ocr: prep.ocr, onEvent: send });
        result.elapsedMs = Date.now() - started;
        send({ type: 'result', at: new Date().toISOString(), elapsedMs: result.elapsedMs, result });
      } catch (err) {
        console.error('[demo] stream error:', err);
        send({ type: 'fatal', at: new Date().toISOString(), message: err.message || String(err) });
      }
      res.end();
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/analyze') {
      const raw = await readBody(req);
      const prep = prepareAnalyze(raw);
      if (prep.error) {
        sendJson(res, prep.status, { error: prep.error });
        return;
      }
      const started = Date.now();
      const result = await runDemo({ client: prep.client, files: prep.files, ocr: prep.ocr });
      result.elapsedMs = Date.now() - started;
      sendJson(res, 200, result);
      return;
    }

    sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    console.error('[demo] error:', err);
    if (!res.headersSent) sendJson(res, 500, { error: err.message || String(err) });
    else { try { res.end(); } catch (_) {} }
  }
});

server.listen(PORT, HOST, () => {
  console.log(`BMR demo server running at http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
});
