'use client';
import { useEffect, useRef, useState } from 'react';

// Debounce only edits. Enter and Clear apply immediately; navigation cancels drafts.
export function useDirectorySearch(
  applied: string,
  navigationKey: string,
  apply: (value: string) => void,
  queryKey = 'search',
) {
  const [draft, setDraft] = useState(applied);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editLocation = useRef('');
  const latestApply = useRef(apply);
  latestApply.current = apply;
  function cancel() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }
  useEffect(() => {
    // A URL render may finish after the user starts typing on the new page.
    // Keep that new edit, but cancel edits started before the navigation.
    if (timer.current && editLocation.current === window.location.search) return;
    cancel();
    setDraft((new URLSearchParams(window.location.search).get(queryKey) ?? '').slice(0, 120));
  }, [applied, navigationKey, queryKey]);
  useEffect(() => cancel, []);
  useEffect(() => {
    const restore = () => {
      cancel();
      setDraft((new URLSearchParams(window.location.search).get(queryKey) ?? '').slice(0, 120));
    };
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, [queryKey]);
  function submit(value = draft) {
    cancel();
    setDraft(value);
    const current = (new URLSearchParams(window.location.search).get(queryKey) ?? '').slice(0, 120);
    if (value !== current) latestApply.current(value);
  }
  function change(value: string) {
    cancel();
    setDraft(value);
    editLocation.current = window.location.search;
    const current = (new URLSearchParams(window.location.search).get(queryKey) ?? '').slice(0, 120);
    if (value !== current) timer.current = setTimeout(() => submit(value), 300);
  }
  return { draft, change, submit, clear: () => submit('') };
}
