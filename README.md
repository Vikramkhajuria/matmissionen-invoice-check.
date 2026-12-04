# Matmissionen invoice check

An n8n workflow built for the Hack4good Stockholm hackathon (Matmissionen challenge, team h4g-team-8).

Volunteers upload a freight invoice or energy bill (PDF, photo, Excel, CSV or pasted text). AI reads it, code checks every number, and a person fixes anything flagged before it is saved to Google Sheets.

**AI reads, code checks, humans decide.**

## What it does

1. **Upload form**: name, document type, file or pasted text.
2. **AI reads** the document into fixed fields. It returns empty instead of guessing, and a total only counts if it is printed.
3. **Code cleans and checks**: dates, numbers, postcodes, totals that don't add up, surcharge percentages, unusual prices and weights, odd dates and duplicates.
4. **All fine**: saved straight to the sheet.
5. **Something flagged**: a review page in plain words, with the document beside it. Orange boxes must be fixed and turn green when done. Nothing is saved until the person presses Save.
6. **Google Sheet tabs**:
   - Transport and Energy: the data
   - Log: who uploaded and who checked each document
   - Mistakes: every problem found
   - Stats, Mistakes chart, Data quality and Insights: statistics that update by themselves

## Setup

1. In n8n, import `workflow/matmissionen-invoice-check.json`.
2. Connect two logins (credentials): **Google Sheets** and **OpenAI**. n8n's AI credits also work.
3. Open the **Document type config** node and replace `PASTE_YOUR_GOOGLE_SHEET_LINK_HERE` with your sheet's link.
4. Open **Run setup once** and click *Execute workflow*. This creates all tabs, headers and statistics formulas.
5. Publish the workflow and share the form link (`/form/matmissionen`) with volunteers.

## Adding a document type

1. In **Document type config**, copy the `Energy bill` block, rename it and change its fields and columns.
2. Add the same name to the **Document type** dropdown in **Upload document**.
3. Run **Run setup once**. It creates the new tab and its headers.

## Files

- `workflow/`: the n8n workflow, ready to import. The sheet link is removed, and logins are not included.
- `code/`: the JavaScript of every Code node, so it is easy to read and review.

Use dummy or anonymised documents only.
