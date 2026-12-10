'use strict';

/**
 * Scoring engine. No model calls.
 *
 * Each question carries 1 point. A rating from 1 to 4 maps to
 *   pointsEarned = ((rating - 1) / 3) * points
 * so the whole assessment is out of 100. Same maths the existing
 * api/checkup/score.js uses, just with 10 categories of 10 instead of 6 pillars.
 */

const RISK_BANDS = [
  { min: 80, band: 'Strong', colour: '#1e7a46', note: 'Business looks well run. Keep the discipline going and fix the few weak spots.' },
  { min: 60, band: 'Moderate', colour: '#b8860b', note: 'Mostly stable, but some gaps are pulling the score down. Worth fixing this quarter.' },
  { min: 40, band: 'Vulnerable', colour: '#c05621', note: 'Several weak areas. Without action these turn into cash and compliance problems.' },
  { min: 0, band: 'Critical', colour: '#b91c1c', note: 'Serious gaps across the board. Needs attention now, not next year.' },
];

function band(score) {
  return RISK_BANDS.find((b) => score >= b.min) || RISK_BANDS[RISK_BANDS.length - 1];
}

/** Turn a raw number into a 1–4 rating using the question's cuts. */
function rateMetric(value, direction, cuts) {
  if (value === null || value === undefined) return null;
  if (direction === 'boolean') return value ? 4 : 1;
  if (direction === 'recorded') return 3;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const [c1, c2, c3] = cuts;
  if (direction === 'up') {
    if (n < c1) return 1;
    if (n < c2) return 2;
    if (n < c3) return 3;
    return 4;
  }
  // down: lower is better
  if (n > c3) return 1;
  if (n > c2) return 2;
  if (n > c1) return 3;
  return 4;
}

function resolve(question, facts, sources, form) {
  const r = question.resolver;

  if (r.kind === 'metric') {
    const value = facts[r.metric];
    if (value === undefined || value === null) {
      return { rating: 1, source: 'assumed', value: null, note: 'No data found in the uploaded documents' };
    }
    const rating = rateMetric(value, r.direction, r.cuts || []);
    if (rating === null) {
      return { rating: 1, source: 'assumed', value, note: 'Value could not be read' };
    }
    return { rating, source: 'derived', value, note: sources[r.metric] || 'computed from uploaded documents' };
  }

  if (r.kind === 'presence') {
    const found = facts['has_' + r.doc] === true || facts[r.doc] === true;
    return {
      rating: found ? 4 : 1,
      source: 'presence',
      value: found,
      note: found ? 'Document provided' : 'Document not provided',
    };
  }

  if (r.kind === 'form') {
    const raw = form ? form[r.field] : undefined;
    if (raw === undefined || raw === null || raw === '') {
      return { rating: 1, source: 'assumed', value: null, note: 'Not answered in the intake form' };
    }
    let rating;
    if (typeof raw === 'number') rating = Math.max(1, Math.min(4, Math.round(raw)));
    else if (raw === true) rating = 4;
    else if (raw === false) rating = 1;
    else rating = 2;
    return { rating, source: 'client', value: raw, note: 'From the customer intake form' };
  }

  return { rating: 1, source: 'assumed', value: null, note: 'No evidence available' };
}

function calculateScore(questions, facts, sources, form) {
  const breakdown = [];
  const byCategory = new Map();

  for (const question of questions) {
    const res = resolve(question, facts, sources, form);
    const pointsEarned = Math.round((((res.rating - 1) / 3) * question.points) * 100) / 100;
    const row = {
      id: question.id,
      number: question.number,
      category_id: question.category_id,
      category_name: question.category_name,
      text: question.text,
      dataSource: question.dataSource,
      rating: res.rating,
      points: question.points,
      pointsEarned,
      source: res.source,
      value: res.value,
      unit: question.resolver.unit || null,
      note: res.note,
    };
    breakdown.push(row);

    if (!byCategory.has(question.category_id)) {
      byCategory.set(question.category_id, {
        id: question.category_id,
        name: question.category_name,
        questions: [],
      });
    }
    byCategory.get(question.category_id).questions.push(row);
  }

  const categoryScores = [...byCategory.values()].map((cat) => {
    const earned = cat.questions.reduce((a, q) => a + q.pointsEarned, 0);
    const possible = cat.questions.reduce((a, q) => a + q.points, 0);
    const score = possible ? Math.round((earned / possible) * 1000) / 10 : 0;
    return {
      id: cat.id,
      name: cat.name,
      score,
      earned: Math.round(earned * 100) / 100,
      possible,
      band: band(score).band,
      colour: band(score).colour,
      questions: cat.questions,
    };
  });

  const totalEarned = breakdown.reduce((a, q) => a + q.pointsEarned, 0);
  const totalPossible = breakdown.reduce((a, q) => a + q.points, 0);
  const overall = totalPossible ? Math.round((totalEarned / totalPossible) * 1000) / 10 : 0;

  const sourceCounts = breakdown.reduce((acc, q) => {
    acc[q.source] = (acc[q.source] || 0) + 1;
    return acc;
  }, {});

  return {
    overall_score: overall,
    risk_band: band(overall).band,
    risk_band_details: band(overall),
    category_scores: categoryScores,
    question_breakdown: breakdown,
    answered_from_documents: (sourceCounts.derived || 0) + (sourceCounts.presence || 0),
    answered_from_form: sourceCounts.client || 0,
    assumed_count: sourceCounts.assumed || 0,
    total_questions: breakdown.length,
    source_counts: sourceCounts,
  };
}

module.exports = { calculateScore, rateMetric, band, RISK_BANDS };
