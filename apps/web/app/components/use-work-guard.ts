'use client';
import { useEffect, useRef } from 'react';
import { registerWorkGuard, type WorkState } from './work-guard';
export function useWorkGuard(state: WorkState, confirmLeave?: () => Promise<boolean>) {
  const current = useRef(state);
  current.current = state;
  const confirmation = useRef(confirmLeave);
  confirmation.current = confirmLeave;
  const custom = Boolean(confirmLeave);
  useEffect(
    () =>
      registerWorkGuard(() => current.current, custom ? () => confirmation.current!() : undefined),
    [custom],
  );
}
