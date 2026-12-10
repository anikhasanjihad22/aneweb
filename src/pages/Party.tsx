import {useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {Cell, Group, Page, Toggle} from '../components/Controls';
import {createRoom, joinRoom, leaveRoom, normalizeCode, setHostOnly, usePartyState} from '../lib/party';

const initials = (n: string) => (n.trim()[0] || '?').toUpperCase();

export default function Party() {
  const p = usePartyState();
  const nav = useNavigate();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);
  const run = async (fn: () => Promise<void>) => { setBusy(true); setErr(''); try { await fn(); } catch (e) { setErr(e instanceof Error ? e.message : 'Something went wrong'); } setBusy(false); };

  if (p.code) {
    return (
      <Page title="Watch Together" back={() => nav('/settings')}>
        <div className="party-hero">
          <div className="muted" style={{fontSize: 12.5, letterSpacing: 1.2}}>ROOM CODE</div>
          <div className="party-code">{p.code}</div>
          <div className="party-actions">
            <button className="btn glass press" onClick={() => { void navigator.clipboard?.writeText(p.code!); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? 'Copied' : 'Copy code'}</button>
            <button className="btn primary press" onClick={() => nav('/')}>{p.isHost ? 'Pick something to watch' : 'Browse'}</button>
          </div>
          {p.status === 'connecting' && <p className="muted">Connecting…</p>}
          <p className="muted" style={{fontSize: 13.5}}>{p.isHost ? 'Start any title. Everyone in the room follows your play, pause and seek.' : p.content ? `Host is playing: ${p.content.title}` : 'Waiting for the host to start something.'}</p>
        </div>
        <div className="group-title" style={{paddingLeft: 4}}>In the room · {p.members.length}</div>
        <Group>
          {p.members.map(m => (
            <Cell key={m.key} label={m.name} hint={m.host ? 'Host' : undefined}>
              <span className="avatar" style={m.color ? {background: m.color} : undefined}>{initials(m.name)}</span>
            </Cell>
          ))}
        </Group>
        {p.isHost && <Group><Cell label="Only the host controls playback" hint="Others can still chat and react"><Toggle value={p.hostOnly} onChange={setHostOnly} /></Cell></Group>}
        <Group><Cell label="Leave room" danger onClick={() => void leaveRoom()} /></Group>
      </Page>
    );
  }
  return (
    <Page title="Watch Together" back={() => nav('/settings')}>
      <p className="muted" style={{marginTop: 0}}>Watch with family and friends in sync. It works with the CineHub app too.</p>
      <button className="btn accent press" style={{width: '100%', justifyContent: 'center', height: 54, borderRadius: 14}} disabled={busy} onClick={() => void run(createRoom)}>{busy ? 'Please wait…' : 'Create a room'}</button>
      <div className="muted" style={{textAlign: 'center', margin: '18px 0 10px'}}>or join one</div>
      <input className="field party-input" placeholder="ROOM CODE" value={code} maxLength={6} autoCapitalize="characters" onChange={e => setCode(normalizeCode(e.target.value))} />
      <button className="btn glass press" style={{width: '100%', justifyContent: 'center', height: 50}} disabled={busy || code.length !== 6} onClick={() => void run(() => joinRoom(code))}>Join room</button>
      {err && <div className="err" style={{marginTop: 12}}>{err}</div>}
    </Page>
  );
}
