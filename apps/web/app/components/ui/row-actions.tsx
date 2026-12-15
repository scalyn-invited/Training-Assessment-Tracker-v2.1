'use client';
import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import styles from './row-actions.module.css';

type Action = { label: string; href: string };

export function RowActions({ label, actions }: { label: string; actions: Action[] }) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  function position() {
    const panel = popup.current;
    const button = trigger.current;
    if (!panel || !button) return;
    const rect = button.getBoundingClientRect();
    if (
      rect.bottom <= 0 ||
      rect.top >= window.innerHeight ||
      rect.right <= 0 ||
      rect.left >= document.documentElement.clientWidth
    ) {
      panel.hidePopover();
      return;
    }
    const gutter = 8;
    const left = Math.min(
      rect.right - panel.offsetWidth,
      document.documentElement.clientWidth - panel.offsetWidth - gutter,
    );
    const top =
      rect.bottom + 4 + panel.offsetHeight <= window.innerHeight - gutter
        ? rect.bottom + 4
        : rect.top - panel.offsetHeight - 4;
    panel.style.left = Math.max(gutter, left) + 'px';
    panel.style.top = Math.max(gutter, top) + 'px';
  }

  useEffect(() => {
    if (!open) return;
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    return () => {
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
    };
  }, [open]);

  return (
    <div
      className={styles.actions}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
          popup.current?.hidePopover();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        className={styles.trigger}
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        popoverTarget={id}
      >
        <span aria-hidden="true" className={styles.icon} />
      </button>
      <div
        ref={popup}
        id={id}
        popover="auto"
        className={styles.popup}
        onToggle={(event) => {
          const opened = event.currentTarget.matches(':popover-open');
          if (opened) position();
          setOpen(opened);
        }}
      >
        {actions.map((action) => (
          <Link key={action.href} href={action.href} onClick={() => popup.current?.hidePopover()}>
            {action.label}
          </Link>
        ))}
      </div>
    </div>
  );
}
