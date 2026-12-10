import {useEffect, useMemo, useState} from 'react';
import {useNavigate, useSearchParams} from 'react-router-dom';
import {useServers} from '../store/servers';
import {providerApi} from '../provider/manager';
import type {EpisodeLink, Info as InfoT} from '../provider/types';
import {inLibrary, load, toggleLibrary} from '../lib/storage';
import {useSettings} from '../lib/settings';
import {imgUrl} from '../lib/http';
import {Message} from '../components/Parts';
import {IconBack, IconBookmark, IconDownload, IconPlay} from '../components/Icons';

interface Item { title: string; link: string; type: string; image?: string; description?: string }
const fmtTime = (t: number) => { const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = Math.floor(t % 60); return `${h ? h + ':' + String(m).padStart(2, '0') : m}:${String(x).padStart(2, '0')}`; };

export default function Info() {
  const [sp] = useSearchParams();
  const providerKey = sp.get('p') ?? '';
  const link = sp.get('link') ?? '';
  const {byKey, providers} = useServers();
  const provider = byKey(providerKey);
  const nav = useNavigate();

  const [info, setInfo] = useState<InfoT | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState(0);
  const [eps, setEps] = useState<EpisodeLink[] | null>(null);
  const [epError, setEpError] = useState('');
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState(() => inLibrary(link, providerKey));

  useEffect(() => {
    if (!provider) return;
    let dead = false;
    setInfo(null); setError(''); setTab(0);
    providerApi.meta(provider, link).then(i => !dead && setInfo(i)).catch(e => !dead && setError(e instanceof Error ? e.message : 'Could not load'));
    return () => { dead = true; };
  }, [provider, link]);

  const current = info?.linkList?.[tab];
  useEffect(() => {
    setEps(null); setEpError('');
    if (!provider || !current?.episodesLink) return;
    let dead = false;
    providerApi.episodes(provider, current.episodesLink).then(e => !dead && setEps(e)).catch(e => !dead && setEpError(e instanceof Error ? e.message : 'Could not load episodes'));
    return () => { dead = true; };
  }, [provider, current?.episodesLink]);

  const items: Item[] = useMemo(() => {
    if (!current) return [];
    if (current.directLinks?.length) return current.directLinks.map(d => ({title: d.title, link: d.link, type: d.type ?? info?.type ?? 'movie', image: d.image, description: d.description}));
    return (eps ?? []).map(e => ({title: e.title, link: e.link, type: 'series', image: e.image, description: e.description}));
  }, [current, eps, info?.type]);

  const settings = useSettings();
  const progress = load<Record<string, {t: number; d: number}>>('progress', {});
  const prog = (it: Item) => progress[`${providerKey}|${it.link}`];
  const pct = (it: Item) => { const p = prog(it); return p && p.d > 0 ? Math.min(1, p.t / p.d) : 0; };
  const resumeIdx = (() => { let r = -1; items.forEach((it, i) => { const f = pct(it); if (f > 0.02 && f < 0.95) r = i; }); return r; })();
  const download = async (it: Item) => {
    if (!provider) return;
    setNote(`Looking for a file for ${it.title}…`);
    try {
      const list = await providerApi.streams(provider, it.link, it.type);
      const file = list.find(x => !/m3u8/i.test(x.link) && !/m3u8/i.test(x.type) && /\.(mp4|mkv|webm)(\?|$)/i.test(x.link)) ?? list.find(x => !/m3u8/i.test(x.link) && /mp4|mkv|webm/i.test(x.type));
      if (!file) { setNote('This source only streams (HLS), so there is no file to download. Use the app for offline downloads.'); return; }
      const a = document.createElement('a'); a.href = file.link; a.download = `${info?.title ?? 'video'} ${it.title}`.trim(); a.target = '_blank'; a.rel = 'noopener'; a.click();
      setNote('Download started.');
    } catch (e) { setNote(e instanceof Error ? e.message : 'Could not get a download link'); }
  };
  const img0 = info?.image || info?.poster || '';
  const play = (it: Item, index = items.indexOf(it)) =>
    nav('/watch', {state: {
      providerKey, link: it.link, type: it.type, image: img0, infoLink: link,
      title: `${info?.title ?? ''}${items.length > 1 ? ` — ${it.title}` : ''}`,
      queue: items.map(x => ({title: `${info?.title ?? ''} — ${x.title}`, link: x.link, type: x.type})), index,
      back: `/info?p=${encodeURIComponent(providerKey)}&link=${encodeURIComponent(link)}`,
    }});

  if (!provider) return <Message title={providers.length ? 'Server not found' : 'Loading…'} action={<button className="btn glass press" onClick={() => nav('/')}>Home</button>} />;
  if (error) return <Message title="Could not load this title" text={error} action={<button className="btn glass press" onClick={() => nav(-1)}>Back</button>} />;
  if (!info) return <div className="page center"><div className="spin" /></div>;

  const img = info.image || info.poster || '';
  const isSeries = Boolean(current?.episodesLink);

  return (
    <div className="page info">
      <div className="info-backdrop">{img ? <img src={imgUrl(img)} alt="" decoding="async" draggable={false} /> : null}</div>
      <div className="info-top">
        <button className="round press" onClick={() => nav(-1)} aria-label="Back"><IconBack /></button>
      </div>
      <div className="info-wrap">
        <div className="info-poster">{img ? <img src={imgUrl(img)} alt="" decoding="async" draggable={false} /> : null}</div>
        <div style={{flex: 1, minWidth: 0}}>
          <h1 className="title-xl">{info.title}</h1>
          <div className="chips">
            {info.rating && <span className="chip">★ {info.rating}</span>}
            {info.type && <span className="chip" style={{textTransform: 'capitalize'}}>{info.type}</span>}
            {info.tags?.slice(0, 6).map(t => <span key={t} className="chip">{t}</span>)}
          </div>
          <p className="muted" style={{lineHeight: 1.55, maxWidth: 720, fontSize: 15.5, userSelect: 'none'}}>{info.synopsis}</p>
          <div className="actions">
            <button className="btn primary press" disabled={!items.length} onClick={() => { const it = items[resumeIdx >= 0 ? resumeIdx : 0]; if (it) play(it); }}><IconPlay /> {resumeIdx >= 0 ? (isSeries ? `Resume · ${items[resumeIdx].title}` : 'Resume') : isSeries ? 'Play first episode' : 'Play'}</button>
            <button className="btn glass press" onClick={() => setSaved(toggleLibrary({title: info.title, link, image: img, providerKey}))}>
              <IconBookmark on={saved} /> {saved ? 'Saved' : 'Save'}
            </button>
          </div>
          {info.linkList.length > 1 && (
            <div className="tabs">
              {info.linkList.map((l, i) => (
                <button key={i} className={`tab${i === tab ? ' on' : ''}`} onClick={() => setTab(i)}>{l.title}{l.quality ? ` · ${l.quality}` : ''}</button>
              ))}
            </div>
          )}
          {note && <p className="ok">{note}</p>}
          {isSeries && !eps && !epError && <div className="spin" style={{margin: '24px 0', width: 30, height: 30}} />}
          {epError && <p className="err">{epError}</p>}
          {(items.length > 1 || isSeries) && (
            <div className="eps seasons">
              {items.map((it, i) => {
                const p = prog(it); const f = pct(it);
                return (
                  <div key={it.link + i} className="ep-row">
                    <button className="ep-card press" onClick={() => play(it, i)}>
                      <span className="ep-thumb">
                        <img src={imgUrl(it.image || img0)} alt="" loading="lazy" decoding="async" />
                        <span className="ep-play"><IconPlay /></span>
                        {f > 0 && <span className="ep-bar"><i style={{width: `${Math.round(f * 100)}%`}} /></span>}
                      </span>
                      <span className="ep-meta">
                        <span className="ep-title"><span className="n">{i + 1}.</span> {it.title}</span>
                        {it.description && <span className="ep-desc">{it.description}</span>}
                        {p && f > 0.02 && f < 0.95 && <span className="ep-resume">Resume {fmtTime(p.t)} · {Math.round(f * 100)}%</span>}
                        {f >= 0.95 && <span className="ep-resume done">Watched</span>}
                      </span>
                    </button>
                    {!settings.hideDownloads && <button className="round press ep-dl" onClick={() => void download(it)} aria-label={`Download ${it.title}`} title="Download"><IconDownload /></button>}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
