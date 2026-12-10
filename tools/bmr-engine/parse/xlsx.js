'use strict';

/**
 * Minimal, dependency-free XLSX reader.
 * An .xlsx is a ZIP of XML. We read the zip central directory by hand and
 * inflate entries with Node's built-in zlib. No third-party packages.
 */

const zlib = require('zlib');

function findEocd(buf) {
  const min = Math.max(0, buf.length - 22 - 65535);
  for (let i = buf.length - 22; i >= min; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) return i;
  }
  return -1;
}

function readCentralDirectory(buf) {
  const eocd = findEocd(buf);
  if (eocd < 0) throw new Error('xlsx: not a zip archive (no EOCD found)');
  const count = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  const entries = [];

  for (let i = 0; i < count; i++) {
    if (off + 46 > buf.length || buf.readUInt32LE(off) !== 0x02014b50) break;
    const method = buf.readUInt16LE(off + 10);
    const compSize = buf.readUInt32LE(off + 20);
    const nameLen = buf.readUInt16LE(off + 28);
    const extraLen = buf.readUInt16LE(off + 30);
    const commentLen = buf.readUInt16LE(off + 32);
    const localOff = buf.readUInt32LE(off + 42);
    const name = buf.toString('utf8', off + 46, off + 46 + nameLen);
    entries.push({ name, method, compSize, localOff });
    off += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

function readEntry(buf, entry) {
  const lo = entry.localOff;
  if (buf.readUInt32LE(lo) !== 0x04034b50) throw new Error('xlsx: bad local header for ' + entry.name);
  const nameLen = buf.readUInt16LE(lo + 26);
  const extraLen = buf.readUInt16LE(lo + 28);
  const start = lo + 30 + nameLen + extraLen;
  const raw = buf.slice(start, start + entry.compSize);
  if (entry.method === 0) return raw;
  if (entry.method === 8) return zlib.inflateRawSync(raw);
  throw new Error('xlsx: unsupported compression method ' + entry.method);
}

function unescapeXml(s) {
  return s
    .replace(/&#x([0-9a-fA-F]+);/g, (m, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function colToIndex(ref) {
  const letters = (ref.match(/^[A-Z]+/) || [''])[0];
  let n = 0;
  for (let i = 0; i < letters.length; i++) n = n * 26 + (letters.charCodeAt(i) - 64);
  return n - 1;
}

function parseSharedStrings(xml) {
  const out = [];
  const items = xml.match(/<si>[\s\S]*?<\/si>/g) || [];
  for (const item of items) {
    const parts = item.match(/<t[^>]*>([\s\S]*?)<\/t>/g) || [];
    let text = '';
    for (const p of parts) text += unescapeXml(p.replace(/<[^>]+>/g, ''));
    out.push(text);
  }
  return out;
}

function parseSheet(xml, sharedStrings) {
  const rows = [];
  const rowMatches = xml.match(/<row[^>]*>[\s\S]*?<\/row>/g) || [];
  for (const rowXml of rowMatches) {
    const cells = [];
    const cellMatches = rowXml.match(/<c[^>]*\/>|<c[^>]*>[\s\S]*?<\/c>/g) || [];
    for (const cellXml of cellMatches) {
      const refMatch = cellXml.match(/r="([A-Z]+\d+)"/);
      const typeMatch = cellXml.match(/t="([^"]+)"/);
      const type = typeMatch ? typeMatch[1] : 'n';
      let value = '';

      if (type === 'inlineStr') {
        const t = cellXml.match(/<t[^>]*>([\s\S]*?)<\/t>/);
        value = t ? unescapeXml(t[1]) : '';
      } else {
        const v = cellXml.match(/<v>([\s\S]*?)<\/v>/);
        const raw = v ? v[1] : '';
        if (type === 's') value = sharedStrings[Number(raw)] || '';
        else value = unescapeXml(raw);
      }

      const idx = refMatch ? colToIndex(refMatch[1]) : cells.length;
      cells[idx] = String(value).trim();
    }
    if (cells.some((c) => c !== undefined && c !== '')) rows.push(cells);
  }
  return rows;
}

function parseXlsx(buffer) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  const entries = readCentralDirectory(buf);
  const byName = new Map(entries.map((e) => [e.name, e]));

  let sharedStrings = [];
  if (byName.has('xl/sharedStrings.xml')) {
    sharedStrings = parseSharedStrings(readEntry(buf, byName.get('xl/sharedStrings.xml')).toString('utf8'));
  }

  const sheetNames = entries
    .filter((e) => /^xl\/worksheets\/sheet\d+\.xml$/.test(e.name))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  if (!sheetNames.length) throw new Error('xlsx: no worksheets found');

  const rows = parseSheet(readEntry(buf, sheetNames[0]).toString('utf8'), sharedStrings);

  // Normalise ragged rows into a rectangular grid.
  const width = rows.reduce((m, r) => Math.max(m, r.length), 0);
  const grid = rows.map((r) => {
    const out = [];
    for (let i = 0; i < width; i++) out.push(r[i] === undefined ? '' : r[i]);
    return out;
  });

  const headers = grid.length ? grid[0].map((h) => String(h).trim()) : [];
  const records = grid.slice(1).map((r) => {
    const obj = {};
    headers.forEach((h, i) => { obj[h] = r[i] === undefined ? '' : String(r[i]).trim(); });
    return obj;
  });

  return { headers, records, sheetName: sheetNames[0].name };
}

module.exports = { parseXlsx };
