// The verification pipeline. Each stage does real work, logs plain-English
// reasoning and raises flags. The decision is derived only from the flags.
import { COUNTRIES, validateTaxId, validateBank, validateEmail, bankFingerprint, clean } from './validators.js';
import { nameSimilarity, pct } from './names.js';
import { DOC_SLOTS, extractText, classify, extractFields, TYPE_LABEL } from './documents.js';
import { store } from '../store.js';

export const STAGES = [
  { key: 'intake', name: 'Intake' },
  { key: 'completeness', name: 'Completeness' },
  { key: 'format', name: 'Format Checks' },
  { key: 'cross', name: 'Cross-checks' },
  { key: 'risk', name: 'Risk Score' },
  { key: 'decision', name: 'Decision' },
];

// Policy — shown on the Rules page too.
export const POLICY = {
  nameMatchPass: 0.9,      // ≥ this: same entity
  nameMatchReview: 0.75,   // between review and pass: ask vendor to confirm
  bankProofMaxDays: 90,
  weights: { info: 0, low: 6, medium: 15, high: 30, critical: 60 },
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PACE_MS = 650; // so a human can follow each stage during the demo

export function newRunId() {
  return `VG-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`;
}

export function createRun(vendor, files) {
  return {
    id: newRunId(),
    createdAt: new Date().toISOString(),
    vendor,
    documents: Object.fromEntries(DOC_SLOTS.map((s) => [s.key, files[s.key] ? { name: files[s.key].name } : null])),
    status: 'running',
    stages: STAGES.map((s) => ({ ...s, status: 'queued', ms: null, lines: [] })),
    flags: [],
    risk: 0,
    decision: null,
    summary: '',
    email: null,
  };
}

export async function runVerification(initialRun, files) {
  let run = initialRun;
  const commit = (patch) => { run = { ...run, ...patch }; store.upsertRun(run); };
  commit({});

  const ctx = { docs: {} };

  for (let i = 0; i < STAGES.length; i++) {
    const stage = STAGES[i];
    const lines = [];
    const flags = [];
    const log = (s) => lines.push(s);
    const flag = (f) => flags.push({ stage: stage.key, ...f });

    commit({ stages: run.stages.map((s, j) => (j === i ? { ...s, status: 'running' } : s)) });
    const start = performance.now();
    try {
      await STAGE_FNS[stage.key]({ run, files, ctx, log, flag, allFlags: [...run.flags, ...flags] });
    } catch (e) {
      log(`Stage error: ${e.message}`);
      flag({ severity: 'medium', outcome: 'pending', title: `${stage.name} could not complete`, detail: e.message });
    }
    const ms = performance.now() - start;
    await sleep(Math.max(0, PACE_MS - ms));

    const worst = flags.reduce((w, f) => (f.outcome === 'reject' ? 'failed' : f.outcome === 'pending' && w !== 'failed' ? 'warning' : w), 'passed');
    const stageStatus = worst === 'passed' && flags.some((f) => f.severity === 'low') ? 'warning' : worst;
    const allFlags = [...run.flags, ...flags];
    commit({
      flags: allFlags,
      risk: scoreRisk(allFlags),
      stages: run.stages.map((s, j) => (j === i ? { ...s, status: stage.key === 'decision' || stage.key === 'risk' ? 'passed' : stageStatus, ms, lines } : s)),
    });
  }

  commit({ status: 'done', totalMs: run.stages.reduce((a, x) => a + (x.ms || 0), 0) });

  // Approved vendors join the vendor master — so a re-submission is caught next time.
  if (run.decision === 'Approved') {
    const v = run.vendor;
    store.addVendor({ id: `V-${Date.now().toString().slice(-4)}`, name: v.legalName, country: v.country, taxId: clean(v.taxId), bankFingerprint: bankFingerprint(v.country, v.bankCode, v.account), onboarded: new Date().toISOString().slice(0, 10) });
  }

  // Ask the AI endpoint to polish the vendor message (falls back silently).
  const ai = await draftWithAI(run);
  if (ai) commit({ email: { ...run.email, ...ai, source: 'ai' } });
  return run;
}

function scoreRisk(flags) {
  const base = 5;
  return Math.min(100, base + flags.reduce((s, f) => s + (POLICY.weights[f.severity] || 0), 0));
}

const daysBetween = (iso) => Math.floor((Date.now() - new Date(iso + 'T00:00:00').getTime()) / 86400000);

const STAGE_FNS = {
  async intake({ run, files, ctx, log }) {
    const v = run.vendor;
    log(`Normalised submission for ${v.legalName || '(no name)'} (${COUNTRIES[v.country]?.name || v.country}).`);
    for (const slot of DOC_SLOTS) {
      const f = files[slot.key];
      if (!f) { log(`${slot.label}: not provided.`); continue; }
      const ex = await extractText(f);
      const cls = ex.kind === 'text' ? classify(ex.text) : { type: 'unknown' };
      const fields = ex.kind === 'text' ? extractFields(ex.text) : {};
      ctx.docs[slot.key] = { ...ex, ...cls, fields, fileName: f.name };
      if (ex.kind === 'text') log(`${slot.label}: read "${f.name}" — ${ex.pages} page(s), ${ex.text.length} characters, looks like a ${TYPE_LABEL[cls.type]}.`);
      else log(`${slot.label}: "${f.name}" has no machine-readable text (${ex.kind === 'image' ? 'image file' : 'scanned PDF'}).`);
    }
  },

  async completeness({ run, ctx, log, flag }) {
    const v = run.vendor;
    const required = [
      ['legalName', 'legal entity name'], ['country', 'country'], ['address', 'registered address'], ['email', 'contact email'],
      ['taxId', COUNTRIES[v.country]?.taxLabel || 'tax ID'], ['holder', 'bank account holder name'], ['account', 'account number'], ['bankCode', COUNTRIES[v.country]?.bankLabel || 'bank code'],
    ];
    const missing = required.filter(([k]) => !String(v[k] || '').trim());
    if (v.country !== 'IN' && v.country !== 'US') {
      // IBAN countries: the IBAN carries the account number.
      const i = missing.findIndex(([k]) => k === 'account');
      if (i >= 0 && v.bankCode) missing.splice(i, 1);
    }
    missing.forEach(([, label]) => flag({ severity: 'medium', outcome: 'pending', title: `Missing ${label}`, detail: `The ${label} field is empty.`, action: `Provide your ${label}.` }));
    const missingDocs = DOC_SLOTS.filter((s) => !ctx.docs[s.key]);
    missingDocs.forEach((s) => flag({ severity: 'medium', outcome: 'pending', title: `Missing ${s.label.toLowerCase()}`, detail: `No file uploaded for ${s.label}.`, action: `Upload your ${s.label.toLowerCase()} (${s.hint.toLowerCase()}).` }));
    log(missing.length ? `${required.length - missing.length} of ${required.length} required fields present.` : `All ${required.length} required fields are present.`);
    log(`${DOC_SLOTS.length - missingDocs.length} of ${DOC_SLOTS.length} required documents attached.`);
  },

  async format({ run, log, flag }) {
    const v = run.vendor;
    if (v.taxId) {
      const t = validateTaxId(v.country, v.taxId);
      log(t.detail);
      if (!t.ok) flag({ severity: 'high', outcome: 'pending', title: `Invalid ${COUNTRIES[v.country]?.taxLabel || 'tax ID'}`, detail: t.detail, action: `Re-check your ${COUNTRIES[v.country]?.taxLabel} — it failed format validation.` });
    }
    if (v.bankCode || v.account) {
      const b = validateBank(v.country, v.bankCode, v.account);
      b.notes.forEach(log);
      b.issues.forEach((d) => { log(d); flag({ severity: 'high', outcome: 'pending', title: 'Invalid bank details', detail: d, action: 'Re-check your bank details — they failed validation.' }); });
    }
    if (v.email) {
      const e = validateEmail(v.email);
      if (!e.ok) flag({ severity: 'medium', outcome: 'pending', title: 'Invalid contact email', detail: `"${v.email}" is not a valid email address.`, action: 'Provide a valid contact email.' });
      else if (e.freeMail) { log(`Contact email uses a free mail provider (${e.domain}).`); flag({ severity: 'low', outcome: 'info', title: 'Free-mail contact address', detail: `${e.domain} is not a company domain — logged as a weak risk signal.` }); }
      else log(`Contact email domain ${e.domain} looks like a company domain.`);
    }
  },

  async cross({ run, ctx, log, flag }) {
    const v = run.vendor;
    const reg = store.get().registry;

    // 1. Bank holder vs legal name
    if (v.holder && v.legalName) {
      const s = nameSimilarity(v.holder, v.legalName);
      if (s.score >= POLICY.nameMatchPass) {
        if (s.raw < 0.99) {
          log(`Bank holder "${v.holder}" matches legal name "${v.legalName}" — ${pct(s.score)} once legal suffixes (Pvt/Private, Ltd/Limited…) are normalised. Treated as the same entity.`);
          flag({ severity: 'low', outcome: 'info', title: 'Minor legal-to-bank name variance', detail: `Bank holder "${v.holder}" vs legal name "${v.legalName}": ${pct(s.score)} match once Pvt/Ltd-style suffixes are normalised. Logged, not blocking.` });
        } else log(`Bank holder name exactly matches the legal name.`);
      } else if (s.score >= POLICY.nameMatchReview) {
        log(`Bank holder "${v.holder}" partly matches "${v.legalName}" (${pct(s.score)}).`);
        flag({ severity: 'medium', outcome: 'pending', title: 'Bank holder name needs confirmation', detail: `"${v.holder}" vs "${v.legalName}" — ${pct(s.score)} similarity, below the ${pct(POLICY.nameMatchPass)} auto-accept threshold.`, action: `Confirm that the bank account held by "${v.holder}" belongs to ${v.legalName}, or provide a letter explaining the trading name.` });
      } else {
        log(`Bank holder "${v.holder}" does NOT match legal name "${v.legalName}" (${pct(s.score)}).`);
        flag({ severity: 'critical', outcome: 'reject', title: 'Bank account held by a different entity', detail: `Payments would go to "${v.holder}", not "${v.legalName}" (${pct(s.score)} similarity). Third-party bank accounts are a common payment-fraud pattern.` });
      }
    }

    // 2. Each document is the right type and readable
    for (const slot of DOC_SLOTS) {
      const d = ctx.docs[slot.key];
      if (!d) continue;
      if (d.kind !== 'text') {
        flag({ severity: 'medium', outcome: 'pending', title: `${slot.label} not machine-readable`, detail: `"${d.fileName}" is ${d.kind === 'image' ? 'an image' : 'a scanned PDF'} with no extractable text, so it can't be verified automatically.`, action: `Re-upload your ${slot.label.toLowerCase()} as a digital (text-based) PDF.` });
        continue;
      }
      if (d.type !== slot.key) {
        flag({ severity: 'high', outcome: 'pending', title: `${slot.label} document mismatch`, detail: `Uploaded file "${d.fileName}" appears to be a ${TYPE_LABEL[d.type]}${d.fields.issueDate ? ` (${d.fields.issueDate})` : ''} rather than a ${TYPE_LABEL[slot.key]}.`, action: `Upload your official ${slot.key === 'tax' ? COUNTRIES[v.country]?.taxLabel + ' registration certificate' : slot.label.toLowerCase()} (the current file is a ${TYPE_LABEL[d.type]}).` });
      } else log(`${slot.label}: document type confirmed.`);
    }

    // 3. Tax certificate content vs form
    const tax = ctx.docs.tax;
    if (tax?.type === 'tax' && v.taxId) {
      const ids = tax.fields.taxIds.map(clean);
      if (ids.includes(clean(v.taxId))) log(`Tax certificate shows the same ${COUNTRIES[v.country]?.taxLabel} as the form (${clean(v.taxId)}).`);
      else if (ids.length) flag({ severity: 'critical', outcome: 'reject', title: 'Tax ID contradicts certificate', detail: `Form says ${clean(v.taxId)} but the certificate shows ${ids.join(', ')}.` });
      if (tax.fields.companyName) {
        const s = nameSimilarity(tax.fields.companyName, v.legalName || '');
        if (s.score < POLICY.nameMatchReview) flag({ severity: 'critical', outcome: 'reject', title: 'Certificate issued to another company', detail: `Tax certificate names "${tax.fields.companyName}", submission is for "${v.legalName}".` });
        else log(`Tax certificate is issued to "${tax.fields.companyName}" (${pct(s.score)} match).`);
      }
    }

    // 4. Bank proof content vs form + freshness
    const bank = ctx.docs.bank;
    if (bank?.type === 'bank') {
      const f = bank.fields;
      if (f.accountHolder && v.holder) {
        const s = nameSimilarity(f.accountHolder, v.holder);
        if (s.score < POLICY.nameMatchReview) flag({ severity: 'high', outcome: 'reject', title: 'Bank letter names a different holder', detail: `Bank letter says "${f.accountHolder}", form says "${v.holder}".` });
        else log(`Bank letter confirms holder "${f.accountHolder}".`);
      }
      const formAcct = v.country === 'IN' || v.country === 'US' ? clean(v.account) : clean(v.bankCode);
      const docAccts = [f.iban, ...(f.accountNumbers || [])].filter(Boolean).map(clean);
      if (docAccts.length && !docAccts.includes(formAcct)) flag({ severity: 'high', outcome: 'reject', title: 'Bank letter shows a different account', detail: `Bank letter account (${docAccts[0].slice(-4).padStart(8, '•')}) doesn't match the account on the form (${formAcct.slice(-4).padStart(8, '•')}).` });
      else if (docAccts.length) log(`Bank letter account number matches the form (••${formAcct.slice(-4)}).`);
      if (f.issueDate) {
        const age = daysBetween(f.issueDate);
        if (age > POLICY.bankProofMaxDays) flag({ severity: 'medium', outcome: 'pending', title: `Bank proof older than ${POLICY.bankProofMaxDays} days`, detail: `Bank letter is dated ${f.issueDate} (${age} days ago). Policy requires a letter or statement issued within ${POLICY.bankProofMaxDays} days.`, action: `Provide a bank confirmation letter or statement header dated within the last ${POLICY.bankProofMaxDays} days showing "${v.holder}".` });
        else log(`Bank letter is ${age} days old — within the ${POLICY.bankProofMaxDays}-day window.`);
      } else flag({ severity: 'low', outcome: 'pending', title: 'Bank proof has no issue date', detail: 'Could not find an issue date on the bank letter.', action: 'Provide a dated bank confirmation letter.' });
    }

    // 5. Vendor master: re-used bank account or tax ID
    const fp = bankFingerprint(v.country, v.bankCode, v.account);
    const bankHit = v.bankCode ? reg.find((r) => r.bankFingerprint === fp) : null;
    const taxHit = v.taxId ? reg.find((r) => clean(r.taxId) === clean(v.taxId)) : null;
    if (bankHit && nameSimilarity(bankHit.name, v.legalName).score < POLICY.nameMatchPass) {
      flag({ severity: 'critical', outcome: 'reject', title: 'Bank account already used by another vendor', detail: `This account is already on file for ${bankHit.name} (${bankHit.id}, onboarded ${bankHit.onboarded}). Two vendors sharing one account is a classic diversion-fraud signal.` });
    } else if (taxHit && nameSimilarity(taxHit.name, v.legalName).score >= POLICY.nameMatchPass) {
      flag({ severity: 'high', outcome: 'reject', title: 'Vendor already onboarded', detail: `${taxHit.name} is already in the vendor master as ${taxHit.id} (since ${taxHit.onboarded}). Duplicate vendor records cause duplicate payments.` });
    } else if (taxHit) {
      flag({ severity: 'critical', outcome: 'reject', title: 'Tax ID registered to another vendor', detail: `${clean(v.taxId)} belongs to ${taxHit.name} (${taxHit.id}).` });
    } else log(`No duplicate bank account or tax ID across ${reg.length} vendors in the vendor master.`);
  },

  async risk({ allFlags, log }) {
    const score = scoreRisk(allFlags);
    const counted = allFlags.filter((f) => f.severity !== 'info');
    log(`Risk ${score}/100 from ${counted.length} weighted signal(s): ${counted.map((f) => `${f.title} (+${POLICY.weights[f.severity]})`).join(', ') || 'none'}.`);
  },

  async decision({ run, allFlags, log }) {
    const rejects = allFlags.filter((f) => f.outcome === 'reject');
    const pendings = allFlags.filter((f) => f.outcome === 'pending');
    const decision = rejects.length ? 'Rejected' : pendings.length ? 'Pending' : 'Approved';
    const summary =
      decision === 'Approved' ? `All checks passed. ${run.vendor.legalName} can be added to the vendor master and paid.`
      : decision === 'Pending' ? `Verification paused: ${pendings.map((f) => f.title.toLowerCase()).join('; ')}.`
      : `Blocked: ${rejects.map((f) => f.title.toLowerCase()).join('; ')}.`;
    log(`Decision: ${decision}. ${rejects.length ? 'Any reject-level signal blocks onboarding.' : pendings.length ? 'Fixable issues → vendor is asked to resubmit.' : 'No blocking signals.'}`);
    run.decision = decision; // read by runVerification
    Object.assign(run, { decision, summary, email: templateEmail(run, decision, allFlags) });
    store.upsertRun({ ...run });
  },
};

export function templateEmail(run, decision, flags) {
  const v = run.vendor;
  const to = v.email || '';
  if (decision === 'Approved') {
    return { to, subject: `Welcome aboard — vendor verification complete (${run.id})`, source: 'template', body:
`Hello ${v.legalName} team,

Good news — your vendor onboarding submission has been verified and approved. You're now set up in our vendor master and can start invoicing us.

Please quote reference ${run.id} on your first invoice.

Thanks,
Procurement Operations` };
  }
  if (decision === 'Pending') {
    const actions = [...new Set(flags.filter((f) => f.outcome === 'pending' && f.action).map((f) => f.action))];
    return { to, subject: `Action required: Complete vendor verification (${run.id})`, source: 'template', body:
`Hello ${v.legalName} team,

We reviewed your vendor onboarding submission and need ${actions.length === 1 ? 'one quick update' : `${actions.length} quick updates`} before we can approve your account:

${actions.map((a) => `• ${a}`).join('\n')}

Please reply with the updated documents or upload them through your onboarding link.

Thanks,
Procurement Operations` };
  }
  // Rejected: don't reveal fraud-detection details to the submitter.
  return { to, subject: `Vendor verification update (${run.id})`, source: 'template', body:
`Hello ${v.legalName} team,

Thank you for your submission. We were unable to complete verification of the details provided, so we can't activate your vendor account at this time.

Please contact your procurement point of contact through the phone number on your existing contract so we can verify the details directly.

Thanks,
Procurement Operations` };
}

async function draftWithAI(run) {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 12000);
    const res = await fetch('/api/draft-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: ctrl.signal,
      body: JSON.stringify({ vendor: run.vendor, decision: run.decision, flags: run.flags, runId: run.id, template: run.email }),
    });
    clearTimeout(t);
    if (!res.ok) return null;
    const data = await res.json();
    return data.subject && data.body ? { subject: data.subject, body: data.body } : null;
  } catch {
    return null;
  }
}
