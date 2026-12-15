// Page-memory only: never persist private drafts in browser storage.
export type WorkState = { dirty: boolean; pending?: boolean; uncertain?: boolean };
type Source = () => WorkState;
type WorkQuery = WorkState & { confirmLeave?: () => Promise<boolean> };
const queryEvent = 'tat:query-work';
export function workState(): WorkQuery {
  const state: WorkQuery = { dirty: false, pending: false, uncertain: false };
  window.dispatchEvent(new CustomEvent(queryEvent, { detail: state }));
  return state;
}
export function registerWorkGuard(source: Source, confirmLeave?: () => Promise<boolean>) {
  let leaving = false;
  let active = true;
  let asking = false;
  const committed = () => {
    leaving = true;
  };
  const restored = () => {
    leaving = false;
  };
  let reset: ReturnType<typeof setTimeout> | undefined;
  const permitNavigation = () => {
    window.dispatchEvent(new Event('tat:leave-committed'));
    reset = setTimeout(() => window.dispatchEvent(new Event('tat:leave-reset')), 1000);
  };
  const ask = (proceed: () => void) => {
    if (asking) return;
    asking = true;
    void requestWorkLeave().then((allowed) => {
      asking = false;
      if (active && allowed) {
        permitNavigation();
        proceed();
      }
    });
  };
  const link = (event: MouseEvent) => {
    const anchor = (event.target as Element).closest?.('a');
    if (
      leaving ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey ||
      !anchor ||
      anchor.target === '_blank' ||
      anchor.hasAttribute('download') ||
      anchor.pathname.startsWith('/api/') ||
      anchor.getAttribute('href')?.startsWith('#')
    )
      return;
    if (confirmLeave) {
      const state = workState();
      if (!state.dirty && !state.pending && !state.uncertain) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      ask(() => {
        if (anchor.isConnected) anchor.click();
      });
    } else if (!confirmWorkLeave()) {
      event.preventDefault();
      event.stopImmediatePropagation();
    } else permitNavigation();
  };
  // Cancel history traversal before Next receives popstate and unmounts the editor.
  const navigation = (
    window as Window & {
      navigation?: EventTarget & { traverseTo: (key: string) => unknown };
    }
  ).navigation;
  const navigate = (event: Event) => {
    const next = event as Event & {
      navigationType: string;
      destination: { sameDocument: boolean; key: string };
    };
    if (
      leaving ||
      event.defaultPrevented ||
      !event.cancelable ||
      next.navigationType !== 'traverse' ||
      (history.state?.assessmentPreview && history.state.previewOriginKey === next.destination.key) ||
      !next.destination.sameDocument
    )
      return;
    if (confirmLeave) {
      const state = workState();
      if (!state.dirty && !state.pending && !state.uncertain) return;
      event.preventDefault();
      ask(() => navigation?.traverseTo(next.destination.key));
    } else if (!confirmWorkLeave()) event.preventDefault();
    else permitNavigation();
  };
  const query = (event: Event) => {
    const target = (event as CustomEvent<WorkQuery>).detail;
    const value = source();
    target.dirty ||= value.dirty;
    target.pending ||= value.pending;
    target.uncertain ||= value.uncertain;
    if (value.dirty && confirmLeave) target.confirmLeave ??= confirmLeave;
  };
  const unload = (event: BeforeUnloadEvent) => {
    const value = source();
    if (!leaving && (value.dirty || value.pending || value.uncertain)) {
      event.preventDefault();
      event.returnValue = '';
    }
  };
  window.addEventListener(queryEvent, query);
  window.addEventListener('tat:leave-committed', committed);
  window.addEventListener('pageshow', restored);
  window.addEventListener('tat:leave-reset', restored);
  document.addEventListener('click', link, true);
  navigation?.addEventListener('navigate', navigate);
  window.addEventListener('beforeunload', unload);
  return () => {
    active = false;
    window.removeEventListener(queryEvent, query);
    window.removeEventListener('tat:leave-committed', committed);
    window.removeEventListener('pageshow', restored);
    window.removeEventListener('tat:leave-reset', restored);
    document.removeEventListener('click', link, true);
    navigation?.removeEventListener('navigate', navigate);
    clearTimeout(reset);
    window.removeEventListener('beforeunload', unload);
  };
}
// Opt-in named dialog; existing editors retain their synchronous native confirmation.
export async function requestWorkLeave() {
  const state = workState();
  if (state.pending || state.uncertain || !state.confirmLeave) return confirmWorkLeave();
  return !state.dirty || state.confirmLeave();
}
export function confirmWorkLeave() {
  const state = workState();
  if (state.pending || state.uncertain) {
    window.alert(
      'An operation is pending or its outcome is unknown. Resolve its status before leaving or changing context.',
    );
    return false;
  }
  return (
    !state.dirty ||
    window.confirm('You have unsaved changes. Leave and discard these changes? Cancel to stay.')
  );
}
export function leaveAfterConfirmedMutation(url: string) {
  window.dispatchEvent(new Event('tat:leave-committed'));
  window.location.assign(url);
}
