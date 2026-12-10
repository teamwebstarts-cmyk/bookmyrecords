'use strict';

/**
 * Locally-authored 100-question ruleset.
 * No model calls: each question resolves to a document metric, document presence,
 * a customer intake answer, or an explicitly marked unassessed item.
 * Rating scale: 1 = evidence gap / high risk; 4 = strong evidence / low risk.
 */

const metric = (key, direction, cuts, unit) => ({ kind: 'metric', metric: key, direction, cuts, unit });
const presence = (doc) => ({ kind: 'presence', doc });
const form = (field) => ({ kind: 'form', field });
const assumed = () => ({ kind: 'assumed' });
const q = (text, dataSource, resolver) => ({ text, dataSource, resolver });

const definitions = [
  {
    id: 'financial', name: 'Financial Health & Performance', questions: [
      q('Actual profit vs reported profit', 'Audit report & books', metric('profit_variance_pct', 'down', [2, 5, 10], '%')),
      q('Sales growth over the last 2–3 years', 'Audit report / books', metric('sales_growth_pct', 'up', [0, 5, 15], '%')),
      q('Gross profit margin', 'Audit report / books', metric('gross_margin_pct', 'up', [10, 20, 35], '%')),
      q('Net profit margin', 'Audit report / books', metric('net_margin_pct', 'up', [2, 5, 10], '%')),
      q('Cash flow management and runway', 'Cash flow report / bank statement', metric('cash_buffer_months', 'up', [1, 2, 4], 'months')),
      q('Working capital management', 'Audit report / books', metric('current_ratio', 'up', [0.8, 1.2, 2], 'x')),
      q('Outstanding receivables collection period', 'Audit report / books', metric('debtor_days', 'down', [30, 60, 90], 'days')),
      q('Outstanding payables period', 'Audit report / books', metric('creditor_days', 'down', [30, 60, 90], 'days')),
      q('Business debt relative to revenue', 'Loan sanction letter / audit report', metric('debt_to_revenue_pct', 'down', [25, 50, 100], '%')),
      q('Financial planning and budgeting', 'Budget', presence('budget')),
    ],
  },
  {
    id: 'accounting', name: 'Accounting & Bookkeeping', questions: [
      q('Regularity of bookkeeping', 'Books / ledger export', metric('ledger_count', 'up', [12, 50, 200], 'entries')),
      q('Accuracy of purchase entries', 'Purchase register / books', metric('purchase_entries_value', 'recorded', [], '₹ recorded')),
      q('Accuracy of sales entries', 'Sales register / books', metric('sales_entries_value', 'recorded', [], '₹ recorded')),
      q('Expense classification', 'Books / ledger export', metric('ledger_accounts', 'up', [5, 10, 20], 'accounts')),
      q('Bank reconciliation', 'Bank statement & books', metric('bank_recon_ok', 'boolean', [0, 0, 0], 'status')),
      q('Cash and bank balance verification', 'Bank statement / audit report', metric('bank_closing', 'recorded', [], '₹ balance')),
      q('Debtor and creditor reconciliation', 'Ledger statement & books', presence('tally_ledger')),
      q('Ledger scrutiny', 'Ledger statement & books', metric('ledger_accounts', 'up', [5, 10, 20], 'accounts')),
      q('Monthly financial statements prepared', 'Audit report / books', presence('audit')),
      q('Books finalisation and documentation', 'Audit report / books', presence('audit')),
    ],
  },
  {
    id: 'sales', name: 'Sales & Marketing', questions: [
      q('Sales strategy documented', 'Business internal policies', presence('sop')),
      q('Customer acquisition cost tracked', 'Lead cost / CRM report', metric('customer_acquisition_cost', 'down', [5000, 2000, 500], '₹ per customer')),
      q('Customer retention / repeat rate', 'Customer repetition / CRM', metric('repeat_rate_pct', 'up', [10, 25, 50], '%')),
      q('Lead generation system documented', 'Lead / CRM report', presence('crm')),
      q('Sales conversion ratio', 'Sales report / CRM', metric('conversion_rate_pct', 'up', [5, 10, 20], '%')),
      q('Sales team performance tracked', 'CRM report', presence('crm')),
      q('Product-wise sales analysis', 'Sales register / internal policies', metric('product_sales_count', 'up', [1, 5, 20], 'products')),
      q('Customer-wise sales concentration', 'CRM report', metric('top_customer_pct', 'down', [50, 30, 15], '% top customer')),
      q('Marketing return on investment', 'CRM report / marketing spend', metric('marketing_roi_pct', 'up', [0, 50, 150], '%')),
      q('Competitor analysis documented', 'Business internal policies', form('competitor_analysis')),
    ],
  },
  {
    id: 'inventory', name: 'Inventory & Purchase Management', questions: [
      q('Physical stock reconciles with book stock', 'Stock records', metric('stock_variance_pct', 'down', [10, 5, 2], '% variance')),
      q('Slow-moving inventory identified', 'Stock records', metric('slow_moving_pct', 'down', [30, 20, 10], '% of stock')),
      q('Non-moving inventory controlled', 'Stock records', metric('non_moving_pct', 'down', [20, 10, 5], '% of stock')),
      q('Dead stock identified and valued', 'Stock records', metric('dead_stock_value', 'down', [1000000, 500000, 100000], '₹')),
      q('ABC inventory analysis performed', 'Stock records', form('abc_analysis')),
      q('Reorder levels maintained', 'Stock records', metric('reorder_coverage_pct', 'up', [40, 70, 90], '% items')),
      q('Purchase price comparisons maintained', 'Purchase records', form('purchase_comparison')),
      q('Supplier performance tracked', 'Purchase-in-transit records', metric('supplier_on_time_pct', 'up', [50, 75, 90], '% on time')),
      q('Stock wastage and damage tracked', 'Stock records', metric('stock_wastage_pct', 'down', [10, 5, 2], '%')),
      q('Inventory turnover', 'Stock records & audit report', metric('inventory_turnover', 'up', [2, 4, 8], 'x/year')),
    ],
  },
  {
    id: 'compliance', name: 'Taxation & Legal Compliance', questions: [
      q('GST return filing status', 'GST portal / books', metric('gst_late_months', 'down', [0, 1, 3], 'late months')),
      q('GST input tax credit reconciliation', 'GST summary / books', metric('gst_itc_ratio', 'up', [50, 75, 90], '% of output tax')),
      q('GST output liability reconciliation', 'GST summary / books', presence('gst')),
      q('Income tax compliance records', 'Books / audit report', presence('audit')),
      q('TDS compliance records', 'Books / tax records', form('tds_compliance')),
      q('Advance tax planning', 'Books / budget', presence('budget')),
      q('Statutory registrations and licences', 'Legal compliance documents', presence('legal')),
      q('ROC and corporate compliance', 'Legal compliance documents', form('roc_compliance')),
      q('Tax notices or pending demands', 'Income tax / GST records', metric('tax_notices', 'down', [3, 1, 0], 'notices')),
      q('Compliance calendar and tracking', 'Compliance records', form('compliance_calendar')),
    ],
  },
  {
    id: 'hr', name: 'Human Resources & Team Management', questions: [
      q('Organisation structure defined', 'HR policies / organisation chart', presence('hr')),
      q('Employee roles and responsibilities documented', 'HR policies', presence('hr')),
      q('Employee productivity measured against targets', 'Target analysis', metric('productivity_attainment_pct', 'up', [50, 75, 100], '% target')),
      q('Employee attendance management', 'Attendance system', metric('attendance_present_rows', 'recorded', [], 'records')),
      q('Salary and payroll management records', 'Attendance / payroll system', metric('employee_cost_monthly', 'recorded', [], '₹ monthly payroll')),
      q('Employee retention tracked', 'HR policies', metric('employee_retention_pct', 'up', [60, 75, 90], '%')),
      q('Recruitment process documented', 'HR policies', presence('hr')),
      q('Employee training and development', 'HR policies', form('training_program')),
      q('Performance evaluation system', 'HR policies', form('performance_reviews')),
      q('Employee cost relative to revenue', 'Payroll & audit report', metric('employee_cost_pct', 'down', [40, 25, 15], '%')),
    ],
  },
  {
    id: 'operations', name: 'Operations & Process Management', questions: [
      q('Standard operating procedures documented', 'Cost / operations / process policies', presence('sop')),
      q('Daily operational monitoring', 'Operations report', form('daily_monitoring')),
      q('Workflow efficiency tracked', 'Operations report', form('workflow_kpis')),
      q('Production or service delivery efficiency', 'Operations report', form('delivery_efficiency')),
      q('Operational costs monitored', 'Books / operations report', metric('expense_ratio', 'down', [80, 60, 40], '% of revenue')),
      q('Quality control system in place', 'Operations policies', form('quality_control')),
      q('Wastage and resource utilisation tracked', 'Operations report', metric('stock_wastage_pct', 'down', [10, 5, 2], '%')),
      q('Delivery and turnaround time monitored', 'Operations report', form('turnaround_tracking')),
      q('Vendor and supplier management process', 'Purchase records / policies', form('vendor_review')),
      q('Internal control system documented', 'Operations policies', form('internal_controls')),
    ],
  },
  {
    id: 'technology', name: 'Technology & Digital Infrastructure', questions: [
      q('Accounting software used', 'Software details / books', metric('has_accounting_software', 'boolean', [0, 0, 0], 'status')),
      q('ERP or business management software used', 'Software details', metric('has_erp', 'boolean', [0, 0, 0], 'status')),
      q('Inventory management software used', 'Software details / stock records', metric('has_inventory_software', 'boolean', [0, 0, 0], 'status')),
      q('CRM system implemented', 'Software details / CRM report', metric('has_crm', 'boolean', [0, 0, 0], 'status')),
      q('Data backup system in place', 'Software details', metric('has_backup', 'boolean', [0, 0, 0], 'status')),
      q('Data security and access control', 'Software details', form('access_control')),
      q('Business processes automated', 'Software details', form('automation_processes')),
      q('Digital reporting and MIS available', 'MIS reports', metric('has_mis', 'boolean', [0, 0, 0], 'status')),
      q('Online presence and digital visibility', 'Platforms / website details', form('online_presence')),
      q('Technology cost measured against productivity', 'Software details / budget', form('technology_roi')),
    ],
  },
  {
    id: 'strategy', name: 'Business Strategy & Growth', questions: [
      q('Business vision and objectives documented', 'Business internal policies', form('vision_objectives')),
      q('Business model sustainability reviewed', 'Business internal policies', form('model_review')),
      q('Market demand analysis performed', 'Business internal policies', form('market_demand')),
      q('Competitive positioning understood', 'Business internal policies', form('competitive_position')),
      q('Product and service profitability tracked', 'Audit report / sales records', metric('gross_margin_pct', 'up', [10, 20, 35], '% gross margin')),
      q('New market opportunities assessed', 'Business internal policies', form('new_markets')),
      q('Customer diversification', 'CRM report', metric('top3_customer_pct', 'down', [80, 60, 40], '% top 3')),
      q('Expansion and scalability planning', 'Business internal policies', form('expansion_plan')),
      q('Business performance KPIs maintained', 'MIS reports', metric('has_mis', 'boolean', [0, 0, 0], 'status')),
      q('Strategic planning and execution reviewed', 'Business internal policies', form('strategic_review')),
    ],
  },
  {
    id: 'risk', name: 'Risk Management & Business Sustainability', questions: [
      q('Financial risk assessment', 'Audit report / bank statement', metric('cash_buffer_months', 'up', [1, 2, 4], 'months buffer')),
      q('Customer concentration risk', 'CRM report', metric('top_customer_pct', 'down', [50, 30, 15], '% top customer')),
      q('Supplier dependency risk', 'Purchase / supplier records', metric('supplier_count', 'up', [1, 3, 5], 'suppliers')),
      q('Fraud and misappropriation controls', 'Business internal policies', form('fraud_controls')),
      q('Business continuity plan', 'Business internal policies', form('continuity_plan')),
      q('Legal and contractual risks reviewed', 'Legal compliance documents', presence('legal')),
      q('Insurance coverage in place', 'Business internal policies / insurance policy', metric('has_insurance', 'boolean', [0, 0, 0], 'status')),
      q('Owner dependency risk managed', 'Business internal policies', form('owner_dependency')),
      q('Emergency fund and contingency planning', 'Budget / bank statement', metric('cash_buffer_months', 'up', [1, 2, 4], 'months')),
      q('Succession and long-term sustainability planning', 'Business internal policies', form('succession_plan')),
    ],
  },
];

const questions = [];
for (const category of definitions) {
  category.questions.forEach((entry, index) => {
    questions.push({
      id: `${category.id}-${String(index + 1).padStart(2, '0')}`,
      number: questions.length + 1,
      category_id: category.id,
      category_name: category.name,
      text: entry.text,
      dataSource: entry.dataSource,
      resolver: entry.resolver,
      points: 1,
    });
  });
}

module.exports = { questions, categories: definitions.map(({ id, name }) => ({ id, name })) };
