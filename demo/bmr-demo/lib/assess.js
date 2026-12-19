'use strict';

// Demo assessment layer. Reuses the existing 100-question definitions and
// extractor from tools/bmr-engine, but adds:
//   - explicit verified vs not_assessed status (missing evidence is NOT penalised)
//   - fixes for descending threshold cuts on 'down' metrics
//   - evidence source per question

const path = require('path');
const engineDir = path.join(__dirname, '..', '..', '..', 'tools', 'bmr-engine');
const { questions } = require(path.join(engineDir, 'questions.js'));
const { rateMetric, band } = require(path.join(engineDir, 'score.js'));

const RATING_WORD = { 1: 'Critical gap', 2: 'Weak', 3: 'Adequate', 4: 'Strong' };

function normalizeCuts(question, fixedCuts) {
  const r = question.resolver;
  if (!r || r.kind !== 'metric' || r.direction !== 'down') return (r && r.cuts) || [];
  const cuts = r.cuts || [];
  if (cuts.length === 3 && cuts[0] <= cuts[1] && cuts[1] <= cuts[2]) return cuts;
  const fixed = [...cuts].sort((a, b) => a - b);
  fixedCuts.push({ id: question.id, number: question.number, metric: r.metric, original: cuts, fixed });
  return fixed;
}

function resolveQuestion(question, facts, sources, form, fixedCuts) {
  const r = question.resolver || {};
  const base = {
    id: question.id,
    number: question.number,
    category_id: question.category_id,
    category_name: question.category_name,
    text: question.text,
    dataSource: question.dataSource,
    evidenceKind: r.kind,
    metric: r.metric || r.doc || r.field || null,
  };

  if (r.kind === 'metric') {
    const value = facts[r.metric];
    const unit = r.unit || null;
    if (value === undefined || value === null) {
      return {
        ...base, status: 'not_assessed', rating: null, ratingWord: null, value: null, unit,
        source: null, note: 'No evidence found in uploaded documents',
      };
    }
    const cuts = normalizeCuts(question, fixedCuts);
    const rating = rateMetric(value, r.direction, cuts);
    if (rating === null) {
      return {
        ...base, status: 'not_assessed', rating: null, ratingWord: null, value, unit,
        source: sources[r.metric] || null, note: 'Value found but could not be scored (non-numeric)',
      };
    }
    return {
      ...base, status: 'verified', rating, ratingWord: RATING_WORD[rating], value, unit,
      source: sources[r.metric] || 'derived (computed from uploaded documents)',
      note: sources[r.metric] ? `Extracted from ${sources[r.metric]}` : 'Derived from uploaded documents',
    };
  }

  if (r.kind === 'presence') {
    const found = facts['has_' + r.doc] === true || facts[r.doc] === true;
    if (!found) {
      return {
        ...base, status: 'not_assessed', rating: null, ratingWord: null, value: null, unit: null,
        source: null, note: `Supporting document not provided (${r.doc})`,
      };
    }
    return {
      ...base, status: 'verified', rating: 4, ratingWord: RATING_WORD[4], value: true, unit: null,
      source: sources['has_' + r.doc] || sources[r.doc] || null,
      note: 'Supporting document provided',
    };
  }

  if (r.kind === 'form') {
    const raw = form ? form[r.field] : undefined;
    if (raw === undefined || raw === null || raw === '') {
      return {
        ...base, status: 'not_assessed', rating: null, ratingWord: null, value: null, unit: null,
        source: null, note: 'Not answered in intake form',
      };
    }
    let rating;
    if (typeof raw === 'number') rating = Math.max(1, Math.min(4, Math.round(raw)));
    else if (raw === true) rating = 4;
    else if (raw === false) rating = 1;
    else rating = 2;
    return {
      ...base, status: 'verified', rating, ratingWord: RATING_WORD[rating], value: raw, unit: null,
      source: 'intake form', note: 'Customer intake answer',
    };
  }

  return {
    ...base, status: 'not_assessed', rating: null, ratingWord: null, value: null, unit: null,
    source: null, note: 'No resolver defined',
  };
}

function assess({ facts, sources, form }) {
  const fixedCuts = [];
  const rows = questions.map((q) => resolveQuestion(q, facts, sources, form, fixedCuts));
  const assessed = rows.filter((r) => r.status === 'verified' && typeof r.rating === 'number');
  const notAssessed = rows.filter((r) => r.status === 'not_assessed');

  const overall = assessed.length
    ? Math.round((assessed.reduce((a, r) => a + (r.rating - 1) / 3, 0) / assessed.length) * 1000) / 10
    : null;
  const overallBand = overall === null ? null : band(overall);

  const catMap = new Map();
  for (const r of rows) {
    if (!catMap.has(r.category_id)) catMap.set(r.category_id, { id: r.category_id, name: r.category_name, rows: [] });
    catMap.get(r.category_id).rows.push(r);
  }
  const categories = [...catMap.values()].map((cat) => {
    const a = cat.rows.filter((r) => r.status === 'verified' && typeof r.rating === 'number');
    const score = a.length
      ? Math.round((a.reduce((x, r) => x + (r.rating - 1) / 3, 0) / a.length) * 1000) / 10
      : null;
    return {
      id: cat.id,
      name: cat.name,
      score,
      band: score === null ? 'Not assessed' : band(score).band,
      assessed: a.length,
      not_assessed: cat.rows.length - a.length,
      questions: cat.rows,
    };
  });

  const weak = assessed.filter((r) => r.rating <= 2).sort((a, b) => a.rating - b.rating);
  const strong = assessed.filter((r) => r.rating >= 3).sort((a, b) => b.rating - a.rating);

  return {
    totalQuestions: rows.length,
    assessedCount: assessed.length,
    notAssessedCount: notAssessed.length,
    coveragePct: Math.round((assessed.length / rows.length) * 1000) / 10,
    overallScore: overall,
    overallBand: overallBand ? { band: overallBand.band, colour: overallBand.colour, note: overallBand.note } : null,
    categories,
    questions: rows,
    weak,
    strong,
    fixedCuts,
  };
}

module.exports = { assess, resolveQuestion, normalizeCuts, RATING_WORD };
