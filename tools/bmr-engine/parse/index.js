'use strict';

/**
 * Document dispatch: pick the right parser by extension and return a
 * normalised shape: { kind: 'table' | 'text' | 'json', ... }
 */

const path = require('path');
const { parseCsv, toObjects } = require('./csv');
const { parseXlsx } = require('./xlsx');
const { extractPdfText } = require('./pdf');

function parseDocument(filePath, buffer) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  const ext = path.extname(filePath).toLowerCase();
  const base = path.basename(filePath);

  if (ext === '.csv' || ext === '.tsv') {
    const text = buf.toString('utf8');
    const rows = parseCsv(text.replace(/\t/g, ','));
    return { source: base, kind: 'table', ...toObjects(rows) };
  }

  if (ext === '.xlsx' || ext === '.xlsm') {
    return { source: base, kind: 'table', ...parseXlsx(buf) };
  }

  if (ext === '.pdf') {
    return { source: base, kind: 'text', text: extractPdfText(buf) };
  }

  if (ext === '.txt' || ext === '.md') {
    return { source: base, kind: 'text', text: buf.toString('utf8') };
  }

  if (ext === '.json') {
    return { source: base, kind: 'json', data: JSON.parse(buf.toString('utf8')) };
  }

  throw new Error('Unsupported document type: ' + ext);
}

module.exports = { parseDocument };
