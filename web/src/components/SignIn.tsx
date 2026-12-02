import { useState } from 'react';
import { createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup, updateProfile } from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import { Icon } from './ui';

export function authMessage(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  const map: Record<string, string> = {
    'auth/invalid-email': 'That email address does not look right.',
    'auth/user-not-found': 'No account uses that email. Check it or tap Sign Up.',
    'auth/wrong-password': 'The password is wrong. Try again or tap Forgot password.',
    'auth/invalid-credential': 'The email or password is wrong.',
    'auth/email-already-in-use': 'An account with that email already exists. Try signing in.',
    'auth/weak-password': 'Choose a password with at least 6 characters.',
    'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.',
    'auth/network-request-failed': 'No internet connection. Check your network and try again.',
    'auth/popup-closed-by-user': 'The Google window was closed before finishing.',
    'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups and try again.',
    'auth/unauthorized-domain': 'This website address is not allowed yet. Add it to Firebase, Authentication, Settings, Authorized domains.',
    'auth/operation-not-allowed': 'This sign-in method is switched off in Firebase. Turn it on in Authentication, Sign-in method.',
  };
  return map[code] || 'Something went wrong. Please try again.';
}

type Mode = 'in' | 'up' | 'reset';

export function SignIn() {
  const [mode, setMode] = useState<Mode>('in');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(''); setInfo('');
    if (!email.trim()) return setErr('Please type your email address.');
    if (mode !== 'reset' && !pw) return setErr('Please type your password.');
    if (mode === 'up' && !name.trim()) return setErr('Please type your name.');
    setBusy(true);
    try {
      if (mode === 'in') await signInWithEmailAndPassword(auth, email.trim(), pw);
      else if (mode === 'up') {
        const c = await createUserWithEmailAndPassword(auth, email.trim(), pw);
        await updateProfile(c.user, { displayName: name.trim() });
      } else {
        await sendPasswordResetEmail(auth, email.trim());
        setInfo('If an account uses that email, a reset link is on its way. Check your spam folder too.');
      }
    } catch (x) { setErr(authMessage(x)); }
    setBusy(false);
  }

  async function google() {
    setErr(''); setBusy(true);
    try { await signInWithPopup(auth, googleProvider); } catch (x) { setErr(authMessage(x)); }
    setBusy(false);
  }

  const title = mode === 'in' ? 'Welcome Back!' : mode === 'up' ? 'Create your account' : 'Reset password';
  const sub = mode === 'in' ? 'Sign in to continue to Daily Talk' : mode === 'up' ? 'Join Daily Talk in a minute' : 'We will email you a reset link';

  return (
    <div className="auth">
      <form className="card" onSubmit={submit} noValidate>
        <img className="lockup" src="./logo-lockup.png" alt="Daily Talk. Small messages. Big connections." />
        <h1>{title}</h1>
        <p className="sub">{sub}</p>
        {mode === 'up' && (
          <div className="inwrap"><Icon name="user" /><input aria-label="Your name" placeholder="Your name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></div>
        )}
        <div className="inwrap"><Icon name="mail" /><input aria-label="Email" type="email" placeholder="Email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        {mode !== 'reset' && (
          <div className="inwrap">
            <Icon name="lock" />
            <input aria-label="Password" type={show ? 'text' : 'password'} placeholder="Password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={pw} onChange={(e) => setPw(e.target.value)} />
            <button type="button" className="icon-btn" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}><Icon name={show ? 'eyeOff' : 'eye'} /></button>
          </div>
        )}
        {err && <div className="err" role="alert">{err}</div>}
        {info && <div className="note" role="status">{info}</div>}
        <button className="btn" disabled={busy}>{mode === 'in' ? 'Sign In →' : mode === 'up' ? 'Create account →' : 'Send reset link'}</button>
        {mode === 'in' && <button type="button" className="link" onClick={() => { setMode('reset'); setErr(''); }}>Forgot password?</button>}
        {mode !== 'reset' && (
          <>
            <div className="or">or</div>
            <button type="button" className="btn ghost" disabled={busy} onClick={google}>
              <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20H42V20H24v8h11.3A12 12 0 1 1 24 12a11.9 11.9 0 0 1 8.1 3.1l5.7-5.7A20 20 0 1 0 44 24c0-1.3-.1-2.7-.4-4z" /><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8A12 12 0 0 1 24 12a11.9 11.9 0 0 1 8.1 3.1l5.7-5.7A20 20 0 0 0 6.3 14.7z" /><path fill="#4CAF50" d="M24 44a20 20 0 0 0 13.4-5.2l-6.2-5.2A12 12 0 0 1 12.7 28l-6.5 5A20 20 0 0 0 24 44z" /><path fill="#1976D2" d="M43.6 20H42V20H24v8h11.3a12 12 0 0 1-4.1 5.6l6.2 5.2C37 39 44 34 44 24c0-1.3-.1-2.7-.4-4z" /></svg>
              Continue with Google
            </button>
          </>
        )}
        <div style={{ textAlign: 'center' }}>
          {mode === 'in' ? <>Don't have an account? <button type="button" className="link" onClick={() => { setMode('up'); setErr(''); }}>Sign Up</button></>
            : <>Back to <button type="button" className="link" onClick={() => { setMode('in'); setErr(''); setInfo(''); }}>Sign In</button></>}
        </div>
      </form>
      <div className="wave" aria-hidden="true"><svg viewBox="0 0 400 120" preserveAspectRatio="none"><path d="M0 60 C80 20 160 100 240 60 S360 20 400 50 V120 H0z" fill="#FFE9B0" opacity=".7" /><path d="M0 85 C90 55 170 115 260 85 S360 65 400 80 V120 H0z" fill="#FFBE3D" opacity=".5" /></svg></div>
    </div>
  );
}
