import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { ArrowUp } from 'lucide-react';
import { ICON_XL } from './icon';
import { useUiStore } from '../../store/uiStore';
import { useLayoutMode } from '../../hooks/useLayoutMode';

/** 단추 크기 · 내용 칸 끝에서 띄우는 거리(테마 3-5 · 공통_화면틀 6절) */
const SIZE = 44;
const EDGE = 16;
/** 토스트와 떨어뜨리는 거리 */
const TOAST_GAP = 8;

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** 맨 위로 보낼 수 있는 세로 스크롤 칸인가 — 한 화면 높이보다 더 내려갔을 때만 단추를 보인다 */
const farDown = (el: HTMLElement) => el.scrollHeight > el.clientHeight + 1 && el.scrollTop > el.clientHeight;

/**
 * [↑ 맨 위로](v2.92.9 · 테마 3-5 · 공통_화면틀 6절) — **부품 하나**를 앱 본문 한 곳(1280 이상 오른쪽 관심 판까지 — v2.92.10) · 창(`Dialog`) 몸 한 곳 ·
 * 옆 판(`Sheet scrollTopButton` — 폰 · 패드 관심 목록 판) 한 곳에만 둔다(화면마다 붙이지 않음).
 *
 * - 고르는 칸: `scope` 안에서 세로로 스크롤된 칸 중 **마지막으로 움직인 칸**(스크롤 이벤트를 잡기 단계에서 받는다 — 화면마다 스크롤 칸이 달라도
 *   (설정 오른쪽 칸 · 자산 관리 · 백테스트 · 긴 표 등) 그 칸 오른쪽 아래에 뜬다). 창 안(`[role=dialog]`)은 창의 것이 맡으므로 본문 것은 건너뛴다.
 *   스스로 자리를 맞추는 칸(호가 목록 등)은 `data-no-scroll-top` 으로 뺀다.
 * - 보임: 그 칸이 한 화면 높이보다 더 내려갔을 때만 · 맨 위 근처면 그리지 않는다(DOM 에 없음).
 * - 자리: 칸 오른쪽 아래 16 · 폰은 아래 안전 여백 위 16 · 알림 한 줄(토스트)과 겹치면 토스트 왼쪽으로 비킨다.
 *   보이는 동안 그 칸에 `scroll-padding-bottom`(단추 + 위아래 16)을 줘, 키보드 초점 · 「보이게 스크롤」 이 단추 밑에서 멈추지 않는다(배치는 그대로).
 * - 누르면 부드럽게 맨 위(움직임 줄이기 설정이면 바로) · 앱 툴팁 「맨 위로」(`data-tip` — 기본 `title` 안 씀).
 * - `data-floating`: 밀리는 내용 위에 떠 있는 단추(공통 6절 — 내용과 겹치는 것이 정한 모양) — 시험 · 점검의 「누르는 칸 겹침」 은 이것을 세지 않는다.
 * - `container` 를 주면(창 판 — 폰 판은 움직임(transform)이 있어 `fixed` 가 판 기준이 된다) 그 안에 `absolute` 로, 없으면 화면 기준 `fixed`.
 */
export default function ScrollTopButton({
  scope,
  container,
  z = 30,
}: {
  /** 스크롤을 지켜볼 범위 */
  scope: RefObject<HTMLElement | null>;
  /** 단추를 그 안 `absolute` 로 둘 판(창). 없으면 `fixed` */
  container?: RefObject<HTMLElement | null>;
  /** 겹침 순서(fixed 일 때) — 창(50 이상)보다 아래 */
  z?: number;
}) {
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const targetRef = useRef<HTMLElement | null>(null);
  const frame = useRef(0);
  const phone = useLayoutMode() === 'phone';
  const toasts = useUiStore((s) => s.toasts);

  /** 단추가 보이는 동안 그 칸에 준 `scroll-padding-bottom` — 키보드 초점 · 「보이게 스크롤」 이 단추 밑에 멈추지 않게(배치는 그대로) */
  const padded = useRef<HTMLElement | null>(null);
  const setPadded = useCallback((el: HTMLElement | null) => {
    if (padded.current === el) return;
    if (padded.current) padded.current.style.scrollPaddingBottom = '';
    if (el) el.style.scrollPaddingBottom = `${SIZE + EDGE * 2}px`;
    padded.current = el;
  }, []);

  const update = useCallback(() => {
    frame.current = 0;
    const el = targetRef.current;
    if (!el || !el.isConnected || !farDown(el)) {
      setPadded(null);
      setPos(null);
      return;
    }
    setPadded(el);
    const r = el.getBoundingClientRect();
    let left = r.right - EDGE - SIZE;
    let top = r.bottom - EDGE - SIZE;
    if (phone) {
      // 아래 안전 여백(홈 막대) 위 16 — env() 는 JS 에서 못 읽어 아래 칸 하나로 잰다
      const probe = document.createElement('div');
      probe.style.cssText = 'position:fixed;height:env(safe-area-inset-bottom,0px);visibility:hidden';
      document.body.appendChild(probe);
      const safe = probe.getBoundingClientRect().height;
      probe.remove();
      top = Math.min(top, window.innerHeight - safe - EDGE - SIZE);
    }
    // 토스트와 겹치면 토스트 왼쪽으로
    for (const t of document.querySelectorAll<HTMLElement>('[data-toast-host] > *')) {
      const tr = t.getBoundingClientRect();
      const overlaps = left < tr.right && left + SIZE > tr.left && top < tr.bottom && top + SIZE > tr.top;
      if (overlaps) left = tr.left - TOAST_GAP - SIZE;
    }
    const c = container?.current?.getBoundingClientRect();
    if (c) {
      left -= c.left;
      top -= c.top;
    }
    setPos((p) => (p && p.left === left && p.top === top ? p : { left, top }));
  }, [phone, container, setPadded]);

  const schedule = useCallback(() => {
    if (!frame.current) frame.current = requestAnimationFrame(update);
  }, [update]);

  useEffect(() => {
    const root = scope.current;
    if (!root) return;
    const onScroll = (e: Event) => {
      const t = e.target;
      if (!(t instanceof HTMLElement) || t === root.ownerDocument.documentElement) return;
      // 창 안은 창의 단추가 · 스스로 자리를 맞추는 칸은 뺀다
      if (t.closest('[role="dialog"]') !== root.closest('[role="dialog"]')) return;
      if (t.closest('[data-no-scroll-top]')) return;
      if (t.scrollHeight <= t.clientHeight + 1) return; // 가로로만 미는 칸(표 · 탭 줄)
      targetRef.current = t;
      schedule();
    };
    root.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', schedule);
    window.addEventListener('hashchange', schedule);
    return () => {
      root.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('hashchange', schedule);
      if (frame.current) cancelAnimationFrame(frame.current);
      frame.current = 0;
      setPadded(null);
    };
  }, [scope, schedule, setPadded]);

  // 토스트가 뜨고 질 때 다시 잰다
  useLayoutEffect(() => {
    if (targetRef.current) schedule();
  }, [toasts, schedule]);

  if (!pos) return null;
  return (
    <button
      type="button"
      aria-label="맨 위로"
      data-tip="맨 위로"
      data-testid="scroll-top"
      data-floating
      onClick={() => {
        const el = targetRef.current;
        if (!el) return;
        el.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
      }}
      style={{ left: pos.left, top: pos.top, width: SIZE, height: SIZE, zIndex: container ? 5 : z }}
      className={`${container ? 'absolute' : 'fixed'} flex items-center justify-center rounded-full bg-bg-elevated text-text-primary shadow-lg transition-colors hover:brightness-125 focus-visible:outline-1 focus-visible:outline-accent`}
    >
      <ArrowUp {...ICON_XL} />
    </button>
  );
}
