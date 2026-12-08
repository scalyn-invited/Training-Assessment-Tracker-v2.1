'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, useContext, Guest, Pending } from '../components/auth-ui';
import {
  Button,
  Panel,
  PageHeader,
  Feedback,
  Input,
  Select,
  Badge,
} from '../components/ui/controls';
import { DirectoryTable, Pagination } from '../components/ui/directory';
import controls from '../components/ui/controls.module.css';
import styles from './people.module.css';

type People = {
  people: { id: string; name: string; sync_policy: string; active: boolean; roles: string[] }[];
  total: number;
  directoryTotal: number;
  sensitiveTotal: number;
};
const roleNames: Record<string, string> = {
  admin: 'Client Admin',
  coordinator: 'Coordinator',
  member: 'Member',
};
function Icon({ name }: { name: 'add' | 'search' | 'filter' | 'dot' | 'arrow' }) {
  return (
    <img src={`/images/client-people/${name}.svg`} alt="" aria-hidden="true" draggable={false} />
  );
}
export default function People() {
  const { context, error, load } = useContext(),
    router = useRouter(),
    client = context?.client?.id;
  const [data, setData] = useState<People | null>(null),
    [failure, setFailure] = useState(''),
    [page, setPage] = useState(1),
    [retry, setRetry] = useState(0),
    [search, setSearch] = useState(''),
    [role, setRole] = useState('all');
  useEffect(() => {
    if (context && !context.user) router.replace('/login');
  }, [context, router]);
  useEffect(() => {
    setPage(1);
    setSearch('');
    setRole('all');
  }, [client]);
  useEffect(() => {
    if (!client) return;
    let current = true;
    setData(null);
    setFailure('');
    const timer = setTimeout(
      () => {
        api<People>(
          '/clients/people?' +
            new URLSearchParams({ clientId: client, page: String(page), search, role }),
        )
          .then((row) => {
            if (current) setData(row);
          })
          .catch((e) => {
            if (current) setFailure(e.message);
          });
      },
      search ? 250 : 0,
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [client, page, retry, search, role]);
  return (
    <Guest>
      {!context?.user ? (
        <Pending error={error} retry={load} />
      ) : (
        <div className={styles.page}>
          <div className={styles.header}>
            <PageHeader title="People">
              Everyone in {context.client?.name ?? 'this client'}. Client Admin access does not
              grant access to private assessment content.
            </PageHeader>
            {context.canAdmin && (
              <Link
                className={`${controls.button} ${controls.primary} ${styles.add}`}
                href="/accounts"
              >
                <Icon name="add" />
                Add account
              </Link>
            )}
          </div>
          {context.canAdmin && (
            <>
              <nav className={styles.tabs} aria-label="People sections">
                <Link href="/people" aria-current="page">
                  People{data && <Badge>{data.directoryTotal ?? data.total}</Badge>}
                </Link>
                <Link href="/administration#programmes">Programmes</Link>
                <Link href="/administration#sensitive-access">
                  Sensitive access
                  {data && data.sensitiveTotal !== undefined && (
                    <Badge>{data.sensitiveTotal}</Badge>
                  )}
                </Link>
              </nav>
              <div className={styles.filters}>
                <label className={styles.search}>
                  <span className="sr-only">Search people</span>
                  <Icon name="search" />
                  <Input
                    type="search"
                    placeholder="Search people"
                    maxLength={120}
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                  />
                </label>
                <label className={styles.role}>
                  <span className="sr-only">Role</span>
                  <Icon name="filter" />
                  <Select
                    aria-label="Role"
                    value={role}
                    onChange={(e) => {
                      setRole(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="all">Role: All</option>
                    <option value="admin">Client Admin</option>
                    <option value="coordinator">Coordinator</option>
                    <option value="member">Member</option>
                  </Select>
                </label>
              </div>
            </>
          )}
          <Feedback error={failure} />
          {failure && <Button onClick={() => setRetry((n) => n + 1)}>Retry people</Button>}
          {!data && !failure && <p role="status">Loading client members...</p>}
          {data && (
            <Panel className={styles.directory} aria-label="People in the active client">
              <DirectoryTable stacked className={styles.table}>
                <caption className="sr-only">
                  People with an active membership in the selected client
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Person</th>
                    <th scope="col">Role</th>
                    <th scope="col">Status</th>
                    <th scope="col">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.people.map((person) => (
                    <tr key={person.id}>
                      <td data-label="Person">
                        <div className={styles.person}>
                          <span className={styles.avatar} aria-hidden="true">
                            {person.name
                              .trim()
                              .split(/\s+/)
                              .map((n) => n[0])
                              .slice(0, 2)
                              .join('')
                              .toUpperCase()}
                          </span>
                          <span>{person.name}</span>
                        </div>
                      </td>
                      <td data-label="Role">
                        {person.roles?.length
                          ? person.roles.map((r) => roleNames[r] ?? r).join(', ')
                          : 'No assigned role'}
                      </td>
                      <td data-label="Status">
                        <Badge
                          className={styles.status}
                          tone={person.active ? 'success' : 'warning'}
                        >
                          {person.active && <Icon name="dot" />}
                          {person.active ? 'Active' : 'Suspended'}
                        </Badge>
                      </td>
                      <td data-label="Actions">
                        <Link
                          className={styles.manage}
                          aria-label={`Manage ${person.name}`}
                          href={
                            '/administration?' +
                            new URLSearchParams({ search: person.name, person: person.id })
                          }
                        >
                          Manage
                          <Icon name="arrow" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                  {!data.people.length && (
                    <tr>
                      <td colSpan={4} className={styles.empty}>
                        {search || role !== 'all'
                          ? 'No people match these filters.'
                          : 'No people are available in this client.'}
                        {(search || role !== 'all') && (
                          <Button
                            onClick={() => {
                              setSearch('');
                              setRole('all');
                              setPage(1);
                            }}
                          >
                            Clear filters
                          </Button>
                        )}
                      </td>
                    </tr>
                  )}
                </tbody>
              </DirectoryTable>
              <div className={styles.footer}>
                <span role="status">
                  Showing {data.people.length ? (page - 1) * 20 + 1 : 0}
                  {data.people.length > 1 ? `-${(page - 1) * 20 + data.people.length}` : ''} of{' '}
                  {data.total} people
                </span>
                {(data.total > 20 || page > 1) && (
                  <Pagination aria-label="People pages">
                    <Button disabled={page === 1} onClick={() => setPage((n) => n - 1)}>
                      Previous people
                    </Button>
                    <span>
                      Page {page} of {Math.max(1, Math.ceil(data.total / 20))}
                    </span>
                    <Button
                      disabled={page * 20 >= data.total}
                      onClick={() => setPage((n) => n + 1)}
                    >
                      Next people
                    </Button>
                  </Pagination>
                )}
              </div>
            </Panel>
          )}
        </div>
      )}
    </Guest>
  );
}
