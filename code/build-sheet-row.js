// n8n Code node: "Build sheet row"
// Puts each item into the sheet's columns, in the order the config lists them.
// Text that starts with = + - @ gets a ' in front so the sheet never runs it as a formula.
// ID columns also get a ' so leading zeros (0010042091) are kept.
const config = $('Document type config').first().json.config;
return $input.all().map((item) => {
  const r = item.json;
  const row = {};
  for (const [header, key, kind] of config.columns) {
    let v = r[key];
    if (v === undefined || v === null) v = '';
    if (typeof v === 'string' && v !== '' && (kind === 'text' || /^[=+\-@]/.test(v))) v = "'" + v;
    row[header] = v;
  }
  return { json: row };
});
