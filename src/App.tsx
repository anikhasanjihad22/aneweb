import {Suspense, lazy} from 'react';
import {useEffect, useRef} from 'react';
import {HashRouter, Link, Navigate, Outlet, Route, Routes, useLocation, useNavigate} from 'react-router-dom';
import {AuthProvider, useAuth} from './store/auth';
import {ServersProvider, useServers} from './store/servers';
import {usePartyState} from './lib/party';
import {Sidebar} from './components/Parts';
import Login from './pages/Login';
import Home from './pages/Home';
const Search = lazy(() => import('./pages/Search'));
const Library = lazy(() => import('./pages/Library'));
const Settings = lazy(() => import('./pages/Settings'));
const Info = lazy(() => import('./pages/Info'));
const Player = lazy(() => import('./pages/Player'));
const LiveTv = lazy(() => import('./pages/LiveTv'));
const Party = lazy(() => import('./pages/Party'));


/** Guests follow the host: when the room's title changes, open it in the player. Also shows the room pill. */
const PartyBridge = () => {
  const p = usePartyState();
  const {providers} = useServers();
  const nav = useNavigate();
  const loc = useLocation();
  const last = useRef('');
  useEffect(() => { if (!p.code) last.current = ''; }, [p.code]);
  useEffect(() => {
    if (!p.code || p.isHost || !p.content) return;
    const c = p.content.params;
    const item = c.episodeList?.[c.linkIndex];
    if (!item) return;
    const prov = providers.find(x => x.value === c.providerValue);
    if (!prov) return;
    const sig = `${c.providerValue}|${item.link}`;
    if (sig === last.current) return;
    last.current = sig;
    nav('/watch', {replace: loc.pathname === '/watch', state: {
      providerKey: prov.key, link: item.link, type: c.type, title: p.content.title, image: c.poster?.poster, infoLink: c.infoUrl,
      queue: c.episodeList.map(e => ({title: e.title, link: e.link, type: c.type})), index: c.linkIndex, back: '/party',
    }});
  }, [p.code, p.isHost, p.content, providers, nav, loc.pathname]);
  if (!p.code || loc.pathname === '/watch' || loc.pathname === '/party') return null;
  return <Link to="/party" className="party-pill press">● Party {p.code} · {p.members.length}</Link>;
};

const Shell = () => {
  const {session, ready} = useAuth();
  const loc = useLocation();
  if (!ready) return <div className="login"><img src="/logo.png" width={72} height={72} style={{borderRadius: 20}} alt="" /></div>;
  if (!session) return <Login />;
  const watching = loc.pathname === '/watch';
  return (
    <ServersProvider>
      <PartyBridge />
      {watching ? (
        <Outlet />
      ) : (
        <div className="shell">
          <Sidebar />
          <main className="main" key={loc.pathname}><Outlet /></main>
        </div>
      )}
    </ServersProvider>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <Suspense fallback={<div className="center"><div className="spin" /></div>}>
        <Routes>
          <Route element={<Shell />}>
            <Route index element={<Home />} />
            <Route path="search" element={<Search />} />
            <Route path="library" element={<Library />} />
            <Route path="live" element={<LiveTv />} />
            <Route path="settings" element={<Settings />} />
            <Route path="settings/:section" element={<Settings />} />
            <Route path="party" element={<Party />} />
            <Route path="info" element={<Info />} />
            <Route path="watch" element={<Player />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
        </Suspense>
      </HashRouter>
    </AuthProvider>
  );
}
