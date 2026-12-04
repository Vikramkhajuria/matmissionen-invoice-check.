// n8n Code node: "Mark OK"
// No problems and no warnings: every shipment is saved with status OK.
return $input.first().json.records.map((r) => ({ json: { ...r, status: 'OK' } }));
