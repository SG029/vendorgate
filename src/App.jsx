import { useEffect, useState } from 'react';
import Icon from './components/Icon.jsx';
import NewCheck from './pages/NewCheck.jsx';
import LiveRun from './pages/LiveRun.jsx';
import Result from './pages/Result.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Rules from './pages/Rules.jsx';
import { useStore } from './store.js';
import { go } from './router.js';

// Minimal hash router: #/new, #/run/:id, #/result/:id, #/dashboard, #/rules
function useRoute() {
  const parse = () => (window.location.hash.replace(/^#\/?/, '') || 'new').split('/');
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const on = () => { setRoute(parse()); document.querySelector('.main')?.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export default function App() {
  const [page, id] = useRoute();
  const { runs } = useStore();
  const latest = runs[0]?.id;
  const [query, setQuery] = useState('');

  const nav = [
    { key: 'new', label: 'New Check', icon: 'newfile', href: '#/new' },
    { key: 'run', label: 'Live Run', icon: 'pulse', href: latest ? `#/run/${latest}` : '#/run' },
    { key: 'dashboard', label: 'Dashboard', icon: 'grid', href: '#/dashboard' },
    { key: 'rules', label: 'Rules', icon: 'sliders', href: '#/rules' },
  ];
  const active = page === 'result' ? 'run' : page;

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark"><Icon name="shield" /></div>VendorGate</div>
        <nav className="nav">
          {nav.map((n) => (
            <a key={n.key} href={n.href} className={active === n.key ? 'active' : ''}><Icon name={n.icon} />{n.label}</a>
          ))}
        </nav>
        <div className="sidebar-foot"><div>Procurement Ops</div><div>Global Screening · v1.0</div></div>
      </aside>
      <main className="main">
        <div className="orb a" /><div className="orb b" />
        <div className="content">
          <header className="topbar">
            <form className="search" onSubmit={(e) => { e.preventDefault(); go('dashboard'); }}>
              <Icon name="search" />
              <input placeholder="Search vendors, tax IDs, or checks…" value={query} onChange={(e) => { setQuery(e.target.value); if (page !== 'dashboard') go('dashboard'); }} />
            </form>
            <div className="user"><div>Procurement Analyst<small>Demo workspace</small></div><div className="avatar">PA</div></div>
          </header>
          {page === 'new' && <NewCheck />}
          {page === 'run' && <LiveRun id={id || latest} />}
          {page === 'result' && <Result id={id} />}
          {page === 'dashboard' && <Dashboard query={query} setQuery={setQuery} />}
          {page === 'rules' && <Rules />}
        </div>
      </main>
    </div>
  );
}
