'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AppealRouting } from '../components/appeal-routing';
import { api, useContext, Guest } from '../components/auth-ui';
import { useRouter } from 'next/navigation';
import {
  Button,
  Panel,
  PageHeader,
  Feedback,
  Input,
  Select,
  Badge,
} from '../components/ui/controls';
import {
  assignmentStatuses,
  assignmentStatusLabels,
} from '../../../../packages/contracts/src/assessment-directory';
import { RowActions } from '../components/ui/row-actions';
import { DirectoryTable, Pagination } from '../components/ui/directory';
import controls from '../components/ui/controls.module.css';
import layout from '../components/ui/form-layout.module.css';
import styles from '../components/ui/assessment-directory.module.css';
type Row = { id: string; title: string; status: string; revision: number; version: number };
type Assigned = {
  author: boolean;
  assignments: {
    id: string;
    title: string;
    memberName: string;
    status: string;
    revision: number;
  }[];
  total: number;
  page: number;
};
type List = { definitions: Row[]; total: number; page: number; assigned: Assigned };
function Status({ value }: { value: string }) {
  const success = value === 'published' || value === 'approved';
  return (
    <Badge
      tone={
        success
          ? 'success'
          : value === 'rejected' || value === 'technical_failure'
            ? 'error'
            : undefined
      }
      className={`${styles.badge} ${value === 'draft' || value === 'assigned' ? styles.infoBadge : ''}`}
    >
      <span aria-hidden="true" className={success ? styles.successDot : styles.infoDot} />
      {value === 'published'
        ? 'Published'
        : (assignmentStatusLabels[value] ?? value.replaceAll('_', ' '))}
    </Badge>
  );
}
export default function Assessments() {
  const { context, error, load } = useContext(),
    [data, setData] = useState<List | null>(null),
    [failure, setFailure] = useState(''),
    [page, setPage] = useState(1),
    [retry, setRetry] = useState(0),
    [assignmentPage, setAssignmentPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const client = context?.client?.id;
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (context && !context.user) router.replace('/login');
  }, [context, router]);
  useEffect(() => {
    setData(null);
    setPage(1);
    setAssignmentPage(1);
    setSearchInput('');
    setSearch('');
    setStatus('');
  }, [context?.user?.id, client]);
  useEffect(() => {
    const query = searchInput.trim();
    if (query === search) return;
    const timer = setTimeout(() => {
      setSearch(query);
      setAssignmentPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, search]);
  useEffect(() => {
    if (!context?.user || !client) return;
    let cancelled = false;
    setFailure('');
    setLoading(true);
    (async () => {
      const assigned = await api<Assigned>(
        '/assessments/assignments?' +
          new URLSearchParams({ clientId: client, page: String(assignmentPage), search, status }),
      );
      const library = assigned.author
        ? await api<{ definitions: Row[]; total: number; page: number }>(
            '/assessments/definitions?' +
              new URLSearchParams({ clientId: client, page: String(page) }),
          )
        : { definitions: [], total: 0, page };
      return { ...library, assigned };
    })()
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch((e) => {
        if (!cancelled) setFailure(e.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [context?.user?.id, client, page, assignmentPage, retry, search, status]);
  return (
    <Guest>
      <div className={layout.page}>
        {!context?.user ? (
          <>
            <PageHeader title="Assessments" />
            <Feedback error={error} />
            {error ? (
              <Button onClick={() => void load()}>Try loading your session again</Button>
            ) : (
              <p role="status">Loading your session...</p>
            )}
          </>
        ) : !client ? (
          <>
            <PageHeader title="Choose a client" />
            <Link href="/clients">Choose your client</Link>
          </>
        ) : (
          <>
            <div className={styles.header}>
              <PageHeader title="Assessments">
                Complete assigned work and review evidence before planning the next step.
              </PageHeader>
              {data?.assigned.author && (
                <Link
                  className={`${controls.button} ${controls.primary} ${styles.build}`}
                  href="/assessments/definitions/new"
                >
                  Build an assessment
                </Link>
              )}
            </div>
            <Feedback error={failure} />
            {failure && (
              <Button disabled={loading} onClick={() => setRetry((n) => n + 1)}>
                Retry assessments
              </Button>
            )}
            {loading && <p role="status">Loading assessments...</p>}
            {data && (
              <>
                {data.assigned.author && (
                  <>
                    <Panel className={styles.panel}>
                      <div className={styles.cardHeader}>
                        <h2>Assessment definitions</h2>
                        <Badge>{data.total} revisions</Badge>
                      </div>
                      <div>
                        <DirectoryTable stacked className={`${styles.table} ${styles.definitions}`}>
                          <caption className="sr-only">Assessment definitions</caption>
                          <thead>
                            <tr>
                              <th scope="col">Assessment</th>
                              <th scope="col">Revision</th>
                              <th scope="col">Status</th>
                              <th scope="col">Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {data.definitions.map((row) => (
                              <tr key={row.id}>
                                <td data-label="Assessment">
                                  {row.title || 'Untitled assessment'}
                                </td>
                                <td data-label="Revision">Revision {row.revision}</td>
                                <td data-label="Status">
                                  <Status value={row.status} />
                                </td>
                                <td data-label="Actions">
                                  <RowActions
                                    label={`Actions for ${row.title || 'Untitled assessment'}, revision ${row.revision}`}
                                    actions={[
                                      {
                                        label:
                                          row.status === 'published'
                                            ? 'Revise assessment'
                                            : 'Edit draft',
                                        href: '/assessments/definitions/' + row.id,
                                      },
                                      ...(row.status === 'published'
                                        ? [
                                            {
                                              label: 'Assign assessment',
                                              href:
                                                '/assessments/definitions/' + row.id + '/assign',
                                            },
                                          ]
                                        : []),
                                    ]}
                                  />
                                </td>
                              </tr>
                            ))}
                            {!data.definitions.length && (
                              <tr>
                                <td colSpan={4}>
                                  No definitions yet. Build an assessment to begin.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </DirectoryTable>
                      </div>
                      <Pagination
                        hidden={data.total <= 20 && data.page <= 1}
                        className={styles.pagination}
                        aria-label="Assessment pages"
                      >
                        <Button
                          disabled={loading || data.page <= 1}
                          onClick={() => {
                            setPage(data.page - 1);
                            setRetry((n) => n + 1);
                          }}
                        >
                          Previous revisions
                        </Button>
                        <span> Page {data.page} </span>
                        <Button
                          disabled={loading || data.page * 20 >= data.total}
                          onClick={() => {
                            setPage(data.page + 1);
                            setRetry((n) => n + 1);
                          }}
                        >
                          Next revisions
                        </Button>
                      </Pagination>
                    </Panel>
                  </>
                )}
                <div
                  className={styles.toolbar}
                  role="search"
                  aria-label="Filter assigned assessments"
                >
                  <label className={styles.search}>
                    <span className="sr-only">Search assessments</span>
                    <span className={styles.searchIcon} aria-hidden="true" />
                    <Input
                      type="search"
                      maxLength={200}
                      placeholder="Search assessments"
                      value={searchInput}
                      onChange={(event) => setSearchInput(event.target.value)}
                    />
                  </label>
                  <label className={styles.filter}>
                    <span className="sr-only">Assessment status</span>
                    <span className={styles.filterIcon} aria-hidden="true" />
                    <Select
                      value={status}
                      onChange={(event) => {
                        setStatus(event.target.value);
                        setAssignmentPage(1);
                      }}
                    >
                      <option value="">Status: All</option>
                      {assignmentStatuses.map((value) => (
                        <option key={value} value={value}>
                          {assignmentStatusLabels[value]}
                        </option>
                      ))}
                    </Select>
                  </label>
                </div>
                <Panel className={styles.panel} aria-busy={loading}>
                  <h2 className="sr-only">Assigned assessments</h2>
                  <div>
                    <DirectoryTable stacked className={`${styles.table} ${styles.assignments}`}>
                      <caption className="sr-only">Assigned assessments</caption>
                      <thead>
                        <tr>
                          <th scope="col">Assessment</th>
                          <th scope="col">Member</th>
                          <th scope="col">Status</th>
                          <th scope="col">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.assigned.assignments.map((row) => (
                          <tr key={row.id}>
                            <td data-label="Assessment">
                              <span>
                                {' '}
                                <Link
                                  className={styles.titleLink}
                                  href={'/assessments/assignments/' + row.id}
                                >
                                  {row.title}
                                </Link>{' '}
                                · Revision {row.revision}
                              </span>
                            </td>
                            <td data-label="Member">{row.memberName}</td>
                            <td data-label="Status">
                              <Status value={row.status} />
                            </td>
                            <td data-label="Actions">
                              <RowActions
                                label={`Actions for ${row.title}, revision ${row.revision}, ${row.memberName}`}
                                actions={[
                                  {
                                    label: 'Open assessment',
                                    href: '/assessments/assignments/' + row.id,
                                  },
                                ]}
                              />
                            </td>
                          </tr>
                        ))}
                        {!data.assigned.assignments.length && (
                          <tr>
                            <td colSpan={4} className={styles.emptyCell}>
                              <div className={styles.empty}>
                                <span className={styles.emptyIcon} aria-hidden="true">
                                  <span />
                                </span>
                                <h3>
                                  {search || status
                                    ? 'No matching assessments'
                                    : 'No assessments yet'}
                                </h3>
                                <p>
                                  {search || status
                                    ? 'Try another search or status to find an assigned assessment.'
                                    : 'No assessments are available for your current client and permissions.'}
                                </p>
                                {(search || status) && (
                                  <Button
                                    onClick={() => {
                                      setSearchInput('');
                                      setSearch('');
                                      setStatus('');
                                      setAssignmentPage(1);
                                    }}
                                  >
                                    Clear filters
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </DirectoryTable>
                  </div>
                  <Pagination
                    hidden={data.assigned.total <= 20 && data.assigned.page <= 1}
                    className={styles.pagination}
                    aria-label="Assignment pages"
                  >
                    <Button
                      disabled={loading || data.assigned.page <= 1}
                      onClick={() => {
                        setAssignmentPage(data.assigned.page - 1);
                        setRetry((n) => n + 1);
                      }}
                    >
                      Previous assignments
                    </Button>
                    <span>Page {data.assigned.page}</span>
                    <Button
                      disabled={loading || data.assigned.page * 20 >= data.assigned.total}
                      onClick={() => {
                        setAssignmentPage(data.assigned.page + 1);
                        setRetry((n) => n + 1);
                      }}
                    >
                      Next assignments
                    </Button>
                  </Pagination>
                </Panel>
                <AppealRouting
                  key={`${context.user.id}:${client}`}
                  client={client}
                  csrf={context.csrf}
                />
                <Link className={styles.workspace} href="/dashboard">
                  Workspace
                </Link>
              </>
            )}
          </>
        )}
      </div>
    </Guest>
  );
}
