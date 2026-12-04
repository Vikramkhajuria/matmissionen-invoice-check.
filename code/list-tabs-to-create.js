// n8n Code node: "List tabs to create"
// One item per tab the sheet needs: one per document type, plus Log, Mistakes and Stats.
const s = $input.first().json;
return s.allTabs.map((title) => ({ json: { sheetId: s.sheetId, title } }));
