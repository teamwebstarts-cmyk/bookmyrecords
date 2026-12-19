'use strict';

// End-to-end demo pipeline: files -> parse (OCR where needed) -> facts ->
// 100-question assessment -> optional Ollama summary -> customer report preview.
// Every stage emits progress events through onEvent(event) and the full event
// list is returned as result.trace so the UI can show live progress.

const path = require('path');
const { parseFile } = require('./parse');
const { assess } = require('./assess');
const { buildCustomerReport } = require('./report');
const { buildBusinessDossier, runDeepOllamaAnalysis } = require('./ollama');
const { enhanceMcaFacts } = require('./mca-extract');

const engineDir = path.join(__dirname, '..', '..', '..', 'tools', 'bmr-engine');
const { extractFacts } = require(path.join(engineDir, 'extract.js'));

async function runDemo({ client = {}, files = [], ocr = true, onEvent = null } = {}) {
  const runStart = Date.now();
  const trace = [];
  const emit = (ev) => {
    const event = { ...ev, at: new Date().toISOString(), tMs: Date.now() - runStart };
    trace.push(event);
    if (typeof onEvent === 'function') {
      try { onEvent(event); } catch (_) {}
    }
  };

  const parsedDocs = [];
  const fileDiags = [];
  const errors = [];
  const stageTimings = {};

  emit({
    type: 'run_start',
    files: files.map((f) => ({ name: f.name || 'document', size: f.buffer ? f.buffer.length : 0 })),
    ocr: ocr !== false,
    client: {
      business_name: client.business_name || null,
      contact_name: client.contact_name || null,
      phone: client.phone || null,
      uen: client.uen || null,
      hasForm: !!(client.form && typeof client.form === 'object'),
      formFields: client.form && typeof client.form === 'object' ? Object.keys(client.form) : [],
    },
    ollama: {
      configured: !!process.env.BMR_DEMO_OLLAMA_URL,
      model: process.env.BMR_DEMO_OLLAMA_MODEL || 'qwen3.5:2b-q4_K_M',
    },
  });

  // Stage 02: parse each file (PDF/XLSX/DOCX/CSV/TXT/JSON + OCR fallback)
  const parseStart = Date.now();
  let ocrFiles = 0;
  let totalOcrPages = 0;
  let totalWarnings = 0;
  let filesFailed = 0;

  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const name = f.name || 'document';
    const buf = Buffer.isBuffer(f.buffer) ? f.buffer : Buffer.from(f.buffer || []);
    const ext = path.extname(name).toLowerCase();
    const fileStart = Date.now();
    emit({ type: 'file_start', index: i + 1, total: files.length, name, size: buf.length, ext });

    try {
      const { docs, diagnostics } = await parseFile(name, buf, { ocr });
      diagnostics.durationMs = Date.now() - fileStart;
      diagnostics.docsCount = docs.length;
      parsedDocs.push(...docs);
      fileDiags.push(diagnostics);
      if (diagnostics.ocrUsed) {
        ocrFiles++;
        totalOcrPages += diagnostics.ocrPages || 0;
      }
      totalWarnings += (diagnostics.warnings || []).length;
      emit({
        type: 'file_done', index: i + 1, total: files.length, name,
        durationMs: diagnostics.durationMs,
        parser: diagnostics.parser,
        pages: diagnostics.pages,
        sheets: diagnostics.sheets,
        ocrUsed: diagnostics.ocrUsed,
        ocrPages: diagnostics.ocrPages,
        ocrConfidence: diagnostics.ocrConfidence,
        warnings: diagnostics.warnings || [],
        textLength: diagnostics.textLength,
        docsCount: docs.length,
      });
    } catch (err) {
      const durationMs = Date.now() - fileStart;
      filesFailed++;
      errors.push({ source: name, message: err.message });
      fileDiags.push({
        source: name, size: buf.length, ext, parser: null, pages: null, sheets: null,
        ocrUsed: false, ocrPages: 0, ocrConfidence: null, warnings: [err.message],
        textLength: 0, preview: '', error: err.message, durationMs, docsCount: 0,
      });
      emit({ type: 'file_error', index: i + 1, total: files.length, name, durationMs, message: err.message });
    }
  }
  stageTimings.parse = Date.now() - parseStart;
  emit({
    type: 'stage', id: 'parse', status: 'done', durationMs: stageTimings.parse,
    message: `${files.length - filesFailed}/${files.length} files parsed, ${totalOcrPages} OCR page(s), ${totalWarnings} warning(s)`,
    metrics: {
      filesTotal: files.length,
      filesProcessed: files.length - filesFailed,
      filesFailed,
      ocrFiles,
      ocrPages: totalOcrPages,
      warnings: totalWarnings,
    },
  });

  // Stage 03: fact extraction
  const extractStart = Date.now();
  const { facts, sources, docTypes } = extractFacts(parsedDocs);
  enhanceMcaFacts(parsedDocs, facts, sources, docTypes);
  stageTimings.extract = Date.now() - extractStart;
  const factKeys = Object.keys(facts);
  const derivedCount = factKeys.filter((k) => !sources[k]).length;
  emit({
    type: 'stage', id: 'extract', status: 'done', durationMs: stageTimings.extract,
    message: `${factKeys.length} facts extracted (${derivedCount} derived) from ${docTypes.length} parsed document section(s)`,
    metrics: { factsCount: factKeys.length, derivedCount, docTypesCount: docTypes.length },
  });

  // Stage 04: 100-question assessment
  const assessStart = Date.now();
  const assessment = assess({ facts, sources, form: client.form });
  stageTimings.assess = Date.now() - assessStart;
  emit({
    type: 'stage', id: 'assess', status: 'done', durationMs: stageTimings.assess,
    message: `${assessment.assessedCount} of ${assessment.totalQuestions} checkpoints verified; ${assessment.notAssessedCount} not assessed; score ${assessment.overallScore === null ? 'n/a' : assessment.overallScore}`,
    metrics: {
      totalQuestions: assessment.totalQuestions,
      assessedCount: assessment.assessedCount,
      notAssessedCount: assessment.notAssessedCount,
      coveragePct: assessment.coveragePct,
      overallScore: assessment.overallScore,
      overallBand: assessment.overallBand ? assessment.overallBand.band : null,
      fixedCuts: assessment.fixedCuts.length,
    },
  });

  // Stage 05: deep 100-question / 10-pillar Ollama audit + synthesis
  const aiStart = Date.now();
  const dossier = buildBusinessDossier({ client, facts, assessment, parsedDocs });
  const aiRes = await runDeepOllamaAnalysis({ dossier, assessment, emit });
  stageTimings.ai = Date.now() - aiStart;
  if (aiRes.analysis) assessment.aiAnalysis = aiRes.analysis;
  if (aiRes.summary) assessment.aiSummary = aiRes.summary;
  assessment.aiMeta = aiRes.meta;

  // Stage 06: 5-page executive customer report generation
  const reportStart = Date.now();
  const generatedAt = new Date().toISOString().slice(0, 10);
  const reportHtml = buildCustomerReport({ client, facts, assessment, generatedAt });
  stageTimings.report = Date.now() - reportStart;
  const reportSections = [
    'Page 1: Executive Cover & Health Verdict',
    'Page 2: 10-Pillar Scorecard & Financial Snapshot',
    'Page 3: Domain Analysis (Finance, Sales, Inventory, Tax)',
    'Page 4: Domain Analysis (HR, Ops, Tech, Strategy, Risk) & Risk Matrix',
    'Page 5: Prioritized 90-Day Action Plan',
  ];
  emit({
    type: 'stage', id: 'report', status: 'done', durationMs: stageTimings.report,
    message: `5-page executive report built (${reportHtml.length} chars) with ${assessment.aiAnalysis ? 'deep AI synthesis' : 'structured deterministic synthesis'}`,
    metrics: { htmlChars: reportHtml.length, pages: 5, sections: reportSections.length, generatedAt, hasAiSummary: !!assessment.aiSummary, hasAiAnalysis: !!assessment.aiAnalysis },
    sections: reportSections,
  });

  const factList = Object.entries(facts)
    .map(([key, value]) => ({ key, value, source: sources[key] || null }))
    .sort((a, b) => a.key.localeCompare(b.key));

  stageTimings.total = Date.now() - runStart;
  emit({
    type: 'stage', id: 'complete', status: 'done', durationMs: stageTimings.total,
    message: `Pipeline complete in ${(stageTimings.total / 1000).toFixed(1)}s — ${errors.length} error(s)`,
    metrics: { totalMs: stageTimings.total, errors: errors.length, traceEvents: trace.length },
  });

  return {
    generatedAt,
    client,
    files: fileDiags,
    docTypes,
    facts: factList,
    assessment,
    reportHtml,
    errors,
    stageTimings,
    trace,
  };
}

module.exports = { runDemo };
