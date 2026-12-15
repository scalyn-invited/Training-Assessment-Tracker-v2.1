'use client';
import { useLayoutEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { Dialog } from '../ui/dialog';
import { Button, Input, Textarea } from '../ui/controls';

type Details = { title: string; instructions: string; introduction_seconds?: number };

export function mountSectionDialog(builder: HTMLElement) {
  const container = document.createElement('div');
  builder.append(container);
  const root = createRoot(container);
  let dirty = false;
  function close() {
    container.querySelector('dialog')?.close();
    dirty = false;
    root.render(null);
  }
  builder.addEventListener('assessment-builder:detach', close);
  function Editor({ section, apply }: { section: Details; apply: (values: Details) => void }) {
    const ref = useRef<HTMLDialogElement>(null);
    useLayoutEffect(() => {
      ref.current?.showModal();
    }, []);
    return (
      <Dialog
        dialogRef={ref}
        titleId="edit-section-heading"
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
      >
        <form
          className="builder-stack"
          onInput={() => {
            dirty = true;
          }}
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const values = {
              title: String(data.get('title')),
              instructions: String(data.get('instructions')),
              introduction_seconds: Number(data.get('seconds')),
            };
            close();
            if (
              values.title !== section.title ||
              values.instructions !== (section.instructions ?? '') ||
              values.introduction_seconds !== (section.introduction_seconds ?? 60)
            )
              apply(values);
          }}
        >
          <h2 id="edit-section-heading">Edit section</h2>
          <label>
            Section title (required for publication)
            <Input name="title" defaultValue={section.title} maxLength={180} />
          </label>
          <label>
            Introduction duration (seconds)
            <Input
              name="seconds"
              type="number"
              required
              min={1}
              max={2147483647}
              step={1}
              defaultValue={section.introduction_seconds ?? 60}
            />
          </label>
          <label>
            Learner instructions (optional)
            <Textarea
              name="instructions"
              rows={4}
              maxLength={4000}
              defaultValue={section.instructions}
            />
          </label>
          <div className="builder-actions">
            <Button onClick={close}>Cancel</Button>
            <Button variant="primary" type="submit">
              Apply changes
            </Button>
          </div>
        </form>
      </Dialog>
    );
  }
  return {
    open(section: Details, apply: (values: Details) => void) {
      root.render(<Editor section={section} apply={apply} />);
    },
    dirty: () => dirty,
    dispose() {
      builder.removeEventListener('assessment-builder:detach', close);
      queueMicrotask(() => root.unmount());
    },
  };
}
