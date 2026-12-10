'use strict';

// BMR business health assessment engine - orchestrator.
// Deterministic, model-free: documents in, scored Markdown/HTML report out.

const fs = require('fs');
const path = require('path');

const { parseDocument } = require('./parse');
const { extractFacts } = require('./extract');
const { questions } = require('./questions');
const { calculateScore } = require('./score');
const { buildMarkdown, buildHtml } = require('./report');

// documents: array of file paths or { path, buffer } objects.
// client: { business_name, contact_name, phone, uen, form: {...} }
function runPipeline({ documents, client } = {}) {
  const docs = [];
  const errors = [];

  for (const d of documents || []) {
    const filePath = typeof d === 'string' ? d : (d && d.path);
    try {
      const buffer = d && Buffer.isBuffer(d.buffer) ? d.buffer : fs.readFileSync(filePath);
      docs.push(parseDocument(filePath, buffer));
    } catch (err) {
      errors.push({ source: filePath || 'unknown', message: err.message });
    }
  }

  const { facts, sources, docTypes } = extractFacts(docs);
  const score = calculateScore(questions, facts, sources, client && client.form);

  const generatedAt = new Date().toISOString().slice(0, 10);
  const ctx = { client: client || {}, score, facts, sources, docTypes, generatedAt };

  return {
    facts,
    sources,
    docTypes,
    score,
    errors,
    markdown: buildMarkdown(ctx),
    html: buildHtml(ctx),
    ctx,
  };
}

// Convenience: read every regular file in a directory (non-recursive).
function runPipelineFromDir(dir, client) {
  const files = fs
    .readdirSync(dir)
    .filter((f) => !f.startsWith('.'))
    .map((f) => path.join(dir, f))
    .filter((f) => fs.statSync(f).isFile());
  return runPipeline({ documents: files, client });
}

module.exports = {
  runPipeline,
  runPipelineFromDir,
  parseDocument,
  extractFacts,
  calculateScore,
  buildMarkdown,
  buildHtml,
  questions,
};
