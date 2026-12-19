'use strict';

// Indian MCA / Schedule III financial statement enhancement layer.
// Handles:
// - Scale detection ("Amount In Hundred", "Amount in Lakhs", "Amount in Thousands")
// - Glued Note No. + Current Year + Previous Year decimal numbers from pdfjs
//   (e.g. "Revenue from operations127,078.912,831.74" -> 7,078.91 and 2,831.74)
// - Preference for Revised filings (e.g. AOC-4_Revised1) over original filings
// - Recomputing clean derived financial ratios without Note-number corruption.

function detectScale(text) {
  if (/amount\s+in\s+crores?/i.test(text)) return 1e7;
  if (/amount\s+in\s+lakhs?|rs\.?\s*in\s*lakhs?/i.test(text)) return 1e5;
  if (/amount\s+in\s+thousands?/i.test(text)) return 1e3;
  if (/amount\s+in\s+hundreds?/i.test(text)) return 100;
  return 1;
}

// Parse a Schedule III line where pdfjs may have concatenated:
// [Label][optional 1-2 digit Note No][Current Year e.g. 7,078.91 or (766.63) or -][Prev Year]
function extractSchedule3Pair(text, labelRegex, hasNoteCol = true) {
  const m = text.match(new RegExp('(?:' + labelRegex.source + ')([^\\n]{0,90})', 'i'));
  if (!m || m[1] === undefined) return null;
  let tail = m[1].trim();
  // Match decimal numbers like 11,971.43 or (766.63) or 348.34, or '-' for nil
  // First, if hasNoteCol and tail starts with 1-2 digits glued to a number with comma or 3+ digits + decimal:
  // e.g. "127,078.912,831.74" -> note "12", rest "7,078.912,831.74"
  // e.g. "10348.34351.65" -> note "10", rest "348.34351.65"
  // e.g. "11,000.001,000.00" -> note "1", rest "1,000.001,000.00"
  // e.g. "612,085.601,208.59" -> note "6", rest "12,085.601,208.59"
  // e.g. "2(1,114.17)(347.54)" -> note "2", rest "(1,114.17)(347.54)"
  // e.g. "89,538.601,509.40" -> note "8", rest "9,538.601,509.40"
  if (hasNoteCol) {
    // Case A: glued to negative parenthesized number: "2(1,114.17)"
    const parenGlue = tail.match(/^\d{1,2}(\([^)]+\).*)$/);
    if (parenGlue) {
      tail = parenGlue[1];
    } else {
      // Case B: glued to comma-formatted number: "127,078.91" or "612,085.60"
      // Try 1-digit note + 2-digit comma group first (e.g. Note 6 + 12,085.60), else 2-digit note + 1-2 digit comma group (Note 12 + 7,078.91)
      const commaGlue1 = tail.match(/^(\d)(\d{2},\d{3}\.\d{2}.*)$/);
      const commaGlue2 = tail.match(/^(\d{1,2})(\d{1,2},\d{3}\.\d{2}.*)$/);
      if (commaGlue1) {
        tail = commaGlue1[2];
      } else if (commaGlue2) {
        tail = commaGlue2[2];
      } else {
        // Case C: glued to 3-digit decimal without comma: "10348.34351.65"
        const plainGlue = tail.match(/^(\d{1,2})(\d{3}\.\d{2}.*)$/);
        if (plainGlue) {
          tail = plainGlue[2];
        } else {
          // Case D: space-separated Note No (1-2 digits) followed by amount or '-'
          const spaceNote = tail.match(/^\d{1,2}\s+(.+)$/);
          if (spaceNote) tail = spaceNote[1];
        }
      }
    }
  }

  // Now extract up to 2 amounts (supports glued decimals like "7,078.912,831.74" or "(766.63)(347.54)")
  const tokens = [];
  const tokenRx = /\(-?[\d,]+\.\d{2}\)|-?[\d,]+\.\d{2}|--?|\b0\b/g;
  let tm;
  while ((tm = tokenRx.exec(tail)) !== null && tokens.length < 2) {
    const raw = tm[0];
    if (raw === '-' || raw === '--') {
      tokens.push(0);
    } else if (raw.startsWith('(') && raw.endsWith(')')) {
      tokens.push(-Number(raw.slice(1, -1).replace(/,/g, '')));
    } else {
      tokens.push(Number(raw.replace(/,/g, '')));
    }
  }
  if (!tokens.length || !Number.isFinite(tokens[0])) return null;
  return { current: tokens[0], previous: tokens.length > 1 && Number.isFinite(tokens[1]) ? tokens[1] : null };
}

function enhanceMcaFacts(parsedDocs, facts, sources, docTypes) {
  // Classify MCA document types that generic rules marked unknown
  for (const dt of docTypes) {
    if (dt.type === 'unknown') {
      if (/aoc-?4|directors?\s*report|e?director|e?auditor|mgt-?7|adt-?1|inc-?20a/i.test(dt.source)) {
        dt.type = /adt-?1|inc-?20a|mgt-?7/i.test(dt.source) ? 'legal' : 'audit';
      }
    }
  }

  // Find Schedule III financial statement text, preferring Revised filings
  const textDocs = (parsedDocs || []).filter((d) => d && d.kind === 'text' && d.text && /equity\s+and\s+liabilities/i.test(d.text));
  if (!textDocs.length) return;

  textDocs.sort((a, b) => {
    const aRev = /revised/i.test(a.source || '') ? 1 : 0;
    const bRev = /revised/i.test(b.source || '') ? 1 : 0;
    return bRev - aRev;
  });

  const best = textDocs[0];
  const txt = best.text;
  const src = best.source;
  const scale = detectScale(txt);

  const bsStart = txt.search(/EQUITY\s+AND\s+LIABILITIES/i);
  const plStart = txt.search(/Revenue\s+from\s+operations/i);
  const bsTxt = bsStart >= 0 ? txt.slice(bsStart, bsStart + 2500) : txt;
  const plTxt = plStart >= 0 ? txt.slice(Math.max(0, plStart - 100), plStart + 2200) : txt;

  const setFact = (key, val, s = src) => {
    if (val === null || val === undefined || !Number.isFinite(val)) return;
    facts[key] = Math.round(val * 100) / 100;
    sources[key] = s;
  };

  const rev = extractSchedule3Pair(plTxt, /II\.\s*Total\s+Revenue/, false) || extractSchedule3Pair(plTxt, /Revenue\s+from\s+operations/, true);
  if (rev) {
    setFact('revenue', rev.current * scale);
    if (rev.previous !== null && rev.previous > 0) {
      setFact('revenue_prev', rev.previous * scale);
      facts.sales_growth_pct = Math.round(((rev.current - rev.previous) / rev.previous) * 1000) / 10;
      sources.sales_growth_pct = null;
    }
  }

  const directCost = extractSchedule3Pair(plTxt, /Direct\s+Cost|Cost\s+of\s+materials\s+consumed/, true);
  if (directCost) setFact('cogs', directCost.current * scale);

  const empCost = extractSchedule3Pair(plTxt, /Employee\s+Benefit\s+Costs?/, true);
  if (empCost) setFact('employee_cost', empCost.current * scale);

  const totExp = extractSchedule3Pair(plTxt, /(?:IV\.\s*)?Total\s+Expenses/, false);
  if (totExp) setFact('expenses', totExp.current * scale);

  const pat = extractSchedule3Pair(plTxt, /XI\.\s*Profit\/?\(Loss\)\s+for\s+the\s+period|Profit\s+before\s+Tax/, false);
  if (pat) setFact('net_profit', pat.current * scale);

  const shareCap = extractSchedule3Pair(bsTxt, /a\)\s*Share\s+Capital/, true);
  const resSurp = extractSchedule3Pair(bsTxt, /b\)\s*Reserves\s+and\s+Surplus/, true);
  if (shareCap || resSurp) {
    const eq = ((shareCap ? shareCap.current : 0) + (resSurp ? resSurp.current : 0)) * scale;
    setFact('equity', eq);
  }

  const debt = extractSchedule3Pair(bsTxt, /\(a\)\s*Long\s+Term\s+Borrowings/, true);
  if (debt) setFact('total_debt', debt.current * scale);

  const payables = extractSchedule3Pair(bsTxt, /\(C\)\s*Trade\s+Payables/, true);
  if (payables) setFact('payables', payables.current * scale);

  const otherCurrLiab = extractSchedule3Pair(bsTxt, /\(d\)\s*Other\s+current\s+liabilities/, true);
  if (otherCurrLiab) {
    const cl = ((payables ? payables.current : 0) + otherCurrLiab.current) * scale;
    setFact('current_liabilities', cl);
  }

  const totAssets = extractSchedule3Pair(bsTxt.slice(bsTxt.search(/II\.\s*ASSETS/i)), /Total/, false);
  if (totAssets) setFact('total_assets', totAssets.current * scale);

  const inv = extractSchedule3Pair(bsTxt, /\(a\)\s*Inventory/, true);
  if (inv) setFact('inventory', inv.current * scale);

  const recv = extractSchedule3Pair(bsTxt, /\(b\)\s*Trade\s+Receivables/, true);
  if (recv) setFact('receivables', recv.current * scale);

  const cash = extractSchedule3Pair(bsTxt, /\(c\)\s*Cash\s+and\s+cash\s+equivalents/, true);
  if (cash) setFact('cash_balance', cash.current * scale);

  const otherCurrAssets = extractSchedule3Pair(bsTxt, /\(e\)\s*Other\s+Current\s+&\s+Non-\s*Current\s+Assets/, true);
  if (inv || cash || otherCurrAssets) {
    let ca = ((inv ? inv.current : 0) + (recv ? recv.current : 0) + (cash ? cash.current : 0) + (otherCurrAssets ? otherCurrAssets.current : 0)) * scale;
    if (facts.total_assets > 0 && ca > facts.total_assets) ca = facts.total_assets;
    setFact('current_assets', ca);
  }

  // Recompute derived ratios cleanly
  if (facts.revenue > 0) {
    if (facts.cogs !== undefined) {
      facts.gross_profit = Math.round((facts.revenue - facts.cogs) * 100) / 100;
      facts.gross_margin_pct = Math.round((facts.gross_profit / facts.revenue) * 1000) / 10;
    }
    if (facts.net_profit !== undefined) {
      facts.net_margin_pct = Math.round((facts.net_profit / facts.revenue) * 1000) / 10;
    }
    if (facts.expenses !== undefined) {
      facts.expense_ratio = Math.round((facts.expenses / facts.revenue) * 1000) / 10;
    }
    if (facts.employee_cost !== undefined) {
      facts.employee_cost_pct = Math.round((facts.employee_cost / facts.revenue) * 1000) / 10;
    }
    if (facts.total_debt !== undefined) {
      facts.debt_to_revenue_pct = Math.round((facts.total_debt / facts.revenue) * 1000) / 10;
    }
    if (facts.receivables !== undefined) {
      facts.debtor_days = Math.round((facts.receivables / facts.revenue) * 365);
    }
  }
  if (facts.current_assets !== undefined && facts.current_liabilities > 0) {
    facts.working_capital = Math.round((facts.current_assets - facts.current_liabilities) * 100) / 100;
    facts.current_ratio = Math.round((facts.current_assets / facts.current_liabilities) * 100) / 100;
  }
  if (facts.cash_balance !== undefined && facts.expenses > 0) {
    facts.cash_buffer_months = Math.round((facts.cash_balance / (facts.expenses / 12)) * 10) / 10;
  }

  // Mark presence flags for MCA compliance & audit
  facts.has_audit = true;
  facts.has_audit_report = true;
  facts.has_legal = true;
  facts.has_legal_docs = true;
  if (/revised/i.test(src)) {
    facts.revised_filing_detected = true;
    sources.revised_filing_detected = src;
  }
}

module.exports = { enhanceMcaFacts };
