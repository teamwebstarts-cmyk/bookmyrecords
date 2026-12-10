'use strict';

/**
 * Narrative library. This is the part that replaces the model's writing.
 *
 * Every sentence here is authored by hand and parameterised by the rating and the
 * number we pulled from the documents. Nothing is generated at runtime beyond
 * filling in values, so the report reads the same way every time and we can point
 * to exactly which template produced which line.
 */

const RATING_WORD = { 1: 'Weak', 2: 'Basic', 3: 'Good', 4: 'Strong' };
const RATING_COLOUR = { 1: '#b91c1c', 2: '#c05621', 3: '#b8860b', 4: '#1e7a46' };

// Human labels for the metrics we extract.
const METRIC_LABEL = {
  profit_variance_pct: 'Profit variance', sales_growth_pct: 'Sales growth', gross_margin_pct: 'Gross margin',
  net_margin_pct: 'Net margin', cash_buffer_months: 'Cash runway', current_ratio: 'Current ratio',
  debtor_days: 'Debtor days', creditor_days: 'Creditor days', debt_to_revenue_pct: 'Debt to revenue',
  ledger_count: 'Ledger entries', purchase_entries_value: 'Purchase value recorded', sales_entries_value: 'Sales value recorded',
  ledger_accounts: 'Ledger accounts', bank_recon_ok: 'Bank reconciliation', bank_closing: 'Closing bank balance',
  customer_acquisition_cost: 'Customer acquisition cost', repeat_rate_pct: 'Repeat customer rate', conversion_rate_pct: 'Conversion rate',
  product_sales_count: 'Products tracked', top_customer_pct: 'Top customer share', marketing_roi_pct: 'Marketing ROI',
  stock_variance_pct: 'Stock variance', slow_moving_pct: 'Slow-moving share', non_moving_pct: 'Non-moving share',
  dead_stock_value: 'Dead stock value', reorder_coverage_pct: 'Reorder coverage', supplier_on_time_pct: 'Supplier on-time rate',
  stock_wastage_pct: 'Stock wastage', inventory_turnover: 'Inventory turnover', gst_late_months: 'Late GST months',
  gst_itc_ratio: 'ITC matched', tax_notices: 'Tax notices', productivity_attainment_pct: 'Target attainment',
  attendance_present_rows: 'Attendance records', employee_cost_monthly: 'Monthly payroll', employee_retention_pct: 'Retention rate',
  employee_cost_pct: 'Employee cost share', expense_ratio: 'Operating cost ratio', top3_customer_pct: 'Top 3 customer share',
  supplier_count: 'Supplier count', has_accounting_software: 'Accounting software', has_erp: 'ERP', has_inventory_software: 'Inventory software',
  has_crm: 'CRM', has_backup: 'Data backup', has_mis: 'MIS reporting', has_insurance: 'Insurance',
};

// What to do about each weak metric. Keyed by metric, with a target to aim at.
const ACTIONS = {
  profit_variance_pct: 'Reported profit aur books ka mismatch root-cause karo — ek baar reconcile ho jaye to numbers pe bharosa aata hai.',
  sales_growth_pct: 'Sales growth flat hai — top 5 customers ke saath next-order plan banao aur ek naya lead channel test karo.',
  gross_margin_pct: 'Gross margin sudharne ke liye top 5 products ka cost aur price dono review karo.',
  net_margin_pct: 'Net margin patli hai — indirect expenses (rent, travel, interest) line-by-line cut karo.',
  cash_buffer_months: 'Cash runway chhota hai — ek 3-month buffer banao aur debtor collection tighten karo.',
  current_ratio: 'Working capital tight hai — short-term borrowings ko long-term me restructure karne ki salah lo.',
  debtor_days: 'Receivables 90 din se upar ja rahe hain — ageing report weekly nikalo aur 60+ din pe follow-up assign karo.',
  creditor_days: 'Payables lamba hai — supplier terms ko 60 din pe cap karo, warna supply risk badhta hai.',
  debt_to_revenue_pct: 'Debt revenue ke mukable bhaari hai — naya loan lene se pehle existing OD ka utilisation check karo.',
  ledger_count: 'Bookkeeping entries bahut kam hain — daily vouchers enter karne ka system lagao.',
  purchase_entries_value: 'Purchase entries ka record adhoora hai — purchase register har mahine tally karo.',
  sales_entries_value: 'Sales entries ka record adhoora hai — sales register daily update karo.',
  ledger_accounts: 'Ledger accounts kam hain — expenses ko proper heads me classify karo.',
  bank_recon_ok: 'Bank reconciliation match nahi kar raha — opening + credits − debits = closing check karo, mismatch ka reason nikalо.',
  bank_closing: 'Closing bank balance kam hai — minimum balance aur buffer maintain karo.',
  customer_acquisition_cost: 'Customer acquisition cost zyada hai — jis channel se sabse sasta customer aa raha hai usme budget shift karo.',
  repeat_rate_pct: 'Repeat rate kam hai — top 20 customers ke liye loyalty / follow-up plan banao.',
  conversion_rate_pct: 'Conversion kam hai — leads ko qualify karne ka simple checklist banao.',
  product_sales_count: 'Product-wise sales track nahi ho raha — item-wise sales report nikalo.',
  top_customer_pct: 'Ek customer pe bahut dependency hai — 2-3 naye customers add karne ka target rakho.',
  marketing_roi_pct: 'Marketing spend ka return dikh nahi raha — spend ke saath leads aur sales ka record rakho.',
  stock_variance_pct: 'Physical aur book stock match nahi kar rahe — monthly physical count karo aur variance likho.',
  slow_moving_pct: 'Slow-moving stock zyada hai — discount / bundle offer se clear karo.',
  non_moving_pct: 'Non-moving stock pada hai — dead stock list banao aur valuation likho.',
  dead_stock_value: 'Dead stock ki value kaafi hai — write-off ya scrap ka decision lo.',
  reorder_coverage_pct: 'Reorder levels maintain nahi ho rahe — fast-moving items ka min-max set karo.',
  supplier_on_time_pct: 'Suppliers late deliver kar rahe hain — on-time delivery ka record rakho aur review karo.',
  stock_wastage_pct: 'Wastage zyada hai — handling aur storage process sudharo.',
  inventory_turnover: 'Inventory turnover slow hai — dead aur slow stock nikaal ke working capital free karo.',
  gst_late_months: 'GST filings late ho rahi hain — monthly compliance calendar banao aur penalty se bacho.',
  gst_itc_ratio: 'ITC poora match nahi ho raha — GSTR-2B se monthly reconciliation karo.',
  tax_notices: 'Tax notices pending hain — notice-wise reply date note karo aur CA ke saath close karo.',
  productivity_attainment_pct: 'Targets set nahi hain — har employee ke liye monthly target likho.',
  employee_cost_pct: 'Employee cost revenue ke mukable zyada hai — productivity vs cost review karo.',
  expense_ratio: 'Operating cost ratio high hai — top 3 expense heads pe cut plan banao.',
  top3_customer_pct: 'Top 3 customers pe concentration hai — customer base diversify karo.',
  supplier_count: 'Suppliers bahut kam hain — backup supplier add karo.',
  has_accounting_software: 'Tally / Zoho Books jaisa accounting software adopt karo.',
  has_erp: 'ERP se inventory aur accounts ek jagah aayenge — chhote se shuru karo.',
  has_inventory_software: 'Inventory software lagao taaki stock real-time dikhe.',
  has_crm: 'CRM lagao taaki leads aur follow-up track ho.',
  has_backup: 'Daily automated backup lagao — Google Drive / cloud pe.',
  has_mis: 'Monthly MIS report ka format banao — sales, cost, cash ek page pe.',
  has_insurance: 'Business insurance (fire, stock, liability) le lo.',
};

const GENERIC_ACTION = 'Is area ke liye ek simple system likho aur har mahine review karo.';

function label(metric) {
  return METRIC_LABEL[metric] || metric;
}

function formatValue(value, unit) {
  if (value === true) return 'mil gaya';
  if (value === false) return 'nahi mila';
  if (value === null || value === undefined) return '—';
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value);
  const pretty = Math.abs(n) >= 1000 ? n.toLocaleString('en-IN') : String(n);
  if (!unit) return pretty;
  if (unit.startsWith('₹')) return '₹' + pretty;
  if (unit === '%') return pretty + '%';
  return pretty + ' ' + unit;
}

/** One-line "kyun" explaining the rating, plus the action to take. */
function questionNarrative(row, question) {
  const r = row.rating;
  const word = RATING_WORD[r];
  const res = question.resolver;
  let why;
  let action;

  if (res.kind === 'metric') {
    const lbl = label(res.metric);
    if (row.value === null || row.value === undefined) {
      why = `${lbl} ke liye document me koi number nahi mila, isliye sabse neeche rating di.`;
      action = ACTIONS[res.metric] || GENERIC_ACTION;
    } else if (res.direction === 'boolean') {
      why = row.value ? `${lbl} available hai.` : `${lbl} available nahi hai.`;
      action = row.value ? 'Yeh system chalte rehne do.' : (ACTIONS[res.metric] || GENERIC_ACTION);
    } else if (res.direction === 'recorded') {
      why = `${lbl} ke records mile hain (${formatValue(row.value, res.unit)}).`;
      action = ACTIONS[res.metric] || GENERIC_ACTION;
    } else {
      const val = formatValue(row.value, res.unit);
      const target = res.direction === 'up' ? `target > ${res.cuts[2]}` : `target < ${res.cuts[0]}`;
      why = `${lbl} ${val} — ${word} band me, ${target}.`;
      action = ACTIONS[res.metric] || GENERIC_ACTION;
    }
  } else if (res.kind === 'presence') {
    why = row.value ? `Document mil gaya — ${question.dataSource}.` : `Document nahi mila — ${question.dataSource}.`;
    action = row.value ? 'Yeh document maintain karte raho.' : `${question.dataSource} banwao aur upload karo.`;
  } else if (res.kind === 'form') {
    why = row.source === 'client' ? 'Customer ke intake form se jawab mila.' : 'Intake form me yeh point chhoot gaya.';
    action = row.source === 'client' ? 'Form ke jawab ke hisaab se action lo.' : 'Customer se yeh detail poocho.';
  } else {
    why = 'Koi evidence nahi mila.';
    action = GENERIC_ACTION;
  }

  return { rating: r, rating_word: word, rating_colour: RATING_COLOUR[r], why, action };
}

/** Category-level paragraph, built from the weakest questions in that category. */
function categoryNarrative(cat) {
  const weak = cat.questions.filter((q) => q.rating <= 2).sort((a, b) => a.rating - b.rating);
  const strong = cat.questions.filter((q) => q.rating === 4);
  const openers = {
    Strong: `${cat.name} yahan sabse strong area hai (${cat.score}/100).`,
    Moderate: `${cat.name} theek hai par poora nahi (${cat.score}/100).`,
    Vulnerable: `${cat.name} kamzor hai (${cat.score}/100).`,
    Critical: `${cat.name} pe serious dhyan dena padega (${cat.score}/100).`,
  };
  let text = openers[cat.band] || `${cat.name} score ${cat.score}/100.`;
  if (strong.length) text += ` ${strong.length} points pe solid evidence mila.`;
  if (weak.length) {
    const names = weak.slice(0, 3).map((q) => q.text.toLowerCase()).join(', ');
    text += ` Sabse zyada dhyan inpe chahiye: ${names}.`;
  }
  return text;
}

/** Executive summary paragraph, one of four band variants. */
function execSummary(score) {
  const b = score.risk_band;
  const weakest = [...score.category_scores].sort((a, b) => a.score - b.score).slice(0, 3);
  const strongest = [...score.category_scores].sort((a, b) => b.score - a.score)[0];
  const weakNames = weakest.map((c) => c.name).join(', ');
  const openers = {
    Strong: `Overall business health ${score.overall_score}/100 — Strong. Business well run hai aur systems jagah pe hain.`,
    Moderate: `Overall business health ${score.overall_score}/100 — Moderate. Business stable hai lekin kuch gaps score ko neeche kheench rahe hain.`,
    Vulnerable: `Overall business health ${score.overall_score}/100 — Vulnerable. Kai areas me gaps hain jo aage cash aur compliance problem banenge.`,
    Critical: `Overall business health ${score.overall_score}/100 — Critical. Bahut se areas me evidence ya system missing hai.`,
  };
  let text = openers[b] || `Overall score ${score.overall_score}/100.`;
  text += ` Sabse strong area: ${strongest.name} (${strongest.score}/100).`;
  text += ` Sabse kamzor: ${weakNames}.`;
  text += ` ${score.answered_from_documents} sawaal documents se, ${score.answered_from_form} form se, ${score.assumed_count} ke liye data nahi mila.`;
  return text;
}

module.exports = {
  questionNarrative, categoryNarrative, execSummary,
  METRIC_LABEL, ACTIONS, RATING_WORD, RATING_COLOUR, formatValue, label,
};
