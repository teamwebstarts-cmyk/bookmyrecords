'use strict';

// Single-model Ollama integration tuned for CPU (t3a.medium, ~4.3 tok/s).
// Uses ONE configured model (default: qwen3.5:2b-q4_K_M, no secondary model fallback).
// Sends a compact Business Context Dossier (~180-220 input tokens) and requests
// a structured JSON audit synthesis (~180-220 output tokens) so it completes
// reliably in ~60-75 seconds without timing out.

const { fmtValue } = require('./report-helpers');

const AUDIT_SYNTHESIS_SCHEMA = {
  type: 'object',
  properties: {
    executive_verdict: { type: 'string' },
    financial_insight: { type: 'string' },
    operations_risk_insight: { type: 'string' },
    top_strengths: { type: 'array', items: { type: 'string' } },
    critical_risks: { type: 'array', items: { type: 'string' } },
    priority_action: { type: 'string' },
  },
  required: ['executive_verdict', 'financial_insight', 'operations_risk_insight', 'top_strengths', 'critical_risks', 'priority_action'],
};

function buildBusinessDossier({ client = {}, facts = {}, assessment }) {
  const businessName = (client && client.business_name) || facts.company_name || 'Client Business';
  const categories = (assessment && assessment.categories ? assessment.categories : []).map((cat) => ({
    id: cat.id,
    name: cat.name,
    score: cat.score,
    band: cat.band,
    assessed: cat.assessed,
    total: cat.questions.length,
    questions: cat.questions.map((q) => ({
      number: q.number,
      text: q.text,
      status: q.status,
      ratingWord: q.ratingWord,
      value: q.status === 'verified' ? fmtValue(q.value, q.unit) : 'Not assessed',
    })),
  }));

  return {
    businessName,
    uin: (client && client.uen) || null,
    overallScore: assessment ? assessment.overallScore : null,
    overallBand: assessment && assessment.overallBand ? assessment.overallBand.band : null,
    assessedCount: assessment ? assessment.assessedCount : 0,
    totalQuestions: assessment ? assessment.totalQuestions : 100,
    categories,
  };
}

async function callOllamaChat({ url, model, system, prompt, schema, timeoutMs = 120000, numPredict = 240 }) {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url.replace(/\/$/, '') + '/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: false,
        think: false,
        keep_alive: '15m',
        format: schema,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: prompt },
        ],
        options: {
          temperature: 0.1,
          num_ctx: 2048,
          num_predict: numPredict,
        },
      }),
      signal: controller.signal,
    });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}`, durationMs: Date.now() - started };
    const data = await res.json();
    const raw = data && data.message && data.message.content ? String(data.message.content).trim() : '';
    if (!raw) return { ok: false, error: 'Empty response from model', durationMs: Date.now() - started };

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      return { ok: false, error: 'Invalid JSON: ' + e.message, raw, durationMs: Date.now() - started };
    }

    const promptTokens = Number(data.prompt_eval_count || 0);
    const outputTokens = Number(data.eval_count || 0);
    const evalSec = data.eval_duration ? data.eval_duration / 1e9 : 0;
    const loadSec = data.load_duration ? data.load_duration / 1e9 : 0;
    const tokPerSec = evalSec > 0 ? Math.round((outputTokens / evalSec) * 100) / 100 : null;

    return {
      ok: true,
      data: parsed,
      raw,
      telemetry: {
        promptTokens,
        outputTokens,
        loadSec: Math.round(loadSec * 100) / 100,
        evalSec: Math.round(evalSec * 100) / 100,
        tokPerSec,
        durationMs: Date.now() - started,
      },
      durationMs: Date.now() - started,
    };
  } catch (err) {
    const aborted = err && err.name === 'AbortError';
    return {
      ok: false,
      error: aborted ? `timeout after ${timeoutMs} ms` : (err.message || String(err)),
      durationMs: Date.now() - started,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function runDeepOllamaAnalysis({ dossier, assessment, emit }) {
  const url = process.env.BMR_DEMO_OLLAMA_URL;
  const model = process.env.BMR_DEMO_OLLAMA_MODEL || 'qwen3.5:2b-q4_K_M';

  if (!url) {
    const meta = {
      status: 'skipped',
      model: null,
      durationMs: 0,
      categoriesAnalyzed: 0,
      questionsCovered: 0,
      promptTokens: 0,
      outputTokens: 0,
      reason: 'BMR_DEMO_OLLAMA_URL not configured',
    };
    emit({
      type: 'stage',
      id: 'ai',
      status: 'skipped',
      durationMs: 0,
      message: 'Ollama not configured — using structured deterministic audit report',
      meta,
    });
    return { analysis: null, summary: null, meta };
  }

  const started = Date.now();
  const systemPrompt =
    'You are a senior Big-4 business health auditor. Use ONLY the verified numbers below. Never invent metrics. Return concise JSON.';

  const pillarLine = dossier.categories
    .map((c) => `${c.id}:${c.score == null ? 'NA' : c.score}(${c.assessed}/10)`)
    .join(', ');

  const weakLines = (assessment && assessment.weak ? assessment.weak : [])
    .slice(0, 6)
    .map((q) => `${q.text}=${fmtValue(q.value, q.unit)}`)
    .join('; ');

  const strongLines = (assessment && assessment.strong ? assessment.strong : [])
    .slice(0, 4)
    .map((q) => `${q.text}=${fmtValue(q.value, q.unit)}`)
    .join('; ');

  const prompt = [
    `Business: ${dossier.businessName} | Score: ${dossier.overallScore}/100 (${dossier.overallBand}) | Verified: ${dossier.assessedCount}/100`,
    `Pillars: ${pillarLine}`,
    `Weaknesses: ${weakLines || 'None'}`,
    `Strengths: ${strongLines || 'None'}`,
    `Write concise JSON (under 220 words total): executive_verdict (2 crisp sentences), financial_insight (1-2 sentences), operations_risk_insight (1-2 sentences), top_strengths (3 short bullets), critical_risks (3 short bullets), priority_action (1 concrete 30-day step).`,
  ].join('\n');

  emit({
    type: 'stage',
    id: 'ai',
    status: 'running',
    model,
    message: `Calling single model ${model} (${dossier.assessedCount}/100 verified checkpoints)...`,
    meta: { model, totalCategories: dossier.categories.length, totalQuestions: dossier.totalQuestions },
  });

  const res = await callOllamaChat({
    url,
    model,
    system: systemPrompt,
    prompt,
    schema: AUDIT_SYNTHESIS_SCHEMA,
    timeoutMs: 180000,
    numPredict: 420,
  });

  const durationMs = Date.now() - started;
  if (!res.ok) {
    const meta = {
      status: 'error',
      model,
      durationMs,
      categoriesAnalyzed: 0,
      questionsCovered: 0,
      promptTokens: 0,
      outputTokens: 0,
      error: res.error,
    };
    emit({
      type: 'stage',
      id: 'ai',
      status: 'error',
      durationMs,
      model,
      message: `Ollama failed (${res.error}); continuing with deterministic report`,
      meta,
    });
    return { analysis: null, summary: null, meta };
  }

  const d = res.data;
  const categoryInsights = {};
  if (d.financial_insight) {
    categoryInsights.financial = {
      category_summary: d.financial_insight,
      key_finding: (d.critical_risks && d.critical_risks[0]) || d.financial_insight,
      risk_level: 'High',
      action_recommendation: d.priority_action || 'Stabilize cash runway and gross margins.',
      horizon: '0-30 days',
    };
  }
  if (d.operations_risk_insight) {
    categoryInsights.risk = {
      category_summary: d.operations_risk_insight,
      key_finding: (d.critical_risks && d.critical_risks[1]) || d.operations_risk_insight,
      risk_level: 'High',
      action_recommendation: d.priority_action || 'Institute formal risk controls and SOPs.',
      horizon: '0-30 days',
    };
  }

  const meta = {
    status: 'done',
    model,
    durationMs,
    categoriesAnalyzed: 10,
    questionsCovered: dossier.assessedCount,
    factsSent: dossier.assessedCount,
    promptTokens: res.telemetry.promptTokens,
    outputTokens: res.telemetry.outputTokens,
    avgTokPerSec: res.telemetry.tokPerSec,
  };

  emit({
    type: 'stage',
    id: 'ai',
    status: 'done',
    durationMs,
    model,
    summary: d.executive_verdict,
    message: `Ollama (${model}) complete | ${res.telemetry.promptTokens} in / ${res.telemetry.outputTokens} out tokens @ ${res.telemetry.tokPerSec} tok/s in ${(durationMs / 1000).toFixed(1)}s`,
    meta,
  });

  return {
    analysis: {
      mode: 'ollama',
      model,
      categories: categoryInsights,
      synthesis: {
        executive_verdict: d.executive_verdict,
        top_strengths: Array.isArray(d.top_strengths) ? d.top_strengths : [],
        critical_risks: Array.isArray(d.critical_risks) ? d.critical_risks : [],
      },
      calls: [{
        batch: `Single-Model Executive Audit (${model})`,
        promptPreview: prompt,
        rawOutput: res.raw,
        ...res.telemetry,
      }],
    },
    summary: d.executive_verdict,
    meta,
  };
}

module.exports = {
  buildBusinessDossier,
  runDeepOllamaAnalysis,
};
