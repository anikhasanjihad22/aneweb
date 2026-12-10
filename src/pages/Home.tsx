import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {useServers} from '../store/servers';
import {providerApi} from '../provider/manager';
import type {Catalog, Post} from '../provider/types';
import {Message, PosterRow, ServerRow, useNearScreen} from '../components/Parts';
import {IconPlay, IconSearch} from '../components/Icons';
import {load} from '../lib/storage';
import {useSettings} from '../lib/settings';
import {imgUrl} from '../lib/http';
import {supabase} from '../lib/supabase';
import type {Info, Provider} from '../provider/types';
import MoodReel from '../components/MoodReel';

type Rows = Record<string, Post[] | 'error'>;

/** A catalog row that downloads its posters only when it is about to be scrolled into view (saves mobile data). */
const LazyRow = ({provider, cat, onOpen, onLoaded}: {provider: NonNullable<ReturnType<typeof useServers>['active']>; cat: Catalog; onOpen: (p: Post) => void; onLoaded?: (title: string, posts: Post[]) => void}) => {
  const [ref, near] = useNearScreen();
  const [posts, setPosts] = useState<Post[] | 'error' | null>(null);
  useEffect(() => {
    if (!near) return;
    let dead = false;
    providerApi.posts(provider, cat.filter, 1).then(p => { if (!dead) { setPosts(p); onLoaded?.(cat.title, p); } }).catch(() => !dead && setPosts('error'));
    return () => { dead = true; };
  }, [near, provider, cat.filter]); // eslint-disable-line react-hooks/exhaustive-deps
  if (posts === 'error' || (Array.isArray(posts) && posts.length === 0)) return null;
  return <div ref={ref}><PosterRow title={cat.title} posts={posts} onOpen={onOpen} /></div>;
};


/**
 * Auto-sliding top banner. Data-friendly by design:
 *  - it only reuses posters of the first row (the same image URLs the row already shows, so the browser cache serves them),
 *  - the next picture is fetched only right before it is shown, and at most 2 pictures are in the page at once,
 *  - it pauses when the tab/app is hidden, when the banner is scrolled out of view, with Data Saver on and with reduced motion.
 */
const SLIDE_MS = 5500;
const metaCache = new Map<string, string[]>();
const HeroSlider = ({slides, serverName, provider, onOpen}: {slides: Post[]; serverName?: string; provider?: Provider; onOpen: (p: Post) => void}) => {
  const [idx, setIdx] = useState(0);
  const [prev, setPrev] = useState<number | null>(null);
  const [inView, setInView] = useState(true);
  const [pageOn, setPageOn] = useState(() => !document.hidden);
  const idxRef = useRef(0);
  const loaded = useRef(new Set<number>([0]));
  const box = useRef<HTMLElement>(null);
  const touchX = useRef<number | null>(null);
  const n = slides.length;
  const list = useRef(slides);
  list.current = slides;

  const go = useCallback((to: number) => {
    if (n < 2) return;
    const t = ((to % n) + n) % n;
    if (t === idxRef.current) return;
    const show = () => { setPrev(idxRef.current); idxRef.current = t; setIdx(t); };
    if (loaded.current.has(t)) { show(); return; }
    const im = new Image();
    im.onload = () => { loaded.current.add(t); show(); };
    im.onerror = () => { /* broken picture: stay on the current slide */ };
    im.src = imgUrl(list.current[t].image);
  }, [n]);

  useEffect(() => {
    if (prev === null) return;
    const t = setTimeout(() => setPrev(null), 800);
    return () => clearTimeout(t);
  }, [prev]);

  useEffect(() => {
    const on = () => setPageOn(!document.hidden);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(es => setInView(es.some(e => e.isIntersecting)), {threshold: 0.3});
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const saveData = Boolean((navigator as any).connection?.saveData);
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const playing = n > 1 && inView && pageOn && !saveData && !calm;

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => go(idxRef.current + 1), SLIDE_MS);
    return () => clearInterval(t);
  }, [playing, go, idx]);

  const cur = slides[idx];
  // genres of the current banner title (one cached lookup per title, like the app's hero)
  const [genres, setGenres] = useState<string[]>([]);
  useEffect(() => {
    if (!provider || !cur) return;
    const key = `${provider.key}|${cur.link}`;
    const hit = metaCache.get(key);
    if (hit) { setGenres(hit); return; }
    setGenres([]);
    let dead = false;
    providerApi.meta(provider, cur.link).then((i: Info) => { const g = (i?.tags ?? []).filter(Boolean).slice(0, 3); metaCache.set(key, g); if (!dead) setGenres(g); }).catch(() => {});
    return () => { dead = true; };
  }, [provider, cur?.link]); // eslint-disable-line react-hooks/exhaustive-deps
  const layer = (i: number, cls: string) => (
    <div key={i} className={`hero-slide ${cls}`}>
      <img className="hero-bg" src={imgUrl(slides[i].image)} alt="" decoding="async" draggable={false}
        {...(i === 0 ? {fetchPriority: 'high' as const} : {})} />
    </div>
  );

  return (
    <header className="hero" ref={box}
      onTouchStart={e => { touchX.current = e.touches[0].clientX; }}
      onTouchEnd={e => {
        const x0 = touchX.current; touchX.current = null;
        if (x0 === null) return;
        const dx = e.changedTouches[0].clientX - x0;
        if (Math.abs(dx) > 50) go(idxRef.current + (dx < 0 ? 1 : -1));
      }}>
      {prev !== null && layer(prev, 'out')}
      {layer(idx, prev === null && idx === 0 ? 'init' : 'in')}
      <div className="hero-body" key={idx}>
        <h1 className="title-xl">{cur.title}</h1>
        <div className="muted hero-server">{genres.length ? genres.join(' \u2022 ') : serverName}</div>
        <div className="hero-actions">
          <button className="btn primary press" onClick={() => onOpen(cur)}><IconPlay /> Play</button>
        </div>
      </div>
      {n > 1 && (
        <div className="hero-dots" aria-hidden="true">
          {slides.map((_, i) => <i key={i} className={i === idx ? 'on' : ''} />)}
        </div>
      )}
    </header>
  );
};

export default function Home() {
  const {providers, active, select, loading, error, reload} = useServers();
  const nav = useNavigate();
  const settings = useSettings();
  const resume = load<Array<{key: string; providerKey: string; link: string; title: string; image: string}>>('continue', []);
  const [catalog, setCatalog] = useState<Catalog[] | null>(null);
  const [rows, setRows] = useState<Rows>({});
  const [fail, setFail] = useState('');
  const [drawer, setDrawer] = useState(false);
  const [extra, setExtra] = useState<Record<string, Post[]>>({});
  const [me, setMe] = useState<{name: string; avatar?: string} | null>(null);
  useEffect(() => {
    void supabase.auth.getSession().then(async ({data}) => {
      const u = data.session?.user; if (!u) return;
      let r: {data: unknown; error: unknown} = await supabase.from('profiles').select('display_name, avatar_url').eq('id', u.id).maybeSingle();
      if (r.error) r = await supabase.from('profiles').select('display_name').eq('id', u.id).maybeSingle();
      const d = r.data as {display_name?: string; avatar_url?: string | null} | null;
      setMe({name: d?.display_name || u.email?.split('@')[0] || '?', avatar: d?.avatar_url || undefined});
    }).catch(() => {});
  }, []);
  const onLoaded = useCallback((title: string, posts: Post[]) => setExtra(e => (e[title] ? e : {...e, [title]: posts})), []);
  const moodRows = useMemo(() => {
    const all: Record<string, Post[]> = {...extra};
    for (const [t, v] of Object.entries(rows)) if (Array.isArray(v)) all[t] = v;
    return Object.entries(all).map(([title, Posts]) => ({title, Posts}));
  }, [rows, extra]);

  const open = (p: Post) => nav(`/info?p=${encodeURIComponent(active!.key)}&link=${encodeURIComponent(p.link)}`);

  useEffect(() => {
    if (!active) return;
    let dead = false;
    setCatalog(null); setRows({}); setFail('');
    providerApi.catalog(active).then(async cat => {
      if (dead) return;
      const list = cat.slice(0, 8);
      setCatalog(list);
      // Only the first row (it feeds the top banner) loads now; the other rows load when you scroll near them.
      const c = list[0];
      if (c) providerApi.posts(active, c.filter, 1)
        .then(posts => !dead && setRows(r => ({...r, [c.title]: posts})))
        .catch(() => !dead && setRows(r => ({...r, [c.title]: 'error'})));
    }).catch(e => !dead && setFail(e instanceof Error ? e.message : 'Could not load this server'));
    return () => { dead = true; };
  }, [active]);

  if (loading && providers.length === 0) return <Message title="Loading servers…" />;
  if (!providers.length) {
    return <Message title="No servers yet" text={error || 'Ask the admin to add a server in the CineHub app.'} action={<button className="btn glass press" onClick={reload}>Try again</button>} />;
  }

  const first = catalog?.length ? rows[catalog[0].title] : undefined;
  const slides = Array.isArray(first) ? first.filter(p => p.image).slice(0, 6) : [];

  return (
    <div className="page home">
      <div className="home-top">
        <button className="round press" onClick={() => setDrawer(true)} aria-label="Menu"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg></button>
        <span className="wordmark">CINE<b>HUB</b></span>
        <div className="home-top-right">
          <button className="round press" onClick={() => nav('/search')} aria-label="Search"><IconSearch /></button>
          <button className="avatar press" onClick={() => nav('/settings/account')} aria-label="Profile">{me?.avatar ? <img src={imgUrl(me.avatar)} alt="" /> : (me?.name?.[0] ?? '?').toUpperCase()}</button>
        </div>
      </div>
      <div className="m-bar"><img src="/logo.png" alt="" width={30} height={30} /><span>CineHub</span></div>
      {slides.length ? (
        <HeroSlider key={active?.key} slides={slides} serverName={active?.name} provider={active ?? undefined} onOpen={open} />
      ) : (
        <div style={{height: 56}} />
      )}
      <ServerRow providers={providers} active={active} onSelect={select} />
      {moodRows.length > 0 && <MoodReel rows={moodRows} onOpen={open} />}
      {settings.showContinue && resume.length > 0 && (
        <PosterRow title="Continue watching" posts={resume.map(r => ({title: r.title, image: r.image, link: `${r.providerKey}\u0001${r.link}`}))}
          onOpen={p => { const [k, l] = p.link.split('\u0001'); nav(`/info?p=${encodeURIComponent(k)}&link=${encodeURIComponent(l)}`); }} />
      )}
      {fail && <Message title="This server is not responding" text={fail} />}
      {!fail && !catalog && <PosterRow title="Loading" posts={null} onOpen={open} />}
      {catalog?.map((c, i) => {
        if (i > 0) return <LazyRow key={c.title} provider={active!} cat={c} onOpen={open} onLoaded={onLoaded} />;
        const r = rows[c.title];
        if (r === 'error') return null;
        if (Array.isArray(r) && r.length === 0) return null;
        return <PosterRow key={c.title} title={c.title} posts={r ?? null} onOpen={open} />;
      })}
      <div style={{height: 60}} />
      <div className={`drawer-wrap${drawer ? ' open' : ''}`} onClick={() => setDrawer(false)}>
        <aside className="drawer" onClick={e => e.stopPropagation()}>
          <div className="drawer-head"><img src="/logo.png" alt="" width={34} height={34} /><span className="wordmark">CINE<b>HUB</b></span></div>
          <div className="drawer-title">Servers</div>
          <div className="drawer-list">
            {providers.map(p => (
              <button key={p.key} className={`drawer-item press${active?.key === p.key ? ' on' : ''}`} onClick={() => { select(p); setDrawer(false); }}>
                <span className="dl-logo">{p.logo ? <img src={imgUrl(p.logo)} alt="" loading="lazy" /> : p.name.trim().charAt(0).toUpperCase()}</span>
                <span className="dl-name">{p.name}</span>
                {active?.key === p.key && <b>✓</b>}
              </button>
            ))}
          </div>
          <div className="drawer-title">More</div>
          <button className="drawer-item press" onClick={() => nav('/party')}><span className="dl-name">Watch Together</span></button>
          <button className="drawer-item press" onClick={() => nav('/settings')}><span className="dl-name">Settings</span></button>
        </aside>
      </div>
    </div>
  );
}
