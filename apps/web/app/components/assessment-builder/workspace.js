import { positionPopover } from '../position-popover';

// Material Symbols geometry, using the workspace's inline SVG convention.
const paths = {
  expand: 'M7 10l5 5 5-5',
  right: 'M10 7l5 5-5 5',
  collapse: 'M7 14l5-5 5 5',
  unfold: 'M8 8l4-4 4 4M8 16l4 4 4-4',
  fold: 'M8 4l4 4 4-4M8 20l4-4 4 4',
  more: 'M5 12h.2M12 12h.2M19 12h.2',
  drag: 'M9 6h.1M15 6h.1M9 12h.1M15 12h.1M9 18h.1M15 18h.1',
  add: 'M5 12h14M12 5v14',
  list: 'M3 7l2 2 4-4M12 7h9M3 16l2 2 4-4M12 16h9',
  up: 'M12 20V4M5 11l7-7 7 7',
  down: 'M12 4v16M5 13l7 7 7-7',
  delete: 'M4 6h16M9 3h6M6 6l1 15h10l1-15M10 10v7M14 10v7',
  copy: 'M8 3h12v14H8zM4 7v14h12',
  edit: 'M4 16L16 4l4 4L8 20H4zM13 7l4 4',
  move: 'M3 6h7l2 2h9v12H3zM8 14h8m-3-3 3 3-3 3',
  preview: 'M2 12Q12 -2 22 12Q12 26 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
};
export function icon(name) {
  const ns = 'http://www.w3.org/2000/svg',
    svg = document.createElementNS(ns, 'svg'),
    path = document.createElementNS(ns, 'path');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('width', '20');
  svg.setAttribute('height', '20');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', ['more', 'drag'].includes(name) ? '3.5' : '2');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  path.setAttribute('d', paths[name]);
  svg.append(path);
  return svg;
}

export function workspaceControls(root, signal, el, button) {
  const tip = el('div', null, { hidden: '', role: 'tooltip', class: 'workspace-tip' });
  root.append(tip);
  const hide = () => {
    tip.hidden = true;
  };
  function hint(node, label) {
    node.dataset.tip = label;
    function show() {
      if (
        !node.isConnected ||
        node.disabled ||
        (node.getAttribute('aria-expanded') === 'true' && node.popoverTargetElement)
      )
        return;
      tip.textContent = node.dataset.tip;
      tip.hidden = false;
      const box = node.getBoundingClientRect();
      tip.style.left =
        Math.max(
          4,
          Math.min(innerWidth - tip.offsetWidth - 4, box.left + (box.width - tip.offsetWidth) / 2),
        ) + 'px';
      tip.style.top =
        (box.top > tip.offsetHeight + 8 ? box.top - tip.offsetHeight - 4 : box.bottom + 4) + 'px';
    }
    node.onmouseenter = show;
    node.onfocus = () => {
      if (node.matches(':focus-visible')) show();
    };
    node.onmouseleave = node.onblur = hide;
    node.addEventListener('click', hide, { capture: true });
    return node;
  }
  function utility(name, label, action, attrs = {}) {
    const node = button('', action, { 'aria-label': label, class: 'workspace-icon', ...attrs });
    node.append(icon(name));
    return hint(node, label);
  }
  function menu(trigger, entries) {
    const panel = el('div', null, {
      popover: 'auto',
      class: 'outline-menu',
      role: 'group',
      'aria-label': trigger.getAttribute('aria-label') || trigger.textContent,
    });
    trigger.popoverTargetElement = panel;
    trigger.setAttribute('aria-expanded', 'false');
    function close() {
      panel.hidePopover();
      trigger.focus({ preventScroll: true });
      hide();
    }
    function populate(items) {
      panel.replaceChildren(
        ...items.map(([text, action, disabled, symbol, children]) => {
          const item = button(text, () => {
            if (children) {
              populate(children());
              return;
            }
            close();
            action();
          });
          if (symbol) item.prepend(icon(symbol));
          if (symbol === 'delete') item.dataset.destructive = '';
          item.disabled = Boolean(disabled);
          return item;
        }),
      );
      positionPopover(trigger, panel);
      panel.querySelector('button:enabled')?.focus({ preventScroll: true });
    }
    trigger.onclick = (event) => {
      event.preventDefault();
      if (panel.matches(':popover-open')) return close();
      panel.showPopover({ source: trigger });
      trigger.setAttribute('aria-expanded', 'true');
      populate(entries);
    };
    panel.onbeforetoggle = (event) => {
      if (event.newState === 'closed') trigger.setAttribute('aria-expanded', 'false');
    };
    panel.onkeydown = (event) => {
      const items = [...panel.querySelectorAll('button:enabled')],
        i = items.indexOf(document.activeElement);
      const next = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 }[event.key];
      if (event.key === 'Escape' || event.key === 'Tab') close();
      else if (next !== undefined) items[(next + items.length) % items.length].focus();
      else return;
      if (event.key !== 'Tab') event.preventDefault();
      event.stopPropagation();
    };
    return panel;
  }
  function reposition(event) {
    hide();
    const panel = root.querySelector('.outline-menu:popover-open');
    if (!panel || panel.contains(event.target)) return;
    const trigger = panel.previousElementSibling;
    const rect = trigger.getBoundingClientRect(),
      nav = trigger.closest('nav')?.getBoundingClientRect();
    if (
      rect.bottom < Math.max(nav?.top || 0, 0) ||
      rect.top > Math.min(nav?.bottom || innerHeight, innerHeight)
    )
      panel.hidePopover();
    else positionPopover(trigger, panel);
  }
  document.addEventListener('scroll', reposition, { capture: true, signal });
  window.addEventListener('resize', () => reposition({ target: document }), { signal });
  root.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape') hide();
    },
    { signal },
  );
  return { hint, utility, menu, hide };
}
