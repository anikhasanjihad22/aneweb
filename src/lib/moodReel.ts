// Same moods and picking rules as the app's Mood Reel (server mode: matches come from the server's own catalog rows).
import type {Post} from '../provider/types';

export type MoodId = 'chill' | 'thrill' | 'laugh' | 'cry' | 'mind' | 'family';
export interface Mood { id: MoodId; label: string; hint: string; keywords: string[] }
export const MOODS: Mood[] = [
  {id: 'chill', label: 'Chill', hint: 'Easy and warm, nothing heavy', keywords: ['comedy', 'romance', 'romantic', 'family', 'music', 'feel']},
  {id: 'thrill', label: 'Thrill', hint: 'Keeps you on the edge', keywords: ['thriller', 'action', 'crime', 'horror', 'suspense', 'mystery']},
  {id: 'laugh', label: 'Laugh', hint: 'Guaranteed good mood', keywords: ['comedy', 'funny', 'laugh']},
  {id: 'cry', label: 'Cry', hint: 'Bring tissues', keywords: ['drama', 'emotional', 'romance']},
  {id: 'mind', label: 'Mind-bend', hint: 'You will think about it for days', keywords: ['sci', 'mystery', 'fantasy', 'mind', 'psycholog']},
  {id: 'family', label: 'Family', hint: 'Fine for everyone on the sofa', keywords: ['family', 'kids', 'animation', 'animated', 'cartoon']},
];
export const getMood = (id: MoodId): Mood => MOODS.find(m => m.id === id) ?? MOODS[0];
export const defaultMoodForNow = (d = new Date()): MoodId => { const h = d.getHours(); return h >= 22 || h < 5 ? 'thrill' : h >= 17 ? 'laugh' : 'chill'; };

export interface CatalogRow { title: string; Posts?: Post[] }
const hashString = (t: string) => { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

export const poolFromRows = (rows: CatalogRow[], mood: Mood): Post[] => {
  const seen = new Set<string>();
  const collect = (list: CatalogRow[]) => {
    const out: Post[] = [];
    for (const row of list) for (const p of row.Posts ?? []) {
      if (!p?.link || !p.title || !p.image || seen.has(p.link)) continue;
      seen.add(p.link); out.push(p);
    }
    return out;
  };
  const matched = collect(rows.filter(r => mood.keywords.some(w => r.title.toLowerCase().includes(w))));
  const pool = matched.length >= 6 ? matched : [...matched, ...collect(rows)];
  let seed = hashString(mood.id);
  const next = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const a = [...pool];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, 24);
};
