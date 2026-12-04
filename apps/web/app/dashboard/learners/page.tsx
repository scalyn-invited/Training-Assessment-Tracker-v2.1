'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Guest, useContext, api, Pending } from '../../components/auth-ui';
import { Icon } from '../../components/workspace-icon';
import {
  formatTaskDueDate,
  type TaskDeadline,
} from '../../../../../packages/contracts/src/task-deadline';
import styles from './learners.module.css';
type Plan = {
  id: string;
  title: string;
  status: string;
  team: string | null;
  restricted: boolean;
  task: (TaskDeadline & { kind: string; overdue: boolean }) | null;
};
type Learner = { id: string; name: string; example: boolean; plans: Plan[]; overdue: boolean };
type List = { rows: Learner[]; teams: string[]; stages: string[]; example: boolean; total: number };
type Foundation = {
  durationWeeks?: number;
  dailyMinutes?: number;
  timezone?: string;
  version?: number;
  coordinatorName?: string;
  canManage?: boolean;
  hasCurriculum?: boolean;
  canDetails: boolean;
};
function useRecord<T>(path: string) {
  const [result, set] = useState<{ path: string; data?: T; error?: string }>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    if (path) {
      set(undefined);
      api<T>(path)
        .then((data) => {
          if (active) set({ path, data });
        })
        .catch((e) => {
          if (active) set({ path, error: e.message });
        });
    }
    return () => {
      active = false;
    };
  }, [path, attempt]);
  return {
    data: result?.path === path ? result.data : undefined,
    error: result?.path === path ? result.error : undefined,
    retry: () => retry((a) => a + 1),
  };
}
function taskName(p?: Plan) {
  return p?.task
    ? p.task.kind === 'assign_assessment'
      ? 'Assign assessment'
      : p.task.kind === 'review_requirement'
        ? 'Review requirement'
        : 'Check evidence'
    : p?.restricted
      ? 'Restricted'
      : 'No recorded task';
}
function Detail({ learner, client, back }: { learner: Learner; client: string; back: string }) {
  const [selected, choose] = useState('');
  const p = learner.plans.find((p) => p.id === selected) ?? learner.plans[0];
  const foundation = useRecord<Foundation>(p ? '/enrolments/' + p.id + '?clientId=' + client : '');
  const f = foundation.data;
  const restricted = p?.restricted || f?.canDetails === false;
  const actions = [
    {
      label: 'Learning plan',
      hint: 'Today and the learning plan',
      icon: 'book',
      path: '',
      show: !!p,
    },
    {
      label: 'Progress and evidence',
      hint: 'Needs sensitive access',
      icon: 'clipboard',
      path: '/progress',
      show: f?.canDetails,
    },
    {
      label: 'Onboarding and plan setup',
      hint: 'Primary coordinator only',
      icon: 'settings',
      path: '/onboarding',
      show: f?.canManage,
    },
    {
      label: 'Curriculum and versions',
      hint: 'When a version exists',
      icon: 'book',
      path: '/plan',
      show: f?.hasCurriculum,
    },
  ];
  const summary = [
    [
      'Stage',
      p ? (
        <span className={styles.pill} data-tone={p.status === 'active' ? 'success' : 'stage'}>
          {stageLabel(p.status)}
        </span>
      ) : (
        'Not recorded'
      ),
    ],
    [
      'Attention',
      <span className={styles.pill} data-tone={p?.task?.overdue ? 'warning' : 'neutral'}>
        {restricted ? 'Restricted' : p?.task?.overdue ? 'Overdue' : 'No recorded alert'}
      </span>,
    ],
    ['Next task', restricted ? 'Restricted' : taskName(p)],
    ['Due', restricted ? 'Restricted' : p?.task ? formatTaskDueDate(p.task) : 'No due date set'],
    ['Team', restricted ? 'Restricted' : (p?.team ?? 'Not recorded')],
    ['Primary coordinator', restricted ? 'Restricted' : (f?.coordinatorName ?? 'Not recorded')],
  ] as const;
  return (
    <>
      <Link className={styles.detailBack} href={back}>
        Back to My Learners
      </Link>
      <header className={styles.title}>
        <div>
          <h1>{learner.name}</h1>
          {learner.example && <small>Example data</small>}
        </div>
        <p>{[p?.team, p?.title].filter(Boolean).join(' · ')}</p>
      </header>
      <aside className={styles.notice}>
        <img src="/coordinator-overview/Info.svg" alt="" />
        <div>
          <strong>
            {restricted
              ? 'Private training details require separate sensitive access.'
              : f?.canDetails
                ? 'You have sensitive access to this learning plan.'
                : 'You can see this assigned learner.'}
          </strong>
          <p>
            Answers, evidence and scores stay on their own pages. This page shows summary
            information only.
          </p>
        </div>
      </aside>
      {learner.plans.length > 1 && (
        <label>
          Learning plan
          <select value={p.id} onChange={(e) => choose(e.target.value)}>
            {learner.plans.map((x) => (
              <option key={x.id} value={x.id}>
                {x.title}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className={styles.detailGrid}>
        <div className={styles.detailStack}>
          <section className={styles.details}>
            <h2>Summary</h2>
            <dl>
              {summary.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className={styles.details}>
            <h2>Plan foundation</h2>
            {!p ? (
              <p>No learning plan</p>
            ) : !f ? (
              <Pending error={foundation.error ?? ''} retry={foundation.retry} />
            ) : !f.canDetails ? (
              <p>Sensitive access required</p>
            ) : (
              <dl>
                {Object.entries({
                  'Learning plan': p.title,
                  Duration: f.durationWeeks + ' weeks',
                  'Daily capacity': f.dailyMinutes + ' minutes per day',
                  'Time zone': f.timezone,
                  'Plan version': f.version,
                }).map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
        </div>
        {p && (
          <div className={styles.destinations}>
            <h2>Open</h2>
            <nav aria-label="Learner destinations">
              {actions
                .filter((a) => a.show)
                .map((a) => (
                  <Link aria-label={a.label} key={a.path} href={'/enrolments/' + p.id + a.path}>
                    <span className={styles.actionIcon}>
                      <Icon name={a.icon} />
                    </span>
                    <span>
                      {a.label}
                      <small>{a.hint}</small>
                    </span>
                    <span aria-hidden="true">&rsaquo;</span>
                  </Link>
                ))}
            </nav>
          </div>
        )}
      </div>
      <Link href="/dashboard" className={styles.detailHome}>
        Back to Coordinator Workspace
      </Link>
    </>
  );
}
function stageLabel(value: string) {
  const label = value.replace(/_/g, ' ');
  return label.charAt(0).toUpperCase() + label.slice(1);
}
function withSelected(options: string[] = [], selected: string | null) {
  return selected && !options.includes(selected) ? [...options, selected] : options;
}
function Directory({ client, id }: { client: string; id?: string }) {
  const [params, set] = useState(
    () => new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search),
  );
  const [search, setSearch] = useState(params.get('search') ?? '');
  useEffect(() => {
    if (search === (params.get('search') ?? '')) return;
    const timer = window.setTimeout(() => {
      const next = new URLSearchParams(params);
      next.delete('page');
      if (search) next.set('search', search);
      else next.delete('search');
      history.replaceState(null, '', '/dashboard/learners?' + next);
      set(next);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [params, search]);
  const query = params.toString();
  const base = '/dashboard/learners';
  const suffix = query ? '?' + query : '';
  function filter(key: string, value: string) {
    const q = new URLSearchParams(params);
    if (key !== 'page') q.delete('page');
    if (value) q.set(key, value);
    else q.delete(key);
    history.replaceState(null, '', base + '?' + q);
    set(q);
  }
  const list = useRecord<List>(
    id ? '' : '/enrolments/coordinator-learners?clientId=' + client + '&' + query,
  );
  const detail = useRecord<Learner>(
    id ? '/enrolments/coordinator-learners/' + id + '?clientId=' + client : '',
  );
  if (id)
    return detail.data ? (
      <Detail learner={detail.data} client={client} back={base + suffix} />
    ) : (
      <Pending error={detail.error ?? ''} retry={detail.retry} />
    );
  const page = Number(params.get('page') || 1);
  return (
    <>
      <header className={styles.title}>
        <div>
          <h1>My Learners</h1>
          {list.data?.example && <small>Example data</small>}
        </div>
        <p>Learners currently assigned to you.</p>
      </header>
      <aside className={styles.notice}>
        <img src="/coordinator-overview/Info.svg" alt="" />
        <div>
          You only see Learners assigned to you.
          <p>Private training details require separate sensitive access.</p>
        </div>
      </aside>
      <div className={styles.filters}>
        <label className={styles.search}>
          <img src="/images/people/search.svg" alt="" width={16} height={16} />
          <input
            placeholder="Search Learners"
            aria-label="Search Learners"
            maxLength={120}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        {(['stage', 'attention', 'team'] as const).map((key) => (
          <select
            key={key}
            aria-label={key}
            value={params.get(key) ?? ''}
            onChange={(e) => filter(key, e.target.value)}
          >
            <option value="">
              {{ stage: 'All stages', attention: 'Any attention', team: 'All teams' }[key]}
            </option>
            {(key === 'stage'
              ? withSelected(list.data?.stages, params.get('stage'))
              : key === 'team'
                ? withSelected(list.data?.teams, params.get('team'))
                : ['overdue']
            )?.map((v) => (
              <option key={v} value={v}>
                {key === 'team' ? v : stageLabel(v)}
              </option>
            ))}
          </select>
        ))}
      </div>
      {!list.data ? (
        <Pending error={list.error ?? ''} retry={list.retry} />
      ) : (
        <>
          <div className={styles.count}>
            <strong>
              {list.data.total} {list.data.total === 1 ? 'Learner' : 'Learners'}
            </strong>
            <small>Sorted by attention, then name</small>
          </div>
          <div className={styles.results}>
            <div className={styles.head}>
              {['Learner', 'Learning plan', 'Stage', 'Next task', 'Attention', ''].map((t) => (
                <span key={t}>{t}</span>
              ))}
            </div>
            {list.data.rows.map((r) => {
              const p = r.plans[0];
              const task = r.plans
                .filter((x) => x.task)
                .sort((a, b) => a.task!.due_at.localeCompare(b.task!.due_at))[0];
              return (
                <article key={r.id} className={styles.row}>
                  <div className={styles.identity}>
                    <b aria-hidden="true">
                      {r.name
                        .trim()
                        .split(/\s+/)
                        .filter((_, i, a) => i === 0 || i === a.length - 1)
                        .map((w) => w[0])
                        .join('')
                        .toUpperCase()}
                    </b>
                    <span>
                      {r.name}
                      <small>{p?.team}</small>
                    </span>
                  </div>
                  <span className={styles.plan}>
                    {r.plans.length > 1
                      ? r.plans.length + ' plans'
                      : (p?.title ?? 'No learning plan')}
                  </span>
                  <span
                    className={styles.pill}
                    data-tone={p?.status === 'active' ? 'success' : 'stage'}
                  >
                    {r.plans.length > 1
                      ? 'Multiple plans'
                      : p
                        ? stageLabel(p.status)
                        : 'No recorded stage'}
                  </span>
                  <span>
                    {taskName(task ?? p)}
                    <small>
                      {task?.task
                        ? formatTaskDueDate(task.task)
                        : p?.restricted
                          ? ''
                          : 'No due date set'}
                    </small>
                  </span>
                  <span className={styles.pill} data-tone={r.overdue ? 'warning' : 'neutral'}>
                    {r.overdue ? 'Overdue' : p?.restricted ? 'Restricted' : 'No recorded alert'}
                  </span>
                  <Link
                    className={styles.open}
                    aria-label={'Open ' + r.name}
                    href={base + '/' + r.id + suffix}
                  >
                    Open Learner <span aria-hidden="true">&rarr;</span>
                  </Link>
                </article>
              );
            })}
            {!list.data.rows.length && <p>No learners to show.</p>}
            <footer>
              Showing {list.data.rows.length} of {list.data.total}{' '}
              {list.data.total === 1 ? 'Learner' : 'Learners'}
            </footer>
          </div>
          {(page > 1 || page * 20 < list.data.total) && (
            <div>
              {page > 1 && (
                <button onClick={() => filter('page', String(page - 1))}>Previous</button>
              )}
              {page * 20 < list.data.total && (
                <button onClick={() => filter('page', String(page + 1))}>Next</button>
              )}
            </div>
          )}
        </>
      )}
      <Link className={styles.back} href="/dashboard">
        Back to Coordinator Workspace
      </Link>
    </>
  );
}
export default function Learners() {
  const { context, error, load } = useContext();
  const { membershipId } = useParams<{ membershipId?: string }>();
  return (
    <Guest>
      <div className={styles.page}>
        {context?.client && context.canCoordinate ? (
          <Directory
            key={context.client.id + context.user?.id + membershipId}
            client={context.client.id}
            id={membershipId}
          />
        ) : context ? (
          <p>Coordinator access is required.</p>
        ) : (
          <Pending error={error} retry={load} />
        )}
      </div>
    </Guest>
  );
}
