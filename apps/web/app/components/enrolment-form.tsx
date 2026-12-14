'use client';
import { Select, Input, Textarea, Button, Panel, Feedback } from './ui/controls';
import styles from './ui/form-layout.module.css';

import { useEffect, useState, useRef, type FormEvent } from 'react';
import { api } from './auth-ui';
type Person = { id: string; name: string };
type Choices = { members: Person[]; coordinators: Person[]; teams: Person[] };
type Draft = {
  memberId: string;
  coordinatorId: string;
  groupId: string | null;
  title: string;
  reason: string;
};
export function EnrolmentForm({
  client,
  csrf,
  onCreated,
  onSavingChange,
}: {
  client: string;
  csrf: string;
  onCreated?: () => void;
  onSavingChange?: (saving: boolean) => void;
}) {
  const [choices, setChoices] = useState<Choices | null>(null),
    [error, setError] = useState(''),
    [success, setSuccess] = useState(''),
    [busy, setBusy] = useState(false),
    [draft, setDraft] = useState<Draft | null>(null),
    [revision, setRevision] = useState(0);
  const form = useRef<HTMLFormElement>(null),
    review = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    let current = true;
    setChoices(null);
    setError('');
    api<Choices>('/enrolments/choices?clientId=' + client)
      .then((d) => {
        if (current) setChoices(d);
      })
      .catch((e) => {
        if (current) setError(e.message);
      });
    return () => {
      current = false;
    };
  }, [client, revision]);
  useEffect(() => {
    if (draft) review.current?.focus();
  }, [draft]);
  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setError('');
    setSuccess('');
    setDraft({
      memberId: String(fields.get('memberId')),
      coordinatorId: String(fields.get('coordinatorId')),
      groupId: fields.get('groupId') === 'none' ? null : String(fields.get('groupId')),
      title: String(fields.get('title')).trim(),
      reason: String(fields.get('reason')).trim(),
    });
  }
  async function create() {
    if (!draft || busy) return;
    setBusy(true);
    onSavingChange?.(true);
    setError('');
    try {
      await api('/enrolments', { ...draft, clientId: client, csrf });
      setSuccess(
        'Training record created for ' +
          choices?.members.find((m) => m.id === draft.memberId)?.name +
          '. Status: onboarding.',
      );
      setDraft(null);
      form.current?.reset();
      onCreated?.();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      onSavingChange?.(false);
    }
  }
  return (
    <Panel className={styles.panel} aria-labelledby="enrolment-heading">
      <h2 id="enrolment-heading">{onCreated ? 'Create enrolment' : 'Create a training record'}</h2>
      {!onCreated && (
        <p>
          Select the member, their primary coordinator and team. Sensitive assessment access is
          granted separately.
        </p>
      )}
      <Feedback error={error} success={success} />
      {!choices ? (
        error ? (
          <Button type="button" variant="secondary" onClick={() => setRevision((r) => r + 1)}>
            Retry enrolment choices
          </Button>
        ) : (
          <p role="status">Loading eligible people and teams…</p>
        )
      ) : choices.members.length === 0 || choices.coordinators.length === 0 ? (
        <p>Add an active member and coordinator before creating a training record.</p>
      ) : (
        <>
          <form ref={form} onSubmit={prepare} hidden={Boolean(draft)}>
            <label htmlFor="enrolment-member">{onCreated ? 'Member' : 'Training member'}</label>
            <Select id="enrolment-member" name="memberId" required defaultValue="">
              <option value="" disabled>
                Choose a member
              </option>
              {choices.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
            <label htmlFor="enrolment-coordinator">
              {onCreated ? 'Accountable coordinator' : 'Primary coordinator'}
            </label>
            <Select id="enrolment-coordinator" name="coordinatorId" required defaultValue="">
              <option value="" disabled>
                Choose a coordinator
              </option>
              {choices.coordinators.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
            <label htmlFor="enrolment-team">Team</label>
            <Select id="enrolment-team" name="groupId" required defaultValue="">
              <option value="" disabled>
                Choose a team or no team
              </option>
              <option value="none">No team</option>
              {choices.teams.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
            <label htmlFor="enrolment-title">
              {onCreated ? 'Programme title' : 'Training title'}
            </label>
            <Input
              placeholder={onCreated ? 'e.g. Customer care foundations' : undefined}
              id="enrolment-title"
              name="title"
              required
              maxLength={160}
            />
            <label htmlFor="enrolment-reason">
              {onCreated ? 'Reason' : 'Reason for creating this record'}
            </label>
            <Textarea
              rows={onCreated ? 1 : undefined}
              aria-describedby={onCreated ? 'enrolment-reason-help' : undefined}
              placeholder={onCreated ? 'Explain the change' : undefined}
              id="enrolment-reason"
              name="reason"
              required
              minLength={8}
              maxLength={2000}
            />
            {onCreated && (
              <small id="enrolment-reason-help">
                At least 8 characters. Recorded in the audit log.
              </small>
            )}
            <Button type="submit" variant="primary">
              {onCreated ? 'Review enrolment' : 'Review training record'}
            </Button>
          </form>
          {draft && (
            <div>
              <h3 ref={review} tabIndex={-1}>
                Review training record
              </h3>
              <dl>
                <dt>Member</dt>
                <dd>{choices.members.find((m) => m.id === draft.memberId)?.name}</dd>
                <dt>Primary coordinator</dt>
                <dd>{choices.coordinators.find((m) => m.id === draft.coordinatorId)?.name}</dd>
                <dt>Team</dt>
                <dd>
                  {draft.groupId
                    ? choices.teams.find((m) => m.id === draft.groupId)?.name
                    : 'No team'}
                </dd>
                <dt>Training title</dt>
                <dd>{draft.title}</dd>
                <dt>Reason</dt>
                <dd>{draft.reason}</dd>
              </dl>
              <p>
                This creates an onboarding record. If the member has a different primary
                coordinator, replace that allocation explicitly first.
              </p>
              <Button type="button" variant="primary" onClick={create} disabled={busy}>
                {busy ? 'Creating record…' : 'Create training record'}
              </Button>{' '}
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  setDraft(null);
                  setError('');
                  requestAnimationFrame(() => form.current?.querySelector('select')?.focus());
                }}
              >
                Back to edit
              </Button>
            </div>
          )}
        </>
      )}
    </Panel>
  );
}
