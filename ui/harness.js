// Local preview: runs the n8n Code-node files with fake inputs and writes the pages to ui-work/out.
// Usage: node harness.js   (from ui-work)
const fs = require('fs');
const path = require('path');
const here = __dirname;
const read = (p) => fs.readFileSync(path.join(here, p), 'utf8');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

// Matmissionen's own round logo, from their website.
const logo = 'https://matmissionen.se/wp-content/themes/matmissionen_theme/dist/images/favicons/android-icon-192x192.png';
fs.mkdirSync(path.join(here, 'out'), { recursive: true });
// Build step: put the logo into every source file.
for (const f of fs.readdirSync(path.join(here, 'new')).filter((x) => x.endsWith('.src.js') || x.endsWith('.src.html') || x.endsWith('.src.css'))) {
  let t = read('new/' + f);
  for (const [k, v] of Object.entries({ ...require('./new/_shared.js'), __LOGO_DATA_URI__: logo })) t = t.split(k).join(v);
  const left = t.match(/__[A-Z_]+__/);
  if (left) throw new Error(f + ': marker not filled: ' + left[0]);
  fs.writeFileSync(path.join(here, 'out', f.replace('.src.', '.')), t);
}

// The two pages that are n8n expressions must not contain stray {{ or }}.
for (const f of ['show-saved-page.html', 'show-save-error.html']) {
  const t = read('out/' + f).trim();
  const EXPR = /\{\{[\s\S]*?\}\}/g;
  const rest = t.replace(EXPR, '');
  const stray = rest.search(/\{\{|\}\}/);
  if (stray >= 0) throw new Error(f + ': stray {{ or }} at ' + rest.slice(Math.max(0, stray - 60), stray + 10));
  fs.writeFileSync(path.join(here, 'out', f), t);
  // Preview copy with the expressions filled in.
  fs.writeFileSync(path.join(here, 'out', 'preview-' + f), t.slice(1).replace(EXPR, (m) => (m.includes('records.length }}') ? '4' : m.includes('recordName') ? 'shipment' : m.includes('rader klarade') ? 'rader klarade alla kontroller och sparades' : m.includes("'' : 's'") ? 's' : m.includes("'was'") ? 'were' : m.includes('source_file') ? 'Invoice example 2.png' : m.includes('sheetId') ? 'x' : 'The caller does not have permission')));
}
// The upload form: Swedish and English labels; fieldName keeps the old English keys the workflow reads.
const formParams = JSON.parse(read('current/upload-document.params.json'));
formParams.formTitle = 'Lägg till en faktura / Add an invoice';
formParams.formDescription = '<p lang="sv">Ladda upp en faktura (PDF, foto, Excel, CSV eller text) eller klistra in texten. Vi läser den och kontrollerar varje siffra. Ser något fel ut får du rätta det innan något sparas i arket. Det tar ungefär en minut.</p><p lang="en">Upload an invoice (PDF, photo, Excel, CSV or text) or paste its text. We read it and check every number. If something looks wrong, you can fix it before anything is saved to the sheet. It takes about a minute.</p><p>Använd bara påhittade eller anonymiserade dokument. / Use dummy or anonymised documents only.</p>';
const F = formParams.formFields.values;
Object.assign(F[0], { fieldLabel: 'Ditt namn / Your name', fieldName: 'Your name', placeholder: 'Vem lägger till dokumentet? / Who is adding this?' });
Object.assign(F[1], { fieldLabel: 'Dokumenttyp / Document type', fieldName: 'Document type' });
Object.assign(F[2], { fieldLabel: 'Faktura som fil / Invoice file', fieldName: 'Invoice' });
Object.assign(F[3], { fieldLabel: 'Eller klistra in texten / Or paste the text', fieldName: 'Pasted text', placeholder: 'Klistra in fakturatexten här / Paste the invoice text here' });
formParams.options.buttonLabel = 'Läs och kontrollera / Read and check';
formParams.options.customCss = read('out/form.css');
fs.writeFileSync(path.join(here, 'out', 'upload-document.params.json'), JSON.stringify(formParams, null, 2));

async function runNode(code, { input, nodes, self }) {
  const $input = { first: () => input[0], all: () => input };
  const $ = (name) => { if (!nodes[name]) throw new Error('no node ' + name); return { first: () => nodes[name][0], all: () => nodes[name] }; };
  const $execution = { resumeUrl: 'https://example.invalid/webhook-waiting/1' };
  return new AsyncFunction('$input', '$', '$execution', code).call(self || {}, $input, $, $execution);
}

(async () => {
  let payload = JSON.parse(read('fixtures/payload.json'));
  if (typeof payload === 'string') payload = JSON.parse(payload);
  const cfgOut = await runNode(read('current/document-type-config.js'), { input: [{ json: { 'Your name': 'UI test', 'Document type': payload.docType } }], nodes: {} });
  const img = fs.readFileSync(path.join(here, '../samples/Matmissionen Sample Documents/Invoice example 2.png'));
  const nodes = { 'Document type config': cfgOut, 'Detect file type': [{ json: { kind: 'image', source_file: payload.source_file } }] };
  const self = { helpers: { getBinaryDataBuffer: async () => img } };
  const variants = { review: payload.records, 'review-dup': payload.records.map((r, i) => (i < 2 ? { ...r, _duplicate: true, _problems: ['duplicate: this is already in the sheet (same invoice number, destination and price)'] } : { ...r, _problems: [], _warns: i === 2 ? ['the cost lines add up to 3 100,00 but the total says 3 182,14'] : [] })) };
  for (const [name, records] of Object.entries(variants)) {
    const out = await runNode(read('out/build-review-page.js'), { input: [{ json: { records }, binary: { data: { mimeType: 'image/png' } } }], nodes, self });
    fs.writeFileSync(path.join(here, 'out', name + '.html'), out[0].json.html);
    console.log(name, out[0].json.html.length, 'bytes');
  }
  if (fs.existsSync(path.join(here, 'out/apply-reviewer-fixes.js'))) {
    // Use the payload the new review page really sends.
    const un = (s) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    payload = JSON.parse(un(read('out/review.html').match(/name="payload" value="([^"]*)"/)[1]));
    const body = { payload: JSON.stringify(payload), reviewer: 'UI test', d_1: 'skip' };
    payload.records.forEach((r, i) => payload.editable.forEach((e) => { const v = r[e.key]; body[`f_${i}_${e.key}`] = v == null ? '' : String(v); }));
    body['f_0_price_ex_vat'] = 'abc';
    const out = await runNode(read('out/apply-reviewer-fixes.js'), { input: [{ json: { body } }], nodes: {} });
    fs.writeFileSync(path.join(here, 'out', 'result.html'), out[0].json._savedHtml);
    console.log('result rows', out.length, 'mistakes', out[0].json._mistakes.length);
  }
})().catch((e) => { console.error(e); process.exit(1); });
