# Matmissionen invoice check

**AI reads, code checks, humans decide.**

## About

Matmissionen is a social supermarket run by Stockholms Stadsmission. Its volunteers type freight invoices and energy bills into a spreadsheet by hand. This n8n workflow does the typing for them and catches mistakes on the way.

A volunteer uploads an invoice. AI reads it into fixed fields, code checks every number, and a person fixes anything that looks wrong before it is saved to the sheet. Nothing is saved without a check.

Built at the Hack4good Stockholm hackathon by team h4g-team-8.

## How it works

1. **Upload**: name, document type and the invoice file.
2. **Read**: AI fills in the fields. It leaves a field empty instead of guessing.
3. **Check**: code tests dates, totals, surcharges, unusual prices and weights, and duplicates.
4. **Review**: flagged invoices open on a review page with the document beside the fields to fix.
5. **Save**: rows go to the sheet, with a log of who uploaded and who checked, and a list of every mistake found.

The pages are in Swedish and English, with a light and a dark theme.

## Setup

1. In n8n, import `workflow/matmissionen-invoice-check.json`.
2. Connect two logins: **Google Sheets** and **OpenAI**.
3. In the **Document type config** node, replace `PASTE_YOUR_GOOGLE_SHEET_LINK_HERE` with your sheet's link.
4. Run **Run setup once** to create the tabs, headers and statistics.
5. Publish the workflow and share the form link (`/form/matmissionen`).

## Files

- `workflow/`: the n8n workflow, ready to import. No logins or sheet link included.
- `code/`: the JavaScript of every Code node.
- `ui/`: the Swedish/English pages. `ui/built/` holds the code to paste into the matching n8n nodes.

Use dummy or anonymised documents only.

## License

[MIT](LICENSE)
