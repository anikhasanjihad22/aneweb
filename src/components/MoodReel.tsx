import {useEffect, useMemo, useRef, useState} from 'react';
import type {Post} from '../provider/types';
import {imgUrl} from '../lib/http';
import {MOODS, defaultMoodForNow, getMood, poolFromRows, type CatalogRow, type MoodId} from '../lib/moodReel';
import {PosterRow} from './Parts';

const PICK_COUNT = 6;
const SLIDE_MS = 5000;

/** "What is your mood tonight?": mood chips, a rotating Tonight's Pick card, Surprise me and a row of matches. */
export default function MoodReel({rows, onOpen}: {rows: CatalogRow[]; onOpen: (p: Post) => void}) {
  const [moodId, setMoodId] = useState<MoodId>(() => defaultMoodForNow());
  const mood = getMood(moodId);
  const posts = useMemo(() => poolFromRows(rows, mood), [rows, mood]);
  const picks = useMemo(() => posts.slice(0, PICK_COUNT), [posts]);
  const rest = useMemo(() => posts.filter(p => !picks.some(k => k.link === p.link)), [posts, picks]);
  const [i, setI] = useState(0);
  const idx = i < picks.length ? i : 0;
  const pick = picks[idx];
  const [spin, setSpin] = useState<string | null>(null);
  const spinning = useRef<number>();

  useEffect(() => setI(0), [picks]);
  useEffect(() => {
    if (picks.length < 2) return;
    const t = window.setTimeout(() => setI((idx + 1) % picks.length), SLIDE_MS);
    return () => window.clearTimeout(t);
  }, [picks.length, idx]);
  useEffect(() => () => window.clearInterval(spinning.current), []);

  if (!posts.length) return null;
  const surprise = () => {
    if (spinning.current || !posts.length) return;
    let n = 0;
    spinning.current = window.setInterval(() => {
      n += 1; setSpin(posts[Math.floor(Math.random() * posts.length)].title);
      if (n >= 9) {
        window.clearInterval(spinning.current); spinning.current = undefined; setSpin(null);
        onOpen(posts[Math.floor(Math.random() * posts.length)]);
      }
    }, 110);
  };

  return (
    <section className="row mood">
      <div className="row-head mood-head"><i className="tri" /><h2 className="title-l">What is your mood tonight?</h2></div>
      <div className="mood-chips">
        {MOODS.map(m => <button key={m.id} className={`mood-chip press${m.id === moodId ? ' on' : ''}`} onClick={() => setMoodId(m.id)} aria-label={`${m.label} mood`}>{m.label}</button>)}
      </div>
      {pick && (
        <div className="pick press" role="button" tabIndex={0} onClick={() => onOpen(pick)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(pick); } }} aria-label={`Tonight's pick: ${pick.title}`}>
          <img className="pick-bg" src={imgUrl(pick.image)} alt="" aria-hidden="true" />
          <div className="pick-body" key={pick.link}>
            <img className="pick-poster" src={imgUrl(pick.image)} alt="" decoding="async" />
            <div className="pick-text">
              <div className="pick-kicker">TONIGHT'S PICK</div>
              <div className="pick-title">{pick.title}</div>
              <div className="pick-hint">{mood.hint}</div>
              <span className="pick-go">Enter <i className="tri dark" /></span>
            </div>
          </div>
          {picks.length > 1 && (
            <div className="pick-dots">{picks.map((p, k) => <span key={p.link} role="button" aria-label={`Show pick ${k + 1}`} className={k === idx ? 'on' : ''} onClick={e => { e.stopPropagation(); setI(k); }} />)}</div>
          )}
        </div>
      )}
      <div className="mood-surprise">
        <button className="surprise press" onClick={surprise} aria-label="Surprise me"><span>{spin ?? 'Surprise me'}</span><i className="tri gold" /></button>
      </div>
      {rest.length > 0 && <PosterRow title={`${mood.label} Reel`} posts={rest} onOpen={onOpen} />}
    </section>
  );
}
