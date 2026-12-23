import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

/**
 * 끌어서 순서 바꾸기 — 앱의 모든 순서 바꾸기(관심 목록 관리 폴더 · 종목 · 계좌 모아보기 카드 · 목록)가 쓰는 **한 곳**
 * (공통 화면부품 6절 「끌어서 순서 바꾸기」 · 사용자 결정 2026-12-14 · 2026-12-15).
 *
 * 모양
 * - 끌기 아이콘 없이 줄 전체를 잡는다(잡는 손 포인터 — 부르는 쪽이 `cursor-grab`).
 * - **잡은 줄** = 떠서 포인터 · 손가락을 따라오는 사본(팝업 그림자 + 테두리 1px 강조색만 · 크기 · 기울기는 바꾸지 않음 — 흔들려 보임).
 * - **다른 줄** = 0.15초 동안 비켜 준다 · **놓을 자리** = 잡은 줄과 같은 크기의 빈 칸(바탕 = 카드 안 작은 칸 색 · 안쪽 테두리 1.5px 강조색 20% ·
 *   모서리는 줄과 같음 — `index.css` `[data-reorder-placeholder]`). 파란 선만 보이는 표시는 없다.
 * - **놓으면** 사본이 빈 칸으로 0.15초 내려앉고 순서가 바뀐다(`onMove`). 그 자리 그대로라 화면이 튀지 않는다.
 * - 움직임 줄이기(`prefers-reduced-motion`)면 움직임 0 — 바로 옮긴다.
 * - 손가락은 길게 눌러(0.3초) 잡는다 — 그냥 밀면 스크롤.
 *
 * 순서가 키보드(Alt + ↑↓) · ↑↓ 단추로 바뀔 때도 줄이 제자리로 0.15초 미끄러져 온다(FLIP — 순간이동하면 무엇이 어디로 갔는지 좇을 수 없다).
 *
 * ⚠️ 라이브러리를 쓰지 않는다(`@dnd-kit` 은 마지막 배포가 오래돼 「최근 1년 안에 배포」 조건을 넘지 못했다 — 2026-09-23 확인).
 * ⚠️ 끝난 순서 · 저장 방식은 부르는 쪽 그대로다 — 이 훅은 모양과 「어느 칸으로」 만 정한다.
 */
const DURATION_MS = 150;
const EASE = 'cubic-bezier(0.2, 0, 0, 1)';
/** 마우스 · 펜 — 이만큼 움직여야 끌기(짧은 클릭은 그대로 클릭) */
const MOUSE_SLOP = 4;
/** 손가락 — 이만큼 누르고 있으면 끌기 · 그 전에 이만큼 움직이면 스크롤 */
const TOUCH_HOLD_MS = 300;
const TOUCH_SLOP = 8;
/** 스크롤 상자 끝 이 거리 안이면 그쪽으로 스크롤 */
const EDGE = 32;

/** 잡은 줄 사본 · 빈 칸 · 끄는 동안 모양 — 클래스 이름은 Tailwind 가 이 파일에서 찾아 만든다 */
const GHOST_CLASS = 'shadow-float ring-1 ring-accent';

export interface DragReorderOptions {
  /** 지금 순서(열쇠 — 줄마다 하나) */
  ids: string[];
  /** 끌 수 있는가(정렬이 「직접」 이 아니거나 저장 중이면 false) */
  enabled?: boolean;
  /** 놓았을 때 — 그 열쇠가 새 목록의 `to` 번째(0부터)로 */
  onMove: (id: string, to: number) => void;
  /**
   * 목록 밖의 받는 곳(`data-drop-target="<열쇠>"` — 관심 목록 관리의 폴더 줄)에 놓았을 때. 없으면 목록 밖은 보지 않는다.
   * 받는 곳 위에서는 다른 줄이 제자리로 돌아간다(그 목록 안 순서는 바뀌지 않음).
   */
  onDropTarget?: (id: string, target: string) => void;
}

interface Drag {
  id: string;
  from: number;
  pointerId: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  /** 끌기 전(손가락 누르는 중 · 마우스 움직이기 전) */
  started: boolean;
  touch: boolean;
  holdTimer?: number;
  order: string[];
  homes: DOMRect[];
  scroller: HTMLElement | null;
  scrollTop0: number;
  scrollLeft0: number;
  target: number;
  over: string | null;
  ghost?: HTMLElement;
  ghostRect?: DOMRect;
}

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const cs = getComputedStyle(p);
    if (/(auto|scroll)/.test(cs.overflowY + cs.overflowX) && (p.scrollHeight > p.clientHeight || p.scrollWidth > p.clientWidth)) return p;
  }
  return null;
}

/** 잡은 줄의 사본 — 표 줄(`tr`)은 칸 폭을 그대로 옮긴 작은 표로 감싼다 */
function makeGhost(node: HTMLElement, rect: DOMRect): HTMLElement {
  const cs = getComputedStyle(node);
  const clone = node.cloneNode(true) as HTMLElement;
  clone.removeAttribute('data-reorder-placeholder');
  clone.removeAttribute('id');
  clone.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id'));
  clone.style.transform = '';
  clone.style.transition = '';
  let body: HTMLElement = clone;
  if (node.tagName === 'TR') {
    const table = document.createElement('table');
    table.style.borderCollapse = 'collapse';
    table.style.width = `${rect.width}px`;
    // 칸 폭을 원래 줄 그대로 고정한다(내용 폭으로 다시 나누면 글이 겹친다)
    table.style.tableLayout = 'fixed';
    const colgroup = document.createElement('colgroup');
    [...node.children].forEach((td) => {
      const col = document.createElement('col');
      col.style.width = `${(td as HTMLElement).getBoundingClientRect().width}px`;
      colgroup.appendChild(col);
    });
    table.appendChild(colgroup);
    const tbody = document.createElement('tbody');
    tbody.appendChild(clone);
    table.appendChild(tbody);
    body = table;
  } else {
    clone.style.margin = '0';
    clone.style.width = `${rect.width}px`;
    clone.style.height = `${rect.height}px`;
  }
  const ghost = document.createElement('div');
  ghost.setAttribute('data-reorder-ghost', '');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.className = GHOST_CLASS;
  // 줄 바탕이 반투명(마우스를 올린 옅은 바탕)이거나 없으면 판 색 위에 겹친다 — 사본 아래 줄이 비치지 않게
  const bg = cs.backgroundColor;
  const background = bg === 'transparent' || /rgba\(.*,\s*0\)$/.test(bg) ? 'var(--color-bg-secondary)' : `linear-gradient(${bg}, ${bg}), var(--color-bg-secondary)`;
  Object.assign(ghost.style, {
    position: 'fixed',
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    margin: '0',
    zIndex: '1000',
    pointerEvents: 'none',
    overflow: 'hidden',
    borderRadius: node.tagName === 'TR' ? '6px' : cs.borderRadius,
    background,
    color: cs.color,
    font: cs.font,
    letterSpacing: cs.letterSpacing,
    willChange: 'transform',
    // 표 칸을 폭에 따라 보이고 숨기는 규칙(`@container`)이 사본에서도 같은 폭으로 풀리게
    containerType: 'inline-size',
  } satisfies Partial<CSSStyleDeclaration>);
  ghost.appendChild(body);
  document.body.appendChild(ghost);
  return ghost;
}

export function useDragReorder({ ids, enabled = true, onMove, onDropTarget }: DragReorderOptions) {
  const nodes = useRef(new Map<string, HTMLElement>());
  const before = useRef(new Map<string, DOMRect>());
  const drag = useRef<Drag | null>(null);
  /** 놓아서 순서를 바꾼 직후 — 다음 그리기에서 비켜 준 자리를 지우고(이미 그 자리) FLIP 은 건너뛴다 */
  const committed = useRef(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [overTarget, setOverTarget] = useState<string | null>(null);
  const latest = useRef({ ids, onMove, onDropTarget, enabled });
  latest.current = { ids, onMove, onDropTarget, enabled };
  const key = ids.join('\u0000');

  /** 줄마다 비켜 준 자리 · 끄는 동안 표시를 지운다 */
  const clearShift = useCallback((animate: boolean) => {
    nodes.current.forEach((el) => {
      el.style.transition = animate && !reducedMotion() ? `transform ${DURATION_MS}ms ${EASE}` : '';
      el.style.transform = '';
      el.removeAttribute('data-reorder-placeholder');
    });
    if (!animate)
      nodes.current.forEach((el) => {
        el.style.transition = '';
      });
  }, []);

  const finish = useCallback(() => {
    const d = drag.current;
    if (d?.holdTimer) window.clearTimeout(d.holdTimer);
    d?.ghost?.remove();
    drag.current = null;
    document.documentElement.removeAttribute('data-reorder-dragging');
    setDraggingId(null);
    setOverTarget(null);
  }, []);

  /** 지금 스크롤을 반영한 각 칸의 제자리(화면 좌표) */
  const homeAt = (d: Drag, i: number) => {
    const r = d.homes[i];
    const dy = d.scroller ? d.scroller.scrollTop - d.scrollTop0 : 0;
    const dx = d.scroller ? d.scroller.scrollLeft - d.scrollLeft0 : 0;
    return new DOMRect(r.left - dx, r.top - dy, r.width, r.height);
  };

  /** 새 순서대로 줄을 비켜 놓는다 — 잡은 줄(빈 칸)은 놓을 자리로 */
  const layout = (d: Drag) => {
    const order = d.order.filter((x) => x !== d.id);
    order.splice(d.target, 0, d.id);
    const motion = reducedMotion() ? '' : `transform ${DURATION_MS}ms ${EASE}`;
    order.forEach((id, slot) => {
      const el = nodes.current.get(id);
      const home = d.order.indexOf(id);
      if (!el || home < 0) return;
      const a = d.homes[home];
      const b = d.homes[slot];
      el.style.transition = motion;
      el.style.transform = slot === home ? '' : `translate(${b.left - a.left}px, ${b.top - a.top}px)`;
    });
  };

  const nearest = (d: Drag, x: number, y: number) => {
    let best = d.from;
    let bestDist = Infinity;
    d.homes.forEach((_, i) => {
      const r = homeAt(d, i);
      const cx = Math.max(r.left, Math.min(x, r.right));
      const cy = Math.max(r.top, Math.min(y, r.bottom));
      const dist = (cx - x) ** 2 + (cy - y) ** 2 * 4 + Math.abs(r.top + r.height / 2 - y) * 0.01;
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    });
    return best;
  };

  const start = (d: Drag) => {
    const node = nodes.current.get(d.id);
    if (!node) return;
    d.started = true;
    d.order = latest.current.ids.slice();
    d.from = d.order.indexOf(d.id);
    d.target = d.from;
    d.homes = d.order.map((id) => nodes.current.get(id)?.getBoundingClientRect() ?? new DOMRect());
    d.scroller = scrollParent(node);
    d.scrollTop0 = d.scroller?.scrollTop ?? 0;
    d.scrollLeft0 = d.scroller?.scrollLeft ?? 0;
    const rect = node.getBoundingClientRect();
    d.ghostRect = rect;
    d.ghost = makeGhost(node, rect);
    node.setAttribute('data-reorder-placeholder', '');
    window.getSelection()?.removeAllRanges();
    document.documentElement.setAttribute('data-reorder-dragging', '');
    setDraggingId(d.id);
    moveGhost(d);
  };

  const moveGhost = (d: Drag) => {
    if (d.ghost) d.ghost.style.transform = `translate(${d.x - d.startX}px, ${d.y - d.startY}px)`;
  };

  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointerId) return;
    d.x = e.clientX;
    d.y = e.clientY;
    const moved = Math.hypot(d.x - d.startX, d.y - d.startY);
    if (!d.started) {
      if (d.touch) {
        // 길게 누르기 전에 움직이면 스크롤 — 끌기를 그만둔다
        if (moved > TOUCH_SLOP) cleanup();
        return;
      }
      if (moved < MOUSE_SLOP) return;
      start(d);
    }
    e.preventDefault();
    moveGhost(d);
    // 스크롤 상자 끝 — 그쪽으로 조금씩
    if (d.scroller) {
      const r = d.scroller.getBoundingClientRect();
      // 옆으로 미는 칩 줄(`ui/ScrollRow`)은 왼쪽 · 오른쪽 끝에서 옆으로
      if (d.scroller.hasAttribute('data-scroll-row-inner')) {
        if (d.x < r.left + EDGE) d.scroller.scrollLeft -= 8;
        else if (d.x > r.right - EDGE) d.scroller.scrollLeft += 8;
      } else if (d.y < r.top + EDGE) d.scroller.scrollTop -= 8;
      else if (d.y > r.bottom - EDGE) d.scroller.scrollTop += 8;
    }
    let over: string | null = null;
    if (latest.current.onDropTarget) {
      const hit = document.elementFromPoint(d.x, d.y)?.closest<HTMLElement>('[data-drop-target]');
      if (hit && ![...nodes.current.values()].some((n) => n.contains(hit))) over = hit.dataset.dropTarget ?? null;
    }
    if (over !== d.over) {
      d.over = over;
      setOverTarget(over);
    }
    const target = over != null ? d.from : nearest(d, d.x, d.y);
    if (target !== d.target) {
      d.target = target;
      layout(d);
    }
  };

  /** 다음 클릭 하나를 막는다 — 끌기를 놓은 자리의 클릭이 줄 열기 · 체크로 번지지 않게 */
  const swallowClick = () => {
    const stop = (ev: MouseEvent) => {
      ev.stopPropagation();
      ev.preventDefault();
    };
    window.addEventListener('click', stop, { capture: true, once: true });
    window.setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 0);
  };

  const onPointerUp = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointerId) return;
    removeListeners();
    if (!d.started) {
      finish();
      return;
    }
    swallowClick();
    const { onMove: move, onDropTarget: dropTo } = latest.current;
    if (d.over != null && dropTo) {
      const { id, over } = d;
      clearShift(false);
      finish();
      dropTo(id, over);
      return;
    }
    const slot = homeAt(d, d.target);
    const land = () => {
      const { id, target, from } = d;
      if (target === from) {
        clearShift(false);
        finish();
        return;
      }
      committed.current = true;
      move(id, target);
      // 받는 쪽이 순서를 바꾸지 않았으면(거절) 다음 틀에서 제자리로 되돌린다
      window.requestAnimationFrame(() =>
        window.requestAnimationFrame(() => {
          if (!committed.current) return;
          committed.current = false;
          clearShift(true);
          finish();
        }),
      );
    };
    if (d.ghost && d.ghostRect && !reducedMotion()) {
      d.ghost.style.transition = `transform ${DURATION_MS}ms ${EASE}`;
      d.ghost.style.transform = `translate(${slot.left - d.ghostRect.left}px, ${slot.top - d.ghostRect.top}px)`;
      window.setTimeout(land, DURATION_MS);
    } else land();
  };

  const onCancel = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointerId) return;
    cleanup();
  };

  const onTouchMove = (e: TouchEvent) => {
    if (drag.current?.started) e.preventDefault();
  };
  const onContextMenu = (e: Event) => {
    if (drag.current) e.preventDefault();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && drag.current) {
      e.stopPropagation();
      cleanup();
    }
  };

  const listeners = useRef<{ add: () => void; remove: () => void } | null>(null);
  listeners.current = {
    add: () => {
      window.addEventListener('pointermove', onPointerMove, { passive: false });
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onCancel);
      window.addEventListener('touchmove', onTouchMove, { passive: false });
      window.addEventListener('contextmenu', onContextMenu);
      window.addEventListener('keydown', onKey, true);
    },
    remove: () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('keydown', onKey, true);
    },
  };
  const removeListeners = () => listeners.current?.remove();
  const cleanup = () => {
    removeListeners();
    clearShift(true);
    finish();
  };

  // 화면을 떠나면(창 닫힘 등) 끄던 것을 정리한다
  useEffect(
    () => () => {
      listeners.current?.remove();
      drag.current?.ghost?.remove();
      document.documentElement.removeAttribute('data-reorder-dragging');
    },
    [],
  );

  const onPointerDown = (id: string) => (e: ReactPointerEvent<HTMLElement>) => {
    if (!latest.current.enabled || drag.current || e.button !== 0 || latest.current.ids.length < 2) return;
    if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable="true"], [data-no-drag]')) return;
    const touch = e.pointerType === 'touch';
    const d: Drag = {
      id,
      from: -1,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      started: false,
      touch,
      order: [],
      homes: [],
      scroller: null,
      scrollTop0: 0,
      scrollLeft0: 0,
      target: -1,
      over: null,
    };
    drag.current = d;
    if (touch)
      d.holdTimer = window.setTimeout(() => {
        if (drag.current === d && !d.started) start(d);
      }, TOUCH_HOLD_MS);
    listeners.current?.add();
  };

  /** 줄마다 펼친다 — `<li {...reorder.item(id)}>` */
  const item = useCallback(
    (id: string) => ({
      ref: (el: HTMLElement | null) => {
        if (el) nodes.current.set(id, el);
        else nodes.current.delete(id);
      },
      'data-reorder-item': id,
      onPointerDown: onPointerDown(id),
    }),
    // onPointerDown 은 ref(latest · drag)만 읽는다 — 줄마다 새 함수를 만들 이유가 없다
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // 순서가 바뀐 뒤: 놓아서 바뀐 것이면 비켜 준 자리를 지우기만(이미 그 자리) · 키 · ↑↓ 로 바뀐 것이면 FLIP 으로 미끄러지게
  useLayoutEffect(() => {
    if (committed.current) {
      committed.current = false;
      clearShift(false);
      finish();
    } else if (!drag.current?.started && !reducedMotion()) {
      nodes.current.forEach((el, id) => {
        const was = before.current.get(id);
        if (!was) return;
        const now = el.getBoundingClientRect();
        const dx = was.left - now.left;
        const dy = was.top - now.top;
        if (!dx && !dy) return;
        el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }], { duration: DURATION_MS, easing: EASE });
      });
    }
    const now = new Map<string, DOMRect>();
    nodes.current.forEach((el, id) => now.set(id, el.getBoundingClientRect()));
    before.current = now;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return { item, draggingId, overTarget };
}
