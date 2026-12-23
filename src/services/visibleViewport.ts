import { readLayoutMode } from '../hooks/useLayoutMode';

/**
 * 보이는 높이(`visualViewport`) — **듣는 곳은 여기 하나**(v2.95.0 · 공통 화면 부품 0절 「키보드」).
 *
 * 아이폰 · 안드로이드는 키보드가 올라와도 화면 높이(`innerHeight` · `100dvh`)가 줄지 않고 **보이는 부분만** 준다 —
 * 그래서 아래에 붙은 창과 단추 줄이 키보드 뒤로 들어갔다. 폰에서 입력 칸을 누르는 동안 `:root` 에
 * `--keyboard-inset`(키보드가 가린 아래 높이) · `--keyboard-top`(위로 밀려 가려진 높이)과 `data-keyboard` 를 두고,
 * 폰 창 · 앱 틀 · 알림이 이 이름으로 비킨다(`index.css`). 누른 칸은 보이는 자리로 민다.
 */
/** 이보다 적게 줄면 키보드가 아니다(주소창 · 도구 막대) */
const KEYBOARD_MIN_PX = 120;
/** 누른 칸과 보이는 끝 사이 */
const FIELD_GAP_PX = 12;

const isField = (el: Element | null): el is HTMLElement =>
  el instanceof HTMLElement && (el.matches('textarea, [contenteditable="true"]') || (el instanceof HTMLInputElement && !/^(checkbox|radio|range|button|submit|file|color|hidden)$/.test(el.type)));

const listeners = new Set<() => void>();
/** 화면 크기 · 방향 · 보이는 높이가 바뀔 때 */
export function onVisibleResize(cb: () => void): () => void {
  listeners.add(cb);
  return () => void listeners.delete(cb);
}

/** 안전 영역 위 · 아래(px) — `--safe-*` 는 `env()` 라 JS 에서 바로 못 읽어 보이지 않는 칸 하나로 잰다 */
export function safeInsets(): { top: number; bottom: number } {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;padding-top:var(--safe-top);padding-bottom:var(--safe-bottom)';
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe);
  const r = { top: parseFloat(cs.paddingTop) || 0, bottom: parseFloat(cs.paddingBottom) || 0 };
  probe.remove();
  return r;
}

let open = false;

/** 누른 칸이 키보드나 창 아래 줄에 가리면 그 칸이 든 스크롤 상자를 민다 */
function reveal(): void {
  const el = document.activeElement;
  if (!open || !isField(el)) return;
  let box = el.parentElement;
  while (box && !(/auto|scroll/.test(getComputedStyle(box).overflowY) && box.scrollHeight > box.clientHeight)) box = box.parentElement;
  if (!box) return;
  const r = el.getBoundingClientRect();
  const b = box.getBoundingClientRect();
  const low = r.bottom + FIELD_GAP_PX - b.bottom;
  const high = r.top - FIELD_GAP_PX - b.top;
  if (low > 0) box.scrollTop += Math.min(low, Math.max(0, high));
  else if (high < 0) box.scrollTop += high;
}

function measure(): void {
  const vv = window.visualViewport;
  const root = document.documentElement;
  const lost = vv ? window.innerHeight - vv.height : 0;
  // 두 손가락으로 키운 화면은 키보드가 아니다. 한 번 올라오면 초점이 단추로 옮겨 가도 내려갈 때까지 그대로(누르는 중에 단추가 움직이지 않게)
  const up = vv != null && readLayoutMode() === 'phone' && Math.abs(vv.scale - 1) < 0.02 && lost > KEYBOARD_MIN_PX && (open || isField(document.activeElement));
  if (up) {
    const top = Math.max(0, vv.offsetTop);
    root.style.setProperty('--keyboard-top', `${Math.round(top)}px`);
    root.style.setProperty('--keyboard-inset', `${Math.round(Math.max(0, lost - top))}px`);
    root.dataset.keyboard = '';
  } else if (open) {
    root.style.removeProperty('--keyboard-top');
    root.style.removeProperty('--keyboard-inset');
    delete root.dataset.keyboard;
  }
  open = up;
  if (up) requestAnimationFrame(reveal);
}

/** 앱을 켤 때 한 번 */
export function watchVisibleViewport(): void {
  const onResize = () => {
    measure();
    for (const cb of [...listeners]) cb();
  };
  window.addEventListener('resize', onResize);
  window.visualViewport?.addEventListener('resize', onResize);
  window.visualViewport?.addEventListener('scroll', measure);
  // 키보드가 올라온 채 다른 칸으로 옮길 때 — 크기는 안 바뀐다
  document.addEventListener('focusin', () => measure());
}
