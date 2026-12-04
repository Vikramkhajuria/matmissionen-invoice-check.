// n8n Code node: "Excel rows to text"
// Turns the rows of an Excel file into plain text lines for the AI.
const rows = $input.all().map((i) => i.json);
if (!rows.length) throw new Error('The Excel file has no rows to read.');
const headers = [...new Set(rows.flatMap((r) => Object.keys(r)))];
const lines = [headers.join(' | '), ...rows.map((r) => headers.map((h) => r[h] ?? '').join(' | '))];
return [{ json: { text: lines.join('\n') } }];
