import { ref, get, set, update, remove, push, onValue } from 'firebase/database';
import { db } from '../firebase';
import type { Status, StatusItem } from './types';

const DAY = 24 * 60 * 60 * 1000;

export async function postStatus(uid: string, s: { kind: 'text'; text: string; bg: string } | { kind: 'media'; items: StatusItem[] }): Promise<void> {
  const id = push(ref(db, `statuses/${uid}`)).key as string;
  const now = Date.now();
  const body: Record<string, unknown> = { kind: s.kind, createdAt: now, expiresAt: now + DAY - 60000 };
  if (s.kind === 'text') { body.text = s.text; body.bg = s.bg; }
  else body.items = s.items.slice(0, 10).map((i) => (i.caption ? { kind: i.kind, url: i.url, caption: i.caption } : { kind: i.kind, url: i.url }));
  await set(ref(db, `statuses/${uid}/${id}`), body);
  await set(ref(db, `statusIndex/${uid}/${id}`), body.expiresAt);
}

export async function deleteStatus(uid: string, id: string): Promise<void> {
  await remove(ref(db, `statuses/${uid}/${id}`));
  await remove(ref(db, `statusIndex/${uid}/${id}`));
}

/** Reads one person's live statuses and tidies up expired ones (anyone may delete an expired status). */
export async function loadStatuses(ownerUid: string): Promise<Status[]> {
  const out: Status[] = [];
  let idx;
  try { idx = await get(ref(db, `statusIndex/${ownerUid}`)); } catch { return out; }
  const now = Date.now();
  const jobs: Promise<void>[] = [];
  idx.forEach((c) => {
    const id = c.key as string;
    const exp = c.val() as number;
    if (exp <= now) {
      jobs.push(remove(ref(db, `statuses/${ownerUid}/${id}`)).then(() => remove(ref(db, `statusIndex/${ownerUid}/${id}`))).catch(() => {}));
      return;
    }
    jobs.push(get(ref(db, `statuses/${ownerUid}/${id}`)).then((s) => {
      if (!s.exists()) return;
      const v = s.val();
      const items: StatusItem[] | undefined = v.items ? (Object.values(v.items) as StatusItem[]) : undefined;
      out.push({ id, uid: ownerUid, kind: v.kind, text: v.text, bg: v.bg, items, createdAt: v.createdAt, expiresAt: v.expiresAt });
    }).catch(() => {}));
  });
  await Promise.all(jobs);
  return out.sort((a, b) => a.createdAt - b.createdAt);
}

export async function friendUids(me: string): Promise<string[]> {
  const s = await get(ref(db, `friends/${me}`));
  const out: string[] = [];
  s.forEach((c) => { if (c.val() === true) out.push(c.key as string); });
  return out;
}

export const markViewed = (owner: string, id: string, me: string): Promise<void> =>
  set(ref(db, `statusViews/${owner}/${id}/${me}`), true).catch(() => {});

export function watchViews(owner: string, id: string, cb: (n: number) => void): () => void {
  return onValue(ref(db, `statusViews/${owner}/${id}`), (s) => cb(s.numChildren()), () => cb(0));
}

export const JOKES = [
  'I told my phone a joke. It laughed in vibrate mode.',
  'Why did the message cross the network? To get to the other side-bar.',
  'My battery and I have a lot in common. We both die at 1%.',
  'I would tell you a UDP joke, but you might not get it.',
  'Why was the emoji so calm? It had a smiley outlook.',
  'I asked my WiFi for support. It said it was feeling disconnected.',
];
export const STATUS_BACKGROUNDS = ['#FFBE3D', '#F58A1F', '#E8A87C', '#9BC4A0', '#8FB8DE', '#C9A0DC'];
export { update };
