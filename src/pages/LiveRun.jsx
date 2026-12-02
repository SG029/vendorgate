import Icon from '../components/Icon.jsx';
import { useStore } from '../store.js';
import { COUNTRIES } from '../engine/validators.js';
import { DOC_SLOTS } from '../engine/documents.js';
import { go } from '../router.js';

const STATUS_TEXT = { passed: 'Passed', warning: 'Needs attention', failed: 'Failed', running: 'Running', queued: 'Queued' };
const STATUS_ICON = { passed: 'check', warning: 'alert', failed: 'x', running: 'loader', queued: 'clock' };
export const fmtMs = (ms) => (ms == null ? '—' : ms < 1000 ? `${Math.round(ms)}ms` : `${(ms / 1000).toFixed(1)}s`);
export const riskBand = (r) => (r >= 60 ? 'High' : r >= 30 ? 'Medium' : 'Low');

export default function LiveRun({ id }) {
  const { runs } = useStore();
  const run = runs.find((r) => r.id === id);

  if (!run) return (
    <div className="glass empty" style={{ maxWidth: 560, margin: '60px auto' }}>
      <p>No verification run yet.</p>
      <button className="btn btn-primary" onClick={() => go('new')}>Start a new check</button>
    </div>
  );

  const v = run.vendor;
  const c = COUNTRIES[v.country] || {};
  const done = run.status === 'done';
  const elapsed = run.stages.reduce((s, x) => s + (x.ms || 0), 0);
  const stepClass = (s) => ({ passed: 'done', warning: 'done warn', failed: 'done fail', running: 'running', queued: '' }[s.status]);

  return (
    <>
      <div className="page-head">
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            Live Verification Run {done ? <span className={`pill ${run.decision}`}>{run.decision}</span> : <span className="pill Running">In Progress</span>}
          </h1>
          <p className="sub">Run ID <b className="mono">{run.id}</b> · Automated screening for <b>{v.legalName}</b></p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span className="sub">Processing time: <b className="mono">{fmtMs(elapsed)}</b></span>
          {done && <button className="btn btn-primary" onClick={() => go(`result/${run.id}`)}>See decision <Icon name="arrow" /></button>}
        </div>
      </div>

      <div className="dark-glass stepper">
        {run.stages.map((s, i) => (
          <div key={s.key} className={`step ${stepClass(s)}`}>
            <div className="step-row">
              <div className="step-dot">{s.status === 'queued' || s.status === 'running' ? i + 1 : <Icon name={s.status === 'failed' ? 'x' : s.status === 'warning' ? 'alert' : 'check'} size={13} />}</div>
              {i < run.stages.length - 1 && <div className="step-line" />}
            </div>
            <div className="step-label">{s.name}<small>{s.status === 'running' ? 'Running…' : s.status === 'queued' ? 'Pending' : fmtMs(s.ms)}</small></div>
          </div>
        ))}
      </div>

      <div className="run-grid">
        <div>
          {run.stages.map((s, i) => {
            const flags = run.flags.filter((f) => f.stage === s.key);
            return (
              <div key={s.key} className={`glass stage-card ${s.status}`}>
                <div className="stage-head">
                  <div className={`stage-icon si-${s.status}`}><Icon name={STATUS_ICON[s.status]} className={s.status === 'running' ? 'spin' : ''} /></div>
                  <div><h4>{i + 1}. {s.name}</h4><small>{STATUS_TEXT[s.status]}</small></div>
                  <span className="time">{fmtMs(s.ms)}</span>
                </div>
                {s.lines.length > 0 && <ul className="stage-lines">{s.lines.map((l, j) => <li key={j}>{l}</li>)}</ul>}
                {s.status === 'queued' && <ul className="stage-lines"><li>Waiting for earlier stages to finish.</li></ul>}
                {flags.length > 0 && (
                  <div className="stage-flags">
                    {flags.map((f, j) => (
                      <div key={j} className="mini-flag"><b><span className={`sev ${f.severity}`} />{f.title}</b> — {f.detail}</div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div>
          <div className="glass side-card">
            <div className="eyebrow">Vendor summary</div>
            <h2>{v.legalName}</h2>
            <p className="sub">{c.name}</p>
            <dl className="kv">
              <dt>{c.taxLabel}</dt><dd className="mono">{v.taxId || '—'}</dd>
              <dt>Bank holder</dt><dd>{v.holder || '—'}</dd>
              <dt>{c.bankLabel}</dt><dd className="mono">{v.bankCode || '—'}{v.account ? ` · ••${v.account.slice(-4)}` : ''}</dd>
              <dt>Contact</dt><dd>{v.email || '—'}</dd>
              <dt>Documents</dt><dd>{DOC_SLOTS.filter((s) => run.documents[s.key]).length} / {DOC_SLOTS.length} attached</dd>
            </dl>
          </div>
          <div className="glass side-card">
            <div className="eyebrow" style={{ display: 'flex', justifyContent: 'space-between' }}>Live risk meter <span className={`pill ${run.risk >= 60 ? 'Rejected' : run.risk >= 30 ? 'Pending' : 'Approved'}`}>{riskBand(run.risk)} risk</span></div>
            <div className="kpi-num" style={{ fontSize: 26 }}>{run.risk} <span style={{ fontSize: 15, color: 'var(--muted)' }}>/ 100</span></div>
            <div className="meter"><div style={{ width: `${run.risk}%` }} /></div>
            <div className="meter-labels"><span>Low</span><span>Medium</span><span>High</span></div>
            <p className="sub" style={{ marginTop: 12, fontSize: 12 }}>
              {done ? `Final score from ${run.flags.length} signal(s).` : `Provisional — updates as each stage raises signals.`}
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
