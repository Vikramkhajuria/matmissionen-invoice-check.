// n8n Code node: "Make log line"
// One line for the Log tab: who uploaded the document. Nothing was flagged, so no review was needed.
const items = $('Mark OK').all();
const safe = (s) => String(s ?? '').replace(/^[=+\-@]/, "'$&");
const invoices = [...new Set(items.map((i) => i.json.invoice_number).filter(Boolean))];
return [{ json: {
  'Invoice number': invoices.length ? "'" + invoices.join(', ') : '',
  'Document': safe($('Detect file type').first().json.source_file),
  'Uploaded by': safe(String($('Upload document').first().json['Your name'] || '').trim()) || 'unknown',
  'Reviewed by': 'Not needed (all checks passed)',
  'Shipments saved': `${items.length} of ${items.length}`,
} }];
