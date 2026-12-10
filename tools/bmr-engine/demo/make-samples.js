'use strict';

// Generates a realistic set of client documents into ./samples so the whole
// pipeline can be demonstrated locally without any external data.
//
// Run:  node demo/make-samples.js

const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, 'samples');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function writeText(name, lines) {
  const file = path.join(OUT, name);
  fs.writeFileSync(file, lines.join('\n') + '\n', 'utf8');
  return file;
}

function writeCsv(name, headers, rows) {
  const csv = [headers.join(',')]
    .concat(rows.map((r) => r.join(',')))
    .join('\n');
  const file = path.join(OUT, name);
  fs.writeFileSync(file, csv + '\n', 'utf8');
  return file;
}

async function writePdf(name, lines) {
  const { PDFDocument, StandardFonts } = require('pdf-lib');
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const page = pdf.addPage([595, 842]); // A4

  let y = 780;
  for (const line of lines) {
    page.drawText(line, { x: 40, y, size: 11, font });
    y -= 16;
  }

  const bytes = await pdf.save();
  const file = path.join(OUT, name);
  fs.writeFileSync(file, bytes);
  return file;
}

async function main() {
  ensureDir(OUT);
  const written = [];

  // 1. Audit / financial statement (PDF) -> drives most financial metrics.
  written.push(
    await writePdf('audit-report-2025.pdf', [
      'Business Health Audit Report',
      'M/s Sharma Traders Pvt Ltd',
      'GSTIN 07ABCDE1234F1Z5',
      'PAN ABCDE1234F',
      'FY 2024-25',
      'Total Revenue 12,500,000',
      'Previous Year Revenue 10,000,000',
      'Cost of Goods Sold 8,750,000',
      'Gross Profit 3,750,000',
      'Net Profit 1,250,000',
      'Finance Cost 320,000',
      'Total Expenses 2,180,000',
      'Total Assets 9,000,000',
      'Current Assets 4,500,000',
      'Current Liabilities 3,000,000',
      'Inventory 1,500,000',
      'Trade Receivables 3,250,000',
      'Trade Payables 2,100,000',
      'Total Borrowings 2,500,000',
      'Net Worth 4,400,000',
      'Cash and Bank Balance 800,000',
      'Total Employees 18',
      'Total Salary Cost 5,400,000',
      'Tax Notices Pending 1',
    ])
  );

  // 2. Bank statement (CSV) -> reconciliation, returned cheques, charges.
  written.push(
    writeCsv(
      'bank-statement.csv',
      ['Date', 'Narration', 'Withdrawal', 'Deposit', 'Balance'],
      [
        ['01-04-2025', 'Opening Balance', '', '', '250000'],
        ['05-04-2025', 'Customer Deposit', '', '150000', '400000'],
        ['12-04-2025', 'Vendor Payment', '120000', '', '280000'],
        ['20-04-2025', 'Customer Deposit', '', '200000', '480000'],
        ['25-04-2025', 'Customer Cheque Returned', '35000', '', '445000'],
        ['28-04-2025', 'Bank Charges', '500', '', '444500'],
        ['30-04-2025', 'Vendor Payment', '144500', '', '300000'],
      ]
    )
  );

  // 3. Tally ledger (CSV) -> sales / purchase / expense buckets.
  written.push(
    writeCsv(
      'tally-ledger.csv',
      ['Voucher Type', 'Ledger', 'Amount'],
      [
        ['Sales', 'Sales A/c', '450000'],
        ['Sales', 'Sales A/c', '380000'],
        ['Sales', 'Sales A/c', '220000'],
        ['Purchase', 'Purchase A/c', '300000'],
        ['Purchase', 'Purchase A/c', '250000'],
        ['Expense', 'Rent A/c', '60000'],
        ['Expense', 'Salary A/c', '450000'],
        ['Payment', 'Bank A/c', '100000'],
      ]
    )
  );

  // 4. GST returns (CSV) -> filing discipline + ITC ratio.
  written.push(
    writeCsv(
      'gst-returns.csv',
      ['Month', 'Status', 'Output Tax', 'ITC'],
      [
        ['Apr-2025', 'Filed', '800000', '700000'],
        ['May-2025', 'Filed', '750000', '640000'],
        ['Jun-2025', 'Late', '900000', '720000'],
        ['Jul-2025', 'Filed', '850000', '700000'],
        ['Aug-2025', 'Late', '780000', '600000'],
        ['Sep-2025', 'Filed', '820000', '680000'],
      ]
    )
  );

  // 5. Stock records (CSV) -> book vs physical, ageing buckets.
  written.push(
    writeCsv(
      'stock-records.csv',
      ['Item', 'Book Value', 'Physical Value', 'Age Days'],
      [
        ['Item A', '500000', '480000', '45'],
        ['Item B', '300000', '290000', '120'],
        ['Item C', '200000', '195000', '200'],
        ['Item D', '150000', '140000', '400'],
        ['Item E', '100000', '95000', '500'],
      ]
    )
  );

  // 6. HR payroll (CSV) -> headcount + monthly salary cost (450000 total).
  const salaries = [
    45000, 45000, 45000, 30000, 30000, 30000,
    25000, 25000, 25000, 25000, 25000, 25000,
    12500, 12500, 12500, 12500, 12500, 12500,
  ];
  written.push(
    writeCsv(
      'hr-payroll.csv',
      ['Employee Name', 'Salary', 'Status'],
      salaries.map((s, i) => [`Employee ${i + 1}`, String(s), 'Present'])
    )
  );

  // 7. CRM sales report (CSV) -> customer concentration + repeat rate.
  written.push(
    writeCsv(
      'crm-sales-report.csv',
      ['Customer', 'Amount', 'Orders'],
      [
        ['Alpha Traders', '500000', '5'],
        ['Beta Enterprises', '300000', '3'],
        ['Gamma Stores', '170000', '2'],
        ['Delta Mart', '100000', '1'],
        ['Epsilon Retail', '80000', '1'],
        ['Zeta Wholesale', '50000', '1'],
      ]
    )
  );

  // 8. Budget / forecast (CSV) -> presence only.
  written.push(
    writeCsv(
      'budget-forecast-2025.csv',
      ['Month', 'Budget', 'Actual'],
      [
        ['Apr-2025', '1000000', '950000'],
        ['May-2025', '1050000', '1100000'],
        ['Jun-2025', '1100000', '1080000'],
      ]
    )
  );

  // 9. SOP / process manual (TXT) -> software + process presence flags.
  written.push(
    writeText('sop-manual.txt', [
      'Standard Operating Procedures - Sharma Traders Pvt Ltd',
      'Accounting is maintained in Tally ERP 9 with a daily cloud backup to Google Drive.',
      'Sales enquiries are tracked in Zoho CRM and a weekly MIS report is circulated.',
      'Inventory management software is used for stock control across the godown.',
      'An organisation chart defines reporting lines for every department.',
    ])
  );

  // 10. Legal / compliance docs (TXT) -> licences + insurance.
  written.push(
    writeText('legal-compliance-docs.txt', [
      'Statutory Registrations and Compliance Record',
      'GST Registration Certificate - GSTIN 07ABCDE1234F1Z5',
      'MSME Udyam Registration - UDYAM-DL-06-0012345',
      'Shop and Establishment Act Licence - valid till 31-12-2026',
      'Insurance Policy No. POL-2025-778899 - fire and stock cover',
    ])
  );

  console.log('Wrote ' + written.length + ' sample documents to ' + OUT);
  for (const f of written) console.log('  ' + path.basename(f));
}

main().catch((err) => {
  console.error('make-samples failed:', err);
  process.exit(1);
});
