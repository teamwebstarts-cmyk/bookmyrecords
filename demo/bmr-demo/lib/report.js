'use strict';

// 5-Page Executive Business Health Audit Report (Big-4 / Consulting Deck style).
// - Zero document-processing / parser noise in customer output
// - Zero internal 100-question IDs or appendix leaks
// - Inline SVG charts (radial score gauge, 10-pillar scorecard, financial profile, risk matrix)
// - Integrates deep Ollama 10-category + synthesis insights when available

const {
  esc,
  fmtInrCompact,
  fmtValue,
  CURATED_KPIS,
  CATEGORY_ACTIONS,
  scoreColor,
  buildRadialGaugeSvg,
  buildPillarBarChartSvg,
  buildFinancialProfileSvg,
  buildRiskMatrixSvg,
} = require('./report-helpers');

function bandBadge(score, bandText) {
  const s = typeof score === 'number' ? score : null;
  let cls = 'badge-neutral';
  if (s != null) {
    if (s >= 80) cls = 'badge-strong';
    else if (s >= 65) cls = 'badge-moderate';
    else if (s >= 50) cls = 'badge-warn';
    else cls = 'badge-critical';
  }
  return `<span class="badge ${cls}">${esc(bandText || 'Not Assessed')}</span>`;
}

function riskBadge(level) {
  const l = String(level || 'Moderate').toLowerCase();
  let cls = 'badge-moderate';
  if (l === 'low') cls = 'badge-strong';
  else if (l === 'high') cls = 'badge-warn';
  else if (l === 'critical') cls = 'badge-critical';
  return `<span class="badge ${cls}">${esc(level || 'Moderate')} Risk</span>`;
}

function fallbackCategoryInsight(cat, weakList, strongList) {
  const catWeak = (weakList || []).filter((q) => q.category_id === cat.id);
  const catStrong = (strongList || []).filter((q) => q.category_id === cat.id);
  const s = cat.score;
  const risk_level = s == null ? 'Moderate' : s >= 75 ? 'Low' : s >= 55 ? 'Moderate' : s >= 40 ? 'High' : 'Critical';
  const horizon = risk_level === 'Critical' || risk_level === 'High' ? '0-30 days' : risk_level === 'Moderate' ? '30-60 days' : '60-90 days';

  let category_summary = `${cat.name} achieved ${s == null ? 'an unassessed rating' : s.toFixed(1) + ' / 100 (' + cat.band + ')'} across ${cat.assessed} of ${cat.questions.length} verified checkpoints.`;
  if (catWeak.length > 0) {
    category_summary += ` Primary attention is needed on ${catWeak[0].text.toLowerCase()} (${fmtValue(catWeak[0].value, catWeak[0].unit)}).`;
  } else if (catStrong.length > 0) {
    category_summary += ` Verified controls show strength in ${catStrong[0].text.toLowerCase()}.`;
  }

  const key_finding = catWeak.length > 0
    ? `${catWeak[0].text}: ${fmtValue(catWeak[0].value, catWeak[0].unit)}`
    : (catStrong.length > 0 ? `${catStrong[0].text}: ${fmtValue(catStrong[0].value, catStrong[0].unit)}` : `${cat.assessed}/${cat.questions.length} checkpoints verified`);

  return {
    category_summary,
    key_finding,
    risk_level,
    action_recommendation: CATEGORY_ACTIONS[cat.id] || 'Review controls and establish monthly tracking.',
    horizon,
  };
}

function renderDomainCard(cat, aiCategories, weakList, strongList) {
  const ai = aiCategories && aiCategories[cat.id] ? aiCategories[cat.id] : null;
  const ins = ai || fallbackCategoryInsight(cat, weakList, strongList);
  return `<div class="domain-card">
    <div class="domain-head">
      <div>
        <div class="domain-title">${esc(cat.name)}</div>
        <div class="domain-sub">${cat.assessed} of ${cat.questions.length} checkpoints verified</div>
      </div>
      <div class="domain-score-wrap">
        <span class="domain-score" style="color:${scoreColor(cat.score)}">${cat.score == null ? '—' : cat.score.toFixed(1)}</span>
        ${riskBadge(ins.risk_level)}
      </div>
    </div>
    <p class="domain-summary">${esc(ins.category_summary)}</p>
    <div class="domain-meta">
      <div><span class="meta-lbl">Key Finding:</span> ${esc(ins.key_finding)}</div>
      <div><span class="meta-lbl">Recommended Action (${esc(ins.horizon || '30-60 days')}):</span> ${esc(ins.action_recommendation)}</div>
    </div>
  </div>`;
}

function buildCustomerReport({ client, facts, assessment, generatedAt }) {
  const name = (client && client.business_name) || facts.company_name || 'Client Business';
  const band = assessment.overallBand;
  const bandLabel = band ? band.band : 'Insufficient Evidence';
  const aiAnalysis = assessment.aiAnalysis || null;
  const aiCategories = aiAnalysis && aiAnalysis.categories ? aiAnalysis.categories : null;
  const aiSynth = aiAnalysis && aiAnalysis.synthesis ? aiAnalysis.synthesis : null;

  const execVerdict = (aiSynth && aiSynth.executive_verdict) || assessment.aiSummary ||
    (assessment.overallScore === null
      ? 'Uploaded business records did not provide sufficient verified evidence to compute a full health score.'
      : `Based on ${assessment.assessedCount} verified business checkpoints across 10 operational and financial pillars, ${name} records an overall Business Health Score of ${assessment.overallScore} / 100 (${bandLabel}). ${assessment.notAssessedCount} checkpoints lacked supporting evidence in the submitted records and were marked Not Assessed without penalty.`);

  const topStrengths = (aiSynth && Array.isArray(aiSynth.top_strengths) && aiSynth.top_strengths.length)
    ? aiSynth.top_strengths.slice(0, 3)
    : assessment.strong.slice(0, 3).map((q) => `${q.text} (${fmtValue(q.value, q.unit)})`);

  const topRisks = (aiSynth && Array.isArray(aiSynth.critical_risks) && aiSynth.critical_risks.length)
    ? aiSynth.critical_risks.slice(0, 3)
    : assessment.weak.slice(0, 3).map((q) => `${q.text} — ${fmtValue(q.value, q.unit)}`);

  // Headline KPIs (Page 1)
  const kpiCards = [
    { label: 'Annual Revenue', value: facts.revenue != null ? fmtInrCompact(facts.revenue) : '—', sub: facts.sales_growth_pct != null ? `${facts.sales_growth_pct}% YoY growth` : 'Reported revenue' },
    { label: 'Net Profit', value: facts.net_profit != null ? fmtInrCompact(facts.net_profit) : '—', sub: facts.net_margin_pct != null ? `${facts.net_margin_pct}% net margin` : 'Bottom-line earnings' },
    { label: 'Cash Runway', value: facts.cash_buffer_months != null ? `${facts.cash_buffer_months} mo` : '—', sub: facts.current_ratio != null ? `Current ratio ${facts.current_ratio}x` : 'Liquidity buffer' },
    { label: 'Debt to Revenue', value: facts.debt_to_revenue_pct != null ? `${facts.debt_to_revenue_pct}%` : '—', sub: facts.debtor_days != null ? `Debtor cycle ${facts.debtor_days} days` : 'Leverage profile' },
  ];

  // Curated KPI table (Page 2) — clean business indicators only
  const kpiRows = CURATED_KPIS
    .filter((k) => facts[k.key] !== undefined && facts[k.key] !== null)
    .map((k) => `<tr><td>${esc(k.label)}</td><td><span class="pill-group">${esc(k.group)}</span></td><td class="num"><strong>${esc(fmtValue(facts[k.key], k.unit))}</strong></td></tr>`)
    .join('') || '<tr><td colspan="3" class="muted">No curated numeric KPIs extracted.</td></tr>';

  const cats = assessment.categories || [];
  const part1Cats = cats.slice(0, 5);
  const part2Cats = cats.slice(5, 10);

  // 3-Horizon Action Plan (Page 5)
  const horizonBuckets = { '0-30 days': [], '30-60 days': [], '60-90 days': [] };
  cats.forEach((cat) => {
    const ins = (aiCategories && aiCategories[cat.id]) || fallbackCategoryInsight(cat, assessment.weak, assessment.strong);
    const h = horizonBuckets[ins.horizon] ? ins.horizon : '30-60 days';
    if (cat.score == null || cat.score < 85 || ins.risk_level !== 'Low') {
      horizonBuckets[h].push({
        pillar: cat.name,
        finding: ins.key_finding,
        action: ins.action_recommendation,
        risk: ins.risk_level,
      });
    }
  });

  const renderHorizon = (title, badgeCls, items, emptyNote) => `
    <div class="horizon-box">
      <div class="horizon-head"><span class="badge ${badgeCls}">${esc(title)}</span></div>
      ${items.length ? `<ul class="horizon-list">${items.slice(0, 4).map((it) =>
        `<li><strong>${esc(it.pillar)}:</strong> ${esc(it.action)} <span class="muted">(${esc(it.finding)})</span></li>`
      ).join('')}</ul>` : `<div class="muted" style="padding:6px 0">${esc(emptyNote)}</div>`}
    </div>`;

  const modeNote = aiAnalysis
    ? `AI Audit Synthesis: ${aiAnalysis.model}`
    : 'Structured Rule-Based Synthesis';

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Business Health Report — ${esc(name)}</title>
<style>
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: 'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif; color: #0F172A; background: #F1F5F9; line-height: 1.5; font-size: 13px; }
  .deck { max-width: 900px; margin: 0 auto; padding: 20px 16px 48px; }
  .page { background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 10px; padding: 28px 32px; margin-bottom: 20px; box-shadow: 0 1px 3px rgba(15,23,42,.05); page-break-after: always; }
  .page:last-child { page-break-after: auto; }
  .masthead { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0F172A; padding-bottom: 16px; margin-bottom: 20px; }
  .brand-kicker { font-size: 10.5px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: #0D9488; margin-bottom: 4px; }
  h1 { margin: 0; font-size: 24px; font-weight: 700; color: #0F172A; letter-spacing: -.01em; }
  .demo-tag { display: inline-block; background: #E0F2FE; color: #0369A1; border-radius: 4px; padding: 2px 7px; font-size: 10px; font-weight: 700; letter-spacing: .05em; vertical-align: middle; margin-left: 8px; }
  .client-meta { text-align: right; font-size: 12px; color: #475569; }
  .client-meta strong { color: #0F172A; font-size: 14px; display: block; margin-bottom: 2px; }
  .hero-grid { display: grid; grid-template-columns: 170px 1fr; gap: 24px; align-items: center; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 10px; padding: 18px 20px; margin-bottom: 20px; }
  .verdict-title { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: #475569; margin-bottom: 6px; }
  .verdict-text { margin: 0 0 10px; font-size: 13.5px; color: #1E293B; }
  .coverage-bar { height: 7px; background: #E2E8F0; border-radius: 99px; overflow: hidden; margin-top: 6px; }
  .coverage-fill { height: 100%; background: #0D9488; }
  .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 20px; }
  .kpi-card { border: 1px solid #E2E8F0; border-top: 3px solid #0F172A; border-radius: 8px; padding: 12px 14px; background: #FFFFFF; }
  .kpi-lbl { font-size: 11px; font-weight: 600; color: #64748B; text-transform: uppercase; letter-spacing: .04em; }
  .kpi-val { font-size: 21px; font-weight: 700; color: #0F172A; margin: 4px 0 2px; }
  .kpi-sub { font-size: 11.5px; color: #475569; }
  .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  .panel { border: 1px solid #E2E8F0; border-radius: 8px; padding: 14px 16px; background: #FAFAFA; }
  .panel h3 { margin: 0 0 8px; font-size: 13px; font-weight: 700; color: #0F172A; text-transform: uppercase; letter-spacing: .04em; }
  .clean-list { margin: 0; padding-left: 16px; }
  .clean-list li { margin-bottom: 6px; font-size: 12.5px; color: #1E293B; }
  .page-head { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 1px solid #CBD5E1; padding-bottom: 8px; margin-bottom: 16px; }
  .page-head h2 { margin: 0; font-size: 17px; font-weight: 700; color: #0F172A; }
  .page-num { font-size: 11px; font-weight: 600; color: #64748B; text-transform: uppercase; letter-spacing: .05em; }
  .chart-box { border: 1px solid #E2E8F0; border-radius: 8px; padding: 14px 16px; margin-bottom: 16px; background: #FFFFFF; }
  .chart-title { font-size: 12px; font-weight: 700; color: #334155; text-transform: uppercase; letter-spacing: .05em; margin-bottom: 8px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { padding: 7px 10px; border-bottom: 1px solid #E2E8F0; text-align: left; }
  th { background: #F8FAFC; font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; color: #475569; }
  td.num { text-align: right; font-variant-numeric: tabular-nums; }
  .pill-group { display: inline-block; background: #F1F5F9; color: #475569; padding: 1px 6px; border-radius: 4px; font-size: 10.5px; }
  .domain-grid { display: grid; grid-template-columns: 1fr; gap: 11px; }
  .domain-card { border: 1px solid #E2E8F0; border-left: 4px solid #0F172A; border-radius: 6px; padding: 11px 14px; background: #FFFFFF; }
  .domain-head { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 6px; }
  .domain-title { font-size: 14px; font-weight: 700; color: #0F172A; }
  .domain-sub { font-size: 11px; color: #64748B; }
  .domain-score-wrap { display: flex; align-items: center; gap: 8px; }
  .domain-score { font-size: 18px; font-weight: 700; }
  .domain-summary { margin: 0 0 6px; font-size: 12.5px; color: #1E293B; }
  .domain-meta { font-size: 11.5px; color: #334155; background: #F8FAFC; padding: 7px 10px; border-radius: 5px; display: grid; gap: 3px; }
  .meta-lbl { font-weight: 700; color: #0F172A; }
  .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 10.5px; font-weight: 700; }
  .badge-strong { background: #D1FAE5; color: #065F46; }
  .badge-moderate { background: #E0F2FE; color: #0369A1; }
  .badge-warn { background: #FEF3C7; color: #92400E; }
  .badge-critical { background: #FEE2E2; color: #991B1B; }
  .badge-neutral { background: #F1F5F9; color: #475569; }
  .horizon-box { border: 1px solid #E2E8F0; border-radius: 8px; padding: 12px 16px; margin-bottom: 12px; background: #FFFFFF; }
  .horizon-head { margin-bottom: 6px; }
  .horizon-list { margin: 4px 0 0; padding-left: 18px; font-size: 12.5px; }
  .horizon-list li { margin-bottom: 5px; }
  .footnote { margin-top: 16px; padding: 12px 14px; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; font-size: 11.5px; color: #475569; }
  .muted { color: #64748B; }
  @media print {
    body { background: #FFFFFF; }
    .deck { padding: 0; max-width: none; }
    .page { border: none; box-shadow: none; margin: 0; padding: 8px 4px; }
  }
</style></head>
<body><div class="deck">

  <!-- PAGE 1: EXECUTIVE COVER & HEALTH VERDICT -->
  <div class="page">
    <div class="masthead">
      <div>
        <div class="brand-kicker">BookMyRecords Advisory · Executive Audit</div>
        <h1>Business Health Report <span class="demo-tag">DEMO PREVIEW</span></h1>
      </div>
      <div class="client-meta">
        <strong>${esc(name)}</strong>
        ${client && client.contact_name ? esc(client.contact_name) + '<br>' : ''}
        ${client && client.uen ? 'GSTIN/UEN: ' + esc(client.uen) + '<br>' : ''}
        Date: ${esc(generatedAt)}
      </div>
    </div>

    <div class="hero-grid">
      <div style="text-align:center">${buildRadialGaugeSvg(assessment.overallScore, bandLabel)}</div>
      <div>
        <div class="verdict-title">Executive Verdict</div>
        <p class="verdict-text">${esc(execVerdict)}</p>
        <div style="display:flex;justify-content:space-between;font-size:11.5px;color:#475569">
          <span>Verified Checkpoints: <strong>${assessment.assessedCount} / ${assessment.totalQuestions}</strong> (${assessment.coveragePct}%)</span>
          <span>Not Assessed (No Penalty): <strong>${assessment.notAssessedCount}</strong></span>
        </div>
        <div class="coverage-bar"><div class="coverage-fill" style="width:${assessment.coveragePct}%"></div></div>
      </div>
    </div>

    <div class="kpi-grid">
      ${kpiCards.map((k) => `<div class="kpi-card">
        <div class="kpi-lbl">${esc(k.label)}</div>
        <div class="kpi-val">${esc(k.value)}</div>
        <div class="kpi-sub">${esc(k.sub)}</div>
      </div>`).join('')}
    </div>

    <div class="two-col">
      <div class="panel">
        <h3>Key Verified Strengths</h3>
        <ul class="clean-list">
          ${(topStrengths.length ? topStrengths : ['Core financial records submitted for review.']).map((s) => `<li>${esc(s)}</li>`).join('')}
        </ul>
      </div>
      <div class="panel">
        <h3>Priority Risk Areas</h3>
        <ul class="clean-list">
          ${(topRisks.length ? topRisks : ['No critical gaps identified from submitted evidence.']).map((r) => `<li>${esc(r)}</li>`).join('')}
        </ul>
      </div>
    </div>
  </div>

  <!-- PAGE 2: 10-PILLAR MATURITY SCORECARD & FINANCIAL SNAPSHOT -->
  <div class="page">
    <div class="page-head">
      <h2>1. Business Pillar Scorecard &amp; Financial Snapshot</h2>
      <span class="page-num">Page 2 of 5</span>
    </div>

    <div class="chart-box">
      <div class="chart-title">10-Pillar Maturity Index (0–100 Scale vs. 75 Target Benchmark)</div>
      ${buildPillarBarChartSvg(cats)}
    </div>

    ${buildFinancialProfileSvg(facts) ? `<div class="chart-box">
      <div class="chart-title">Profitability &amp; Cost Structure Ratios</div>
      ${buildFinancialProfileSvg(facts)}
    </div>` : ''}

    <div class="chart-box" style="margin-bottom:0">
      <div class="chart-title">Verified Financial &amp; Operational Indicators</div>
      <table>
        <thead><tr><th>Business Indicator</th><th>Domain</th><th style="text-align:right">Verified Figure</th></tr></thead>
        <tbody>${kpiRows}</tbody>
      </table>
    </div>
  </div>

  <!-- PAGE 3: DOMAIN DEEP-DIVE (PART 1) -->
  <div class="page">
    <div class="page-head">
      <h2>2. Domain Analysis — Finance, Sales, Inventory &amp; Compliance</h2>
      <span class="page-num">Page 3 of 5</span>
    </div>
    <div class="domain-grid">
      ${part1Cats.map((c) => renderDomainCard(c, aiCategories, assessment.weak, assessment.strong)).join('')}
    </div>
  </div>

  <!-- PAGE 4: DOMAIN DEEP-DIVE (PART 2) & RISK MATRIX -->
  <div class="page">
    <div class="page-head">
      <h2>3. Domain Analysis — People, Operations, Tech &amp; Risk Matrix</h2>
      <span class="page-num">Page 4 of 5</span>
    </div>
    <div class="domain-grid" style="margin-bottom:16px">
      ${part2Cats.map((c) => renderDomainCard(c, aiCategories, assessment.weak, assessment.strong)).join('')}
    </div>
    <div class="chart-box" style="margin-bottom:0">
      <div class="chart-title">Risk Exposure &amp; Remediation Matrix</div>
      ${buildRiskMatrixSvg(assessment.weak)}
    </div>
  </div>

  <!-- PAGE 5: 90-DAY PRIORITIZED ACTION ROADMAP -->
  <div class="page">
    <div class="page-head">
      <h2>4. Prioritized 90-Day Action Plan &amp; Audit Basis</h2>
      <span class="page-num">Page 5 of 5</span>
    </div>

    ${renderHorizon('Phase 1: Immediate Stabilization (0–30 Days)', 'badge-critical', horizonBuckets['0-30 days'], 'No immediate critical interventions required.')}
    ${renderHorizon('Phase 2: Process & Working Capital Tightening (30–60 Days)', 'badge-warn', horizonBuckets['30-60 days'], 'Maintain existing monthly review cadences.')}
    ${renderHorizon('Phase 3: Systems, Scale & Governance (60–90 Days)', 'badge-moderate', horizonBuckets['60-90 days'], 'Continue strategic growth initiatives.')}

    <div class="footnote">
      <strong>Audit Basis &amp; Confidentiality Note:</strong> This report summarizes verified findings across 10 business pillars (${esc(modeNote)}). Checkpoints lacking supporting evidence in submitted records were marked <em>Not Assessed</em> and excluded from penalty calculations. Internal audit checklists and raw question-level scores are omitted from this executive deliverable.
    </div>
  </div>

</div></body></html>`;
}

module.exports = { buildCustomerReport, fmtValue, esc };
