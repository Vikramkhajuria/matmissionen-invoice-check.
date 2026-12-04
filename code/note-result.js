// n8n Code node: "Note result"
// Remembers for this tab whether Google made it. Google refuses when the tab already exists, which is fine.
const title = $('Loop over tabs').first().json.title;
const r = $input.first().json;
const created = typeof r.sheetId === 'number' && !r.error;
const error = r.error ? (typeof r.error === 'string' ? r.error : r.error.message || JSON.stringify(r.error)) : '';
return [{ json: { title, created, error } }];
