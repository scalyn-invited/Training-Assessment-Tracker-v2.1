'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AssessmentStep, assessmentSteps } from '../timed-assessment';
import {
  ResponseQuestions,
  type Answers,
  type Question,
  type Section,
} from '../response-questions';
import { Button } from '../ui/controls';
import styles from '../ui/timed-assessment.module.css';

type Draft = {
  title: string;
  scope: string;
  warnings: string[];
  references: { id: string }[];
  questions: (Question & { duration_seconds?: number })[];
  sections: (Section & { introduction_seconds?: number })[] | null;
};

export function openLearnerPreview(
  editor: HTMLElement,
  draft: Draft,
  trigger: HTMLElement,
  lifetime: AbortSignal,
) {
  const host = document.createElement('div');
  editor.append(host);
  const root = createRoot(host);
  const listeners = new AbortController();
  const token = crypto.randomUUID();
  const originKey = (window as Window & { navigation?: { currentEntry?: { key: string } } })
    .navigation?.currentEntry?.key;
  history.pushState(
    { ...history.state, assessmentPreview: token, previewOriginKey: originKey },
    '',
  );
  function close() {
    if (listeners.signal.aborted) return;
    listeners.abort();
    lifetime.removeEventListener('abort', close);
    root.unmount();
    host.remove();
    trigger.focus();
    if (history.state?.assessmentPreview === token) history.back();
  }
  window.addEventListener('popstate', close, { signal: listeners.signal });
  editor.addEventListener('assessment-builder:detach', close, { signal: listeners.signal });
  lifetime.addEventListener('abort', close, { once: true });
  root.render(<Preview draft={draft} close={close} />);
}

function Preview({ draft, close }: { draft: Draft; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [index, setIndex] = useState(-1);
  const [answers, setAnswers] = useState<Answers>({});
  const [context, setContext] = useState('');
  const [sample, setSample] = useState(false);
  const steps = assessmentSteps(draft);
  const ids = steps.flatMap((s) => (s.id ? [s.id] : []));
  const step = steps[index];
  const question = draft.questions.find((q) => q.id === step?.id);
  const configured = Number(
    question ? question.duration_seconds : step?.section?.introduction_seconds,
  );
  const duration =
    Number.isInteger(configured) && configured > 0 && configured <= 2147483647 ? configured : 60;
  const [seconds, setSeconds] = useState(duration);
  const [expired, setExpired] = useState<string[]>([]);
  useLayoutEffect(() => {
    dialog.current?.showModal();
  }, []);
  useLayoutEffect(() => {
    heading.current?.focus();
    setSeconds(duration);
  }, [index, duration]);
  useEffect(() => {
    if (index < 0 || index >= steps.length) return;
    const deadline = Date.now() + duration * 1000;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSeconds(remaining);
      if (!remaining) {
        clearInterval(timer);
        if (question) {
          setExpired((previous) => [...previous, question.id]);
          setAnswers((previous) => {
            const next = { ...previous };
            delete next[question.id];
            return next;
          });
        }
        setIndex(index + 1);
      }
    }, 200);
    return () => clearInterval(timer);
  }, [index, duration, steps.length, question]);
  return (
    <dialog
      className={styles.screen}
      ref={dialog}
      aria-label={draft.scope}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <div className={styles.previewBar}>
        <strong>Preview mode · {draft.scope}</strong>
        <Button onClick={close}>Exit preview</Button>
      </div>
      <div className={styles.card}>
        <header>{draft.title}</header>
        {index === -1 ? (
          <main>
            <h1 ref={heading} tabIndex={-1}>
              Before you start
            </h1>
            <p>
              Each step has a simulated timer. Select Next to confirm an answer. You cannot return
              to earlier questions.
            </p>
            {draft.warnings.length > 0 && (
              <div role="status">
                <p>This draft is incomplete.</p>
                <ul>
                  {draft.warnings.map((message) => (
                    <li key={message}>{message}</li>
                  ))}
                </ul>
              </div>
            )}
            <details>
              <summary>Additional context and supporting evidence</summary>
              <label>
                Additional context
                <textarea
                  maxLength={6000}
                  value={context}
                  onChange={(e) => setContext(e.target.value)}
                />
              </label>
              <Button onClick={() => setSample(!sample)}>
                {sample ? 'Remove sample evidence' : 'Attach sample evidence'}
              </Button>
            </details>
            <Button variant="primary" disabled={!steps.length} onClick={() => setIndex(0)}>
              Start preview
            </Button>
          </main>
        ) : step ? (
          <AssessmentStep
            references={draft.references}
            errors={errors}
            definition={draft}
            step={step}
            question={question}
            questionIds={ids}
            number={draft.references.findIndex((q) => q.id === question?.id) + 1}
            expired={expired}
            completed={new Set(steps.slice(0, index).map((s) => s.id))}
            seconds={seconds}
            heading={heading}
            title={draft.title}
            answers={answers}
            disabled={!seconds}
            onAnswer={(id, value) => setAnswers((previous) => ({ ...previous, [id]: value }))}
            onNext={() => {
              const missing: Record<string, string> = {};
              if (question?.matrix?.required) {
                const rows = answers[question.id] as
                  Record<string, { rating_id?: string }> | undefined;
                for (const area of question.matrix.areas) {
                  if (!rows?.[area.id]?.rating_id)
                    missing['responses.' + question.id + '.' + area.id + '.rating_id'] =
                      'Select a rating for this area.';
                }
              }
              setErrors(missing);
              if (!Object.keys(missing).length) setIndex(index + 1);
            }}
          />
        ) : index === steps.length ? (
          <main>
            <h1 ref={heading} tabIndex={-1}>
              Review preview answers
            </h1>
            <ResponseQuestions
              allQuestions={draft.references}
              questions={draft.questions}
              sections={draft.sections}
              answers={answers}
              expired={expired}
            />
            {context && <p>Additional context: {context}</p>}
            {sample && <p>Sample evidence attached</p>}
            <Button variant="primary" onClick={() => setIndex(index + 1)}>
              Simulate submission
            </Button>
          </main>
        ) : (
          <main>
            <h1 ref={heading} tabIndex={-1}>
              Preview complete
            </h1>
            <p>Your simulated submission is complete.</p>
          </main>
        )}
      </div>
    </dialog>
  );
}
