import { useState } from 'react';
import { addMembers, blockContact, unblockContact, deleteContact, getProfile, hideConversation, leaveGroup, renameGroup, saveContact } from '../lib/db';
import { formatNumber } from '../lib/number';
import { useEffect } from 'react';
import type { Profile } from '../lib/types';
import type { CallType } from '../lib/calls';
import type { ChatInfo } from './chatinfo';
import { Confirm, Icon, Sheet, useToast } from './ui';

type Dlg = null | 'block' | 'rename' | 'manage' | 'delnum' | 'delchat' | 'group' | 'leave';

/** The three-dot menu used on chat rows and in the chat header. */
export function ChatMenu({ info, me, onCall, onGone, align }: { info: ChatInfo; me: Profile; onCall?: (t: CallType) => void; onGone?: () => void; align?: 'left' | 'right' }) {
  const [open, setOpen] = useState(false);
  const [dlg, setDlg] = useState<Dlg>(null);
  const toast = useToast();
  if (info.type === 'self') return null;
  const direct = info.type === 'direct';
  const blockedByMe = info.blockedBy.includes(me.uid);
  const item = (icon: string, label: string, fn: () => void, red?: boolean) => (
    <button className={red ? 'red' : ''} onClick={() => { setOpen(false); fn(); }}><Icon name={icon} />{label}</button>
  );
  return (
    <span style={{ position: 'relative' }} onClick={(e) => e.stopPropagation()}>
      <button className="icon-btn" aria-label="More options" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="more" /></button>
      {open && (
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 29 }} onClick={() => setOpen(false)} />
          <div className="menu" role="menu" style={align === 'left' ? { left: 0, right: 'auto' } : undefined}>
            {direct && onCall && item('phone', 'Voice call', () => onCall('voice'))}
            {direct && onCall && item('video', 'Video call', () => onCall('video'))}
            {direct && info.otherUid && item('close', blockedByMe ? 'Unblock contact' : 'Block contact', () => setDlg('block'), !blockedByMe)}
            {direct && item('edit', 'Rename contact', () => setDlg('rename'))}
            {direct && item('user', 'Manage saved number', () => setDlg('manage'))}
            {direct && info.saved && item('trash', 'Delete saved number', () => setDlg('delnum'), true)}
            {item('trash', 'Delete conversation', () => setDlg('delchat'), true)}
            {!direct && item('users', 'Group details', () => setDlg('group'))}
            {!direct && item('logout', 'Leave group', () => setDlg('leave'), true)}
          </div>
        </>
      )}
      {(dlg === 'rename' || dlg === 'manage') && info.otherNumber && (
        <NameDialog info={info} me={me} showNumber={dlg === 'manage'} onClose={() => setDlg(null)} />
      )}
      {dlg === 'block' && info.otherUid && (
        <Confirm title={blockedByMe ? 'Unblock this contact?' : 'Block this contact?'}
          text={blockedByMe ? 'You will both be able to send messages and call again, and they can see your statuses again.' : 'Nobody can send new messages or start calls in this chat while it is blocked, and they will not see your statuses. Old messages stay. You can unblock any time from this menu.'}
          action={blockedByMe ? 'Unblock' : 'Block'} danger={!blockedByMe}
          onNo={() => setDlg(null)}
          onYes={async () => {
            setDlg(null);
            try {
              if (blockedByMe) await unblockContact(info.id, me.uid, info.otherUid as string); else await blockContact(info.id, me.uid, info.otherUid as string);
              toast(blockedByMe ? 'Contact unblocked' : 'Contact blocked');
            } catch { toast('Could not do that. Try again.'); }
          }} />
      )}
      {dlg === 'delnum' && info.otherNumber && (
        <Confirm title="Delete saved number?" text={`The name saved for ${formatNumber(info.otherNumber)} will be removed. The chat stays, and the number shows instead of the name.`} action="Delete" danger
          onNo={() => setDlg(null)} onYes={async () => { setDlg(null); try { await deleteContact(me.uid, info.otherNumber as string); toast('Saved number deleted'); } catch { toast('Could not delete. Try again.'); } }} />
      )}
      {dlg === 'delchat' && (
        <Confirm title="Delete conversation?" text="This hides the conversation for you only. The other person keeps it, and your contact is not deleted. It comes back if a new message arrives." action="Delete" danger
          onNo={() => setDlg(null)} onYes={async () => { setDlg(null); try { await hideConversation(me.uid, info.id); onGone?.(); } catch { toast('Could not delete. Try again.'); } }} />
      )}
      {dlg === 'leave' && (
        <Confirm title="Leave this group?" text="You will stop getting messages from this group. An admin can add you back." action="Leave" danger
          onNo={() => setDlg(null)} onYes={async () => { setDlg(null); try { await leaveGroup(info.id, me.uid); onGone?.(); } catch { toast('Could not leave. Try again.'); } }} />
      )}
      {dlg === 'group' && <GroupDetails info={info} me={me} onClose={() => setDlg(null)} />}
    </span>
  );
}

function NameDialog({ info, me, showNumber, onClose }: { info: ChatInfo; me: Profile; showNumber: boolean; onClose: () => void }) {
  const [name, setName] = useState(info.saved ? info.title : '');
  const [err, setErr] = useState('');
  const toast = useToast();
  async function save() {
    if (!name.trim()) return setErr('Please type a name.');
    try { await saveContact(me.uid, info.otherNumber as string, name); toast('Saved'); onClose(); } catch { setErr('Could not save. Try again.'); }
  }
  return (
    <Sheet title={showNumber ? 'Saved number' : 'Rename contact'} onClose={onClose}>
      {showNumber && <div className="numbox" aria-label="Number">{formatNumber(info.otherNumber as string)}</div>}
      <div className="field"><label htmlFor="cn">Name</label><input id="cn" className="input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} autoFocus /></div>
      {err && <div className="err" role="alert">{err}</div>}
      <div className="actions"><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>Save</button></div>
    </Sheet>
  );
}

function GroupDetails({ info, me, onClose }: { info: ChatInfo; me: Profile; onClose: () => void }) {
  const [members, setMembers] = useState<Array<Profile | null>>([]);
  const [title, setTitle] = useState(info.title);
  const [nums, setNums] = useState('');
  const [err, setErr] = useState('');
  const toast = useToast();
  useEffect(() => { Promise.all(info.memberIds.map(getProfile)).then(setMembers); }, [info.memberIds.join(',')]);
  async function rename() {
    if (!title.trim()) return setErr('The group needs a name.');
    try { await renameGroup(info.id, title); toast('Group renamed'); } catch { setErr('Only admins can rename the group.'); }
  }
  async function add() {
    const list = nums.split(/[\s,;]+/).filter(Boolean);
    if (!list.length) return setErr('Type one or more numbers.');
    try { await addMembers(info.id, list); setNums(''); setErr(''); toast('Members added'); } catch (e) { setErr((e as Error).message.includes('PERMISSION') ? 'Only admins can add members.' : (e as Error).message); }
  }
  return (
    <Sheet title="Group details" onClose={onClose}>
      {info.isAdmin ? (
        <div className="field"><label htmlFor="gt">Group name</label>
          <div style={{ display: 'flex', gap: 8 }}><input id="gt" className="input" value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} /><button className="btn" onClick={rename}>Save</button></div></div>
      ) : <p><b>{info.title}</b></p>}
      <p className="note">{info.memberIds.length} members</p>
      <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {members.map((m, i) => (
          <li key={info.memberIds[i]} style={{ padding: '8px 0', display: 'flex', justifyContent: 'space-between' }}>
            <span>{m ? (m.uid === me.uid ? `You (${formatNumber(m.number)})` : formatNumber(m.number)) : '…'}</span>
            {info.meta?.admins?.[info.memberIds[i]] && <span className="badge" style={{ background: 'var(--yellow)', color: 'var(--cocoa)' }}>Admin</span>}
          </li>
        ))}
      </ul>
      {info.isAdmin && (
        <div className="field"><label htmlFor="am">Add members (numbers)</label>
          <div style={{ display: 'flex', gap: 8 }}><input id="am" className="input" inputMode="numeric" placeholder="12345 67890, …" value={nums} onChange={(e) => setNums(e.target.value)} /><button className="btn" onClick={add}>Add</button></div></div>
      )}
      {err && <div className="err" role="alert">{err}</div>}
      <div className="actions"><button className="btn ghost" onClick={onClose}>Close</button></div>
    </Sheet>
  );
}
