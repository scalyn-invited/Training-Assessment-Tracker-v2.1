'use client';
import { useEffect, useRef, useState } from 'react';
import { Button, Textarea } from './ui/controls';
import { ResponseEvidence } from './response-evidence';
import { ResponseQuestions, type Question, type Section, type Answers } from './response-questions';
import styles from './ui/timed-assessment.module.css';

export type Timing = { index: number; deadline: number; expired: string[]; submissionKey: string };
type Props = {
  id: string;
  title: string;
  client: string;
  csrf: string;
  enrolment: string;
  version: number;
  initial?: Timing;
  serverNow: number;
  definition: { questions: Question[]; sections: Section[] | null };
};
type Action = 'start' | 'next' | 'expire' | 'submit';
export function TimedAssessment(props: Props) {
  const { id, title, client, csrf, enrolment, definition } = props;
  const [timing, setTiming] = useState(props.initial),
    [version, setVersion] = useState(props.version);
  const [answers, setAnswers] = useState<Answers>({}),
    [receipt, setReceipt] = useState('');
  const [context, setContext] = useState(''),
    [files, setFiles] = useState<string[]>([]);
  const [clock, setClock] = useState(props.serverNow),
    offset = useRef(props.serverNow - Date.now());
  const [error, setError] = useState(''),
    [retry, setRetry] = useState<Action | null>(null),
    [busy, setBusy] = useState(false);
  const lock = useRef(false),
    dialog = useRef<HTMLDialogElement>(null),
    heading = useRef<HTMLHeadingElement>(null);
  const steps =
    definition.sections?.flatMap((section) => [
      { section, id: '' },
      ...section.question_ids.map((id) => ({ section, id })),
    ]) ?? definition.questions.map((q) => ({ section: null, id: q.id }));
  const step = timing && steps[timing.index],
    question = definition.questions.find((q) => q.id === step?.id);
  const seconds = timing ? Math.max(0, Math.ceil((timing.deadline - clock) / 1000)) : 0;
  useEffect(() => {
    if (!timing) return;
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
    heading.current?.focus();
  }, [timing?.index, receipt]);
  useEffect(() => {
    if (!timing || receipt) return;
    const tick = () => setClock(Date.now() + offset.current);
    tick();
    const timer = setInterval(tick, 200);
    return () => clearInterval(timer);
  }, [timing, receipt]);
  async function advance(action: Action) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    setRetry(null);
    if (action === 'start' && !document.fullscreenElement)
      void document.documentElement.requestFullscreen?.().catch(() => {});
    try {
      const res = await fetch('/api/assessments/responses/' + id, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(30000),
        body: JSON.stringify({
          csrf,
          clientId: client,
          expected_version: version,
          action,
          ...(action === 'start' ? { files, context } : {}),
          ...(action === 'next' && question ? { answer: answers[question.id] } : {}),
          ...(action === 'submit' ? { idempotency_key: timing?.submissionKey } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === 'early_timeout') {
          offset.current -= 300;
          setClock(Date.now() + offset.current);
          return;
        }
        if (data.code === 'closed') {
          window.location.reload();
          return;
        }
        if (res.status !== 422 || action === 'submit') setRetry(action);
        setError(data.message || 'Unable to continue.');
        return;
      }
      if (action === 'submit') {
        setReceipt(data.receipt);
        return;
      }
      offset.current = data.now - Date.now();
      setClock(data.now);
      setTiming(data.timing);
      setVersion(data.version);
      setAnswers({});
    } catch {
      setError('Connection interrupted. Retry to confirm your current step.');
      setRetry(action);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!timing || busy || retry || receipt) return;
    if (!step) void advance('submit');
    else if (seconds === 0) void advance('expire');
  }, [timing, seconds, busy, retry, receipt]);
  const questionIds = steps.flatMap((s) => (s.id ? [s.id] : []));
  const completed = new Set(steps.slice(0, timing?.index ?? 0).map((s) => s.id));
  const feedback = (
    <>
      {error && <p role="alert">{error}</p>}
      {retry && (
        <Button disabled={busy} onClick={() => void advance(retry)}>
          Retry
        </Button>
      )}
    </>
  );
  if (!timing)
    return (
      <section>
        <h2>Before you start</h2>
        <p>
          Each question has a time limit. Select Next to confirm your answer. When time runs out,
          unconfirmed answers count as unanswered and receive no credit. You cannot return to
          earlier questions.
        </p>
        <details>
          <summary>Additional context and supporting evidence</summary>
          <label>
            Additional context
            <Textarea
              value={context}
              maxLength={6000}
              onChange={(e) => setContext(e.target.value)}
            />
          </label>
          <ResponseEvidence
            enrolment={enrolment}
            client={client}
            csrf={csrf}
            selected={files}
            onChange={setFiles}
            disabled={busy}
          />
        </details>
        {feedback}
        <Button variant="primary" disabled={busy || !!retry} onClick={() => void advance('start')}>
          Start assessment
        </Button>
      </section>
    );
  const number = steps.slice(0, timing.index + 1).filter((s) => s.id).length;
  return (
    <dialog
      ref={dialog}
      className={styles.screen}
      aria-label={title}
      onCancel={(e) => e.preventDefault()}
    >
      <div className={styles.card}>
        <header>{title}</header>
        {receipt ? (
          <main>
            <h1 ref={heading} tabIndex={-1}>
              Congratulations!
            </h1>
            <p>You’ve completed the assessment.</p>
            <a href={'/assessments/assignments/' + id + '?result=' + receipt}>
              View assessment result
            </a>
          </main>
        ) : step ? (
          <div className={styles.body}>
            <aside>
              <strong>
                {question
                  ? 'Question ' + number + ' of ' + definition.questions.length
                  : 'Section ' +
                    ((definition.sections?.findIndex((s) => s.id === step.section?.id) ?? 0) + 1) +
                    ' of ' +
                    definition.sections?.length}
              </strong>
              <ol className={styles.progress} aria-label="Question progress">
                {questionIds.map((id, index) => {
                  const state = timing.expired.includes(id)
                    ? 'Timed out'
                    : completed.has(id)
                      ? 'Answered'
                      : id === question?.id
                        ? 'Current'
                        : 'Upcoming';
                  return (
                    <li
                      key={id}
                      data-state={state}
                      aria-current={state === 'Current' ? 'step' : undefined}
                      aria-label={'Question ' + (index + 1) + ': ' + state}
                    >
                      {index + 1}
                    </li>
                  );
                })}
              </ol>
              <p>Time remaining</p>
              <b role="timer">
                {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
              </b>
            </aside>
            <main>
              <h1 ref={heading} tabIndex={-1}>
                {step.section?.title || title}
              </h1>
              {question ? (
                <fieldset
                  className={styles.answer}
                  disabled={busy || !!retry || seconds === 0}
                  aria-label="Current question"
                >
                  <ResponseQuestions
                    questions={[question]}
                    allQuestions={definition.questions}
                    sections={definition.sections}
                    answers={answers}
                    onChange={(id, value) => setAnswers({ [id]: value })}
                  />
                </fieldset>
              ) : (
                <p className={styles.instructions}>{step.section?.instructions}</p>
              )}
              {feedback}
              <Button
                variant="primary"
                disabled={busy || !!retry || seconds === 0}
                onClick={() => void advance('next')}
              >
                {question ? 'Next' : 'Begin questions'}
              </Button>
            </main>
          </div>
        ) : (
          <main>
            <h1 ref={heading} tabIndex={-1}>
              Submitting assessment
            </h1>
            {feedback}
          </main>
        )}
      </div>
    </dialog>
  );
}
