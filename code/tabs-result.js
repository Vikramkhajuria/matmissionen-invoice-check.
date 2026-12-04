// n8n Code node: "Tabs result"
// Sums up the setup: which tabs were made, which were already there.
// Anything else (for example no access to the sheet) stops the setup with a clear message.
const created = [], existing = [], failed = [];
for (const { json: r } of $input.all()) {
  if (r.created) created.push(r.title);
  else if (!r.error || /already exists/i.test(r.error)) existing.push(r.title);
  else failed.push(`${r.title} (${r.error})`);
}
if (failed.length) throw new Error(`Could not create these tabs: ${failed.join('; ')}. Check that the Google login in n8n can edit this sheet.`);
return [{ json: { sheetId: $('List tabs to create').first().json.sheetId, created: created.join(', ') || 'none', alreadyThere: existing.join(', ') || 'none' } }];
