'use strict';

/**
 * Report builder. Takes the scored assessment and writes a Markdown and a
 * standalone HTML report. Eight sections, same shape every time.
 */

const { questionNarrative, categoryNarrative, execSummary, RATING_COLOUR, RATING_WORD, formatValue } = require('./narrative');

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function money(n) {
  if (n == null || !Number.isFinite(Number(n))) return '—';
  return '₹' + Number(n).toLocaleString('en-IN');
}

function buildMarkdown(ctx) {
  const { client, score, facts, docTypes, generatedAt } = ctx;
  const L = [];
  const b = score.risk_band_details;

  // 1. Cover
  L.push(`# Business Health Report`);
  L.push('');
  L.push(`**Business:** ${client.business_name || facts.company_name || 'Client'}`);
  L.push(`**Contact:** ${client.contact_name || '—'} · ${client.phone || '—'}`);
  if (client.uen || facts.gstin) L.push(`**UEN / GSTIN:** ${client.uen || facts.gstin}`);
  L.push(`**Report date:** ${generatedAt}`);
  L.push('');
  L.push(`## Overall score: ${score.overall_score} / 100 — ${b.band}`);
  L.push('');
  L.push(`> ${b.note}`);
  L.push('');

  // 2. Executive summary
  L.push(`## 1. Executive Summary`);
  L.push('');
  L.push(execSummary(score));
  L.push('');
  const topFinds = [...score.category_scores].sort((a, b) => a.score - b.score).slice(0, 3);
  L.push(`**Top 3 findings:**`);
  topFinds.forEach((c, i) => L.push(`${i + 1}. ${c.name} — ${c.score}/100 (${c.band})`));
  L.push('');

  // 3. Score dashboard
  L.push(`## 2. Score Dashboard`);
  L.push('');
  L.push('| Category | Score | Band |');
  L.push('|---|---|---|');
  for (const c of score.category_scores) L.push(`| ${c.name} | ${c.score}/100 | ${c.band} |`);
  L.push('');

  // 4. Category detail
  L.push(`## 3. Category Detail`);
  L.push('');
  for (const c of score.category_scores) {
    L.push(`### ${c.name} — ${c.score}/100 (${c.band})`);
    L.push('');
    L.push(categoryNarrative(c));
    L.push('');
    const weak = c.questions.filter((q) => q.rating <= 2);
    if (weak.length) {
      L.push(`Weak points:`);
      for (const q of weak) L.push(`- ${q.text} — ${q.rating}/4`);
      L.push('');
    }
  }

  // 5. Red flags / priority actions
  L.push(`## 4. Red Flags & Priority Actions`);
  L.push('');
  const flags = score.question_breakdown
    .filter((q) => q.rating <= 2)
    .sort((a, b) => a.rating - b.rating)
    .slice(0, 10);
  if (!flags.length) {
    L.push('Koi major red flag nahi mila.');
  } else {
    L.push('| # | Issue | Value | Source | Action |');
    L.push('|---|---|---|---|---|');
    flags.forEach((q, i) => {
      const n = questionNarrative(q, findQuestion(q.id));
      L.push(`| ${i + 1} | ${q.text} | ${formatValue(q.value, q.unit)} | ${q.note} | ${n.action} |`);
    });
  }
  L.push('');

  // 6. Question appendix
  L.push(`## 5. Question Appendix (all ${score.total_questions})`);
  L.push('');
  L.push('| # | Question | Rating | Source | Why | Action |');
  L.push('|---|---|---|---|---|---|');
  for (const q of score.question_breakdown) {
    const n = questionNarrative(q, findQuestion(q.id));
    L.push(`| ${q.number} | ${q.text} | ${q.rating}/4 (${n.rating_word}) | ${q.source} | ${n.why} | ${n.action} |`);
  }
  L.push('');

  // 7. Data accuracy note
  L.push(`## 6. Data Accuracy Note`);
  L.push('');
  const pct = Math.round((score.answered_from_documents / score.total_questions) * 100);
  L.push(`${score.answered_from_documents} of ${score.total_questions} questions (${pct}%) were answered straight from the uploaded documents. ${score.answered_from_form} came from the intake form. ${score.assumed_count} had no data, so they were rated at the floor and marked "assumed".`);
  L.push('');
  L.push('Documents read:');
  for (const d of docTypes) L.push(`- ${d.source} — ${d.type}`);
  L.push('');
  L.push('_Yeh report documents me mile numbers pe based hai. Jo cheez nahi mili, use "assumed" mark kiya gaya hai — usse final decision se pehle verify kar lo._');
  L.push('');

  // 8. Next steps
  L.push(`## 7. Next Steps`);
  L.push('');
  const weakest = [...score.category_scores].sort((a, b) => a.score - b.score).slice(0, 3);
  weakest.forEach((c, i) => L.push(`${i + 1}. **${c.name}** — ${c.band}. ${categoryNarrative(c)}`));
  L.push('');
  L.push('In areas pe kaam karne ke liye BMR ki team se baat karo.');
  L.push('');

  return L.join('\n');
}

function buildHtml(ctx) {
  const { client, score, docTypes, generatedAt } = ctx;
  const b = score.risk_band_details;
  const bars = score.category_scores.map((c) => `
    <div class="bar-row">
      <div class="bar-label">${esc(c.name)}</div>
      <div class="bar-track"><div class="bar-fill" style="width:${c.score}%;background:${c.colour}"></div></div>
      <div class="bar-score">${c.score}</div>
    </div>`).join('');

  const flags = score.question_breakdown.filter((q) => q.rating <= 2).sort((a, b) => a.rating - b.rating).slice(0, 10);
  const flagRows = flags.map((q, i) => {
    const n = questionNarrative(q, findQuestion(q.id));
    return `<tr><td>${i + 1}</td><td>${esc(q.text)}</td><td>${esc(formatValue(q.value, q.unit))}</td><td class="muted">${esc(q.note)}</td><td>${esc(n.action)}</td></tr>`;
  }).join('');

  const appendix = score.question_breakdown.map((q) => {
    const n = questionNarrative(q, findQuestion(q.id));
    return `<tr>
      <td>${q.number}</td>
      <td>${esc(q.text)}<div class="muted">${esc(q.dataSource)}</div></td>
      <td><span class="pill" style="background:${n.rating_colour}">${q.rating}/4 ${n.rating_word}</span></td>
      <td>${esc(q.source)}</td>
      <td>${esc(n.why)}</td>
      <td>${esc(n.action)}</td>
    </tr>`;
  }).join('');

  const catBlocks = score.category_scores.map((c) => {
    const weak = c.questions.filter((q) => q.rating <= 2);
    return `<div class="cat">
      <h3>${esc(c.name)} <span class="pill" style="background:${c.colour}">${c.score}/100 ${c.band}</span></h3>
      <p>${esc(categoryNarrative(c))}</p>
      ${weak.length ? `<ul>${weak.map((q) => `<li>${esc(q.text)} — ${q.rating}/4</li>`).join('')}</ul>` : ''}
    </div>`;
  }).join('');

  const docList = docTypes.map((d) => `<li>${esc(d.source)} — <span class="muted">${esc(d.type)}</span></li>`).join('');
  const pct = Math.round((score.answered_from_documents / score.total_questions) * 100);

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Business Health Report — ${esc(client.business_name || 'Client')}</title>
<style>
  :root{--ink:#1a1a1a;--muted:#6b7280;--line:#e5e7eb;--bg:#f7f7f5}
  *{box-sizing:border-box}
  body{margin:0;font-family:'Segoe UI',system-ui,-apple-system,sans-serif;color:var(--ink);background:var(--bg);line-height:1.55}
  .wrap{max-width:960px;margin:0 auto;padding:32px 24px 80px}
  .cover{background:#111;color:#fff;border-radius:14px;padding:36px 32px}
  .cover h1{margin:0 0 6px;font-size:30px;letter-spacing:-.02em}
  .cover .meta{color:#b9b9b9;font-size:14px;margin-top:14px}
  .score-big{font-size:64px;font-weight:700;line-height:1;margin:18px 0 4px}
  .band{display:inline-block;padding:6px 14px;border-radius:999px;font-weight:600;font-size:14px;color:#fff;background:${b.colour}}
  section{background:#fff;border:1px solid var(--line);border-radius:14px;padding:26px 28px;margin-top:22px}
  h2{margin:0 0 14px;font-size:20px;letter-spacing:-.01em}
  h3{font-size:16px;margin:22px 0 6px}
  .muted{color:var(--muted);font-size:12.5px}
  table{width:100%;border-collapse:collapse;font-size:13.5px;margin-top:10px}
  th,td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);vertical-align:top}
  th{background:#fafafa;font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted)}
  .pill{display:inline-block;padding:2px 9px;border-radius:999px;color:#fff;font-size:11.5px;font-weight:600;white-space:nowrap}
  .bar-row{display:flex;align-items:center;gap:12px;margin:7px 0}
  .bar-label{width:230px;font-size:13.5px}
  .bar-track{flex:1;height:12px;background:#eee;border-radius:999px;overflow:hidden}
  .bar-fill{height:100%;border-radius:999px}
  .bar-score{width:44px;text-align:right;font-variant-numeric:tabular-nums;font-weight:600}
  .cat{border-top:1px solid var(--line);padding-top:8px}
  .cat:first-of-type{border-top:0}
  ul{margin:6px 0 0;padding-left:20px}
  .note{background:#fff8e6;border:1px solid #f0dca0;border-radius:10px;padding:12px 14px;font-size:13.5px}
</style></head>
<body><div class="wrap">
  <div class="cover">
    <h1>Business Health Report</h1>
    <div>${esc(client.business_name || 'Client')}${client.contact_name ? ' · ' + esc(client.contact_name) : ''}</div>
    <div class="score-big">${score.overall_score}<span style="font-size:22px;color:#888"> / 100</span></div>
    <span class="band">${esc(b.band)}</span>
    <div class="meta">Report date: ${esc(generatedAt)}${client.phone ? ' · ' + esc(client.phone) : ''}${(client.uen || '') ? ' · UEN ' + esc(client.uen) : ''}</div>
  </div>

  <section>
    <h2>1. Executive Summary</h2>
    <p>${esc(execSummary(score))}</p>
  </section>

  <section>
    <h2>2. Score Dashboard</h2>
    ${bars}
  </section>

  <section>
    <h2>3. Category Detail</h2>
    ${catBlocks}
  </section>

  <section>
    <h2>4. Red Flags &amp; Priority Actions</h2>
    ${flags.length ? `<table><thead><tr><th>#</th><th>Issue</th><th>Value</th><th>Source</th><th>Action</th></tr></thead><tbody>${flagRows}</tbody></table>` : '<p>Koi major red flag nahi mila.</p>'}
  </section>

  <section>
    <h2>5. Question Appendix (all ${score.total_questions})</h2>
    <table><thead><tr><th>#</th><th>Question</th><th>Rating</th><th>Source</th><th>Why</th><th>Action</th></tr></thead><tbody>${appendix}</tbody></table>
  </section>

  <section>
    <h2>6. Data Accuracy Note</h2>
    <p>${score.answered_from_documents} of ${score.total_questions} questions (${pct}%) were answered straight from the uploaded documents. ${score.answered_from_form} came from the intake form. ${score.assumed_count} had no data and were rated at the floor.</p>
    <div class="note">Yeh report documents me mile numbers pe based hai. Jo cheez nahi mili, use "assumed" mark kiya gaya hai — final decision se pehle verify kar lo.</div>
    <h3>Documents read</h3>
    <ul>${docList}</ul>
  </section>

  <section>
    <h2>7. Next Steps</h2>
    <ul>${[...score.category_scores].sort((a, b) => a.score - b.score).slice(0, 3).map((c) => `<li><strong>${esc(c.name)}</strong> — ${esc(c.band)}. ${esc(categoryNarrative(c))}</li>`).join('')}</ul>
  </section>
</div></body></html>`;
}

// The question definitions are needed for the resolver metadata at render time.
let QUESTION_INDEX = null;
function findQuestion(id) {
  if (!QUESTION_INDEX) {
    QUESTION_INDEX = new Map(require('./questions').questions.map((q) => [q.id, q]));
  }
  return QUESTION_INDEX.get(id);
}

module.exports = { buildMarkdown, buildHtml };
