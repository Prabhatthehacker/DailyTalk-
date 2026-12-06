import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { getProfile, markRead, unblockContact, newMessageId, PAGE, sendMessage, useMessages, useMeta, useReads } from '../lib/db';
import { dayLabel, formatClock, formatDuration } from '../lib/format';
import { kindOfFile, uploadFile, validateFile } from '../lib/media';
import { config } from '../firebase';
import type { MsgKind, Payload, Profile } from '../lib/types';
import type { CallType } from '../lib/calls';
import { useChatInfo } from './chatinfo';
import { ChatMenu } from './ChatActions';
import { EmojiPicker, GifPicker } from './Pickers';
import { Avatar, Icon, Sheet, useToast } from './ui';

interface OutItem { id: string; kind: MsgKind; text?: string; file?: File; url?: string; gif?: string; at: number; status: 'sending' | 'failed'; error?: string; progress?: number; preview?: string }

const MAX_REC = 300; // 5 minutes

function SenderName({ uid }: { uid: string }) {
  const [n, setN] = useState('');
  useEffect(() => { getProfile(uid).then((p) => setN(p ? p.name : 'Member')); }, [uid]);
  return <div className="sender">{n}</div>;
}

export function ChatView({ chatId, me, contacts, showBack, onBack, onCall }: {
  chatId: string; me: Profile; contacts: Record<string, string>; showBack: boolean; onBack: () => void; onCall: (peerUid: string, t: CallType) => void;
}) {
  const meta = useMeta(chatId);
  const info = useChatInfo(chatId, meta, me, contacts);
  const reads = useReads(chatId);
  const [limit, setLimit] = useState(PAGE);
  const { msgs, loaded } = useMessages(chatId, limit);
  const [out, setOut] = useState<OutItem[]>([]);
  const [text, setText] = useState('');
  const [panel, setPanel] = useState<null | 'emoji' | 'gif' | 'plus'>(null);
  const [rec, setRec] = useState<null | { secs: number }>(null);
  const [warnFiles, setWarnFiles] = useState<File[] | null>(null);
  const toast = useToast();
  const scroller = useRef<HTMLDivElement>(null);
  const prevH = useRef(0);
  const stick = useRef(true);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const memberIds = info?.memberIds ?? [];
  const isSelf = info?.type === 'self';

  useEffect(() => { setLimit(PAGE); setOut([]); setText(''); setPanel(null); stick.current = true; }, [chatId]);

  // read receipts + clear unread while the chat is open and visible
  useEffect(() => {
    if (!msgs.length || document.hidden) return;
    markRead(chatId, me.uid);
  }, [chatId, me.uid, msgs.length]);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (prevH.current) { el.scrollTop = el.scrollHeight - prevH.current; prevH.current = 0; }
    else if (stick.current) el.scrollTop = el.scrollHeight;
  }, [msgs.length, out.length, loaded]);

  const patch = (id: string, p: Partial<OutItem>) => setOut((o) => o.map((x) => (x.id === id ? { ...x, ...p } : x)));

  const run = useCallback(async (item: OutItem) => {
    patch(item.id, { status: 'sending', error: undefined });
    try {
      let payload: Payload;
      if (item.kind === 'text') payload = { kind: 'text', text: item.text as string };
      else {
        let url = item.url ?? item.gif;
        if (!url && item.file) {
          url = await uploadFile(item.file, (pct) => patch(item.id, { progress: pct }));
          patch(item.id, { url });
        }
        payload = { kind: item.kind as Exclude<MsgKind, 'text'>, url: url as string };
      }
      await sendMessage(chatId, memberIds, me.uid, item.id, payload);
      setOut((o) => o.filter((x) => x.id !== item.id));
    } catch (e) {
      const m = (e as Error).message;
      patch(item.id, { status: 'failed', error: m === 'timeout' ? 'Not sent. Check your internet.' : m.includes('PERMISSION') ? 'Not allowed to send here.' : m });
    }
  }, [chatId, memberIds.join(','), me.uid]);

  const enqueue = useCallback((partial: Omit<OutItem, 'id' | 'at' | 'status'>) => {
    stick.current = true;
    const item: OutItem = { ...partial, id: newMessageId(chatId), at: Date.now(), status: 'sending' };
    setOut((o) => [...o, item]);
    run(item);
  }, [chatId, run]);

  function sendText() {
    const t = text.trim();
    if (!t) return;
    if (t.length > 4000) return toast('That message is too long (4000 letters at most).');
    enqueue({ kind: 'text', text: t });
    setText(''); setPanel(null);
    taRef.current?.focus();
  }

  function pickFiles(files: File[]) {
    setPanel(null);
    const good: File[] = [];
    for (const f of files) {
      const err = validateFile(f, config.maxUploadMb);
      if (err) toast(err); else good.push(f);
    }
    if (!good.length) return;
    if (localStorage.getItem('dt_media_ok') === '1') startUploads(good); else setWarnFiles(good);
  }
  function startUploads(files: File[]) {
    files.forEach((f) => enqueue({ kind: kindOfFile(f) as MsgKind, file: f, preview: URL.createObjectURL(f) }));
  }

  /* ----- voice recording ----- */
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);
  const sendAfterStop = useRef(false);

  async function startRec() {
    if (!navigator.mediaDevices || !('MediaRecorder' in window)) return toast('Voice messages are not supported in this browser.');
    if (localStorage.getItem('dt_media_ok') !== '1') { setWarnFiles([]); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm' : MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : '';
      const mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunks.current = []; sendAfterStop.current = false;
      mr.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (!sendAfterStop.current) return;
        const type = mr.mimeType || mime || 'audio/webm';
        const blob = new Blob(chunks.current, { type });
        const file = new File([blob], `voice-${Date.now()}.${type.includes('mp4') ? 'm4a' : 'webm'}`, { type });
        enqueue({ kind: 'audio', file, preview: URL.createObjectURL(file) });
      };
      mr.start();
      recorder.current = mr; setRec({ secs: 0 });
      tick.current = setInterval(() => setRec((r) => {
        if (!r) return r;
        if (r.secs + 1 >= MAX_REC) { stopRec(true); return null; }
        return { secs: r.secs + 1 };
      }), 1000);
    } catch (e) {
      const n = (e as { name?: string }).name;
      toast(n === 'NotAllowedError' ? 'Microphone permission was denied. Allow it in your browser settings.' : 'Could not start the microphone.');
    }
  }
  function stopRec(send: boolean) {
    if (tick.current) clearInterval(tick.current);
    sendAfterStop.current = send;
    if (recorder.current && recorder.current.state !== 'inactive') recorder.current.stop();
    setRec(null);
  }
  useEffect(() => () => { if (tick.current) clearInterval(tick.current); if (recorder.current?.state === 'recording') { sendAfterStop.current = false; recorder.current.stop(); } }, [chatId]);

  const rows = useMemo(() => {
    const items: Array<{ key: string; at: number; from: string; kind: MsgKind; text?: string; url?: string; o?: OutItem }> = [
      ...msgs.map((m) => ({ key: m.id, at: m.at, from: m.from, kind: m.kind, text: m.text, url: m.url })),
      ...out.map((o) => ({ key: o.id, at: o.at, from: me.uid, kind: o.kind, text: o.text, url: o.kind === 'file' ? o.url : o.gif ?? o.url ?? o.preview, o })),
    ].sort((a, b) => a.at - b.at);
    return items;
  }, [msgs, out, me.uid]);

  const others = memberIds.filter((u) => u !== me.uid);
  const delivered = (at: number) => others.length > 0 && others.every((u) => (reads[u] ?? 0) >= at);

  if (!info) return <div className="chat"><div className="chat-head">{showBack && <button className="back" aria-label="Back" onClick={onBack}><Icon name="back" /></button>}<div className="t"><b>Loading…</b></div></div></div>;
  const blockedByMe = info.blockedBy.includes(me.uid);
  const canCall = info.type === 'direct' && !!info.otherUid && !blockedByMe;

  let lastDay = '';
  return (
    <section className="chat" aria-label={`Chat with ${info.title}`}>
      <header className="chat-head">
        {showBack && <button className="back" aria-label="Back to chats" onClick={onBack}><Icon name="back" /></button>}
        <Avatar name={info.title} photo={info.photo} size={40} />
        <div className="t"><b>{info.title}</b><small>{info.type === 'group' ? `${info.memberIds.length} members` : info.type === 'self' ? 'Notes to yourself' : ''}</small></div>
        {canCall && <button className="icon-btn" aria-label="Voice call" onClick={() => onCall(info.otherUid as string, 'voice')}><Icon name="phone" /></button>}
        {canCall && <button className="icon-btn" aria-label="Video call" onClick={() => onCall(info.otherUid as string, 'video')}><Icon name="video" /></button>}
        <ChatMenu info={info} me={me} onGone={onBack} />
      </header>

      <div className="msgs" ref={scroller} onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}>
        {msgs.length >= limit && <button className="btn ghost" style={{ alignSelf: 'center', minHeight: 36 }} onClick={() => { prevH.current = scroller.current?.scrollHeight ?? 0; stick.current = false; setLimit(limit + PAGE); }}>Load older messages</button>}
        {loaded && !rows.length && <p className="note" style={{ textAlign: 'center', margin: 'auto' }}>{isSelf ? 'Save ideas and notes here. Only you can see this chat.' : 'No messages yet. Say hello!'}</p>}
        {rows.map((r) => {
          const d = dayLabel(r.at);
          const sep = d !== lastDay ? (lastDay = d, <div className="day" key={`d${r.key}`}>{d}</div>) : null;
          const mine = r.from === me.uid;
          return (
            <div key={r.key} style={{ display: 'contents' }}>
              {sep}
              <div className={`bubble ${mine ? 'me' : ''} ${r.o?.status === 'failed' ? 'failed' : ''}`}>
                {info.type === 'group' && !mine && <SenderName uid={r.from} />}
                {r.kind === 'text' && r.text}
                {(r.kind === 'image' || r.kind === 'gif') && r.url && <img src={r.url} alt={r.kind === 'gif' ? 'GIF' : 'Photo'} loading="lazy" />}
                {r.kind === 'video' && r.url && <video src={r.url} controls preload="metadata" />}
                {r.kind === 'audio' && r.url && <audio src={r.url} controls preload="metadata" />}
                {r.kind === 'file' && <a className="filecard" href={r.url} target="_blank" rel="noopener noreferrer" download><Icon name="file" size={28} />{r.o?.file?.name ?? decodeURIComponent((r.url ?? '').split('/').pop() ?? '')}</a>}
                <div className="foot">
                  {r.o?.status === 'sending' && <span>Sending{r.o.progress ? ` ${r.o.progress}%` : '…'}</span>}
                  {r.o?.status === 'failed' && <><span className="err" style={{ margin: 0 }}>{r.o.error ?? 'Failed'}</span><button className="retry" onClick={() => run(r.o as OutItem)}>Retry</button></>}
                  {!r.o && <span>{formatClock(r.at)}</span>}
                  {!r.o && mine && !isSelf && <span className={`tick ${delivered(r.at) ? 'read' : ''}`} aria-label={delivered(r.at) ? 'Read' : 'Sent'}>{delivered(r.at) ? '✓✓' : '✓'}</span>}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {blockedByMe && (
        <div className="composer" style={{ justifyContent: 'space-between', alignItems: 'center', padding: '12px 14px' }}>
          <span>You blocked this contact.</span>
          <button className="btn" style={{ minHeight: 40 }} onClick={async () => { try { await unblockContact(chatId, me.uid, info.otherUid as string); } catch { toast('Could not unblock. Try again.'); } }}>Unblock</button>
        </div>
      )}
      {!blockedByMe && (
      <div className="composer">
        {panel === 'emoji' && <EmojiPicker onPick={(e) => setText((t) => t + e)} />}
        {panel === 'gif' && <GifPicker onPick={(url) => { setPanel(null); enqueue({ kind: 'gif', gif: url }); }} />}
        {rec ? (
          <>
            <button className="icon-btn" aria-label="Cancel recording" onClick={() => stopRec(false)}><Icon name="trash" /></button>
            <div className="rec"><span className="dot" /> Recording {formatDuration(rec.secs)} <span className="note">/ 5:00</span></div>
            <button className="icon-btn sendbtn" aria-label="Send voice message" onClick={() => stopRec(true)}><Icon name="send" /></button>
          </>
        ) : (
          <>
            <button className="icon-btn" aria-label="Emoji" aria-pressed={panel === 'emoji'} onClick={() => setPanel(panel === 'emoji' ? null : 'emoji')}><Icon name="emoji" /></button>
            <button className="icon-btn" aria-label="GIF" aria-pressed={panel === 'gif'} onClick={() => setPanel(panel === 'gif' ? null : 'gif')}><Icon name="gif" /></button>
            <div className="box">
              <textarea ref={taRef} rows={1} aria-label="Message" placeholder="Message" value={text}
                onFocus={() => setPanel(null)}
                onChange={(e) => { setText(e.target.value); e.target.style.height = 'auto'; e.target.style.height = `${Math.min(120, e.target.scrollHeight)}px`; }}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(min-width: 700px)').matches) { e.preventDefault(); sendText(); } }} />
              <span style={{ position: 'relative' }}>
                <button className="icon-btn" aria-label="Attach" onClick={() => setPanel(panel === 'plus' ? null : 'plus')}><Icon name="plus" /></button>
                {panel === 'plus' && (
                  <div className="menu" style={{ top: 'auto', bottom: 50 }}>
                    <label className="row" style={{ minHeight: 44, cursor: 'pointer' }}><Icon name="image" /> Photos &amp; videos
                      <input hidden type="file" accept="image/*,video/*" multiple onChange={(e) => { pickFiles(Array.from(e.target.files ?? [])); e.target.value = ''; }} /></label>
                    <label className="row" style={{ minHeight: 44, cursor: 'pointer' }}><Icon name="file" /> Files
                      <input hidden type="file" multiple onChange={(e) => { pickFiles(Array.from(e.target.files ?? [])); e.target.value = ''; }} /></label>
                    <label className="row" style={{ minHeight: 44, cursor: 'pointer' }}><Icon name="camera" /> Camera
                      <input hidden type="file" accept="image/*,video/*" capture="environment" onChange={(e) => { pickFiles(Array.from(e.target.files ?? [])); e.target.value = ''; }} /></label>
                  </div>
                )}
              </span>
            </div>
            {text.trim()
              ? <button className="icon-btn sendbtn" aria-label="Send" onClick={sendText}><Icon name="send" /></button>
              : <button className="icon-btn" aria-label="Record a voice message" onClick={startRec}><Icon name="mic" /></button>}
          </>
        )}
      </div>
      )}

      {warnFiles && (
        <Sheet title="Before you share media" onClose={() => setWarnFiles(null)}>
          <p>Photos, videos, files and voice messages are uploaded to a free public file host (catbox.moe). Anyone who gets the link can open the file, and <b>it cannot be deleted</b> later. Do not share anything private.</p>
          <div className="actions">
            <button className="btn ghost" onClick={() => setWarnFiles(null)}>Cancel</button>
            <button className="btn" onClick={() => { localStorage.setItem('dt_media_ok', '1'); const f = warnFiles; setWarnFiles(null); if (f.length) startUploads(f); else startRec(); }}>I understand</button>
          </div>
        </Sheet>
      )}
    </section>
  );
}
