'use strict';

// Shared formatting, human-readable business metric labels, and pure SVG chart
// builders for the 5-page Big-4 style Business Health Audit Report.

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtInrCompact(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return '—';
  const abs = Math.abs(num);
  if (abs >= 1e7) return '₹' + (num / 1e7).toFixed(2) + ' Cr';
  if (abs >= 1e5) return '₹' + (num / 1e5).toFixed(2) + ' L';
  return '₹' + num.toLocaleString('en-IN');
}

function fmtValue(v, unit) {
  if (v === null || v === undefined) return '—';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'number') {
    if (unit && unit.startsWith('₹')) return fmtInrCompact(v);
    if (unit === '%') return v.toFixed(v % 1 === 0 ? 0 : 1) + '%';
    const n = Math.abs(v) >= 1000 ? v.toLocaleString('en-IN') : String(Number(v.toFixed ? v.toFixed(2) : v));
    return unit ? `${n} ${unit}` : n;
  }
  return String(v);
}

// Curated business KPI definitions (hides raw internal flags like attendance_present_rows or bank_recon_ok)
const CURATED_KPIS = [
  { key: 'revenue', label: 'Annual Revenue', unit: '₹', group: 'Financial Performance' },
  { key: 'net_profit', label: 'Net Profit', unit: '₹', group: 'Financial Performance' },
  { key: 'gross_margin_pct', label: 'Gross Profit Margin', unit: '%', group: 'Financial Performance' },
  { key: 'net_margin_pct', label: 'Net Profit Margin', unit: '%', group: 'Financial Performance' },
  { key: 'sales_growth_pct', label: 'Sales Growth (YoY)', unit: '%', group: 'Financial Performance' },
  { key: 'expense_ratio', label: 'Operating Expense Ratio', unit: '%', group: 'Financial Performance' },
  { key: 'current_ratio', label: 'Current Ratio (Liquidity)', unit: 'x', group: 'Liquidity & Working Capital' },
  { key: 'cash_buffer_months', label: 'Cash Runway', unit: 'months', group: 'Liquidity & Working Capital' },
  { key: 'debtor_days', label: 'Receivables Collection Period', unit: 'days', group: 'Liquidity & Working Capital' },
  { key: 'creditor_days', label: 'Payables Settlement Period', unit: 'days', group: 'Liquidity & Working Capital' },
  { key: 'debt_to_revenue_pct', label: 'Debt-to-Revenue Ratio', unit: '%', group: 'Liquidity & Working Capital' },
  { key: 'bank_closing', label: 'Closing Bank Balance', unit: '₹', group: 'Liquidity & Working Capital' },
  { key: 'gst_itc_ratio', label: 'GST Input Tax Credit Match', unit: '%', group: 'Compliance & Operations' },
  { key: 'gst_late_months', label: 'Late GST Filings', unit: 'months', group: 'Compliance & Operations' },
  { key: 'inventory_turnover', label: 'Inventory Turnover', unit: 'x/year', group: 'Compliance & Operations' },
  { key: 'stock_variance_pct', label: 'Physical vs Book Stock Variance', unit: '%', group: 'Compliance & Operations' },
  { key: 'employee_cost_pct', label: 'Employee Cost Share of Revenue', unit: '%', group: 'People & Sales' },
  { key: 'repeat_rate_pct', label: 'Repeat Customer Rate', unit: '%', group: 'People & Sales' },
  { key: 'conversion_rate_pct', label: 'Lead Conversion Rate', unit: '%', group: 'People & Sales' },
  { key: 'top_customer_pct', label: 'Top Customer Concentration', unit: '%', group: 'People & Sales' },
];

const CATEGORY_ACTIONS = {
  financial: 'Institute weekly cash-flow forecasting, tighten receivables below 60 days, and protect operating margins.',
  accounting: 'Enforce monthly book closing, automated bank reconciliation, and full voucher classification.',
  sales: 'Standardize CRM pipeline tracking, reduce top-customer concentration, and measure channel ROI.',
  inventory: 'Run monthly physical stock counts, clear slow/dead stock, and enforce min-max reorder levels.',
  compliance: 'Maintain a statutory calendar for GST/TDS/ROC filings and reconcile GSTR-2B monthly.',
  hr: 'Document role scorecards, align payroll cost with productivity targets, and formalize reviews.',
  operations: 'Standardize core SOPs, track turnaround SLAs, and institute formal quality-control gates.',
  technology: 'Centralize accounting/ERP backups, enforce role-based access control, and automate MIS.',
  strategy: 'Document a 12-month growth roadmap, competitor benchmarks, and formal expansion milestones.',
  risk: 'Verify comprehensive business insurance, dual-approval fraud controls, and continuity plans.',
};

function scoreColor(score) {
  if (score == null) return '#94A3B8';
  if (score >= 80) return '#047857';
  if (score >= 65) return '#0D9488';
  if (score >= 50) return '#B45309';
  return '#B91C1C';
}

function buildRadialGaugeSvg(score, bandLabel) {
  const val = typeof score === 'number' ? Math.max(0, Math.min(100, score)) : 0;
  const r = 54;
  const c = 2 * Math.PI * r;
  const dash = ((val / 100) * c).toFixed(1);
  const color = scoreColor(score);
  return `<svg width="144" height="144" viewBox="0 0 144 144" aria-label="Overall Business Health Score">
    <circle cx="72" cy="72" r="${r}" fill="none" stroke="#E2E8F0" stroke-width="12"/>
    <circle cx="72" cy="72" r="${r}" fill="none" stroke="${color}" stroke-width="12"
      stroke-dasharray="${dash} ${c.toFixed(1)}" stroke-linecap="round" transform="rotate(-90 72 72)"/>
    <text x="72" y="68" text-anchor="middle" font-size="26" font-weight="700" fill="#0F172A">${score == null ? '—' : esc(score)}</text>
    <text x="72" y="86" text-anchor="middle" font-size="11" font-weight="600" fill="#64748B">/ 100</text>
    <text x="72" y="104" text-anchor="middle" font-size="10.5" font-weight="700" fill="${color}">${esc(bandLabel || '')}</text>
  </svg>`;
}

function buildPillarBarChartSvg(categories) {
  const rows = (categories || []).slice(0, 10);
  const rowH = 26;
  const top = 18;
  const left = 210;
  const barW = 360;
  const h = top + rows.length * rowH + 22;
  const benchmarkX = left + (0.75 * barW);

  const bars = rows.map((c, idx) => {
    const y = top + idx * rowH;
    const s = typeof c.score === 'number' ? Math.max(0, Math.min(100, c.score)) : 0;
    const w = c.score == null ? 0 : (s / 100) * barW;
    const col = scoreColor(c.score);
    const label = c.name.length > 30 ? c.name.slice(0, 29) + '…' : c.name;
    return `
      <text x="${left - 10}" y="${y + 15}" text-anchor="end" font-size="11" font-weight="600" fill="#1E293B">${esc(label)}</text>
      <rect x="${left}" y="${y + 4}" width="${barW}" height="14" rx="4" fill="#F1F5F9"/>
      <rect x="${left}" y="${y + 4}" width="${w.toFixed(1)}" height="14" rx="4" fill="${col}"/>
      <text x="${left + barW + 10}" y="${y + 15}" font-size="11" font-weight="700" fill="#0F172A">${c.score == null ? 'N/A' : c.score.toFixed(1)}</text>
    `;
  }).join('');

  return `<svg width="100%" viewBox="0 0 640 ${h}" xmlns="http://www.w3.org/2000/svg" aria-label="10-Pillar Maturity Scorecard">
    ${bars}
    <line x1="${benchmarkX.toFixed(1)}" y1="${top - 4}" x2="${benchmarkX.toFixed(1)}" y2="${h - 16}" stroke="#475569" stroke-width="1.2" stroke-dasharray="4 3"/>
    <text x="${benchmarkX.toFixed(1)}" y="${h - 4}" text-anchor="middle" font-size="9.5" fill="#475569">75 Target Benchmark</text>
  </svg>`;
}

function buildFinancialProfileSvg(facts) {
  const items = [
    { label: 'Gross Margin', val: facts.gross_margin_pct, max: 100, suffix: '%', color: '#0D9488' },
    { label: 'Net Profit Margin', val: facts.net_margin_pct, max: 100, suffix: '%', color: '#0284C7' },
    { label: 'Employee Cost / Rev', val: facts.employee_cost_pct, max: 100, suffix: '%', color: '#D97706' },
    { label: 'Debt / Revenue', val: facts.debt_to_revenue_pct, max: 100, suffix: '%', color: '#475569' },
  ].filter((x) => typeof x.val === 'number');

  if (!items.length) return '';

  const rowH = 28;
  const left = 140;
  const barW = 240;
  const h = 14 + items.length * rowH + 8;

  const bars = items.map((it, idx) => {
    const y = 10 + idx * rowH;
    const clamped = Math.max(0, Math.min(it.max, it.val));
    const w = (clamped / it.max) * barW;
    return `
      <text x="${left - 8}" y="${y + 15}" text-anchor="end" font-size="10.5" font-weight="600" fill="#334155">${esc(it.label)}</text>
      <rect x="${left}" y="${y + 5}" width="${barW}" height="12" rx="3" fill="#F1F5F9"/>
      <rect x="${left}" y="${y + 5}" width="${w.toFixed(1)}" height="12" rx="3" fill="${it.color}"/>
      <text x="${left + barW + 8}" y="${y + 15}" font-size="10.5" font-weight="700" fill="#0F172A">${it.val.toFixed(1)}${it.suffix}</text>
    `;
  }).join('');

  return `<svg width="100%" viewBox="0 0 440 ${h}" xmlns="http://www.w3.org/2000/svg" aria-label="Financial Ratios">
    ${bars}
  </svg>`;
}

function buildRiskMatrixSvg(weakQuestions) {
  const w = 620;
  const h = 228;
  const q1 = (weakQuestions || []).filter((q) => q.rating === 1).slice(0, 4);
  const q2 = (weakQuestions || []).filter((q) => q.rating === 2).slice(0, 4);

  const renderBullets = (list, x, startY, color) => {
    if (!list.length) return `<text x="${x}" y="${startY}" font-size="10.5" fill="#64748B">None identified</text>`;
    return list.map((item, i) => {
      const txt = item.text.length > 36 ? item.text.slice(0, 35) + '…' : item.text;
      return `<circle cx="${x + 4}" cy="${startY + i * 17 - 3}" r="3" fill="${color}"/>
        <text x="${x + 12}" y="${startY + i * 17}" font-size="10.5" fill="#1E293B">${esc(txt)}</text>`;
    }).join('');
  };

  return `<svg width="100%" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" aria-label="Risk Exposure Matrix">
    <rect x="0" y="0" width="302" height="114" rx="8" fill="#FEF2F2" stroke="#FECACA"/>
    <text x="14" y="20" font-size="11" font-weight="700" fill="#991B1B">CRITICAL / IMMEDIATE (0–30 Days)</text>
    ${renderBullets(q1, 14, 40, '#B91C1C')}

    <rect x="318" y="0" width="302" height="114" rx="8" fill="#FFFBEB" stroke="#FDE68A"/>
    <text x="332" y="20" font-size="11" font-weight="700" fill="#92400E">ELEVATED / SHORT-TERM (30–60 Days)</text>
    ${renderBullets(q2.slice(0, 4), 332, 40, '#D97706')}

    <rect x="0" y="126" width="302" height="92" rx="8" fill="#F0F9FF" stroke="#BAE6FD"/>
    <text x="14" y="146" font-size="11" font-weight="700" fill="#075985">PROCESS &amp; CONTROLS (60–90 Days)</text>
    <text x="14" y="168" font-size="10.5" fill="#334155">Formalize SOPs, MIS dashboards, and</text>
    <text x="14" y="184" font-size="10.5" fill="#334155">periodic review cadences across teams.</text>

    <rect x="318" y="126" width="302" height="92" rx="8" fill="#F0FDF4" stroke="#BBF7D0"/>
    <text x="332" y="146" font-size="11" font-weight="700" fill="#065F46">PROTECT &amp; SCALE</text>
    <text x="332" y="168" font-size="10.5" fill="#334155">Sustain strong compliance, cash runway,</text>
    <text x="332" y="184" font-size="10.5" fill="#334155">and revenue momentum while fixing gaps.</text>
  </svg>`;
}

module.exports = {
  esc,
  fmtInrCompact,
  fmtValue,
  CURATED_KPIS,
  CATEGORY_ACTIONS,
  scoreColor,
  buildRadialGaugeSvg,
  buildPillarBarChartSvg,
  buildFinancialProfileSvg,
  buildRiskMatrixSvg,
};
