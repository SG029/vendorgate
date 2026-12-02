import { useState } from 'react';
import Icon from '../components/Icon.jsx';
import { useStore } from '../store.js';
import { COUNTRIES } from '../engine/validators.js';
import { go } from '../router.js';
import { fmtMs } from './LiveRun.jsx';

const COLORS = { Approved: '#5b8c5a', Pending: '#c9a227', Rejected: '#a63d40' };

function Sparkline({ values }) {
  const max = Math.max(1, ...values);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 70},${22 - (v / max) * 18}`).join(' ');
  return <svg width="70" height="24"><polyline points={pts} fill="none" stroke="#d9663a" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

function Donut({ counts, total }) {
  const r = 46, C = 2 * Math.PI * r;
  let offset = 0;
  return (
    <svg width="130" height="130" viewBox="0 0 130 130">
      <circle cx="65" cy="65" r={r} fill="none" stroke="#e7e0d3" strokeWidth="14" />
      {total > 0 && Object.entries(counts).map(([k, n]) => {
        const len = (n / total) * C;
        const el = <circle key={k} cx="65" cy="65" r={r} fill="none" stroke={COLORS[k]} strokeWidth="14" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-offset} transform="rotate(-90 65 65)" />;
        offset += len;
        return el;
      })}
      <text x="65" y="63" textAnchor="middle" fontSize="20" fontWeight="800" fill="#1c1917">{total}</text>
      <text x="65" y="80" textAnchor="middle" fontSize="11" fill="#78716c">Total</text>
    </svg>
  );
}

const fmtWhen = (iso) => {
  const d = new Date(iso), now = new Date();
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === now.toDateString()) return `Today, ${time}`;
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return `Yesterday, ${time}`;
  return d.toLocaleDateString([], { month: 'short', day: '2-digit' });
};

export default function Dashboard({ query, setQuery }) {
  const { runs: all } = useStore();
  const runs = all.filter((r) => r.status === 'done');
  const [filter, setFilter] = useState('All');

  const counts = { Approved: 0, Pending: 0, Rejected: 0 };
  runs.forEach((r) => counts[r.decision]++);
  const total = runs.length;

  // Last 7 days, per decision, for sparklines.
  const days = [...Array(7)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - (6 - i)); return d.toDateString(); });
  const series = (pred) => days.map((day) => runs.filter((r) => new Date(r.createdAt).toDateString() === day && pred(r)).length);

  const issues = {};
  runs.filter((r) => r.decision !== 'Approved').forEach((r) =>
    r.flags.filter((f) => f.outcome !== 'info').forEach((f) => { issues[f.title] = issues[f.title] || { n: 0, sev: f.severity }; issues[f.title].n++; }));
  const topIssues = Object.entries(issues).sort((a, b) => b[1].n - a[1].n).slice(0, 5);

  const q = query.trim().toLowerCase();
  const rows = all.filter((r) => (filter === 'All' || r.decision === filter) &&
    (!q || [r.vendor.legalName, r.vendor.taxId, r.id].some((x) => String(x || '').toLowerCase().includes(q))));

  const kpis = [
    { label: 'Total checks', value: total, extra: `${series(() => true).reduce((a, b) => a + b, 0)} this week`, s: series(() => true) },
    ...['Approved', 'Pending', 'Rejected'].map((k) => ({ label: k, value: counts[k], extra: total ? `${Math.round((counts[k] / total) * 100)}%` : '—', s: series((r) => r.decision === k) })),
  ];

  return (
    <>
      <div className="page-head">
        <div><h1>Verification Dashboard</h1><p className="sub">History, status and outputs of every vendor onboarding check.</p></div>
        <button className="btn btn-primary" onClick={() => go('new')}><Icon name="plus" /> New check</button>
      </div>

      <div className="kpis">
        {kpis.map((k) => (
          <div key={k.label} className="glass kpi">
            <div className="kpi-top"><span>{k.label}</span><span>{k.extra}</span></div>
            <div className="kpi-bottom"><div className="kpi-num">{k.value.toLocaleString()}</div><Sparkline values={k.s} /></div>
          </div>
        ))}
      </div>

      <div className="dash-grid">
        <div className="glass table-card">
          <h2>Recent verification runs</h2>
          <div className="table-tools">
            <div className="chips">{['All', 'Approved', 'Pending', 'Rejected'].map((f) => <button key={f} className={`chip ${filter === f ? 'active' : ''}`} onClick={() => setFilter(f)}>{f}</button>)}</div>
            <label className="mini-search"><Icon name="search" size={14} /><input placeholder="Filter vendor…" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
          </div>
          {rows.length === 0 ? (
            <div className="empty">{all.length === 0 ? 'No runs yet — start a new check to see it here.' : 'No runs match this filter.'}</div>
          ) : (
            <table>
              <thead><tr><th>Vendor</th><th>Country</th><th>Submitted</th><th>Status</th><th className="num">Flags</th><th className="num">Risk</th><th className="num">Duration</th><th></th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} onClick={() => go(r.status === 'done' ? `result/${r.id}` : `run/${r.id}`)}>
                    <td><b>{r.vendor.legalName}</b><div className="mono" style={{ color: 'var(--muted)', fontSize: 11 }}>{r.id}</div></td>
                    <td>{COUNTRIES[r.vendor.country]?.name}</td>
                    <td>{fmtWhen(r.createdAt)}</td>
                    <td>{r.status === 'done' ? <span className={`pill ${r.decision}`}>{r.decision}</span> : <span className="pill Running">Running</span>}</td>
                    <td className="num">{r.flags.length}</td>
                    <td className="num">{r.risk}</td>
                    <td className="num">{fmtMs(r.totalMs)}</td>
                    <td><button className="link">View</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div>
          <div className="glass panel" style={{ marginBottom: 16 }}>
            <h2 style={{ fontSize: 16 }}>Status split</h2>
            <p className="sub" style={{ fontSize: 12, marginBottom: 14 }}>Distribution across {total} completed run{total === 1 ? '' : 's'}</p>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <Donut counts={counts} total={total} />
              <div className="legend" style={{ flex: 1 }}>
                {Object.keys(counts).map((k) => <div key={k}><span className="dot" style={{ background: COLORS[k] }} />{k}<b>{total ? Math.round((counts[k] / total) * 100) : 0}%</b></div>)}
              </div>
            </div>
          </div>
          <div className="glass panel">
            <h2 style={{ fontSize: 16 }}>Most common issues</h2>
            <p className="sub" style={{ fontSize: 12, marginBottom: 8 }}>Top flags across pending & rejected runs</p>
            {topIssues.length === 0 ? <div className="empty" style={{ padding: 20 }}>No issues yet.</div> :
              topIssues.map(([title, x]) => <div key={title} className="issue-row"><span className={`sev ${x.sev}`} />{title}<b>{x.n}</b></div>)}
          </div>
        </div>
      </div>
    </>
  );
}
