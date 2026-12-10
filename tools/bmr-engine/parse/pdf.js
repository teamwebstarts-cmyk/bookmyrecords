'use strict';

/**
 * Minimal, dependency-free PDF text extractor.
 * Works on PDFs whose text is stored in normal content streams (the common case
 * for exported audit reports, GST summaries and bank statements).
 * Uses Node's built-in zlib for FlateDecode. No third-party packages.
 */

const zlib = require('zlib');

function collectStreams(buf) {
  const streams = [];
  const startMarker = Buffer.from('stream');
  const endMarker = Buffer.from('endstream');
  let idx = 0;

  while (idx < buf.length) {
    const s = buf.indexOf(startMarker, idx);
    if (s < 0) break;
    let start = s + startMarker.length;
    if (buf[start] === 0x0d) start++;
    if (buf[start] === 0x0a) start++;
    const e = buf.indexOf(endMarker, start);
    if (e < 0) break;
    let end = e;
    while (end > start && (buf[end - 1] === 0x0a || buf[end - 1] === 0x0d)) end--;
    streams.push(buf.slice(start, end));
    idx = e + endMarker.length;
  }
  return streams;
}

function tryInflate(chunk) {
  try { return zlib.inflateSync(chunk); } catch (_) { /* not flate */ }
  try { return zlib.inflateRawSync(chunk); } catch (_) { /* not raw flate */ }
  return null;
}

function decodePdfLiteral(s) {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c !== '\\') { out += c; continue; }
    const n = s[++i];
    if (n === 'n') out += '\n';
    else if (n === 'r') out += '\r';
    else if (n === 't') out += '\t';
    else if (n === 'b') out += '\b';
    else if (n === 'f') out += '\f';
    else if (n === '(') out += '(';
    else if (n === ')') out += ')';
    else if (n === '\\') out += '\\';
    else if (n >= '0' && n <= '7') {
      let oct = n;
      while (oct.length < 3 && s[i + 1] >= '0' && s[i + 1] <= '7') oct += s[++i];
      out += String.fromCharCode(parseInt(oct, 8));
    } else out += n;
  }
  return out;
}

function decodeHexString(hex) {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '');
  let out = '';
  for (let i = 0; i + 1 < clean.length; i += 2) {
    out += String.fromCharCode(parseInt(clean.slice(i, i + 2), 16));
  }
  return out;
}

/** Walk a content stream and pull out drawn text, keeping rough line breaks. */
function extractFromContent(content) {
  const lines = [];
  let current = '';
  let i = 0;

  const pushLine = () => {
    const t = current.replace(/\s+/g, ' ').trim();
    if (t) lines.push(t);
    current = '';
  };

  while (i < content.length) {
    const ch = content[i];

    if (ch === '(') {
      // literal string, possibly nested parens
      let depth = 1;
      let j = i + 1;
      let body = '';
      while (j < content.length && depth > 0) {
        const cj = content[j];
        if (cj === '\\') { body += cj + (content[j + 1] || ''); j += 2; continue; }
        if (cj === '(') depth++;
        else if (cj === ')') { depth--; if (depth === 0) break; }
        body += cj;
        j++;
      }
      current += decodePdfLiteral(body);
      i = j + 1;
      continue;
    }

    if (ch === '<' && content[i + 1] !== '<') {
      const close = content.indexOf('>', i);
      if (close > 0) {
        current += decodeHexString(content.slice(i + 1, close));
        i = close + 1;
        continue;
      }
    }

    // Line-break operators
    if (content.startsWith('Td', i) || content.startsWith('TD', i) ||
        content.startsWith('T*', i) || content.startsWith('TJ', i) ||
        content.startsWith('Tj', i)) {
      // A TJ array with big negative kerning can mean a space; keep it simple.
      i += 2;
      continue;
    }

    if (content.startsWith('ET', i)) { pushLine(); i += 2; continue; }

    i++;
  }
  pushLine();
  return lines;
}

function extractPdfText(buffer) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  const streams = collectStreams(buf);
  const allLines = [];

  for (const chunk of streams) {
    let content = null;
    const inflated = tryInflate(chunk);
    if (inflated) content = inflated.toString('latin1');
    else if (chunk.includes(Buffer.from('Tj')) || chunk.includes(Buffer.from('TJ'))) {
      content = chunk.toString('latin1');
    }
    if (!content) continue;
    if (!/Tj|TJ/.test(content)) continue;
    const lines = extractFromContent(content);
    for (const l of lines) allLines.push(l);
  }

  return allLines.join('\n');
}

module.exports = { extractPdfText };
