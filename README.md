# VendorGate — Vendor Onboarding Verification

Takes a vendor submission (company, tax, bank details + 3 documents), runs it through a 6-stage automated pipeline, and returns **Approved / Pending / Rejected** with visible reasoning and a drafted message back to the vendor.

**Stack:** React + Vite (frontend), pdf.js (reads uploaded PDFs in the browser), one optional serverless function that uses Google Gemini to polish the vendor email. Run history and the vendor master are stored in the browser (localStorage).

## Pipeline

| # | Stage | What it really does |
|---|---|---|
| 1 | Intake | Normalises fields, extracts text from each PDF, classifies each document (tax cert / bank letter / incorporation / invoice) |
| 2 | Completeness | 8 required fields + 3 required documents |
| 3 | Format checks | GSTIN state code + checksum, VAT/EIN patterns, IBAN mod-97, IFSC pattern, US ABA routing checksum, email domain |
| 4 | Cross-checks | Bank holder vs legal name (fuzzy, suffix-normalised), right document in each slot, tax ID and company on certificate vs form, bank-letter holder/account vs form, bank proof ≤ 90 days old, duplicate bank account or tax ID in the vendor master |
| 5 | Risk score | Weighted sum of flags (low 6, medium 15, high 30, critical 60) |
| 6 | Decision | Any reject signal → **Rejected**; else any fixable issue → **Pending**; else **Approved**. Drafts the vendor email. Approved vendors join the vendor master. |

## Demo scenarios (the "Load sample" chips)

| Sample | Expected | Why |
|---|---|---|
| Clean vendor (Nordik Precision GmbH, DE) | Approved | Everything valid and consistent |
| Name mismatch (Meridian Freight LLC, US) | Rejected | Bank account belongs to "Coastline Trading Partners Inc" — third-party account |
| Wrong document (Acme Pvt Ltd, IN) | Pending | Invoice uploaded as tax certificate + bank letter 114 days old. "ACME Private Limited" vs "Acme Pvt Ltd" is correctly treated as the same company |
| Duplicate bank account (Kestrel Packaging Ltd, UK) | Rejected | IBAN already on file for another vendor (diversion-fraud pattern) |
| Clean vendor, run twice | Rejected 2nd time | Vendor already onboarded (duplicate record) |

The sample PDFs live in `public/samples/` (regenerate with `python3 scripts/make_samples.py`). You can also upload them manually, or upload a PNG to see the "not machine-readable" path.

**Before a demo:** go to **Rules → Reset demo data** so the clean vendor isn't already in the vendor master.

## Run locally

```bash
npm install
npm run dev
```

## Deploy

**Vercel (recommended, enables AI email drafting)**
1. Push this folder to a GitHub repo.
2. vercel.com → Add New Project → import the repo → Framework: Vite → Deploy.
3. Optional: get a free key at https://aistudio.google.com/apikey, then Project → Settings → Environment Variables → add `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`, default `gemini-3.6-flash`), then redeploy. The result screen will show "AI-drafted" on the vendor message.

**Netlify**
Import the repo; `netlify.toml` already sets build = `npm run build`, publish = `dist`. Everything works except AI email polishing (the rule-based draft is used).

## Assumptions
- Supported countries: India, Germany, UK, US.
- German/UK VAT validated by format only (no external VIES/HMRC lookup).
- Rejected emails deliberately don't reveal fraud signals to the submitter.
- Data is per-browser (localStorage) — a production version would use a database and real registry/bank-verification APIs.
