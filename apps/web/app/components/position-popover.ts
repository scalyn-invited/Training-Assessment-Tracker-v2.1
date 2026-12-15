export function positionPopover(trigger: HTMLElement, panel: HTMLElement) {
  if (!trigger.getClientRects().length) {
    panel.hidePopover();
    return;
  }
  const rect = trigger.getBoundingClientRect();
  const viewport = window.visualViewport;
  const left = viewport?.offsetLeft ?? 0,
    top = viewport?.offsetTop ?? 0;
  const width = viewport?.width ?? window.innerWidth,
    height = viewport?.height ?? window.innerHeight;
  const gap = 8;
  const panelWidth = Math.min(Math.max(rect.width, 224), width - gap * 2);
  const above = Math.max(0, rect.top - top - gap * 2);
  const below = Math.max(0, top + height - rect.bottom - gap * 2);
  const useAbove = above > below;
  panel.style.width = `${panelWidth}px`;
  panel.style.maxHeight = `${useAbove ? above : below}px`;
  panel.style.left = `${Math.max(left + gap, Math.min(rect.left, left + width - panelWidth - gap))}px`;
  const panelHeight = panel.getBoundingClientRect().height;
  panel.style.top = `${Math.max(top + gap, Math.min(useAbove ? rect.top - gap - panelHeight : rect.bottom + gap, top + height - panelHeight - gap))}px`;
}
