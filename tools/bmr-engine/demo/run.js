'use strict';

// End-to-end demo: reads every document in ./samples, scores the business
// against the 100-question ruleset, and writes a Markdown + HTML report.
//
// Run:  node demo/run.js

const fs = require('fs');
const path = require('path');

const { runPipelineFromDir } = require('..');

const SAMPLES = path.join(__dirname, 'samples');
const OUT = path.join(__dirname, 'out');

const client = {
  business_name: 'Sharma Traders Pvt Ltd',
  contact_name: 'Rakesh Sharma',
  phone: '+91 98110 22334',
  uen: '07ABCDE1234F1Z5',
  form: {
    competitor_analysis: true,
    abc_analysis: true,
    purchase_comparison: false,
    tds_compliance: true,
    roc_compliance: true,
    compliance_calendar: false,
    training_program: true,
    performance_reviews: false,
    daily_monitoring: true,
    workflow_kpis: true,
    delivery_efficiency: false,
    quality_control: true,
    turnaround_tracking: true,
    vendor_review: false,
    internal_controls: true,
    access_control: false,
    automation_processes: true,
    online_presence: true,
    technology_roi: false,
    vision_objectives: true,
    model_review: false,
    market_demand: true,
    competitive_position: true,
    new_markets: false,
    expansion_plan: true,
    strategic_review: false,
    fraud_controls: true,
    continuity_plan: false,
    owner_dependency: 2,
    succession_plan: false,
  },
};

function main() {
  fs.mkdirSync(OUT, { recursive: true });

  const result = runPipelineFromDir(SAMPLES, client);
  const { score, errors, docTypes } = result;

  const mdPath = path.join(OUT, 'report.md');
  const htmlPath = path.join(OUT, 'report.html');
  fs.writeFileSync(mdPath, result.markdown, 'utf8');
  fs.writeFileSync(htmlPath, result.html, 'utf8');

  console.log('=== BMR ENGINE DEMO ===');
  console.log('Business      : ' + client.business_name);
  console.log('Documents read: ' + docTypes.length);
  for (const d of docTypes) console.log('   - ' + d.source + '  [' + d.type + ']');
  if (errors.length) {
    console.log('Parse errors  : ' + errors.length);
    for (const e of errors) console.log('   ! ' + e.source + ' -> ' + e.message);
  } else {
    console.log('Parse errors  : none');
  }

  console.log('');
  console.log('Overall score : ' + score.overall_score + ' / 100  (' + score.risk_band + ')');
  console.log(
    'Answered      : ' +
      score.answered_from_documents +
      ' from documents, ' +
      score.answered_from_form +
      ' from form, ' +
      score.assumed_count +
      ' assumed'
  );
  console.log('Source counts : ' + JSON.stringify(score.source_counts));
  console.log('');
  console.log('Category scores:');
  for (const c of score.category_scores) {
    const bar = '#'.repeat(Math.round(c.score / 5)).padEnd(20, '.');
    console.log('  ' + bar + '  ' + String(c.score).padStart(5) + '  ' + c.band.padEnd(10) + '  ' + c.name);
  }

  console.log('');
  console.log('Report written:');
  console.log('  ' + mdPath);
  console.log('  ' + htmlPath);
}

main();
