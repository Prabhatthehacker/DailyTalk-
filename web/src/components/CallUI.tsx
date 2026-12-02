import { useEffect, useRef, useState } from 'react';
import type { CallUi } from '../lib/calls';
import { formatDuration } from '../lib/format';
import { Avatar, Icon } from './ui';

export function CallOverlay({ ui, name, photo, onAccept, onDecline, onEnd, onMute, onCam }: {
  ui: CallUi; name: string; photo?: string; onAccept: () => void; onDecline: () => void; onEnd: () => void; onMute: () => void; onCam: () => void;
}) {
  const remote = useRef<HTMLVideoElement>(null);
  const local = useRef<HTMLVideoElement>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { if (remote.current) remote.current.srcObject = ui.remote ?? null; }, [ui.remote]);
  useEffect(() => { if (local.current) local.current.srcObject = ui.local ?? null; }, [ui.local]);
  const status = ui.phase === 'calling' ? 'Calling…' : ui.phase === 'incoming' ? `Incoming ${ui.type} call` : ui.phase === 'connecting' ? 'Connecting…' : formatDuration((now - (ui.startedAt ?? now)) / 1000);
  const video = ui.type === 'video';
  return (
    <div className="call" role="dialog" aria-modal="true" aria-label="Call">
      {video && ui.phase === 'active' && <video className="remote" ref={remote} autoPlay playsInline />}
      {!video && <audio ref={remote as unknown as React.RefObject<HTMLAudioElement>} autoPlay />}
      {video && ui.local && !ui.camOff && <video className="local" ref={local} autoPlay muted playsInline />}
      <div style={{ textAlign: 'center', marginTop: 40 }}>
        <Avatar name={name} photo={photo} size={110} />
        <h2 style={{ margin: '14px 0 4px' }}>{name}</h2>
        <div aria-live="polite">{status}</div>
      </div>
      <div className="ctrls">
        {ui.phase === 'incoming' ? (
          <>
            <button className="cbtn red" aria-label="Decline" onClick={onDecline}><Icon name="hangup" size={28} /></button>
            <button className="cbtn green" aria-label="Accept" onClick={onAccept}><Icon name={video ? 'video' : 'phone'} size={28} /></button>
          </>
        ) : (
          <>
            <button className={`cbtn ${ui.muted ? 'on' : ''}`} aria-label={ui.muted ? 'Unmute' : 'Mute'} aria-pressed={ui.muted} onClick={onMute}><Icon name={ui.muted ? 'micoff' : 'mic'} size={26} /></button>
            {video && <button className={`cbtn ${ui.camOff ? 'on' : ''}`} aria-label={ui.camOff ? 'Turn camera on' : 'Turn camera off'} aria-pressed={ui.camOff} onClick={onCam}><Icon name={ui.camOff ? 'videooff' : 'video'} size={26} /></button>}
            <button className="cbtn red" aria-label="End call" onClick={onEnd}><Icon name="hangup" size={28} /></button>
          </>
        )}
      </div>
    </div>
  );
}
