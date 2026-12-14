'use client';
import { Button, Textarea, Badge, PageHeader, Feedback } from './ui/controls';
import layout from './ui/form-layout.module.css';
import styles from './ui/assessment-response.module.css';

import { useEffect, useRef, useState } from 'react';
import { api, useContext, Guest } from './auth-ui';
import { ResponseQuestions, type Question, type Section, type Answers } from './response-questions';
import { TimedAssessment, TimedCompletion, type Completion, type Timing } from './timed-assessment';
import { ResponseEvidence } from './response-evidence';
import { AssessmentReview, ApprovedResult, type ReviewData } from './assessment-review';
import { useRouter } from 'next/navigation';
import { registerWorkGuard } from './work-guard';
type Draft = {
  responses: Answers;
  context: string | null;
  files: string[];
  timing?: Timing;
  progress?: { current: string; furthest: string };
};
type Attempt = Draft & {
  id: string;
  number: number;
  expired?: string[];
  completion?: Completion;
  createdAt: string;
  questions: Question[];
  sections: Section[] | null;
};
type Data = {
  id: string;
  enrolmentId: string;
  title: string;
  serverNow: number;
  memberName: string;
  revision: number;
  version: number;
  status: string;
  member: boolean;
  canReview: boolean;
  appealOpen: boolean;
  definition: { questions: Question[]; sections: Section[] | null };
  draft: Draft | null;
  attempts: Attempt[];
};
type Failure = Error & { status?: number; errors?: Record<string, string> };
type Saved = { version: number; progress?: Draft['progress'] };
type Operation = {
  body: Record<string, unknown>;
  generation: number;
  submitAfter: boolean;
  locked: boolean;
};
async function request(id: string, body: Record<string, unknown>): Promise<Saved> {
  const res = await fetch('/api/assessments/responses/' + id, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });
  const data = await res.json();
  if (!res.ok)
    throw Object.assign(new Error(data.message || 'The response could not be saved.'), {
      status: res.status,
      errors: data.errors,
    });
  return data;
}
export function AssessmentResponse({
  id,
  result,
  completed,
}: {
  id: string;
  result?: string;
  completed?: string;
}) {
  const { context, error, load } = useContext(),
    [data, setData] = useState<Data | null>(null),
    [failure, setFailure] = useState(''),
    [reload, setReload] = useState(0);
  const client = context?.client?.id;
  const reviewingSubmission = data?.canReview && data.attempts.length > 0;
  const [stalePreparation, setStalePreparation] = useState(false);
  const retake = data?.member && data.status === 'rejected' && !data.appealOpen;
  const delivery = data && client && context && (
    <TimedAssessment
      onResume={() => setReload((n) => n + 1)}
      onStartConflict={() => setStalePreparation(true)}
      id={id}
      title={data.title}
      client={client}
      csrf={context.csrf}
      enrolment={data.enrolmentId}
      version={data.version}
      serverNow={data.serverNow}
      retake={data.status === 'rejected' ? data.attempts.length + 1 : undefined}
      initial={data.status === 'draft' ? data.draft?.timing : undefined}
      definition={data.definition}
    />
  );
  const submitted =
    data?.member && completed
      ? data.attempts.find((attempt) => attempt.id === completed)
      : undefined;
  const router = useRouter();
  useEffect(() => {
    if (context && !context.user) router.replace('/login');
  }, [context, router]);
  useEffect(() => {
    if (!context?.user || !client) return;
    let active = true;
    setStalePreparation(false);
    setData(null);
    setFailure('');
    api<Data>('/assessments/assignments/' + id + '?clientId=' + client)
      .then((d) => {
        if (active) setData(d);
      })
      .catch((e) => {
        if (active) setFailure(e.message);
      });
    return () => {
      active = false;
    };
  }, [id, client, context?.user?.id, reload]);
  return (
    <Guest>
      <div className={`${layout.page} ${styles.root}`}>
        {!context?.user ? (
          <Pending error={error} retry={load} />
        ) : !client ? (
          <a href="/clients">Choose a client</a>
        ) : (
          <>
            {!data && <PageHeader title="Assessment response" />}
            <p>
              <a href="/assessments">Back to assessments</a>
            </p>
            {failure ? (
              <Pending error={failure} retry={() => setReload((n) => n + 1)} />
            ) : !data ? (
              <p role="status">Loading assessment...</p>
            ) : (
              <>
                <p className="eyebrow">
                  {context.client?.name} / Revision {data.revision}
                </p>
                {reviewingSubmission ? (
                  <header className={styles.reviewHeader}>
                    <PageHeader title="Submission review">
                      {data.memberName} &middot; {data.title}
                    </PageHeader>
                    <Badge>{data.status.replaceAll('_', ' ')}</Badge>
                  </header>
                ) : (
                  <>
                    <PageHeader title={data.title} />
                    <p>
                      {data.memberName} - {data.status.replaceAll('_', ' ')}
                    </p>
                  </>
                )}
                {result && data.member ? (
                  <AttemptResult data={data} receipt={result} client={client} />
                ) : submitted?.completion ? (
                  <TimedCompletion
                    id={id}
                    title={data.title}
                    receipt={submitted.id}
                    completion={submitted.completion}
                  />
                ) : (
                  <>
                    {data.member &&
                    !data.appealOpen &&
                    ['assigned', 'draft', 'rejected'].includes(data.status) ? (
                      data.status !== 'draft' || data.draft?.timing ? (
                        retake ? null : (
                          delivery
                        )
                      ) : (
                        <Editor
                          key={data.id + ':' + data.version}
                          data={data}
                          client={client}
                          csrf={context.csrf}
                          complete={() => setReload((n) => n + 1)}
                        />
                      )
                    ) : (
                      <p className={styles.notice}>
                        {data.attempts.length
                          ? 'Read-only snapshot of the submitted work.'
                          : 'No response has been submitted yet.'}
                      </p>
                    )}
                    <AssessmentReview
                      preparationConflict={stalePreparation}
                      preparation={retake ? delivery : null}
                      history={
                        data.attempts.length ? (
                          <section className={layout.page}>
                            <h2>Submission history</h2>
                            {data.attempts.map((attempt, index) => (
                              <details
                                key={attempt.id}
                                className={`${layout.panel} ${styles.panel}`}
                                open={
                                  !(
                                    data.member &&
                                    (data.status === 'rejected' || data.draft?.timing)
                                  ) &&
                                  (!reviewingSubmission || index === 0)
                                }
                              >
                                <summary>
                                  Attempt {attempt.number} -{' '}
                                  {new Date(attempt.createdAt).toLocaleString()}
                                </summary>
                                <p>Submission receipt: {attempt.id}</p>
                                {data.member && attempt.expired && (
                                  <a
                                    href={
                                      '/assessments/assignments/' + id + '?result=' + attempt.id
                                    }
                                  >
                                    View assessment result
                                  </a>
                                )}
                                {reviewingSubmission && <h3>Submitted answers</h3>}
                                <ResponseQuestions
                                  questions={attempt.questions}
                                  sections={attempt.sections}
                                  answers={attempt.responses}
                                  expired={attempt.expired}
                                  prefix={attempt.id}
                                />
                                <h3>Additional context</h3>
                                <p style={{ whiteSpace: 'pre-wrap' }}>
                                  {attempt.context || 'No additional context.'}
                                </p>
                                {reviewingSubmission && <h3>Attached evidence</h3>}
                                {reviewingSubmission && !attempt.files.length && (
                                  <p>No files attached.</p>
                                )}
                                {attempt.files.length > 0 && (
                                  <ul>
                                    {attempt.files.map((file, index) => (
                                      <li key={file}>
                                        <a href={'/api/files/' + file}>
                                          Supporting evidence {index + 1}
                                        </a>
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </details>
                            ))}
                          </section>
                        ) : null
                      }
                      id={id}
                      client={client}
                      csrf={context.csrf}
                      status={data.status}
                      onStatus={(status) =>
                        setData((current) =>
                          current && current.status !== status ? { ...current, status } : current,
                        )
                      }
                      complete={() => setReload((n) => n + 1)}
                    />
                  </>
                )}
              </>
            )}
          </>
        )}
      </div>
    </Guest>
  );
}
function Editor({
  data,
  client,
  csrf,
  complete,
}: {
  data: Data;
  client: string;
  csrf: string;
  complete: () => void;
}) {
  const sections = data.definition.sections ?? [],
    initial = data.draft ?? { responses: {}, context: null, files: [] };
  const state = useRef({
    draft: initial,
    version: data.version,
    generation: 0,
    saved: 0,
    busy: false,
    pending: null as Operation | null,
    conflict: false,
    validation: false,
  });
  const [draft, setDraft] = useState(initial),
    [busy, setBusy] = useState(false),
    [locked, setLocked] = useState(false),
    [message, setMessage] = useState('All changes saved.'),
    [error, setError] = useState(''),
    [errors, setErrors] = useState<Record<string, string>>({}),
    [pending, setPending] = useState(false),
    [conflict, setConflict] = useState(false),
    [tick, setTick] = useState(0);
  const current = draft.progress?.current ?? sections[0]?.id,
    furthest = draft.progress?.furthest ?? sections[0]?.id,
    index = sections.findIndex((s) => s.id === current),
    currentSection = sections[index],
    heading = useRef<HTMLHeadingElement>(null);
  function change(patch: Partial<Draft>) {
    const s = state.current;
    s.draft = { ...s.draft, ...patch };
    s.generation++;
    s.validation = false;
    setDraft(s.draft);
    setErrors({});
    setMessage('Unsaved changes');
    setTick((n) => n + 1);
  }
  useEffect(
    () =>
      registerWorkGuard(() => ({
        dirty: state.current.generation !== state.current.saved,
        pending: state.current.busy,
        uncertain: Boolean(state.current.pending),
      })),
    [],
  );
  useEffect(() => {
    const s = state.current;
    if (s.generation === s.saved || s.busy || s.pending || s.conflict || s.validation) return;
    const timer = setTimeout(() => void save(), 900);
    return () => clearTimeout(timer);
  }, [tick, busy, pending]);
  useEffect(() => {
    heading.current?.focus();
  }, [current]);
  async function run(operation: Operation) {
    const s = state.current;
    if (s.busy || s.conflict) return;
    s.busy = true;
    setBusy(true);
    setLocked(operation.locked);
    setError('');
    setErrors({});
    setMessage(
      operation.body.action === 'submit' ? 'Submitting response...' : 'Saving response...',
    );
    try {
      const result = await request(data.id, operation.body);
      s.version = result.version;
      s.pending = null;
      setPending(false);
      if (operation.body.action === 'submit') {
        s.saved = s.generation;
        s.busy = false;
        complete();
        return;
      }
      s.saved = operation.generation;
      if (result.progress) {
        s.draft = { ...s.draft, progress: result.progress };
        setDraft(s.draft);
      }
      if (operation.submitAfter) {
        s.busy = false;
        await run({
          body: {
            csrf,
            clientId: client,
            action: 'submit',
            expected_version: s.version,
            idempotency_key: crypto.randomUUID(),
          },
          generation: s.generation,
          locked: true,
          submitAfter: false,
        });
        return;
      }
      setMessage(s.generation === s.saved ? 'All changes saved.' : 'Unsaved changes');
    } catch (cause) {
      const e = cause as Failure;
      setErrors(e.errors ?? {});
      if (e.status === 409) {
        s.conflict = true;
        setConflict(true);
        setError(e.message + ' Your answers remain on this page. Copy them before reloading.');
      } else if (!e.status || e.status >= 500) {
        s.pending = operation;
        setPending(true);
        setError(
          'The save outcome could not be confirmed. Retry the same request before continuing. Your answers remain here.',
        );
      } else {
        s.pending = null;
        s.validation = true;
        setPending(false);
        setError(e.message); /* Wait for an edit or explicit save after validation failure. */
      }
      setMessage('Changes need attention.');
    } finally {
      s.busy = false;
      setBusy(false);
      setLocked(Boolean(s.pending?.locked));
    }
  }
  async function save(navigate?: string, submitAfter = false) {
    const s = state.current;
    if (s.busy || s.pending || s.conflict) return;
    const section = sections.find(
      (item) => item.id === (s.draft.progress?.current ?? sections[0]?.id),
    );
    const answers = section
      ? Object.fromEntries(
          section.question_ids
            .filter((id) => id in s.draft.responses)
            .map((id) => [id, s.draft.responses[id]]),
        )
      : s.draft.responses;
    await run({
      body: {
        csrf,
        clientId: client,
        action: 'save',
        expected_version: s.version,
        responses: answers,
        context: s.draft.context,
        files: s.draft.files,
        save_token: crypto.randomUUID(),
        ...(section ? { section_id: section.id } : {}),
        ...(navigate ? { navigate_to: navigate } : {}),
      },
      generation: s.generation,
      submitAfter,
      locked: Boolean(navigate || submitAfter),
    });
  }
  function submit() {
    if (
      window.confirm(
        'Submit this response for review? You cannot edit this attempt after submission.',
      )
    )
      void save(undefined, true);
  }
  const blocked = busy || pending || conflict;
  return (
    <>
      <section className={`${layout.panel} ${styles.panel}`}>
        <h2>Your response</h2>
        <p id="response-save-status" role="status" aria-live="polite">
          {message}
        </p>
        <Feedback error={error} />
        {Object.keys(errors).length > 0 && (
          <ul aria-label="Response errors">
            {Object.entries(errors).map(([key, value]) => (
              <li key={key}>{value}</li>
            ))}
          </ul>
        )}
        {pending && (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => {
              if (state.current.pending) void run(state.current.pending);
            }}
          >
            Retry save
          </Button>
        )}
        {conflict && (
          <p>
            <a href="">Reload saved response</a>
          </p>
        )}
      </section>
      {sections.length > 0 && (
        <nav className={layout.actions} id="learner-section-nav" aria-label="Assessment sections">
          {sections.map((section, i) => (
            <Button
              key={section.id}
              variant="secondary"
              aria-current={section.id === current ? 'step' : undefined}
              disabled={
                blocked ||
                i > sections.findIndex((s) => s.id === furthest) ||
                section.id === current
              }
              onClick={() => void save(section.id)}
            >
              {i + 1}. {section.title}
            </Button>
          ))}
        </nav>
      )}
      <fieldset
        className={styles.answers}
        id="section-response"
        disabled={locked}
        style={{ minWidth: 0 }}
      >
        <legend className="sr-only">Assessment answers</legend>
        {currentSection && (
          <>
            <h2 ref={heading} tabIndex={-1}>
              {currentSection.title}
            </h2>
            <p className="section-instructions">{currentSection.instructions}</p>
          </>
        )}
        <ResponseQuestions
          questions={data.definition.questions.filter(
            (q) => !currentSection || currentSection.question_ids.includes(q.id),
          )}
          answers={draft.responses}
          allQuestions={data.definition.questions}
          sections={data.definition.sections}
          errors={errors}
          onChange={(id, value) =>
            change({ responses: { ...state.current.draft.responses, [id]: value } })
          }
        />
        <label>
          Additional context (optional)
          <Textarea
            maxLength={6000}
            value={draft.context ?? ''}
            onChange={(e) => change({ context: e.target.value })}
          />
        </label>
      </fieldset>
      <ResponseEvidence
        enrolment={data.enrolmentId}
        client={client}
        csrf={csrf}
        selected={draft.files}
        disabled={locked || conflict}
        onChange={(files) => change({ files })}
      />
      <div className={layout.actions}>
        <Button variant="secondary" disabled={blocked} onClick={() => void save()}>
          Save draft
        </Button>
        {index > 0 && (
          <Button
            variant="secondary"
            disabled={blocked}
            onClick={() => void save(sections[index - 1].id)}
          >
            Previous section
          </Button>
        )}
        {index >= 0 && index < sections.length - 1 ? (
          <Button
            variant="primary"
            disabled={blocked}
            onClick={() => void save(sections[index + 1].id)}
          >
            Continue to next section
          </Button>
        ) : (
          <Button variant="primary" disabled={blocked} onClick={submit}>
            Submit response
          </Button>
        )}
      </div>
    </>
  );
}

function AttemptResult({ data, receipt, client }: { data: Data; receipt: string; client: string }) {
  const attempt = data.attempts.find((a) => a.id === receipt);
  const [review, setReview] = useState<ReviewData>();
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    api<ReviewData>('/assessments/reviews/' + data.id + '?clientId=' + client)
      .then((r) => {
        if (active) setReview(r);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [data.id, client]);
  if (!attempt) return <p>Attempt unavailable.</p>;
  return (
    <section>
      <h2>Assessment result · Attempt {attempt.number}</h2>
      {error ? (
        <p role="alert">
          {error} <a href="">Retry</a>
        </p>
      ) : !review ? (
        <p role="status">Loading result…</p>
      ) : review.approved?.attempt_id === receipt ? (
        <ApprovedResult approved={review.approved} />
      ) : (
        <p>
          {review.attemptId === receipt
            ? 'Review status: ' + review.status.replaceAll('_', ' ')
            : 'No published result is available for this attempt.'}
        </p>
      )}
      <a href={'/assessments/assignments/' + data.id}>View submission history</a>
    </section>
  );
}
function Pending({ error, retry }: { error?: string; retry: () => void }) {
  return (
    <>
      <Feedback error={error} />
      {error ? <Button onClick={retry}>Try again</Button> : <p role="status">Loading...</p>}
    </>
  );
}
