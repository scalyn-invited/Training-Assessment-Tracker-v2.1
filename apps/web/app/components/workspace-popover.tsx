'use client';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { positionPopover } from './position-popover';
import styles from '../platform/overview.module.css';

/** Non-modal navigation: native links keep their normal Tab and guarded-click behaviour. */
export function WorkspacePopover({
  label,
  triggerContent,
  children,
}: {
  label: string;
  triggerContent: ReactNode;
  children: ReactNode;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const pointerOpened = useRef(false);
  const id = useId();
  const [open, setOpen] = useState(false);
  function position() {
    if (!panel.current || !trigger.current) return;
    positionPopover(trigger.current, panel.current);
  }
  function close() {
    panel.current?.hidePopover();
    trigger.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    if (!open) return;
    const viewport = window.visualViewport;
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    viewport?.addEventListener('resize', position);
    viewport?.addEventListener('scroll', position);
    return () => {
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
      viewport?.removeEventListener('resize', position);
      viewport?.removeEventListener('scroll', position);
    };
  }, [open]);
  return (
    <div className={styles.workspace}>
      <button
        type="button"
        ref={trigger}
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        onPointerDown={() => {
          pointerOpened.current = Boolean(panel.current?.matches(':popover-open'));
        }}
        onClick={(event) => {
          const wasOpen =
            event.detail > 0 ? pointerOpened.current : panel.current?.matches(':popover-open');
          if (wasOpen) close();
          else {
            panel.current?.showPopover();
            position();
            panel.current?.querySelector<HTMLAnchorElement>('a')?.focus({ preventScroll: true });
          }
        }}
      >
        {triggerContent}
      </button>
      <nav
        ref={panel}
        id={id}
        popover="auto"
        className={styles.workspaceMenu}
        aria-label="Choose workspace"
        onToggle={(event) => {
          setOpen(event.newState === 'open');
          const focused = document.activeElement as HTMLElement | null;
          if (
            event.newState === 'closed' &&
            (!focused ||
              focused === document.body ||
              (focused.tabIndex < 0 &&
                !focused.isContentEditable &&
                !focused.matches('input,textarea,select,button,a[href]')))
          )
            trigger.current?.focus({ preventScroll: true });
        }}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) panel.current?.hidePopover();
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            close();
          }
        }}
      >
        {children}
      </nav>
    </div>
  );
}
