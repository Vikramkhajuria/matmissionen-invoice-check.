// n8n Code node: "Build review page"
// Builds the review page a volunteer sees when something needs a check.
// Left: the document (zoom + drag). Right: one card per shipment in plain words.
// The Save button sends the answers to section 7 of this workflow ("Reviewer pressed Save").
const base = $('Document type config').first().json;
const config = base.config;
const detected = $('Detect file type').first().json;
const records = $input.first().json.records;
const saveUrl = String($execution.resumeUrl).replace(/\/webhook-waiting\/.*$/, '/webhook/matmissionen-save');

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);

// The document itself
const doc = { kind: detected.kind, name: detected.source_file || 'document' };
const bin = $input.first().binary && $input.first().binary.data;
if (bin && (detected.kind === 'image' || detected.kind === 'pdf')) {
  const buf = await this.helpers.getBinaryDataBuffer(0, 'data');
  doc.mime = bin.mimeType || (detected.kind === 'pdf' ? 'application/pdf' : 'image/png');
  doc.b64 = buf.toString('base64');
} else {
  let text = detected.text || '';
  for (const n of ['Excel rows to text', 'Get text from file', 'Get text from PDF']) {
    try { const t = $(n).first().json.text; if (t) text = t; } catch (e) { /* step did not run */ }
  }
  doc.kind = 'text';
  doc.text = text || '(no text available)';
}

// Which fields the volunteer may edit: every sheet column except calculated ones.
const typeOf = {};
for (const f of [...config.headerFields, ...config.recordFields]) typeOf[f.key] = f.type === 'numberList' ? 'number' : f.type;
for (const c of config.calculations) if (c.op === 'firstOf' || c.op === 'copy') typeOf[c.key] = 'number';
const computed = new Set(config.calculations.filter((c) => c.op === 'multiply' || c.op === 'divide').map((c) => c.key));
const skip = new Set(['status', 'issues_text', 'source_file']);
const editable = config.columns.filter(([h, k]) => !computed.has(k) && !skip.has(k)).map(([h, k]) => ({ header: h, key: k, type: typeOf[k] || 'text' }));

// Friendlier labels for the boxes (the sheet keeps its own column names).
// The price box only mentions VAT when the invoice itself does.
const vatBasis = String((records.find((r) => r.vat_basis) || {}).vat_basis || '').toLowerCase();
const priceLabel = /incl|inkl/.test(vatBasis) ? 'Price excl. VAT (SEK, invoice total ÷ 1.25)' : /excl|exkl/.test(vatBasis) ? 'Price excl. VAT (SEK)' : 'Total price (SEK)';
const LABELS = { invoice_number: 'Invoice number', price_ex_vat: priceLabel, weight_kg: 'Weight (kg)', pallets: 'Pallets', amount_ex_vat: 'Amount excl. VAT (SEK)', vat: 'VAT (SEK)', total_incl_vat: 'Total incl. VAT (SEK)' };
const labelOf = (f) => LABELS[f.key] || f.header;

// Required fields, named the way they appear on the page.
const copyTarget = {};
for (const c of config.calculations) if (c.op === 'copy') copyTarget[c.from] = c.key;
const required = [
  ...[...config.headerFields, ...config.recordFields].filter((f) => f.check === 'required').map((f) => ({ key: copyTarget[f.key] || f.key, label: f.label })),
  ...(config.cityFields || []).filter((c) => c.check === 'required').map((c) => ({ key: c.cityKey, label: c.label })),
];
const requiredKeys = new Set(required.map((q) => q.key));
doc.required = [...requiredKeys];

const uploadedBy = String($('Upload document').first().json['Your name'] || '').trim();
const payload = {
  v: 1, docType: base.docType, uploadedBy, sheetId: base.sheetId, sheetTab: config.sheetTab, recordName: config.recordName, source_file: detected.source_file,
  columns: config.columns, calculations: config.calculations.filter((c) => c.op === 'multiply' || c.op === 'divide'),
  required, ranges: config.ranges || [], editable,
  records: records.map(({ cost_lines, ...r }) => r),
};

// Turn the checker's messages into plain words, and point at the box they are about.
const FIELD_WORDS = [
  [/date of shipment|period start|period end/i, ['shipment_date', 'period_start', 'period_end']],
  [/price|cost lines|total|surcharge|tillägg|subvention|amount|vat/i, ['price_ex_vat', 'amount_ex_vat', 'total_incl_vat', 'vat']],
  [/pallet/i, ['pallets']],
  [/weight|per kg/i, ['weight_kg']],
  [/destination|\(to\)/i, ['to_city']],
  [/origin|\(from\)/i, ['from_city']],
  [/same city/i, ['from_city', 'to_city']],
  [/freight company/i, ['freight_company']],
  [/haulage/i, ['haulage_contractor']],
  [/invoice number/i, ['invoice_number']],
  [/kwh/i, ['kwh']],
  [/supplier/i, ['supplier']],
];
function friendly(msg, isProblem) {
  let m;
  if (/^duplicate/i.test(msg)) return { kind: 'dup', text: 'This shipment is already in the sheet, so it will not be saved again.' };
  if ((m = msg.match(/^(.*) is missing$/))) return isProblem
    ? { kind: 'fix', text: `${cap(m[1].replace(/ \((from|to)\)/i, ''))} is not on the invoice. Please type it in.` }
    : { kind: 'info', text: m[1].replace(/ \((from|to|booked at)\)/i, '') };
  if (/^could not read the (actual|chargeable) weight/i.test(msg)) return { kind: 'fix', text: 'We could not read the weight. Please type it in the Weight (kg) box.' };
  if ((m = msg.match(/^could not read the (.*?) \(/i))) return { kind: 'fix', text: `We could not read the ${m[1]}. Please type it in.` };
  if ((m = msg.match(/date of shipment (\S+) is about (\d+) days away/i))) return { kind: 'fix', text: `The date ${m[1]} is ${m[2]} days away from the other shipments. Is it a typo?` };
  if ((m = msg.match(/^odd value: (.*) is (.*?) (SEK|kg), normal is (.*)$/i))) return { kind: 'fix', text: `${cap(m[1])} is ${m[2]} ${m[3]}, which is unusual (normal ${m[4]} ${m[3]}). Please check the numbers.` };
  if (/add up to/i.test(msg)) return { kind: 'check', text: `The cost lines we read add up to ${msg.replace(/^.*add up to /i, '').replace(/ but the total says /, ', but the total says ')}. We may have missed a line. If the total on the invoice is right, just press Save.` };
  if (/% of .* but the invoice says/i.test(msg)) return { kind: 'fix', text: `A surcharge on the invoice does not match its percentage: ${msg}. Please check the price.` };
  if (/in the future/i.test(msg)) return { kind: 'fix', text: `${cap(msg)}. Please check the date.` };
  if (/same city/i.test(msg)) return { kind: 'check', text: 'From and To are the same city. Please check both.' };
  if (/not in the postcode table/i.test(msg)) return { kind: 'check', text: `We could not turn ${msg.replace(/^.*postcode (\d+).*$/, 'postcode $1')} into a city. Please type the city.` };
  if (/actual weight used/i.test(msg)) return { kind: 'note', text: 'The invoice had no chargeable weight, so the actual weight is used.' };
  return { kind: isProblem ? 'fix' : 'check', text: cap(msg) };
}
const related = (text) => {
  const keys = new Set();
  for (const [re, ks] of FIELD_WORDS) if (re.test(text)) ks.forEach((k) => keys.add(k));
  return keys;
};

let toFix = 0;
const cards = records.map((r, i) => {
  const items = String(r.issues_text || '').split('\n').filter(Boolean).map((l) => {
    const isProblem = l.startsWith('PROBLEM');
    const raw = l.replace(/^(PROBLEM|Warning) – [^:]*: /, '').replace(/\.$/, '');
    return { ...friendly(raw, isProblem), raw };
  });
  const isDup = items.some((x) => x.kind === 'dup');
  const fixes = items.filter((x) => x.kind === 'fix');
  const checks = items.filter((x) => x.kind === 'check');
  const notes = items.filter((x) => x.kind === 'note');
  const absent = items.filter((x) => x.kind === 'info').map((x) => x.text);
  if (!isDup) toFix += fixes.length;
  const flag = new Set();
  [...fixes, ...checks].forEach((x) => related(x.raw).forEach((k) => flag.add(k)));

  const state = isDup ? 'dup' : fixes.length ? 'fix' : checks.length ? 'check' : 'ok';
  const badge = { dup: 'Already saved', fix: 'Needs your help', check: 'Please check', ok: 'Looks good' }[state];

  const fields = editable.map((f) => {
    const v = r[f.key];
    const empty = v === null || v === undefined || v === '';
    const req = requiredKeys.has(f.key);
    const ph = f.key === 'company' ? 'Local Matmissionen unit' : (empty ? (req ? 'Please fill in' : 'Not on the invoice') : '');
    const type = f.type === 'date' ? 'date' : 'text';
    const cls = [(empty && req) || (flag.has(f.key) && fixes.length) ? 'look' : flag.has(f.key) ? 'soft' : ''].join(' ');
    return `<label class="${cls}"><span>${esc(labelOf(f))}${req ? ' <i>*</i>' : ''}</span><input type="${type}" name="f_${i}_${esc(f.key)}" value="${esc(empty ? '' : v)}" placeholder="${esc(ph)}"${f.type === 'number' ? ' inputmode="decimal"' : ''}></label>`;
  }).join('');

  const where = [r.shipment_date, r.from_city && r.to_city ? `${r.from_city} → ${r.to_city}` : r.to_city ? `to ${r.to_city}` : ''].filter(Boolean).join(' · ');
  const msgs = [
    ...(isDup ? [`<div class="box dup">${esc(items.find((x) => x.kind === 'dup').text)}</div>`] : []),
    ...(!isDup && fixes.length ? [`<div class="box fix"><b>Please fix:</b><ul>${fixes.map((x) => `<li>${esc(x.text)}</li>`).join('')}</ul></div><div class="box done"><b>✓ Fixed, thank you.</b> This ${esc(config.recordName)} will be saved with what you typed when you press Save.</div>`] : []),
    ...(!isDup && checks.length ? [`<div class="box check"><b>Please double-check:</b><ul>${checks.map((x) => `<li>${esc(x.text)}</li>`).join('')}</ul></div>`] : []),
    ...(!isDup && (absent.length || notes.length) ? [`<p class="note">${absent.length ? `Not on the invoice (that is OK): ${esc(absent.join(', '))}.` : ''} ${notes.map((x) => esc(x.text)).join(' ')}</p>`] : []),
  ].join('');
  const open = state === 'fix' || state === 'check' ? ' open' : '';
  const name = `${cap(config.recordName)} ${r.record_no} of ${records.length}`;
  return `<details class="card ${state}"${open}><summary><span class="dot"></span><span class="t"><b>${esc(name)}</b><small>${esc(where)}</small></span><span class="badge"><span class="b-todo">${badge}</span><span class="b-done">Fixed ✓</span></span></summary>
    <div class="body">${msgs}
    <div class="grid">${fields}</div>
    <div class="choice"><label class="opt"><input type="radio" name="d_${i}" value="save"${isDup ? '' : ' checked'}><span>Save to the sheet</span></label><label class="opt"><input type="radio" name="d_${i}" value="skip"${isDup ? ' checked' : ''}><span>Don't save</span></label></div>
    </div></details>`;
}).join('');

const docTitle = records[0] && records[0].invoice_number ? `invoice ${records[0].invoice_number}` : doc.name;
const lead = toFix
  ? `${toFix} thing${toFix === 1 ? '' : 's'} need${toFix === 1 ? 's' : ''} your help. Look at the invoice, fix the boxes marked in orange, then press Save.`
  : 'Nothing is wrong, but please have a quick look. Compare with the invoice, then press Save.';

const docJson = JSON.stringify(doc).replace(/</g, '\\u003c');
const pageScript = `
(function(){
  var doc = JSON.parse(document.getElementById('docdata').textContent);
  var stage = document.getElementById('stage'), zl = document.getElementById('zl');
  var scale = 1, natural = 1000, naturalH = 1400, img = null, pdf = null, pre = null, timer = null, mode = 'page';
  function show(){ zl.textContent = Math.round(scale*100) + '%'; }
  function apply(){
    show();
    if (img) { img.style.width = Math.round(natural*scale) + 'px'; }
    if (pre) { pre.style.fontSize = (14*scale) + 'px'; }
    if (pdf) { clearTimeout(timer); timer = setTimeout(renderPdf, 120); }
  }
  // 'page' = the whole first page fits in the viewer, 'width' = page as wide as the viewer.
  function fit(m){ mode = m || mode; var w = (stage.clientWidth - 32) / natural, h = (stage.clientHeight - 32) / naturalH; scale = Math.max(0.1, mode === 'width' ? w : Math.min(w, h)); apply(); }
  function zoom(f){ mode = 'free'; scale = Math.min(8, Math.max(0.1, scale*f)); apply(); }
  window.addEventListener('resize', function(){ if (mode !== 'free') fit(); });
  document.querySelectorAll('[data-z]').forEach(function(b){ b.addEventListener('click', function(){
    var z = b.getAttribute('data-z');
    if (z==='+') zoom(1.25); else if (z==='-') zoom(0.8); else fit(z);
  }); });
  stage.addEventListener('wheel', function(e){ if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(e.deltaY < 0 ? 1.1 : 0.9); } }, { passive: false });
  var drag = null;
  stage.addEventListener('mousedown', function(e){ drag = { x: e.clientX, y: e.clientY, l: stage.scrollLeft, t: stage.scrollTop }; stage.classList.add('grab'); });
  window.addEventListener('mouseup', function(){ drag = null; stage.classList.remove('grab'); });
  window.addEventListener('mousemove', function(e){ if (!drag) return; stage.scrollLeft = drag.l - (e.clientX - drag.x); stage.scrollTop = drag.t - (e.clientY - drag.y); });
  function renderPdf(){
    stage.innerHTML = '';
    var n = pdf.numPages, i;
    for (i = 1; i <= n; i++) (function(p){
      var c = document.createElement('canvas'); stage.appendChild(c);
      pdf.getPage(p).then(function(page){ var dpr = Math.max(window.devicePixelRatio || 1, 1.5), vp = page.getViewport({ scale: scale * dpr }); c.width = vp.width; c.height = vp.height; c.style.width = (vp.width / dpr) + 'px'; c.style.height = (vp.height / dpr) + 'px'; page.render({ canvasContext: c.getContext('2d'), viewport: vp }); });
    })(i);
  }
  if (doc.kind === 'image') {
    img = document.createElement('img'); img.draggable = false; img.alt = doc.name;
    img.onload = function(){ natural = img.naturalWidth || 1000; naturalH = img.naturalHeight || 1400; fit('page'); };
    img.src = 'data:' + doc.mime + ';base64,' + doc.b64; stage.appendChild(img);
  } else if (doc.kind === 'pdf') {
    stage.textContent = 'Loading the PDF…';
    var s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
    s.onload = function(){
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      var raw = atob(doc.b64), bytes = new Uint8Array(raw.length), k; for (k = 0; k < raw.length; k++) bytes[k] = raw.charCodeAt(k);
      pdfjsLib.getDocument({ data: bytes }).promise.then(function(d){ pdf = d; return d.getPage(1); }).then(function(page){ var v = page.getViewport({ scale: 1 }); natural = v.width; naturalH = v.height; fit('page'); })
        .catch(function(){ stage.textContent = 'The PDF cannot be shown here. Open the original file to compare.'; });
    };
    s.onerror = function(){ stage.textContent = 'The PDF cannot be shown here (no internet?). Open the original file to compare.'; };
    document.head.appendChild(s);
  } else {
    pre = document.createElement('pre'); pre.textContent = doc.text; stage.appendChild(pre); natural = 700; mode = 'free'; apply();
  }
  var btn = document.getElementById('savebtn');
  function count(){
    var n = document.querySelectorAll('input[name^="d_"][value="save"]:checked').length;
    btn.textContent = n ? 'Save ' + n + ' ' + (n === 1 ? doc.one : doc.many) + ' to the sheet' : 'Finish without saving';
    document.querySelectorAll('.card').forEach(function(c){ var sk = c.querySelector('input[value="skip"]:checked'); c.classList.toggle('skipped', !!sk); });
  }
  document.querySelectorAll('input[name^="d_"]').forEach(function(r){ r.addEventListener('change', count); });
  count();
  // An orange card turns green once every orange box in it has been filled in or changed.
  document.querySelectorAll('.card.fix').forEach(function(card){
    var boxes = [].slice.call(card.querySelectorAll('label.look input'));
    boxes.forEach(function(inp){ inp.setAttribute('data-was', inp.value); });
    function check(){
      var done = boxes.length > 0 && boxes.every(function(inp){ var v = inp.value.trim(); return v && (v !== inp.getAttribute('data-was').trim() || !inp.getAttribute('data-was').trim()); });
      card.classList.toggle('fixed', done);
      var left = document.querySelectorAll('.card.fix:not(.fixed)').length, lead = document.getElementById('lead');
      if (!lead.getAttribute('data-was')) lead.setAttribute('data-was', lead.textContent);
      lead.textContent = left ? lead.getAttribute('data-was') : 'All orange boxes are fixed. Check the rest if you like, then press Save.';
      boxes.forEach(function(inp){ var v = inp.value.trim(); inp.parentNode.classList.toggle('ok', !!v && (v !== inp.getAttribute('data-was').trim() || !inp.getAttribute('data-was').trim())); });
    }
    boxes.forEach(function(inp){ inp.addEventListener('input', check); });
  });
  document.getElementById('f').addEventListener('submit', function(e){
    var missing = 0, first = null;
    document.querySelectorAll('input[name^="d_"][value="save"]').forEach(function(rad){
      var i = rad.name.slice(2);
      (doc.required || []).forEach(function(k){
        var inp = document.querySelector('input[name="f_' + i + '_' + k + '"]'); if (!inp) return;
        var bad = rad.checked && !inp.value.trim();
        inp.parentNode.classList.toggle('look', bad || inp.parentNode.classList.contains('look'));
        if (bad) { missing++; if (!first) first = inp; }
      });
    });
    var who = document.querySelector('input[name="reviewer"]');
    if (!who.value.trim()) { e.preventDefault(); var m0 = document.getElementById('msg'); m0.textContent = 'Please write your name, so we know who checked this invoice.'; m0.style.display = 'block'; who.focus(); return; }
    if (missing) { e.preventDefault(); var m = document.getElementById('msg'); m.textContent = (missing === 1 ? 'One box is' : missing + ' boxes are') + ' still empty. Please fill ' + (missing === 1 ? 'it' : 'them') + ' in, or choose “Don’t save” for that shipment.'; m.style.display = 'block'; first.closest('details').open = true; first.focus(); return; }
    btn.disabled = true; btn.textContent = 'Saving…';
    var n = document.querySelectorAll('input[name^="d_"][value="save"]:checked').length;
    var fixed = document.querySelectorAll('.card.fixed').length;
    document.getElementById('savingtext').textContent = n
      ? 'Saving ' + n + ' ' + (n === 1 ? doc.one : doc.many) + ' to the sheet' + (fixed ? ', including ' + fixed + ' you fixed' : '') + '…'
      : 'Finishing without saving…';
    document.getElementById('saving').classList.add('on');
  });
})();`;
doc.one = config.recordName;
doc.many = config.recordName + 's';
const docJson2 = JSON.stringify(doc).replace(/</g, '\\u003c');

const css = `*{box-sizing:border-box}
:root{--ink:#000;--paper:#F6EADE;--line:#d9cfc4;--muted:#5c5650;--orange:#F2A20D;--orange-soft:#FDF1DA;--blue:#006F9B;--blue-soft:#E3F1F6;--green:#2F6B45;--green-soft:#E6F0E9}
html,body{height:100%}
body{margin:0;display:flex;flex-direction:column;font:16px/1.5 "Libre Franklin","Franklin Gothic Book","Helvetica Neue",Arial,sans-serif;color:var(--ink);background:var(--paper)}
h1,.brand,.t b,.badge,.save,.toolbar b{font-family:"Barlow Condensed","Franklin Gothic Demi Cond","Arial Narrow",sans-serif}
header{padding:18px 28px 20px;background:var(--ink);color:#fff;border-radius:0 0 32px 32px}
.brand{font-weight:700;font-size:15px;letter-spacing:.08em;text-transform:uppercase;opacity:.85;margin-bottom:6px}
header h1{font-size:34px;line-height:1.05;margin:0 0 6px;font-weight:700;text-transform:uppercase}
header p{margin:0;max-width:900px;color:#e9e4de}
.steps{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap}.steps span{border:1px solid rgba(255,255,255,.55);border-radius:80px;padding:3px 14px;font-size:13.5px;color:#fff}
.wrap{flex:1;min-height:0;display:flex;gap:20px;padding:20px 24px}
.viewer{flex:1.15;display:flex;flex-direction:column;background:var(--ink);border-radius:32px;min-width:0;overflow:hidden}
.toolbar{display:flex;gap:8px;align-items:center;padding:12px 16px;color:#fff}
.toolbar b{font-size:18px;margin-right:auto;font-weight:600;letter-spacing:.02em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.toolbar button{border:1px solid rgba(255,255,255,.6);background:transparent;color:#fff;border-radius:80px;min-width:38px;height:34px;padding:0 14px;cursor:pointer;font:inherit;font-size:14px;white-space:nowrap;flex:none}
.toolbar button:hover{background:#fff;color:var(--ink)}#zl{min-width:48px;text-align:center;color:#cfc8c0;font-size:13px}
.stage{flex:1;overflow:auto;padding:16px;cursor:grab;background:#1d1d1d;border-radius:24px;margin:0 10px 10px;user-select:none}.stage.grab{cursor:grabbing}
.stage img,.stage canvas{display:block;margin:0 auto 16px;background:#fff;max-width:none;border-radius:6px}
.stage pre{white-space:pre-wrap;background:#fff;padding:18px;margin:0;font-size:14px;border-radius:12px}
.side{flex:1;display:flex;flex-direction:column;min-width:380px}
.cards{flex:1;overflow:auto;padding-right:4px}
.card{background:#fff;border-radius:24px;margin-bottom:12px;border:2px solid transparent}
.card.fix{border-color:var(--orange)}
.card summary{list-style:none;cursor:pointer;display:flex;gap:12px;align-items:center;padding:16px 18px}
.card summary::-webkit-details-marker{display:none}
.dot{width:12px;height:12px;border-radius:50%;flex:none;background:#b3aaa0}
.t{display:flex;flex-direction:column;flex:1}.t b{font-size:21px;font-weight:700;line-height:1.1}.t small{color:var(--muted);font-size:13.5px}
.badge{font-size:14px;padding:3px 12px;border-radius:80px;font-weight:600;white-space:nowrap;letter-spacing:.02em}
.card.fix .dot{background:var(--orange)}.card.fix .badge{background:var(--orange);color:var(--ink)}
.card.check .dot{background:var(--blue)}.card.check .badge{background:var(--blue);color:#fff}
.card.ok .dot{background:var(--green)}.card.ok .badge{background:var(--green-soft);color:var(--green)}
.card.dup .badge{background:#ece7e1;color:var(--muted)}
.card.skipped{opacity:.55}
.b-done,.box.done{display:none}
.card.fix.fixed{border-color:var(--green)}.card.fix.fixed .dot{background:var(--green)}
.card.fix.fixed .badge{background:var(--green);color:#fff}.card.fix.fixed .b-todo{display:none}.card.fix.fixed .b-done{display:inline}
.card.fix.fixed .box.fix{display:none}.card.fix.fixed .box.done{display:block}
.box.done{background:var(--green-soft);border-left:6px solid var(--green)}
.grid label.look.ok input{border-color:var(--green);background:var(--green-soft)}
.saving{display:none;position:fixed;inset:0;z-index:50;background:rgba(0,0,0,.55);align-items:center;justify-content:center;padding:20px}
.saving.on{display:flex}
.saving>div{background:#fff;border-radius:32px;padding:28px 32px;max-width:420px;text-align:center}
.saving b{display:block;font-family:"Barlow Condensed","Arial Narrow",sans-serif;font-size:26px;text-transform:uppercase;margin:12px 0 4px}
.saving p{margin:0;color:var(--muted)}
.spin{width:44px;height:44px;margin:0 auto;border-radius:50%;border:5px solid var(--paper);border-top-color:var(--orange);animation:spin 1s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.body{padding:0 18px 18px}
.box{border-radius:16px;padding:12px 16px;margin-bottom:12px;font-size:15px}.box ul{margin:4px 0 0;padding-left:20px}.box li{margin:2px 0}
.box.fix{background:var(--orange-soft);border-left:6px solid var(--orange)}.box.check{background:var(--blue-soft);border-left:6px solid var(--blue)}.box.dup{background:#f3efea;color:var(--muted)}
.note{color:var(--muted);font-size:13.5px;margin:0 0 12px}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:10px 12px}
.grid label span{display:block;font-size:13.5px;color:var(--muted);margin-bottom:3px}.grid label i{color:#b06d00;font-style:normal;font-weight:700}
.grid input{width:100%;padding:9px 12px;border:1px solid var(--line);border-radius:12px;font:inherit;font-size:15px;color:var(--ink);background:#fff}
.grid input:focus,.who input:focus{outline:none;border-color:var(--ink);box-shadow:0 0 0 2px var(--ink)}
.grid label.look input{border:2px solid var(--orange);background:#FFF8EA}.grid label.soft input{border:2px solid var(--blue)}
.choice{display:flex;gap:8px;margin-top:16px}
.opt{flex:1;position:relative}.opt input{position:absolute;opacity:0}
.opt span{display:block;text-align:center;padding:9px;border:1px solid var(--ink);border-radius:80px;cursor:pointer;font-size:14.5px}
.opt input:checked + span{background:var(--ink);color:#fff;font-weight:600}
.opt input:focus-visible + span{outline:3px solid var(--orange);outline-offset:2px}
.footer{padding:14px 16px 16px;background:#fff;border-radius:24px;margin-top:4px}
.msg{display:none;background:var(--orange-soft);border-left:6px solid var(--orange);border-radius:12px;padding:10px 14px;margin:0 0 10px}
.save{width:100%;padding:13px;font-size:21px;font-weight:700;letter-spacing:.03em;border:0;border-radius:80px;background:var(--ink);color:#fff;cursor:pointer}.save:hover{background:#333}.save:disabled{opacity:.6}
.who{display:block;margin:0 0 12px}.who span{display:block;font-size:13.5px;font-weight:600;margin-bottom:4px}.who input{width:100%;padding:10px 14px;font:inherit;border:1px solid var(--line);border-radius:12px;background:#fff}
.small{color:var(--muted);font-size:12.5px;text-align:center;margin:8px 0 0}
@media (max-width:820px){
html,body{height:auto}
body{display:block}
header{padding:14px 16px 16px;border-radius:0 0 24px 24px}
header h1{font-size:26px}
.steps span{font-size:12.5px;padding:2px 10px}
.wrap{display:block;padding:12px}
.viewer{height:62vh;border-radius:24px;margin-bottom:14px}
.toolbar{flex-wrap:wrap;gap:6px;padding:10px 12px}
.toolbar b{flex-basis:100%;font-size:16px;margin:0 0 2px}
.toolbar button{height:32px;padding:0 12px;font-size:13.5px}
#zl{min-width:40px}
.stage{margin:0 8px 8px;padding:10px}
.side{min-width:0;display:block}
.cards{overflow:visible;padding:0}
.card summary{padding:14px}
.t b{font-size:19px}
.badge{font-size:12.5px;padding:2px 10px}
.body{padding:0 14px 14px}
.grid{grid-template-columns:1fr}
.footer{position:sticky;bottom:0;border-radius:20px 20px 0 0;box-shadow:0 -4px 16px rgba(0,0,0,.08);padding:10px 14px 12px}
.who{margin-bottom:8px}.who span{font-size:12.5px}.who input{padding:8px 12px}
.save{font-size:18px;padding:11px}
.small{display:none}
}`;

const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Check ${esc(docTitle)}</title><link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700&family=Libre+Franklin:wght@400;600&display=swap" rel="stylesheet"><style>${css}</style></head><body>
<header><div class="brand">Matmissionen · invoice check</div><h1>Please check ${esc(docTitle)}</h1><p id="lead">${esc(lead)}</p>
<div class="steps"><span>1. Look at the invoice</span><span>2. Fix the orange boxes</span><span>3. Press Save</span></div></header>
<div class="wrap">
  <div class="viewer"><div class="toolbar"><b>${esc(doc.name)}</b><button type="button" data-z="-" title="Zoom out">−</button><span id="zl">100%</span><button type="button" data-z="+" title="Zoom in">+</button><button type="button" data-z="page">Whole page</button><button type="button" data-z="width">Page width</button></div><div id="stage" class="stage"></div></div>
  <form id="f" class="side" method="POST" action="${esc(saveUrl)}">
    <input type="hidden" name="payload" value="${esc(JSON.stringify(payload))}">
    <div class="cards">${cards}</div>
    <div class="footer"><label class="who"><span>Your name</span><input name="reviewer" required autocomplete="name" placeholder="The person checking this invoice"></label><p id="msg" class="msg"></p><button id="savebtn" class="save" type="submit">Save to the sheet</button><p class="small">Nothing is saved until you press this button.</p></div>
  </form>
</div>
<div id="saving" class="saving" role="status" aria-live="polite"><div><div class="spin"></div><b>Saving</b><p id="savingtext">Saving to the sheet…</p><p>Please keep this page open.</p></div></div>
<script type="application/json" id="docdata">${docJson2}</script>
<script>${pageScript}</script></body></html>`;

return [{ json: { html } }];
