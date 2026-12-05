// Builds the review page a volunteer sees when something needs a look: the document on the left, one sheet per shipment
// on the right with problems in plain words and boxes to fix them. Every text is there in Swedish and English.
// Nothing is saved until they press Save.
const data = $input.first();
// Opened from the review queue (an emailed invoice)? Then everything comes from the stored queue row.
let Q = null;
try { const p = $('Pick next invoice').first().json; if (p && p.queueRow) Q = p; } catch (e) { Q = null; }
const stored = Q ? JSON.parse(Q.queueRow.data) : null;
const recs = Q ? stored.records : (data.json.records || []);
const cfgAll = Q ? stored.cfgAll : $('Document type config').first().json;
const cfg = cfgAll.config;
const det = Q ? stored.det : $('Detect file type').first().json;
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const empty = (v) => v === null || v === undefined || v === '';
const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
const rn = cfg.recordName;

// ---------- Two languages ----------
// T(sv, en) writes both texts; the page shows one of them. A label without a Swedish word is shown in English.
const T = (svText, enText) => `<span class="sv">${esc(svText)}</span><span class="en">${esc(enText)}</span>`;
const SV = {
  'Date of shipment': 'Sändningsdatum', 'Company': 'Företag', 'From': 'Från', 'To': 'Till', 'Booked at': 'Bokad hos',
  'Haulage contractor': 'Åkeri', 'Pallets': 'Pallar', 'Weight (kg)': 'Vikt (kg)', 'Invoice number': 'Fakturanummer',
  'Total price (SEK)': 'Totalpris (SEK)', 'Price incl. VAT (SEK)': 'Pris inkl. moms (SEK)', 'Price excl. VAT (SEK)': 'Pris exkl. moms (SEK)',
  'Period start': 'Periodens start', 'Period end': 'Periodens slut', 'Supplier': 'Leverantör', 'Site': 'Anläggning',
  'Amount excluding VAT': 'Belopp exkl. moms', 'VAT': 'Moms', 'Total including VAT': 'Totalt inkl. moms',
  'invoice number': 'fakturanummer', 'invoice date': 'fakturadatum', 'freight company (Booked at)': 'fraktbolag (Bokad hos)',
  'shipment number': 'sändningsnummer', 'date of shipment': 'sändningsdatum', 'company': 'företag',
  'origin city': 'avsändarort', 'origin city (From)': 'avsändarort (Från)', 'origin postcode': 'avsändarens postnummer',
  'destination city': 'mottagarort', 'destination city (To)': 'mottagarort (Till)', 'destination postcode': 'mottagarens postnummer',
  'haulage contractor': 'åkeri', 'number of pallets': 'antal pallar', 'actual weight': 'verklig vikt',
  'chargeable weight': 'fraktdragande vikt', 'hauling weight': 'fraktvikt', 'temperature': 'temperatur',
  'cost lines': 'kostnadsrader', 'the cost lines': 'kostnadsraderna', 'total price': 'totalpris', 'printed total line': 'tryckt summarad',
  'price per pallet': 'pris per pall', 'price per kg': 'pris per kg', 'kg per pallet': 'kg per pall',
  'energy supplier': 'elleverantör', 'site': 'anläggning', 'period start': 'periodens start', 'period end': 'periodens slut',
  'energy used (kWh)': 'förbrukning (kWh)', 'amount excluding VAT': 'belopp exkl. moms', 'total including VAT': 'totalt inkl. moms',
  'amount + VAT': 'belopp + moms', 'price per kWh': 'pris per kWh', 'the billing period': 'faktureringsperioden',
};
const sv = (s) => SV[s] || s;
// The record word in both languages: one, many, "the one", "the many".
const RECORD_WORDS = {
  'shipment': { sv: ['sändning', 'sändningar', 'sändningen', 'sändningarna'], en: ['shipment', 'shipments'] },
  'bill line': { sv: ['fakturarad', 'fakturarader', 'fakturaraden', 'fakturaraderna'], en: ['bill line', 'bill lines'] },
};
const R = RECORD_WORDS[rn] || { sv: ['rad', 'rader', 'raden', 'raderna'], en: [rn, `${rn}s`] };

// ---------- The document for the viewer ----------
const doc = { kind: det.kind, name: det.source_file || 'Document' };
const textOf = (node) => { try { return $(node).first().json.text; } catch (e) { return null; } };
if (Q) {
  const f = data.json || {};
  if (f.b64) { doc.kind = f.kind; doc.b64 = f.b64; doc.mime = f.mime || (f.kind === 'pdf' ? 'application/pdf' : 'image/png'); }
  else { doc.kind = 'text'; doc.text = f.text || ''; }
} else if (det.kind === 'image' || det.kind === 'pdf') {
  try {
    const buf = await this.helpers.getBinaryDataBuffer(0, 'data');
    doc.b64 = buf.toString('base64');
    doc.mime = (data.binary && data.binary.data && data.binary.data.mimeType) || (det.kind === 'pdf' ? 'application/pdf' : 'image/png');
  } catch (e) { doc.text = textOf('Get text from PDF') || ''; doc.kind = 'text'; }
} else {
  doc.text = det.kind === 'pasted' ? det.text : (textOf('Excel rows to text') ?? textOf('Get text from file') ?? '');
  doc.kind = 'text';
}

// ---------- Which boxes can be edited ----------
const calcs = cfg.calculations || [];
const calcOp = Object.fromEntries(calcs.map((c) => [c.key, c.op]));
const ftype = {};
[...cfg.headerFields, ...cfg.recordFields].forEach((f) => { ftype[f.key] = f.type; });
(cfg.cityFields || []).forEach((c) => { ftype[c.cityKey] = 'text'; });
const copyCalc = calcs.find((c) => c.op === 'copy');
const priceKey = copyCalc ? copyCalc.key : null;
const vatText = String(recs.find((r) => !empty(r.vat_basis))?.vat_basis || '').toLowerCase();
const vatIncl = /incl|inkl/.test(vatText);
const vatExcl = /excl|exkl/.test(vatText);
const friendly = { invoice_number: 'Invoice number', weight_kg: 'Weight (kg)', pallets: 'Pallets' };
const editable = cfg.columns
  .filter(([, key]) => !['multiply', 'divide'].includes(calcOp[key]) && !['status', 'issues', 'source_file'].includes(key))
  .map(([header, key]) => {
    const t = calcOp[key] ? 'number' : ftype[key];
    const e = { header, key, type: t === 'date' ? 'date' : t === 'number' || t === 'numberList' ? 'number' : 'text' };
    e.label = friendly[key] || header;
    if (key === priceKey) {
      e.label = vatIncl ? 'Price incl. VAT (SEK)' : vatExcl ? 'Price excl. VAT (SEK)' : 'Total price (SEK)';
      if (vatIncl && copyCalc.divideWhen) e.divideBy = copyCalc.divideWhen.by;
    }
    return e;
  });
const editableKeys = new Set(editable.map((e) => e.key));

// Map any field key to the box it belongs to (postcode -> city, total -> price, weights -> hauling weight, ratios -> their input).
const alias = {};
(cfg.cityFields || []).forEach((c) => { alias[c.postcodeKey] = c.cityKey; });
calcs.forEach((c) => {
  if (c.op === 'copy') alias[c.from] = c.key;
  if (c.op === 'firstOf') c.keys.forEach((k) => { alias[k] = c.key; });
  if ((c.op === 'divide' || c.op === 'multiply') && typeof c.a === 'string') alias[c.key] = c.a;
});
const resolve = (k) => { let x = k; for (let n = 0; n < 5 && x && !editableKeys.has(x); n++) x = alias[x]; return editableKeys.has(x) ? x : null; };

const required = [];
const addReq = (key, label) => { const k = resolve(key); if (k && !required.some((r) => r.key === k)) required.push({ key: k, label }); };
[...cfg.headerFields, ...cfg.recordFields].filter((f) => f.check === 'required').forEach((f) => addReq(f.key, f.label));
(cfg.cityFields || []).filter((c) => c.check === 'required').forEach((c) => addReq(c.cityKey, c.label));
calcs.filter((c) => c.check === 'required').forEach((c) => addReq(c.key, c.label));
const reqKeys = new Set(required.map((r) => r.key));

// Labels in check messages, longest first, so a message can be pointed at its box.
const labelPairs = [];
[...cfg.headerFields, ...cfg.recordFields].forEach((f) => labelPairs.push([f.label.toLowerCase(), f.key]));
(cfg.cityFields || []).forEach((c) => labelPairs.push([c.label.toLowerCase(), c.cityKey]));
calcs.filter((c) => c.label).forEach((c) => labelPairs.push([c.label.toLowerCase(), c.key]));
(cfg.ranges || []).forEach((r) => labelPairs.push([r.label.toLowerCase(), r.key]));
labelPairs.sort((a, b) => b[0].length - a[0].length);
const dateKey = cfg.dateOutlier ? resolve(cfg.dateOutlier.key) : (editable.find((e) => e.type === 'date') || {}).key;
const boxesFor = (msg) => {
  const m = msg.toLowerCase();
  if (m.includes('duplicate')) return [];
  if (m.includes('same city') && cfg.cityFields) return cfg.cityFields.map((c) => c.cityKey).filter((k) => editableKeys.has(k));
  if (m.includes('days away')) return dateKey ? [dateKey] : [];
  if (/cost lines|% of|surcharge|tillägg|subvention/.test(m) && priceKey) return [priceKey];
  for (const [label, key] of labelPairs) {
    if (m.includes(label)) { const k = resolve(key); if (k) return [k]; }
  }
  return [];
};

// ---------- Plain-word messages, in both languages ----------
// A message this list does not know is shown as it is (in English) in both languages.
const classify = (msg, isProblem) => {
  const m = msg.toLowerCase();
  let r;
  if (m.includes('duplicate')) return { type: 'dup', sv: `Den här ${R.sv[2]} finns redan i arket och sparas inte igen.`, en: `This ${R.en[0]} is already in the sheet, so it will not be saved again.` };
  if (m.endsWith(' is missing')) {
    const what = msg.slice(0, -' is missing'.length);
    return isProblem
      ? { type: 'fix', sv: `${cap(sv(what))} står inte på fakturan. Skriv in det.`, en: `${cap(what)} is not on the invoice. Please type it in.` }
      : { type: 'missing', sv: sv(what), en: what };
  }
  if ((r = msg.match(/^the (.+?) is not printed for this .+? \(it may be on the next page\)/i))) return { type: 'fix', sv: `${cap(sv(r[1]))} står inte utskrivet för den här ${R.sv[2]} (det kan stå på nästa sida). Skriv av det från fakturan.`, en: `The ${r[1]} is not printed for this ${R.en[0]} (it may be on the next page). Please type it from the invoice.` };
  if (/^could not read the [a-z ]*weight/.test(m)) return { type: 'fix', sv: 'Vi kunde inte läsa vikten. Skriv in den i rutan Vikt (kg).', en: 'We could not read the weight. Please type it in the Weight (kg) box.' };
  if ((r = msg.match(/^could not read the (.+?) \(/))) return { type: 'fix', sv: `Vi kunde inte läsa ${sv(r[1])}. Skriv in det.`, en: `We could not read the ${r[1]}. Please type it in.` };
  if ((r = msg.match(/the .+? (\d{4}-\d{2}-\d{2}) is about (\d+) days away/))) return { type: 'fix', sv: `Datumet ${r[1]} ligger ${r[2]} dagar från de andra ${R.sv[3]}. Är det ett skrivfel?`, en: `The date ${r[1]} is ${r[2]} days away from the other ${R.en[1]}. Is it a typo?` };
  if ((r = msg.match(/^odd value: (.+) is (.+?) (\S+), normal is (.+)$/))) return { type: 'fix', sv: `${cap(sv(r[1]))} är ${r[2]} ${r[3]}, vilket är ovanligt (normalt ${r[4]} ${r[3]}). Kontrollera siffrorna.`, en: `${cap(r[1])} is ${r[2]} ${r[3]}, which is unusual (normal ${r[4]} ${r[3]}). Please check the numbers.` };
  if ((r = msg.match(/^(.+) add up to (.+) but the total says (.+)$/))) {
    if (r[1] === 'the cost lines') return { type: 'check', sv: `Kostnadsraderna vi läste blir ${r[2]} tillsammans, men summan säger ${r[3]}. Vi kan ha missat en rad. Stämmer summan på fakturan trycker du bara på Spara.`, en: `The cost lines we read add up to ${r[2]}, but the total says ${r[3]}. We may have missed a line. If the total on the invoice is right, just press Save.` };
    return { type: 'check', sv: `${cap(sv(r[1]))} blir ${r[2]} tillsammans, men summan säger ${r[3]}. Stämmer fakturan trycker du bara på Spara.`, en: `${cap(r[1])} add up to ${r[2]}, but the total says ${r[3]}. If the invoice is right, just press Save.` };
  }
  if (m.includes('% of') && m.includes('but the invoice says')) {
    r = msg.match(/^(.*): (\S+)% of (.+) is (.+), but the invoice says (.+)$/);
    return { type: 'fix', sv: r ? `Ett tillägg på fakturan stämmer inte med sin procentsats: ${r[1]}: ${r[2]} % av ${r[3]} är ${r[4]}, men fakturan säger ${r[5]}. Kontrollera priset.` : `Ett tillägg på fakturan stämmer inte med sin procentsats: ${msg}. Kontrollera priset.`, en: `A surcharge on the invoice does not match its percentage: ${msg}. Please check the price.` };
  }
  if (m.includes('in the future')) {
    r = msg.match(/^the (.+) (\d{4}-\d{2}-\d{2}) is in the future$/);
    return { type: 'fix', sv: r ? `${cap(sv(r[1]))} ${r[2]} ligger i framtiden. Kontrollera datumet.` : `${cap(msg)}. Kontrollera datumet.`, en: `${cap(msg)}. Please check the date.` };
  }
  if (m.includes('same city')) return { type: 'check', sv: 'Från och Till är samma ort. Kontrollera båda.', en: 'From and To are the same city. Please check both.' };
  if ((r = msg.match(/postcode (\d+) is not in the postcode table/))) return { type: 'check', sv: `Vi kunde inte översätta postnummer ${r[1]} till en ort. Skriv in orten.`, en: `We could not turn postcode ${r[1]} into a city. Please type the city.` };
  if (m.includes('actual weight used')) return { type: 'note', sv: 'Fakturan hade ingen fraktdragande vikt, så den verkliga vikten används.', en: 'The invoice had no chargeable weight, so the actual weight is used.' };
  const plain = `${cap(msg)}${/[.!?]$/.test(msg) ? '' : '.'}`;
  return { type: isProblem ? 'fix' : 'check', sv: plain, en: plain };
};

// ---------- Sheets (one per shipment) ----------
const fmtVal = (e, j) => {
  let v = j[e.key];
  if (e.key === priceKey && e.divideBy) v = !empty(j[copyCalc.from]) ? j[copyCalc.from] : (typeof v === 'number' ? Math.round(v * e.divideBy * 100) / 100 : v);
  return empty(v) ? '' : String(v).replace(/^'/, '');
};
const BADGE = { fix: ['Behöver din hjälp', 'Needs your help'], check: ['Dubbelkolla', 'Please check'], ok: ['Ser bra ut', 'Looks good'], dup: ['Redan sparad', 'Already saved'] };
let fixCount = 0;
let dupCount = 0;
const cards = recs.map((j, i) => {
  const msgs = [...(j._problems || []).map((m) => ({ ...classify(m, true), boxes: boxesFor(m), p: true })), ...(j._warns || []).map((m) => ({ ...classify(m, false), boxes: boxesFor(m), p: false }))];
  const isDup = j._duplicate || msgs.some((x) => x.type === 'dup');
  const fixes = msgs.filter((x) => x.type === 'fix');
  const checks = msgs.filter((x) => x.type === 'check');
  const missing = msgs.filter((x) => x.type === 'missing');
  const notes = msgs.filter((x) => x.type === 'note');
  const state = isDup ? 'dup' : fixes.length ? 'fix' : checks.length ? 'check' : 'ok';
  if (!isDup) fixCount += fixes.length;
  if (isDup) dupCount++;
  const orange = new Set();
  const blue = new Set();
  fixes.forEach((x) => x.boxes.forEach((b) => orange.add(b)));
  checks.forEach((x) => x.boxes.forEach((b) => blue.add(b)));
  editable.forEach((e) => { if (reqKeys.has(e.key) && empty(fmtVal(e, j))) orange.add(e.key); });
  const dateVal = dateKey ? j[dateKey] : '';
  const route = (cfg.cityFields || []).length ? `${esc(j.from_city || '?')} → ${esc(j.to_city || '?')}` : esc(j.site || j.supplier || '');
  const sub = [dateVal ? esc(dateVal) : '', route].filter(Boolean).join(', ');
  const list = (cls, title, arr) => (arr.length ? `<div class="msg ${cls}"><b>${title}</b><ul>${arr.map((x) => `<li>${T(x.sv, x.en)}</li>`).join('')}</ul></div>` : '');
  const fields = editable.map((e) => {
    const v = fmtVal(e, j);
    const req = reqKeys.has(e.key);
    const cls = orange.has(e.key) ? 'need' : blue.has(e.key) ? 'warn' : '';
    const ph = e.key === 'company' ? ['Lokal Matmissionen-enhet', 'Local Matmissionen unit'] : req && !v ? ['Fyll i', 'Please fill in'] : !v ? ['Står inte på fakturan', 'Not on the invoice'] : ['', ''];
    const typ = e.type === 'date' ? 'date' : 'text';
    const im = e.type === 'number' ? ' inputmode="decimal"' : '';
    return `<label class="fld ${cls}"><span>${T(sv(e.label), e.label)}${req ? '<i>*</i>' : ''}</span><input type="${typ}"${im} name="f_${i}_${esc(e.key)}" value="${esc(v)}" data-orig="${esc(v)}"${req ? ' data-req="1"' : ''} data-ph-sv="${esc(ph[0])}" data-ph-en="${esc(ph[1])}" placeholder="${esc(ph[1])}"></label>`;
  }).join('');
  return `<details class="card st-${state}" data-state="${state}"${state === 'fix' || state === 'check' ? ' open' : ''}>
<summary><span class="ttl"><b>${T(`${cap(R.sv[0])} ${i + 1} av ${recs.length}`, `${cap(R.en[0])} ${i + 1} of ${recs.length}`)}</b><small>${sub}</small></span><span class="badge orig">${T(BADGE[state][0], BADGE[state][1])}</span><span class="badge fx">${T('Rättat ✓', 'Fixed ✓')}</span><span class="tog" aria-hidden="true"></span></summary>
<div class="cb">
${isDup ? `<div class="msg grey">${T(`Den här ${R.sv[2]} finns redan i arket och sparas inte igen.`, `This ${R.en[0]} is already in the sheet, so it will not be saved again.`)}</div>` : ''}
${list('yellow fixlist', T('Rätta det här:', 'Please fix:'), fixes)}
<div class="msg green fixedbox">${T(`✓ Rättat, tack. Den här ${R.sv[2]} sparas med det du skrev när du trycker på Spara.`, `✓ Fixed, thank you. This ${R.en[0]} will be saved with what you typed when you press Save.`)}</div>
${list('blue', T('Dubbelkolla gärna:', 'Please double-check:'), checks)}
${missing.length ? `<p class="miss">${T(`Står inte på fakturan (det är okej): ${missing.map((x) => x.sv).join(', ')}.`, `Not on the invoice (that is OK): ${missing.map((x) => x.en).join(', ')}.`)}</p>` : ''}
${notes.map((x) => `<p class="note">${T(x.sv, x.en)}</p>`).join('')}
<div class="grid">${fields}</div>
<div class="choice"><label><input type="radio" name="d_${i}" value="save"${isDup ? '' : ' checked'}><span>${T('Spara i arket', 'Save to the sheet')}</span></label><label><input type="radio" name="d_${i}" value="skip"${isDup ? ' checked' : ''}><span>${T('Spara inte', "Don't save")}</span></label></div>
</div></details>`;
}).join('\n');

// ---------- Data the Save step needs ----------
const payload = {
  v: 3, queueId: Q ? Q.queueRow.id : null, docType: cfgAll.docType, uploadedBy: cfgAll['Your name'] || '', sheetId: cfgAll.sheetId, sheetTab: cfg.sheetTab, recordName: rn,
  source_file: det.source_file, columns: cfg.columns, calculations: calcs.filter((c) => c.op === 'multiply' || c.op === 'divide'),
  required: required.map((r) => ({ ...r, sv: sv(r.label) })), ranges: cfg.ranges || [], words: R,
  editable: editable.map(({ header, key, type, divideBy, label }) => ({ header, key, type, divideBy, sv: sv(label), en: label })),
  records: recs.map((r) => { const o = { ...r }; delete o.cost_lines; delete o.issues_text; return o; }),
};
const saveUrl = String($execution.resumeUrl || 'https://vikramkhajuria.app.n8n.cloud/webhook-waiting/0').replace(/\/webhook-waiting\/.*$/, '/webhook/matmissionen-save');
const invNo = recs.find((r) => !empty(r.invoice_number))?.invoice_number;
const title = invNo ? [`Kontrollera faktura ${invNo}`, `Please check invoice ${invNo}`] : [`Kontrollera ${det.source_file}`, `Please check ${det.source_file}`];
const lead = fixCount
  ? [`${fixCount} ${fixCount === 1 ? 'sak behöver' : 'saker behöver'} din hjälp. Titta på fakturan, rätta de gula rutorna och tryck sedan på Spara.`, `${fixCount} ${fixCount === 1 ? 'thing needs' : 'things need'} your help. Look at the invoice, fix the yellow boxes, then press Save.`]
  : dupCount && dupCount === recs.length ? ['Den här fakturan finns redan i arket. Inget sparas två gånger. Tryck på Spara för att avsluta.', 'This invoice is already in the sheet. Nothing will be saved twice. Press Save to finish.']
    : ['Inget ser fel ut, men ta en snabb titt. Jämför med fakturan och tryck sedan på Spara.', 'Nothing is wrong, but please have a quick look. Compare with the invoice, then press Save.'];
const docJson = JSON.stringify(doc).replace(/</g, '\\u003c');

const html = `<!DOCTYPE html><html lang="sv" data-lang="sv"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title[0])} / ${esc(title[1])}</title>
<script>try{var l=localStorage.getItem("mmLang")||((navigator.language||"").slice(0,2)==="sv"?"sv":"en");document.documentElement.setAttribute("data-lang",l);document.documentElement.lang=l;var t=localStorage.getItem("mmTheme")||(window.matchMedia&&matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");document.documentElement.setAttribute("data-theme",t);}catch(e){}</script>
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Source+Serif+4:opsz,wght@8..60,600;8..60,700&family=Libre+Franklin:wght@400;600&display=swap" rel="stylesheet">
${doc.kind === 'pdf' ? '<script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>' : ''}
<style>
:root{--ink:#1F1A17;--inv:#fff;--paper:#fff;--desk:#F2F0ED;--muted:#655C55;--orange:#EC6F00;--hl:#FFE25A;--onhl:#1F1A17;--hlbg:#FFF7CF;--blue:#1D4FBF;--bluebg:#DCE8FF;--green:#1F7A4D;--greenbg:#D5EEDD;--greybg:#ECE9E5;--shadow:#1f1a1722;--d:"Source Serif 4","Times New Roman",Times,Georgia,serif;--u:"Libre Franklin","Helvetica Neue",Arial,sans-serif}html[data-theme=dark]{color-scheme:dark;--ink:#F3EEE8;--inv:#16130F;--paper:#241F1A;--desk:#14110E;--muted:#B5AAA0;--orange:#FF8A1F;--hlbg:#3B3313;--blue:#9DBBFF;--bluebg:#1F2F58;--green:#74D6A0;--greenbg:#173F2A;--greybg:#30291F;--shadow:#0009}
*{box-sizing:border-box}html,body{margin:0}body{background:var(--desk);color:var(--ink);font:16px/1.45 "Libre Franklin","Helvetica Neue",Arial,sans-serif}
html[data-lang=sv] .en,html[data-lang=en] .sv{display:none}.tools{display:flex;gap:10px;align-items:center;align-self:start}.lang{display:flex;border:1.5px solid var(--ink);border-radius:999px;overflow:hidden}.theme{width:38px;height:38px;border-radius:50%;border:1.5px solid var(--ink);background:var(--paper);color:var(--ink);display:grid;place-items:center;cursor:pointer;padding:0}.theme svg{width:20px;height:20px}.theme:focus-visible{outline:2.5px solid var(--orange);outline-offset:2px}.theme .sun,html[data-theme=dark] .theme .moon{display:none}html[data-theme=dark] .theme .sun{display:block}.lang button{display:flex;align-items:center;gap:7px;border:0;background:var(--paper);color:var(--ink);font:600 14px/1 var(--u);padding:10px 14px;cursor:pointer}.lang button[aria-pressed=true]{background:var(--ink);color:var(--inv)}.lang button:focus-visible{outline:2.5px solid var(--orange);outline-offset:-3px}.lang svg{width:22px;height:14px;border-radius:2px;flex:none;box-shadow:0 0 0 1px #fff8}
.h{background:var(--paper);border-bottom:3px solid var(--orange);padding:14px 24px 16px;display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:6px 18px;align-items:center}
.h img{width:76px;height:76px;display:block;grid-row:1/3;border-radius:50%}
h1{font:600 32px/1.12 var(--d);letter-spacing:-.01em;margin:0}
.lead{margin:0;max-width:760px;grid-column:2}
.lead.done{display:none}body.allfixed .lead.todo{display:none}body.allfixed .lead.done{display:block}
.steps{grid-column:2/4;list-style:none;display:flex;gap:6px 22px;flex-wrap:wrap;margin:4px 0 0;padding:0;counter-reset:s;font:600 15px/1.2 var(--u)}
.steps li{counter-increment:s;display:flex;align-items:center;gap:8px}
.steps li::before{content:counter(s);width:26px;height:26px;border-radius:50%;border:2px solid var(--orange);color:var(--orange);display:grid;place-items:center;font-size:14px}
main{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:20px;padding:20px 24px 150px}
.viewer{background:#1F1A17;border-radius:10px;overflow:hidden;display:flex;flex-direction:column;height:calc(100vh - 124px);min-height:480px;position:sticky;top:12px}
.tb{display:flex;align-items:center;gap:6px;padding:10px 12px;color:#fff;flex-wrap:wrap}
.tb .fn{flex:1;min-width:120px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tb button{background:#fff;color:#1F1A17;border:0;border-radius:999px;padding:8px 13px;font:600 14px/1 var(--u);cursor:pointer;white-space:nowrap}
.tb .zl{min-width:48px;text-align:center}
#vw{flex:1;overflow:auto;background:#3B3531;cursor:grab}#vw.drag{cursor:grabbing}
#stage{display:flex;flex-direction:column;gap:12px;padding:16px;width:max-content;min-width:100%}
#stage>img,#stage>canvas{display:block;margin:0 auto;background:#fff;box-shadow:0 2px 10px #0006}
#stage>pre{margin:0 auto;background:#fff;padding:16px;border-radius:4px;white-space:pre-wrap;max-width:900px;font:13px/1.5 ui-monospace,Menlo,Consolas,monospace}
.vmsg{color:#fff;padding:24px}
.cards{display:flex;flex-direction:column;gap:16px}
.card{background:var(--paper);border:1.5px solid var(--ink);border-radius:6px;box-shadow:5px 5px 0 var(--shadow)}
.card summary{list-style:none;display:flex;align-items:center;gap:14px;padding:14px 18px;cursor:pointer}.card summary::-webkit-details-marker{display:none}
.ttl{flex:1;display:flex;flex-direction:column;gap:2px}.ttl b{font:600 23px/1.1 var(--d)}.ttl small{color:var(--muted);font-size:14px}
.badge{font:600 13px/1 var(--u);padding:6px 12px;border:2px solid currentColor;border-radius:999px;box-shadow:0 0 0 2px var(--paper),0 0 0 3.5px currentColor;transform:rotate(-3deg);white-space:nowrap;margin-right:4px}
.badge.fx{display:none;background:var(--green);color:var(--inv);border-color:var(--green);box-shadow:0 0 0 2px var(--paper),0 0 0 3.5px var(--green)}
.card.fixed .badge.fx{display:inline-block}.card.fixed .badge.orig{display:none}
.st-fix .badge.orig{background:var(--hl);color:var(--onhl);border-color:var(--hl);box-shadow:0 0 0 2px var(--paper),0 0 0 3.5px var(--hl)}.st-check .badge.orig{color:var(--blue)}.st-ok .badge.orig{color:var(--green)}.st-dup .badge.orig{color:var(--muted)}
.tog{width:12px;height:12px;border-right:2.5px solid var(--ink);border-bottom:2.5px solid var(--ink);transform:rotate(45deg);margin:0 4px 6px 2px;flex:none}
.card[open] .tog{transform:rotate(-135deg);margin-bottom:-4px}
.cb{padding:2px 18px 18px}
.card.skipped{opacity:.55}
.msg{border-radius:4px;padding:11px 14px;margin:0 0 12px}.msg ul{margin:6px 0 0;padding-left:20px}
.yellow{background:var(--hlbg);border-left:6px solid var(--hl)}.blue{background:var(--bluebg);border-left:6px solid var(--blue)}.green{background:var(--greenbg);color:var(--green);font-weight:600}.grey{background:var(--greybg)}
.fixedbox{display:none}.card.fixed .fixedbox{display:block}.card.fixed .fixlist{display:none}
.miss,.note{color:var(--muted);margin:0 0 12px;font-size:15px}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:1.5px;background:var(--ink);border:1.5px solid var(--ink);border-radius:4px;overflow:hidden;margin:4px 0 16px}
.fld{background:var(--paper);display:flex;flex-direction:column;gap:1px;padding:7px 10px 8px;font-size:13px;font-weight:600;color:var(--muted)}
.fld:last-child:nth-child(odd){grid-column:1/-1}
.fld i{color:var(--orange);font-style:normal;margin-left:3px}
.fld input{font:600 17px/1.3 "Libre Franklin",Arial,sans-serif;color:var(--ink);padding:4px 7px;margin:0 -7px;width:calc(100% + 14px);border:0;border-radius:3px 10px 4px 9px;background:transparent}
.fld input::placeholder{color:#8B8179;font-weight:400}
.fld input:focus{outline:2.5px solid var(--orange);outline-offset:1px}
.fld.need input{background:var(--hl);color:var(--onhl)}.fld.warn input{background:var(--bluebg)}.fld.done input{background:var(--greenbg)}
.choice{display:flex;gap:10px;flex-wrap:wrap}.choice label{cursor:pointer}.choice input{position:absolute;opacity:0}
.choice label>span{display:inline-block;border:1.5px solid var(--ink);border-radius:999px;padding:10px 16px;font:600 15px/1 var(--u);white-space:nowrap}
.choice label>input:checked+span{background:var(--ink);color:var(--inv)}.choice label>input:focus-visible+span{outline:2.5px solid var(--orange);outline-offset:2px}
.ft{position:fixed;left:0;right:0;bottom:0;background:var(--paper);border-top:1.5px solid var(--ink);padding:12px 24px;display:flex;align-items:center;gap:16px;flex-wrap:wrap;z-index:5}
.ft label{font-weight:600;display:flex;align-items:center;gap:8px}.ft input{font:16px "Libre Franklin",Arial,sans-serif;padding:10px 12px;border:1.5px solid var(--ink);border-radius:4px;min-width:320px;background:var(--paper);color:var(--ink)}
.ft input:focus{outline:2.5px solid var(--orange);outline-offset:1px}
.ft .err{background:var(--hl);color:var(--onhl);border-radius:4px;padding:8px 12px;display:none}.ft .err.on{display:block}
.save{background:var(--orange);color:#1F1A17;border:1.5px solid var(--ink);border-radius:999px;padding:15px 26px;font:600 17px/1 var(--u);cursor:pointer;white-space:nowrap;box-shadow:3px 3px 0 var(--ink)}
.save:active{transform:translate(2px,2px);box-shadow:1px 1px 0 var(--ink)}.save:focus-visible{outline:2.5px solid var(--ink);outline-offset:3px}
.save:disabled{opacity:.6}.ft small{color:var(--muted);margin-left:auto;text-align:right;max-width:240px;font-size:14px;line-height:1.3}
#ov{position:fixed;inset:0;background:#1f1a17b3;display:none;align-items:center;justify-content:center;z-index:9}#ov.on{display:flex}
#ov .box{background:var(--paper);border:1.5px solid var(--ink);border-radius:6px;padding:28px 32px;text-align:center;max-width:360px}
#ov b{font:600 24px/1 var(--d)}
.spin{width:44px;height:44px;border:5px solid var(--hlbg);border-top-color:var(--orange);border-radius:50%;margin:0 auto 12px;animation:sp 1s linear infinite}@keyframes sp{to{transform:rotate(360deg)}}
@media (max-width:820px){.h{grid-template-columns:auto minmax(0,1fr);padding:12px 14px}.h img{width:52px;height:52px;grid-row:1}h1{font-size:23px}.tools{grid-column:1/3;justify-self:start}.lead,.steps{grid-column:1/3}
main{grid-template-columns:1fr;padding:14px 12px 160px}.viewer{height:62vh;min-height:0;position:static}.tb .fn{flex-basis:100%}.grid{grid-template-columns:1fr}
.ft{padding:10px 12px;gap:8px}.ft label{flex:1}.ft input{min-width:0;width:100%}.ft small{display:none}.save{font-size:16px;padding:13px 18px}}
</style></head><body>
<header class="h"><img src="https://matmissionen.se/wp-content/themes/matmissionen_theme/dist/images/favicons/android-icon-192x192.png" alt="Matmissionen"><h1>${T(title[0], title[1])}</h1>
<div class="tools"><button type="button" class="theme" id="th" aria-label="Byt mellan ljust och mörkt / Switch light and dark" title="Ljust / mörkt · Light / dark"><svg class="moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a7 7 0 1 0 10.5 10.5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg><svg class="sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button><div class="lang" role="group" aria-label="Språk / Language"><button type="button" data-l="sv" lang="sv"><svg viewBox="0 0 16 10" aria-hidden="true"><rect width="16" height="10" fill="#006AA7"/><rect x="5" width="2" height="10" fill="#FECC00"/><rect y="4" width="16" height="2" fill="#FECC00"/></svg>Svenska</button><button type="button" data-l="en" lang="en"><svg viewBox="0 0 60 30" aria-hidden="true"><clipPath id="uk"><path d="M30,15h30v15zv15h-30zh-30v-15zv-15h30z"/></clipPath><path d="M0,0v30h60v-30z" fill="#012169"/><path d="M0,0 60,30M60,0 0,30" stroke="#fff" stroke-width="6"/><path d="M0,0 60,30M60,0 0,30" clip-path="url(#uk)" stroke="#C8102E" stroke-width="4"/><path d="M30,0v30M0,15h60" stroke="#fff" stroke-width="10"/><path d="M30,0v30M0,15h60" stroke="#C8102E" stroke-width="6"/></svg>English</button></div></div>
<p class="lead todo">${T(lead[0], lead[1])}</p><p class="lead done">${T('Alla gula rutor är rättade. Titta gärna igenom resten och tryck sedan på Spara.', 'All yellow boxes are fixed. Check the rest if you like, then press Save.')}</p>${Q ? `<p class="lead">${T(`${Q.left} ${Q.left === 1 ? 'faktura väntar' : 'fakturor väntar'} på granskning (äldst först). Från ${Q.queueRow.sender || 'e-post'}. Du kan sluta när du vill; resten ligger kvar här.`, `${Q.left} ${Q.left === 1 ? 'invoice is' : 'invoices are'} waiting for review (oldest first). From ${Q.queueRow.sender || 'email'}. You can stop any time; the rest stay here.`)}</p>` : ''}
<ol class="steps"><li>${T('Titta på fakturan', 'Look at the invoice')}</li><li>${T('Rätta de gula rutorna', 'Fix the yellow boxes')}</li><li>${T('Tryck på Spara', 'Press Save')}</li></ol></header>
<form id="f" method="POST" action="${esc(saveUrl)}">
<input type="hidden" name="payload" value="${esc(JSON.stringify(payload))}">
<main>
<section class="viewer"><div class="tb"><span class="fn">${esc(doc.name)}</span><button type="button" id="zo" aria-label="Zooma ut / Zoom out">−</button><span class="zl" id="zl">100%</span><button type="button" id="zi" aria-label="Zooma in / Zoom in">+</button><button type="button" id="fp">${T('Hela sidan', 'Whole page')}</button><button type="button" id="fw">${T('Sidbredd', 'Page width')}</button></div>
<div id="vw"><div id="stage"></div></div></section>
<section class="cards">${cards}</section>
</main>
<div class="ft"><label>${T('Ditt namn', 'Your name')} <input name="reviewer" id="rv" data-ph-sv="Du som kontrollerar fakturan" data-ph-en="The person checking this invoice" placeholder="The person checking this invoice" autocomplete="name"></label>
<div class="err" id="err" role="alert"></div><small>${T('Inget sparas förrän du trycker på knappen.', 'Nothing is saved until you press this button.')}</small><button class="save" id="sv" type="submit">Save</button></div>
</form>
<div id="ov"><div class="box"><div class="spin"></div><b>${T('Sparar', 'Saving')}</b><p id="ovt"></p><small>${T('Håll sidan öppen.', 'Please keep this page open.')}</small></div></div>
<script>(function(){var r=document.documentElement,t=document.getElementById("th");if(t)t.onclick=function(){var d=r.getAttribute("data-theme")==="dark"?"light":"dark";r.setAttribute("data-theme",d);try{localStorage.setItem("mmTheme",d);}catch(e){} };})();</script>
<script type="application/json" id="docdata">${docJson}</script>
<script>
(function(){
var D=JSON.parse(document.getElementById('docdata').textContent);
var RN=${JSON.stringify({ sv: R.sv, en: R.en })};
var root=document.documentElement,LANG=root.getAttribute('data-lang')==='en'?'en':'sv';
function n(lang,c){return c+' '+RN[lang][c===1?0:1];}
var L={sv:{save:function(c){return 'Spara '+n('sv',c)+' i arket';},finish:'Avsluta utan att spara',name:'Skriv ditt namn, så att vi vet vem som kontrollerade fakturan.',
 empty:function(c){return c===1?'En ruta är fortfarande tom. Fyll i den, eller välj ”Spara inte” för den '+RN.sv[2]+'.':c+' rutor är fortfarande tomma. Fyll i dem, eller välj ”Spara inte” för de '+RN.sv[3]+'.';},
 saving:function(c,f){return 'Sparar '+n('sv',c)+' i arket'+(f?', varav '+f+' som du rättade':'')+'…';},finishing:'Avslutar utan att spara…',busy:'Sparar…',pdf:'PDF:en kan inte visas här. Öppna originalfilen och jämför.',notext:'(ingen text)'},
en:{save:function(c){return 'Save '+n('en',c)+' to the sheet';},finish:'Finish without saving',name:'Please write your name, so we know who checked this invoice.',
 empty:function(c){return c===1?'One box is still empty. Please fill it in, or choose “Don’t save” for that '+RN.en[0]+'.':c+' boxes are still empty. Please fill them in, or choose “Don’t save” for those '+RN.en[1]+'.';},
 saving:function(c,f){return 'Saving '+n('en',c)+' to the sheet'+(f?', including '+f+' you fixed':'')+'…';},finishing:'Finishing without saving…',busy:'Saving…',pdf:'The PDF cannot be shown here. Open the original file to compare.',notext:'(no text)'}};
var vw=document.getElementById('vw'),stage=document.getElementById('stage'),zl=document.getElementById('zl');
var zoom=1,items=[],pre=null;
function apply(){items.forEach(function(it){it.el.style.width=(it.w*zoom)+'px';it.el.style.height=(it.h*zoom)+'px';});if(pre)pre.style.fontSize=(13*zoom)+'px';zl.textContent=Math.round(zoom*100)+'%';}
function setZoom(z){zoom=Math.min(6,Math.max(0.1,z));apply();}
function fitPage(){if(!items.length){setZoom(1);return;}var it=items[0];setZoom(Math.min((vw.clientWidth-32)/it.w,(vw.clientHeight-32)/it.h));vw.scrollTop=0;}
function fitWidth(){if(!items.length){setZoom(1);return;}var m=Math.max.apply(null,items.map(function(i){return i.w;}));setZoom((vw.clientWidth-32)/m);}
document.getElementById('zi').onclick=function(){setZoom(zoom*1.2);};
document.getElementById('zo').onclick=function(){setZoom(zoom/1.2);};
document.getElementById('fp').onclick=fitPage;document.getElementById('fw').onclick=fitWidth;
vw.addEventListener('wheel',function(e){if(e.ctrlKey||e.metaKey){e.preventDefault();setZoom(zoom*(e.deltaY<0?1.1:0.9));}},{passive:false});
var drag=null;vw.addEventListener('mousedown',function(e){drag={x:e.clientX,y:e.clientY,l:vw.scrollLeft,t:vw.scrollTop};vw.classList.add('drag');e.preventDefault();});
window.addEventListener('mousemove',function(e){if(!drag)return;vw.scrollLeft=drag.l-(e.clientX-drag.x);vw.scrollTop=drag.t-(e.clientY-drag.y);});
window.addEventListener('mouseup',function(){drag=null;vw.classList.remove('drag');});
function fail(){stage.innerHTML='<div class="vmsg"></div>';stage.firstChild.textContent=L[LANG].pdf;}
if(D.kind==='image'&&D.b64){var img=new Image();img.alt=D.name;img.onload=function(){items=[{el:img,w:img.naturalWidth,h:img.naturalHeight}];stage.appendChild(img);fitWidth();vw.scrollTop=0;};img.src='data:'+D.mime+';base64,'+D.b64;}
else if(D.kind==='pdf'&&D.b64){
  if(!window.pdfjsLib){fail();}else{
  pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  var raw=atob(D.b64),bytes=new Uint8Array(raw.length);for(var i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  var r=Math.max(window.devicePixelRatio||1,1.5)*1.5;
  pdfjsLib.getDocument({data:bytes,isEvalSupported:false}).promise.then(function(pdf){
    var p=1;function next(){if(p>pdf.numPages)return;pdf.getPage(p).then(function(page){var v1=page.getViewport({scale:1}),v=page.getViewport({scale:r});var cv=document.createElement('canvas');cv.width=v.width;cv.height=v.height;stage.appendChild(cv);items.push({el:cv,w:v1.width,h:v1.height});if(p===1)fitPage();else apply();return page.render({canvasContext:cv.getContext('2d'),viewport:v}).promise;}).then(function(){p++;next();});}
    next();}).catch(fail);}
} else {pre=document.createElement('pre');pre.textContent=D.text||L[LANG].notext;stage.appendChild(pre);apply();}

var form=document.getElementById('f'),cards=[].slice.call(document.querySelectorAll('.card')),btn=document.getElementById('sv'),err=document.getElementById('err');
function skipped(c){return c.querySelector('input[value=skip]').checked;}
var counts={save:0,fixed:0};
function refresh(){
  var left=0,anyFix=false;counts.save=0;counts.fixed=0;
  cards.forEach(function(c){
    var sk=skipped(c);c.classList.toggle('skipped',sk);if(!sk)counts.save++;
    var need=[].slice.call(c.querySelectorAll('.fld.need input'));
    need.forEach(function(inp){var v=inp.value.trim();inp.parentNode.classList.toggle('done',v!==''&&v!==inp.getAttribute('data-orig'));});
    if(c.getAttribute('data-state')==='fix'){
      anyFix=true;var all=need.length>0&&need.every(function(inp){return inp.parentNode.classList.contains('done');});
      c.classList.toggle('fixed',all);
      if(all&&!sk)counts.fixed++;if(!all&&!sk)left++;
    }
  });
  document.body.classList.toggle('allfixed',anyFix&&left===0);
  if(!btn.disabled)btn.textContent=counts.save?L[LANG].save(counts.save):L[LANG].finish;
}
var langBtns=[].slice.call(document.querySelectorAll('.lang button'));
function setLang(l){
  LANG=l;root.setAttribute('data-lang',l);root.lang=l;try{localStorage.setItem('mmLang',l);}catch(e){}
  langBtns.forEach(function(b){b.setAttribute('aria-pressed',b.getAttribute('data-l')===l?'true':'false');});
  [].forEach.call(document.querySelectorAll('[data-ph-sv]'),function(el){el.placeholder=el.getAttribute('data-ph-'+l);});
  err.classList.remove('on');refresh();
}
langBtns.forEach(function(b){b.onclick=function(){setLang(b.getAttribute('data-l'));};});
form.addEventListener('input',refresh);form.addEventListener('change',refresh);setLang(LANG);
function say(t){err.textContent=t;err.classList.add('on');}
form.addEventListener('submit',function(e){
  err.classList.remove('on');var rv=document.getElementById('rv');
  if(!rv.value.trim()){e.preventDefault();say(L[LANG].name);rv.focus();return;}
  var miss=[];cards.forEach(function(c){if(skipped(c))return;[].slice.call(c.querySelectorAll('input[data-req]')).forEach(function(inp){if(!inp.value.trim())miss.push(inp);});});
  if(miss.length){e.preventDefault();say(L[LANG].empty(miss.length));var c=miss[0].closest('details');c.open=true;miss[0].focus();return;}
  refresh();
  document.getElementById('ovt').textContent=counts.save?L[LANG].saving(counts.save,counts.fixed):L[LANG].finishing;
  document.getElementById('ov').classList.add('on');setTimeout(function(){btn.disabled=true;btn.textContent=L[LANG].busy;},0);
});
})();
</script></body></html>`;
return [{ json: { html, fromQueue: !!Q } }];
