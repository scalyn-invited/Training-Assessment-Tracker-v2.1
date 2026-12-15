'use client';
import { useEffect, useRef, useState } from 'react';
import { registerWorkGuard, requestWorkLeave } from './work-guard';
import { Button, Textarea } from './ui/controls';
import { ResponseEvidence } from './response-evidence';
import { ResponseQuestions, type Question, type Section, type Answers } from './response-questions';
import styles from './ui/timed-assessment.module.css';
import controls from './ui/controls.module.css';

export type Timing = { index: number; deadline: number; expired: string[]; submissionKey: string };
export type Completion = {
  outcome: 'completed' | 'automatic_timeout' | 'completed_with_timeouts';
  totalQuestions: number;
  confirmedAnswers: number;
  timedOutQuestions: number;
  otherUnansweredQuestions: number;
};
type Submission = { receipt: string; completion: Completion };
const completionCopy = {
  completed: ['Congratulations!', 'You’ve completed the assessment.'],
  automatic_timeout: [
    'Time’s up!',
    'Your assessment has been automatically submitted. Unconfirmed answers were marked as unanswered.',
  ],
  completed_with_timeouts: [
    'Assessment submitted',
    'Your assessment has been submitted. Some questions timed out and were marked as unanswered.',
  ],
};

export function TimedCompletion({
  id,
  title,
  receipt,
  completion,
}: Submission & { id: string; title: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
    heading.current?.focus();
  }, [receipt]);
  const [label, message] = completionCopy[completion.outcome];
  const tone = completion.outcome === 'completed' ? controls.success : controls.warning;
  return (
    <dialog
      ref={dialog}
      className={styles.screen}
      aria-label={title}
      onCancel={(e) => e.preventDefault()}
    >
      <div className={styles.card}>
        <header>{title}</header>
        <main className={styles.completion}>
          <div className={`${styles.outcome} ${tone}`} data-outcome={completion.outcome}>
            <h1 ref={heading} tabIndex={-1} aria-describedby="completion-message">
              {label}
            </h1>
            <p id="completion-message">{message}</p>
          </div>
          <dl aria-label="Submission summary" className={styles.summary}>
            <div>
              <dt>Total questions</dt>
              <dd>{completion.totalQuestions}</dd>
            </div>
            <div>
              <dt>Confirmed answers</dt>
              <dd>{completion.confirmedAnswers}</dd>
            </div>
            <div>
              <dt>Timed-out questions</dt>
              <dd>{completion.timedOutQuestions}</dd>
            </div>
            {completion.otherUnansweredQuestions > 0 && (
              <div>
                <dt>Other unanswered questions</dt>
                <dd>{completion.otherUnansweredQuestions}</dd>
              </div>
            )}
          </dl>
          <a
            className={`${controls.button} ${controls.primary}`}
            href={'/assessments/assignments/' + id + '?result=' + receipt}
          >
            View assessment result
          </a>
        </main>
      </div>
    </dialog>
  );
}

function timeoutNotice(
  previous: Timing | undefined,
  next: Timing,
  ids: string[],
  answers: Answers,
) {
  if (!previous) return '';
  const expired = next.expired.filter((id) => !previous.expired.includes(id) && ids.includes(id));
  if (!expired.length) return '';
  const numbers = expired.map((id) => ids.indexOf(id) + 1);
  if (numbers.length > 1)
    return `Time’s up for Questions ${numbers.join(', ')}. Unconfirmed answers were marked as unanswered.`;
  const answer = answers[expired[0]];
  const entered = typeof answer === 'string' ? answer.trim() : answer;
  return (
    `Time’s up for Question ${numbers[0]}. ` +
    (entered
      ? 'Your unconfirmed answer was marked as unanswered.'
      : 'This question was marked as unanswered.')
  );
}
type Props = {
  id: string;
  retake?: number;
  onResume: () => void;
  onStartConflict?: () => void;
  title: string;
  client: string;
  csrf: string;
  enrolment: string;
  version: number;
  initial?: Timing;
  serverNow: number;
  definition: { questions: Question[]; sections: Section[] | null };
};
export function assessmentSteps<S extends Section>(definition: {
  questions: Question[];
  sections: S[] | null;
}) {
  return (
    definition.sections?.flatMap((section) => [
      { section, id: '' },
      ...section.question_ids.map((id) => ({ section, id })),
    ]) ?? definition.questions.map((q) => ({ section: null, id: q.id }))
  );
}
type Action = 'start' | 'next' | 'expire' | 'submit';
export function TimedAssessment(props: Props) {
  const { id, title, client, csrf, enrolment } = props;
  const [definition, setDefinition] = useState(props.definition);
  const [uploading, setUploading] = useState(false);
  const [timing, setTiming] = useState(props.initial),
    [version, setVersion] = useState(props.version);
  const [answers, setAnswers] = useState<Answers>({}),
    [submission, setSubmission] = useState<Submission | null>(null);
  const [notice, setNotice] = useState('');
  const [context, setContext] = useState(''),
    [files, setFiles] = useState<string[]>([]);
  const unsavedPreparation = !timing && (context.length > 0 || files.length > 0);
  useEffect(() => {
    if (unsavedPreparation) return registerWorkGuard(() => ({ dirty: true }));
  }, [unsavedPreparation]);
  const [clock, setClock] = useState(props.serverNow),
    offset = useRef(props.serverNow - Date.now());
  const [error, setError] = useState(''),
    [retry, setRetry] = useState<Action | null>(null),
    [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState('');
  const recovering = useRef(false);
  const [warning, setWarning] = useState('');
  const previous = useRef({ index: -1, seconds: 0 });
  const lock = useRef(false),
    dialog = useRef<HTMLDialogElement>(null),
    heading = useRef<HTMLHeadingElement>(null);
  const steps = assessmentSteps(definition);
  const step = timing && steps[timing.index],
    question = definition.questions.find((q) => q.id === step?.id);
  const seconds = timing ? Math.max(0, Math.ceil((timing.deadline - clock) / 1000)) : 0;
  useEffect(() => {
    if (!timing) return;
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
    heading.current?.focus();
  }, [timing?.index]);
  useEffect(() => {
    if (!timing || submission || conflict) return;
    const tick = () => setClock(Date.now() + offset.current);
    tick();
    const timer = setInterval(tick, 200);
    return () => clearInterval(timer);
  }, [timing, submission, conflict]);
  useEffect(() => {
    if (!timing || conflict || submission || !seconds) {
      setWarning('');
      return;
    }
    const last = previous.current;
    if (last.index !== timing.index) setWarning('');
    else if ((last.seconds > 10 && seconds <= 10) || (last.seconds > 30 && seconds <= 30))
      setWarning(seconds + ' seconds remaining.');
    previous.current = { index: timing.index, seconds };
  }, [timing, seconds, conflict, submission]);
  async function advance(action: Action) {
    if (conflict || (action === 'start' && uploading)) return;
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
        if (res.status === 409) {
          if (action === 'start') props.onStartConflict?.();
          setConflict(
            action === 'start'
              ? 'This assessment has already started or changed in another tab. The additional context or attachments selected on this screen were not applied. Resume the assessment to continue.'
              : action === 'next'
                ? 'This assessment has continued in another tab. Your answer on this screen was not saved. Resume to continue from the latest question. The assessment timer is still running.'
                : 'This assessment has changed. Resume to see the latest progress or result.',
          );
          return;
        }
        if (res.status !== 422 || action === 'submit') setRetry(action);
        setError(data.message || 'Unable to continue.');
        return;
      }
      if (action === 'submit') {
        if (!data.receipt || !data.completion) throw new Error('Missing submission details');
        window.history.replaceState(null, '', '?completed=' + encodeURIComponent(data.receipt));
        setSubmission({ receipt: data.receipt, completion: data.completion });
        return;
      }
      offset.current = data.now - Date.now();
      setClock(data.now);
      setNotice(timeoutNotice(timing, data.timing, questionIds, answers));
      setDefinition(data.definition);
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
    if (!timing || busy || retry || submission || conflict) return;
    if (!step) void advance('submit');
    else if (seconds === 0) void advance('expire');
  }, [timing, seconds, busy, retry, submission, conflict]);
  if (submission) return <TimedCompletion id={id} title={title} {...submission} />;
  const questionIds = steps.flatMap((s) => (s.id ? [s.id] : []));
  const completed = new Set(steps.slice(0, timing?.index ?? 0).map((s) => s.id));
  const feedback = (
    <>
      {conflict && (
        <>
          <p className={`${controls.feedback} ${controls.warning}`} role="alert">
            {conflict}
          </p>
          <Button
            variant="primary"
            autoFocus
            style={{ marginBlock: '0.75rem', marginInlineEnd: '0.75rem' }}
            onClick={async (event) => {
              if (recovering.current) return;
              const button = event.currentTarget;
              recovering.current = true;
              if (!(await requestWorkLeave())) {
                recovering.current = false;
                button.focus();
                return;
              }
              // Refresh the authorized assignment in place. The parent owns loading and retry.
              props.onResume();
            }}
          >
            Resume assessment
          </Button>
        </>
      )}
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
        <h2>{props.retake ? `Prepare for attempt ${props.retake}` : 'Before you start'}</h2>
        {props.retake && (
          <p>
            Your answers and attachments start empty. The timer starts when you select Retake
            assessment.
          </p>
        )}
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
              aria-label="Additional context"
              disabled={busy || !!retry || !!conflict}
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
            onPendingChange={setUploading}
            disabled={busy || !!retry || !!conflict}
          />
        </details>
        {uploading && (
          <p role="status">
            Uploading evidence. Wait for scanning to finish, then select the file before starting.
          </p>
        )}
        {feedback}
        <Button
          variant="primary"
          disabled={uploading || busy || !!retry || !!conflict}
          onClick={() => void advance('start')}
        >
          {props.retake ? 'Retake assessment' : 'Start assessment'}
        </Button>
      </section>
    );
  const number = steps.slice(0, timing.index + 1).filter((s) => s.id).length;
  const timeoutFeedback = (
    <div id="timeout-feedback" role="status" aria-atomic="true">
      {notice && <p className={`${controls.feedback} ${controls.warning}`}>{notice}</p>}
    </div>
  );
  return (
    <dialog
      ref={dialog}
      className={styles.screen}
      aria-label={title}
      onCancel={(e) => e.preventDefault()}
    >
      <div className={styles.card}>
        <header>{title}</header>
        {step ? (
          <AssessmentStep
            {...{
              definition,
              step,
              question,
              number,
              questionIds,
              completed,
              conflict,
              seconds,
              heading,
              title,
              warning,
              timeoutFeedback,
              answers,
              feedback,
            }}
            expired={timing.expired}
            disabled={busy || !!retry || !!conflict || seconds === 0}
            onAnswer={(id, value) => setAnswers({ [id]: value })}
            onNext={() => void advance('next')}
          />
        ) : (
          <main>
            <h1
              ref={heading}
              tabIndex={-1}
              aria-describedby={notice ? 'timeout-feedback' : undefined}
            >
              Submitting assessment
            </h1>
            {timeoutFeedback}
            {feedback}
          </main>
        )}
      </div>
    </dialog>
  );
}

export function AssessmentStep({
  definition,
  references,
  errors,
  step,
  question,
  number,
  questionIds,
  expired,
  completed,
  conflict,
  seconds,
  heading,
  title,
  warning,
  timeoutFeedback,
  answers,
  disabled,
  feedback,
  onAnswer,
  onNext,
}: {
  references?: { id: string }[];
  errors?: Record<string, string>;
  definition: Props['definition'];
  step: { section: Section | null; id: string };
  question?: Question;
  number: number;
  questionIds: string[];
  expired: string[];
  completed: Set<string>;
  conflict?: string;
  seconds: number;
  heading: React.RefObject<HTMLHeadingElement | null>;
  title: string;
  warning?: string;
  timeoutFeedback?: React.ReactNode;
  answers: Answers;
  disabled: boolean;
  feedback?: React.ReactNode;
  onAnswer: (id: string, value: unknown) => void;
  onNext: () => void;
}) {
  const progress = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const list = progress.current;
    if (!list) return;
    const reveal = () => {
      const current = list.querySelector('[aria-current="step"]');
      if (!current) return;
      const row = current.getBoundingClientRect();
      const bounds = list.getBoundingClientRect();
      if (row.top < bounds.top || row.bottom > bounds.bottom)
        list.scrollTop += row.top - bounds.top - (list.clientHeight - row.height) / 2;
    };
    const observer = new ResizeObserver(reveal);
    observer.observe(list);
    reveal();
    return () => observer.disconnect();
  }, [question?.id]);
  return (
    <div className={styles.body}>
      <aside>
        <strong>
          {question
            ? 'Question ' + number + ' of ' + (references ?? definition.questions).length
            : 'Section ' +
              ((definition.sections?.findIndex((s) => s.id === step.section?.id) ?? 0) + 1) +
              ' of ' +
              definition.sections?.length}
        </strong>
        {!conflict && (
          <>
            <p>Time remaining</p>
            <b role="timer">
              {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
            </b>
          </>
        )}
        <ol ref={progress} className={styles.progress} aria-label="Question progress">
          {questionIds.map((id, index) => {
            const referenceNumber = references ? references.findIndex((q) => q.id === id) + 1 : index + 1;
            const state = expired.includes(id)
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
                aria-label={'Question ' + referenceNumber + ': ' + state}
              >
                {referenceNumber}
              </li>
            );
          })}
        </ol>
      </aside>
      <main>
        <h1 ref={heading} tabIndex={-1}>
          {step.section?.title || title}
        </h1>
        {!conflict && (
          <span className="sr-only" aria-live="polite" aria-atomic="true">
            {warning}
          </span>
        )}
        {timeoutFeedback}
        {question ? (
          <fieldset className={styles.answer} disabled={disabled} aria-label="Current question">
            <ResponseQuestions
              questions={[question]}
              allQuestions={references ?? definition.questions}
              errors={errors}
              sections={definition.sections}
              answers={answers}
              onChange={onAnswer}
            />
          </fieldset>
        ) : (
          <p className={styles.instructions}>{step.section?.instructions}</p>
        )}
        {feedback}
        <Button variant="primary" disabled={disabled} onClick={onNext}>
          {question ? 'Next' : 'Begin questions'}
        </Button>
      </main>
    </div>
  );
}
