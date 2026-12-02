import { useMemo, useState } from 'react';
import { createGroup, openDirect } from '../lib/db';
import { lastLabel, listTime } from '../lib/format';
import { formatNumber } from '../lib/number';
import type { ChatEntry, Profile } from '../lib/types';
import type { CallType } from '../lib/calls';
import type { ChatInfo } from './chatinfo';
import { ChatMenu } from './ChatActions';
import { Avatar, Confirm, copyText, Icon, Sheet, useToast } from './ui';

export function AddChatDialog({ me, onClose, onOpen }: { me: Profile; onClose: () => void; onOpen: (id: string) => void }) {
  const [num, setNum] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function go(e: React.FormEvent) {
    e.preventDefault(); setErr(''); setBusy(true);
    try { const id = await openDirect(me, num); onClose(); onOpen(id); } catch (x) { setErr((x as Error).message); }
    setBusy(false);
  }
  return (
    <Sheet title="Add a chat" onClose={onClose}>
      <form onSubmit={go}>
        <p className="note">Type the person's 10-digit Daily Talk number. It is not a phone number.</p>
        <div className="field"><label htmlFor="n">Daily Talk number</label><input id="n" className="input" inputMode="numeric" autoFocus placeholder="12345 67890" value={num} onChange={(e) => setNum(e.target.value)} /></div>
        {err && <div className="err" role="alert">{err}</div>}
        <div className="actions"><button type="button" className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" disabled={busy}>Start chat</button></div>
      </form>
    </Sheet>
  );
}

export function AddGroupDialog({ me, onClose, onOpen }: { me: Profile; onClose: () => void; onOpen: (id: string) => void }) {
  const [title, setTitle] = useState('');
  const [nums, setNums] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function go(e: React.FormEvent) {
    e.preventDefault(); setErr('');
    const list = nums.split(/[\s,;]+/).filter(Boolean);
    if (!title.trim()) return setErr('Give the group a name.');
    if (!list.length) return setErr('Add at least one number.');
    setBusy(true);
    try { const id = await createGroup(me, title, list); onClose(); onOpen(id); } catch (x) { setErr((x as Error).message); }
    setBusy(false);
  }
  return (
    <Sheet title="Add a group" onClose={onClose}>
      <form onSubmit={go}>
        <div className="field"><label htmlFor="gn">Group name</label><input id="gn" className="input" maxLength={60} autoFocus value={title} onChange={(e) => setTitle(e.target.value)} /></div>
        <div className="field"><label htmlFor="gm">Numbers (separate with commas or spaces)</label><textarea id="gm" className="input" rows={3} style={{ padding: 12 }} value={nums} onChange={(e) => setNums(e.target.value)} placeholder="1234567890, 9876543210" /></div>
        <p className="note">You will be the group admin. Only admins can rename the group or add people.</p>
        {err && <div className="err" role="alert">{err}</div>}
        <div className="actions"><button type="button" className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" disabled={busy}>Create group</button></div>
      </form>
    </Sheet>
  );
}

export function AccountDialog({ me, onClose, onSettings, onLogout }: { me: Profile; onClose: () => void; onSettings: () => void; onLogout: () => void }) {
  const toast = useToast();
  return (
    <Sheet title="Your account" onClose={onClose}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 12 }}>
        <Avatar name={me.name} photo={me.photo} size={64} />
        <div style={{ minWidth: 0 }}><b style={{ fontSize: 18 }}>{me.name}</b><div className="note" style={{ overflowWrap: 'anywhere' }}>{me.email}</div></div>
      </div>
      <div className="numbox"><span aria-label="Your Daily Talk number">{formatNumber(me.number)}</span>
        <button className="btn" style={{ minHeight: 40 }} onClick={async () => toast((await copyText(me.number)) ? 'Number copied' : 'Could not copy. Select it and copy by hand.')}><Icon name="copy" size={18} /> Copy</button></div>
      <p className="note">Write this number down. People use it to start a chat with you. It is set once and can never be changed.</p>
      <div className="actions" style={{ justifyContent: 'space-between' }}>
        <button className="btn ghost" onClick={() => { onClose(); onSettings(); }}><Icon name="settings" size={18} /> Settings</button>
        <button className="btn danger" onClick={onLogout}><Icon name="logout" size={18} /> Log out</button>
      </div>
    </Sheet>
  );
}

export function LogoutConfirm({ onYes, onNo }: { onYes: () => void; onNo: () => void }) {
  return <Confirm title="Log out?" text="You can sign in again any time with your email or Google." action="Log out" danger onYes={onYes} onNo={onNo} />;
}

export function ChatList({ me, entries, infos, contacts, selected, onOpen, onCall, query }: {
  me: Profile; entries: ChatEntry[]; infos: Record<string, ChatInfo>; contacts: Record<string, string>;
  selected?: string; onOpen: (id: string) => void; onCall: (peer: string, t: CallType) => void; query: string;
}) {
  void contacts;
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((e) => !e.hidden && infos[e.id]).map((e) => ({ e, i: infos[e.id] }))
      .filter(({ e, i }) => !q || i.title.toLowerCase().includes(q) || (e.last ?? '').toLowerCase().includes(q))
      .sort((a, b) => (a.i.type === 'self' ? -1 : b.i.type === 'self' ? 1 : (b.e.lastAt ?? 0) - (a.e.lastAt ?? 0)));
  }, [entries, infos, query]);
  return (
    <div className="list" role="list">
      {rows.map(({ e, i }) => (
        <div key={e.id} role="listitem" style={{ position: 'relative' }}>
          <div className={`row ${selected === e.id ? 'sel' : ''}`} role="button" tabIndex={0} onClick={() => onOpen(e.id)} onKeyDown={(k) => (k.key === 'Enter' || k.key === ' ') && onOpen(e.id)}>
            <Avatar name={i.title} photo={i.photo} />
            <div className="mid"><div className="name">{i.type === 'self' ? '📌 ' : ''}{i.title}</div><div className="last">{lastLabel(e.lastKind, e.last) || (i.type === 'self' ? 'Save ideas and notes' : 'No messages yet')}</div></div>
            <div className="meta"><span>{e.lastAt ? listTime(e.lastAt) : ''}</span>{!!e.unread && <span className="badge" aria-label={`${e.unread} unread`}>{e.unread > 99 ? '99+' : e.unread}</span>}</div>
            <ChatMenu info={i} me={me} onCall={(t) => onCall(i.otherUid as string, t)} />
          </div>
        </div>
      ))}
      {!rows.length && <p className="note" style={{ textAlign: 'center', padding: 24 }}>{query ? 'No chats match your search.' : 'Tap Add to start a chat with a Daily Talk number.'}</p>}
    </div>
  );
}
