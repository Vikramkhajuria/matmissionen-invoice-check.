// n8n Code node: "Calculate"
// Calculations are done by code, never by the AI. Missing input = empty result.
const config = $('Document type config').first().json.config;
const round = (n) => Math.round(n * 100) / 100;
return $input.all().map((item) => {
  const r = { ...item.json };
  const warnings = [...(r._warnings || [])];
  const val = (k) => (typeof k === 'number' ? k : r[k]);
  for (const c of config.calculations) {
    // onlyWhen / divideWhen: the step only applies when a field (e.g. the VAT wording on the invoice) matches.
    const when = (w) => new RegExp(w.pattern, 'i').test(String(r[w.key] ?? ''));
    if (c.onlyWhen && !when(c.onlyWhen)) { r[c.key] = null; continue; }
    if (c.op === 'copy') {
      const v = r[c.from] ?? null;
      r[c.key] = v !== null && c.divideWhen && when(c.divideWhen) ? round(v / c.divideWhen.by) : v;
    }
    else if (c.op === 'firstOf') {
      const hit = c.keys.find((k) => r[k] !== null && r[k] !== undefined);
      r[c.key] = hit ? r[hit] : null;
      if (hit && hit !== c.keys[0] && c.fallbackNote) warnings.push(c.fallbackNote);
    } else {
      const a = val(c.a), b = val(c.b);
      if (a === null || a === undefined || b === null || b === undefined || (c.op === 'divide' && b === 0)) r[c.key] = null;
      else r[c.key] = round(c.op === 'multiply' ? a * b : a / b);
    }
  }
  r._warnings = warnings;
  return { json: r };
});
