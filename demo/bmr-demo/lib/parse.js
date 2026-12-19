'use strict';

// Demo document parsers: CSV/TSV, XLSX/XLS (all sheets), DOCX (text + tables),
// PDF (digital text + scanned-page OCR fallback), TXT/MD, JSON.
// Returns { docs: [parsedDoc...], diagnostics }.

const path = require('path');
const { parseCsv, toObjects } = require('../../../tools/bmr-engine/parse/csv');

const OCR_MIN_CHARS = 40;

function cleanText(s) {
  return String(s || '').replace(/\u0000/g, '').replace(/[ \t]+/g, ' ').trim();
}

function stripHtml(s) {
  return cleanText(
    String(s || '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
  );
}

// ---------------------------------------------------------------------------
// XLSX / XLS via SheetJS (all worksheets)
// ---------------------------------------------------------------------------
function parseSpreadsheet(base, buf, ext) {
  const XLSX = require('xlsx');
  const wb = XLSX.read(buf, { type: 'buffer', cellDates: false });
  const docs = [];
  const sheets = [];
  let totalChars = 0;
  const previewParts = [];
  const textParts = [];

  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    if (!ws) continue;
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false, blankrows: false });
    const grid = rows.map((r) => (Array.isArray(r) ? r.map((c) => String(c == null ? '' : c).trim()) : []));
    const nonEmpty = grid.filter((r) => r.some((c) => c !== ''));
    if (!nonEmpty.length) {
      sheets.push({ name: sheetName, rows: 0, cols: 0 });
      continue;
    }
    const width = nonEmpty.reduce((m, r) => Math.max(m, r.length), 0);
    const headers = [];
    for (let i = 0; i < width; i++) headers.push(String(nonEmpty[0][i] == null ? '' : nonEmpty[0][i]).trim() || `col_${i + 1}`);
    const records = nonEmpty.slice(1).map((r) => {
      const obj = {};
      headers.forEach((h, i) => { obj[h] = r[i] === undefined ? '' : String(r[i]).trim(); });
      return obj;
    });
    const textDump = nonEmpty.map((r) => r.join(' | ')).join('\n');
    totalChars += textDump.length;
    textParts.push(textDump);
    if (previewParts.length < 2) previewParts.push(`### Sheet: ${sheetName}\n${textDump.slice(0, 1200)}`);
    sheets.push({ name: sheetName, rows: records.length, cols: width });
    docs.push({
      source: `${base} :: ${sheetName}`,
      kind: 'table',
      headers,
      records,
      sheetName,
      format: ext,
    });
  }

  if (textParts.length) docs.unshift({ source: base, kind: 'text', text: textParts.join('\n\n'), format: ext });
  return {
    docs,
    diagnostics: {
      parser: ext === '.xls' ? 'xls (SheetJS)' : 'xlsx (SheetJS)',
      sheets,
      sheetCount: sheets.length,
      warnings: sheets.length > 1 ? [] : [],
      textLength: totalChars,
      preview: previewParts.join('\n\n').slice(0, 2500),
    },
  };
}

// ---------------------------------------------------------------------------
// DOCX via mammoth (raw text + tables)
// ---------------------------------------------------------------------------
async function parseDocx(base, buf) {
  const mammoth = require('mammoth');
  const raw = await mammoth.extractRawText({ buffer: buf });
  const htmlRes = await mammoth.convertToHtml({ buffer: buf });
  const html = htmlRes.value || '';
  const docs = [];
  const warnings = [];
  if (raw.messages && raw.messages.length) warnings.push(...raw.messages.map((m) => m.message).slice(0, 5));

  const tableMatches = html.match(/<table[\s\S]*?<\/table>/gi) || [];
  let tableCount = 0;
  const tableTexts = [];

  for (const tableHtml of tableMatches) {
    const rowMatches = tableHtml.match(/<tr[\s\S]*?<\/tr>/gi) || [];
    const grid = rowMatches.map((tr) => {
      const cells = tr.match(/<t[dh][^>]*>[\s\S]*?<\/t[dh]>/gi) || [];
      return cells.map((c) => stripHtml(c).replace(/\n+/g, ' ').trim());
    }).filter((r) => r.some((c) => c !== ''));
    if (grid.length < 2) continue;
    const width = grid.reduce((m, r) => Math.max(m, r.length), 0);
    const headers = [];
    for (let i = 0; i < width; i++) headers.push(grid[0][i] || `col_${i + 1}`);
    const records = grid.slice(1).map((r) => {
      const obj = {};
      headers.forEach((h, i) => { obj[h] = r[i] === undefined ? '' : r[i]; });
      return obj;
    });
    tableCount++;
    tableTexts.push(grid.map((r) => r.join(' | ')).join('\n'));
    docs.push({
      source: `${base} :: table ${tableCount}`,
      kind: 'table',
      headers,
      records,
      sheetName: `table ${tableCount}`,
      format: '.docx',
    });
  }

  const rawText = cleanText(raw.value || '');
  const combined = [rawText, ...tableTexts].filter(Boolean).join('\n');
  docs.unshift({ source: base, kind: 'text', text: combined, format: '.docx' });

  return {
    docs,
    diagnostics: {
      parser: 'docx (mammoth)',
      tables: tableCount,
      warnings,
      textLength: combined.length,
      preview: combined.slice(0, 2500),
    },
  };
}

// ---------------------------------------------------------------------------
// PDF via pdfjs-dist; scanned pages -> render to PNG -> tesseract.js OCR
// ---------------------------------------------------------------------------
function groupPdfItems(items) {
  const rows = [];
  for (const it of items || []) {
    if (!it || typeof it.str !== 'string') continue;
    const str = it.str;
    if (!str.trim()) continue;
    const x = it.transform ? it.transform[4] : 0;
    const y = it.transform ? it.transform[5] : 0;
    let row = null;
    for (const r of rows) {
      if (Math.abs(r.y - y) < 3) { row = r; break; }
    }
    if (!row) { row = { y, parts: [] }; rows.push(row); }
    row.parts.push({ x, s: str });
  }
  rows.sort((a, b) => b.y - a.y);
  return rows
    .map((r) => r.parts.sort((a, b) => a.x - b.x).map((p) => p.s).join('').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

async function ocrPng(pngBuffer) {
  const { createWorker } = require('tesseract.js');
  if (!ocrPng._workerPromise) {
    ocrPng._workerPromise = createWorker('eng', 1, { logger: () => {} });
  }
  const worker = await ocrPng._workerPromise;
  const res = await worker.recognize(pngBuffer);
  return { text: (res.data && res.data.text) || '', confidence: res.data ? res.data.confidence : null };
}

// Render one PDF page to PNG: Python PyMuPDF first, canvas fallback.
async function renderPdfPageToPng(pdfPath, tmpDir, pageNo, viewport, page) {
  const fs = require('fs');
  const { execFileSync } = require('child_process');
  const script = path.join(__dirname, 'render_pdf.py');
  const pyList = process.env.BMR_DEMO_PYTHON ? [process.env.BMR_DEMO_PYTHON] : ['python', 'python3', 'py'];
  const pngPath = path.join(tmpDir, `page_${pageNo}.png`);
  for (const py of pyList) {
    try {
      execFileSync(py, [script, pdfPath, tmpDir, String(pageNo), '2.0'], { stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000 });
      if (fs.existsSync(pngPath)) return fs.readFileSync(pngPath);
    } catch (err) { /* try next interpreter */ }
  }
  let createCanvas;
  try {
    ({ createCanvas } = require('@napi-rs/canvas'));
  } catch (err) {
    throw new Error('no PDF renderer available (install Python PyMuPDF)');
  }
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport, canvas }).promise;
  return canvas.toBuffer('image/png');
}

async function parsePdf(base, buf, opts = {}) {
  const fs = require('fs');
  const os = require('os');
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const warnings = [];
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buf),
    useSystemFonts: true,
    disableFontFace: true,
    isEvalSupported: false,
    verbosity: 0,
  });
  const pdf = await loadingTask.promise;
  const pageTexts = [];
  let ocrPages = 0;
  let ocrChars = 0;
  const confidences = [];
  let textChars = 0;
  const tmpDir = path.join(os.tmpdir(), `bmr-demo-${process.pid}-${Date.now()}`);
  const tmpPdf = path.join(tmpDir, 'input.pdf');
  let tmpReady = false;
  const ensureTmp = () => {
    if (tmpReady) return;
    fs.mkdirSync(tmpDir, { recursive: true });
    fs.writeFileSync(tmpPdf, buf);
    tmpReady = true;
  };

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    let text = '';
    try {
      const tc = await page.getTextContent();
      text = groupPdfItems(tc.items).join('\n').trim();
    } catch (err) {
      warnings.push(`page ${p}: text extraction failed (${err.message})`);
    }

    let usedOcr = false;
    if (opts.ocr !== false && text.replace(/\s/g, '').length < OCR_MIN_CHARS) {
      try {
        ensureTmp();
        const viewport = page.getViewport({ scale: 2.0 });
        const png = await renderPdfPageToPng(tmpPdf, tmpDir, p, viewport, page);
        const ocr = await ocrPng(png);
        if (ocr.text && ocr.text.trim()) {
          text = ocr.text.replace(/\r/g, '').trim();
          usedOcr = true;
          ocrPages++;
          ocrChars += text.length;
          if (typeof ocr.confidence === 'number') confidences.push(ocr.confidence);
        } else {
          warnings.push(`page ${p}: OCR returned no text`);
        }
      } catch (err) {
        warnings.push(`page ${p}: OCR failed (${err.message})`);
      }
    }

    if (usedOcr) pageTexts.push(`--- Page ${p} (OCR) ---\n${text}`);
    else pageTexts.push(`--- Page ${p} ---\n${text}`);
    textChars += text.length;
  }

  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (e) {}

  const fullText = pageTexts.join('\n\n');
  const avgConf = confidences.length
    ? Math.round((confidences.reduce((a, b) => a + b, 0) / confidences.length) * 10) / 10
    : null;

  return {
    docs: [{ source: base, kind: 'text', text: fullText, format: '.pdf', pages: pdf.numPages, ocrUsed: ocrPages > 0 }],
    diagnostics: {
      parser: 'pdf (pdfjs-dist)' + (ocrPages > 0 ? ' + tesseract.js OCR' : ''),
      pages: pdf.numPages,
      ocrUsed: ocrPages > 0,
      ocrPages,
      ocrConfidence: avgConf,
      warnings,
      textLength: textChars,
      preview: fullText.slice(0, 2500),
    },
  };
}

// ---------------------------------------------------------------------------
// Dispatcher
// ---------------------------------------------------------------------------
async function parseFile(name, buffer, opts = {}) {
  const base = path.basename(name || 'document');
  const ext = path.extname(base).toLowerCase();
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer || []);
  const size = buf.length;

  const wrap = (res) => ({
    docs: res.docs,
    diagnostics: {
      source: base,
      size,
      ext,
      parser: res.diagnostics.parser,
      pages: res.diagnostics.pages != null ? res.diagnostics.pages : null,
      sheets: res.diagnostics.sheets || null,
      ocrUsed: !!res.diagnostics.ocrUsed,
      ocrPages: res.diagnostics.ocrPages || 0,
      ocrConfidence: res.diagnostics.ocrConfidence != null ? res.diagnostics.ocrConfidence : null,
      warnings: res.diagnostics.warnings || [],
      textLength: res.diagnostics.textLength || 0,
      preview: res.diagnostics.preview || '',
    },
  });

  if (ext === '.csv' || ext === '.tsv') {
    const text = buf.toString('utf8').replace(/^\uFEFF/, '');
    const rows = parseCsv(ext === '.tsv' ? text.replace(/\t/g, ',') : text);
    const table = toObjects(rows);
    const dump = rows.map((r) => r.join(' | ')).join('\n');
    return wrap({
      docs: [{ source: base, kind: 'table', ...table, format: ext }],
      diagnostics: { parser: 'csv (built-in)', textLength: dump.length, preview: dump.slice(0, 2500), warnings: [] },
    });
  }

  if (ext === '.xlsx' || ext === '.xlsm' || ext === '.xls') {
    return wrap(parseSpreadsheet(base, buf, ext));
  }

  if (ext === '.docx') {
    return wrap(await parseDocx(base, buf));
  }

  if (ext === '.pdf') {
    return wrap(await parsePdf(base, buf, opts));
  }

  if (ext === '.txt' || ext === '.md') {
    const text = buf.toString('utf8');
    return wrap({
      docs: [{ source: base, kind: 'text', text, format: ext }],
      diagnostics: { parser: 'text', textLength: text.length, preview: text.slice(0, 2500), warnings: [] },
    });
  }

  if (ext === '.json') {
    const data = JSON.parse(buf.toString('utf8'));
    const text = JSON.stringify(data, null, 2);
    return wrap({
      docs: [{ source: base, kind: 'json', data, format: ext }],
      diagnostics: { parser: 'json', textLength: text.length, preview: text.slice(0, 2500), warnings: [] },
    });
  }

  throw new Error(`Unsupported document type: ${ext || '(no extension)'}`);
}

module.exports = { parseFile };
