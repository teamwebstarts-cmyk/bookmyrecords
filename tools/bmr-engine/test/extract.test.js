'use strict';

/**
 * Self-test for the fact extractor.
 * Feeds hand-built documents straight into extractFacts() and checks the numbers.
 * Run: node tools\bmr-engine\test\extract.test.js
 */

const { extractFacts, detectDocType } = require('../extract');

let pass = 0;
let fail = 0;
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else {
    fail++;
    console.log('  FAIL ' + name);
    console.log('        expected: ' + JSON.stringify(expected));
    console.log('        actual  : ' + JSON.stringify(actual));
  }
}
function near(name, actual, expected, tol) {
  const ok = Math.abs((actual ?? NaN) - expected) <= (tol ?? 0.01);
  if (ok) { pass++; console.log('  ok   ' + name + ' = ' + actual); }
  else { fail++; console.log('  FAIL ' + name + ' expected ~' + expected + ' got ' + actual); }
}

// ---------------------------------------------------------------------------
// 1. Bank statement (CSV shape, already parsed)
// ---------------------------------------------------------------------------
console.log('\n[bank statement]');
const bankDoc = {
  source: 'HDFC_bank_statement_Apr2025.csv',
  kind: 'table',
  headers: ['Date', 'Narration', 'Withdrawal', 'Deposit', 'Balance'],
  records: [
    { Date: '01-04-2025', Narration: 'Opening Balance', Withdrawal: '', Deposit: '', Balance: '250000' },
    { Date: '03-04-2025', Narration: 'NEFT from ABC Traders', Withdrawal: '', Deposit: '180000', Balance: '430000' },
    { Date: '05-04-2025', Narration: 'Salary payment', Withdrawal: '90000', Deposit: '', Balance: '340000' },
    { Date: '07-04-2025', Narration: 'GST payment', Withdrawal: '42000', Deposit: '', Balance: '298000' },
    { Date: '10-04-2025', Narration: 'Cheque returned - insufficient funds', Withdrawal: '15000', Deposit: '', Balance: '283000' },
    { Date: '12-04-2025', Narration: 'Bank charges', Withdrawal: '500', Deposit: '', Balance: '282500' },
    { Date: '15-04-2025', Narration: 'NEFT from XYZ Ltd', Withdrawal: '', Deposit: '120000', Balance: '402500' },
  ],
};

// ---------------------------------------------------------------------------
// 2. Tally-style ledger export
// ---------------------------------------------------------------------------
console.log('\n[tally ledger]');
const tallyDoc = {
  source: 'Tally_ledger_export_FY2024-25.csv',
  kind: 'table',
  headers: ['Ledger', 'Voucher Type', 'Amount'],
  records: [
    { Ledger: 'ABC Traders', 'Voucher Type': 'Sales', Amount: '450000' },
    { Ledger: 'XYZ Ltd', 'Voucher Type': 'Sales', Amount: '320000' },
    { Ledger: 'Local Retail', 'Voucher Type': 'Sales', Amount: '180000' },
    { Ledger: 'Sharma Suppliers', 'Voucher Type': 'Purchase', Amount: '260000' },
    { Ledger: 'Gupta Traders', 'Voucher Type': 'Purchase', Amount: '140000' },
    { Ledger: 'Office Rent', 'Voucher Type': 'Payment', Amount: '60000' },
    { Ledger: 'Salaries', 'Voucher Type': 'Payment', Amount: '90000' },
  ],
};

// ---------------------------------------------------------------------------
// 3. GST summary
// ---------------------------------------------------------------------------
console.log('\n[gst summary]');
const gstDoc = {
  source: 'GST_GSTR3B_summary_FY2024-25.csv',
  kind: 'table',
  headers: ['Month', 'Status', 'Output Tax', 'ITC'],
  records: [
    { Month: 'Apr-2024', Status: 'Filed', 'Output Tax': '42000', ITC: '31000' },
    { Month: 'May-2024', Status: 'Filed', 'Output Tax': '38500', ITC: '29000' },
    { Month: 'Jun-2024', Status: 'Late', 'Output Tax': '45000', ITC: '33000' },
    { Month: 'Jul-2024', Status: 'Filed', 'Output Tax': '51000', ITC: '40000' },
    { Month: 'Aug-2024', Status: 'Not Filed', 'Output Tax': '0', ITC: '0' },
  ],
};

// ---------------------------------------------------------------------------
// 4. Audit report as plain text (what a PDF extractor would produce)
// ---------------------------------------------------------------------------
console.log('\n[audit report text]');
const auditDoc = {
  source: 'Audited_Financials_FY2024-25.pdf',
  kind: 'text',
  text: [
    'M/s Sharma Enterprises Pvt Ltd',
    'Balance Sheet as at 31 March 2025',
    'Total Revenue 1,25,00,000',
    'Previous Year Revenue 1,00,00,000',
    'Cost of Goods Sold 87,50,000',
    'Gross Profit 37,50,000',
    'Net Profit After Tax 8,75,000',
    'Total Assets 95,00,000',
    'Current Assets 62,00,000',
    'Current Liabilities 41,00,000',
    'Trade Receivables 32,50,000',
    'Trade Payables 24,00,000',
    'Closing Stock 18,00,000',
    'Total Borrowings 22,00,000',
    'Finance Cost 2,10,000',
    'Cash and Bank Balance 6,50,000',
    'Total Expenses 28,75,000',
    'Total Employees 14',
    'GSTIN: 07ABCDE1234F1Z5',
  ].join('\n'),
};

const { facts, sources, docTypes } = extractFacts([bankDoc, tallyDoc, gstDoc, auditDoc]);

console.log('\n[doc type detection]');
check('bank type', detectDocType(bankDoc.source, bankDoc), 'bank');
check('tally type', detectDocType(tallyDoc.source, tallyDoc), 'tally_ledger');
check('gst type', detectDocType(gstDoc.source, gstDoc), 'gst');
check('audit type', detectDocType(auditDoc.source, auditDoc), 'audit');

console.log('\n[bank facts]');
near('bank_opening', facts.bank_opening, 250000);
near('bank_credits', facts.bank_credits, 300000);
near('bank_debits', facts.bank_debits, 147500);
near('bank_closing', facts.bank_closing, 402500);
near('bank_recon_diff', facts.bank_recon_diff, 0);
check('bank_recon_ok', facts.bank_recon_ok, true);
check('returned_cheques', facts.returned_cheques, 1);

console.log('\n[tally facts]');
near('sales_entries_value', facts.sales_entries_value, 950000);
near('purchase_entries_value', facts.purchase_entries_value, 400000);
check('ledger_accounts', facts.ledger_accounts, 7);

console.log('\n[gst facts]');
check('gst_filed_months', facts.gst_filed_months, 5);
check('gst_late_months', facts.gst_late_months, 2);
near('gst_output_tax', facts.gst_output_tax, 176500);
near('gst_itc', facts.gst_itc, 133000);

console.log('\n[audit text facts]');
near('revenue', facts.revenue, 12500000);
near('revenue_prev', facts.revenue_prev, 10000000);
near('net_profit', facts.net_profit, 875000);
near('cogs', facts.cogs, 8750000);
near('total_assets', facts.total_assets, 9500000);
near('current_assets', facts.current_assets, 6200000);
near('current_liabilities', facts.current_liabilities, 4100000);
near('receivables', facts.receivables, 3250000);
near('payables', facts.payables, 2400000);
near('inventory', facts.inventory, 1800000);
near('total_debt', facts.total_debt, 2200000);
near('finance_cost', facts.finance_cost, 210000);
near('cash_balance', facts.cash_balance, 650000);
near('expenses', facts.expenses, 2875000);
check('employee_count', facts.employee_count, 14);
check('gstin', facts.gstin, '07ABCDE1234F1Z5');

console.log('\n[derived metrics]');
near('gross_margin_pct', facts.gross_margin_pct, 30.0);
near('net_margin_pct', facts.net_margin_pct, 7.0);
near('sales_growth_pct', facts.sales_growth_pct, 25.0);
near('current_ratio', facts.current_ratio, 1.51);
near('debtor_days', facts.debtor_days, 95);
near('creditor_days', facts.creditor_days, 100);
near('inventory_days', facts.inventory_days, 75);
near('debt_to_revenue_pct', facts.debt_to_revenue_pct, 17.6);
near('revenue_per_employee', facts.revenue_per_employee, 892857);
near('cash_buffer_months', facts.cash_buffer_months, 2.7);
near('gst_itc_ratio', facts.gst_itc_ratio, 75.4);

console.log('\n[sources tagging]');
check('revenue source', sources.revenue, 'Audited_Financials_FY2024-25.pdf');
check('bank source', sources.bank_credits, 'HDFC_bank_statement_Apr2025.csv');
check('gst source', sources.gst_output_tax, 'GST_GSTR3B_summary_FY2024-25.csv');

// ---------------------------------------------------------------------------
// 5. Broken bank statement -> recon must fail
// ---------------------------------------------------------------------------
console.log('\n[broken bank recon]');
const brokenBank = {
  source: 'ICICI_statement.csv',
  kind: 'table',
  headers: ['Date', 'Narration', 'Withdrawal', 'Deposit', 'Balance'],
  records: [
    { Date: '01-04-2025', Narration: 'Opening', Withdrawal: '', Deposit: '', Balance: '100000' },
    { Date: '05-04-2025', Narration: 'Deposit', Withdrawal: '', Deposit: '50000', Balance: '150000' },
    { Date: '09-04-2025', Narration: 'Withdrawal', Withdrawal: '20000', Deposit: '', Balance: '999999' },
  ],
};
const broken = extractFacts([brokenBank]);
check('broken recon not ok', broken.facts.bank_recon_ok, false);
console.log('        (recon diff = ' + broken.facts.bank_recon_diff + ', should be flagged)');

console.log('\n----------------------------------------');
console.log(pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
