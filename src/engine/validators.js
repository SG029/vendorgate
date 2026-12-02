// Real format + checksum validators per country.

const GST_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export const COUNTRIES = {
  IN: { name: 'India', taxLabel: 'GSTIN', taxHint: '15 characters, e.g. 27AABCA8921F1ZT', bankLabel: 'IFSC', bankHint: 'e.g. HDFC0001248' },
  DE: { name: 'Germany', taxLabel: 'VAT ID', taxHint: 'DE followed by 9 digits, e.g. DE298451039', bankLabel: 'IBAN', bankHint: 'DE + 20 characters' },
  GB: { name: 'United Kingdom', taxLabel: 'VAT number', taxHint: 'GB followed by 9 digits, e.g. GB284619735', bankLabel: 'IBAN', bankHint: 'GB + 20 characters' },
  US: { name: 'United States', taxLabel: 'EIN', taxHint: 'NN-NNNNNNN, e.g. 84-3917265', bankLabel: 'Routing number', bankHint: '9-digit ABA routing number' },
};

const INDIAN_STATES = {
  '01': 'Jammu & Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh', '05': 'Uttarakhand',
  '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh', '10': 'Bihar', '19': 'West Bengal',
  '20': 'Jharkhand', '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh', '24': 'Gujarat',
  '27': 'Maharashtra', '29': 'Karnataka', '30': 'Goa', '32': 'Kerala', '33': 'Tamil Nadu', '36': 'Telangana', '37': 'Andhra Pradesh',
};

export const clean = (s = '') => String(s).toUpperCase().replace(/[\s-]/g, '');

function gstinChecksum(first14) {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const v = GST_CHARS.indexOf(first14[i]) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(v / 36) + (v % 36);
  }
  return GST_CHARS[(36 - (sum % 36)) % 36];
}

// Returns { ok, detail }
export function validateTaxId(country, raw) {
  const v = clean(raw);
  switch (country) {
    case 'IN': {
      if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v))
        return { ok: false, detail: `"${raw}" is not a valid GSTIN pattern (2-digit state + 10-char PAN + entity + Z + check digit).` };
      const state = INDIAN_STATES[v.slice(0, 2)];
      if (!state) return { ok: false, detail: `GSTIN state code ${v.slice(0, 2)} is not a recognised Indian state code.` };
      const expected = gstinChecksum(v.slice(0, 14));
      if (expected !== v[14])
        return { ok: false, detail: `GSTIN check digit is "${v[14]}" but should be "${expected}" — likely a typo or fabricated ID.` };
      return { ok: true, detail: `GSTIN ${v} passed state-code (${v.slice(0, 2)} ${state}) and checksum validation. Embedded PAN ${v.slice(2, 12)}.` };
    }
    case 'DE':
      return /^DE\d{9}$/.test(v)
        ? { ok: true, detail: `German VAT ID ${v} matches the DE + 9 digit format.` }
        : { ok: false, detail: `"${raw}" doesn't match the German VAT format (DE followed by 9 digits).` };
    case 'GB':
      return /^GB(\d{9}|\d{12})$/.test(v)
        ? { ok: true, detail: `UK VAT number ${v} matches the GB + 9 digit format.` }
        : { ok: false, detail: `"${raw}" doesn't match the UK VAT format (GB followed by 9 digits).` };
    case 'US':
      return /^\d{2}-?\d{7}$/.test(String(raw).trim()) && !String(raw).startsWith('00')
        ? { ok: true, detail: `EIN ${raw} matches the NN-NNNNNNN format.` }
        : { ok: false, detail: `"${raw}" isn't a valid EIN (format NN-NNNNNNN).` };
    default:
      return { ok: false, detail: 'Unsupported country.' };
  }
}

function ibanValid(iban) {
  const r = iban.slice(4) + iban.slice(0, 4);
  let rem = 0;
  for (const ch of r) {
    const n = /[A-Z]/.test(ch) ? String(ch.charCodeAt(0) - 55) : ch;
    for (const d of n) rem = (rem * 10 + Number(d)) % 97;
  }
  return rem === 1;
}

function abaValid(r) {
  const d = r.split('').map(Number);
  return (3 * (d[0] + d[3] + d[6]) + 7 * (d[1] + d[4] + d[7]) + (d[2] + d[5] + d[8])) % 10 === 0;
}

const IBAN_LEN = { DE: 22, GB: 22 };

export function validateBank(country, bankCode, account) {
  const code = clean(bankCode);
  const acct = clean(account);
  const issues = [];
  const notes = [];
  if (country === 'IN') {
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(code)) issues.push(`IFSC "${bankCode}" is invalid (4 letters + 0 + 6 characters).`);
    else notes.push(`IFSC ${code} is well-formed (bank ${code.slice(0, 4)}, branch ${code.slice(5)}).`);
    if (!/^\d{9,18}$/.test(acct)) issues.push(`Account number should be 9–18 digits.`);
  } else if (country === 'US') {
    if (!/^\d{9}$/.test(code) || !abaValid(code)) issues.push(`Routing number "${bankCode}" fails the ABA checksum.`);
    else notes.push(`Routing number ${code} passed the ABA checksum.`);
    if (!/^\d{4,17}$/.test(acct)) issues.push(`US account number should be 4–17 digits.`);
  } else {
    if (!code.startsWith(country)) issues.push(`IBAN starts with "${code.slice(0, 2)}" but vendor country is ${country}.`);
    else if (code.length !== IBAN_LEN[country]) issues.push(`${country} IBAN must be ${IBAN_LEN[country]} characters (got ${code.length}).`);
    else if (!ibanValid(code)) issues.push(`IBAN fails the mod-97 checksum — at least one character is wrong.`);
    else notes.push(`IBAN ${code.slice(0, 4)}…${code.slice(-4)} passed the mod-97 checksum.`);
  }
  return { ok: issues.length === 0, issues, notes };
}

// The identifier we use to detect re-used bank accounts across vendors.
export function bankFingerprint(country, bankCode, account) {
  return country === 'IN' || country === 'US' ? `${clean(bankCode)}:${clean(account)}` : clean(bankCode);
}

const FREE_MAIL = ['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'proton.me', 'icloud.com', 'rediffmail.com'];
export function validateEmail(email) {
  const ok = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email || '');
  const domain = ok ? email.split('@')[1].toLowerCase() : '';
  return { ok, freeMail: FREE_MAIL.includes(domain), domain };
}
