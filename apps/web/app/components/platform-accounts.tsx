'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { useDirectorySearch } from './use-directory-search';
import { api } from './auth-ui';
import { Button, Input, Select, Panel, Feedback } from './ui/controls';
import { Pagination } from './ui/directory';
import styles from './account-access.module.css';
type Choice = { id: string; name: string };
type Account = {
  id: string;
  name: string;
  email: string;
  permission_version: number;
  memberships: Choice[];
  roles: { clientId: string; role: string }[];
  defaultClientId: string;
};
type Directory = {
  accounts: Account[];
  clients: Choice[];
  total: number;
  page: number;
  allowJoin: boolean;
};
export function PlatformAccounts({ csrf, onChanged }: { csrf: string; onChanged: () => void }) {
  const [data, setData] = useState<Directory | null>(null),
    [revision, setRevision] = useState(0);
  const urlQuery = useSearchParams().toString();
  const [locationQuery, setLocationQuery] = useState(urlQuery);
  useEffect(() => {
    const restore = () => setLocationQuery(window.location.search);
    restore();
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, [urlQuery]);
  const params = new URLSearchParams(locationQuery);
  const query = (params.get('account_search') ?? '').slice(0, 120);
  const rawPage = Number(params.get('account_page') ?? 1);
  const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 100000 ? rawPage : 1;
  const searchInput = useRef<HTMLInputElement>(null);
  function navigate(search: string, nextPage: number) {
    const url = new URL(window.location.href);
    url.hash = 'client-account-access';
    if (search) url.searchParams.set('account_search', search);
    else url.searchParams.delete('account_search');
    if (nextPage > 1) url.searchParams.set('account_page', String(nextPage));
    else url.searchParams.delete('account_page');
    if (url.href !== window.location.href)
      window.history.pushState(null, '', url.pathname + url.search + url.hash);
  }
  const search = useDirectorySearch(
    query,
    params.toString(),
    (value) => navigate(value, 1),
    'account_search',
  );
  const [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [success, setSuccess] = useState('');
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    api<Directory>(
      '/platform/client-accounts?' + new URLSearchParams({ search: query, page: String(page) }),
    )
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [query, page, revision]);
  const reload = () => setRevision((n) => n + 1);
  return (
    <Panel
      id="client-account-access"
      className={styles.directory}
      aria-label="Client account access"
      aria-busy={loading}
    >
      <h2>Client account access</h2>
      <p>
        Choose an account and client before changing access. Client Admin access does not grant
        training review permissions.
      </p>
      <form
        className={styles.form}
        role="search"
        aria-label="Find client accounts"
        onSubmit={(e) => {
          e.preventDefault();
          search.submit();
        }}
      >
        <label>
          Search accounts
          <Input
            ref={searchInput}
            type="search"
            name="search"
            maxLength={120}
            value={search.draft}
            onChange={(event) => search.change(event.target.value)}
            enterKeyHint="search"
          />
        </label>
        <Button type="submit">Search</Button>
        <Button
          onClick={() => {
            search.clear();
            searchInput.current?.focus();
          }}
        >
          Clear search
        </Button>
      </form>
      <Feedback error={error} success={success} />
      {error && <Button onClick={reload}>Reload accounts</Button>}
      {loading && <p role="status">Loading accounts...</p>}
      {data && !loading && !error && (
        <>
          <p role="status">{data.total} matching accounts</p>
          {!data.accounts.length && (
            <p>No accounts match this search. Clear search or try another name or email.</p>
          )}
          {data.accounts.map((account) => (
            <AccountAccess
              key={account.id + ':' + account.permission_version + ':' + revision}
              account={account}
              clients={data.clients}
              allowJoin={data.allowJoin}
              csrf={csrf}
              reload={reload}
              onSaved={() => {
                setSuccess(`Access updated for ${account.name}. Affected sessions have ended.`);
                reload();
                onChanged();
              }}
            />
          ))}
          <Pagination aria-label="Client account pages">
            <Button disabled={page <= 1} onClick={() => navigate(query, page - 1)}>
              Previous accounts
            </Button>
            <span>Page {page}</span>
            <Button disabled={page * 20 >= data.total} onClick={() => navigate(query, page + 1)}>
              Next accounts
            </Button>
          </Pagination>
        </>
      )}
    </Panel>
  );
}
export function AccountAccess({
  account,
  clients,
  allowJoin,
  csrf,
  reload,
  onSaved,
  expanded = false,
}: {
  account: Account;
  clients: Choice[];
  allowJoin: boolean;
  csrf: string;
  reload: () => void;
  onSaved: () => void;
  expanded?: boolean;
}) {
  const [client, setClient] = useState(account.defaultClientId),
    [action, setAction] = useState(''),
    [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [stale, setStale] = useState(false);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || stale || !confirmed) return;
    const reason = String(new FormData(e.currentTarget).get('reason'));
    setBusy(true);
    setError('');
    try {
      await api('/platform/client-accounts', {
        csrf,
        clientId: client,
        userId: account.id,
        action,
        expectedVersion: account.permission_version,
        reason,
      });
      onSaved();
    } catch (failure) {
      const e = failure as Error & { code?: string };
      setError(e.message);
      setStale(e.code === 'account_version_conflict');
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className={styles.account} open={expanded || undefined}>
      <summary>
        {account.name} - {account.email}
      </summary>
      <p>
        Current clients:{' '}
        {account.memberships.map((m) => m.name).join(', ') || 'No active client membership'}
      </p>
      <p>
        Client roles:{' '}
        {account.roles
          .map(
            (r) =>
              `${clients.find((c) => c.id === r.clientId)?.name ?? 'Unavailable client'}: ${r.role}`,
          )
          .join('; ') || 'None'}
      </p>
      <form
        className={styles.form}
        aria-label={'Manage client access for ' + account.email}
        onSubmit={save}
        aria-busy={busy}
      >
        <fieldset disabled={busy || stale}>
          <label>
            Client
            <Select
              required
              value={client}
              onChange={(e) => {
                setClient(e.target.value);
                setConfirmed(false);
              }}
            >
              <option value="">Choose a client</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </label>
          <label>
            Action
            <Select
              required
              value={action}
              onChange={(e) => {
                setAction(e.target.value);
                setConfirmed(false);
              }}
            >
              <option value="">Choose an action</option>
              {allowJoin && <option value="join">Join client</option>}
              <option value="grant">Grant Client Admin</option>
              <option value="revoke">Revoke Client Admin</option>
            </Select>
          </label>
          {!allowJoin && (
            <p>Joining another client requires an invitation accepted by the account owner.</p>
          )}
          <label>
            Reason
            <Input name="reason" required minLength={8} maxLength={2000} />
          </label>
          <label className={styles.confirmation}>
            <Input
              type="checkbox"
              required
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />{' '}
            I confirm this access change for {account.name} in{' '}
            {clients.find((c) => c.id === client)?.name ?? 'the selected client'}.
          </label>
          <p>Affected sessions will end. Review the account, client and action before applying.</p>
          <Button type="submit" disabled={busy || stale}>
            {busy ? 'Updating access...' : 'Apply access change'}
          </Button>
        </fieldset>
        <Feedback error={error} />
        {stale && <Button onClick={reload}>Reload accounts</Button>}
      </form>
    </details>
  );
}
