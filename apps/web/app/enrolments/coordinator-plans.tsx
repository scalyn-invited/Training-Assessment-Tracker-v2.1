'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button } from '../components/ui/controls';
import { api, Pending } from '../components/auth-ui';
import styles from '../dashboard/learners/learners.module.css';
import layout from './plans.module.css';
type Result = {
  records: {
    id: string;
    title: string;
    memberName: string;
    coordinator: string | null;
    private: boolean;
    status: string;
  }[];
  stages: string[];
  example: boolean;
  total: number;
};
function person(name: string) {
  return (
    <span className={styles.identity}>
      <b aria-hidden="true">
        {name
          .split(/\s+/)
          .filter((_, i, a) => i === 0 || i === a.length - 1)
          .map((w) => w[0])
          .join('')
          .toUpperCase()}
      </b>
      {name}
    </span>
  );
}
export function CoordinatorPlans({ client, name }: { client: string; name: string }) {
  const [params, setParams] = useState(
    () => new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search),
  );
  const [search, setSearch] = useState(params.get('search') ?? '');
  const [attempt, retry] = useState(0);
  const [result, setResult] = useState<{ key: string; data?: Result; error?: string }>();
  const stage = params.get('stage') ?? '';
  const value = Number(params.get('page'));
  const page = Number.isInteger(value) && value >= 1 && value <= 100000 ? value : 1;
  function update(key: string, value: string) {
    const q = new URLSearchParams(params);
    if (key !== 'page') q.delete('page');
    if (value) q.set(key, value);
    else q.delete(key);
    history.replaceState(null, '', '/enrolments' + (q.size ? '?' + q : ''));
    setParams(q);
  }
  useEffect(() => {
    if (search === (params.get('search') ?? '')) return;
    const timer = setTimeout(() => update('search', search), 300);
    return () => clearTimeout(timer);
  }, [search, params]);
  const query = new URLSearchParams({
    view: 'coordinator',
    clientId: client,
    page: String(page),
    search: params.get('search') ?? '',
    stage,
  }).toString();
  useEffect(() => {
    let current = true;
    setResult(undefined);
    api<Result>('/enrolments?' + query)
      .then((data) => {
        if (current) setResult({ key: query, data });
      })
      .catch((e) => {
        if (current) setResult({ key: query, error: e.message });
      });
    return () => {
      current = false;
    };
  }, [query, attempt]);
  const state = result?.key === query ? result : undefined,
    data = state?.data;
  return (
    <div className={styles.page + ' ' + layout.page}>
      <header className={styles.title}>
        <div>
          <h1>Learning plans</h1>
          {data?.example && <small>Example data</small>}
        </div>
        <p>Programmes you are enrolled in or oversee in {name}.</p>
      </header>
      <div className={styles.filters}>
        <label className={styles.search}>
          <img alt="" src="/images/people/search.svg" width={16} height={16} />
          <input
            aria-label="Search plans"
            placeholder="Search plans"
            maxLength={120}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <select aria-label="Stage" value={stage} onChange={(e) => update('stage', e.target.value)}>
          <option value="">Stage: All</option>
          {Array.from(new Set([...(data?.stages ?? []), ...(stage ? [stage] : [])])).map((v) => (
            <option key={v} value={v}>
              {v.charAt(0).toUpperCase() + v.slice(1)}
            </option>
          ))}
        </select>
      </div>
      {!data ? (
        <Pending error={state?.error ?? ''} retry={() => retry((a) => a + 1)} />
      ) : (
        <div className={styles.results}>
          <div className={styles.head + ' ' + layout.columns}>
            {['Programme', 'Member', 'Coordinator', 'Stage', ''].map((v) => (
              <span key={v}>{v}</span>
            ))}
          </div>
          {data.records.map((r) => (
            <article key={r.id} className={styles.row + ' ' + layout.columns}>
              <strong className={layout.programme}>
                <img alt="" src="/coordinator-overview/MenuBook1.svg" />
                {r.title}
              </strong>
              <div>
                <small>Member</small>
                {person(r.memberName)}
              </div>
              <div>
                <small>Coordinator</small>
                {r.coordinator ? (
                  person(r.coordinator)
                ) : (
                  <span>{r.private ? 'Restricted' : 'Not recorded'}</span>
                )}
              </div>
              <span className={styles.pill} data-tone="stage">
                {r.status.charAt(0).toUpperCase() + r.status.slice(1)}
              </span>
              <Link
                className={styles.open}
                aria-label={'Open ' + r.title}
                href={'/enrolments/' + r.id}
              >
                Open &rarr;
              </Link>
            </article>
          ))}
          {!data.records.length && (
            <p>
              {stage || params.get('search')
                ? 'No plans match these filters.'
                : 'No plans to show.'}
            </p>
          )}
          <footer>
            Showing {data.records.length} of {data.total} plans{' '}
            {page > 1 && <Button onClick={() => update('page', String(page - 1))}>Previous</Button>}
            {page * 20 < data.total && (
              <Button onClick={() => update('page', String(page + 1))}>Next</Button>
            )}
          </footer>
        </div>
      )}
    </div>
  );
}
