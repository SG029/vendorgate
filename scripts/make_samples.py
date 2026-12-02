"""Generates the demo vendor documents in public/samples/.
Run: python3 scripts/make_samples.py   (needs: pip install reportlab)
"""
import os
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

OUT = os.path.join(os.path.dirname(__file__), "..", "public", "samples")
os.makedirs(OUT, exist_ok=True)


def pdf(name, title, lines):
    c = canvas.Canvas(os.path.join(OUT, name), pagesize=A4)
    w, h = A4
    c.setFont("Helvetica-Bold", 16)
    c.drawString(60, h - 80, title)
    c.setFont("Helvetica", 11)
    y = h - 120
    for line in lines:
        c.drawString(60, y, line)
        y -= 20
    c.save()


# ---------- 1. Clean vendor: Nordik Precision GmbH (Germany) ----------
pdf("nordik-tax.pdf", "VAT Registration Confirmation", [
    "Bundeszentralamt fuer Steuern - Value Added Tax registration",
    "This certifies the VAT registration of the following entity.",
    "Company: Nordik Precision GmbH",
    "VAT identification number: DE298451039",
    "Date of issue: 14 March 2024",
])
pdf("nordik-bank.pdf", "Bank Account Confirmation", [
    "Deutsche Bank AG - Frankfurt am Main",
    "We confirm the following account details.",
    "Account holder: Nordik Precision GmbH",
    "IBAN: DE89 3704 0044 0532 0130 00",
    "Date of issue: 20 November 2026",
])
pdf("nordik-inc.pdf", "Commercial Register Extract", [
    "Handelsregister B des Amtsgerichts Muenchen - HRB 241887",
    "Company: Nordik Precision GmbH",
    "Registered office: Leopoldstrasse 112, 80802 Muenchen",
    "Date of registration: 02 February 2015",
])

# ---------- 2. Wrong document: Acme Pvt Ltd (India) ----------
# Tax certificate slot holds an INVOICE; bank letter is 100+ days old.
pdf("acme-invoice.pdf", "TAX INVOICE", [
    "Acme Pvt Ltd - Invoice No: ACM/2026/0312",
    "GSTIN: 27AABCA8921F1ZT",
    "Bill To: Zenith Retail LLP",
    "Subtotal: INR 4,20,000    IGST 18%: INR 75,600",
    "Amount Due: INR 4,95,600    Payment terms: Net 30",
    "Invoice date: 18 March 2026",
])
pdf("acme-bank.pdf", "Bank Account Confirmation", [
    "HDFC Bank Ltd - Mumbai Fort branch",
    "We confirm the following account details.",
    "Account holder: ACME Private Limited",
    "Account number: 50100234814819   IFSC: HDFC0001248",
    "Date of issue: 11 August 2026",
])
pdf("acme-inc.pdf", "Certificate of Incorporation", [
    "Registrar of Companies, Mumbai - Ministry of Corporate Affairs",
    "I hereby certify that Acme Pvt Ltd is incorporated under the Companies Act, 2013.",
    "Corporate Identity Number: U29100MH2011PTC218843",
    "Date: 06 June 2011",
])

# ---------- 3. Name mismatch: Meridian Freight LLC (US) ----------
pdf("meridian-tax.pdf", "IRS Notice CP 575 - EIN Assignment", [
    "Department of the Treasury - Internal Revenue Service",
    "We assigned you an Employer Identification Number (EIN).",
    "Company: Meridian Freight LLC",
    "EIN: 84-3917265",
    "Date of this notice: 09 January 2023",
])
pdf("meridian-bank.pdf", "Bank Account Confirmation", [
    "JPMorgan Chase Bank, N.A.",
    "We confirm the following account details.",
    "Account holder: Coastline Trading Partners Inc",
    "Routing number: 021000021   Account number: 483920175",
    "Date of issue: 24 November 2026",
])
pdf("meridian-inc.pdf", "Certificate of Formation", [
    "State of Delaware - Secretary of State",
    "Articles of Organization - Meridian Freight LLC",
    "File number: 7718203",
    "Date: 15 December 2022",
])

# ---------- 4. Duplicate bank account: Kestrel Packaging Ltd (UK) ----------
pdf("kestrel-tax.pdf", "VAT Registration Certificate", [
    "HM Revenue & Customs - Value Added Tax",
    "Company: Kestrel Packaging Ltd",
    "VAT registration number: GB284619735",
    "Date of issue: 30 April 2025",
])
pdf("kestrel-bank.pdf", "Bank Account Confirmation", [
    "NatWest - London",
    "We confirm the following account details.",
    "Account holder: Kestrel Packaging Ltd",
    "IBAN: GB29 NWBK 6016 1331 9268 19",
    "Date of issue: 25 November 2026",
])
pdf("kestrel-inc.pdf", "Certificate of Incorporation", [
    "Companies House - Registrar of Companies for England and Wales",
    "Kestrel Packaging Ltd is incorporated under the Companies Act 2006.",
    "Company number: 12950381",
    "Date: 03 March 2020",
])
print("Samples written to", os.path.abspath(OUT))
