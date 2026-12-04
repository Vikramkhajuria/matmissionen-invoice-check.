// n8n Code node: "List header rows"
// One item per tab that needs column headers: every document type tab, plus Log and Mistakes.
const s = $('Document type config').first().json;
return Object.entries(s.tabHeaders).map(([tab, headers]) => ({ json: { tab, headers } }));
