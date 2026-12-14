'use client';
import { Button, Input, Textarea, Feedback } from './ui/controls';
import layout from './ui/form-layout.module.css';
import styles from './ui/assessment-response.module.css';

import { useEffect, useState, useRef, type ReactNode, type FormEvent } from 'react';
import { api } from './auth-ui';
import { useWorkGuard } from './use-work-guard';
import { workState, leaveAfterConfirmedMutation } from './work-guard';
type ScoreRow = {
  id: string;
  score: number | null;
  evidence_ids: string[];
  feedback: string;
  insufficient_evidence: boolean;
};
type Result = {
  criteria: ScoreRow[];
  categories: Record<string, number | null>;
  total: number | null;
  threshold: number | null;
  success: boolean | null;
  rubric_applicable: boolean;
  objective: { percentage: number; correct: number; total: number } | null;
};
type Extraction = {
  id: string;
  status: string;
  version: number;
  text: string | null;
  error: string | null;
  warnings: string[];
  engine: string | null;
  pages: number | null;
};
const appealOutcomes = {
  approved: 'Reviewed result approved',
  rejected: 'Resubmission allowed',
  upheld: 'Previous decision upheld',
} as const;
export type ReviewData = {
  resolvedAppeal?: { outcome: keyof typeof appealOutcomes; explanation: string } | null;
  returned?: {
    attemptId: string;
    feedback: string;
    decisionId?: string;
    returnedAt?: string;
  } | null;
  status: string;
  canAnalyze: boolean;
  files: { id: string; name: string; status: string; extraction: Extraction | null }[];
  version: number;
  member: boolean;
  canReview: boolean;
  attemptId: string | null;
  definitionId: string;
  revision: number;
  rubricApplicable: boolean;
  objective: Result['objective'];
  appeal: { id: string; assigned: boolean; reason: string } | null;
  approved: {
    attempt_id: string;
    approved_at: string;
    result: Result;
    criterionLabels: Record<string, string>;
  } | null;
  reviews: {
    id: string;
    kind: string;
    status: string;
    result: Result | null;
    reason: string;
    createdAt: string;
  }[];
  rubric: {
    threshold: number | null;
    criteria: { id: string; category: string; label: string; guidance: string; weight: number }[];
  } | null;
  evidence: { id: string; text: string }[];
};
type Action = (action: string, reason: string, extra?: Record<string, unknown>) => Promise<boolean>;
export function AssessmentReview({
  history,
  preparation,
  preparationConflict,
  id,
  client,
  csrf,
  status,
  complete,
  onStatus,
}: {
  id: string;
  client: string;
  csrf: string;
  status: string;
  complete: () => void;
  onStatus: (status: string) => void;
  history: ReactNode;
  preparation?: ReactNode;
  preparationConflict: boolean;
}) {
  const [data, setData] = useState<ReviewData | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [writeStopped, setWriteStopped] = useState(false),
    [loading, setLoading] = useState(false),
    [message, setMessage] = useState('');
  useWorkGuard({ dirty: false, pending: busy, uncertain: writeStopped });
  async function load(silent = false) {
    setError('');
    if (!silent) setLoading(true);
    try {
      const next = await api<ReviewData>('/assessments/reviews/' + id + '?clientId=' + client);
      if (writeStopped || (data && next.attemptId !== data.attemptId && workState().dirty)) {
        setWriteStopped(true);
        setMessage(
          `Server status: ${next.status}; version ${next.version}. Local review is retained separately and cannot be submitted. Reload to start a fresh review.`,
        );
        return;
      }
      setData(next);
      if (next.canReview) onStatus(next.status);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void load();
  }, [id, client]);
  const queued = data?.reviews.some((r) => r.status === 'queued') ?? false;
  const extracting =
    data?.files.some(
      (file) =>
        file.extraction && ['queued', 'waiting_scan', 'running'].includes(file.extraction.status),
    ) ?? false;
  useEffect(() => {
    if ((!queued && !extracting) || error) return;
    const timer = window.setInterval(() => void load(true), 3000);
    return () => window.clearInterval(timer);
  }, [queued, extracting, error, id, client]);
  const perform: Action = async (action, reason, extra = {}) => {
    if (!data || busy || writeStopped) return false;
    const confirmations: Record<string, string> = {
      approve: 'Approve this reviewed result and make the feedback visible to the member?',
      reject: 'Reject this attempt and allow the member to submit a new response?',
      appeal: 'Request an alternate review? Editing will be paused while this appeal is open.',
      uphold: 'Uphold the previous decision and close this appeal?',
      analysis:
        'Request synthetic provisional analysis? Verify the result independently before approving.',
      confirm: 'Confirm that this text has been checked against the original file?',
    };
    if (action !== 'extract' && !window.confirm(confirmations[action])) return false;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await api('/assessments/reviews/' + id, {
        csrf,
        clientId: client,
        expected_version: data.version,
        attempt: data.attemptId,
        action,
        reason,
        ...extra,
      });
      if (data.appeal && data.canReview && ['approve', 'reject', 'uphold'].includes(action)) {
        leaveAfterConfirmedMutation('/assessments?review=recorded');
        return true;
      }
      if (action === 'extract') {
        setMessage(
          'Text extraction requested. Compare the draft with the original before confirming.',
        );
        await load();
      } else if (action === 'analysis') {
        setMessage('Synthetic analysis queued. This page will refresh its review status.');
        await load();
      } else if (action === 'confirm') {
        setMessage('File evidence confirmed. Review scores against the updated evidence.');
        await load();
      } else complete();
      return true;
    } catch (e) {
      const code = (e as Error & { code?: string }).code;
      if (!code || ['stale_review', 'decision_state', 'review_forbidden'].includes(code))
        setWriteStopped(true);
      setError(
        (e as Error).message +
          ' Your entered review is still here. If the outcome is uncertain, reload the assessment before trying again.',
      );
      return false;
    } finally {
      setBusy(false);
    }
  };
  if (!data)
    return (
      <>
        {' '}
        {!preparation && history}
        <section className={`${layout.panel} ${styles.panel}`}>
          <h2>{preparation ? 'Changes requested' : 'Review and results'}</h2>
          {preparation && error && (
            <p>We could not load your feedback. Try again before starting your retake.</p>
          )}
          <Pending error={error} retry={() => void load()} />
        </section>
      </>
    );
  return (
    <section className={`${layout.page} ${styles.root}`} aria-label="Assessment review and results">
      {data.canReview && data.attemptId ? (
        <div className={styles.reviewGrid}>
          {!queued && (
            <a className={styles.scoringLink} href="#assessment-scoring">
              Go to scoring and feedback
            </a>
          )}
          {history}
          <aside className={layout.page} aria-label="Review summary">
            {data.rubric?.criteria.length ? (
              <section className={layout.panel}>
                <h2>Rubric and weights</h2>
                <dl>
                  {data.rubric.criteria.map((c) => (
                    <div className={styles.weightRow} key={c.id}>
                      <dt>{c.label}</dt>
                      <dd>{Number((c.weight * 100).toFixed(4))}%</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ) : null}
            <section className={layout.panel}>
              <h2>Grading status</h2>
              <p>{data.status.replaceAll('_', ' ')}</p>
            </section>
          </aside>
        </div>
      ) : (
        !preparation && history
      )}
      {writeStopped && (
        <p role="status">
          Review writes are stopped. Refresh status to inspect the recorded outcome. Your entered
          values remain here; reload only after reviewing the outcome and accepting that local edits
          will be discarded.
        </p>
      )}
      <Feedback error={error} success={message} />
      {loading && <p role="status">Refreshing review...</p>}
      {error && (
        <Button variant="secondary" onClick={() => void load()} disabled={busy}>
          Refresh review status
        </Button>
      )}
      {data.appeal && (
        <div className={styles.notice}>
          <h2>Alternate review requested</h2>
          <p>
            An appeal is open. Previous approved results remain visible while alternate review is
            pending.
          </p>
          <p>
            {data.appeal.assigned
              ? 'An alternate reviewer has been assigned.'
              : 'A Client Admin needs to assign an alternate reviewer.'}
          </p>
        </div>
      )}
      {data.member && data.resolvedAppeal && (
        <section className={layout.panel}>
          <h2>Appeal resolved: {appealOutcomes[data.resolvedAppeal.outcome]}</h2>
          <h3>Explanation from your Coordinator</h3>
          <p style={{ whiteSpace: 'pre-wrap' }}>{data.resolvedAppeal.explanation}</p>
        </section>
      )}
      {data.approved && <ApprovedResult approved={data.approved} />}
      {data.returned && (
        <section className={`${layout.panel} ${styles.panel}`}>
          <h2>Changes requested</h2>
          <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
            {data.returned.feedback}
          </p>
          <p>
            {data.appeal
              ? 'Editing is paused while the appeal is open.'
              : 'You can submit a new timed attempt. Previous attempts remain unchanged.'}{' '}
            This guidance is not an approved grade.
          </p>
        </section>
      )}
      {preparation && (
        <>
          {!data.returned && (
            <section className={layout.panel}>
              <h2>Changes requested</h2>
              <p>No additional feedback was provided.</p>
            </section>
          )}
          {history}
          {data.status === 'rejected' && !data.appeal ? (
            preparation
          ) : (
            <a href={'/assessments/assignments/' + id}>View current assessment</a>
          )}
        </>
      )}
      {data.canReview && data.attemptId && (
        <>
          {data.objective && (
            <section className={`${layout.panel} ${styles.panel}`}>
              <h2>Automatic multiple-choice score</h2>
              <p>
                {data.objective.percentage}% - {data.objective.correct} of {data.objective.total}{' '}
                correct.{' '}
                {data.approved?.attempt_id === data.attemptId
                  ? 'This automatic score uses the assigned revision. The result above was approved.'
                  : 'This uses the assigned revision. Human approval is still required.'}
              </p>
            </section>
          )}
          <section className={`${layout.panel} ${styles.panel}`}>
            <h2>Evidence for review</h2>
            {!data.evidence.length && (
              <p>
                No written or confirmed file evidence is available. Do not invent a score without
                evidence.
              </p>
            )}
            {data.evidence.map((item) => (
              <details key={item.id}>
                <summary style={{ overflowWrap: 'anywhere' }}>{item.id}</summary>
                <p style={{ whiteSpace: 'pre-wrap' }}>{item.text}</p>
              </details>
            ))}
            {data.files.map((file, index) =>
              file.status === 'clean' ? (
                <ConfirmFile
                  key={file.id}
                  file={file.id}
                  name={file.name}
                  extraction={file.extraction}
                  refresh={() => void load()}
                  index={index}
                  perform={perform}
                  busy={busy || loading || writeStopped}
                />
              ) : (
                <p key={file.id}>
                  {file.name} - {file.status}. File confirmation is available only after scanning
                  passes.
                </p>
              ),
            )}
          </section>
          {data.reviews.length > 0 && (
            <section className={`${layout.panel} ${styles.panel}`}>
              <h2>Review history - private</h2>
              {data.reviews.map((review) => (
                <details key={review.id}>
                  <summary>
                    {review.kind} - {review.status} - {new Date(review.createdAt).toLocaleString()}
                  </summary>
                  <p>{review.reason}</p>
                  {review.result?.criteria.map((row) => (
                    <p key={row.id}>
                      {row.id}: {row.score ?? 'Insufficient evidence'} - {row.feedback}
                    </p>
                  ))}
                </details>
              ))}
            </section>
          )}
          {data.canAnalyze &&
            !queued &&
            ['submitted', 'review_pending', 'technical_failure', 'approved'].includes(
              data.status,
            ) && (
              <ReasonForm
                title="Synthetic provisional analysis"
                label="Analysis reason"
                button="Request synthetic provisional analysis"
                action="analysis"
                perform={perform}
                busy={busy || loading || writeStopped}
              />
            )}
          {data.status === 'technical_failure' && (
            <p className={styles.notice}>
              Analysis did not finish. You can review manually or request a new analysis. Uncertain
              provider charges require administrator reconciliation.
            </p>
          )}
          {queued ? (
            <div className={styles.notice} role="status">
              <p>
                Analysis is pending. Wait for it to finish before deciding. You can leave this page
                and return later.
              </p>
              <Button variant="secondary" onClick={() => void load()} disabled={busy || loading}>
                Refresh analysis status
              </Button>
            </div>
          ) : (
            <DecisionForm
              key={
                data.attemptId +
                ':' +
                (data.reviews.find((r) => r.status === 'provisional')?.id ?? 'manual')
              }
              data={data}
              perform={perform}
              busy={busy || loading || writeStopped}
              status={data.status}
            />
          )}
        </>
      )}
      {!preparationConflict &&
        data.member &&
        ['approved', 'rejected'].includes(status) &&
        !data.appeal && (
          <ReasonForm
            title="Request alternate review"
            label="Reason for appeal"
            button="Request alternate review"
            action="appeal"
            perform={perform}
            busy={busy || loading || writeStopped}
          />
        )}
    </section>
  );
}
export function ApprovedResult({ approved }: { approved: NonNullable<ReviewData['approved']> }) {
  const result = approved.result;
  return (
    <section className={`${layout.panel} ${styles.panel}`}>
      <h2>Approved result</h2>
      <p>
        Rubric score:{' '}
        <strong>
          {result.rubric_applicable ? (result.total ?? 'Insufficient evidence') : 'Not applicable'}
        </strong>
      </p>
      {result.objective && (
        <p>
          Multiple-choice score: <strong>{result.objective.percentage}%</strong> (
          {result.objective.correct} of {result.objective.total})
        </p>
      )}
      {Object.entries(result.categories).map(([category, value]) => (
        <p key={category}>
          {category}: {value ?? 'Insufficient evidence'}
        </p>
      ))}
      {result.criteria.map((row) => (
        <article key={row.id}>
          <h3>{approved.criterionLabels[row.id] ?? row.id}</h3>
          <p>
            {row.score ?? 'Insufficient evidence'} - {row.feedback}
          </p>
        </article>
      ))}
      {result.rubric_applicable && result.threshold !== null && (
        <p>
          Success threshold: {result.threshold} -{' '}
          {result.success === null
            ? 'Insufficient evidence'
            : result.success
              ? 'Met'
              : 'Not yet met'}
        </p>
      )}
      <p>Approved {new Date(approved.approved_at).toLocaleString()}.</p>
      <p>Development-plan creation is not available for this assessment.</p>
    </section>
  );
}
function ReasonForm({
  title,
  label,
  button,
  action,
  perform,
  busy,
}: {
  title: string;
  label: string;
  button: string;
  action: string;
  perform: Action;
  busy: boolean;
}) {
  const [reason, setReason] = useState('');
  const [savedReason, setSavedReason] = useState('');
  useWorkGuard({ dirty: reason !== savedReason, pending: busy });
  return (
    <form
      className={`${layout.panel} ${styles.panel}`}
      onSubmit={(e) => {
        e.preventDefault();
        void perform(action, reason).then((saved) => {
          if (saved) setSavedReason(reason);
        });
      }}
    >
      <h2>{title}</h2>
      <label>
        {label}
        <Textarea
          aria-label={label}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          required
          minLength={8}
          maxLength={2000}
          disabled={busy}
        />
      </label>
      <Button type="submit" variant="primary" disabled={busy} aria-busy={busy}>
        {busy ? 'Saving...' : button}
      </Button>
    </form>
  );
}
function ConfirmFile({
  file,
  name,
  index,
  extraction,
  refresh,
  perform,
  busy,
}: {
  file: string;
  name: string;
  extraction: Extraction | null;
  refresh: () => void;
  index: number;
  perform: Action;
  busy: boolean;
}) {
  const [text, setText] = useState(''),
    [reason, setReason] = useState('');
  const edited = useRef(false);
  const [confirmed, setConfirmed] = useState({ text: '', reason: '' });
  useWorkGuard({
    dirty: (edited.current && text !== confirmed.text) || reason !== confirmed.reason,
    pending: busy,
  });
  const pending = Boolean(
    extraction && ['queued', 'waiting_scan', 'running'].includes(extraction.status),
  );
  const fits = Boolean(extraction?.text && [...extraction.text].length <= 30000);
  useEffect(() => {
    if (!edited.current && fits) setText(extraction!.text!);
  }, [extraction?.id, extraction?.version, fits]);

  return (
    <details>
      <summary>Verify {name}</summary>
      <p>
        <a href={'/api/files/' + file}>Download {name}</a>
      </p>
      {!pending && extraction?.status !== 'ready' && (
        <Button
          type="button"
          variant="secondary"
          onClick={() => void perform('extract', '', { file })}
          disabled={busy}
          aria-busy={busy}
        >
          {extraction?.status === 'failed' ? 'Retry text extraction' : 'Request text extraction'}
        </Button>
      )}
      {extraction && (
        <div className={styles.notice}>
          <p role="status">Extraction: {extraction.status.replaceAll('_', ' ')}</p>
          {pending && (
            <>
              <p>
                Text extraction is pending. You can leave and return later, or enter verified text
                manually.
              </p>
              <Button type="button" variant="secondary" disabled={busy} onClick={refresh}>
                Refresh extraction status
              </Button>
            </>
          )}
          {extraction.error && <p>{extraction.error}</p>}
          {extraction.text && (
            <>
              <p>
                {extraction.engine}, {extraction.pages} page(s). Extracted text is an unconfirmed
                draft.
              </p>
              {extraction.warnings.map((warning, index) => (
                <p key={index}>{warning}</p>
              ))}
              <details>
                <summary>Read extracted text</summary>
                <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                  {extraction.text}
                </p>
              </details>
              {fits ? (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => {
                    if (
                      text &&
                      text !== extraction.text &&
                      !window.confirm(
                        'Replace your entered evidence text with the extraction draft?',
                      )
                    )
                      return;
                    edited.current = true;
                    setText(extraction.text!);
                  }}
                >
                  Use extracted text
                </Button>
              ) : (
                <p>
                  The extraction exceeds the 30,000-character evidence limit. Enter the relevant
                  verified text below; the extraction has not been truncated.
                </p>
              )}
            </>
          )}
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void perform('confirm', reason, { file, text }).then((saved) => {
            if (saved) setConfirmed({ text, reason });
          });
        }}
      >
        <label>
          Verified evidence text
          <Textarea
            aria-label={'Verified evidence text ' + (index + 1)}
            value={text}
            onChange={(e) => {
              edited.current = true;
              setText(e.target.value);
            }}
            required
            maxLength={30000}
            disabled={busy}
          />
        </label>
        <label>
          Confirmation reason
          <Textarea
            aria-label={'Confirmation reason ' + (index + 1)}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
            minLength={8}
            maxLength={2000}
            disabled={busy}
          />
        </label>
        <p>
          Confirm only text you have checked against this file. Extraction alone does not confirm
          evidence.
        </p>
        <Button type="submit" variant="secondary" disabled={busy} aria-busy={busy}>
          Confirm file evidence
        </Button>
      </form>
    </details>
  );
}
function DecisionForm({
  data,
  perform,
  busy,
  status,
}: {
  data: ReviewData;
  perform: Action;
  busy: boolean;
  status: string;
}) {
  const provisional = data.reviews.find((r) => r.status === 'provisional'),
    criteria = data.rubricApplicable ? (data.rubric?.criteria ?? []) : [];
  const [rows, setRows] = useState(() =>
      Object.fromEntries(
        criteria.map((c) => {
          const prior = provisional?.result?.criteria.find((r) => r.id === c.id);
          return [
            c.id,
            {
              score: prior?.score?.toString() ?? '',
              feedback: prior?.feedback ?? '',
              evidence_ids: prior?.evidence_ids ?? [],
              insufficient_evidence: prior?.insufficient_evidence ?? false,
            },
          ];
        }),
      ),
    ),
    [reason, setReason] = useState('');
  const [returnFeedback, setReturnFeedback] = useState('');
  const [explanation, setExplanation] = useState('');
  const decisionAllowed =
    ['submitted', 'review_pending', 'technical_failure', 'approved'].includes(status) ||
    (status === 'rejected' && !!data.appeal);
  const [returnError, setReturnError] = useState('');
  const [baseline, setBaseline] = useState(
    JSON.stringify({ rows, reason, returnFeedback, explanation }),
  );
  useWorkGuard({
    dirty: JSON.stringify({ rows, reason, returnFeedback, explanation }) !== baseline,
    pending: busy,
  });
  function patch(id: string, value: object) {
    setRows((current) => ({ ...current, [id]: { ...current[id], ...value } }));
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const action =
      ((event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement)?.value ?? 'approve';
    if (
      action === 'reject' &&
      (returnFeedback.trim().length < 8 || returnFeedback.trim().length > 4000)
    ) {
      setReturnError('Enter member-safe return feedback between 8 and 4,000 characters.');
      return;
    }
    setReturnError('');
    if (data.appeal && !explanation.trim()) {
      setReturnError('Enter an explanation for the learner before closing the appeal.');
      return;
    }
    void perform(action, reason, {
      ...(data.appeal ? { learner_explanation: explanation.trim() } : {}),
      ...(action === 'reject' ? { return_feedback: returnFeedback.trim() } : {}),
      source: provisional?.id ?? null,
      result: {
        rubric_id: data.definitionId,
        rubric_version: data.revision,
        criteria: criteria.map((c) => ({
          id: c.id,
          ...rows[c.id],
          score: rows[c.id].score === '' ? null : Number(rows[c.id].score),
        })),
      },
    }).then((saved) => {
      if (saved)
        setBaseline(
          JSON.stringify({
            rows,
            reason,
            returnFeedback: action === 'reject' ? returnFeedback : '',
            explanation,
          }),
        );
    });
  }
  return (
    <form className={`${layout.panel} ${styles.panel}`} onSubmit={submit}>
      <h2 id="assessment-scoring" tabIndex={-1}>
        Human review
      </h2>
      <Feedback error={returnError} />
      {data.appeal && (
        <label>
          Explanation from your Coordinator
          <Textarea
            aria-label="Explanation from your Coordinator"
            value={explanation}
            onChange={(e) => setExplanation(e.target.value)}
            required
            maxLength={2000}
            disabled={busy}
          />
          Explain the decision to the learner and include any next step.
        </label>
      )}
      <label>
        Member-safe return feedback
        <Textarea
          aria-label="Member-safe return feedback"
          value={returnFeedback}
          onChange={(e) => setReturnFeedback(e.target.value)}
          maxLength={4000}
          disabled={busy}
        />
      </label>
      <p>
        Required only when returning an attempt. This text is visible to the member; keep private
        reasoning in the separate rationale field. It does not release scores.
      </p>
      {provisional && (
        <p className={styles.notice}>
          Provisional analysis is prefilled. Independently verify every score and evidence reference
          before approving.
        </p>
      )}
      {criteria.map((c) => {
        const row = rows[c.id];
        return (
          <fieldset key={c.id} disabled={busy}>
            <legend>
              {c.category} - {c.label}
            </legend>
            <p>
              {c.guidance} (weight {Number((c.weight * 100).toFixed(4))}%)
            </p>
            <label>
              Score (0-100)
              <Input
                aria-label={'Score for ' + c.label}
                type="number"
                min={0}
                max={100}
                step="0.001"
                value={row.score}
                onChange={(e) => patch(c.id, { score: e.target.value })}
              />
            </label>
            <label className={styles.choice}>
              <Input
                type="checkbox"
                checked={row.insufficient_evidence}
                onChange={(e) => patch(c.id, { insufficient_evidence: e.target.checked })}
              />
              Insufficient evidence for {c.label}
            </label>
            <label>
              Member-visible explanation, strengths and next focus
              <Textarea
                aria-label={'Feedback for ' + c.label}
                maxLength={4000}
                value={row.feedback}
                onChange={(e) => patch(c.id, { feedback: e.target.value })}
              />
            </label>
            <p>Supporting evidence</p>
            {data.evidence.map((item) => (
              <label className={styles.choice} key={item.id}>
                <Input
                  type="checkbox"
                  checked={row.evidence_ids.includes(item.id)}
                  onChange={(e) =>
                    patch(c.id, {
                      evidence_ids: e.target.checked
                        ? [...row.evidence_ids, item.id]
                        : row.evidence_ids.filter((id) => id !== item.id),
                    })
                  }
                />
                {item.id}
              </label>
            ))}
          </fieldset>
        );
      })}
      <label>
        Private decision rationale
        <Textarea
          aria-label="Private decision rationale"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          required
          minLength={8}
          maxLength={2000}
          disabled={busy}
        />
      </label>
      <div className={layout.actions}>
        <Button
          variant="primary"
          type="submit"
          value="approve"
          disabled={busy || !decisionAllowed}
          aria-busy={busy}
        >
          Approve reviewed result
        </Button>
        <Button
          variant="secondary"
          type="submit"
          value="reject"
          disabled={busy || !decisionAllowed}
        >
          Reject and allow resubmission
        </Button>
        {data.appeal && (
          <Button variant="secondary" type="submit" value="uphold" disabled={busy}>
            Uphold previous decision
          </Button>
        )}
      </div>
    </form>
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
