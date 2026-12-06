// Run with the Realtime Database emulator:
//   npx firebase-tools emulators:exec --only database --project demo-dailytalk "npm test"
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { ref, set, get, update, remove } from 'firebase/database';
import { readFileSync } from 'node:fs';
import { test, before, after, beforeEach } from 'node:test';

let env;
before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-dailytalk', database: { rules: readFileSync(new URL('../database.rules.json', import.meta.url), 'utf8') } });
});
after(() => env?.cleanup());
beforeEach(() => env.clearDatabase());

const as = (uid) => env.authenticatedContext(uid).database();
const anon = () => env.unauthenticatedContext().database();
const seed = (fn) => env.withSecurityRulesDisabled((ctx) => fn(ctx.database()));
const now = () => Date.now();
const direct = (id = 'alice_bob') => seed((d) => update(ref(d), { [`chats/${id}/type`]: 'direct', [`chats/${id}/members`]: { alice: true, bob: true } }));
const CAT = 'https://files.catbox.moe/abc123.jpg';

test('sign-in is required', async () => {
  await assertFails(get(ref(anon(), 'users/alice')));
  await assertFails(set(ref(anon(), 'phoneIndex/1234567890'), 'alice'));
});

test('numbers are unique, create-only and well formed', async () => {
  await assertSucceeds(set(ref(as('alice'), 'phoneIndex/1234567890'), 'alice'));
  await assertFails(set(ref(as('bob'), 'phoneIndex/1234567890'), 'bob'));
  await assertFails(set(ref(as('alice'), 'phoneIndex/1234567890'), 'alice'));
  await assertFails(set(ref(as('bob'), 'phoneIndex/1234567890'), 'bob'));
  await assertFails(set(ref(as('bob'), 'phoneIndex/0123456789'), 'bob'));
  await assertFails(set(ref(as('bob'), 'phoneIndex/12345'), 'bob'));
  await assertFails(set(ref(as('bob'), 'phoneIndex/9876543210'), 'alice')); // cannot register for someone else
  await assertFails(remove(ref(as('bob'), 'phoneIndex/1234567890'))); // cannot free someone else's number
});

test('a profile number can never change', async () => {
  await seed((d) => set(ref(d, 'users/alice'), { name: 'A', number: '1234567890' }));
  await assertFails(set(ref(as('alice'), 'users/alice/number'), '1111111111'));
  await assertSucceeds(set(ref(as('alice'), 'users/alice/name'), 'Alice'));
  await assertFails(set(ref(as('bob'), 'users/alice/name'), 'Hacked'));
});

test('only members read chats; creation must include the creator', async () => {
  await assertSucceeds(update(ref(as('alice')), { 'chats/alice_bob/type': 'direct', 'chats/alice_bob/members': { alice: true, bob: true } }));
  await assertSucceeds(get(ref(as('bob'), 'chats/alice_bob')));
  await assertFails(get(ref(as('mallory'), 'chats/alice_bob')));
  await assertFails(update(ref(as('mallory')), { 'chats/x_y/type': 'direct', 'chats/x_y/members': { alice: true, bob: true } }));
});

test('a chat with only yourself is allowed', async () => {
  await assertSucceeds(update(ref(as('alice')), { 'chats/self_alice/type': 'self', 'chats/self_alice/members': { alice: true } }));
  await assertSucceeds(set(ref(as('alice'), 'chats/self_alice/messages/m1'), { from: 'alice', kind: 'text', text: 'note', at: now() }));
  await assertFails(get(ref(as('bob'), 'chats/self_alice')));
});

test('messages: members only, no spoofing, valid kinds and hosts', async () => {
  await direct();
  const m = (id, v) => set(ref(as('alice'), `chats/alice_bob/messages/${id}`), v);
  await assertSucceeds(m('a', { from: 'alice', kind: 'text', text: 'hi', at: now() }));
  await assertSucceeds(m('b', { from: 'alice', kind: 'image', url: CAT, at: now() }));
  await assertSucceeds(m('c', { from: 'alice', kind: 'video', url: 'https://files.catbox.moe/v.mp4', at: now() }));
  await assertSucceeds(m('d', { from: 'alice', kind: 'audio', url: 'https://files.catbox.moe/v.webm', at: now() }));
  await assertSucceeds(m('file', { from: 'alice', kind: 'file', url: 'https://files.catbox.moe/doc.pdf', at: now() }));
  await assertSucceeds(m('e', { from: 'alice', kind: 'gif', url: 'https://media2.giphy.com/media/x/200.gif', at: now() }));
  await assertFails(m('f', { from: 'bob', kind: 'text', text: 'spoof', at: now() }));
  await assertFails(m('g', { from: 'alice', kind: 'sticker', text: 'x', at: now() }));
  await assertFails(m('h', { from: 'alice', kind: 'image', url: 'https://evil.com/a.jpg', at: now() }));
  await assertFails(m('i', { from: 'alice', kind: 'gif', url: CAT, at: now() }));
  await assertFails(m('j', { from: 'alice', kind: 'text', text: '', at: now() }));
  await assertFails(m('k', { from: 'alice', kind: 'text', text: 'x'.repeat(4001), at: now() }));
  await assertFails(m('a', { from: 'alice', kind: 'text', text: 'overwrite', at: now() }));
  await assertFails(set(ref(as('mallory'), 'chats/alice_bob/messages/z'), { from: 'mallory', kind: 'text', text: 'hi', at: now() }));
  await assertFails(get(ref(as('mallory'), 'chats/alice_bob/messages')));
  await assertSucceeds(get(ref(as('bob'), 'chats/alice_bob/messages')));
});

test('read receipts are only for yourself', async () => {
  await direct();
  await assertFails(set(ref(as('bob'), 'chats/alice_bob/reads/alice'), now()));
  await assertSucceeds(set(ref(as('bob'), 'chats/alice_bob/reads/bob'), now()));
});

test('groups: only admins rename or add; members can leave', async () => {
  await assertSucceeds(update(ref(as('alice')), { 'chats/g_1/type': 'group', 'chats/g_1/title': 'Team', 'chats/g_1/admins/alice': true, 'chats/g_1/members': { alice: true, bob: true } }));
  await assertFails(set(ref(as('bob'), 'chats/g_1/title'), 'Mine now'));
  await assertSucceeds(set(ref(as('alice'), 'chats/g_1/title'), 'Team A'));
  await assertFails(set(ref(as('bob'), 'chats/g_1/members/carol'), true));
  await assertSucceeds(set(ref(as('alice'), 'chats/g_1/members/carol'), true));
  await assertFails(set(ref(as('bob'), 'chats/g_1/admins/bob'), true));
  await assertSucceeds(remove(ref(as('carol'), 'chats/g_1/members/carol')));
  await assertFails(remove(ref(as('bob'), 'chats/g_1/members/alice')));
});

test('statuses: audience-only, expiry enforced, limits, author delete', async () => {
  await seed((d) => update(ref(d), { 'friends/alice/bob': true, 'friends/bob/alice': true }));
  const ok = { kind: 'text', text: 'hello', createdAt: now(), expiresAt: now() + 3600_000 };
  await assertSucceeds(set(ref(as('alice'), 'statuses/alice/s1'), ok));
  await assertSucceeds(set(ref(as('alice'), 'statusIndex/alice/s1'), ok.expiresAt));
  await assertFails(set(ref(as('alice'), 'statuses/alice/s2'), { ...ok, expiresAt: now() + 3 * 86400_000 }));
  await assertFails(set(ref(as('bob'), 'statuses/alice/s3'), ok)); // not the author
  const items = (n, url = CAT) => Object.fromEntries(Array.from({ length: n }, (_, i) => [String(i), { kind: 'image', url, caption: 'c' }]));
  await assertSucceeds(set(ref(as('alice'), 'statuses/alice/m10'), { kind: 'media', createdAt: now(), expiresAt: now() + 3600_000, items: items(10) }));
  await assertFails(set(ref(as('alice'), 'statuses/alice/m11'), { kind: 'media', createdAt: now(), expiresAt: now() + 3600_000, items: items(11) }));
  await assertFails(set(ref(as('alice'), 'statuses/alice/mx'), { kind: 'media', createdAt: now(), expiresAt: now() + 3600_000, items: items(1, 'https://evil.com/a.jpg') }));
  await assertFails(set(ref(as('alice'), 'statuses/alice/m0'), { kind: 'media', createdAt: now(), expiresAt: now() + 3600_000, items: {} }));
  await assertSucceeds(get(ref(as('bob'), 'statuses/alice/s1')));
  await assertFails(get(ref(as('mallory'), 'statuses/alice/s1')));
  await assertSucceeds(get(ref(as('bob'), 'statusIndex/alice')));
  await assertFails(get(ref(as('mallory'), 'statusIndex/alice')));
  // expired
  await seed((d) => set(ref(d, 'statuses/alice/old'), { kind: 'text', text: 'old', createdAt: now() - 90_000_000, expiresAt: now() - 1000 }));
  await assertFails(get(ref(as('bob'), 'statuses/alice/old')));
  await assertFails(get(ref(as('alice'), 'statuses/alice/old')));
  await assertSucceeds(remove(ref(as('bob'), 'statuses/alice/old'))); // anyone may delete an expired one
  await assertFails(remove(ref(as('bob'), 'statuses/alice/s1')));
  await assertSucceeds(remove(ref(as('alice'), 'statuses/alice/s1')));
  // views
  await assertSucceeds(set(ref(as('bob'), 'statusViews/alice/m10/bob'), true));
  await assertFails(set(ref(as('mallory'), 'statusViews/alice/m10/mallory'), true));
  await assertSucceeds(get(ref(as('alice'), 'statusViews/alice/m10')));
  await assertFails(get(ref(as('bob'), 'statusViews/alice/m10')));
});

test('blocking stops messages and calls, only the blocker can unblock', async () => {
  await direct();
  const msg = (u, id) => set(ref(as(u), `chats/alice_bob/messages/${id}`), { from: u, kind: 'text', text: 'hi', at: now() });
  await assertSucceeds(set(ref(as('bob'), 'chats/alice_bob/blockedBy/bob'), true));
  await assertFails(set(ref(as('alice'), 'chats/alice_bob/blockedBy/bob'), true)); // cannot block on someone else's behalf
  await assertFails(set(ref(as('mallory'), 'chats/alice_bob/blockedBy/mallory'), true));
  await assertFails(msg('alice', 'b1'));
  await assertFails(msg('bob', 'b2'));
  await assertFails(set(ref(as('alice'), 'calls/cb'), { from: 'alice', to: 'bob', type: 'voice', state: 'ringing', createdAt: now() }));
  await assertFails(remove(ref(as('alice'), 'chats/alice_bob/blockedBy/bob')));
  await assertSucceeds(remove(ref(as('bob'), 'chats/alice_bob/blockedBy/bob')));
  await assertSucceeds(msg('alice', 'b3'));
});

test('calls and incoming-call markers are for the two people only', async () => {
  const call = { from: 'alice', to: 'bob', type: 'video', state: 'ringing', createdAt: now() };
  await assertSucceeds(set(ref(as('alice'), 'calls/c1'), call));
  await assertSucceeds(set(ref(as('alice'), 'incomingCalls/bob/c1'), true));
  await assertFails(get(ref(as('mallory'), 'calls/c1')));
  await assertSucceeds(get(ref(as('bob'), 'calls/c1')));
  await assertSucceeds(update(ref(as('bob'), 'calls/c1'), { state: 'declined' }));
  await assertFails(update(ref(as('mallory'), 'calls/c1'), { state: 'ended' }));
  await assertSucceeds(set(ref(as('bob'), 'calls/c1/candidates/bob/k1'), { candidate: 'x' }));
  await assertFails(set(ref(as('mallory'), 'calls/c1/candidates/mallory/k1'), { candidate: 'x' }));
  await assertFails(get(ref(as('alice'), 'incomingCalls/bob')));
  await assertFails(set(ref(as('mallory'), 'incomingCalls/bob/c9'), true));
  await assertFails(set(ref(as('alice'), 'calls/c2'), { from: 'alice', to: 'bob', type: 'sms' }));
});
