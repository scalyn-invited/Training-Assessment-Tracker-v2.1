'use client';
import { useEffect, useRef, useState } from 'react';
import { api, devSessionChanged, type Context } from './auth-ui';
import { requestWorkLeave, leaveAfterConfirmedMutation } from './work-guard';
import { Button, Input, Select, Feedback } from './ui/controls';
import { Dialog } from './ui/dialog';
import styles from './ui/dev-user-switcher.module.css';

type Account = {
  id: string;
  name: string;
  email: string;
  globalAdmin: boolean;
  memberships: { name: string; roles: string[] }[];
};
type ClientOption = { id: string; name: string };
type Accounts = {
  users: Account[];
  total: number;
  page: number;
  pageSize: number;
  clients: ClientOption[];
};

export function DevUserSwitcher({
  context,
  open,
  onClose,
}: {
  context: Context;
  open: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const switching = useRef(false);
  const [query, setQuery] = useState(''),
    [page, setPage] = useState(1);
  const [role, setRole] = useState('all');
  const [clientId, setClientId] = useState('');
  const [clients, setClients] = useState<ClientOption[] | null>(null);
  const [result, setResult] = useState<Accounts | null>(null),
    [error, setError] = useState('');
  const [retry, setRetry] = useState(0),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      dialog.current?.showModal();
      searchInput.current?.focus();
    }
  }, [open]);
  useEffect(() => {
    if (!open) return;
    let current = true;
    setResult(null);
    setError('');
    const timer = window.setTimeout(() => {
      api<Accounts>(
        `dev-users?search=${encodeURIComponent(query)}&page=${page}&role=${role}${clientId ? '&clientId=' + encodeURIComponent(clientId) : ''}`,
      )
        .then((data) => {
          if (current) {
            setResult(data);
            setClients(data.clients);
          }
        })
        .catch((e) => {
          if (current) setError(e.message);
        });
    }, 300);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [open, query, page, role, clientId, retry]);
  async function switchTo(user: Account) {
    if (switching.current) return;
    switching.current = true;
    if (!(await requestWorkLeave())) {
      switching.current = false;
      return;
    }
    setBusy(true);
    setError('');
    try {
      const switched = await api<{ user: { global_admin: boolean } }>('dev-switch-user', {
        csrf: context.csrf,
        userId: user.id,
      });
      leaveAfterConfirmedMutation(switched.user.global_admin ? '/platform' : '/clients');
    } catch (e) {
      setError((e as Error).message);
      // The shared shell requires context reconciliation after an uncertain identity mutation.
    }
  }
  return (
    <>
      <Dialog
        dialogRef={dialog}
        titleId="dev-switch-title"
        className={styles.dialog}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={onClose}
      >
        <div className={styles.heading}>
          <h2 id="dev-switch-title">Switch user</h2>
          <Button disabled={busy} onClick={() => dialog.current?.close()}>
            Close
          </Button>
        </div>
        <p>
          Development only. Use another test account without its password or MFA code. All tabs in
          this browser share the selected user.
        </p>
        <p>
          Current user: <strong>{context.user?.name}</strong> ({context.user?.email})
        </p>
        <div className={styles.filters}>
          <div>
            <label htmlFor="dev-user-search">Search name or email</label>
            <Input
              ref={searchInput}
              id="dev-user-search"
              type="search"
              maxLength={200}
              value={query}
              disabled={busy}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
                setResult(null);
              }}
            />
          </div>
          <div>
            <label htmlFor="dev-user-role">Role</label>
            <Select
              id="dev-user-role"
              value={role}
              disabled={busy}
              onChange={(e) => {
                setRole(e.target.value);
                setPage(1);
                setResult(null);
              }}
            >
              <option value="all">All roles</option>
              <option value="global_admin">Global Admin</option>
              <option value="client_admin">Client Admin</option>
              <option value="coordinator">Coordinator</option>
              <option value="member">Learner</option>
            </Select>
          </div>
          <div>
            <label htmlFor="dev-user-client">Client</label>
            <Select
              id="dev-user-client"
              value={clientId}
              disabled={busy || clients === null}
              onChange={(e) => {
                setClientId(e.target.value);
                setPage(1);
                setResult(null);
              }}
            >
              <option value="">All clients</option>
              {clientId && clients && !clients.some((client) => client.id === clientId) && (
                <option value={clientId}>Unavailable client</option>
              )}
              {clients?.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.name}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <Feedback error={error} />
        {error && !busy && (
          <Button onClick={() => setRetry((n) => n + 1)}>Try loading again</Button>
        )}
        {busy ? (
          <p role="status">Switching user…</p>
        ) : !result && !error ? (
          <p role="status">Loading test accounts…</p>
        ) : null}
        {result && !busy && (
          <>
            <p role="status">
              {result.total} available test {result.total === 1 ? 'account' : 'accounts'}
            </p>
            {result.users.length === 0 ? (
              <>
                <p>
                  {role !== 'all' || clientId
                    ? 'No test accounts match your filters.'
                    : query
                      ? 'No test accounts match your search.'
                      : 'No available test accounts on this page.'}
                </p>
                <Button
                  onClick={() => {
                    setQuery('');
                    setRole('all');
                    setClientId('');
                    setPage(1);
                  }}
                >
                  Reset filters
                </Button>
              </>
            ) : (
              <table className={styles.accounts} role="table" aria-label="Available test accounts">
                <thead role="rowgroup">
                  <tr role="row">
                    <th scope="col">User</th>
                    <th scope="col">Platform role</th>
                    <th scope="col">Client roles</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody role="rowgroup">
                  {result.users.map((user) => (
                    <tr key={user.id} role="row">
                      <td role="cell" data-label="User">
                        <strong>{user.name}</strong>
                        <span>{user.email}</span>
                      </td>
                      <td role="cell" data-label="Platform role">
                        <span>{user.globalAdmin ? 'Global Admin' : 'No platform role'}</span>
                      </td>
                      <td role="cell" data-label="Client roles">
                        {user.memberships.length === 0 && <span>No active client memberships</span>}
                        {user.memberships.map((membership, index) => (
                          <span key={index}>
                            {membership.name}:{' '}
                            {membership.roles
                              .map(
                                (role) =>
                                  ({
                                    admin: 'Client Admin',
                                    coordinator: 'Coordinator',
                                    member: 'Learner',
                                  })[role] ?? role,
                              )
                              .join(', ') || 'No assigned role'}
                          </span>
                        ))}
                      </td>
                      <td role="cell" data-label="Action">
                        <Button
                          disabled={user.id === context.user?.id}
                          onClick={() => void switchTo(user)}
                          aria-label={
                            user.id === context.user?.id
                              ? `Current user: ${user.name}`
                              : `Switch to this user: ${user.name} (${user.email})`
                          }
                        >
                          {user.id === context.user?.id ? 'Current user' : 'Switch to this user'}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {result.total > result.pageSize && (
              <div className={styles.heading}>
                <Button
                  disabled={page === 1}
                  onClick={() => {
                    setResult(null);
                    setPage(page - 1);
                  }}
                >
                  Previous
                </Button>
                <span>
                  Page {page} of {Math.ceil(result.total / result.pageSize)}
                </span>
                <Button
                  disabled={page * result.pageSize >= result.total}
                  onClick={() => {
                    setResult(null);
                    setPage(page + 1);
                  }}
                >
                  Next
                </Button>
              </div>
            )}
          </>
        )}
      </Dialog>
    </>
  );
}

export function DevSessionChangeGuard() {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const changed = () => dialog.current?.showModal();
    window.addEventListener('trackerdevsessionchanged', changed);
    if (devSessionChanged()) changed();
    return () => window.removeEventListener('trackerdevsessionchanged', changed);
  }, []);
  return (
    <Dialog
      dialogRef={dialog}
      titleId="dev-session-changed"
      className={styles.dialog}
      onCancel={(e) => e.preventDefault()}
    >
      <h2 id="dev-session-changed">User changed in another tab</h2>
      <p>
        Reload to verify the current user before continuing. Unsaved changes in this tab will be
        discarded when you reload.
      </p>
      <Button onClick={() => leaveAfterConfirmedMutation(window.location.href)}>
        Reload current session
      </Button>
    </Dialog>
  );
}
