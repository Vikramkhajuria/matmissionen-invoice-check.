// n8n Code node: "Run checks"
// All checks are plain rules from the config. Every problem is written in plain words
// and names the document and the field. Problems = NEEDS REVIEW, warnings = OK with a note.
const config = $('Document type config').first().json.config;
const items = $('Calculate').all();
let existing = [];
try { existing = $('Read existing rows').all().map((i) => i.json).filter((j) => j && Object.keys(j).length); } catch (e) { existing = []; }

const round = (n) => Math.round(n * 100) / 100;
const fmt = (n) => Number(n).toLocaleString('sv-SE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const norm = (v) => (v === null || v === undefined ? '' : String(v).replace(/^'/, '').trim().toLowerCase());
const dayNo = (iso) => Date.parse(iso + 'T00:00:00Z') / 86400000;
const today = Math.floor(Date.now() / 86400000);

const seen = new Set();
if (config.duplicate) for (const row of existing) seen.add(config.duplicate.columns.map((c) => norm(row[c])).join('|'));

let medianDay = null;
if (config.dateOutlier) {
  const days = items.map((i) => i.json[config.dateOutlier.key]).filter(Boolean).map(dayNo).sort((a, b) => a - b);
  if (days.length >= 3) medianDay = days.length % 2 ? days[(days.length - 1) / 2] : (days[days.length / 2 - 1] + days[days.length / 2]) / 2;
}

const checkList = [
  ...config.headerFields, ...config.recordFields,
  ...(config.cityFields || []).map((c) => ({ key: c.cityKey, label: c.label, check: c.check })),
  ...config.calculations.filter((c) => c.check),
];
const dateFields = [...config.headerFields, ...config.recordFields].filter((f) => f.type === 'date');

return items.map((item) => {
  const r = { ...item.json };
  const issues = [...(r._issues || [])];
  const warnings = [...(r._warnings || [])];
  const unreadable = r._unreadable || [];

  for (const f of r._parseFailed ? [] : checkList) {
    if (unreadable.includes(f.key)) continue;
    if (r[f.key] === null || r[f.key] === undefined || r[f.key] === '') {
      const label = f.label || f.key.replace(/_/g, ' ');
      if (f.check === 'required') issues.push(`${label} is missing`);
      else if (f.check === 'warning') warnings.push(`${label} is missing`);
    }
  }

  for (const s of config.sumChecks || []) {
    const total = r[s.totalKey];
    if (total === null || total === undefined) continue;
    let parts;
    if (s.linesKey) {
      const lines = r[s.linesKey] || [];
      if (!lines.length) continue;
      if (lines.some((l) => l.amount === null)) { warnings.push(`some amounts in ${s.label} could not be read, so the total was not checked`); continue; }
      parts = lines.map((l) => l.amount);
    } else {
      parts = s.partsKeys.map((k) => r[k]);
      if (parts.some((p) => p === null || p === undefined)) continue;
    }
    const sum = round(parts.reduce((a, b) => a + b, 0));
    if (Math.abs(sum - total) > s.tolerance) issues.push(`${s.label} add up to ${fmt(sum)} but the total says ${fmt(total)}`);
  }

  if (config.percentLines) {
    const lines = r[config.percentLines.linesKey] || [];
    lines.forEach((l, idx) => {
      if (!/%/.test(l.unit || '') || l.quantity === null || l.amount === null) return;
      // A surcharge is a percentage of the lines above it. If the amount fits that, the line is right,
      // even when the AI misread the printed base number.
      const above = lines.slice(0, idx).map((x) => x.amount);
      const base = above.every((a) => a !== null) && above.length ? round(above.reduce((a, b) => a + b, 0)) : null;
      const fits = (b) => b !== null && Math.abs(round((l.quantity / 100) * b) - l.amount) <= config.percentLines.tolerance;
      if (fits(l.unit_price) || fits(base) || fits(lines[0] && lines[0].amount)) return;
      if (l.unit_price === null) return;
      const expected = round((l.quantity / 100) * l.unit_price);
      issues.push(`${l.description || 'a percentage line'}: ${l.quantity}% of ${fmt(l.unit_price)} is ${fmt(expected)}, but the invoice says ${fmt(l.amount)}`);
    });
  }

  for (const c of config.ratioChecks || []) {
    const v = r[c.key], of = r[c.ofKey];
    if (v === null || v === undefined || of === null || of === undefined) continue;
    const expected = round(of * c.ratio);
    if (Math.abs(expected - v) > c.tolerance) warnings.push(`${c.label} is ${fmt(v)}, expected about ${fmt(expected)} (${c.ratio * 100}% of ${fmt(of)})`);
  }

  for (const o of config.orderChecks || []) {
    if (r[o.first] && r[o.second] && r[o.first] > r[o.second]) issues.push(`${o.label} ends (${r[o.second]}) before it starts (${r[o.first]})`);
  }

  for (const w of config.sameValueWarnings || []) {
    if (r[w.a] && r[w.b] && norm(r[w.a]) === norm(r[w.b])) warnings.push(`${w.label} (${r[w.a]})`);
  }

  for (const g of config.ranges || []) {
    const v = r[g.key];
    if (v === null || v === undefined) continue;
    if (v < g.min || v > g.max) issues.push(`odd value: ${g.label} is ${fmt(v)} ${g.unit}, normal is ${g.min}–${g.max}`);
  }

  for (const f of dateFields) {
    if (r[f.key] && dayNo(r[f.key]) > today + 1) issues.push(`the ${f.label} ${r[f.key]} is in the future`);
  }
  if (config.dateOutlier && medianDay !== null && r[config.dateOutlier.key]) {
    const diff = Math.abs(dayNo(r[config.dateOutlier.key]) - medianDay);
    if (diff > config.dateOutlier.days)
      issues.push(`odd value: the ${config.dateOutlier.label} ${r[config.dateOutlier.key]} is about ${Math.round(diff)} days away from the other ${config.recordName}s on this invoice`);
  }

  if (config.duplicate) {
    const vals = config.duplicate.keys.map((k) => r[k]);
    if (vals.every((v) => v !== null && v !== undefined && v !== '')) {
      const key = vals.map(norm).join('|');
      if (seen.has(key)) issues.push(`duplicate: this is already in the sheet (${config.duplicate.label})`);
      else seen.add(key);
    }
  }

  const doc = r.invoice_number ? `Invoice ${r.invoice_number}` : (r.source_file || 'Document');
  const rec = `${config.recordName} ${r.record_no}${r.shipment_number ? ` (${r.shipment_number})` : ''}`;
  const lines = [
    ...issues.map((m) => `PROBLEM – ${doc}, ${rec}: ${m}.`),
    ...warnings.map((m) => `Warning – ${doc}, ${rec}: ${m}.`),
  ];
  r.blocking_count = issues.length;
  r.warning_count = warnings.length;
  r.issues_text = lines.join('\n');
  delete r._issues; delete r._warnings; delete r._unreadable; delete r._parseFailed;
  return { json: r };
});
