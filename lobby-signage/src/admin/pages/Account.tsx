import { KeyRound, LogOut, Users } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { APP_VERSION } from '../../shared/env';
import { sb } from '../api';
import { go, useApp } from '../App';
import { Notifications } from '../components/Notifications';
import { Button, Card, Field, useFeedback } from '../ui';

export function AccountPage() {
  const { email } = useApp();
  const { toast, fail } = useFeedback();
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

      <Card title="Phone notifications">
        <Notifications />
      </Card>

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
        <p className="muted">Add people, make password reset links, or remove someone on the People page.</p>
        <Button icon={<Users size={18} />} onClick={() => go('people')}>
          Open People
        </Button>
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
