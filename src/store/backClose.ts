import { useEffect, useRef } from 'react';

/**
 * 「뒤로」 = 맨 위 창 닫기(v2.95.0 · 공통 화면 부품 0절) — **브라우저 기록을 쓰는 곳은 여기 하나**(화면 이동은 `useHashRoute` 가 `navigate` 로).
 *
 * - 창 · 판 · 서랍 · 펼침(`useBackClose`)이 열리면 같은 주소로 기록 한 칸을 쌓는다. 그 칸의 깊이(`history.state.asLayer`)가 열린 수와 같게 늘 맞춘다.
 * - 「뒤로」 로 깊이가 열린 수보다 작아지면 맨 위 창의 닫기를 부른다 — 화면은 옮기지 않는다. 저장 중이거나 확인 창이 떠서 닫히지 않으면 칸을 다시 쌓는다.
 * - [닫기] · 바깥 누름 · Esc 로 닫히면 쌓은 칸만큼 되돌아가 남기지 않는다. 앞으로 가기 · 새로고침으로 창 없는 칸에 서도 되돌아간다.
 * - 창이 열린 채 화면을 옮기면 창의 칸을 새 화면 주소로 바꾼다(그 아래 남은 창 칸은 뒤로 와서 설 때 건너뛴다).
 * - 맞추기는 한 박자 미룬다 — 창을 바꿔 열 때 · 개발 모드의 두 번 붙이기에서 기록이 흔들리지 않게.
 * ⚠️ 크롬은 사용자가 누르지 않고 쌓은 칸을 「뒤로」 에서 건너뛸 수 있다(뒤로를 눌러 확인 창이 뜬 뒤 아무것도 누르지 않고 다시 뒤로 — 브라우저 규칙).
 */
interface Layer {
  close: () => void;
}
const layers: Layer[] = [];
/** 되돌아가는 중 — 도착할 때까지 화면 이동을 줄 세운다 */
let moving = false;
let arriveTimer = 0;
let syncTimer = 0;
const waiting: { url: string; replace: boolean }[] = [];
let knownHash = typeof location === 'undefined' ? '' : location.hash;

const depth = (): number => Number((history.state as { asLayer?: number } | null)?.asLayer) || 0;

function write(url: string, replace: boolean): void {
  if (replace) history.replaceState(null, '', url);
  else history.pushState(null, '', url);
  knownHash = location.hash;
}

function arrive(): void {
  clearTimeout(arriveTimer);
  moving = false;
  for (const w of waiting.splice(0)) write(w.url, w.replace);
  schedule();
}

function goBackBy(steps: number): void {
  moving = true;
  // 도착 알림이 오지 않으면(브라우저가 막음) 이 칸을 보통 칸으로 바꾸고 이어 간다
  arriveTimer = window.setTimeout(() => {
    history.replaceState(null, '', location.href);
    arrive();
  }, 1000);
  history.go(-steps);
}

function schedule(): void {
  if (syncTimer) return;
  syncTimer = window.setTimeout(() => {
    syncTimer = 0;
    if (moving) return;
    const have = depth();
    if (have > layers.length) return goBackBy(have - layers.length);
    for (let n = have + 1; n <= layers.length; n++) history.pushState({ asLayer: n }, '', location.href);
  }, 0);
}

function onPop(e: PopStateEvent): void {
  if (moving) {
    e.stopImmediatePropagation();
    arrive();
    return;
  }
  const same = location.hash === knownHash;
  knownHash = location.hash;
  if (same && depth() < layers.length) {
    e.stopImmediatePropagation(); // 화면 이동이 아니다
    layers[layers.length - 1].close();
  }
  schedule();
}

// 화면 이동(`useHashRoute`)보다 먼저 듣는다 — 이 파일은 불러올 때 바로 단다
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', onPop);
  schedule(); // 창이 열린 채 새로고침한 칸
}

/** 지금 화면 주소(해시) — 옮기는 중이면 옮겨 갈 주소 */
export function currentAddress(): string {
  return waiting.length ? waiting[waiting.length - 1].url : location.hash;
}

/** 화면 주소 쓰기 — `replace` 면 지금 화면의 칸을 바꾸고, 아니면 한 칸 쌓는다. 열린 창의 칸은 남기지 않는다 */
export function navigate(url: string, replace: boolean): void {
  const have = depth();
  if (moving) waiting.push({ url, replace });
  else if (!have) write(url, replace);
  else if (!replace) write(url, true); // 맨 위 창의 칸이 새 화면의 칸이 된다
  else {
    waiting.push({ url, replace });
    goBackBy(have);
  }
  schedule();
}

/** 열려 있는 동안 「뒤로」 가 `close` 를 부른다 — null 이면 닫혀 있음. 닫지 못하는 창(저장 중 · 꼭 골라야 함)은 아무것도 안 하는 함수를 준다 */
export function useBackClose(close: (() => void) | null): void {
  const ref = useRef(close);
  ref.current = close;
  const active = close != null;
  useEffect(() => {
    if (!active) return;
    const layer: Layer = { close: () => ref.current?.() };
    layers.push(layer);
    schedule();
    return () => {
      layers.splice(layers.indexOf(layer), 1);
      schedule();
    };
  }, [active]);
}
