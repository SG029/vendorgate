import { useStore, store } from '../store.js';
import { POLICY } from '../engine/engine.js';

const RULES = [
  ['Completeness', 'All 8 required fields and 3 documents are present', 'Pending'],
  ['Format', 'GSTIN state code + checksum · VAT / EIN pattern by country', 'Pending'],
  ['Format', 'IBAN mod-97 checksum · IFSC pattern · US ABA routing checksum', 'Pending'],
  ['Format', 'Free-mail contact address (gmail, yahoo…) is logged as a weak signal', 'Note'],
  ['Cross-check', `Bank holder vs legal name ≥ ${POLICY.nameMatchPass * 100}% similar (after normalising Pvt/Ltd/Inc)`, 'Pass'],
  ['Cross-check', `Bank holder ${POLICY.nameMatchReview * 100}–${POLICY.nameMatchPass * 100}% similar → vendor must confirm`, 'Pending'],
  ['Cross-check', `Bank holder < ${POLICY.nameMatchReview * 100}% similar → third-party account`, 'Reject'],
  ['Cross-check', 'Each upload is the right document type (read from the PDF text)', 'Pending'],
  ['Cross-check', 'Scanned / image documents with no readable text', 'Pending'],
  ['Cross-check', 'Tax ID or company on certificate contradicts the form', 'Reject'],
  ['Cross-check', 'Bank letter holder / account number contradicts the form', 'Reject'],
  ['Cross-check', `Bank proof older than ${POLICY.bankProofMaxDays} days`, 'Pending'],
  ['Cross-check', 'Bank account already on file for a different vendor', 'Reject'],
  ['Cross-check', 'Same vendor already in the vendor master (duplicate record)', 'Reject'],
  ['Decision', 'Any Reject signal → Rejected · else any Pending signal → Pending · else Approved', '—'],
];
const TONE = { Pending: 'Pending', Reject: 'Rejected', Pass: 'Approved' };

export default function Rules() {
  const { registry } = useStore();
  return (
    <>
      <div className="page-head">
        <div><h1>Rules & policy</h1><p className="sub">The checks every submission goes through, and the vendor master used for duplicate detection.</p></div>
        <button className="btn btn-ghost" onClick={() => { if (confirm('Clear run history and reset the vendor master to its seed data?')) store.reset(); }}>Reset demo data</button>
      </div>
      <div className="glass panel" style={{ marginBottom: 20 }}>
        <div className="panel-head"><h2>Verification rules</h2><small>Risk weights: low +{POLICY.weights.low} · medium +{POLICY.weights.medium} · high +{POLICY.weights.high} · critical +{POLICY.weights.critical}</small></div>
        <div className="rules-list">
          {RULES.map(([stage, rule, out], i) => (
            <div key={i} className="rule"><span className="stage">{stage}</span><span>{rule}</span><span>{TONE[out] ? <span className={`pill ${TONE[out]}`}>{out}</span> : <span className="sub">{out}</span>}</span></div>
          ))}
        </div>
      </div>
      <div className="glass panel">
        <div className="panel-head"><h2>Vendor master</h2><small>{registry.length} vendors · approved vendors are added automatically</small></div>
        <table>
          <thead><tr><th>ID</th><th>Vendor</th><th>Country</th><th>Tax ID</th><th>Bank account</th><th>Onboarded</th></tr></thead>
          <tbody>{registry.map((r) => (
            <tr key={r.id} style={{ cursor: 'default' }}><td className="mono">{r.id}</td><td><b>{r.name}</b></td><td>{r.country}</td><td className="mono">{r.taxId}</td><td className="mono">••{r.bankFingerprint.slice(-4)}</td><td>{r.onboarded}</td></tr>
          ))}</tbody>
        </table>
      </div>
    </>
  );
}
