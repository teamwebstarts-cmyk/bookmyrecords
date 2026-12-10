'use strict';

/**
 * Fact extraction.
 *
 * Input : array of parsed documents from parse/index.js
 *         { source, kind: 'table'|'text'|'json', headers?, records?, text? }
 * Output: { facts: {...}, sources: { metric: 'file.pdf' }, docTypes: [...] }
 *
 * Every number we pull out is tagged with the file it came from, so the report
 * can print "Source: Tally ledger — row 812" instead of asking the reader to
 * trust us.
 */

const { toNumber } = require('./parse/csv');

// ---------------------------------------------------------------------------
// Document type detection, by filename first, then by shape.
// ---------------------------------------------------------------------------
const NAME_RULES = [
  ['bank', /bank|statement|acct?\s*stmt|passbook/i],
  ['gst', /gst|gstr|2b|3b|itc/i],
  ['tally_ledger', /tally|ledger|day\s*book|voucher|sales\s*reg|purchase\s*reg/i],
  ['audit', /audit|financial|balance\s*sheet|profit|p\s*&\s*l|p&l|trial\s*balance|annual/i],
  ['stock', /stock|inventory|godown|warehouse/i],
  ['hr', /hr|salary|payroll|attendance|employee|staff/i],
  ['sop', /sop|process|policy|policies|manual/i],
  ['budget', /budget|forecast|cash\s*flow|cashflow|projection/i],
  ['crm', /crm|lead|pipeline|sales\s*report|customer/i],
  ['loan', /loan|sanction|od\s*limit|cc\s*limit|credit\s*facility/i],
  ['legal', /licen|registration|compliance|roc|incorporation|msme|shop\s*act/i],
];

function detectDocType(source, parsed) {
  for (const [type, re] of NAME_RULES) if (re.test(source)) return type;

  // Fall back to looking at the shape of a table.
  if (parsed.kind === 'table') {
    const h = (parsed.headers || []).join(' ').toLowerCase();
    if (/debit|withdrawal|\bdr\b/.test(h) && /credit|deposit|\bcr\b/.test(h)) return 'bank';
    if (/voucher|ledger|particulars/.test(h)) return 'tally_ledger';
    if (/month|period/.test(h) && /tax|itc|gstr/.test(h)) return 'gst';
    if (/item|sku|stock|qty/.test(h)) return 'stock';
    if (/employee|name|designation|salary/.test(h)) return 'hr';
  }
  return 'unknown';
}

// ---------------------------------------------------------------------------
// Column helpers for table documents.
// ---------------------------------------------------------------------------
function findCol(headers, patterns) {
  for (const h of headers || []) {
    const low = String(h).toLowerCase();
    for (const p of patterns) if (p.test(low)) return h;
  }
  return null;
}

function sumCol(records, col) {
  if (!col) return null;
  let sum = 0;
  let seen = false;
  for (const r of records) {
    const n = toNumber(r[col]);
    if (n !== null) { sum += n; seen = true; }
  }
  return seen ? Math.round(sum * 100) / 100 : null;
}

function countRows(records) {
  return (records || []).length;
}

// ---------------------------------------------------------------------------
// Text (PDF) helpers.
// ---------------------------------------------------------------------------
const LABELS = {
  revenue: [/total\s+(?:revenue|income|turnover|sales)/i, /net\s+sales/i, /turnover/i, /total\s+sales/i, /^revenue\b/i],
  revenue_prev: [/previous\s+year\s+(?:revenue|turnover|sales)/i, /revenue\s+(?:fy)?\s*20\d\d\s*[-/]\s*\d\d/i, /prior\s+year\s+(?:revenue|sales)/i],
  gross_profit: [/gross\s+profit/i],
  net_profit: [/net\s+profit(?:\s+after\s+tax)?/i, /\bPAT\b/, /profit\s+after\s+tax/i],
  cogs: [/cost\s+of\s+goods\s+sold/i, /\bCOGS\b/i, /total\s+purchases/i, /cost\s+of\s+sales/i],
  expenses: [/total\s+(?:operating\s+)?expenses/i, /total\s+expenditure/i, /operating\s+expenses/i],
  ebitda: [/\bEBITDA\b/i],
  finance_cost: [/finance\s+cost/i, /interest\s+(?:expense|paid|cost)/i, /bank\s+charges?\s+and\s+interest/i],
  total_assets: [/total\s+assets/i],
  current_assets: [/current\s+assets/i],
  current_liabilities: [/current\s+liabilities/i],
  inventory: [/(?:closing\s+)?(?:stock|inventory)(?:\s+in\s+hand)?/i],
  receivables: [/trade\s+receivables/i, /sundry\s+debtors/i, /debtors/i, /accounts?\s+receivable/i],
  payables: [/trade\s+payables/i, /sundry\s+creditors/i, /creditors/i, /accounts?\s+payable/i],
  total_debt: [/total\s+(?:debt|borrowings)/i, /secured\s+loans?/i, /long\s+term\s+borrowings/i],
  equity: [/(?:shareholders|owners|total)\s+(?:funds|equity)/i, /net\s+worth/i],
  cash_balance: [/cash\s+and\s+(?:bank|cash)\s+balance/i, /cash\s+balance/i, /bank\s+balance/i],
  debtor_days: [/debtor\s+days?/i, /days?\s+(?:sales|receivable)\s+outstanding/i, /\bDSO\b/i],
  creditor_days: [/creditor\s+days?/i, /days?\s+payable\s+outstanding/i, /\bDPO\b/i],
  inventory_days: [/inventory\s+days?/i, /days?\s+inventory/i, /\bDIO\b/i],
  gross_margin_pct: [/gross\s+(?:profit\s+)?margin/i],
  net_margin_pct: [/net\s+(?:profit\s+)?margin/i],
  employee_count: [/(?:total|no\.?\s+of)\s+employees/i, /headcount/i, /employee\s+strength/i],
  employee_cost: [/(?:total\s+)?(?:salary|payroll|employee)\s+(?:cost|expense|bill)/i],
  marketing_spend: [/(?:total\s+)?(?:marketing|advertising|advert|promo)\s+(?:spend|expense|budget)/i],
  tax_notices: [/(?:pending\s+)?(?:tax\s+)?notices?\s+(?:received|pending)/i, /demand\s+notices?/i],
  gst_late_months: [/(?:late|delayed)\s+(?:gst\s+)?filings?/i, /(?:gst\s+)?filing\s+delay/i],
};

function labelValue(text, patterns) {
  for (const re of patterns) {
    const rx = new RegExp(re.source + '[^\\d\\-()]{0,24}(-?\\(?[\\d,]+(?:\\.\\d+)?\\)?)', 'i');
    const m = text.match(rx);
    if (m) {
      const n = toNumber(m[1]);
      if (n !== null) return n;
    }
  }
  return null;
}

function labelPct(text, patterns) {
  for (const re of patterns) {
    const rx = new RegExp(re.source + '[^\\d\\-]{0,24}(-?[\\d.]+)\\s*%', 'i');
    const m = text.match(rx);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n)) return n;
    }
  }
  return null;
}

function textHas(text, patterns) {
  return patterns.some((p) => p.test(text));
}

// ---------------------------------------------------------------------------
// Presence flags: does a document of this type exist at all?
// ---------------------------------------------------------------------------
const PRESENCE_BY_TYPE = {
  budget: ['has_budget'],
  hr: ['has_hr_policy', 'has_hr'],
  sop: ['has_sop'],
  audit: ['has_audit_report', 'has_audit'],
  gst: ['has_gst_returns', 'has_gst'],
  tally_ledger: ['has_ledger', 'has_tally_ledger'],
  stock: ['has_stock_records', 'has_stock'],
  loan: ['has_loan_sanction'],
  legal: ['has_legal_docs', 'has_legal'],
  crm: ['has_crm'],
};

// ---------------------------------------------------------------------------
// Main extractor.
// ---------------------------------------------------------------------------
function extractFacts(docs) {
  const facts = {};
  const sources = {};
  const docTypes = [];

  const set = (key, value, src) => {
    if (value === null || value === undefined) return;
    if (typeof value === 'number' && !Number.isFinite(value)) return;
    facts[key] = value;
    if (src) sources[key] = src;
  };

  for (const doc of docs || []) {
    const type = detectDocType(doc.source, doc);
    docTypes.push({ source: doc.source, type });
    const src = doc.source;

    // Presence flags for any doc type we recognise.
    for (const flag of PRESENCE_BY_TYPE[type] || []) set(flag, true, src);

    if (doc.kind === 'table') {
      const headers = doc.headers || [];
      const records = doc.records || [];

      if (type === 'bank') {
        const debitCol = findCol(headers, [/debit/, /withdrawal/, /\bdr\b/, /paid\s*out/]);
        const creditCol = findCol(headers, [/credit/, /deposit/, /\bcr\b/, /paid\s*in/]);
        const balCol = findCol(headers, [/balance/, /bal\b/]);
        const descCol = findCol(headers, [/description/, /narration/, /particulars/, /details/]);

        const debits = sumCol(records, debitCol);
        const credits = sumCol(records, creditCol);
        set('bank_debits', debits, src);
        set('bank_credits', credits, src);
        set('bank_entries', countRows(records), src);

        if (balCol && records.length) {
          const first = toNumber(records[0][balCol]);
          const last = toNumber(records[records.length - 1][balCol]);
          if (first !== null) set('bank_opening', first, src);
          if (last !== null) set('bank_closing', last, src);
          const nums = records.map((r) => toNumber(r[balCol])).filter((n) => n !== null);
          if (nums.length) {
            set('bank_avg_balance', Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100, src);
            set('bank_min_balance', Math.min(...nums), src);
          }
        }

        if (debits !== null && credits !== null && facts.bank_opening !== undefined && facts.bank_closing !== undefined) {
          const expected = Math.round((facts.bank_opening + credits - debits) * 100) / 100;
          const diff = Math.round((expected - facts.bank_closing) * 100) / 100;
          set('bank_recon_diff', diff, src);
          set('bank_recon_ok', Math.abs(diff) < 1, src);
        }

        if (descCol) {
          let returned = 0;
          let charges = 0;
          for (const r of records) {
            const d = String(r[descCol] || '');
            if (/return|bounce|dishonou?r|insufficient|unpaid/i.test(d)) returned++;
            if (/charges|penalty|amb\b|sms\s*charge|gst\s+on\s+charges/i.test(d)) charges++;
          }
          set('returned_cheques', returned, src);
          set('bank_charge_entries', charges, src);
        }
      }

      if (type === 'tally_ledger') {
        const typeCol = findCol(headers, [/voucher\s*type/, /^type$/, /nature/]);
        const amtCol = findCol(headers, [/amount/, /value/, /net\b/, /total/]);
        const ledgerCol = findCol(headers, [/ledger/, /particulars/, /account/]);

        if (typeCol) {
          const buckets = { sales: 0, purchase: 0, expense: 0, other: 0 };
          for (const r of records) {
            const t = String(r[typeCol] || '').toLowerCase();
            const amt = toNumber(r[amtCol]) || 0;
            if (/sale/.test(t)) buckets.sales += amt;
            else if (/purchase/.test(t)) buckets.purchase += amt;
            else if (/expense|payment|indirect/.test(t)) buckets.expense += amt;
            else buckets.other += amt;
          }
          if (buckets.sales) set('sales_entries_value', Math.round(buckets.sales * 100) / 100, src);
          if (buckets.purchase) set('purchase_entries_value', Math.round(buckets.purchase * 100) / 100, src);
          if (buckets.expense) set('expense_entries_value', Math.round(buckets.expense * 100) / 100, src);
        }
        set('ledger_count', countRows(records), src);
        if (ledgerCol) {
          const uniq = new Set(records.map((r) => String(r[ledgerCol] || '').trim()).filter(Boolean));
          set('ledger_accounts', uniq.size, src);
        }
        // Keep the ledger total under its own key. A real audited figure from a
        // PDF should win over a ledger sum, so only promote it later in derive().
        if (facts.sales_entries_value) set('ledger_sales_value', facts.sales_entries_value, src);
      }

      if (type === 'gst') {
        const monthCol = findCol(headers, [/month/, /period/, /return\s*period/]);
        const statusCol = findCol(headers, [/status/, /filed/, /due/]);
        const outCol = findCol(headers, [/output/, /tax\s*payable/, /liability/]);
        const itcCol = findCol(headers, [/itc/, /input\s*credit/]);
        set('gst_filed_months', countRows(records), src);
        if (statusCol) {
          let late = 0;
          for (const r of records) if (/late|delay|pending|not\s*filed|overdue/i.test(String(r[statusCol]))) late++;
          set('gst_late_months', late, src);
        }
        set('gst_output_tax', sumCol(records, outCol), src);
        set('gst_itc', sumCol(records, itcCol), src);
        if (monthCol) set('gst_periods', records.length, src);
      }

      if (type === 'stock') {
        const bookCol = findCol(headers, [/book/, /ledger\s*value/]);
        const physCol = findCol(headers, [/physical/, /actual/]);
        const ageCol = findCol(headers, [/age/, /days/, /last\s*(?:sale|movement)/]);
        const valCol = findCol(headers, [/value/, /amount/, /cost/]);
        set('stock_book_value', sumCol(records, bookCol || valCol), src);
        set('stock_physical_value', sumCol(records, physCol), src);
        if (ageCol && valCol) {
          let slow = 0; let dead = 0;
          for (const r of records) {
            const age = toNumber(r[ageCol]);
            const val = toNumber(r[valCol]) || 0;
            if (age === null) continue;
            if (age > 365) dead += val;
            else if (age > 180) slow += val;
          }
          set('dead_stock_value', Math.round(dead * 100) / 100, src);
          set('slow_moving_value', Math.round(slow * 100) / 100, src);
        }
        set('stock_items', countRows(records), src);
      }

      if (type === 'hr') {
        const salCol = findCol(headers, [/salary/, /gross/, /ctc/, /pay/]);
        const nameCol = findCol(headers, [/name/, /employee/]);
        const statusCol = findCol(headers, [/status/, /present/, /attendance/]);
        set('employee_count', nameCol ? countRows(records) : facts.employee_count, src);
        if (salCol) {
          const total = sumCol(records, salCol);
          if (total) set('employee_cost_monthly', total, src);
        }
        if (statusCol) {
          let present = 0;
          for (const r of records) if (/present|p\b|yes/i.test(String(r[statusCol]))) present++;
          set('attendance_present_rows', present, src);
        }
      }

      if (type === 'crm') {
        const custCol = findCol(headers, [/customer/, /client/, /party/]);
        const amtCol = findCol(headers, [/amount/, /value/, /revenue/, /sales/]);
        const repeatCol = findCol(headers, [/repeat/, /orders/, /frequency/]);
        set('crm_rows', countRows(records), src);
        if (custCol && amtCol) {
          const byCust = new Map();
          for (const r of records) {
            const c = String(r[custCol] || '').trim();
            const a = toNumber(r[amtCol]) || 0;
            if (c) byCust.set(c, (byCust.get(c) || 0) + a);
          }
          const vals = [...byCust.values()].sort((a, b) => b - a);
          const tot = vals.reduce((a, b) => a + b, 0);
          if (tot > 0) {
            set('customer_count', vals.length, src);
            set('top_customer_pct', Math.round((vals[0] / tot) * 1000) / 10, src);
            set('top3_customer_pct', Math.round((vals.slice(0, 3).reduce((a, b) => a + b, 0) / tot) * 1000) / 10, src);
          }
        }
        if (repeatCol) {
          let rep = 0;
          for (const r of records) if ((toNumber(r[repeatCol]) || 0) > 1) rep++;
          set('repeat_customers', rep, src);
        }
      }
    }

    if (doc.kind === 'text') {
      const text = doc.text || '';

      for (const [metric, patterns] of Object.entries(LABELS)) {
        if (facts[metric] !== undefined) continue;
        const v = labelValue(text, patterns);
        if (v !== null) set(metric, v, src);
      }
      for (const [metric, patterns] of [['gross_margin_pct', LABELS.gross_margin_pct], ['net_margin_pct', LABELS.net_margin_pct]]) {
        if (facts[metric] !== undefined) continue;
        const v = labelPct(text, patterns);
        if (v !== null) set(metric, v, src);
      }

      // Text-level presence signals.
      if (/standard\s+operating\s+procedure|\bSOP\b/i.test(text)) set('has_sop', true, src);
      if (/employee\s+handbook|hr\s+policy|leave\s+policy/i.test(text)) set('has_hr_policy', true, src);
      if (/organisation\s+structure|org\s+chart/i.test(text)) set('has_org_chart', true, src);
      if (/cash\s*flow\s+(?:statement|forecast|projection)/i.test(text)) set('has_cashflow_report', true, src);
      if (/budget(?:ed)?\s+(?:for|plan)/i.test(text)) set('has_budget', true, src);
      if (/MIS\s+report|management\s+information\s+system/i.test(text)) set('has_mis', true, src);
      if (/insurance\s+policy|policy\s+no\.?/i.test(text)) set('has_insurance', true, src);
      if (/GSTIN\s*[:\-]?\s*([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9][A-Z][0-9A-Z])/i.test(text)) {
        set('gstin', text.match(/GSTIN\s*[:\-]?\s*([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9][A-Z][0-9A-Z])/i)[1], src);
      }
      if (/\bTally\b|Zoho\s*Books|QuickBooks|Busy\b/i.test(text)) set('has_accounting_software', true, src);
      if (/\bERP\b|SAP|Oracle\s+NetSuite/i.test(text)) set('has_erp', true, src);
      if (/\bCRM\b|Salesforce|Zoho\s*CRM|HubSpot/i.test(text)) set('has_crm', true, src);
      if (/cloud\s+backup|automated\s+backup|google\s+drive\s+backup|daily\s+backup/i.test(text)) set('has_backup', true, src);
      if (/inventory\s+(?:management\s+)?software|stock\s+management\s+system/i.test(text)) set('has_inventory_software', true, src);

      // Company identity.
      if (!facts.company_name) {
        const m = text.match(/(?:M\/s\.?|Company\s*Name|Name\s+of\s+(?:the\s+)?(?:entity|business))\s*[:\-]?\s*([^\n]{3,80})/i);
        if (m) set('company_name', m[1].trim(), src);
      }
      if (!facts.pan) {
        const m = text.match(/\b([A-Z]{5}[0-9]{4}[A-Z])\b/);
        if (m) set('pan', m[1], src);
      }
    }

    if (doc.kind === 'json' && doc.data && typeof doc.data === 'object') {
      for (const [k, v] of Object.entries(doc.data)) {
        if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') set(k, v, src);
      }
    }
  }

  // Derived metrics we can compute from what we already have.
  derive(facts, sources);

  return { facts, sources, docTypes };
}

function derive(facts, sources) {
  const num = (k) => (typeof facts[k] === 'number' ? facts[k] : null);

  // Ledger sales total is a weaker source than an audited figure. Only use it
  // when nothing better showed up.
  if (facts.revenue === undefined && num('ledger_sales_value')) {
    facts.revenue = facts.ledger_sales_value;
    sources.revenue = sources.ledger_sales_value || 'ledger sales total';
  }

  // Gross margin
  if (facts.gross_margin_pct === undefined && num('revenue') && num('cogs')) {
    facts.gross_margin_pct = Math.round(((num('revenue') - num('cogs')) / num('revenue')) * 1000) / 10;
    sources.gross_margin_pct = 'computed from revenue & COGS';
  }
  // Net margin
  if (facts.net_margin_pct === undefined && num('revenue') && num('net_profit')) {
    facts.net_margin_pct = Math.round((num('net_profit') / num('revenue')) * 1000) / 10;
    sources.net_margin_pct = 'computed from revenue & net profit';
  }
  // Gross profit
  if (facts.gross_profit === undefined && num('revenue') && num('cogs')) {
    facts.gross_profit = Math.round((num('revenue') - num('cogs')) * 100) / 100;
    sources.gross_profit = 'computed';
  }
  // Sales growth
  if (facts.sales_growth_pct === undefined && num('revenue') && num('revenue_prev') && num('revenue_prev') > 0) {
    facts.sales_growth_pct = Math.round(((num('revenue') - num('revenue_prev')) / num('revenue_prev')) * 1000) / 10;
    sources.sales_growth_pct = 'computed from FY revenue vs prior FY';
  }
  // Working capital / current ratio
  if (num('current_assets') && num('current_liabilities')) {
    facts.working_capital = Math.round((num('current_assets') - num('current_liabilities')) * 100) / 100;
    facts.current_ratio = Math.round((num('current_assets') / num('current_liabilities')) * 100) / 100;
    sources.current_ratio = 'computed';
  }
  // Debtor days
  if (facts.debtor_days === undefined && num('receivables') && num('revenue')) {
    facts.debtor_days = Math.round((num('receivables') / num('revenue')) * 365);
    sources.debtor_days = 'computed from receivables & revenue';
  }
  // Creditor days
  if (facts.creditor_days === undefined && num('payables') && num('cogs')) {
    facts.creditor_days = Math.round((num('payables') / num('cogs')) * 365);
    sources.creditor_days = 'computed from payables & COGS';
  }
  // Inventory days + turnover
  if (facts.inventory_days === undefined && num('inventory') && num('cogs')) {
    facts.inventory_days = Math.round((num('inventory') / num('cogs')) * 365);
    facts.inventory_turnover = Math.round((num('cogs') / num('inventory')) * 100) / 100;
    sources.inventory_days = 'computed from closing stock & COGS';
  }
  // Debt to revenue
  if (num('total_debt') && num('revenue')) {
    facts.debt_to_revenue_pct = Math.round((num('total_debt') / num('revenue')) * 1000) / 10;
    sources.debt_to_revenue_pct = 'computed';
  }
  // Employee cost ratio
  const empCost = num('employee_cost') || (num('employee_cost_monthly') ? num('employee_cost_monthly') * 12 : null);
  if (empCost && num('revenue')) {
    facts.employee_cost_pct = Math.round((empCost / num('revenue')) * 1000) / 10;
    sources.employee_cost_pct = 'computed';
  }
  // Revenue per employee
  if (num('revenue') && num('employee_count')) {
    facts.revenue_per_employee = Math.round(num('revenue') / num('employee_count'));
    sources.revenue_per_employee = 'computed';
  }
  // Cash buffer months
  if (num('cash_balance') && num('expenses')) {
    facts.cash_buffer_months = Math.round((num('cash_balance') / (num('expenses') / 12)) * 10) / 10;
    sources.cash_buffer_months = 'computed';
  }
  // Bank average sanity
  if (facts.bank_avg_balance === undefined && num('bank_opening') && num('bank_closing')) {
    facts.bank_avg_balance = Math.round(((num('bank_opening') + num('bank_closing')) / 2) * 100) / 100;
  }
  // GST ITC match rate
  if (num('gst_itc') && num('gst_output_tax')) {
    facts.gst_itc_ratio = Math.round((num('gst_itc') / num('gst_output_tax')) * 1000) / 10;
  }
  // Repeat customer rate
  if (num('repeat_customers') && num('customer_count')) {
    facts.repeat_rate_pct = Math.round((num('repeat_customers') / num('customer_count')) * 1000) / 10;
  }
  // Stock variance
  if (num('stock_book_value') && num('stock_physical_value')) {
    facts.stock_variance_pct = Math.round(((num('stock_book_value') - num('stock_physical_value')) / num('stock_book_value')) * 1000) / 10;
  }
  // Slow-moving / dead stock as a share of book stock
  if (num('stock_book_value') && num('slow_moving_value') !== null) {
    facts.slow_moving_pct = Math.round((num('slow_moving_value') / num('stock_book_value')) * 1000) / 10;
  }
  if (num('stock_book_value') && num('dead_stock_value') !== null) {
    facts.non_moving_pct = Math.round((num('dead_stock_value') / num('stock_book_value')) * 1000) / 10;
  }
  // Operating expense ratio
  if (num('expenses') && num('revenue')) {
    facts.expense_ratio = Math.round((num('expenses') / num('revenue')) * 1000) / 10;
  }
}

module.exports = { extractFacts, detectDocType, LABELS };
