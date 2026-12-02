import { useCallback, useEffect, useRef, useState } from 'react';
import { ref, get, set, update, push, remove, onValue, onChildAdded } from 'firebase/database';
import { db, config } from '../firebase';

export type CallType = 'voice' | 'video';
export interface CallUi {
  phase: 'idle' | 'calling' | 'incoming' | 'connecting' | 'active';
  id?: string; peer?: string; type?: CallType; notice?: string;
  muted: boolean; camOff: boolean; startedAt?: number;
  local?: MediaStream; remote?: MediaStream;
}
const IDLE: CallUi = { phase: 'idle', muted: false, camOff: false };

function iceServers(): RTCIceServer[] {
  const s: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
  if (config.turnUrl) s.push({ urls: config.turnUrl, username: config.turnUser, credential: config.turnPass });
  return s;
}

export function mediaErrorMessage(e: unknown): string {
  const name = (e as { name?: string })?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'Permission was denied. Allow the microphone (and camera for video) in your browser settings and try again.';
  if (name === 'NotFoundError') return 'No microphone or camera was found on this device.';
  if (name === 'NotReadableError') return 'Your microphone or camera is being used by another app.';
  return 'Could not start the call. Please try again.';
}

export function useCall(me: string, onIncoming?: (peer: string, type: CallType) => void) {
  const [ui, setUi] = useState<CallUi>(IDLE);
  const pc = useRef<RTCPeerConnection | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const unsubs = useRef<Array<() => void>>([]);
  const queue = useRef<RTCIceCandidateInit[]>([]);
  const offerRef = useRef<RTCSessionDescriptionInit | null>(null);
  const idRef = useRef<string>('');
  const phaseRef = useRef<CallUi['phase']>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handled = useRef<Set<string>>(new Set());
  phaseRef.current = ui.phase;

  const cleanup = useCallback((notice?: string) => {
    unsubs.current.forEach((u) => u()); unsubs.current = [];
    if (timer.current) clearTimeout(timer.current);
    pc.current?.close(); pc.current = null;
    stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null;
    queue.current = [];
    setUi(notice ? { ...IDLE, notice } : IDLE);
    if (notice) setTimeout(() => setUi((u) => (u.phase === 'idle' ? IDLE : u)), 3000);
  }, []);

  const makePc = useCallback(async (type: CallType, id: string, peer: string) => {
    const media = await navigator.mediaDevices.getUserMedia({ audio: true, video: type === 'video' });
    stream.current = media;
    const p = new RTCPeerConnection({ iceServers: iceServers() });
    pc.current = p;
    media.getTracks().forEach((t) => p.addTrack(t, media));
    const remote = new MediaStream();
    p.ontrack = (e) => { e.streams[0]?.getTracks().forEach((t) => remote.addTrack(t)); setUi((u) => ({ ...u, remote })); };
    p.onicecandidate = (e) => { if (e.candidate) push(ref(db, `calls/${id}/candidates/${me}`), e.candidate.toJSON()).catch(() => {}); };
    p.onconnectionstatechange = () => {
      if (p.connectionState === 'connected') setUi((u) => ({ ...u, phase: 'active', startedAt: u.startedAt ?? Date.now() }));
      if (p.connectionState === 'failed') { update(ref(db, `calls/${id}`), { state: 'ended' }).catch(() => {}); cleanup('The connection failed. Try again, or ask the admin to set up a TURN server.'); }
    };
    unsubs.current.push(onChildAdded(ref(db, `calls/${id}/candidates/${peer}`), (s) => {
      const c = s.val() as RTCIceCandidateInit;
      if (p.remoteDescription) p.addIceCandidate(c).catch(() => {}); else queue.current.push(c);
    }));
    setUi((u) => ({ ...u, local: media }));
    return p;
  }, [me, cleanup]);

  const watchState = useCallback((id: string, asCaller: boolean) => {
    unsubs.current.push(onValue(ref(db, `calls/${id}`), async (s) => {
      const v = s.val();
      if (!v) return;
      if (v.state === 'declined') cleanup('The call was declined.');
      else if (v.state === 'ended' && phaseRef.current !== 'idle') cleanup('The call ended.');
      else if (asCaller && v.answer && pc.current && !pc.current.currentRemoteDescription) {
        await pc.current.setRemoteDescription(v.answer);
        queue.current.splice(0).forEach((c) => pc.current?.addIceCandidate(c).catch(() => {}));
        setUi((u) => ({ ...u, phase: 'connecting' }));
      }
    }));
  }, [cleanup]);

  const start = useCallback(async (peer: string, type: CallType) => {
    if (phaseRef.current !== 'idle') return;
    if (!('RTCPeerConnection' in window) || !navigator.mediaDevices) { setUi({ ...IDLE, notice: 'Calls are not supported in this browser.' }); return; }
    const id = push(ref(db, 'calls')).key as string;
    idRef.current = id;
    setUi({ ...IDLE, phase: 'calling', id, peer, type });
    try {
      const p = await makePc(type, id, peer);
      const offer = await p.createOffer();
      await p.setLocalDescription(offer);
      await set(ref(db, `calls/${id}`), { from: me, to: peer, type, state: 'ringing', createdAt: Date.now(), offer: { type: offer.type, sdp: offer.sdp } });
      await set(ref(db, `incomingCalls/${peer}/${id}`), true);
      watchState(id, true);
      timer.current = setTimeout(() => {
        if (phaseRef.current === 'calling') { update(ref(db, `calls/${id}`), { state: 'ended' }).catch(() => {}); cleanup('No answer.'); }
      }, 45000);
    } catch (e) { cleanup(mediaErrorMessage(e)); }
  }, [me, makePc, watchState, cleanup]);

  const accept = useCallback(async () => {
    const id = idRef.current; const peer = ui.peer; const type = ui.type;
    if (!id || !peer || !type || !offerRef.current) return;
    setUi((u) => ({ ...u, phase: 'connecting' }));
    try {
      const p = await makePc(type, id, peer);
      await p.setRemoteDescription(offerRef.current);
      queue.current.splice(0).forEach((c) => p.addIceCandidate(c).catch(() => {}));
      const answer = await p.createAnswer();
      await p.setLocalDescription(answer);
      await update(ref(db, `calls/${id}`), { answer: { type: answer.type, sdp: answer.sdp }, state: 'active' });
      remove(ref(db, `incomingCalls/${me}/${id}`)).catch(() => {});
      watchState(id, false);
    } catch (e) {
      update(ref(db, `calls/${id}`), { state: 'ended' }).catch(() => {});
      cleanup(mediaErrorMessage(e));
    }
  }, [ui.peer, ui.type, me, makePc, watchState, cleanup]);

  const decline = useCallback(() => {
    const id = idRef.current;
    if (id) { update(ref(db, `calls/${id}`), { state: 'declined' }).catch(() => {}); remove(ref(db, `incomingCalls/${me}/${id}`)).catch(() => {}); }
    cleanup();
  }, [me, cleanup]);

  const end = useCallback(() => {
    const id = idRef.current;
    if (id) update(ref(db, `calls/${id}`), { state: 'ended' }).catch(() => {});
    cleanup();
  }, [cleanup]);

  const toggleMute = useCallback(() => {
    setUi((u) => { const m = !u.muted; stream.current?.getAudioTracks().forEach((t) => { t.enabled = !m; }); return { ...u, muted: m }; });
  }, []);
  const toggleCam = useCallback(() => {
    setUi((u) => { const c = !u.camOff; stream.current?.getVideoTracks().forEach((t) => { t.enabled = !c; }); return { ...u, camOff: c }; });
  }, []);

  // Listen for incoming calls addressed to me.
  useEffect(() => onValue(ref(db, `incomingCalls/${me}`), (s) => {
    s.forEach((c) => {
      const id = c.key as string;
      if (handled.current.has(id)) return;
      handled.current.add(id);
      get(ref(db, `calls/${id}`)).then((cs) => {
        const v = cs.val();
        if (!v || v.state !== 'ringing' || Date.now() - v.createdAt > 60000) { remove(ref(db, `incomingCalls/${me}/${id}`)).catch(() => {}); return; }
        if (phaseRef.current !== 'idle') { update(ref(db, `calls/${id}`), { state: 'declined' }).catch(() => {}); return; }
        idRef.current = id; offerRef.current = v.offer;
        setUi({ ...IDLE, phase: 'incoming', id, peer: v.from, type: v.type });
        onIncoming?.(v.from, v.type);
      }).catch(() => {});
    });
  }), [me, onIncoming]);

  useEffect(() => () => cleanup(), [cleanup]);
  return { ui, start, accept, decline, end, toggleMute, toggleCam };
}
