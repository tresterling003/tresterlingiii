import { KeyRound, LogOut } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { APP_VERSION } from '../../shared/env';
import { listAdmins, sb } from '../api';
import { useApp } from '../App';
import { Button, Card, Field, useFeedback, useLoad } from '../ui';

export function AccountPage() {
  const { email } = useApp();
  const { toast, fail } = useFeedback();
  const admins = useLoad(listAdmins);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const mismatch = pw2.length > 0 && pw !== pw2;

  const change = async (e: FormEvent) => {
    e.preventDefault();
    if (pw.length < 8 || pw !== pw2) return;
    setBusy(true);
    const { error } = await sb.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) {
      if (/different from the old/i.test(error.message)) fail(new Error('That is the same as your current password.'));
      else if (/weak|short/i.test(error.message)) fail(new Error('Please choose a longer password (at least 8 characters).'));
      else fail(error);
      return;
    }
    setPw('');
    setPw2('');
    toast('Password changed.');
  };

  return (
    <div className="page narrow-page">
      <header className="page-header">
        <div>
          <h1>My Account</h1>
          <p className="intro">
            Signed in as <strong>{email}</strong>
          </p>
        </div>
      </header>

      <Card title="Change password">
        <form onSubmit={change} className="stack">
          <Field label="New password" hint="At least 8 characters.">
            <input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} minLength={8} />
          </Field>
          <Field label="Type it again">
            <input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
          </Field>
          {mismatch && <p className="note note-error">The two passwords don't match.</p>}
          <Button type="submit" variant="primary" icon={<KeyRound size={18} />} busy={busy} disabled={pw.length < 8 || pw !== pw2}>
            Change password
          </Button>
        </form>
      </Card>

      <Card title="Who can make changes">
        {admins.data ? (
          <ul className="plain-list admins">
            {admins.data.map((a) => (
              <li key={a}>
                {a}
                {a === email.toLowerCase() && <span className="badge">you</span>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Loading…</p>
        )}
        <p className="muted small">To add or remove someone, the owner follows SETUP.md, step 3 (it takes two minutes in Supabase).</p>
      </Card>

      <Card>
        <Button big icon={<LogOut size={20} />} onClick={() => void sb.auth.signOut()}>
          Sign out
        </Button>
        <p className="muted small version">Lobby TV {APP_VERSION}</p>
      </Card>
    </div>
  );
}
