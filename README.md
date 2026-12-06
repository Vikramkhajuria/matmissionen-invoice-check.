![Matmissionen invoice check](docs/images/banner.jpg)

# Matmissionen invoice check

An n8n workflow that reads freight invoices in any layout, checks every number, and saves them to Excel only after a volunteer has looked at them.

## About

Matmissionen is a social supermarket run by Stockholms Stadsmission. Its volunteers type freight invoices into a spreadsheet by hand. This n8n workflow does the typing for them and catches mistakes on the way.

Built in four hours at the Hack4good Stockholm hackathon (December 2026) by team h4g-team-8.

## Pitch video

[![Watch the 90-second pitch video](docs/images/pitch-poster.jpg)](docs/pitch-video.mp4)

The video is in this repo: [docs/pitch-video.mp4](docs/pitch-video.mp4) (1 min 30 s).

<!-- For a player that plays inside this page: edit this README on GitHub, drag the .mp4 file onto this line, and commit. -->

## Screenshots

| Login page (Skip for the demo) | Upload page (Swedish or English) |
|---|---|
| ![Login page](docs/images/login-page.jpg) | ![Upload page](docs/images/upload-page.jpg) |

**Review page:** the invoice on the left, each shipment on the right, problems in plain words and yellow boxes to fix.

![Review page with a flagged date](docs/images/review-page.jpg)

| Saved page | Reminder email (sample data) |
|---|---|
| ![Saved page](docs/images/saved-page.jpg) | ![Reminder email](docs/images/reminder-email.png) |

**The workflow:** the main flow, drawn from the workflow JSON. Click it for full size, or see [the whole canvas](docs/images/workflow-full.png).

![The n8n workflow, main flow](docs/images/workflow-main.png)

## The problem

Matmissionen moves food all over Sweden, and every transport comes back as an invoice. Each freight company uses its own layout. Today volunteers type the dates, pallets, weights and prices from every invoice into Excel by hand. One typo or one missing total, and the cost per pallet can't be trusted.

## How it works

One rule: **AI reads, code checks, a person decides.**

1. A volunteer opens one link, in Swedish or English, types their name and uploads an invoice (image, PDF, Excel or text).
2. The workflow detects the file type and turns it into text or passes the image on.
3. An LLM reads the invoice and returns JSON, one item per shipment. It only extracts fields. If a value isn't on the invoice, it returns nothing rather than a guess.
4. JavaScript in n8n Code nodes cleans the values (dates, numbers, cities), calculates price incl. VAT, price per pallet and price per kg, and runs the checks.
5. The volunteer gets a review page: the invoice on the left, each shipment on the right. Green means it looks fine. Yellow means a person needs to look, with the problem in plain words and the box to fix.
6. Nothing is written until the volunteer presses Save. Then the rows go into Matmissionen's Excel workbook in OneDrive, and the Log tab records who uploaded and who reviewed.
7. The workbook's other tabs update by themselves with Excel formulas.

### Checks

- Required fields present (date, destination, pallets, price excl. VAT)
- Cost lines add up to the shipment total
- Surcharge percentage matches the base amount
- Values in a sane range (price per pallet, price per kg, kg per pallet)
- A date far away from the other shipments on the same invoice
- A total that isn't printed (for example cut off by a page break)
- The invoice is already in the workbook (duplicate)

### Excel workbook

| Tab | What it holds |
|---|---|
| Transport | One row per shipment, in Matmissionen's own columns plus the invoice number |
| Log | Who uploaded and who reviewed each document |
| Mistakes | What was wrong on each invoice |
| Stats | Total cost, pallets, price per pallet, price per kg |
| Mistakes chart | Mistakes by type |
| Data quality | How often each carrier leaves things out |
| Insights | Plain-language notes, such as the most expensive destination per pallet |

## Status

**Working:** upload form, AI extraction, checks, review page in Swedish and English, Save to Excel, the workbook tabs.

**Built, still being tested:**
- Email intake. Invoices sent to a Gmail inbox wait in a review queue (oldest first) that picks up where you left off, and volunteers get reminder emails at 07:00 and 14:00, Monday to Friday.
- Login page. A front door with one shared access code and a Skip button for the demo; the upload form's own link still opens without it. Before real use it needs per-user accounts with salted password hashes (bcrypt or Argon2) and sessions.

**Rough estimate (not measured):** 5 minutes per invoice by hand and 2 minutes 30 seconds with the tool, check included. That's about half the time, or around 4 hours saved per 100 invoices.

## Run it yourself

1. Import `workflow/matmissionen-invoice-check.json` into n8n (we used n8n Cloud).
2. Connect these in n8n:
   - The AI model nodes (OpenAI gpt-5-mini). On n8n Cloud they can run on n8n's built-in AI credits; elsewhere, add your own OpenAI credential.
   - Microsoft Excel 365 (OneDrive), for the workbook
   - Gmail, for the email intake and reminders
3. Create an empty Excel workbook in OneDrive and paste its ID into `EXCEL_WORKBOOK_ID` at the top of the "Document type config" node.
4. Click **Run setup once**. It creates the missing tabs, writes the header rows, and adds the Excel formulas for Stats, Mistakes chart, Data quality and Insights. It's safe to run again.
5. Create the two n8n data tables used by the email queue (queue items and invoice files) and put their IDs in the data table nodes, replacing `YOUR-QUEUE-TABLE-ID` and `YOUR-FILES-TABLE-ID`.
6. Replace `YOUR-INSTANCE` and `volunteers@example.com` in the email nodes with your own n8n address and the volunteers' email.
7. Open the form link and upload an invoice.

## Trust and safety

- Only dummy or anonymised documents were used.
- API keys live in n8n credentials, never in the workflow code. The exported workflow JSON holds only credential names and IDs, not the keys.
- Text inside an invoice is treated as data, never as instructions to the AI.
- Missing values are flagged, never invented.
- Every run is visible in n8n's executions.

## Files

- `workflow/matmissionen-invoice-check.json`: the n8n workflow, with personal details replaced by placeholders
- `docs/images/`: screenshots used in this README

## Team

- Vikram Khajuria ([Vikramkhajuria](https://github.com/Vikramkhajuria)): the whole backend: the n8n workflow, the JavaScript checks, the review queue and the Excel output
- Ibrahim Awad ([IbrahimAwad98](https://github.com/IbrahimAwad98)): frontend
- Jakub: workflow reviewer
