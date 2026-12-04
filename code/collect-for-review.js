// n8n Code node: "Collect for review"
// Gathers all shipments of this document and decides if a person must look at it.
// Any problem or warning = show the review page. Everything clean = save straight away.
const records = $input.all().map((i) => i.json);
const needsReview = records.some((r) => r.blocking_count > 0 || r.warning_count > 0);
let file = null;
try { const b = $('Detect file type').first().binary; file = b && b.data ? b.data : null; } catch (e) { file = null; }
return [{ json: { needsReview, records }, ...(file ? { binary: { data: file } } : {}) }];
