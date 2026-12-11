'use client';
import { useCallback, useEffect, useId, useRef } from 'react';
import { Dialog } from './ui/dialog';
import { Button } from './ui/controls';
import styles from './ui/form-layout.module.css';

export function useDiscardDialog() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const keepRef = useRef<HTMLButtonElement>(null);
  const pending = useRef<{ promise: Promise<boolean>; resolve: (value: boolean) => void } | null>(
    null,
  );
  const titleId = useId();
  const descriptionId = useId();
  const finish = useCallback((discard: boolean) => {
    const request = pending.current;
    pending.current = null;
    dialogRef.current?.close();
    request?.resolve(discard);
  }, []);
  useEffect(
    () => () => {
      pending.current?.resolve(false);
      pending.current = null;
    },
    [],
  );
  const confirmDiscard = useCallback(() => {
    if (pending.current) return pending.current.promise;
    let resolve!: (value: boolean) => void;
    const promise = new Promise<boolean>((done) => {
      resolve = done;
    });
    pending.current = { promise, resolve };
    dialogRef.current?.showModal();
    keepRef.current?.focus();
    return promise;
  }, []);
  return {
    confirmDiscard,
    dialog: (
      <Dialog
        dialogRef={dialogRef}
        titleId={titleId}
        aria-describedby={descriptionId}
        className={styles.dialog}
        onCancel={(event) => {
          event.preventDefault();
          finish(false);
        }}
        onClose={() => {
          if (pending.current) finish(false);
        }}
      >
        <h2 id={titleId}>Discard unsaved changes?</h2>
        <p id={descriptionId}>
          Your appearance changes have not been saved. Discard them to continue.
        </p>
        <div className={styles.actions}>
          <Button ref={keepRef} onClick={() => finish(false)}>
            Keep editing
          </Button>
          <Button variant="danger" onClick={() => finish(true)}>
            Discard changes
          </Button>
        </div>
      </Dialog>
    ),
  };
}
