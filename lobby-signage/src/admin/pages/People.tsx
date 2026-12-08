import { Copy, KeyRound, Link2, Mail, Send, Trash2, UserPlus, Users } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { timeAgo } from '../../shared/time';
import { createInviteLink, listPeople, removePerson, type Person } from '../api';
import { useApp } from '../App';
import { canShare, copyText, mailtoLink, shareText } from '../share';
import { Button, Card, ErrorNote, Field, Loading, Modal, useFeedback, useLoad } from '../ui';

interface Invite {
  email: string;
  link: string;
  reset: boolean;
}

function inviteMessage(invite: Invite, facility: string): string {
  if (invite.reset) {
    return [
      `Here's your link to set a new Lobby TV password:`,
      invite.link,
      '',
      `Open it, choose a new password, and you're signed in. It works once, for 7 days.`,
      `Your sign-in email is ${invite.email}.`,
    ].join('\n');
  }
  return [
    `Hi! I've added you to Lobby TV, where we change what's on the ${facility} lobby TVs.`,
    '',
    `1. Open this link (it works once, for 7 days): ${invite.link}`,
    `2. Choose a password. You're signed in straight away.`,
    `3. Tip: add it to your phone's home screen so it opens like an app.`,
    '',
    `Your sign-in email is ${invite.email}.`,
  ].join('\n');
}

function longDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

function personStatus(p: Person, now: number): { text: string; tone: 'ok' | 'wait' | 'muted' } {
  if (p.joined) {
    return { text: p.last_sign_in_at ? `Joined · last signed in ${timeAgo(p.last_sign_in_at, now)}` : 'Joined', tone: 'ok' };
  }
  if (p.invite_expires_at) return { text: `Invited · link works until ${longDate(p.invite_expires_at)}`, tone: 'wait' };
  return { text: 'Not joined yet · make a new link', tone: 'muted' };
}

export function PeoplePage() {
  const { settings } = useApp();
  const { toast, fail, confirm } = useFeedback();
  const people = useLoad(listPeople);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [invite, setInvite] = useState<Invite | null>(null);
  const now = Date.now();

  const makeLink = async (to: string, reset: boolean) => {
    const link = await createInviteLink(to);
    setInvite({ email: to.trim().toLowerCase(), link, reset });
    void people.reload();
  };

  const add = async (e: FormEvent) => {
    e.preventDefault();
    const to = email.trim().toLowerCase();
    if (!to) return;
    setBusy(true);
    try {
      const existing = people.data?.find((p) => p.email === to);
      await makeLink(to, Boolean(existing?.joined));
      setEmail('');
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page narrow-page">
      <header className="page-header">
        <div>
          <h1>People</h1>
          <p className="intro">Everyone here can change everything on the TVs. To add someone, make a link and send it to them.</p>
        </div>
      </header>

      <Card title="Invite someone">
        <form className="invite-form" onSubmit={add}>
          <Field label="Their email" hint="They sign in with this email. No email is sent: you send them the link.">
            <input
              type="email"
              inputMode="email"
              autoComplete="off"
              placeholder="coach@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </Field>
          <Button type="submit" variant="primary" busy={busy} icon={<UserPlus size={20} />}>
            Make invite link
          </Button>
        </form>
      </Card>

      <Card title="Who can make changes">
        {people.error ? (
          <ErrorNote error={people.error} onRetry={people.reload} />
        ) : !people.data ? (
          <Loading />
        ) : (
          <ul className="people-list">
            {people.data.map((p) => {
              const status = personStatus(p, now);
              return (
                <li key={p.email}>
                  <div className="person-main">
                    <strong>
                      {p.email}
                      {p.is_you && <span className="badge">you</span>}
                    </strong>
                    <span className={`person-status tone-${status.tone}`}>{status.text}</span>
                  </div>
                  {!p.is_you && (
                    <div className="person-actions">
                      <Button
                        variant="ghost"
                        icon={p.joined ? <KeyRound size={18} /> : <Link2 size={18} />}
                        onClick={() => makeLink(p.email, p.joined).catch(fail)}
                      >
                        {p.joined ? 'Password reset link' : 'New invite link'}
                      </Button>
                      <Button
                        variant="ghost"
                        className="danger-text"
                        icon={<Trash2 size={18} />}
                        onClick={async () => {
                          const ok = await confirm({
                            title: `Remove ${p.email}?`,
                            message: 'They can no longer change anything on the TVs. You can invite them again later.',
                            confirm: 'Remove',
                            danger: true,
                          });
                          if (!ok) return;
                          try {
                            await removePerson(p.email);
                            toast(`${p.email} removed.`);
                            void people.reload();
                          } catch (err) {
                            fail(err);
                          }
                        }}
                      >
                        Remove
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <p className="muted small">
          Forgot a password? Anyone here can make a <strong>password reset link</strong> for someone else. (You change your own in My
          Account.)
        </p>
      </Card>

      {invite && <InviteReady invite={invite} facility={settings.facility_name} onClose={() => setInvite(null)} />}
    </div>
  );
}

function InviteReady({ invite, facility, onClose }: { invite: Invite; facility: string; onClose: () => void }) {
  const { toast, fail } = useFeedback();
  const message = inviteMessage(invite, facility);
  const subject = invite.reset ? 'Your Lobby TV password link' : "You're invited to Lobby TV";

  return (
    <Modal
      title={invite.reset ? 'Password reset link ready' : 'Invite link ready'}
      onClose={onClose}
      footer={
        <Button variant="primary" onClick={onClose}>
          Done
        </Button>
      }
    >
      <p>
        Send this to <strong>{invite.email}</strong>. The link works once, for 7 days.
      </p>
      <textarea className="invite-message" readOnly value={message} rows={invite.reset ? 6 : 8} aria-label="Message to send" />
      <div className="share-row">
        {canShare && (
          <Button
            variant="primary"
            icon={<Send size={18} />}
            onClick={async () => {
              if (await shareText(subject, message)) toast('Shared.');
            }}
          >
            Share…
          </Button>
        )}
        <Button
          variant={canShare ? 'ghost' : 'primary'}
          icon={<Copy size={18} />}
          onClick={async () => {
            if (await copyText(message)) toast('Message copied. Paste it into a text or email.');
            else fail(new Error('Could not copy. Select the message and copy it by hand.'));
          }}
        >
          Copy message
        </Button>
        <a className="btn btn-ghost" href={mailtoLink(invite.email, subject, message)}>
          <Mail size={18} />
          <span>Email it</span>
        </a>
        <Button
          variant="ghost"
          icon={<Link2 size={18} />}
          onClick={async () => {
            if (await copyText(invite.link)) toast('Link copied.');
          }}
        >
          Copy just the link
        </Button>
      </div>
      <p className="muted small">
        <Users size={14} /> Only send it to the person it is for: whoever opens it can choose the password.
      </p>
    </Modal>
  );
}
