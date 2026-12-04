// n8n Code node: "Apply reviewer fixes"
// Takes the reviewer's corrections, recalculates and checks the required fields again.
// Only clean rows are saved: a shipment that still misses something required is NOT saved,
// and the page tells the reviewer what to fix.
const body = $input.first().json.body || {};
let p;
try { p = JSON.parse(body.payload); } catch (e) { throw new Error('The review page sent no data. Open the document again from the upload form.'); }
const round = (n) => Math.round(n * 100) / 100;
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function parseNumber(v) {
  let s = String(v).replace(/(SEK|kr|kg|st|%)/gi, '').replace(/[\s  ]/g, '');
  if (!s) return null;
  const lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
  if (lc > -1 && ld > -1) s = lc > ld ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (lc > -1) s = /,\d{1,2}$/.test(s) ? s.replace(/,(?=\d{1,2}$)/, '.').replace(/,/g, '') : s.replace(/,/g, '');
  return /^-?\d+(\.\d+)?$/.test(s) ? parseFloat(s) : null;
}
function parseDate(v) {
  const m = String(v).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCMonth() === +m[2] - 1 ? m[0] : null;
}

const rows = [];
const blocked = [];
const outcome = [];
let skipped = 0;
p.records.forEach((orig, i) => {
  if ((body[`d_${i}`] || 'save') === 'skip') { skipped++; outcome[i] = 'Not saved (reviewer chose)'; return; }
  const r = { ...orig };
  const problems = [];
  for (const f of p.editable) {
    const name = `f_${i}_${f.key}`;
    if (!(name in body)) continue;
    const raw = String(body[name]).trim();
    let v = null;
    if (raw !== '') {
      if (f.type === 'number') { v = parseNumber(raw); if (v === null) problems.push(`${f.header} "${raw}" is not a number`); }
      else if (f.type === 'date') { v = parseDate(raw); if (!v) problems.push(`${f.header} "${raw}" is not a date`); }
      else v = raw;
    }
    r[f.key] = v;
  }
  for (const c of p.calculations) {
    if (c.onlyWhen && !new RegExp(c.onlyWhen.pattern, 'i').test(String(r[c.onlyWhen.key] ?? ''))) { r[c.key] = null; continue; }
    const a = typeof c.a === 'number' ? c.a : r[c.a], b = typeof c.b === 'number' ? c.b : r[c.b];
    r[c.key] = a === null || a === undefined || b === null || b === undefined || (c.op === 'divide' && b === 0) ? null : round(c.op === 'multiply' ? a * b : a / b);
  }
  for (const q of p.required) if (r[q.key] === null || r[q.key] === undefined || r[q.key] === '') problems.push(`${q.label} is missing`);

  const rec = `${p.recordName} ${orig.record_no}${orig.shipment_number ? ` (${orig.shipment_number})` : ''}`;
  if (problems.length) { blocked.push(`${rec}: ${problems.join(', ')}`); outcome[i] = 'Not saved (still needs a fix)'; return; }

  const row = {};
  for (const [header, key, kind] of p.columns) {
    let v = r[key];
    if (v === undefined || v === null) v = '';
    if (typeof v === 'string' && v !== '' && (kind === 'text' || /^[=+\-@]/.test(v))) v = "'" + v;
    row[header] = v;
  }
  rows.push(row);
  outcome[i] = 'Fixed and saved';
});

const total = rows.length;
// Page shown after Save, in Matmissionen's colours (black, warm beige, white cards).
const STYLE = `<link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700&family=Libre+Franklin:wght@400;600&display=swap" rel="stylesheet"><style>body{margin:0;font:16px/1.5 "Libre Franklin","Helvetica Neue",Arial,sans-serif;color:#000;background:#F6EADE}.top{background:#000;color:#fff;padding:22px 28px;border-radius:0 0 32px 32px;font:700 15px/1 "Barlow Condensed","Arial Narrow",sans-serif;letter-spacing:.08em}.card{max-width:600px;margin:40px auto;background:#fff;border-radius:32px;padding:32px 36px}h1{font:700 34px/1.05 "Barlow Condensed","Arial Narrow",sans-serif;text-transform:uppercase;margin:0 0 14px}li{margin:4px 0}.bad{border-left:6px solid #F2A20D;background:#FDF1DA;border-radius:12px;padding:10px 16px;margin:14px 0}.bad ul{margin:6px 0 0;padding-left:20px}.muted{color:#5c5650}.btns{display:flex;gap:10px;flex-wrap:wrap;margin-top:22px}.btn{display:inline-block;font:700 19px/1 "Barlow Condensed","Arial Narrow",sans-serif;letter-spacing:.03em;padding:13px 26px;border-radius:80px;border:1px solid #000;background:#000;color:#fff;text-decoration:none;cursor:pointer}.btn.light{background:#fff;color:#000}</style>`;
const savedHtml = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${total ? 'Saved' : 'Not saved'}</title>${STYLE}</head><body><div class="top">MATMISSIONEN · INVOICE CHECK</div><div class="card">
<h1>${total ? `Saved ${total} ${esc(p.recordName)}${total === 1 ? '' : 's'} to the sheet ✔` : 'Nothing was saved'}</h1>
${skipped ? `<p>${skipped} not saved, as you chose.</p>` : ''}
${blocked.length ? `<div class="bad"><b>Not saved, still needs a fix:</b><ul>${blocked.map((b) => `<li>${esc(b)}</li>`).join('')}</ul></div>` : ''}
<p class="muted">Document: ${esc(p.source_file || '')}</p>
<div class="btns">${blocked.length ? '<button class="btn light" onclick="history.back()">Go back and fix</button>' : ''}<a class="btn" href="/form/matmissionen">Add another document</a></div>
</div></body></html>`;

// One line for the Log tab: who uploaded the document and who checked it.
const invoices = [...new Set(p.records.map((r) => r.invoice_number).filter(Boolean))];
const log = {
  'Invoice number': invoices.length ? "'" + invoices.join(', ') : '',
  'Document': String(p.source_file || '').replace(/^[=+\-@]/, "'$&"),
  'Uploaded by': String(p.uploadedBy || 'unknown').replace(/^[=+\-@]/, "'$&"),
  'Reviewed by': String(body.reviewer || '').trim().replace(/^[=+\-@]/, "'$&") || 'unknown',
  'Shipments saved': `${total} of ${p.records.length}`,
};

// One line per problem the checks found, for the Mistakes tab and the statistics.
// 'Invoice error?' = Yes when the invoice itself is wrong, No when we just could not read it.
const KINDS = [
  [/could not read|AI answer|was found in the document/i, 'Could not be read', 'No'],
  [/add up to/i, 'Cost lines do not add up to the total', 'Yes'],
  [/% of .* but the invoice says/i, 'Wrong surcharge percentage', 'Yes'],
  [/^duplicate/i, 'Invoiced twice (already in the sheet)', 'Yes'],
  [/odd value: .*(price|kwh)/i, 'Unusual price', 'Yes'],
  [/odd value: .*kg per pallet/i, 'Unusual weight per pallet', 'Yes'],
  [/days away|in the future/i, 'Odd date', 'Yes'],
  [/before it starts/i, 'Wrong billing period', 'Yes'],
  [/is not printed for this/i, 'Total not printed (page break)', 'No'],
  [/is missing/i, 'Missing information', 'Maybe'],
];
const safe = (v) => String(v ?? '').replace(/^[=+\-@]/, "'$&");
const reviewer = safe(String(body.reviewer || '').trim()) || 'unknown';
const mistakes = [];
p.records.forEach((orig, i) => {
  // Only shipments that were really saved go into the Mistakes tab.
  if (outcome[i] !== 'Fixed and saved') return;
  const edited = String(body[`f_${i}_freight_company`] ?? '').trim();
  const company = edited || orig.freight_company || orig.supplier || 'Not on the invoice';
  for (const line of String(orig.issues_text || '').split('\n')) {
    // Problems, plus warnings about a field that was not on the invoice (for the data quality view).
    const missingWarning = line.startsWith('Warning') && /is missing\.?$/.test(line);
    if (!line.startsWith('PROBLEM') && !missingWarning) continue;
    const msg = line.replace(/^(PROBLEM|Warning) – [^:]*: /, '').replace(/\.$/, '');
    let kind = KINDS.find(([re]) => re.test(msg)) || [null, 'Other', 'Maybe'];
    // Lines that do not add up are usually a line we missed when reading. If the reviewer kept the
    // printed total, the invoice was right, so it is not the company's mistake.
    if (/add up to/i.test(msg)) {
      const typed = parseNumber(String(body[`f_${i}_price_ex_vat`] ?? orig.price_ex_vat ?? ''));
      const keptTotal = typed !== null && orig.price_ex_vat !== null && Math.abs(typed - orig.price_ex_vat) < 0.01;
      kind = keptTotal ? [null, 'A cost line was missed when reading', 'No'] : [null, 'Cost lines do not add up to the total', 'Yes'];
    }
    mistakes.push({
      'Invoice number': orig.invoice_number ? "'" + orig.invoice_number : '',
      'Freight company': safe(company),
      'Shipment': `${orig.record_no}${orig.shipment_number ? ` (${orig.shipment_number})` : ''}`,
      'Kind of mistake': kind[1],
      'Invoice error?': kind[2],
      'Details': safe(msg),
      'What happened': outcome[i] || '',
      'Reviewed by': reviewer,
    });
  }
});

// The sheet to write to comes from the Document type config, carried here by the review page.
const sheet = { _sheetId: String(p.sheetId || ''), _sheetTab: p.sheetTab };
if (!total) return [{ json: { _nothing: true, ...sheet, _savedHtml: savedHtml, _log: log, _mistakes: mistakes } }];
if (!sheet._sheetId) throw new Error('This review page is from an older version and does not say which sheet to use. Upload the document again.');
return rows.map((row) => ({ json: { ...row, ...sheet, _savedHtml: savedHtml, _log: log, _mistakes: mistakes } }));
