'use client';
import { useEffect, useState } from 'react';
import { api } from '../components/auth-ui';
import { Badge, Button, Feedback, PageHeader, Panel } from '../components/ui/controls';
import css from './client-admin-workspace.module.css';

type Summary = {
  members: number;
  admins: number;
  invitations: number;
  coordinators: number;
  plans: number;
  reviews: number;
  appeals: number;
};
type Notice = { id: string; kind: string; recordLabel?: string; href: string; createdAt: string };
const metrics = [
  ['Total members', 'Group1', 'members'],
  ['Active coordinators', 'ShieldPerson', 'coordinators'],
  ['Active learning plans', 'MenuBook1', 'plans'],
  ['Assessments awaiting Coordinator review', 'Checklist1', 'reviews'],
  ['Pending account invitations', 'Mail', 'invitations'],
  ['Appeals awaiting reviewer assignment', 'FactCheck', 'appeals'],
] as const;
const links = [
  ['People', 'Everyone in this client', 'Group2', '/people'],
  ['Account access', 'Invitations and account status', 'Key', '/accounts'],
  ['Teams and permissions', 'Who can do what', 'ShieldPerson1', '/administration'],
  ['Enrolments', 'Give members a programme', 'School', '/administration#enrolment-heading'],
  ['Assessments', 'Work in your scope', 'Checklist2', '/assessments'],
  ['Learning plans', 'Plans in your scope', 'MenuBook2', '#learning-plans'],
  [
    'Assessment appeals',
    'Assign reviewers to assessment appeals',
    'FactCheck1',
    '/assessments#appeal-routing',
  ],
  [
    'Learning appeals',
    'Assign reviewers to learning appeals',
    'FactCheck1',
    '/learning-reviews#learning-appeal-routing',
  ],
  ['Client settings', 'Client appearance', 'Settings1', '/settings/appearance'],
] as const;
function Glyph({ name }: { name: string }) {
  return <img src={'/client-workspace/' + name + '.svg'} alt="" aria-hidden="true" />;
}
export function ClientAdminWorkspace({ client, name }: { client: string; name: string }) {
  const [data, setData] = useState<Summary | null>(null);
  const [notices, setNotices] = useState<Notice[] | null>(null);
  const [failure, setFailure] = useState('');
  const [activityError, setActivityError] = useState('');
  const [denied, setDenied] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setFailure('');
    setActivityError('');
    setData(null);
    setNotices(null);
    api<Summary>('/clients/workspace-summary?clientId=' + client)
      .then((row) => {
        if (active) setData(row);
      })
      .catch((e) => {
        if (active) {
          setDenied(e.status === 403 || e.status === 401);
          setFailure(e.message);
        }
      });
    api<{ notices: Notice[] }>('/notifications?clientId=' + client + '&page=1')
      .then((row) => {
        if (active) setNotices(row.notices.slice(0, 5));
      })
      .catch((e) => {
        if (active) setActivityError(e.message);
      });
    return () => {
      active = false;
    };
  }, [client, retry]);
  if (denied)
    return (
      <Panel className={css.box}>
        <PageHeader title="Learning Workspace" />
        <Feedback error={failure} />
        <a href="/clients">Choose your client</a>
      </Panel>
    );
  const attention: {
    title: string;
    description: string;
    action: string;
    href: string;
    icon: string;
  }[] = [];
  if (data?.admins === 1)
    attention.push({
      title: 'Only one Client Admin',
      description: 'Granting sensitive access needs a different Client Admin.',
      action: 'Open People',
      href: '/people',
      icon: 'Warning',
    });
  if (data && data.invitations > 0)
    attention.push({
      title: data.invitations + ' pending account invitation' + (data.invitations === 1 ? '' : 's'),
      description: 'Invited people become members when they accept.',
      action: 'Account access',
      href: '/accounts',
      icon: 'Info',
    });
  return (
    <section aria-label="Client Admin workspace" className={css.workspace}>
      <PageHeader title="Learning Workspace">{name} · Client Admin view</PageHeader>
      <div className={css.notice}>
        <Glyph name="Info" />
        <div>
          <strong>Client Admin access doesn't include private training records</strong>
          <p>Sensitive access is a separate permission, granted by a different Client Admin.</p>
        </div>
      </div>
      {failure && (
        <div>
          <Feedback error={failure} />
          <Button onClick={() => setRetry((n) => n + 1)}>Try again</Button>
        </div>
      )}
      {!failure && !data && <p role="status">Loading client overview…</p>}
      <p className={css.legend}>A dash means the count is unavailable.</p>
      <dl className={css.metrics}>
        {metrics.map(([label, icon, key]) => (
          <div key={label} className={css.metric}>
            <dt>
              {label}
              <span className={css.metricIcon}>
                <Glyph name={icon} />
              </span>
            </dt>
            <dd>
              {data && data[key] != null ? data[key] : <span aria-label="Unavailable">—</span>}
            </dd>
          </div>
        ))}
      </dl>
      <div className={css.columns}>
        <Panel className={css.attention}>
          <div className={css.heading}>
            <h2>Needs attention</h2>
            {data && (
              <Badge tone="warning">
                {attention.length} {attention.length === 1 ? 'item' : 'items'}
              </Badge>
            )}
          </div>
          {attention.map((item) => (
            <a className={css.item} href={item.href} key={item.title}>
              <span className={css.tile}>
                <Glyph name={item.icon} />
              </span>
              <span>
                <strong>{item.title}</strong>
                <small>{item.description}</small>
              </span>
              <span className={css.action}>{item.action}</span>
              <Glyph name="ArrowForward" />
            </a>
          ))}
          {!attention.length && (
            <p className={css.message}>
              {data
                ? 'No current membership or invitation alerts.'
                : failure
                  ? 'Client alerts are unavailable.'
                  : 'Loading alerts…'}
            </p>
          )}
        </Panel>
        <nav className={css.links} aria-label="Quick links">
          <h2>Quick links</h2>
          {links.map(([title, description, icon, href]) => (
            <a className={css.quick} href={href} key={title}>
              <span className={css.tile}>
                <Glyph name={icon} />
              </span>
              <span>
                <strong>{title}</strong>
                <small>{description}</small>
              </span>
              <Glyph name="ChevronRight" />
            </a>
          ))}
        </nav>
        <Panel className={css.activity}>
          <div className={css.heading}>
            <h2>Recent client activity</h2>
            <a href="/notifications">View all updates</a>
          </div>
          {activityError ? (
            <div className={css.message}>
              <Feedback error={activityError} />
              <Button onClick={() => setRetry((n) => n + 1)}>Retry updates</Button>
            </div>
          ) : notices?.length ? (
            notices.map((n) => (
              <a href={n.href} key={n.id} className={css.item}>
                <span>
                  <strong>{n.kind.replaceAll('_', ' ')}</strong>
                  <small>{n.recordLabel}</small>
                </span>
                <time dateTime={n.createdAt}>{new Date(n.createdAt).toLocaleString()}</time>
              </a>
            ))
          ) : (
            <p className={css.message}>
              {notices ? 'No updates are available to you in this client.' : 'Loading updates…'}
            </p>
          )}
        </Panel>
      </div>
    </section>
  );
}
