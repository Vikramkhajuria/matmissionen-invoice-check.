// n8n Code node: "Read AI answer"
// Reads the AI answer and makes one item per shipment (or bill line).
const base = $('Document type config').first().json;
const detected = $('Detect file type').first().json;
const config = base.config;
const answer = $input.first().json;
const meta = { source_file: detected.source_file, doc_type: base.docType };

// The AI step usually hands over the JSON already unpacked ({header, records}); older setups give it as text.
let data = null;
const raw = typeof answer.text === 'string' ? answer.text : (typeof answer.output === 'string' ? answer.output : '');
if (answer.records || answer.header) data = answer;
else if (answer.output && typeof answer.output === 'object') data = answer.output;
else try { data = JSON.parse(raw); } catch (e) {
  const m = raw.replace(/```(json)?/g, '').match(/\{[\s\S]*\}/);
  try { data = m ? JSON.parse(m[0]) : null; } catch (e2) { data = null; }
}
if (!data || typeof data !== 'object') {
  return [{ json: { ...meta, record_no: 1, record_count: 1, _parseIssue: 'the AI answer could not be read, nothing was extracted' } }];
}
const header = data.header && typeof data.header === 'object' ? data.header : {};
const records = Array.isArray(data.records) ? data.records : [];
if (!records.length) {
  return [{ json: { ...header, ...meta, record_no: 1, record_count: 1, _parseIssue: `no ${config.recordName} was found in the document` } }];
}
return records.map((r, i) => ({ json: { ...header, ...r, ...meta, record_no: i + 1, record_count: records.length } }));
