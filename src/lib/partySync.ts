// Keeps the <video> in step with the room (same rules as the app: ignore echoes for 1.6 s, host ticks every 5 s,
// re-seek when drift is over 0.8 s on a play/pause/seek or 2.5 s on a tick).
import {useEffect, useRef, useState, type RefObject} from 'react';
import {registerSnapshot, sendContent, sendPlayback, usePartyState, type PartyParams} from './party';

const MUTE_MS = 1600;
const TICK_MS = 5000;

export function usePartySync(video: RefObject<HTMLVideoElement>, shared: PartyParams | null, title: string, sourceKey: string) {
  const {code, isHost, remote} = usePartyState();
  const inRoom = !!code;
  const mutedUntil = useRef(0);
  const [armed, setArmed] = useState(false);

  // host: tell the room what is playing
  useEffect(() => { if (inRoom && isHost && shared) sendContent(shared, title || 'Now playing'); }, [inRoom, isHost, shared, title]);

  // host: answer "where are you?" for people who just joined
  useEffect(() => {
    if (!inRoom || !isHost) return;
    registerSnapshot(() => ({playing: !!video.current && !video.current.paused, position: video.current?.currentTime ?? 0}));
    return () => registerSnapshot(null);
  }, [inRoom, isHost, video]);

  // arm a moment after each new source loads, so the first play/seek does not echo
  useEffect(() => {
    setArmed(false);
    const el = video.current;
    if (!inRoom || !el) return;
    let t: number | undefined;
    const arm = () => { window.clearTimeout(t); t = window.setTimeout(() => setArmed(true), 1200); };
    if (el.readyState >= 1) arm();
    el.addEventListener('loadedmetadata', arm);
    return () => { window.clearTimeout(t); el.removeEventListener('loadedmetadata', arm); };
  }, [inRoom, sourceKey, video]);

  // local play / pause / seek -> room
  useEffect(() => {
    const el = video.current;
    if (!inRoom || !armed || !el) return;
    const out = () => { if (Date.now() >= mutedUntil.current) sendPlayback('play', !el.paused, el.currentTime); };
    el.addEventListener('play', out); el.addEventListener('pause', out); el.addEventListener('seeked', out);
    return () => { el.removeEventListener('play', out); el.removeEventListener('pause', out); el.removeEventListener('seeked', out); };
  }, [inRoom, armed, video]);

  // room -> local
  useEffect(() => {
    const el = video.current;
    if (!inRoom || !armed || !remote || !el) return;
    const target = remote.position + (remote.playing ? (Date.now() - remote.receivedAt) / 1000 + 0.25 : 0);
    const drift = Math.abs(el.currentTime - target);
    mutedUntil.current = Date.now() + MUTE_MS;
    if (drift > (remote.kind === 'tick' ? 2.5 : 0.8)) el.currentTime = Math.max(0, target);
    if (remote.playing && el.paused) el.play().catch(() => {});
    else if (!remote.playing && !el.paused) el.pause();
  }, [inRoom, armed, remote, video]);

  // host heartbeat
  useEffect(() => {
    if (!inRoom || !isHost || !armed) return;
    const id = window.setInterval(() => { const el = video.current; if (el) sendPlayback('tick', !el.paused, el.currentTime); }, TICK_MS);
    return () => window.clearInterval(id);
  }, [inRoom, isHost, armed, video]);
}
