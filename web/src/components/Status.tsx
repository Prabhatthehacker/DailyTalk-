import { useCallback, useEffect, useRef, useState } from 'react';
import { deleteStatus, friendUids, JOKES, loadStatuses, markViewed, postStatus, STATUS_BACKGROUNDS, watchViews } from '../lib/status-data';
import { getProfile } from '../lib/db';
import { contactTitle, listTime } from '../lib/format';
import { kindOfFile, uploadFile, validateFile } from '../lib/media';
import { config } from '../firebase';
import type { Profile, Status, StatusItem } from '../lib/types';
import { Avatar, Icon, Sheet, useToast } from './ui';

interface Person { uid: string; name: string; photo?: string; statuses: Status[] }
interface VItem { sid: string; kind: 'text' | 'image' | 'video'; text?: string; bg?: string; url?: string; caption?: string }

const toItems = (ss: Status[]): VItem[] => ss.flatMap((s) => (s.kind === 'text'
  ? [{ sid: s.id, kind: 'text' as const, text: s.text, bg: s.bg }]
  : (s.items ?? []).map((i) => ({ sid: s.id, kind: i.kind, url: i.url, caption: i.caption }))));

export function StatusTab({ me, contacts }: { me: Profile; contacts: Record<string, string> }) {
  const [people, setPeople] = useState<Person[]>([]);
  const [mine, setMine] = useState<Status[]>([]);
  const [creating, setCreating] = useState(false);
  const [viewing, setViewing] = useState<Person | null>(null);
  const [seen, setSeen] = useState<Record<string, boolean>>(() => { try { return JSON.parse(localStorage.getItem('dt_seen') ?? '{}'); } catch { return {}; } });

  const reload = useCallback(async () => {
    setMine(await loadStatuses(me.uid));
    const friends = await friendUids(me.uid);
    const list: Person[] = [];
    await Promise.all(friends.map(async (u) => {
      const [p, st] = await Promise.all([getProfile(u), loadStatuses(u)]);
      if (p && st.length) list.push({ uid: u, name: contactTitle(contacts[p.number], p.number), photo: p.photo, statuses: st });
    }));
    setPeople(list.sort((a, b) => b.statuses[b.statuses.length - 1].createdAt - a.statuses[a.statuses.length - 1].createdAt));
  }, [me.uid, contacts]);
  useEffect(() => { reload(); }, [reload]);

  const markSeen = (p: Person) => {
    const next = { ...seen, [p.uid]: true }; setSeen(next);
    try { localStorage.setItem('dt_seen', JSON.stringify(next)); } catch { /* ignore */ }
  };

  return (
    <div className="list">
      <div className="row" role="button" tabIndex={0} onClick={() => (mine.length ? setViewing({ uid: me.uid, name: 'My status', photo: me.photo, statuses: mine }) : setCreating(true))}>
        <span className={`ring ${mine.length ? '' : 'seen'}`}><Avatar name={me.name} photo={me.photo} size={48} /></span>
        <div className="mid"><div className="name">My status</div><div className="last">{mine.length ? `${mine.length} update${mine.length > 1 ? 's' : ''} · ${listTime(mine[mine.length - 1].createdAt)}` : 'Tap to add a status'}</div></div>
        <button className="icon-btn" aria-label="Add status" onClick={(e) => { e.stopPropagation(); setCreating(true); }}><Icon name="plus" /></button>
      </div>
      <p className="note" style={{ padding: '10px 14px 2px' }}>Recent updates (disappear after 24 hours)</p>
      {people.map((p) => (
        <div key={p.uid} className="row" role="button" tabIndex={0} onClick={() => setViewing(p)}>
          <span className={`ring ${seen[p.uid] ? 'seen' : ''}`}><Avatar name={p.name} photo={p.photo} size={48} /></span>
          <div className="mid"><div className="name">{p.name}</div><div className="last">{listTime(p.statuses[p.statuses.length - 1].createdAt)}</div></div>
        </div>
      ))}
      {!people.length && <p className="note" style={{ textAlign: 'center', padding: 24 }}>No updates yet. You see statuses from people you chat with.</p>}
      {creating && <CreateStatus me={me} onClose={() => setCreating(false)} onDone={() => { setCreating(false); reload(); }} />}
      {viewing && <Viewer person={viewing} me={me} onClose={() => { if (viewing.uid !== me.uid) markSeen(viewing); setViewing(null); reload(); }} />}
    </div>
  );
}

interface Draft { file: File; preview: string; caption: string }

function CreateStatus({ me, onClose, onDone }: { me: Profile; onClose: () => void; onDone: () => void }) {
  const [mode, setMode] = useState<'text' | 'media'>('text');
  const [text, setText] = useState('');
  const [bg, setBg] = useState(STATUS_BACKGROUNDS[0]);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [cur, setCur] = useState(0);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const toast = useToast();

  function pick(files: File[]) {
    const room = 10 - drafts.length;
    if (files.length > room) toast('You can add up to 10 photos or videos.');
    const ok: Draft[] = [];
    for (const f of files.slice(0, room)) {
      const k = kindOfFile(f); const e = validateFile(f, config.maxUploadMb);
      if (e || (k !== 'image' && k !== 'video')) { toast(e ?? 'Only photos and videos can be a status.'); continue; }
      ok.push({ file: f, preview: URL.createObjectURL(f), caption: '' });
    }
    setDrafts((d) => [...d, ...ok]);
  }
  async function post() {
    setErr('');
    try {
      if (mode === 'text') {
        if (!text.trim()) return setErr('Type something first.');
        setBusy('Posting…'); await postStatus(me.uid, { kind: 'text', text: text.trim(), bg });
      } else {
        if (!drafts.length) return setErr('Pick at least one photo or video.');
        localStorage.setItem('dt_media_ok', '1');
        const items: StatusItem[] = [];
        for (let i = 0; i < drafts.length; i++) {
          setBusy(`Uploading ${i + 1} of ${drafts.length}…`);
          const url = await uploadFile(drafts[i].file);
          items.push({ kind: kindOfFile(drafts[i].file) as 'image' | 'video', url, caption: drafts[i].caption.trim() || undefined });
        }
        setBusy('Posting…'); await postStatus(me.uid, { kind: 'media', items });
      }
      toast('Status posted'); onDone();
    } catch (e) { setErr((e as Error).message.includes('PERMISSION') ? 'Could not post. Please try again.' : (e as Error).message); setBusy(''); }
  }
  const d = drafts[cur];
  return (
    <Sheet title="New status" onClose={onClose}>
      <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
        <button className={`tab ${mode === 'text' ? 'on' : ''}`} onClick={() => setMode('text')}>Text</button>
        <button className={`tab ${mode === 'media' ? 'on' : ''}`} onClick={() => setMode('media')}>Photos & videos</button>
      </div>
      {mode === 'text' ? (
        <>
          <textarea className="input" rows={4} maxLength={700} style={{ padding: 12, background: bg, fontWeight: 800 }} aria-label="Status text" placeholder="What's on your mind?" value={text} onChange={(e) => setText(e.target.value)} />
          <div style={{ display: 'flex', gap: 8, margin: '10px 0', alignItems: 'center', flexWrap: 'wrap' }}>
            {STATUS_BACKGROUNDS.map((c) => <button key={c} aria-label={`Background ${c}`} onClick={() => setBg(c)} style={{ width: 30, height: 30, borderRadius: '50%', background: c, border: bg === c ? '3px solid var(--cocoa)' : '3px solid transparent' }} />)}
            <button className="btn ghost" style={{ minHeight: 36 }} onClick={() => setText(JOKES[Math.floor(Math.random() * JOKES.length)])}>😄 Joke</button>
          </div>
        </>
      ) : (
        <>
          <label className="btn ghost" style={{ cursor: 'pointer' }}><Icon name="image" /> Add photos or videos ({drafts.length}/10)
            <input hidden type="file" accept="image/*,video/*" multiple onChange={(e) => { pick(Array.from(e.target.files ?? [])); e.target.value = ''; }} /></label>
          {d && (
            <>
              <div style={{ margin: '10px 0', textAlign: 'center' }}>{kindOfFile(d.file) === 'video' ? <video src={d.preview} controls style={{ maxWidth: '100%', maxHeight: 240, borderRadius: 12 }} /> : <img src={d.preview} alt="Selected" style={{ maxWidth: '100%', maxHeight: 240, borderRadius: 12 }} />}</div>
              <input className="input" placeholder="Add a caption" aria-label="Caption" maxLength={500} value={d.caption} onChange={(e) => setDrafts((all) => all.map((x, i) => (i === cur ? { ...x, caption: e.target.value } : x)))} />
              <div className="thumbs">
                {drafts.map((x, i) => (
                  <button key={x.preview} className={i === cur ? 'on' : ''} aria-label={`Item ${i + 1}`} onClick={() => setCur(i)}>
                    {kindOfFile(x.file) === 'video' ? <video src={x.preview} muted /> : <img src={x.preview} alt="" />}
                  </button>
                ))}
              </div>
              <button className="btn ghost" style={{ minHeight: 36 }} onClick={() => { setDrafts((all) => all.filter((_, i) => i !== cur)); setCur(0); }}><Icon name="trash" size={18} /> Remove this one</button>
            </>
          )}
          <p className="note">Files are uploaded to a public host (catbox.moe). Links are public and cannot be deleted.</p>
        </>
      )}
      {err && <div className="err" role="alert">{err}</div>}
      <div className="actions"><button className="btn ghost" onClick={onClose} disabled={!!busy}>Cancel</button><button className="btn" onClick={post} disabled={!!busy}>{busy || 'Post status'}</button></div>
    </Sheet>
  );
}

function Viewer({ person, me, onClose }: { person: Person; me: Profile; onClose: () => void }) {
  const [items, setItems] = useState<VItem[]>(() => toItems(person.statuses));
  const [idx, setIdx] = useState(0);
  const [pct, setPct] = useState(0);
  const [views, setViews] = useState(0);
  const [confirmDel, setConfirmDel] = useState(false);
  const own = person.uid === me.uid;
  const it = items[idx];
  const next = useCallback(() => setIdx((i) => { if (i + 1 >= items.length) { onClose(); return i; } return i + 1; }), [items.length, onClose]);
  const prev = () => setIdx((i) => Math.max(0, i - 1));
  const vid = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (!it) return;
    setPct(0);
    if (!own) markViewed(person.uid, it.sid, me.uid);
    if (it.kind === 'video') return;
    const start = performance.now(); let raf = 0;
    const loop = (t: number) => { const p = (t - start) / 5000; if (p >= 1) { next(); return; } setPct(p * 100); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [idx, it?.sid, it?.url]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => (own && it ? watchViews(me.uid, it.sid, setViews) : undefined), [own, it?.sid, me.uid]);
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowRight') next(); if (e.key === 'ArrowLeft') prev(); }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [next, onClose]);

  async function del() {
    await deleteStatus(me.uid, it.sid);
    const rest = items.filter((x) => x.sid !== it.sid);
    if (!rest.length) return onClose();
    setItems(rest); setIdx(0); setConfirmDel(false);
  }
  if (!it) return null;
  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-label={`Status from ${person.name}`}>
      <div className="bars">{items.map((_, i) => <i key={i}><b style={{ width: `${i < idx ? 100 : i === idx ? pct : 0}%` }} /></i>)}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '4px 12px' }}>
        <Avatar name={person.name} photo={person.photo} size={36} /><b style={{ flex: 1 }}>{person.name}</b>
        {own && <span aria-label={`${views} views`}>👁 {views}</span>}
        {own && <button className="icon-btn" aria-label="Delete this status" onClick={() => setConfirmDel(true)}><Icon name="trash" /></button>}
        <button className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
      </div>
      <div className="vstage">
        {it.kind === 'text' && <div className="vtext" style={{ background: it.bg }}>{it.text}</div>}
        {it.kind === 'image' && <img src={it.url} alt={it.caption ?? 'Status photo'} />}
        {it.kind === 'video' && <video key={it.url} ref={vid} src={it.url} autoPlay playsInline controls onEnded={next} onTimeUpdate={(e) => { const v = e.currentTarget; if (v.duration) setPct((v.currentTime / v.duration) * 100); }} />}
        <button aria-label="Previous" onClick={prev} style={{ position: 'absolute', left: 0, top: 0, bottom: 60, width: '25%' }} />
        <button aria-label="Next" onClick={next} style={{ position: 'absolute', right: 0, top: 0, bottom: 60, width: '25%' }} />
      </div>
      <div className="vcap">{it.caption}</div>
      {confirmDel && <Sheet title="Delete this status?" onClose={() => setConfirmDel(false)}><p>It will be removed for everyone.</p><div className="actions"><button className="btn ghost" onClick={() => setConfirmDel(false)}>Cancel</button><button className="btn danger" onClick={del}>Delete</button></div></Sheet>}
    </div>
  );
}
