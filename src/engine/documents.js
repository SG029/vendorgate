// Reads uploaded documents in the browser (pdf.js), then classifies them and
// pulls out the fields we cross-check against the form.
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export const DOC_SLOTS = [
  { key: 'tax', label: 'Tax Certificate', hint: 'VAT / EIN / GST registration' },
  { key: 'bank', label: 'Bank Proof', hint: 'Voided cheque or bank letter' },
  { key: 'incorporation', label: 'Incorporation Certificate', hint: 'Official registry extract' },
];

const TYPE_KEYWORDS = {
  tax: ['registration certificate', 'vat registration', 'value added tax', 'goods and services tax', 'gst reg', 'employer identification number', 'cp 575', 'internal revenue service', 'bundeszentralamt', 'vat identification'],
  bank: ['bank account confirmation', 'account holder', 'we confirm the following account', 'bank statement', 'cancelled cheque', 'voided check'],
  incorporation: ['certificate of incorporation', 'incorporated under', 'registrar of companies', 'companies house', 'handelsregister', 'commercial register', 'articles of organization', 'certificate of formation', 'secretary of state'],
  invoice: ['invoice', 'bill to', 'amount due', 'subtotal', 'payment terms'],
};

export const TYPE_LABEL = { tax: 'tax registration certificate', bank: 'bank confirmation', incorporation: 'incorporation certificate', invoice: 'commercial invoice', unknown: 'unrecognised document' };

export async function extractText(file) {
  if (!file) return { text: '', pages: 0, kind: 'missing' };
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (!isPdf) return { text: '', pages: 1, kind: 'image' };
  const buf = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data: buf }).promise;
  let text = '';
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    // Rebuild lines using the y-position of each text item.
    let lastY = null;
    for (const item of content.items) {
      const y = item.transform?.[5];
      if (lastY !== null && Math.abs(y - lastY) > 2) text += '\n';
      text += item.str;
      lastY = y;
    }
    text += '\n';
  }
  return { text: text.trim(), pages: doc.numPages, kind: text.trim().length > 20 ? 'text' : 'scanned' };
}

export function classify(text) {
  const t = text.toLowerCase();
  const scores = Object.fromEntries(
    Object.entries(TYPE_KEYWORDS).map(([type, kws]) => [type, kws.filter((k) => t.includes(k)).length])
  );
  const [best, score] = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
  return { type: score > 0 ? best : 'unknown', scores };
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

function parseDates(text) {
  const out = [];
  const re1 = /(\d{1,2})\s+(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{4})/gi;
  const re2 = /(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2}),?\s+(\d{4})/gi;
  const re3 = /(\d{4})-(\d{2})-(\d{2})/g;
  let m;
  while ((m = re1.exec(text))) out.push({ d: new Date(+m[3], MONTHS.indexOf(m[2].toLowerCase()), +m[1]), idx: m.index });
  while ((m = re2.exec(text))) out.push({ d: new Date(+m[3], MONTHS.indexOf(m[1].toLowerCase()), +m[2]), idx: m.index });
  while ((m = re3.exec(text))) out.push({ d: new Date(+m[1], +m[2] - 1, +m[3]), idx: m.index });
  return out;
}

// Pull structured fields we can cross-check.
export function extractFields(text) {
  const lines = text.split('\n');
  const find = (re) => { for (const l of lines) { const m = l.match(re); if (m) return m[1].trim(); } return null; };
  const dates = parseDates(text);
  // Prefer a date on a line that mentions "issue" / "date of", else the latest one.
  const issueLine = lines.find((l) => /date of issue|date of this notice|issued on/i.test(l));
  const issueDate = issueLine ? parseDates(issueLine)[0]?.d : dates.sort((a, b) => b.d - a.d)[0]?.d;
  return {
    companyName: find(/(?:company|account holder)\s*:\s*(.+)$/i),
    accountHolder: find(/account holder\s*:\s*(.+)$/i),
    taxIds: [...new Set((text.match(/\b(\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]|DE\d{9}|GB\d{9}|\d{2}-\d{7})\b/g) || []))],
    iban: (text.replace(/(IBAN:?\s*)([A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){4,7}(?:\s?[A-Z0-9]{1,4})?)/i, (_, a, b) => `${a}${b.replace(/\s/g, '')}`).match(/\b[A-Z]{2}\d{2}[A-Z0-9]{14,30}\b/) || [null])[0],
    accountNumbers: (text.match(/account number:?\s*(\d{4,18})/gi) || []).map((s) => s.replace(/\D/g, '')),
    issueDate: issueDate
      ? `${issueDate.getFullYear()}-${String(issueDate.getMonth() + 1).padStart(2, '0')}-${String(issueDate.getDate()).padStart(2, '0')}`
      : null,
  };
}
