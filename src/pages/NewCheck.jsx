import { useRef, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { COUNTRIES } from '../engine/validators.js';
import { DOC_SLOTS } from '../engine/documents.js';
import { createRun, runVerification } from '../engine/engine.js';
import { SAMPLES, loadSampleFiles } from '../samples.js';
import { go } from '../router.js';

const EMPTY = { legalName: '', country: 'IN', address: '', email: '', taxId: '', holder: '', account: '', bankCode: '' };

export default function NewCheck() {
  const [v, setV] = useState(EMPTY);
  const [files, setFiles] = useState({});
  const [loading, setLoading] = useState(null);
  const [drag, setDrag] = useState(false);
  const inputs = useRef({});
  const c = COUNTRIES[v.country];
  const ibanCountry = v.country === 'DE' || v.country === 'GB';

  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });

  async function loadSample(s) {
    setLoading(s.label);
    setV(s.vendor);
    setFiles(await loadSampleFiles(s));
    setLoading(null);
  }

  function onDrop(e) {
    e.preventDefault();
    setDrag(false);
    // Fill empty slots in order with the dropped files.
    const dropped = [...e.dataTransfer.files];
    const next = { ...files };
    for (const slot of DOC_SLOTS) if (!next[slot.key] && dropped.length) next[slot.key] = dropped.shift();
    setFiles(next);
  }

  function run() {
    const r = createRun({ ...v }, files);
    runVerification(r, files); // runs in the background; the Live Run page subscribes to the store
    go(`run/${r.id}`);
  }

  return (
    <>
      <div className="samples">
        <span>Load sample:</span>
        {SAMPLES.map((s) => (
          <button key={s.label} className="chip" onClick={() => loadSample(s)} disabled={!!loading}>
            {loading === s.label ? 'Loading…' : s.label}
          </button>
        ))}
        <button className="chip" onClick={() => { setV(EMPTY); setFiles({}); }}>Clear</button>
      </div>

      <div className="glass form-card">
        <h1>New Vendor Submission</h1>
        <p className="sub">Submit vendor entity, tax, banking, and supporting records for automated verification.</p>

        <section className="form-section">
          <h3><Icon name="building" /> Company</h3>
          <div className="grid2">
            <div className="field"><label>Legal name</label><input value={v.legalName} onChange={set('legalName')} placeholder="e.g. Nordik Precision GmbH" /></div>
            <div className="field"><label>Country</label>
              <select value={v.country} onChange={set('country')}>
                {Object.entries(COUNTRIES).map(([k, x]) => <option key={k} value={k}>{x.name}</option>)}
              </select>
            </div>
          </div>
          <div className="field"><label>Registered address</label><input value={v.address} onChange={set('address')} placeholder="Street, postal code, city" /></div>
          <div className="field"><label>Contact email</label><input value={v.email} onChange={set('email')} placeholder="compliance@vendor.com" /></div>
        </section>

        <section className="form-section">
          <h3><Icon name="receipt" /> Tax</h3>
          <div className="field"><label>{c.taxLabel}</label><input className="mono" value={v.taxId} onChange={set('taxId')} placeholder={c.taxHint.split('e.g. ')[1] || ''} /><small>{c.name} format: {c.taxHint}</small></div>
        </section>

        <section className="form-section">
          <h3><Icon name="bank" /> Bank</h3>
          <div className="field"><label>Account holder name</label><input value={v.holder} onChange={set('holder')} placeholder="Must match registered legal entity name" /></div>
          <div className="grid2">
            {!ibanCountry && <div className="field"><label>Account number</label><input className="mono" value={v.account} onChange={set('account')} placeholder="0048192044" /></div>}
            <div className="field" style={ibanCountry ? { gridColumn: '1 / -1' } : {}}><label>{c.bankLabel}</label><input className="mono" value={v.bankCode} onChange={set('bankCode')} placeholder={c.bankHint} /></div>
          </div>
        </section>

        <section className="form-section">
          <h3 style={{ justifyContent: 'space-between' }}><span style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Icon name="folder" /> Documents</span><small style={{ color: 'var(--muted)', fontWeight: 500, fontSize: 12 }}>PDF or PNG, up to 10 MB each</small></h3>
          <div className={`dropzone ${drag ? 'drag' : ''}`} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={onDrop}>
            <div className="dz-head"><div className="dz-icon"><Icon name="upload" /></div><div><b>Drop verification documents here</b><small>Or click any slot below to attach a file</small></div></div>
            {DOC_SLOTS.map((s) => (
              <div key={s.key} className="slot" onClick={() => inputs.current[s.key].click()}>
                <Icon name="file" />
                <div className="meta"><b>{s.label}</b><small>{files[s.key] ? files[s.key].name : `Click or drop ${s.hint.toLowerCase()}`}</small></div>
                <span className={`tag ${files[s.key] ? 'ok' : ''}`}>{files[s.key] ? 'Attached' : 'Awaiting file'}</span>
                <input type="file" hidden accept=".pdf,.png,.jpg,.jpeg" ref={(el) => (inputs.current[s.key] = el)} onChange={(e) => e.target.files[0] && setFiles({ ...files, [s.key]: e.target.files[0] })} />
              </div>
            ))}
          </div>
        </section>

        <div className="form-foot">
          <p>Automated checks verify tax ID format, bank details, document type and content, name consistency, and duplicates against the vendor master.</p>
          <button className="btn btn-primary" onClick={run} disabled={!!loading || !v.legalName}>Run Verification <Icon name="arrow" /></button>
        </div>
      </div>
    </>
  );
}
