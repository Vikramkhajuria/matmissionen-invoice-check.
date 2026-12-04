// n8n Code node: "Untouched default tab?"
// The empty first tab of a new sheet (Sheet1 / Blad1) is removed, but only if it holds nothing at all.
// Anything in it, even one cell, keeps it. If reading it failed (or there is no such tab), nothing is removed.
// It runs last, after our own tabs have their headers and formulas, so it can never remove one of ours.
let failed = true;
try { failed = $('Read first tab').all(1).length > 0; } catch (e) { failed = true; }
if (failed) return [];
if ($input.all().some((i) => Object.keys(i.json).length)) return [];
return [{ json: { sheetId: $('Tabs result').first().json.sheetId } }];
