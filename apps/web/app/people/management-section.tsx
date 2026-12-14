'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { api, Guest, Pending, useContext } from '../components/auth-ui';
import {
  Badge,
  Button,
  Feedback,
  Input,
  PageHeader,
  Panel,
  Select,
} from '../components/ui/controls';
import { registerWorkGuard } from '../components/work-guard';
import { Dialog } from '../components/ui/dialog';
import { DirectoryTable } from '../components/ui/directory';
import { EnrolmentForm } from '../components/enrolment-form';
import { AppealRouting } from '../components/appeal-routing';
import { PromotionLedger } from '../components/promotions';
import type { AllocationData } from '../components/allocations';
import styles from './people.module.css';

type Section = 'programmes' | 'sensitive-access';
function useRead<T>(path: string, revision: number): { data?: T; error?: string } {
  const [result, setResult] = useState<{ key: string; data?: T; error?: string }>();
  const key = path + '#' + revision;
  useEffect(() => {
    let current = true;
    api<T>(path)
      .then((data) => {
        if (current) setResult({ key, data });
      })
      .catch((e) => {
        if (current) setResult({ key, error: e.message });
      });
    return () => {
      current = false;
    };
  }, [key, path]);
  return result?.key === key ? result : {};
}
export function ManagementSection({ section }: { section: Section }) {
  const { context, error, load } = useContext();
  return (
    <Guest>
      {!context ? (
        <Pending error={error} retry={load} />
      ) : !context.user ? (
        <Link href="/login">Sign in</Link>
      ) : !context.client ? (
        <Link href="/clients">Choose your client</Link>
      ) : !context.canAdmin ? (
        <PageHeader title="Client administration permission required" />
      ) : (
        <Workspace
          key={context.user.id + context.client.id + section}
          section={section}
          client={context.client.id}
          name={context.client.name}
          csrf={context.csrf}
        />
      )}
    </Guest>
  );
}
function hasDraft(side: HTMLElement | null) {
  const form = side?.querySelector('form');
  // Both creation forms start with blank fields, including their select placeholders.
  return !!form && Array.from(new FormData(form).values()).some(Boolean);
}
function Workspace({
  section,
  client,
  name,
  csrf,
}: {
  section: Section;
  client: string;
  name: string;
  csrf: string;
}) {
  const programmes = section === 'programmes';
  const [revision, refresh] = useState(0),
    [form, show] = useState<'team' | 'enrolment' | null>('enrolment');
  const side = useRef<HTMLElement>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!programmes || !form) return;
    return registerWorkGuard(() => ({ dirty: hasDraft(side.current), pending: saving }));
  }, [programmes, form, saving]);

  function switchForm(next: typeof form) {
    if (saving || form === next) return;
    if (
      hasDraft(side.current) &&
      !window.confirm('You have unsaved changes. Leave and discard these changes? Cancel to stay.')
    )
      return;
    show(next);
  }

  const counts = useRead<{ directoryTotal: number; sensitiveTotal: number }>(
    '/clients/people?clientId=' + client,
    revision,
  );
  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <PageHeader title="People">
          Everyone in {name}. Client Admin access does not grant access to private assessment
          content.
        </PageHeader>
        {programmes && (
          <div className={styles.actions}>
            <Button variant="secondary" disabled={saving} onClick={() => switchForm('team')}>
              <img alt="" src="/images/client-people/team-add.svg" /> Create team
            </Button>
            <Button variant="primary" disabled={saving} onClick={() => switchForm('enrolment')}>
              <img alt="" src="/images/client-people/programme-add.svg" /> Create enrolment
            </Button>
          </div>
        )}
      </div>
      <nav className={styles.tabs} aria-label="People sections">
        <Link href="/people">
          People {counts.data && <Badge>{counts.data.directoryTotal}</Badge>}
        </Link>
        <Link aria-current={programmes ? 'page' : undefined} href="/people/programmes">
          Programmes
        </Link>
        <Link aria-current={!programmes ? 'page' : undefined} href="/people/sensitive-access">
          Sensitive access {counts.data && <Badge>{counts.data.sensitiveTotal}</Badge>}
        </Link>
      </nav>
      {programmes ? (
        <div className={form ? styles.columns : styles.stack}>
          <div className={styles.stack}>
            <Enrolments client={client} revision={revision} />
            <AppealRouting client={client} csrf={csrf} programmes />
            <PromotionLedger client={client} csrf={csrf} programmes />
          </div>
          {form && (
            <aside ref={side} className={styles.side}>
              {form === 'team' ? (
                <Team
                  client={client}
                  csrf={csrf}
                  busy={saving}
                  setBusy={setSaving}
                  done={() => show('enrolment')}
                />
              ) : (
                <EnrolmentForm
                  client={client}
                  csrf={csrf}
                  onSavingChange={setSaving}
                  onCreated={() => refresh((n) => n + 1)}
                />
              )}
              <Button
                aria-label="Close form"
                className={styles.close}
                variant="ghost"
                disabled={saving}
                onClick={() => switchForm(null)}
              >
                <img alt="" src="/images/client-people/close.svg" />
              </Button>
            </aside>
          )}
        </div>
      ) : (
        <Sensitive
          client={client}
          csrf={csrf}
          revision={revision}
          refresh={() => refresh((n) => n + 1)}
        />
      )}
    </div>
  );
}
function Team({
  client,
  csrf,
  done,
  busy,
  setBusy,
}: {
  client: string;
  csrf: string;
  done: () => void;
  busy: boolean;
  setBusy: (value: boolean) => void;
}) {
  const [error, fail] = useState('');
  return (
    <Panel>
      <h2>Create team</h2>
      <Feedback error={error} />
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const f = new FormData(e.currentTarget);
          setBusy(true);
          fail('');
          try {
            await api('/clients/groups', {
              clientId: client,
              csrf,
              kind: 'team',
              name: f.get('name'),
              reason: f.get('reason'),
            });
            done();
          } catch (e) {
            fail((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Team name
          <Input disabled={busy} name="name" required maxLength={160} />
        </label>
        <label>
          Reason
          <Input disabled={busy} name="reason" required minLength={8} maxLength={2000} />
        </label>
        <Button variant="primary" disabled={busy} type="submit">
          {busy ? 'Creating…' : 'Create team'}
        </Button>
      </form>
    </Panel>
  );
}
function Enrolments({ client, revision }: { client: string; revision: number }) {
  const [page, setPage] = useState(1),
    [retry, reload] = useState(0);
  const { data, error } = useRead<{
    total: number;
    records: { id: string; title: string; memberName: string; status: string }[];
  }>('/enrolments?clientId=' + client + '&view=overview&page=' + page, revision + retry);
  return (
    <Panel className={styles.card}>
      <h2>Enrolments</h2>
      {error ? (
        <>
          <Feedback error={error} />
          <Button onClick={() => reload((n) => n + 1)}>Retry enrolments</Button>
        </>
      ) : !data ? (
        <p role="status">Loading enrolments…</p>
      ) : data.total === 0 ? (
        <div className={styles.placeholder}>
          <img alt="" src="/images/client-people/book.svg" />
          <strong>No enrolments yet</strong>
          <p>Create an enrolment to give a member a programme and an accountable coordinator.</p>
        </div>
      ) : (
        <>
          <DirectoryTable stacked className={styles.grants}>
            <thead>
              <tr>
                <th>Programme</th>
                <th>Member</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.records.map((r) => (
                <tr key={r.id}>
                  <td data-label="Programme">{r.title}</td>
                  <td data-label="Member">{r.memberName}</td>
                  <td data-label="Status">{r.status}</td>
                </tr>
              ))}
            </tbody>
          </DirectoryTable>
          <div className={styles.actions}>
            {page > 1 && <Button onClick={() => setPage(page - 1)}>Previous</Button>}
            {page * 12 < data.total && <Button onClick={() => setPage(page + 1)}>Next</Button>}
          </div>
        </>
      )}
    </Panel>
  );
}
function Person({ name, identifier }: { name: string; identifier: string }) {
  return (
    <span className={styles.person}>
      <span aria-hidden className={styles.avatar}>
        {name
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((n) => n[0])
          .join('')
          .toUpperCase()}
      </span>
      <span className={styles.identity}>
        {name}
        <small>{identifier}</small>
      </span>
    </span>
  );
}
function Sensitive({
  client,
  csrf,
  revision,
  refresh,
}: {
  client: string;
  csrf: string;
  revision: number;
  refresh: () => void;
}) {
  const { data, error } = useRead<AllocationData>(
    '/clients/administration?clientId=' + client,
    revision,
  );
  const [mode, open] = useState<'grant' | 'review' | null>(null),
    [id, select] = useState(''),
    [coordinator, chooseCoordinator] = useState(''),
    [busy, pending] = useState(false),
    [failure, fail] = useState(''),
    [message, success] = useState('');
  const emails = new Map(data?.candidates.map((person) => [person.id, person.email]));
  function identifier(membershipId: string) {
    return emails.get(membershipId) || `Membership ${membershipId}`;
  }
  const row = data?.allocations.find((r) => r.id === id),
    grants = data?.allocations.filter((r) => r.sensitive);
  const available =
    data?.allocations.filter((a) => a.coordinator_membership_id === coordinator && !a.sensitive) ??
    [];
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (mode) dialog.current?.showModal();
  }, [mode]);
  function dismiss() {
    dialog.current?.close();
    open(null);
  }
  function start(action: 'grant' | 'review', value = '') {
    open(action);
    select(value);
    chooseCoordinator('');
    fail('');
    success('');
  }
  return (
    <>
      <p className={styles.notice}>
        <img alt="" src="/images/client-people/lock.svg" /> A different Client Admin must grant
        access to an allocated coordinator. Granting access does not give approval authority.
      </p>
      <Feedback error={error} success={message} />
      {error ? (
        <Button onClick={refresh}>Retry access</Button>
      ) : !data ? (
        <p role="status">Loading granted access…</p>
      ) : (
        <Panel className={styles.card}>
          <header>
            <h2>Granted access</h2>
            {data.canGrantSensitive && (
              <Button variant="primary" onClick={() => start('grant')} disabled={busy}>
                <img alt="" src="/images/client-people/programme-add.svg" /> Grant sensitive access
              </Button>
            )}
          </header>
          <DirectoryTable stacked className={styles.grants}>
            <thead>
              <tr>
                <th>Coordinator</th>
                <th>Member</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {grants?.map((r) => (
                <tr key={r.id}>
                  <td data-label="Coordinator">
                    <Person
                      name={r.coordinator_name}
                      identifier={identifier(r.coordinator_membership_id)}
                    />
                  </td>
                  <td data-label="Member">
                    <Person name={r.member_name} identifier={identifier(r.member_membership_id)} />
                  </td>
                  <td data-label="Actions">
                    <Button variant="ghost" disabled={busy} onClick={() => start('review', r.id)}>
                      Review access <img alt="" src="/images/client-people/arrow.svg" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </DirectoryTable>
          {!grants?.length && <p>No sensitive access granted.</p>}
        </Panel>
      )}
      {mode && data && (
        <Dialog
          dialogRef={dialog}
          className={styles.editor}
          titleId="sensitive-editor-title"
          onCancel={(event) => {
            event.preventDefault();
            if (!busy) dismiss();
          }}
        >
          <h2 id="sensitive-editor-title">
            {mode === 'grant' ? 'Grant sensitive access' : 'Review access'}
          </h2>
          <Feedback error={failure} />
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!row || !data.canGrantSensitive || busy) return;
              const reason = new FormData(e.currentTarget).get('reason');
              pending(true);
              fail('');
              try {
                await api('/clients/sensitive', {
                  csrf,
                  clientId: client,
                  allocationId: row.id,
                  grant: mode === 'grant',
                  reason,
                });
                success(
                  mode === 'grant' ? 'Sensitive access granted.' : 'Sensitive access revoked.',
                );
                dismiss();
                refresh();
              } catch (e) {
                fail((e as Error).message);
              } finally {
                pending(false);
              }
            }}
          >
            {mode === 'grant' && (
              <>
                <label>
                  Coordinator
                  <Select
                    required
                    value={coordinator}
                    disabled={busy}
                    onChange={(e) => {
                      chooseCoordinator(e.target.value);
                      select('');
                      fail('');
                    }}
                  >
                    <option value="">Choose a coordinator</option>
                    {data.candidates
                      .filter((person) => person.coordinator)
                      .map((person) => (
                        <option key={person.id} value={person.id}>
                          {person.name} — {identifier(person.id)}
                        </option>
                      ))}
                  </Select>
                </label>
                <label>
                  Member
                  <Select
                    required
                    value={id}
                    disabled={!coordinator || !available.length || busy}
                    onChange={(e) => {
                      select(e.target.value);
                      fail('');
                    }}
                  >
                    <option value="">
                      {coordinator ? 'Choose an allocated member' : 'Choose a coordinator first'}
                    </option>
                    {available.map((allocation) => (
                      <option key={allocation.id} value={allocation.id}>
                        {allocation.member_name} — {identifier(allocation.member_membership_id)} (
                        {allocation.kind})
                      </option>
                    ))}
                  </Select>
                </label>
                <p>
                  {coordinator && !available.length
                    ? 'This coordinator has no allocated members awaiting sensitive access.'
                    : 'Choose an allocated member who still needs sensitive access.'}{' '}
                  <Link href="/administration#sensitive-access">Manage allocations</Link>
                </p>
              </>
            )}
            {row && (
              <p className={styles.identity}>
                {row.coordinator_name} — {identifier(row.coordinator_membership_id)} →{' '}
                {row.member_name} — {identifier(row.member_membership_id)} ({row.kind})
              </p>
            )}
            {data.canGrantSensitive && row && (
              <>
                <label>
                  Reason
                  <Input key={id} name="reason" required minLength={8} maxLength={2000} />
                </label>
                <label>
                  <input key={id} type="checkbox" required /> I have checked the coordinator and
                  member.
                </label>
                <Button
                  variant={mode === 'grant' ? 'primary' : 'danger'}
                  type="submit"
                  disabled={busy}
                >
                  {busy
                    ? 'Saving…'
                    : mode === 'grant'
                      ? 'Confirm grant'
                      : 'Revoke sensitive access'}
                </Button>
              </>
            )}
            <Button type="button" disabled={busy} onClick={dismiss}>
              Close
            </Button>
          </form>
        </Dialog>
      )}
    </>
  );
}
