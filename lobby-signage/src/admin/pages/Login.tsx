import { Eye, EyeOff, Lock, Tv } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { sb } from '../api';
import { Button } from '../ui';

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: err } = await sb.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (!err) return;
    if (/invalid login|invalid credentials/i.test(err.message)) setError("That email and password don't match. Check for typos and try again.");
    else if (/email not confirmed/i.test(err.message)) setError('This account has not been confirmed yet. Ask the owner to confirm it in Supabase.');
    else if (/fetch|network/i.test(err.message)) setError("Couldn't reach the internet. Check the Wi-Fi and try again.");
    else setError(err.message);
  };

  const forgot = async () => {
    if (!email.trim()) {
      setError('Type your email first, then tap "Forgot password?" again.');
      return;
    }
    setError(null);
    const { error: err } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/` });
    if (err) setError(err.message);
    else setResetSent(true);
  };

  return (
    <div className="login-screen">
      <form className="login-card" onSubmit={submit}>
        <div className="login-logo" aria-hidden>
          <Tv size={36} />
        </div>
        <h1>Lobby TV</h1>
        <p className="muted">Sign in to change what's on the TVs.</p>

        <label className="field">
          <span className="field-label">Email</span>
          <input type="email" autoComplete="username" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label className="field">
          <span className="field-label">Password</span>
          <div className="password-row">
            <input
              type={show ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <button type="button" className="icon-btn" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'}>
              {show ? <EyeOff size={20} /> : <Eye size={20} />}
            </button>
          </div>
        </label>

        {error && (
          <div className="note note-error" role="alert">
            {error}
          </div>
        )}
        {resetSent && (
          <div className="note note-ok">
            If this email can use Lobby TV, a link to set a new password is on its way. Nothing after 10 minutes? Ask someone on your team
            for a <strong>password reset link</strong> (they find it under People).
          </div>
        )}

        <Button type="submit" variant="primary" big busy={busy} icon={<Lock size={20} />}>
          Sign in
        </Button>
        <button type="button" className="link-btn" onClick={forgot}>
          Forgot password?
        </button>
      </form>
    </div>
  );
}
