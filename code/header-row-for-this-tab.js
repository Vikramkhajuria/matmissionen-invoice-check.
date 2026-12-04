// n8n Code node: "Header row for this tab"
// An empty row with this tab's column names. On an empty tab the next step writes the names as the header row.
// On a tab that already has them, nothing visible changes.
const { headers } = $input.first().json;
return [{ json: Object.fromEntries(headers.map((h) => [h, ''])) }];
