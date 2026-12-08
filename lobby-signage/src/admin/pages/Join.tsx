import { Eye, EyeOff, LogIn, Tv } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { inviteInfo, joinWithInvite, sb, type InviteInfo } from '../api';
import { Button } from '../ui';

const PROBLEM: Record<Exclude<InviteInfo['status'], 'ok'>, string> = {
  used: 'This link has already been used. If you already chose a password, sign in below. Forgot it? Ask for a new link.',
  expired: 'This link has expired (links last 7 days). Ask the person who sent it for a new one.',
  removed: 'This person no longer has access to Lobby TV.',
  invalid: 'This link is not valid. Check that you copied all of it, or ask for a new one.',
};

/** /#/join/<code>: someone opened an invite (or password reset) link. */
export function JoinPage({ code }: { code: string }) {
  const [info, setInfo] = useState<InviteInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    inviteInfo(code)
      .then(setInfo)
      .catch((e: Error) => setLoadError(e.message || 'Could not check this link.'));
  }, [code]);

  const tooShort = pw.length > 0 && pw.length < 8;
  const mismatch = pw2.length > 0 && pw !== pw2;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (pw.length < 8 || pw !== pw2) return;
    setBusy(true);
    setError(null);
    try {
      const email = await joinWithInvite(code, pw);
      await sb.auth.signOut({ scope: 'local' });
      const { error: signInError } = await sb.auth.signInWithPassword({ email, password: pw });
      if (signInError) throw signInError;
      window.location.replace(`${window.location.pathname}#/`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  };

  const goToSignIn = () => window.location.replace(`${window.location.pathname}#/`);

  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="login-logo" aria-hidden>
          <Tv size={36} />
        </div>
        <h1>Lobby TV</h1>

        {loadError ? (
          <>
            <div className="note note-error" role="alert">
              {loadError}
            </div>
            <Button onClick={() => window.location.reload()}>Try again</Button>
          </>
        ) : !info ? (
          <p className="muted">Checking your link…</p>
        ) : info.status !== 'ok' ? (
          <>
            <div className="note note-error" role="alert">
              {PROBLEM[info.status]}
            </div>
            <Button variant="primary" big icon={<LogIn size={20} />} onClick={goToSignIn}>
              Go to sign in
            </Button>
          </>
        ) : (
          <form className="join-form" onSubmit={submit}>
            <p className="join-lead">
              {info.has_account ? 'Choose a new password for' : 'Welcome! Choose a password for'} <strong>{info.email}</strong>
            </p>
            <label className="field">
              <span className="field-label">{info.has_account ? 'New password' : 'Password'}</span>
              <div className="password-row">
                <input
                  type={show ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={pw}
                  onChange={(e) => setPw(e.target.value)}
                  minLength={8}
                  required
                  autoFocus
                />
                <button type="button" className="icon-btn" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'}>
                  {show ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
              <span className="field-hint">At least 8 characters.</span>
            </label>
            <label className="field">
              <span className="field-label">Type it again</span>
              <input type={show ? 'text' : 'password'} autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} required />
            </label>
            {/* Lets password managers save the login with the right email. */}
            <input type="email" name="username" autoComplete="username" value={info.email ?? ''} readOnly hidden />

            {tooShort && <div className="note note-error">Use at least 8 characters.</div>}
            {mismatch && <div className="note note-error">The two passwords don't match.</div>}
            {error && (
              <div className="note note-error" role="alert">
                {error}
              </div>
            )}

            <Button type="submit" variant="primary" big busy={busy} icon={<LogIn size={20} />} disabled={pw.length < 8 || pw !== pw2}>
              {info.has_account ? 'Save and sign in' : 'Join Lobby TV'}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
