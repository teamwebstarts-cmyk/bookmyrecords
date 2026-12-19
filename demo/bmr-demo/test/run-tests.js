'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync, spawn } = require('child_process');
const { runDemo } = require('../lib/pipeline');

const FIX = path.join(__dirname, 'fixtures');
const ENGINE = path.join(__dirname, '..', '..', '..', 'tools', 'bmr-engine');
const SAMPLES = path.join(ENGINE, 'demo', 'samples');

let passed = 0;
let failed = 0;
function check(name, cond, detail) {
  if (cond) { passed++; console.log(`PASS  ${name}`); }
  else { failed++; console.log(`FAIL  ${name}${detail ? ' :: ' + detail : ''}`); }
}

function readDir(dir, re) {
  return fs.readdirSync(dir).filter((f) => re.test(f)).map((name) => ({
    name,
    buffer: fs.readFileSync(path.join(dir, name)),
  }));
}

async function main() {
  // 1. Regenerate fixtures
  let fixtureOk = false;
  for (const py of (process.env.BMR_DEMO_PYTHON ? [process.env.BMR_DEMO_PYTHON] : ['python', 'python3', 'py'])) {
    try {
      execFileSync(py, [path.join(__dirname, 'make-fixtures.py')], { stdio: 'inherit' });
      fixtureOk = true;
      break;
    } catch (err) { /* try next */ }
  }
  check('fixtures generated', fixtureOk);
  const oldPdf = path.join(FIX, 'audit-report-2025.pdf');
  if (fs.existsSync(oldPdf)) fs.unlinkSync(oldPdf);

  // 2. Full pipeline: fixtures first, samples after (first extracted value wins)
  const samples = readDir(SAMPLES, /\.(csv|pdf|txt)$/i);
  const fixtures = readDir(FIX, /\.(pdf|xlsx|docx)$/i);
  const files = [...fixtures, ...samples];

  const client = {
    business_name: 'Sharma Traders Pvt Ltd',
    contact_name: 'Ravi Sharma',
    phone: '9876543210',
    uen: '27ABCDE1234F1Z5',
  };
  const res = await runDemo({ client, files, ocr: true });

  check('no file errors', res.errors.length === 0, JSON.stringify(res.errors));
  check('all files diagnosed', res.files.length === files.length, `${res.files.length}/${files.length}`);

  const diag = (name) => res.files.find((d) => d.source === name) || {};

  const digital = diag('digital-audit-report.pdf');
  check('digital PDF parsed without OCR', digital.parser && !digital.ocrUsed && digital.textLength > 100, JSON.stringify({ parser: digital.parser, ocrUsed: digital.ocrUsed, textLength: digital.textLength }));

  const scanned = diag('scanned-statement.pdf');
  check('scanned PDF used OCR', scanned.ocrUsed === true && scanned.ocrPages === 1, JSON.stringify({ ocrUsed: scanned.ocrUsed, ocrPages: scanned.ocrPages, conf: scanned.ocrConfidence, warnings: scanned.warnings }));

  const xlsx = diag('financials.xlsx');
  check('XLSX parsed 2 sheets', xlsx.sheets && xlsx.sheets.length === 2, JSON.stringify(xlsx.sheets));

  const docx = diag('notes.docx');
  check('DOCX parsed text + table', docx.parser && docx.textLength > 100 && docx.preview.includes('Standard Operating Procedure'), JSON.stringify({ parser: docx.parser, textLength: docx.textLength }));

  // 3. Facts from fixtures (samples have same core numbers)
  const f = {};
  for (const item of res.facts) f[item.key] = item.value;

  check('fact revenue = 12,500,000', f.revenue === 12500000, String(f.revenue));
  check('fact net_profit = 1,250,000', f.net_profit === 1250000, String(f.net_profit));
  check('fact total_assets = 9,000,000', f.total_assets === 9000000, String(f.total_assets));
  check('fact receivables = 1,200,000 (fixture wins)', f.receivables === 1200000, String(f.receivables));
  check('derived gross_margin_pct = 30', f.gross_margin_pct === 30, String(f.gross_margin_pct));
  check('derived current_ratio = 1.5', f.current_ratio === 1.5, String(f.current_ratio));
  check('derived debtor_days = 35', f.debtor_days === 35, String(f.debtor_days));
  check('presence has_sop', f.has_sop === true);
  check('presence has_budget', f.has_budget === true);
  check('presence has_accounting_software', f.has_accounting_software === true, String(f.has_accounting_software));
  check('presence has_crm', f.has_crm === true, String(f.has_crm));
  check('presence has_backup', f.has_backup === true, String(f.has_backup));

  // 4. Assessment
  const a = res.assessment;
  check('100 questions defined', a.totalQuestions === 100, String(a.totalQuestions));
  check('some questions assessed', a.assessedCount > 0, `${a.assessedCount} assessed, ${a.notAssessedCount} not assessed`);
  check('assessed + notAssessed = 100', a.assessedCount + a.notAssessedCount === 100);
  check('overall score in 0..100', typeof a.overallScore === 'number' && a.overallScore >= 0 && a.overallScore <= 100, String(a.overallScore));
  check('missing evidence not penalised', a.notAssessedCount > 0 && a.questions.filter((q) => q.status === 'not_assessed').every((q) => q.rating === null));
  check('verified questions have source', a.questions.filter((q) => q.status === 'verified').every((q) => q.source !== null));
  check('descending cuts fixed', a.fixedCuts.length > 0, `${a.fixedCuts.length} questions`);
  check('trace events recorded', Array.isArray(res.trace) && res.trace.length > 0, String(res.trace && res.trace.length));
  check('stage timings recorded', !!(res.stageTimings && typeof res.stageTimings.total === 'number' && typeof res.stageTimings.parse === 'number'), JSON.stringify(res.stageTimings));

  // 5. Customer report hygiene & 5-page Big-4 structure
  const html = res.reportHtml;
  check('report has Business Health Report', html.includes('Business Health Report'));
  check('report has DEMO PREVIEW tag', html.includes('DEMO PREVIEW'));
  check('report hides internal question ids', !html.includes('financial-01') && !html.includes('Question Appendix'));
  check('report hides 100-point appendix', !/100-point question appendix/i.test(html));
  check('report shows score', html.includes('/ 100'));
  check('report omits Documents Processed parser noise', !html.includes('Documents Processed'));
  check('report includes SVG charts', html.includes('<svg') && html.includes('10-Pillar Maturity Index') && html.includes('Risk Exposure'));
  check('report has 5 pages', html.includes('Page 2 of 5') && html.includes('Page 5 of 5'));

  // 6. Scanned-only OCR run
  const scannedOnly = await runDemo({ client, files: fixtures.filter((x) => x.name === 'scanned-statement.pdf'), ocr: true });
  const sf = {};
  for (const item of scannedOnly.facts) sf[item.key] = item.value;
  const sd = scannedOnly.files[0] || {};
  check('OCR-only run: ocrUsed', sd.ocrUsed === true, JSON.stringify({ warnings: sd.warnings }));
  check('OCR-only run: extracted revenue or assets', sf.revenue === 12500000 || sf.total_assets === 9000000, JSON.stringify({ revenue: sf.revenue, total_assets: sf.total_assets, net_profit: sf.net_profit }));
  console.log('OCR preview:', (sd.preview || '').slice(0, 400).replace(/\n/g, ' | '));

  // 7. HTTP server smoke test
  const port = 4399;
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await new Promise((resolve) => {
    const t = setTimeout(resolve, 4000);
    child.stdout.on('data', (d) => { if (String(d).includes('running')) { clearTimeout(t); resolve(); } });
  });
  try {
    const h = await (await fetch(`http://127.0.0.1:${port}/api/health`)).json();
    check('GET /api/health', h.ok === true);
    const s = await (await fetch(`http://127.0.0.1:${port}/api/samples`)).json();
    check('GET /api/samples returns files', Array.isArray(s.files) && s.files.length >= 8, String(s.files && s.files.length));
    const body = {
      client,
      files: s.files.map((x) => ({ name: x.name, dataBase64: x.dataBase64 })),
    };
    const r = await fetch(`http://127.0.0.1:${port}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const j = await r.json();
    check('POST /api/analyze (samples)', r.status === 200 && j.assessment && j.assessment.totalQuestions === 100 && j.reportHtml && j.reportHtml.includes('DEMO PREVIEW'), `status=${r.status} err=${j.error || ''} elapsed=${j.elapsedMs}`);
    const page = await (await fetch(`http://127.0.0.1:${port}/`)).text();
    check('GET / serves demo UI', page.includes('BookMyRecords') && page.includes('api/analyze'));
    const sys = await (await fetch(`http://127.0.0.1:${port}/api/system`)).json();
    check('GET /api/system', sys && sys.service === 'bmr-demo' && sys.parsers && typeof sys.parsers.modules === 'object' && sys.ollama && typeof sys.ollama.reachable === 'boolean' && sys.samples && sys.samples.count >= 8, JSON.stringify({ service: sys.service, samples: sys.samples && sys.samples.count }));
    const sr = await fetch(`http://127.0.0.1:${port}/api/analyze/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const ct = sr.headers.get('content-type') || '';
    const raw = await sr.text();
    const evs = raw.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (e) { return null; } });
    const types = evs.filter(Boolean).map((e) => e.type);
    const finalEv = evs.filter(Boolean).find((e) => e.type === 'result');
    const stageIds = evs.filter((e) => e && e.type === 'stage').map((e) => e.id);
    check('POST /api/analyze/stream is NDJSON', sr.status === 200 && ct.includes('ndjson'), `status=${sr.status} ct=${ct}`);
    check('stream emits run_start + file events + result', types.includes('run_start') && types.includes('file_start') && types.includes('file_done') && !!finalEv, JSON.stringify(types.slice(0, 20)));
    check('stream emits all stages', ['parse', 'extract', 'assess', 'ai', 'report', 'complete'].every((id) => stageIds.includes(id)), JSON.stringify(stageIds));
    check('stream result matches assessment', !!finalEv && finalEv.result.assessment.totalQuestions === 100 && finalEv.result.trace.length === evs.filter(Boolean).length - 1, finalEv ? `trace=${finalEv.result.trace.length} evs=${evs.filter(Boolean).length}` : 'no result');
  } catch (err) {
    check('HTTP smoke test', false, err.message);
  } finally {
    child.kill();
  }

  // 8. Single-model Ollama success path (mock Ollama server verifies request contract + UI telemetry)
  {
    const http = require('http');
    let captured = null;
    const mockPayload = {
      executive_verdict: 'Test verdict: strong revenue growth offset by thin liquidity.',
      financial_insight: 'Revenue grew strongly while net margin remained negative.',
      operations_risk_insight: 'Key operational controls lack documented evidence.',
      top_strengths: ['Revenue growth', 'Registered entity', 'Documented filings'],
      critical_risks: ['Negative net margin', 'Short cash runway', 'Missing control evidence'],
      priority_action: 'Improve cash-flow tracking and working capital within 30 days.',
    };
    const mock = http.createServer((req, res) => {
      if (req.method === 'GET' && req.url === '/api/tags') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ models: [{ name: 'qwen3.5:2b-q4_K_M' }] }));
        return;
      }
      if (req.method === 'POST' && req.url === '/api/chat') {
        const chunks = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', () => {
          try { captured = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (_) {}
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            model: captured && captured.model,
            message: { role: 'assistant', content: JSON.stringify(mockPayload) },
            done: true,
            load_duration: 1200000000,
            eval_count: 250,
            eval_duration: 58000000000,
            prompt_eval_count: 310,
          }));
        });
        return;
      }
      res.writeHead(404); res.end();
    });
    await new Promise((resolve) => mock.listen(0, '127.0.0.1', resolve));
    const mockPort = mock.address().port;
    const prevUrl = process.env.BMR_DEMO_OLLAMA_URL;
    const prevModel = process.env.BMR_DEMO_OLLAMA_MODEL;
    process.env.BMR_DEMO_OLLAMA_URL = `http://127.0.0.1:${mockPort}`;
    process.env.BMR_DEMO_OLLAMA_MODEL = 'qwen3.5:2b-q4_K_M';
    try {
      const aiRes = await runDemo({ client, files: fixtures, ocr: false });
      check('Ollama single-model request uses qwen3.5:2b-q4_K_M', captured && captured.model === 'qwen3.5:2b-q4_K_M', String(captured && captured.model));
      check('Ollama request disables thinking', captured && captured.think === false);
      check('Ollama request has num_predict >= 420 (no JSON truncation)', captured && captured.options && captured.options.num_predict >= 420, String(captured && captured.options && captured.options.num_predict));
      check('Ollama request uses keep_alive', captured && !!captured.keep_alive, String(captured && captured.keep_alive));
      check('Ollama request passes JSON schema format', captured && captured.format && captured.format.type === 'object');
      const aa = aiRes.assessment;
      check('AI stage done with telemetry', aa.aiMeta && aa.aiMeta.status === 'done' && aa.aiMeta.promptTokens === 310 && aa.aiMeta.outputTokens === 250 && aa.aiMeta.avgTokPerSec > 0, JSON.stringify(aa.aiMeta));
      check('AI synthesis executive_verdict present', aa.aiAnalysis && aa.aiAnalysis.synthesis && aa.aiAnalysis.synthesis.executive_verdict === mockPayload.executive_verdict);
      check('AI raw output + prompt preview captured', aa.aiAnalysis && aa.aiAnalysis.calls && aa.aiAnalysis.calls[0].rawOutput.includes('executive_verdict') && aa.aiAnalysis.calls[0].promptPreview.includes('Sharma Traders'));
      check('Report embeds AI synthesis model + verdict', aiRes.reportHtml.includes('AI Audit Synthesis: qwen3.5:2b-q4_K_M') && aiRes.reportHtml.includes(mockPayload.executive_verdict));
    } finally {
      mock.close();
      if (prevUrl === undefined) delete process.env.BMR_DEMO_OLLAMA_URL; else process.env.BMR_DEMO_OLLAMA_URL = prevUrl;
      if (prevModel === undefined) delete process.env.BMR_DEMO_OLLAMA_MODEL; else process.env.BMR_DEMO_OLLAMA_MODEL = prevModel;
    }
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch((err) => { console.error(err); process.exit(1); });
