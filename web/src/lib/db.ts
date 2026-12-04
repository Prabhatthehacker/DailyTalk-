import { ref, get, set, update, push, remove, onValue, query, orderByChild, limitToLast } from 'firebase/database';
import { increment } from 'firebase/database';
import { updateProfile, deleteUser } from 'firebase/auth';
import { auth, db } from '../firebase';
import { generateNumber, isValidNumber, normalizeNumber } from './number';
import { lastLabel } from './format';
import type { ChatEntry, ChatMeta, Msg, Payload, Profile } from './types';
import { useEffect, useState } from 'react';

export const directChatId = (a: string, b: string): string => [a, b].sort().join('_');
export const selfChatId = (uid: string): string => `self_${uid}`;

export function withTimeout<T>(p: Promise<T>, ms = 15000): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

/* ---------- accounts and numbers ---------- */

/** Registers a unique number. phoneIndex is create-only, so a taken number is refused and we retry. */
export async function registerNumber(uid: string): Promise<string> {
  for (let i = 0; i < 12; i++) {
    const n = generateNumber();
    try {
      await set(ref(db, `phoneIndex/${n}`), uid);
      return n;
    } catch { /* taken - try another */ }
  }
  throw new Error('Could not create your Daily Talk number. Please try again.');
}

export async function ensureProfile(): Promise<Profile> {
  const u = auth.currentUser;
  if (!u) throw new Error('Not signed in');
  const snap = await get(ref(db, `users/${u.uid}`));
  if (snap.exists()) return { uid: u.uid, ...(snap.val() as Omit<Profile, 'uid'>) };
  const number = await registerNumber(u.uid);
  const name = u.displayName || (u.email ? u.email.split('@')[0] : 'Me');
  const data: Record<string, unknown> = { name, number, createdAt: Date.now() };
  if (u.email) data.email = u.email;
  if (u.photoURL) data.photo = u.photoURL;
  await set(ref(db, `users/${u.uid}`), data);
  await ensureSelfChat(u.uid);
  return { uid: u.uid, name, number, email: u.email ?? undefined, photo: u.photoURL ?? undefined };
}

export async function ensureSelfChat(uid: string): Promise<void> {
  const id = selfChatId(uid);
  const mine = await get(ref(db, `userChats/${uid}/${id}`));
  if (mine.exists()) return;
  try { await update(ref(db), { [`chats/${id}/type`]: 'self', [`chats/${id}/members`]: { [uid]: true } }); } catch { /* already there */ }
  await set(ref(db, `userChats/${uid}/${id}`), { lastAt: 0, unread: 0 });
}

export async function renameMe(uid: string, name: string): Promise<void> {
  await set(ref(db, `users/${uid}/name`), name);
  if (auth.currentUser) await updateProfile(auth.currentUser, { displayName: name });
}

export async function deleteAccount(me: Profile): Promise<void> {
  const uid = me.uid;
  const idx = await get(ref(db, `statusIndex/${uid}`));
  const ups: Record<string, null> = {};
  idx.forEach((c) => { ups[`statuses/${uid}/${c.key}`] = null; });
  await update(ref(db), ups);
  await Promise.all([
    remove(ref(db, `statusIndex/${uid}`)), remove(ref(db, `contacts/${uid}`)),
    remove(ref(db, `userChats/${uid}`)), remove(ref(db, `friends/${uid}`)),
  ]);
  await remove(ref(db, `phoneIndex/${me.number}`));
  await remove(ref(db, `users/${uid}`));
  if (auth.currentUser) await deleteUser(auth.currentUser); // may ask the user to sign in again first
}

/* ---------- lookups ---------- */

const profileCache = new Map<string, Promise<Profile | null>>();
export function getProfile(uid: string): Promise<Profile | null> {
  let p = profileCache.get(uid);
  if (!p) {
    p = get(ref(db, `users/${uid}`)).then((s) => (s.exists() ? { uid, ...(s.val() as Omit<Profile, 'uid'>) } : null));
    profileCache.set(uid, p);
  }
  return p;
}
export const forgetProfile = (uid: string): void => { profileCache.delete(uid); };

export async function findByNumber(raw: string): Promise<Profile | null> {
  const n = normalizeNumber(raw);
  if (!isValidNumber(n)) throw new Error('A Daily Talk number has 10 digits.');
  const s = await get(ref(db, `phoneIndex/${n}`));
  if (!s.exists()) return null;
  return getProfile(s.val() as string);
}

export async function getMeta(chatId: string): Promise<ChatMeta | null> {
  try {
    const s = await get(ref(db, `chats/${chatId}`));
    if (!s.exists()) return null;
    const v = s.val();
    return { type: v.type, members: v.members ?? {}, admins: v.admins, title: v.title, blockedBy: v.blockedBy };
  } catch { return null; }
}

/* ---------- chats ---------- */

async function linkChat(chatId: string, uids: string[], extra: Record<string, unknown> = {}): Promise<void> {
  const ups: Record<string, unknown> = {};
  for (const u of uids) ups[`userChats/${u}/${chatId}`] = { lastAt: Date.now(), unread: 0, hidden: false, ...extra };
  await update(ref(db), ups);
}

export async function openDirect(me: Profile, rawNumber: string): Promise<string> {
  const n = normalizeNumber(rawNumber);
  if (n === me.number) return selfChatId(me.uid);
  const other = await findByNumber(n);
  if (!other) throw new Error('No Daily Talk account has that number. Check the digits and try again.');
  const id = directChatId(me.uid, other.uid);
  const mine = await get(ref(db, `userChats/${me.uid}/${id}`));
  if (mine.exists()) {
    if ((mine.val() as ChatEntry).hidden) await update(ref(db, `userChats/${me.uid}/${id}`), { hidden: false });
    return id;
  }
  try {
    await update(ref(db), { [`chats/${id}/type`]: 'direct', [`chats/${id}/members`]: { [me.uid]: true, [other.uid]: true } });
  } catch { /* the chat may already exist (the other person started it) */ }
  await update(ref(db), { [`friends/${me.uid}/${other.uid}`]: true, [`friends/${other.uid}/${me.uid}`]: true });
  await linkChat(id, [me.uid, other.uid]);
  return id;
}

export async function createGroup(me: Profile, title: string, rawNumbers: string[]): Promise<string> {
  const uids = new Set<string>([me.uid]);
  for (const r of rawNumbers) {
    const p = await findByNumber(r);
    if (!p) throw new Error(`No account has the number ${normalizeNumber(r)}.`);
    uids.add(p.uid);
  }
  const id = `g_${push(ref(db, 'chats')).key}`;
  const members: Record<string, true> = {};
  uids.forEach((u) => { members[u] = true; });
  await update(ref(db), {
    [`chats/${id}/type`]: 'group', [`chats/${id}/title`]: title.trim(),
    [`chats/${id}/admins/${me.uid}`]: true, [`chats/${id}/members`]: members,
  });
  await linkChat(id, [...uids]);
  return id;
}

export async function addMembers(chatId: string, rawNumbers: string[]): Promise<void> {
  const uids: string[] = [];
  for (const r of rawNumbers) {
    const p = await findByNumber(r);
    if (!p) throw new Error(`No account has the number ${normalizeNumber(r)}.`);
    uids.push(p.uid);
  }
  const ups: Record<string, unknown> = {};
  uids.forEach((u) => { ups[`chats/${chatId}/members/${u}`] = true; });
  await update(ref(db), ups);
  await linkChat(chatId, uids);
}

export const renameGroup = (chatId: string, title: string): Promise<void> => set(ref(db, `chats/${chatId}/title`), title.trim());

export async function leaveGroup(chatId: string, uid: string): Promise<void> {
  await remove(ref(db, `chats/${chatId}/members/${uid}`));
  await remove(ref(db, `userChats/${uid}/${chatId}`));
}

/** "Delete conversation" only hides it for me. It never deletes the contact. */
export const hideConversation = (uid: string, chatId: string): Promise<void> => update(ref(db, `userChats/${uid}/${chatId}`), { hidden: true, unread: 0 });

/** Blocking stops new messages and calls in this chat and hides my statuses from that person. */
export const blockContact = (chatId: string, me: string, other: string): Promise<void> =>
  update(ref(db), { [`chats/${chatId}/blockedBy/${me}`]: true, [`friends/${me}/${other}`]: null });

export const unblockContact = (chatId: string, me: string, other: string): Promise<void> =>
  update(ref(db), { [`chats/${chatId}/blockedBy/${me}`]: null, [`friends/${me}/${other}`]: true });

export const saveContact = (uid: string, number: string, name: string): Promise<void> => set(ref(db, `contacts/${uid}/${number}`), { name: name.trim() });
export const deleteContact = (uid: string, number: string): Promise<void> => remove(ref(db, `contacts/${uid}/${number}`));

/* ---------- messages ---------- */

export async function sendMessage(chatId: string, memberIds: string[], me: string, msgId: string, p: Payload): Promise<void> {
  const exists = await get(ref(db, `chats/${chatId}/messages/${msgId}`));
  if (exists.exists()) return; // an earlier attempt actually went through
  const at = Date.now();
  const body: Record<string, unknown> = { from: me, kind: p.kind, at };
  if (p.kind === 'text') body.text = p.text; else body.url = p.url;
  const ups: Record<string, unknown> = { [`chats/${chatId}/messages/${msgId}`]: body };
  const preview = p.kind === 'text' ? p.text.slice(0, 100) : '';
  for (const m of memberIds) {
    const b = `userChats/${m}/${chatId}`;
    ups[`${b}/last`] = preview; ups[`${b}/lastAt`] = at; ups[`${b}/lastKind`] = p.kind; ups[`${b}/hidden`] = false;
    if (m !== me) ups[`${b}/unread`] = increment(1);
  }
  await withTimeout(update(ref(db), ups));
}

export const newMessageId = (chatId: string): string => push(ref(db, `chats/${chatId}/messages`)).key as string;

export async function markRead(chatId: string, me: string): Promise<void> {
  try {
    await set(ref(db, `chats/${chatId}/reads/${me}`), Date.now());
    await update(ref(db, `userChats/${me}/${chatId}`), { unread: 0 });
  } catch { /* offline: not important */ }
}

/* ---------- hooks ---------- */

export function useChatEntries(uid: string): ChatEntry[] {
  const [list, setList] = useState<ChatEntry[]>([]);
  useEffect(() => onValue(ref(db, `userChats/${uid}`), (s) => {
    const out: ChatEntry[] = [];
    s.forEach((c) => { out.push({ id: c.key as string, ...(c.val() as Omit<ChatEntry, 'id'>) }); });
    setList(out);
  }), [uid]);
  return list;
}

export function useContacts(uid: string): Record<string, string> {
  const [map, setMap] = useState<Record<string, string>>({});
  useEffect(() => onValue(ref(db, `contacts/${uid}`), (s) => {
    const m: Record<string, string> = {};
    s.forEach((c) => { m[c.key as string] = (c.val() as { name: string }).name; });
    setMap(m);
  }), [uid]);
  return map;
}

export function useMeta(chatId: string): ChatMeta | null {
  const [meta, setMeta] = useState<ChatMeta | null>(null);
  useEffect(() => {
    setMeta(null);
    return onValue(ref(db, `chats/${chatId}`), (s) => {
      if (!s.exists()) return setMeta(null);
      const v = s.val();
      setMeta({ type: v.type, members: v.members ?? {}, admins: v.admins, title: v.title, blockedBy: v.blockedBy });
    }, () => setMeta(null));
  }, [chatId]);
  return meta;
}

export function useReads(chatId: string): Record<string, number> {
  const [r, setR] = useState<Record<string, number>>({});
  useEffect(() => onValue(ref(db, `chats/${chatId}/reads`), (s) => setR((s.val() as Record<string, number>) ?? {}), () => {}), [chatId]);
  return r;
}

export const PAGE = 30;
export function useMessages(chatId: string, limit: number): { msgs: Msg[]; loaded: boolean } {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    setLoaded(false);
    const q = query(ref(db, `chats/${chatId}/messages`), orderByChild('at'), limitToLast(limit));
    return onValue(q, (s) => {
      const out: Msg[] = [];
      s.forEach((c) => { out.push({ id: c.key as string, ...(c.val() as Omit<Msg, 'id'>) }); });
      out.sort((a, b) => a.at - b.at);
      setMsgs(out); setLoaded(true);
    }, () => setLoaded(true));
  }, [chatId, limit]);
  return { msgs, loaded };
}

export { lastLabel };
