'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api, useContext, Guest, Pending } from '../../components/auth-ui';
import { ClientSettingsHeader, SettingsCard, SettingsIcon } from '../../components/client-settings';
import { Button, Feedback } from '../../components/ui/controls';
import { PasswordField } from '../../components/ui/password';
import { useWorkGuard } from '../../components/use-work-guard';
import { leaveAfterConfirmedMutation } from '../../components/work-guard';
import styles from '../../components/ui/client-settings.module.css';

export default function PasswordSettings() {
  const { context, error: contextError, load } = useContext();
  const router = useRouter();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [dirty, setDirty] = useState(false);
  const submitting = useRef(false);
  useWorkGuard({ dirty, pending: busy });
  useEffect(() => {
    if (context && !context.user) router.replace('/login');
  }, [context, router]);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!context?.user || submitting.current) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    if (values.get('next') !== values.get('confirmation')) {
      setError('The passwords must match.');
      return;
    }
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      await api('password', {
        csrf: context.csrf,
        current: String(values.get('current')),
        next: String(values.get('next')),
        confirmation: String(values.get('confirmation')),
      });
      form.reset();
      setDirty(false);
      leaveAfterConfirmedMutation('/login?passwordChanged=1');
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  return (
    <Guest>
      {!context?.user ? (
        <Pending error={contextError} retry={load} />
      ) : (
        <div className={styles.page}>
          <ClientSettingsHeader tab="password" client={context.client?.name} />
          <SettingsCard title="Change password" className={styles.password}>
            {context.authMode !== 'local_password' ? (
              <div className={styles.body}>
                <p>Password settings are unavailable for simulated sign-in.</p>
                <Link href="/dashboard">Return to workspace</Link>
              </div>
            ) : (
              <form className={styles.body} onSubmit={save} onChange={() => setDirty(true)}>
                <Feedback error={error} />
                <fieldset className={styles.passwordFields} disabled={busy}>
                  <PasswordField
                    name="current"
                    label="Current password"
                    placeholder="Enter current password"
                    requiredMark
                    iconToggle
                  />
                  <PasswordField
                    name="next"
                    label="New password"
                    placeholder="At least 15 characters"
                    requiredMark
                    creation
                    iconToggle
                  />
                  <PasswordField
                    name="confirmation"
                    label="Confirm new password"
                    creation
                    placeholder="Repeat new password"
                    requiredMark
                    showHelp={false}
                    iconToggle
                  />
                </fieldset>
                <p className={styles.notice}>
                  <SettingsIcon name="info" />
                  Saving ends all sessions. You will sign in again.
                </p>
                <div className={styles.actions}>
                  <Button type="submit" variant="primary" disabled={busy} aria-busy={busy}>
                    {busy ? 'Saving password...' : 'Save password'}
                  </Button>
                </div>
              </form>
            )}
          </SettingsCard>
        </div>
      )}
    </Guest>
  );
}
