// Reads what the reviewer typed on the review page and checks it again with plain code: numbers, dates, required boxes.
// Then it prepares the sheet rows, the Log line, the Mistakes lines and the result page. Only shipments marked
// "Save to the sheet" with every required box filled are saved; nothing else is written.
const body = $input.first().json.body || {};
let p = null;
try { p = typeof body.payload === 'string' ? JSON.parse(body.payload) : body.payload; } catch (e) { p = null; }
if (!p || !Array.isArray(p.records)) throw new Error('The review page sent no data. Open the document again from the upload form.');
if (!p.sheetId) throw new Error('This review page is from an older version and does not say which sheet to use. Upload the document again.');

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const empty = (v) => v === null || v === undefined || v === '';
const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
const rn = p.recordName || 'shipment';
// The record word in Swedish and English (one, many), sent along by the review page.
const W = p.words || { sv: ['rad', 'rader'], en: [rn, `${rn}s`] };
const count = (lang, n) => `${n} ${W[lang][n === 1 ? 0 : 1]}`;
const T = (svText, enText) => `<span class="sv">${esc(svText)}</span><span class="en">${esc(enText)}</span>`;
const guard = (v) => (typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v);
function toNumber(v) {
  let s = String(v).replace(/−/g, '-').replace(/SEK|kr\.?|kg|st\.?|%/gi, '').replace(/[\s  ]/g, '');
  if (!s) return NaN;
  const lc = s.lastIndexOf(',');
  const ld = s.lastIndexOf('.');
  if (lc >= 0 && ld >= 0) s = lc > ld ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (lc >= 0) s = /^[^,]*,\d{1,2}$/.test(s) ? s.replace(',', '.') : s.replace(/,/g, '');
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}
const validDate = (s) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};
const reviewer = String(body.reviewer || '').trim() || 'unknown';
const editable = p.editable || [];
const headerOf = Object.fromEntries((p.columns || []).map(([h, k]) => [k, h]));
const kindOf = Object.fromEntries((p.columns || []).map(([, k, kind]) => [k, kind]));
const priceEdit = editable.find((e) => e.divideBy) || null;
const bookedKey = (p.columns || []).find(([h]) => h === 'Booked at')?.[1];

const rows = [];
const blocked = [];
const mistakes = [];
let skipped = 0;
const savedInvoices = new Set();

p.records.forEach((rec, i) => {
  const label = { sv: `${cap(W.sv[0])} ${i + 1}`, en: `${cap(W.en[0])} ${i + 1}` };
  if (body[`d_${i}`] === 'skip') { skipped++; return; }
  const j = { ...rec };
  const problems = [];
  const changed = new Set();
  for (const e of editable) {
    const raw = body[`f_${i}_${e.key}`];
    if (raw === undefined) continue;
    const t = String(raw).trim();
    let v;
    if (t === '') v = null;
    else if (e.type === 'number') {
      v = toNumber(t);
      if (Number.isNaN(v)) { problems.push({ sv: `${e.sv || e.header} ”${t}” är inte ett tal`, en: `${e.en || e.header} "${t}" is not a number` }); continue; }
      if (e.divideBy) v = Math.round((v / e.divideBy) * 100) / 100;
    } else if (e.type === 'date') {
      if (!validDate(t)) { problems.push({ sv: `${e.sv || e.header} ”${t}” är inte ett datum`, en: `${e.en || e.header} "${t}" is not a date` }); continue; }
      v = t;
    } else v = t.replace(/^'/, '');
    const before = empty(rec[e.key]) ? null : rec[e.key];
    const same = typeof v === 'number' && typeof before === 'number' ? Math.abs(v - before) < 0.005 : String(v ?? '') === String(before ?? '').replace(/^'/, '');
    if (!same) changed.add(e.key);
    j[e.key] = v;
  }
  // Recalculate the calculated columns from the (fixed) values.
  for (const c of p.calculations || []) {
    const val = (x) => (typeof x === 'number' ? x : typeof j[x] === 'number' ? j[x] : null);
    const a = val(c.a);
    const b = val(c.b);
    let v = null;
    if (c.op === 'multiply') v = a === null || b === null ? null : a * b;
    if (c.op === 'divide') v = a === null || b === null || b === 0 ? null : a / b;
    if (c.onlyWhen && !new RegExp(c.onlyWhen.pattern, 'i').test(String(j[c.onlyWhen.key] ?? ''))) v = null;
    j[c.key] = v === null ? null : Math.round(v * 100) / 100;
  }
  for (const r of p.required || []) if (empty(j[r.key])) problems.push({ sv: `${r.sv || r.label} saknas`, en: `${r.label} is missing` });
  if (problems.length) { blocked.push({ sv: `${label.sv}: ${problems.map((x) => x.sv).join('; ')}`, en: `${label.en}: ${problems.map((x) => x.en).join('; ')}` }); return; }

  const row = {};
  for (const [header, key, kind] of p.columns) {
    const v = j[key];
    if (empty(v)) row[header] = '';
    else if (kind === 'text') row[header] = "'" + String(v).replace(/^'/, '');
    else row[header] = guard(v);
  }
  rows.push(row);
  if (!empty(j.invoice_number)) savedInvoices.add(String(j.invoice_number).replace(/^'/, ''));

  // Mistakes for this saved shipment: every problem, plus warnings about missing information.
  const freight = (bookedKey && !empty(j[bookedKey]) ? j[bookedKey] : null) || j.freight_company || j.supplier || 'Not on the invoice';
  const shipment = `${rec.record_no || i + 1}${!empty(rec.shipment_number) ? ` (${rec.shipment_number})` : ''}`;
  const happened = changed.size ? 'Fixed by the reviewer, then saved' : 'Checked by the reviewer and saved as it was';
  const priceChanged = priceEdit ? changed.has(priceEdit.key) : [...changed].some((k) => /price|amount|total/.test(k));
  const kinds = (m) => {
    const t = m.toLowerCase();
    if (/could not read|ai answer|was found in the document/.test(t)) return ['Could not be read', 'No'];
    if (t.includes('add up to')) return priceChanged ? ['Cost lines do not add up to the total', 'Yes'] : ['A cost line was missed when reading', 'No'];
    if (t.includes('% of') && t.includes('but the invoice says')) return ['Wrong surcharge percentage', 'Yes'];
    if (t.includes('duplicate')) return ['Invoiced twice (already in the sheet)', 'Yes'];
    if (t.includes('days away') || t.includes('in the future')) return ['Odd date', 'Yes'];
    if (t.startsWith('odd value:') && t.includes('kg per pallet')) return ['Unusual weight per pallet', 'Yes'];
    if (t.startsWith('odd value:') && /price|kwh/.test(t)) return ['Unusual price', 'Yes'];
    if (t.includes('before it starts')) return ['Wrong billing period', 'Yes'];
    if (t.includes('is not printed for this')) return ['Total not printed (page break)', 'No'];
    if (t.endsWith('is missing')) return ['Missing information', 'Maybe'];
    return ['Other', 'Maybe'];
  };
  const lines = [...(rec._problems || []), ...(rec._warns || []).filter((m) => /is missing$/.test(m))];
  for (const m of lines) {
    const [kind, invoiceError] = kinds(m);
    mistakes.push({
      'Invoice number': !empty(j.invoice_number) ? "'" + String(j.invoice_number).replace(/^'/, '') : '',
      'Freight company': guard(String(freight)),
      'Shipment': "'" + shipment,
      'Kind of mistake': kind,
      'Invoice error?': invoiceError,
      'Details': guard(cap(m)),
      'What happened': happened,
      'Reviewed by': guard(reviewer),
    });
  }
});

const saved = rows.length;
const total = p.records.length;
const log = {
  'Invoice number': savedInvoices.size ? "'" + [...savedInvoices].join(', ') : '',
  'Document': guard(p.source_file || ''),
  'Uploaded by': guard(p.uploadedBy || ''),
  'Reviewed by': guard(reviewer),
  'Shipments saved': `${saved} of ${total}`,
};

const h1 = saved ? [`${cap(count('sv', saved))} ${saved === 1 ? 'sparad' : 'sparade'} i arket ✔`, `Saved ${count('en', saved)} to the sheet ✔`] : ['Inget sparades', 'Nothing was saved'];
const nMist = mistakes.length;
const savedHtml = `<!DOCTYPE html><html lang="sv" data-lang="sv"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(h1[0])} / ${esc(h1[1])}</title>
__HEAD_SCRIPT__
__FONTS__
<style>__VARS____PAGE_CSS____LANG_CSS__</style></head><body><header class="h"><img src="__LOGO_DATA_URI__" alt="Matmissionen"><b>${T('Fakturakontroll', 'Invoice check')}</b>__LANG_SWITCH__</header><main class="c">
<h1>${T(h1[0], h1[1])}</h1>
${saved
    ? `<p>${T(`Tack, ${reviewer}. ${cap(count('sv', saved))} ligger nu i fliken ${p.sheetTab}${nMist ? `, och ${nMist} fel antecknades i fliken Mistakes` : ''}.`, `Thank you, ${reviewer}. ${cap(count('en', saved))} went to the ${p.sheetTab} tab${nMist ? `, and ${nMist} ${nMist === 1 ? 'mistake was' : 'mistakes were'} noted in the Mistakes tab` : ''}.`)}</p>`
    : `<p>${T('Inget skrevs till arket.', 'Nothing was written to the sheet.')}</p>`}
${skipped ? `<p>${T(`${cap(count('sv', skipped))} sparades inte, som du valde.`, `${cap(count('en', skipped))} not saved, as you chose.`)}</p>` : ''}
${blocked.length ? `<div class="o"><b>${T('Inte sparat, behöver fortfarande rättas:', 'Not saved, still needs a fix:')}</b><ul>${blocked.map((b) => `<li>${T(b.sv, b.en)}</li>`).join('')}</ul></div>` : ''}
<p class="m">${T('Dokument', 'Document')}: ${esc(p.source_file || '')}</p>
${blocked.length ? `<button class="b" type="button" onclick="history.back()">${T('Gå tillbaka och rätta', 'Go back and fix')}</button>` : ''}${p.queueId ? `<a class="b k" href="/webhook/matmissionen-review">${T('Nästa faktura', 'Next invoice')}</a>` : `<a class="b k" href="/form/matmissionen">${T('Lägg till ett dokument till', 'Add another document')}</a>`}
</main>__THEME_JS____LANG_JS__</body></html>`;

// Emailed invoices: the queue row is marked as reviewed only when nothing is left to fix.
const base = { _queueId: p.queueId || null, _queueDone: !!p.queueId && blocked.length === 0, _sheetId: p.sheetId, _sheetTab: p.sheetTab, _savedHtml: savedHtml, _log: log, _mistakes: mistakes };
if (!saved) return [{ json: { _nothing: true, ...base } }];
return rows.map((row) => ({ json: { ...row, ...base } }));
