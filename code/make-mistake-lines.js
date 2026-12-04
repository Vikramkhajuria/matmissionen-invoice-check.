// n8n Code node: "Make mistake lines"
// One row per problem found on the invoice, for the Mistakes tab.
return $('Apply reviewer fixes').first().json._mistakes.map((m) => ({ json: m }));
