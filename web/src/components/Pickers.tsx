import { useEffect, useRef, useState } from 'react';
import { EMOJI_CATEGORIES } from '../data/emojis';
import { config } from '../firebase';
import { isGiphyUrl } from '../lib/media';

const TONES = ['#FFCC4D', '#F7DECE', '#F3D2A2', '#D5AB88', '#AF7E57', '#7C533E'];
const load = (k: string, d: unknown) => { try { return JSON.parse(localStorage.getItem(k) ?? '') ?? d; } catch { return d; } };
const save = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage may be blocked */ } };

export function EmojiPicker({ onPick }: { onPick: (e: string) => void }) {
  const [cat, setCat] = useState('recent');
  const [tone, setTone] = useState<number>(() => load('dt_tone', 0));
  const [recent, setRecent] = useState<string[]>(() => load('dt_recent', []));
  const current = EMOJI_CATEGORIES.find((c) => c.id === cat);

  function pick(ch: string) {
    onPick(ch);
    const next = [ch, ...recent.filter((r) => r !== ch)].slice(0, 32);
    setRecent(next); save('dt_recent', next);
  }
  return (
    <div className="panel" role="group" aria-label="Emoji picker">
      <div className="cats">
        <button className={cat === 'recent' ? 'on' : ''} aria-label="Recently used" onClick={() => setCat('recent')}>🕘</button>
        {EMOJI_CATEGORIES.map((c) => (
          <button key={c.id} className={cat === c.id ? 'on' : ''} aria-label={c.label} title={c.label} onClick={() => setCat(c.id)}>{c.icon}</button>
        ))}
      </div>
      <div className="tones" role="group" aria-label="Skin tone">
        Skin tone
        {TONES.map((c, i) => <button key={c} className={tone === i ? 'on' : ''} style={{ background: c }} aria-label={i === 0 ? 'Default skin tone' : `Skin tone ${i}`} onClick={() => { setTone(i); save('dt_tone', i); }} />)}
      </div>
      <div className="egrid">
        {cat === 'recent'
          ? (recent.length ? recent.map((r) => <button key={r} onClick={() => pick(r)}>{r}</button>) : <p className="note" style={{ gridColumn: '1/-1', padding: 12 }}>Emojis you use will show up here.</p>)
          : current?.emojis.map(([ch, name, tones]) => {
            const shown = tones && tone > 0 ? tones[tone - 1] : ch;
            return <button key={ch} title={name} aria-label={name} onClick={() => pick(shown)}>{shown}</button>;
          })}
      </div>
    </div>
  );
}

interface Gif { id: string; preview: string; url: string }

export function GifPicker({ onPick }: { onPick: (url: string) => void }) {
  const [q, setQ] = useState('');
  const [gifs, setGifs] = useState<Gif[]>([]);
  const [msg, setMsg] = useState('');
  const seq = useRef(0);

  useEffect(() => {
    if (!config.giphyKey) { setMsg('GIFs are not set up yet. The owner needs to add a Giphy key (see the README).'); return; }
    const my = ++seq.current;
    const t = setTimeout(async () => {
      setMsg('Loading…');
      try {
        const base = q.trim() ? 'search' : 'trending';
        const u = `https://api.giphy.com/v1/gifs/${base}?api_key=${encodeURIComponent(config.giphyKey)}&limit=24&rating=g${q.trim() ? `&q=${encodeURIComponent(q.trim())}` : ''}`;
        const r = await fetch(u);
        if (!r.ok) throw new Error(String(r.status));
        const j = await r.json();
        if (my !== seq.current) return;
        const list: Gif[] = (j.data as Array<{ id: string; images: Record<string, { url: string }> }>)
          .map((g) => ({ id: g.id, preview: g.images.fixed_height_small?.url ?? g.images.fixed_height.url, url: g.images.fixed_height.url }))
          .filter((g) => isGiphyUrl(g.url));
        setGifs(list); setMsg(list.length ? '' : 'No GIFs found.');
      } catch { if (my === seq.current) setMsg('Could not load GIFs. Check your internet or your Giphy key.'); }
    }, q ? 400 : 0);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <div className="panel" role="group" aria-label="GIF picker">
      <div style={{ padding: 8 }}><input className="input" placeholder="Search GIFs" aria-label="Search GIFs" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {msg && <p className="note" style={{ padding: '0 14px' }}>{msg}</p>}
      <div className="ggrid">{gifs.map((g) => <img key={g.id} src={g.preview} alt="GIF" loading="lazy" onClick={() => onPick(g.url)} />)}</div>
      <p className="note" style={{ textAlign: 'center', margin: '4px 0 8px' }}>Powered by GIPHY</p>
    </div>
  );
}
