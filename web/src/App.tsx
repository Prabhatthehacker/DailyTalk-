import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { auth, config } from './firebase';
import { ensureProfile, getMeta, getProfile, selfChatId, useChatEntries, useContacts } from './lib/db';
import { contactTitle, lastLabel } from './lib/format';
import { useCall, type CallType } from './lib/calls';
import type { ChatEntry, Profile } from './lib/types';
import { resolveInfo, type ChatInfo } from './components/chatinfo';
import { SignIn } from './components/SignIn';
import { AccountDialog, AddChatDialog, AddGroupDialog, ChatList, LogoutConfirm } from './components/Home';
import { ChatView } from './components/ChatView';
import { StatusTab } from './components/Status';
import { Settings } from './components/Settings';
import { CallOverlay } from './components/CallUI';
import { Avatar, Icon, useMedia } from './components/ui';

export default function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => onAuthStateChanged(auth, setUser), []);
  if (user === undefined) return <div className="splash"><img src="./logo-icon.png" width={96} alt="" /><div>Loading…</div></div>;
  if (!user) return <SignIn />;
  return <Signed key={user.uid} />;
}

function Signed() {
  const [me, setMe] = useState<Profile | null>(null);
  const [err, setErr] = useState('');
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let live = true;
    setErr('');
    ensureProfile().then((p) => live && setMe(p)).catch((e) => live && setErr(e.message?.includes('PERMISSION') ? 'The database refused access. Publish database.rules.json in Firebase (see the README).' : (e.message || 'Could not load your account.')));
    return () => { live = false; };
  }, [tries]);
  if (err) return <div className="splash"><p className="err" role="alert" style={{ maxWidth: 360, textAlign: 'center' }}>{err}</p><button className="btn" onClick={() => setTries(tries + 1)}>Try again</button><button className="btn ghost" onClick={() => signOut(auth)}>Log out</button></div>;
  if (!me) return <div className="splash"><img src="./logo-icon.png" width={96} alt="" /><div>Setting up your account…</div></div>;
  return <Main me={me} />;
}

type Tab = 'chats' | 'status';

function Main({ me }: { me: Profile }) {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => { const h = () => setHash(location.hash); window.addEventListener('hashchange', h); return () => window.removeEventListener('hashchange', h); }, []);
  const route = hash.startsWith('#/chat/') ? { kind: 'chat' as const, id: decodeURIComponent(hash.slice(7)) } : hash === '#/settings' ? { kind: 'settings' as const } : { kind: 'none' as const };
  const go = (h: string) => { location.hash = h; };
  const openChat = (id: string) => go(`#/chat/${encodeURIComponent(id)}`);
  const close = () => go('');

  const phone = useMedia('(max-width: 699px)');
  const [tab, setTab] = useState<Tab>('chats');
  const [query, setQuery] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [dlg, setDlg] = useState<null | 'chat' | 'group' | 'account' | 'logout'>(null);

  const rawEntries = useChatEntries(me.uid);
  const contacts = useContacts(me.uid);
  const selfId = selfChatId(me.uid);
  const entries: ChatEntry[] = useMemo(() => (rawEntries.some((e) => e.id === selfId) ? rawEntries : [{ id: selfId, lastAt: 0 }, ...rawEntries]), [rawEntries, selfId]);

  const [infos, setInfos] = useState<Record<string, ChatInfo>>({});
  const key = entries.map((e) => `${e.id}:${e.lastAt ?? 0}:${e.hidden ? 1 : 0}`).join('|');
  useEffect(() => {
    let live = true;
    (async () => {
      const res = await Promise.all(entries.filter((e) => !e.hidden).map(async (e) => [e.id, await resolveInfo(e.id, e.id === selfId ? null : await getMeta(e.id), me, contacts)] as const));
      if (live) setInfos(Object.fromEntries(res));
    })();
    return () => { live = false; };
  }, [key, contacts, me]); // eslint-disable-line react-hooks/exhaustive-deps

  /* calls */
  const [peer, setPeer] = useState<{ name: string; photo?: string }>({ name: '' });
  const notify = (title: string, body: string) => {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && (document.hidden || true)) { try { new Notification(title, { body, icon: './logo-icon.png' }); } catch { /* some browsers need a service worker; ignore */ } }
  };
  const call = useCall(me.uid, () => notify('Daily Talk', 'Incoming call'));
  useEffect(() => {
    if (!call.ui.peer) return;
    getProfile(call.ui.peer).then((p) => p && setPeer({ name: contactTitle(contacts[p.number], p.number), photo: p.photo }));
  }, [call.ui.peer, contacts]);
  const startCall = (uid: string, t: CallType) => call.start(uid, t);

  /* local notifications for new messages (only while the app is running) */
  const prev = useRef<Record<string, number> | null>(null);
  useEffect(() => {
    const cur: Record<string, number> = {};
    rawEntries.forEach((e) => { cur[e.id] = e.unread ?? 0; });
    const before = prev.current; prev.current = cur;
    if (!before) return;
    rawEntries.forEach((e) => {
      if ((cur[e.id] ?? 0) > (before[e.id] ?? 0) && !(route.kind === 'chat' && route.id === e.id && !document.hidden)) notify(infos[e.id]?.title ?? 'Daily Talk', lastLabel(e.lastKind, e.last));
    });
  }, [rawEntries]); // eslint-disable-line react-hooks/exhaustive-deps

  const [androidBanner, setAndroidBanner] = useState(() => /Android/i.test(navigator.userAgent) && /Mobile/i.test(navigator.userAgent) && localStorage.getItem('dt_android_banner') !== '1');
  const [notifBanner, setNotifBanner] = useState(() => typeof Notification !== 'undefined' && Notification.permission === 'default' && localStorage.getItem('dt_notif_banner') !== '1');

  const logout = () => { setDlg(null); signOut(auth); };
  const open = route.kind !== 'none';

  return (
    <div className={`app ${open ? 'open' : ''}`}>
      <nav className="rail" aria-label="Main">
        <img src="./logo-icon.png" width={44} alt="Daily Talk" />
        <button className={tab === 'chats' && route.kind !== 'settings' ? 'on' : ''} onClick={() => { setTab('chats'); if (route.kind === 'settings') close(); }}><Icon name="chat" />Chats</button>
        <button className={tab === 'status' && route.kind !== 'settings' ? 'on' : ''} onClick={() => { setTab('status'); if (route.kind === 'settings') close(); }}><Icon name="status" />Status</button>
        <div style={{ flex: 1 }} />
        <button className={route.kind === 'settings' ? 'on' : ''} onClick={() => go('#/settings')}><Icon name="settings" />Settings</button>
      </nav>

      <aside className="left">
        <div className="top">
          <img className="logo" src="./logo-icon.png" alt="Daily Talk" />
          <button className="icon-btn" style={{ width: 44, padding: 0 }} aria-label="Open your account" onClick={() => setDlg('account')}><Avatar name={me.name} photo={me.photo} size={40} /></button>
          <div className="grow" />
          <span className="fab-menu" style={{ position: 'relative' }}>
            <button className="addbtn" aria-haspopup="menu" aria-expanded={addOpen} onClick={() => setAddOpen(!addOpen)}><Icon name="plus" size={18} /> Add</button>
            {addOpen && (<>
              <div style={{ position: 'fixed', inset: 0, zIndex: 29 }} onClick={() => setAddOpen(false)} />
              <div className="menu" role="menu"><button onClick={() => { setAddOpen(false); setDlg('chat'); }}><Icon name="chat" />Add a chat</button><button onClick={() => { setAddOpen(false); setDlg('group'); }}><Icon name="users" />Add a group</button></div>
            </>)}
          </span>
          <button className="btn ghost" style={{ minHeight: 40, padding: '0 12px' }} onClick={() => setDlg('logout')}><Icon name="logout" size={18} />Log out</button>
        </div>
        {androidBanner && (
          <div className="banner"><span>The Android app works better on your phone.{config.downloadUrl && <> <a className="link" href={config.downloadUrl}>Get the app</a></>}</span><button className="icon-btn" aria-label="Dismiss" onClick={() => { localStorage.setItem('dt_android_banner', '1'); setAndroidBanner(false); }}><Icon name="close" size={18} /></button></div>
        )}
        {notifBanner && (
          <div className="banner"><span>Get alerts for new messages while Daily Talk is open?</span>
            <button className="btn" style={{ minHeight: 36 }} onClick={async () => { await Notification.requestPermission(); localStorage.setItem('dt_notif_banner', '1'); setNotifBanner(false); }}>Turn on</button>
            <button className="icon-btn" aria-label="Dismiss" onClick={() => { localStorage.setItem('dt_notif_banner', '1'); setNotifBanner(false); }}><Icon name="close" size={18} /></button></div>
        )}
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'chats'} className={`tab ${tab === 'chats' ? 'on' : ''}`} onClick={() => setTab('chats')}>Chats</button>
          <button role="tab" aria-selected={tab === 'status'} className={`tab ${tab === 'status' ? 'on' : ''}`} onClick={() => setTab('status')}>Status</button>
        </div>
        {tab === 'chats' && <label className="search"><Icon name="search" /><input type="search" placeholder="Search chats" aria-label="Search chats" value={query} onChange={(e) => setQuery(e.target.value)} /></label>}
        {tab === 'chats'
          ? <ChatList me={me} entries={entries} infos={infos} contacts={contacts} selected={route.kind === 'chat' ? route.id : undefined} onOpen={openChat} onCall={startCall} query={query} />
          : <StatusTab me={me} contacts={contacts} />}
        <nav className="bottom" aria-label="Main">
          <button className={tab === 'chats' ? 'on' : ''} onClick={() => setTab('chats')}><Icon name="chat" />Chats</button>
          <button className={tab === 'status' ? 'on' : ''} onClick={() => setTab('status')}><Icon name="status" />Status</button>
          <button onClick={() => go('#/settings')}><Icon name="settings" />Settings</button>
        </nav>
      </aside>

      <main className="right">
        {route.kind === 'chat' && <div className="slide-in" key={route.id} style={{ display: 'flex', width: '100%', minWidth: 0 }}><ChatView chatId={route.id} me={me} contacts={contacts} showBack={phone} onBack={close} onCall={startCall} /></div>}
        {route.kind === 'settings' && <div className="slide-in" style={{ display: 'flex', width: '100%' }}><Settings me={me} showBack={phone} onBack={close} onLogout={() => setDlg('logout')} /></div>}
        {route.kind === 'none' && (
          <div className="welcome">
            <img src="./logo-icon.png" alt="" />
            <h2>Welcome to Daily Talk</h2>
            <p className="note">Chat, share and stay in touch with your friends, family and colleagues.</p>
            <div className="btns"><button className="btn ghost" onClick={() => setDlg('chat')}>Add a number</button><button className="btn" onClick={() => setDlg('chat')}>Start a chat</button></div>
          </div>
        )}
      </main>

      {dlg === 'chat' && <AddChatDialog me={me} onClose={() => setDlg(null)} onOpen={(id) => { setTab('chats'); openChat(id); }} />}
      {dlg === 'group' && <AddGroupDialog me={me} onClose={() => setDlg(null)} onOpen={(id) => { setTab('chats'); openChat(id); }} />}
      {dlg === 'account' && <AccountDialog me={me} onClose={() => setDlg(null)} onSettings={() => go('#/settings')} onLogout={() => setDlg('logout')} />}
      {dlg === 'logout' && <LogoutConfirm onYes={logout} onNo={() => setDlg(null)} />}
      {call.ui.phase !== 'idle' && <CallOverlay ui={call.ui} name={peer.name || 'Calling…'} photo={peer.photo} onAccept={call.accept} onDecline={call.decline} onEnd={call.end} onMute={call.toggleMute} onCam={call.toggleCam} />}
      {call.ui.notice && call.ui.phase === 'idle' && <div className="toast" role="status">{call.ui.notice}</div>}
    </div>
  );
}
