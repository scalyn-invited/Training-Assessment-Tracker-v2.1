'use client';
import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { api } from '../components/auth-ui';
import { formatTaskDueDate } from '../../../../packages/contracts/src/task-deadline';
import { PageHeader, Panel, Button, Feedback, Badge } from '../components/ui/controls';

import styles from './coordinator.module.css';
const metrics = [
  ['learners', 'My assigned Learners', 'Group1'],
  ['active', 'Active learning plans', 'MenuBook1'],
  ['waiting', 'Assessments waiting to be assigned', 'PersonAdd'],
  ['assigned', 'Assessments assigned to my Learners', 'Checklist1'],
  ['needing', 'Learners needing attention', 'Warning'],
  ['due', 'Tasks due this week', 'CalendarToday'],
] as const;
type Task = {
  id: string;
  kind: string;
  name: string;
  due_at: string;
  due_date: string | null;
  timezone: string;
  overdue: boolean;
  enrolment: string;
  assessment_title: string | null;
  revision: number | null;
  plan_title: string;
  reason: string;
};
type Overview = Record<(typeof metrics)[number][0], number> & {
  exampleData: boolean;
  unresolved: number;
  attention: Task[];
  upcoming: Task[];
  activity: { id: string; name: string; date: string }[];
};
const links = [
  ['My Learners', 'Learners assigned to you', '/dashboard/learners', 'Group1'],
  ['Learning plans', 'Plans for your Learners', '/enrolments', 'MenuBook1'],
  ['Assessments', 'Assessments in your scope', '/assessments', 'Checklist1'],
  ['Assessment builder', 'Create or edit assessments', '/assessments/definitions/new', 'Add'],
  ['Progress and evidence', 'Private details need sensitive access', '', 'UploadFile'],
  ['Updates', 'Messages and changes', '/notifications', 'Notifications1'],
];
function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Panel className={styles.section}>
      <header className={styles.sectionHeader}>
        <h2>{title}</h2>
        {action}
      </header>
      {children}
    </Panel>
  );
}
function TaskRows({ tasks, client }: { tasks: Task[]; client: string }) {
  return tasks.length ? (
    tasks.map((t) => (
      <Link
        className={styles.row}
        key={t.id}
        data-task-id={t.id}
        href={
          t.kind === 'assign_assessment' || t.kind === 'review_requirement'
            ? '/assessments/assign?' + new URLSearchParams({ task: t.id, clientId: client })
            : '/enrolments/' + t.enrolment
        }
      >
        <span className={styles.icon}>
          <img
            alt=""
            src={t.overdue ? '/coordinator-overview/Warning.svg' : '/coordinator-overview/Info.svg'}
          />
        </span>
        <span>
          {t.kind === 'assign_assessment'
            ? 'Assign assessment'
            : t.kind === 'review_requirement'
              ? 'Review requirement'
              : 'Check evidence'}{' '}
          · {t.name}
          <small>
            {t.assessment_title
              ? `${t.assessment_title} · Revision ${t.revision}`
              : t.kind === 'review_requirement'
                ? 'Assessment requirement · ' + t.plan_title
                : 'Evidence review · ' + t.plan_title}
          </small>
          {t.assessment_title && <small>Member record: {t.plan_title}</small>}
          <small>{t.reason}</small>
          <small>
            {t.overdue ? (
              <Badge tone="warning">
                Overdue · Due <time dateTime={t.due_date ?? t.due_at}>{formatTaskDueDate(t)}</time>
              </Badge>
            ) : (
              <>
                Due <time dateTime={t.due_date ?? t.due_at}>{formatTaskDueDate(t)}</time>
              </>
            )}
          </small>
          <small>{t.timezone}</small>
        </span>
        <span>{t.kind === 'assign_assessment' ? 'Assign' : 'Open'} →</span>
      </Link>
    ))
  ) : (
    <p>No items in your scope.</p>
  );
}
export function CoordinatorOverview({ client }: { client: { id: string; name: string } }) {
  const [data, setData] = useState<Overview | null>(null),
    [error, setError] = useState(''),
    [attempt, retry] = useState(0),
    [denied, setDenied] = useState(false);
  useEffect(() => {
    let current = true;
    setError('');
    setData(null);
    api<Overview>('/enrolments/coordinator-overview?clientId=' + client.id)
      .then((result) => {
        if (current) {
          setDenied(false);
          setData(result);
        }
      })
      .catch((e) => {
        if (current) {
          setDenied(
            ['coordinator_required', 'client_required', 'unauthenticated'].includes(e.code),
          );
          setError(e.message);
        }
      });
    return () => {
      current = false;
    };
  }, [client.id, attempt]);
  return (
    <div className={styles.page}>
      <div className={styles.heading}>
        <PageHeader title="Learning Workspace">{client.name} · Coordinator view</PageHeader>
        {data?.exampleData && <Badge>Example data</Badge>}
      </div>
      <div className={styles.notice}>
        <img alt="" src="/coordinator-overview/Info.svg" />
        <strong>You only see Learners assigned to you</strong>
        <small>Private training details need separate sensitive access.</small>
      </div>
      {error && (
        <div>
          <Feedback error={error} />
          <Button onClick={() => retry(attempt + 1)}>Try again</Button>
        </div>
      )}
      {!data && !error && <p role="status">Loading your workspace…</p>}
      {data && (
        <div className={styles.metrics}>
          {metrics.map(([key, label, icon]) => (
            <Panel key={key} className={styles.metric}>
              <div>
                {label}
                <strong>{data[key]}</strong>
              </div>
              <span className={styles.icon}>
                <img alt="" src={`/coordinator-overview/${icon}.svg`} />
              </span>
            </Panel>
          ))}
        </div>
      )}
      {data && data.unresolved > 0 && (
        <p>
          {data.unresolved} assessment{' '}
          {data.unresolved === 1 ? 'requirement needs' : 'requirements need'} clarification. These
          are listed as Review requirement and excluded from assessments waiting to be assigned.
        </p>
      )}
      <div className={styles.columns}>
        {data && (
          <>
            <div className={styles.attention}>
              <Section
                title="Learners needing attention"
                action={
                  <Badge tone="warning">
                    {data.needing} {data.needing === 1 ? 'Learner' : 'Learners'}
                  </Badge>
                }
              >
                <TaskRows tasks={data.attention} client={client.id} />
              </Section>
            </div>
            <div className={styles.upcoming}>
              <Section title="Upcoming tasks and due dates">
                {data.upcoming.length ? (
                  <TaskRows tasks={data.upcoming} client={client.id} />
                ) : (
                  <>
                    <p>
                      No upcoming deadlines for your assigned learners in the records you can
                      access.
                      <small>
                        Upcoming includes all deadlines that are not yet overdue, with no future
                        date limit. Overdue work appears under Learners needing attention.
                      </small>
                    </p>
                    <p>
                      <Link href="/enrolments">View learning plans</Link>
                    </p>
                  </>
                )}
              </Section>
            </div>
          </>
        )}
        {!denied && (
          <nav aria-label="Quick links" className={styles.links}>
            <h2>Quick links</h2>
            {links.map(([label, description, href, icon]) => {
              const content = (
                <>
                  <span className={styles.icon}>
                    <img alt="" src={`/coordinator-overview/${icon}.svg`} />
                  </span>
                  <span>
                    {label}
                    <small>
                      {description}
                      {!href ? ' · Unavailable' : ''}
                    </small>
                  </span>
                </>
              );
              return href ? (
                <Link key={label} href={href}>
                  {content}
                  <img
                    className={styles.chevron}
                    alt=""
                    src="/coordinator-overview/ChevronRight.svg"
                  />
                </Link>
              ) : (
                <div key={label}>{content}</div>
              );
            })}
          </nav>
        )}
        {data && (
          <div className={styles.activity}>
            <Section
              title="Recent activity"
              action={<Link href="/notifications">View all updates →</Link>}
            >
              {data.activity.length ? (
                data.activity.map((a) => (
                  <div className={styles.row} key={a.id}>
                    <span>
                      {a.name}
                      <small>Assessment assigned</small>
                    </span>
                    <time>{new Date(a.date).toLocaleDateString()}</time>
                  </div>
                ))
              ) : (
                <p>No recent activity.</p>
              )}
            </Section>
          </div>
        )}
      </div>
    </div>
  );
}
