// n8n Code node: "Rows for the sheet"
// Only the sheet columns go to the sheet. The result page, log line and mistakes stay behind for the next steps.
return $input.all().map((i) => ({ json: Object.fromEntries(Object.entries(i.json).filter(([k]) => !k.startsWith('_'))) }));
