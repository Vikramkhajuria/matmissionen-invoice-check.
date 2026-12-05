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
<script>try{var l=localStorage.getItem("mmLang")||((navigator.language||"").slice(0,2)==="sv"?"sv":"en");document.documentElement.setAttribute("data-lang",l);document.documentElement.lang=l;var t=localStorage.getItem("mmTheme")||(window.matchMedia&&matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");document.documentElement.setAttribute("data-theme",t);}catch(e){}</script>
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Source+Serif+4:opsz,wght@8..60,600;8..60,700&family=Libre+Franklin:wght@400;600&display=swap" rel="stylesheet">
<style>:root{--ink:#1F1A17;--inv:#fff;--paper:#fff;--desk:#F2F0ED;--muted:#655C55;--orange:#EC6F00;--hl:#FFE25A;--onhl:#1F1A17;--hlbg:#FFF7CF;--blue:#1D4FBF;--bluebg:#DCE8FF;--green:#1F7A4D;--greenbg:#D5EEDD;--greybg:#ECE9E5;--shadow:#1f1a1722;--d:"Source Serif 4","Times New Roman",Times,Georgia,serif;--u:"Libre Franklin","Helvetica Neue",Arial,sans-serif}html[data-theme=dark]{color-scheme:dark;--ink:#F3EEE8;--inv:#16130F;--paper:#241F1A;--desk:#14110E;--muted:#B5AAA0;--orange:#FF8A1F;--hlbg:#3B3313;--blue:#9DBBFF;--bluebg:#1F2F58;--green:#74D6A0;--greenbg:#173F2A;--greybg:#30291F;--shadow:#0009}*{box-sizing:border-box}body{margin:0;background:var(--desk);color:var(--ink);font:17px/1.5 "Libre Franklin","Helvetica Neue",Arial,sans-serif}.h{background:var(--paper);border-bottom:3px solid var(--orange);padding:12px 24px;display:flex;align-items:center;gap:14px}.h img{width:64px;height:64px;display:block;border-radius:50%}.h b{font:600 22px/1.1 var(--d);flex:1}.c{max-width:660px;margin:32px auto;background:var(--paper);border:1.5px solid var(--ink);border-radius:6px;box-shadow:5px 5px 0 var(--shadow);padding:28px 30px}.c.bad{border-color:var(--ink);border-top:10px solid var(--hl)}h1{font:600 33px/1.12 var(--d);letter-spacing:-.01em;margin:0 0 12px}p{margin:0 0 10px}.o{background:var(--hlbg);border-left:6px solid var(--hl);border-radius:4px;padding:11px 14px;margin:14px 0}.o ul{margin:6px 0 0;padding-left:20px}.m{color:var(--muted);font-size:15px}.b{display:inline-block;margin:14px 10px 0 0;padding:12px 22px;border-radius:999px;font:600 16px/1 var(--u);text-decoration:none;border:1.5px solid var(--ink);cursor:pointer;background:var(--paper);color:var(--ink)}.b.k{background:var(--orange);color:#1F1A17;box-shadow:3px 3px 0 var(--ink)}.b:focus-visible{outline:2.5px solid var(--ink);outline-offset:3px}@media (max-width:700px){.h{padding:10px 14px;flex-wrap:wrap}.h img{width:48px;height:48px}.c{margin:16px 12px;padding:22px 20px}h1{font-size:25px} }html[data-lang=sv] .en,html[data-lang=en] .sv{display:none}.tools{display:flex;gap:10px;align-items:center;align-self:start}.lang{display:flex;border:1.5px solid var(--ink);border-radius:999px;overflow:hidden}.theme{width:38px;height:38px;border-radius:50%;border:1.5px solid var(--ink);background:var(--paper);color:var(--ink);display:grid;place-items:center;cursor:pointer;padding:0}.theme svg{width:20px;height:20px}.theme:focus-visible{outline:2.5px solid var(--orange);outline-offset:2px}.theme .sun,html[data-theme=dark] .theme .moon{display:none}html[data-theme=dark] .theme .sun{display:block}.lang button{display:flex;align-items:center;gap:7px;border:0;background:var(--paper);color:var(--ink);font:600 14px/1 var(--u);padding:10px 14px;cursor:pointer}.lang button[aria-pressed=true]{background:var(--ink);color:var(--inv)}.lang button:focus-visible{outline:2.5px solid var(--orange);outline-offset:-3px}.lang svg{width:22px;height:14px;border-radius:2px;flex:none;box-shadow:0 0 0 1px #fff8}</style></head><body><header class="h"><img src="https://matmissionen.se/wp-content/themes/matmissionen_theme/dist/images/favicons/android-icon-192x192.png" alt="Matmissionen"><b>${T('Fakturakontroll', 'Invoice check')}</b><div class="tools"><button type="button" class="theme" id="th" aria-label="Byt mellan ljust och mörkt / Switch light and dark" title="Ljust / mörkt · Light / dark"><svg class="moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a7 7 0 1 0 10.5 10.5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg><svg class="sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button><div class="lang" role="group" aria-label="Språk / Language"><button type="button" data-l="sv" lang="sv"><svg viewBox="0 0 16 10" aria-hidden="true"><rect width="16" height="10" fill="#006AA7"/><rect x="5" width="2" height="10" fill="#FECC00"/><rect y="4" width="16" height="2" fill="#FECC00"/></svg>Svenska</button><button type="button" data-l="en" lang="en"><svg viewBox="0 0 60 30" aria-hidden="true"><clipPath id="uk"><path d="M30,15h30v15zv15h-30zh-30v-15zv-15h30z"/></clipPath><path d="M0,0v30h60v-30z" fill="#012169"/><path d="M0,0 60,30M60,0 0,30" stroke="#fff" stroke-width="6"/><path d="M0,0 60,30M60,0 0,30" clip-path="url(#uk)" stroke="#C8102E" stroke-width="4"/><path d="M30,0v30M0,15h60" stroke="#fff" stroke-width="10"/><path d="M30,0v30M0,15h60" stroke="#C8102E" stroke-width="6"/></svg>English</button></div></div></header><main class="c">
<h1>${T(h1[0], h1[1])}</h1>
${saved
    ? `<p>${T(`Tack, ${reviewer}. ${cap(count('sv', saved))} ligger nu i fliken ${p.sheetTab}${nMist ? `, och ${nMist} fel antecknades i fliken Mistakes` : ''}.`, `Thank you, ${reviewer}. ${cap(count('en', saved))} went to the ${p.sheetTab} tab${nMist ? `, and ${nMist} ${nMist === 1 ? 'mistake was' : 'mistakes were'} noted in the Mistakes tab` : ''}.`)}</p>`
    : `<p>${T('Inget skrevs till arket.', 'Nothing was written to the sheet.')}</p>`}
${skipped ? `<p>${T(`${cap(count('sv', skipped))} sparades inte, som du valde.`, `${cap(count('en', skipped))} not saved, as you chose.`)}</p>` : ''}
${blocked.length ? `<div class="o"><b>${T('Inte sparat, behöver fortfarande rättas:', 'Not saved, still needs a fix:')}</b><ul>${blocked.map((b) => `<li>${T(b.sv, b.en)}</li>`).join('')}</ul></div>` : ''}
<p class="m">${T('Dokument', 'Document')}: ${esc(p.source_file || '')}</p>
${blocked.length ? `<button class="b" type="button" onclick="history.back()">${T('Gå tillbaka och rätta', 'Go back and fix')}</button>` : ''}${p.queueId ? `<a class="b k" href="/webhook/matmissionen-review">${T('Nästa faktura', 'Next invoice')}</a>` : `<a class="b k" href="/form/matmissionen">${T('Lägg till ett dokument till', 'Add another document')}</a>`}
</main><script>(function(){var r=document.documentElement,t=document.getElementById("th");if(t)t.onclick=function(){var d=r.getAttribute("data-theme")==="dark"?"light":"dark";r.setAttribute("data-theme",d);try{localStorage.setItem("mmTheme",d);}catch(e){} };})();</script><script>(function(){var r=document.documentElement,b=[].slice.call(document.querySelectorAll(".lang button"));function set(l){r.setAttribute("data-lang",l);r.lang=l;try{localStorage.setItem("mmLang",l);}catch(e){}b.forEach(function(x){x.setAttribute("aria-pressed",x.getAttribute("data-l")===l?"true":"false");});}b.forEach(function(x){x.onclick=function(){set(x.getAttribute("data-l"));};});set(r.getAttribute("data-lang")==="en"?"en":"sv");})();</script></body></html>`;

// Emailed invoices: the queue row is marked as reviewed only when nothing is left to fix.
const base = { _queueId: p.queueId || null, _queueDone: !!p.queueId && blocked.length === 0, _sheetId: p.sheetId, _sheetTab: p.sheetTab, _savedHtml: savedHtml, _log: log, _mistakes: mistakes };
if (!saved) return [{ json: { _nothing: true, ...base } }];
return rows.map((row) => ({ json: { ...row, ...base } }));
