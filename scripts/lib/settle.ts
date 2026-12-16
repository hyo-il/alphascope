/// <reference lib="dom" />
/**
 * 「될 때까지 기다리기」(v2.93.3) — 고정 기다림(`page.waitForTimeout(ms)`) 대신 화면이 가라앉으면 바로 넘어간다.
 *
 * 가라앉음 = 아래 셋이 `quietMs`(기본 300ms) 동안 이어짐:
 *   ① 페이지가 낸 요청 중 끝나지 않은 것 0(`page.route` 가짜 응답 포함 — Playwright 요청 이벤트로 셈)
 *   ② 화면(DOM) 바뀜 0(MutationObserver — 글 · 속성 · 요소)
 *   ③ 끝이 있는 움직임(CSS transition · animation · Web Animations — 무한 반복 빼고) 0
 * - 길어도 `capMs`(옛 고정 기다림 값)에서 멈춘다 — 옛 시험보다 늦지 않다. 실패로 끝내지 않는다(그 뒤 검사 줄이 본다).
 * - 시간이 꼭 필요한 곳(두 번 누르기 간격 · 늦게 오는 응답 전 스켈레톤 · 툴팁 지연 등)은 이것을 쓰지 않고 `waitForTimeout` 에 까닭 주석을 단다.
 * - 이 파일은 Playwright 를 import 하지 않는다(타입만) — 페이지 객체를 받는다.
 */
import type { Page } from 'playwright';

const POLL_MS = 50;
const inflight = new WeakMap<Page, { n: number }>();

/** 페이지 요청 세기 — 처음 부를 때 한 번 붙인다(그 전에 나간 요청은 응답 이벤트로 0 아래로 가지 않게 막는다) */
function track(page: Page) {
  let t = inflight.get(page);
  if (t) return t;
  const box = { n: 0 };
  page.on('request', () => box.n++);
  const done = () => (box.n = Math.max(0, box.n - 1));
  page.on('requestfinished', done);
  page.on('requestfailed', done);
  inflight.set(page, box);
  t = box;
  return t;
}

/** 페이지 안 — 바뀜 세는 값(MutationObserver) · 끝이 있는 움직임 수. 처음이거나 새 문서면 감시를 붙인다 */
function probeInPage(): { mut: number; anim: number } {
  const w = window as unknown as { __settleMut?: number; __settleObs?: MutationObserver };
  if (w.__settleObs === undefined) {
    w.__settleMut = 0;
    w.__settleObs = new MutationObserver(() => {
      w.__settleMut = (w.__settleMut ?? 0) + 1;
    });
    w.__settleObs.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  }
  const anim = typeof document.getAnimations === 'function'
    ? document.getAnimations().filter((a) => a.playState === 'running' && Number(a.effect?.getComputedTiming().iterations ?? 1) !== Infinity).length
    : 0;
  return { mut: w.__settleMut ?? 0, anim };
}

/**
 * 화면이 가라앉을 때까지(길어도 `capMs`) 기다린다 — 돌려주는 값은 기다린 ms.
 * `capMs` 가 `quietMs` 보다 짧으면 그대로 `capMs` 를 기다린다(옛 동작과 같음).
 */
export async function settle(page: Page, capMs: number, quietMs = 300): Promise<number> {
  const t0 = Date.now();
  if (capMs <= quietMs) {
    await page.waitForTimeout(capMs); // 짧은 기다림 — 가라앉음을 잴 시간이 없다(옛 값 그대로)
    return Date.now() - t0;
  }
  const net = track(page);
  let last: { mut: number; anim: number } | null = null;
  let quietSince = Date.now();
  while (Date.now() - t0 < capMs) {
    let now: { mut: number; anim: number } | null = null;
    try {
      now = await page.evaluate(probeInPage);
    } catch {
      now = null; // 페이지가 바뀌는 중(이동 · 새로고침) — 가라앉지 않음으로 본다
    }
    const busy = !now || net.n > 0 || now.anim > 0 || !last || now.mut !== last.mut;
    last = now;
    if (busy) quietSince = Date.now();
    else if (Date.now() - quietSince >= quietMs) break;
    await new Promise((r) => setTimeout(r, Math.min(POLL_MS, Math.max(0, capMs - (Date.now() - t0)))));
  }
  return Date.now() - t0;
}

/**
 * 조건이 참이 될 때까지(길어도 `capMs`) — 시험 쪽에서 볼 수 있는 일(가짜 서버가 받은 요청 · 페이지 안 값)을 기다린다.
 * 타이머 뒤에 일어나는 일(저장 디바운스 등)은 화면 바뀜으로 잡히지 않아 `settle` 대신 이것을 쓴다. 돌려주는 값은 조건이 참이 되었는가.
 */
export async function until(cond: () => boolean | Promise<boolean>, capMs: number, everyMs = 30): Promise<boolean> {
  const t0 = Date.now();
  for (;;) {
    if (await cond()) return true;
    if (Date.now() - t0 >= capMs) return false;
    await new Promise((r) => setTimeout(r, everyMs));
  }
}
