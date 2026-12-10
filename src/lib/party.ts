// Watch Together. Same Supabase realtime channel and message format as the Android app
// ("cinehub-party:<CODE>", broadcast event "p"), so web and app users can share one room.
import {useSyncExternalStore} from 'react';
import type {RealtimeChannel} from '@supabase/supabase-js';
import {supabase} from './supabase';

export interface PartyMember { key: string; name: string; color?: string | null; host: boolean }
export interface PartyChat { id: string; name: string; text: string; mine: boolean }
export interface PartyReaction { id: string; emoji: string; name: string }
/** Same shape the app sends: which list, which item, which server. */
export interface PartyParams {
  linkIndex: number;
  episodeList: Array<{title: string; link: string; image?: string}>;
  type: string;
  primaryTitle?: string;
  poster?: {logo?: string; poster?: string; background?: string};
  providerValue?: string;
  infoUrl?: string;
  [k: string]: unknown;
}
export interface PartyContent { params: PartyParams; title: string }
export interface PartyPlayback { playing: boolean; position: number; receivedAt: number; seq: number; kind: 'play' | 'tick' }
type Status = 'idle' | 'connecting' | 'connected';
export interface PartyState {
  code: string | null; status: Status; isHost: boolean; hostOnly: boolean; members: PartyMember[];
  content: PartyContent | null; remote: PartyPlayback | null; chat: PartyChat[]; reactions: PartyReaction[];
}

const EMPTY: PartyState = {code: null, status: 'idle', isHost: false, hostOnly: false, members: [], content: null, remote: null, chat: [], reactions: []};
let state: PartyState = EMPTY;
const listeners = new Set<() => void>();
const set = (p: Partial<PartyState>) => { state = {...state, ...p}; listeners.forEach(l => l()); };
export const getParty = () => state;
export const usePartyState = () => useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, () => state);

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const randomCode = () => Array.from({length: 6}, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
export const normalizeCode = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);

let channel: RealtimeChannel | null = null;
let myKey = '';
let myName = 'Guest';
let snapshotFn: (() => {playing: boolean; position: number}) | null = null;
let seq = 0;
let uid = 0;
const nextId = () => `${Date.now()}-${uid++}`;
const send = (payload: Record<string, unknown>) => { void channel?.send({type: 'broadcast', event: 'p', payload: {...payload, from: myKey}}); };

const readMembers = () => {
  if (!channel) return;
  const st = channel.presenceState() as Record<string, Array<{name?: string; color?: string | null; host?: boolean}>>;
  const members: PartyMember[] = Object.entries(st).map(([key, metas]) => ({key, name: metas[0]?.name || 'Guest', color: metas[0]?.color, host: !!metas[0]?.host}));
  members.sort((a, b) => Number(b.host) - Number(a.host) || a.name.localeCompare(b.name));
  set({members});
};
const announce = () => {
  send({t: 'cfg', hostOnly: state.hostOnly});
  if (state.content) send({t: 'content', params: state.content.params, title: state.content.title});
  const snap = snapshotFn?.();
  if (snap) send({t: 'play', kind: 'play', playing: snap.playing, position: snap.position});
};
const isFromHost = (from: string) => !!state.members.find(m => m.key === from)?.host;

const open = async (code: string, host: boolean) => {
  if (state.status !== 'idle') await leaveRoom();
  const {data} = await supabase.auth.getSession();
  const user = data.session?.user;
  if (!user) throw new Error('Sign in first.');
  myKey = `${user.id}:${Math.random().toString(36).slice(2, 6)}`;
  myName = user.email?.split('@')[0] || 'Guest';
  try {
    const r = await supabase.from('profiles').select('display_name').eq('id', user.id).maybeSingle();
    const dn = (r.data as {display_name?: string} | null)?.display_name?.trim();
    if (dn) myName = dn;
  } catch { /* the email name is fine */ }
  set({...EMPTY, code, status: 'connecting', isHost: host});

  const ch = supabase.channel(`cinehub-party:${code}`, {config: {broadcast: {self: false}, presence: {key: myKey}}});
  channel = ch;
  ch.on('broadcast', {event: 'p'}, ({payload}) => {
    const msg = payload as Record<string, any>;
    const from = String(msg.from ?? '');
    switch (msg.t) {
      case 'content': set({content: {params: msg.params, title: String(msg.title ?? '')}}); break;
      case 'cfg': set({hostOnly: !!msg.hostOnly}); break;
      case 'play':
        if (state.hostOnly && !isFromHost(from)) break;
        seq += 1;
        set({remote: {playing: !!msg.playing, position: Number(msg.position) || 0, receivedAt: Date.now(), seq, kind: msg.kind === 'tick' ? 'tick' : 'play'}});
        break;
      case 'chat': set({chat: [...state.chat.slice(-79), {id: String(msg.id), name: String(msg.name), text: String(msg.text), mine: false}]}); break;
      case 'react': set({reactions: [...state.reactions.slice(-11), {id: nextId(), emoji: String(msg.emoji), name: String(msg.name)}]}); break;
    }
  });
  ch.on('presence', {event: 'sync'}, readMembers);
  ch.on('presence', {event: 'join'}, ({newPresences}) => {
    if (state.isHost && (newPresences as unknown[]).length > 0) setTimeout(announce, 400);
  });
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Could not connect. Check your internet.')), 12000);
    ch.subscribe(async status => {
      if (status === 'SUBSCRIBED') { await ch.track({name: myName, color: null, host}); clearTimeout(timer); resolve(); }
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') { clearTimeout(timer); reject(new Error('Could not connect. Check your internet.')); }
    });
  });
  if (!host) {
    await new Promise(r => setTimeout(r, 1800));
    readMembers();
    if (!state.members.some(m => m.host)) throw new Error('Room not found. Check the code and try again.');
  }
  set({status: 'connected'});
};

export const createRoom = async () => { try { await open(randomCode(), true); } catch (e) { await leaveRoom(); throw e; } };
export const joinRoom = async (raw: string) => {
  const code = normalizeCode(raw);
  if (code.length !== 6) throw new Error('Enter the 6 character room code.');
  try { await open(code, false); } catch (e) { await leaveRoom(); throw e; }
};
export async function leaveRoom() {
  const ch = channel; channel = null; snapshotFn = null;
  set({...EMPTY});
  if (ch) { try { await ch.untrack(); await supabase.removeChannel(ch); } catch { /* already gone */ } }
}
export const setHostOnly = (value: boolean) => { if (!state.isHost) return; set({hostOnly: value}); send({t: 'cfg', hostOnly: value}); };
export const sendContent = (params: PartyParams, title: string) => { if (!state.isHost) return; set({content: {params, title}}); send({t: 'content', params, title}); };
export const sendPlayback = (kind: 'play' | 'tick', playing: boolean, position: number) => {
  if (state.status !== 'connected' || (state.hostOnly && !state.isHost)) return;
  send({t: 'play', kind, playing, position});
};
export const sendChat = (text: string) => {
  const t = text.trim().slice(0, 300);
  if (!t || !channel) return;
  const id = nextId();
  set({chat: [...state.chat.slice(-79), {id, name: myName, text: t, mine: true}]});
  send({t: 'chat', id, name: myName, text: t});
};
export const sendReaction = (emoji: string) => {
  set({reactions: [...state.reactions.slice(-11), {id: nextId(), emoji, name: myName}]});
  send({t: 'react', emoji, name: myName});
};
export const dropReaction = (id: string) => set({reactions: state.reactions.filter(r => r.id !== id)});
export const registerSnapshot = (fn: (() => {playing: boolean; position: number}) | null) => { snapshotFn = fn; };
