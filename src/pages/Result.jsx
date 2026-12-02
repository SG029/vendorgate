import { useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { useStore } from '../store.js';
import { go } from '../router.js';
import { fmtMs, riskBand } from './LiveRun.jsx';

const SEV_ORDER = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };

export default function Result({ id }) {
  const { runs } = useStore();
  const run = runs.find((r) => r.id === id);
  const [editing, setEditing] = useState(false);
  const [body, setBody] = useState('');
  const [sent, setSent] = useState(false);
  const [showAudit, setShowAudit] = useState(false);

  useEffect(() => { if (run?.email) setBody(run.email.body); }, [run?.email?.body]);

  if (!run) return <div className="glass empty">Run not found. <button className="link" onClick={() => go('dashboard')}>Back to dashboard</button></div>;
  if (run.status !== 'done') return <div className="glass empty">This run is still in progress. <button className="link" onClick={() => go(`run/${run.id}`)}>Watch it live</button></div>;

  const flags = [...run.flags].sort((a, b) => SEV_ORDER[a.severity] - SEV_ORDER[b.severity]);
  const e = run.email;
  const mailto = `mailto:${e.to}?subject=${encodeURIComponent(e.subject)}&body=${encodeURIComponent(body)}`;

  return (
    <>
      <div className="dark-glass result-hero">
        <div>
          <h1>{run.vendor.legalName} <span className={`pill big ${run.decision}`}>{run.decision}</span></h1>
          <p>{run.summary}</p>
        </div>
        <div className="hero-score">
          <div className="eyebrow" style={{ color: 'rgba(245,240,230,.55)' }}>Risk score</div>
          <div className="num">{run.risk} <span>/ 100</span></div>
          <small>{riskBand(run.risk)} risk · {run.flags.length} flag{run.flags.length === 1 ? '' : 's'}</small>
        </div>
      </div>

      <div className="two-col">
        <div className="glass panel">
          <div className="panel-head"><h2>Flags found</h2><small>{flags.length} item{flags.length === 1 ? '' : 's'}</small></div>
          {flags.length === 0 && <div className="empty-ok"><Icon name="check" size={22} style={{ color: 'var(--sage)' }} /><br />No issues — every check passed.</div>}
          {flags.map((f, i) => (
            <div key={i} className="flag-item">
              <b><span className={`sev ${f.severity}`} />{f.title}</b>
              <p>{f.detail}</p>
            </div>
          ))}
        </div>

        <div className="glass panel">
          <div className="panel-head">
            <h2>Message to vendor</h2>
            <small style={{ display: 'flex', alignItems: 'center', gap: 6 }}>{e.source === 'ai' ? <><Icon name="sparkle" size={13} /> AI-drafted</> : 'Rule-based draft'}</small>
          </div>
          <div className="mail-meta">
            <span>To</span><b style={{ fontWeight: 600 }}>{e.to || '(no email provided)'}</b>
            <span>Subject</span><b style={{ fontWeight: 600 }}>{e.subject}</b>
          </div>
          {editing
            ? <textarea className="mail-body" rows={12} value={body} onChange={(ev) => setBody(ev.target.value)} />
            : <div className="mail-body">{body}</div>}
          <div className="mail-actions">
            <button className="btn btn-ghost" onClick={() => setEditing(!editing)}><Icon name="edit" />{editing ? 'Done' : 'Edit'}</button>
            <a className="btn btn-primary" href={mailto} onClick={() => setSent(true)} style={{ textDecoration: 'none' }}><Icon name="send" />{sent ? 'Opened in mail app' : 'Send to vendor'}</a>
          </div>
        </div>
      </div>

      <div className="center" style={{ marginTop: 24 }}>
        <button className="link" onClick={() => setShowAudit(!showAudit)}>{showAudit ? 'Hide' : 'View'} full audit trail <Icon name="external" size={12} /></button>
      </div>

      {showAudit && (
        <div className="glass audit">
          <div className="panel-head"><h2>Audit trail · <span className="mono">{run.id}</span></h2><small>{new Date(run.createdAt).toLocaleString()}</small></div>
          {run.stages.map((s) => (
            <div key={s.key} className="audit-row">
              <b>{s.name}</b>
              <ul>{s.lines.map((l, i) => <li key={i}>{l}</li>)}{run.flags.filter((f) => f.stage === s.key).map((f, i) => <li key={`f${i}`}><b>Flag ({f.severity}, {f.outcome}):</b> {f.title}</li>)}</ul>
              <span className="mono" style={{ textAlign: 'right', color: 'var(--muted)' }}>{fmtMs(s.ms)}</span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
