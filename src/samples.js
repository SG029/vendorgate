// Demo submissions. Their documents are real PDFs in /public/samples,
// read by the same pipeline as any user upload.
export const SAMPLES = [
  {
    label: 'Clean vendor',
    expect: 'Approved',
    vendor: { legalName: 'Nordik Precision GmbH', country: 'DE', address: 'Leopoldstrasse 112, 80802 München', email: 'compliance@nordik-precision.de', taxId: 'DE298451039', holder: 'Nordik Precision GmbH', account: '', bankCode: 'DE89 3704 0044 0532 0130 00' },
    docs: { tax: 'nordik-tax.pdf', bank: 'nordik-bank.pdf', incorporation: 'nordik-inc.pdf' },
  },
  {
    label: 'Name mismatch',
    expect: 'Rejected',
    vendor: { legalName: 'Meridian Freight LLC', country: 'US', address: '1209 Orange St, Wilmington, DE 19801', email: 'ap@meridianfreight.com', taxId: '84-3917265', holder: 'Coastline Trading Partners Inc', account: '483920175', bankCode: '021000021' },
    docs: { tax: 'meridian-tax.pdf', bank: 'meridian-bank.pdf', incorporation: 'meridian-inc.pdf' },
  },
  {
    label: 'Wrong document',
    expect: 'Pending',
    vendor: { legalName: 'Acme Pvt Ltd', country: 'IN', address: '14 Nariman Point, Mumbai, Maharashtra 400021', email: 'finance@acme.in', taxId: '27AABCA8921F1ZT', holder: 'ACME Private Limited', account: '50100234814819', bankCode: 'HDFC0001248' },
    docs: { tax: 'acme-invoice.pdf', bank: 'acme-bank.pdf', incorporation: 'acme-inc.pdf' },
  },
  {
    label: 'Duplicate bank account',
    expect: 'Rejected',
    vendor: { legalName: 'Kestrel Packaging Ltd', country: 'GB', address: '22 Bankside, London SE1 9TG', email: 'accounts@kestrelpackaging.co.uk', taxId: 'GB284619735', holder: 'Kestrel Packaging Ltd', account: '', bankCode: 'GB29 NWBK 6016 1331 9268 19' },
    docs: { tax: 'kestrel-tax.pdf', bank: 'kestrel-bank.pdf', incorporation: 'kestrel-inc.pdf' },
  },
];

export async function loadSampleFiles(sample) {
  const entries = await Promise.all(
    Object.entries(sample.docs).map(async ([slot, file]) => {
      const blob = await (await fetch(`/samples/${file}`)).blob();
      return [slot, new File([blob], file, { type: 'application/pdf' })];
    })
  );
  return Object.fromEntries(entries);
}
