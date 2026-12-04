// n8n Code node: "Clean values"
// Turns dates, numbers and postcodes into one clean format. No AI here.
const config = $('Document type config').first().json.config;

// Postcode table. Exact postcodes first, then the first 3 digits. Add rows when a postcode is flagged.
const POSTCODES = { '26538': 'Åstorp', '19637': 'Kungsängen', '46137': 'Trollhättan', '72133': 'Västerås', '58642': 'Linköping', '70339': 'Örebro', '70361': 'Örebro', '13106': 'Nacka' };
const PREFIXES = {
  '721': 'Västerås', '722': 'Västerås', '723': 'Västerås', '724': 'Västerås', '725': 'Västerås',
  '631': 'Eskilstuna', '632': 'Eskilstuna', '633': 'Eskilstuna', '635': 'Eskilstuna', '234': 'Lomma',
  '581': 'Linköping', '582': 'Linköping', '583': 'Linköping', '584': 'Linköping', '585': 'Linköping', '586': 'Linköping', '587': 'Linköping', '589': 'Linköping',
  '701': 'Örebro', '702': 'Örebro', '703': 'Örebro', '704': 'Örebro', '705': 'Örebro',
  '391': 'Kalmar', '392': 'Kalmar', '393': 'Kalmar', '265': 'Åstorp',
  '251': 'Helsingborg', '252': 'Helsingborg', '253': 'Helsingborg', '254': 'Helsingborg', '256': 'Helsingborg',
  '411': 'Göteborg', '412': 'Göteborg', '413': 'Göteborg', '414': 'Göteborg', '415': 'Göteborg', '416': 'Göteborg', '417': 'Göteborg', '418': 'Göteborg',
  '461': 'Trollhättan', '462': 'Trollhättan', '531': 'Lidköping', '196': 'Kungsängen', '451': 'Uddevalla', '593': 'Västervik',
  '211': 'Malmö', '212': 'Malmö', '213': 'Malmö', '214': 'Malmö', '215': 'Malmö', '216': 'Malmö', '217': 'Malmö', '131': 'Nacka',
};

const round = (n) => Math.round(n * 100) / 100;
function parseNumber(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  let s = String(v).replace(/(SEK|kr|kg|KG|st|%)/gi, '').replace(/[\s  ]/g, '');
  if (!s) return null;
  const lastComma = s.lastIndexOf(','), lastDot = s.lastIndexOf('.');
  if (lastComma > -1 && lastDot > -1) {
    if (lastComma > lastDot) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (lastComma > -1) {
    s = /,\d{1,2}$/.test(s) ? s.replace(/,(?=\d{1,2}$)/, '.').replace(/,/g, '') : s.replace(/,/g, '');
  }
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return parseFloat(s);
}
function validDate(y, m, d) {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}
function parseDate(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number' && v > 30000 && v < 60000) {
    const dt = new Date(Date.UTC(1899, 11, 30) + v * 86400000);
    return dt.toISOString().slice(0, 10);
  }
  const s = String(v).trim();
  let y, m, d, x;
  if ((x = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) { y = +x[1]; m = +x[2]; d = +x[3]; }
  else if ((x = s.match(/^(\d{4})(\d{2})(\d{2})$/))) { y = +x[1]; m = +x[2]; d = +x[3]; }
  else if ((x = s.match(/^(\d{2})(\d{2})(\d{2})$/))) { y = 2000 + +x[1]; m = +x[2]; d = +x[3]; }
  else if ((x = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/))) { y = +x[3]; m = +x[2]; d = +x[1]; }
  else return null;
  if (!validDate(y, m, d)) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
const titleCase = (s) => String(s).trim().toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (a, sep, ch) => sep + ch.toUpperCase());
function lookupPostcode(pc) { return POSTCODES[pc] || PREFIXES[pc.slice(0, 3)] || null; }

const fields = [...config.headerFields, ...config.recordFields];
return $input.all().map((item) => {
  const r = { ...item.json };
  const issues = item.json._parseIssue ? [item.json._parseIssue] : [];
  const warnings = [];
  const unreadable = [];
  for (const f of fields) {
    const v = r[f.key];
    const label = f.label || f.key.replace(/_/g, ' ');
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length && f.type !== 'lines')) { r[f.key] = f.type === 'lines' ? [] : null; continue; }
    if (f.type === 'number') {
      const n = parseNumber(v);
      if (n === null) { issues.push(`could not read the ${label} ("${v}")`); unreadable.push(f.key); }
      r[f.key] = n;
    } else if (f.type === 'numberList') {
      const nums = (Array.isArray(v) ? v : [v]).map(parseNumber);
      if (nums.some((n) => n === null)) { issues.push(`could not read the ${label} (${JSON.stringify(v)})`); unreadable.push(f.key); r[f.key] = null; }
      else r[f.key] = round(nums.reduce((a, b) => a + b, 0));
    } else if (f.type === 'date') {
      const d = parseDate(v);
      if (!d) { issues.push(`could not read the ${label} ("${v}")`); unreadable.push(f.key); }
      r[f.key] = d;
    } else if (f.type === 'lines') {
      r[f.key] = (Array.isArray(v) ? v : []).map((l) => ({
        description: l && l.description != null ? String(l.description) : null,
        unit: l && l.unit != null ? String(l.unit) : null,
        quantity: parseNumber(l && l.quantity), unit_price: parseNumber(l && l.unit_price), amount: parseNumber(l && l.amount),
      }));
    } else if (f.type === 'postcode') {
      const digits = String(v).replace(/^\s*SE\s*-?\s*/i, '').replace(/\D/g, '');
      if (digits.length === 5) r[f.key] = digits;
      else { r[f.key] = null; warnings.push(`the ${label} "${v}" does not look like a Swedish postcode`); }
    } else {
      r[f.key] = String(v).trim();
    }
  }
  for (const c of config.cityFields || []) {
    let city = r[c.cityKey] ? titleCase(r[c.cityKey]) : null;
    if (!city && r[c.postcodeKey]) {
      city = lookupPostcode(r[c.postcodeKey]);
      if (!city) warnings.push(`${c.label}: postcode ${r[c.postcodeKey]} is not in the postcode table yet`);
    }
    r[c.cityKey] = city;
  }
  // A number the AI says is printed must also appear in the line it copied. If not, it was made up: remove it.
  for (const p of config.printedProof || []) {
    const n = r[p.key];
    if (n === null || n === undefined) continue;
    const seen = String(r[p.textKey] || '').replace(/\D/g, '');
    const forms = [Number(n).toFixed(2).replace(/\D/g, '')];
    if (Number.isInteger(n)) forms.push(String(n));
    if (!seen || !forms.some((f) => seen.includes(f))) {
      r[p.key] = null;
      unreadable.push(p.key);
      issues.push(`the ${p.label} is not printed for this ${config.recordName || 'record'} (it may be on the next page). Please type it from the invoice`);
    }
  }
  r._parseFailed = Boolean(item.json._parseIssue);
  r._issues = issues; r._warnings = warnings; r._unreadable = unreadable;
  delete r._parseIssue;
  return { json: r };
});
