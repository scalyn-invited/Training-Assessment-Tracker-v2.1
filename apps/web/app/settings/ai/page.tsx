'use client';
import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, useContext, Guest, Pending } from '../../components/auth-ui';
import {
  Button,
  Input,
  Select,
  Textarea,
  Panel,
  PageHeader,
  Feedback,
  Badge,
} from '../../components/ui/controls';
import styles from '../../components/ui/form-layout.module.css';
import settings from '../../components/ui/client-settings.module.css';
import { ClientSettingsHeader, SettingsCard, SettingsIcon } from '../../components/client-settings';
type Policy = { task: string; version: number; routing: string[] };
type Provider = {
  enabled: boolean;
  contextBytes: number;
  maxOutputTokens: number;
  id: string;
  model: string;
  purposes: string[];
  currency: string;
  rateVersion: string;
};
type Charge = { id: string; spent: string; reserved: string };
type Settings = {
  organisationLimit: number;
  programmeLimit: number;
  policies: Policy[];
  providers: Provider[];
  ambiguous: Charge[];
};
const label = (task: string) =>
  ({
    generate_programme: 'Generate programme',
    assess_initial: 'Assess initial',
    grade_submission: 'Grade submission',
    propose_adaptation: 'Propose adaptation',
    suggest_kpi_actions: 'Suggest KPI actions',
    generate_assessment_topic: 'Generate assessment questions',
  })[task] ?? task;
export default function AiSettings() {
  const { context, error, load } = useContext(),
    router = useRouter();
  const [data, setData] = useState<Settings | null>(null),
    [failure, setFailure] = useState(''),
    [revision, setRevision] = useState(0);
  const client = context?.client?.id;
  useEffect(() => {
    if (context && !context.user) router.replace('/login');
  }, [context, router]);
  useEffect(() => {
    if (!context?.user || !client) return;
    let cancelled = false;
    setData(null);
    setFailure('');
    api<Settings>('/ai/settings?clientId=' + client)
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch((e) => {
        if (!cancelled) setFailure(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [context?.user?.id, client, revision]);
  if (!context)
    return (
      <Guest>
        <Pending error={error} retry={load} />
      </Guest>
    );
  if (!context.user)
    return (
      <Guest>
        <p>Opening sign in...</p>
      </Guest>
    );
  if (!client)
    return (
      <Guest>
        <PageHeader title="AI provider settings" />
        <p>Select a client to manage provider routing.</p>
        <Link href="/clients">Choose a client</Link>
      </Guest>
    );
  const refresh = () => setRevision((v) => v + 1);
  return (
    <Guest>
      <div className={settings.page}>
        <ClientSettingsHeader tab="ai" client={context.client?.name} />
        {!data ? (
          failure ? (
            <>
              <Feedback error={failure} />
              <Button onClick={refresh}>Try loading again</Button>
            </>
          ) : (
            <p role="status">Loading provider settings...</p>
          )
        ) : (
          <>
            <SettingsCard title="Provider registry">
              {data.providers.length ? (
                <table className={settings.registry}>
                  <thead>
                    <tr>
                      <th>Provider</th>
                      <th>Limits</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.providers.map((p) => (
                      <tr key={p.id}>
                        <td data-label="Provider">
                          <code>{p.id}</code>
                          <small>{p.model}</small>
                          <small>
                            {p.currency}, pricing {p.rateVersion}
                          </small>
                        </td>
                        <td data-label="Limits">
                          {p.contextBytes.toLocaleString('en-US')} input bytes &middot;{' '}
                          {p.maxOutputTokens.toLocaleString('en-US')} output tokens
                        </td>
                        <td data-label="Status">
                          <Badge tone={p.enabled ? 'success' : undefined}>
                            <span className={settings.status}>
                              <SettingsIcon name={p.enabled ? 'success-dot' : 'neutral-dot'} />
                              {p.enabled ? 'Enabled' : 'Not configured'}
                            </span>
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className={settings.note}>
                  No qualified provider is configured. Contact the deployment administrator before
                  requesting analysis.
                </p>
              )}
              <p className={settings.note}>
                Models, data policies, limits and pricing are configured by deployment. Credentials
                are never displayed. Lifetime client cap:{' '}
                {data.organisationLimit.toLocaleString('en-US')} micro-USD. Per-programme cap:{' '}
                {data.programmeLimit.toLocaleString('en-US')} micro-USD. Reservations and accounted
                usage both count. Mock charges are simulated.
              </p>
            </SettingsCard>
            <SettingsCard title="Routing by task">
              <div className={settings.routeHeader} aria-hidden="true">
                <span>Task</span>
                <span>Primary provider</span>
                <span>Fallback</span>
                <span>Action</span>
              </div>
              {data.policies.map((p) => (
                <RouteForm
                  key={client + ':' + p.task + ':' + p.version}
                  policy={p}
                  providers={data.providers}
                  client={client}
                  csrf={context.csrf}
                />
              ))}
              <p className={settings.note}>
                Routing changes apply to new requests. Existing requests retain their exact
                configuration. Save each task independently; each save checks its routing version.
              </p>
            </SettingsCard>
            <SettingsCard title="Uncertain charges">
              <div className={`${settings.body} ${styles.panel} ${settings.chargeBody}`}>
                <p>
                  Reconcile against provider billing evidence. Enter the total for the entire run,
                  including already accounted calls. This releases the hold; a new request must be
                  made separately.
                </p>
                {!data.ambiguous.length && <p>No charges awaiting reconciliation.</p>}
                {data.ambiguous.map((run) => (
                  <ChargeForm
                    key={client + ':' + run.id}
                    run={run}
                    client={client}
                    csrf={context.csrf}
                  />
                ))}
              </div>
            </SettingsCard>
            <Button
              type="submit"
              variant="secondary"
              onClick={() => {
                if (
                  window.confirm(
                    'Reload provider settings? Unsaved form changes will be discarded.',
                  )
                )
                  refresh();
              }}
            >
              Reload provider settings
            </Button>
          </>
        )}
      </div>
    </Guest>
  );
}
function RouteForm({
  policy,
  providers,
  client,
  csrf,
}: {
  policy: Policy;
  providers: Provider[];
  client: string;
  csrf: string;
}) {
  const choices = providers.filter((p) => p.enabled && p.purposes.includes(policy.task));
  const [primary, setPrimary] = useState(policy.routing[0] ?? ''),
    [fallback, setFallback] = useState(policy.routing[1] ?? ''),
    [version, setVersion] = useState(policy.version),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [success, setSuccess] = useState('');
  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const result = await api<{ version: number }>('/ai/policy', {
        csrf,
        clientId: client,
        task: policy.task,
        expectedVersion: version,
        primary,
        fallback: fallback || null,
      });
      setVersion(result.version);
      setSuccess(
        'Routing version ' +
          result.version +
          ' saved. Existing requests retain their configuration.',
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={settings.route}>
      <div>
        <strong>{label(policy.task)}</strong>
        <p className={settings.help}>Routing version {version}</p>
      </div>
      <form onSubmit={save}>
        <label>
          <span className={settings.routeLabel}>Primary provider</span>
          <Select
            aria-label={'Primary provider for ' + label(policy.task)}
            value={primary}
            required
            disabled={busy || !choices.length}
            onChange={(e) => setPrimary(e.target.value)}
          >
            {!choices.some((p) => p.id === primary) && <option value="">Choose a provider</option>}
            {choices.map((p) => (
              <option key={p.id} value={p.id}>
                {p.id}
              </option>
            ))}
          </Select>
        </label>
        <label>
          <span className={settings.routeLabel}>Fallback (optional)</span>
          <Select
            aria-label={'Fallback provider for ' + label(policy.task)}
            value={fallback}
            disabled={busy || !choices.length}
            onChange={(e) => setFallback(e.target.value)}
          >
            <option value="">None</option>
            {choices.map((p) => (
              <option key={p.id} value={p.id}>
                {p.id}
              </option>
            ))}
          </Select>
        </label>
        <Button
          type="submit"
          variant="secondary"
          aria-label={'Save ' + label(policy.task).toLowerCase() + ' route'}
          disabled={busy || !choices.some((p) => p.id === primary)}
          aria-busy={busy}
        >
          {busy ? 'Saving route...' : 'Save routing'}
        </Button>
      </form>
      {!choices.length && (
        <p className={settings.routeFeedback}>No qualified provider supports this task.</p>
      )}
      {(error || success) && (
        <div className={settings.routeFeedback}>
          <Feedback error={error} success={success} />
        </div>
      )}
    </div>
  );
}
function ChargeForm({ run, client, csrf }: { run: Charge; client: string; csrf: string }) {
  const [total, setTotal] = useState(''),
    [reason, setReason] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [done, setDone] = useState(false);
  async function save(e: FormEvent) {
    e.preventDefault();
    if (
      busy ||
      done ||
      !window.confirm(
        'Record the verified total and release this reservation? This will not retry the request.',
      )
    )
      return;
    setBusy(true);
    setError('');
    try {
      await api('/ai/runs/' + run.id + '/reconcile', {
        csrf,
        clientId: client,
        total: Number(total),
        reason,
      });
      setDone(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={save}>
      <h3 style={{ overflowWrap: 'anywhere' }}>Run {run.id}</h3>
      <p>
        Known usage: <span style={{ whiteSpace: 'nowrap' }}>{run.spent} micro-USD</span>
      </p>
      <p>
        Reserved: <span style={{ whiteSpace: 'nowrap' }}>{run.reserved} micro-USD</span>
      </p>
      <Feedback
        error={error}
        success={done ? 'Charge reconciliation recorded. The request was not retried.' : ''}
      />
      {!done && (
        <fieldset disabled={busy}>
          <legend>Billing evidence</legend>
          <label>
            Verified total (micro-USD)
            <Input
              aria-label={'Verified total for ' + run.id}
              type="number"
              min={run.spent}
              max={Number.MAX_SAFE_INTEGER}
              step={1}
              required
              value={total}
              onChange={(e) => setTotal(e.target.value)}
            />
          </label>
          <label>
            Billing reference and reason
            <Textarea
              aria-label={'Billing reason for ' + run.id}
              required
              minLength={8}
              maxLength={2000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <Button type="submit" variant="secondary" disabled={busy} aria-busy={busy}>
            {busy ? 'Recording reconciliation...' : 'Record reconciliation'}
          </Button>
        </fieldset>
      )}
    </form>
  );
}
