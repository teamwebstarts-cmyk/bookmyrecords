'use strict';

/**
 * Self-test for the dependency-free parse layer.
 * Run: node tools/bmr-engine/test/parse.test.js
 */

const path = require('path');
const zlib = require('zlib');
const { parseCsv, toObjects, toNumber } = require('../parse/csv');
const { parseXlsx } = require('../parse/xlsx');
const { extractPdfText } = require('../parse/pdf');

let pass = 0;
let fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (extra ? '  -> ' + extra : '')); }
}

// ---------------------------------------------------------------------------
// 1. CSV
// ---------------------------------------------------------------------------
console.log('\n[1] CSV parser');
{
  const csv = '\uFEFFDate,Description,Debit,Credit,Balance\r\n' +
    '01-04-2025,"Salary, April",,"1,20,000.00","1,45,500.00"\r\n' +
    '05-04-2025,Rent,35000,,"1,10,500.00"\r\n' +
    '09-04-2025,"Cheque ""X"" returned",12500,,"98,000.00"\r\n';
  const rows = parseCsv(csv);
  check('row count = 4', rows.length === 4, 'got ' + rows.length);
  const { headers, records } = toObjects(rows);
  check('headers parsed', headers.join('|') === 'Date|Description|Debit|Credit|Balance', headers.join('|'));
  check('quoted comma kept', records[0].Description === 'Salary, April', records[0].Description);
  check('escaped quote kept', records[2].Description === 'Cheque "X" returned', records[2].Description);
  check('toNumber plain', toNumber('35000') === 35000);
  check('toNumber indian commas', toNumber('1,20,000.00') === 120000);
  check('toNumber currency', toNumber('₹ 1,234') === 1234);
  check('toNumber parens negative', toNumber('(1,234)') === -1234);
  check('toNumber blank null', toNumber('') === null);
}

// ---------------------------------------------------------------------------
// 2. XLSX  (hand-built stored-method zip, no libraries)
// ---------------------------------------------------------------------------
console.log('\n[2] XLSX parser');

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1));
  }
  return (~c) >>> 0;
}

function buildStoredZip(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;

  for (const f of files) {
    const name = Buffer.from(f.name, 'utf8');
    const data = Buffer.from(f.data, 'utf8');
    const crc = crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(0, 8);          // method 0 = stored
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, name, data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);

    offset += local.length + name.length + data.length;
  }

  const cd = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...locals, cd, eocd]);
}

{
  const sharedStrings =
    '<?xml version="1.0"?><sst xmlns="x"><si><t>Month</t></si><si><t>Sales</t></si>' +
    '<si><t>Purchases</t></si><si><t>Apr</t></si><si><t>May</t></si></sst>';
  const sheet =
    '<?xml version="1.0"?><worksheet><sheetData>' +
    '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row>' +
    '<row r="2"><c r="A2" t="s"><v>3</v></c><c r="B2"><v>450000</v></c><c r="C2"><v>310000</v></c></row>' +
    '<row r="3"><c r="A3" t="s"><v>4</v></c><c r="B3"><v>512000</v></c><c r="C3"><v>355000</v></c></row>' +
    '</sheetData></worksheet>';

  const zip = buildStoredZip([
    { name: 'xl/sharedStrings.xml', data: sharedStrings },
    { name: 'xl/worksheets/sheet1.xml', data: sheet },
  ]);

  const out = parseXlsx(zip);
  check('xlsx headers', out.headers.join('|') === 'Month|Sales|Purchases', out.headers.join('|'));
  check('xlsx row count = 2', out.records.length === 2, 'got ' + out.records.length);
  check('xlsx shared string cell', out.records[0].Month === 'Apr', out.records[0].Month);
  check('xlsx numeric cell', out.records[1].Sales === '512000', out.records[1].Sales);
}

// ---------------------------------------------------------------------------
// 3. PDF  (generate with pdf-lib, read back with our own extractor)
// ---------------------------------------------------------------------------
console.log('\n[3] PDF extractor');
(async () => {
  const { PDFDocument, StandardFonts } = require('pdf-lib');
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);
  const lines = [
    'M/s Sharma Traders Pvt Ltd',
    'GSTIN: 27ABCDE1234F1Z5',
    'Total Revenue: 1,82,50,000',
    'Net Profit: 9,10,000',
    'Debtor Days: 95',
  ];
  let y = 780;
  for (const l of lines) { page.drawText(l, { x: 50, y, size: 12, font }); y -= 20; }

  const bytes = await doc.save();
  const text = extractPdfText(Buffer.from(bytes));
  console.log('  --- extracted ---');
  console.log(text.split('\n').map((l) => '  | ' + l).join('\n'));
  console.log('  -----------------');
  check('pdf non-empty', text.trim().length > 0);
  check('pdf has company name', /Sharma Traders/.test(text), text.slice(0, 80));
  check('pdf has revenue line', /1,82,50,000/.test(text));
  check('pdf has debtor days', /Debtor Days/.test(text));

  console.log('\n=== ' + pass + ' passed, ' + fail + ' failed ===');
  process.exit(fail ? 1 : 0);
})();
