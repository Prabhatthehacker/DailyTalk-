import { useState } from 'react';
import { deleteAccount } from '../lib/db';
import { formatNumber } from '../lib/number';
import type { Profile } from '../lib/types';
import { Confirm, copyText, Icon, useToast } from './ui';

export function Settings({ me, showBack, onBack, onLogout }: { me: Profile; showBack: boolean; onBack: () => void; onLogout: () => void }) {
  const toast = useToast();
  const [delAsk, setDelAsk] = useState(false);
  const [perm, setPerm] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'denied');
  async function del() {
    setDelAsk(false);
    try { await deleteAccount(me); } catch (e) {
      const code = (e as { code?: string }).code;
      toast(code === 'auth/requires-recent-login' ? 'For safety, log out, sign in again, then delete your account.' : 'Could not delete the account. Try again.');
    }
  }
  return (
    <div className="chat" style={{ overflowY: 'auto' }}>
      <header className="chat-head">
        {showBack && <button className="back" aria-label="Back" onClick={onBack}><Icon name="back" /></button>}
        <div className="t"><b>Settings</b></div>
      </header>
      <div className="section"><h3 style={{ margin: '10px 12px 0' }}>Account</h3>
        <div className="srow"><div><div>{me.name}</div><div className="note">{me.email}</div></div></div>
        <div className="srow"><div className="numbox" style={{ flex: 1 }}>{formatNumber(me.number)}</div>
          <button className="btn" onClick={async () => toast((await copyText(me.number)) ? 'Number copied' : 'Could not copy')}>Copy</button></div>
        <p className="note" style={{ padding: '0 12px' }}>Write this number down. It is set once and can never be changed.</p>
        <button className="srow" style={{ color: 'var(--danger)' }} onClick={() => setDelAsk(true)}>Delete my account <Icon name="trash" /></button>
      </div>
      <div className="section"><h3 style={{ margin: '10px 12px 0' }}>Notifications</h3>
        <div className="srow"><span>Alerts while Daily Talk is open: {perm === 'granted' ? 'on' : perm === 'denied' ? 'blocked' : 'off'}</span>
          {typeof Notification !== 'undefined' && perm === 'default' && <button className="btn" onClick={async () => setPerm(await Notification.requestPermission())}>Turn on</button>}</div>
        <p className="note" style={{ padding: '0 12px' }}>Alerts only appear while the app is running. Real push notifications need a server and are not included.</p></div>
      <div className="section"><h3 style={{ margin: '10px 12px 0' }}>Privacy</h3>
        <p style={{ padding: '0 12px' }}>Chats are stored in the app's database and are not end-to-end encrypted. Only people in a chat can read it. To block someone, open the three-dot menu on their chat and choose Block contact.</p></div>
      <div className="section"><h3 style={{ margin: '10px 12px 0' }}>Storage &amp; data</h3>
        <p style={{ padding: '0 12px' }}>Photos, videos and voice messages go to a public file host (catbox.moe). Their links are public and cannot be deleted.</p>
        <button className="srow" onClick={() => { localStorage.removeItem('dt_media_ok'); toast('You will see the media warning again next time.'); }}>Show the media warning again</button></div>
      <div className="section"><h3 style={{ margin: '10px 12px 0' }}>Help &amp; support</h3>
        <p style={{ padding: '0 12px' }}>Start a chat by typing someone's Daily Talk number (Add, then Add a chat). Calls are one-to-one only.</p></div>
      <div style={{ padding: '4px 14px 40px' }}><button className="btn danger" style={{ width: '100%' }} onClick={onLogout}><Icon name="logout" /> Log out</button></div>
      {delAsk && <Confirm title="Delete your account?" text="This removes your profile, your number, your contacts and your chat list. Messages you sent stay in other people's chats. This cannot be undone." action="Delete account" danger onYes={del} onNo={() => setDelAsk(false)} />}
    </div>
  );
}
