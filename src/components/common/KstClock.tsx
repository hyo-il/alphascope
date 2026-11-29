import { useEffect, useState } from 'react';
import { kstClockText } from '../../utils/marketDate';

/**
 * **한국 시간** 시계 글(사용자 결정 2026-10-21) — 미국 장 시작 · 거래정지 해제 시각을 한국 시간으로 바로 본다.
 * 시계는 모든 크기에서 시황 띠 안(`market/MarketStrip` — 폰 · 패드는 맨 왼쪽 · 1280 이상은 맨 오른쪽 · v2.89.0 테마 9-3 P1).
 * - 시각: 매 초 `Date.now()` 로 다시 계산한다(`utils/marketDate.kstClockText` — PC 시간대와 상관없이 Asia/Seoul).
 *   숨긴 탭에서 돌아오면(`visibilitychange`) 곧바로 다시 그린다 — 밀린 타이머의 틀린 초를 보이지 않게.
 */

/** 지금 한국 시각 — 다음 초가 바뀌는 때에 맞춰 다시 그린다 */
export function useKstNow(): string {
  const [text, setText] = useState(() => kstClockText(Date.now()));
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const now = Date.now();
      setText(kstClockText(now));
      clearTimeout(timer);
      timer = setTimeout(tick, 1000 - (now % 1000));
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };
    tick();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  return text;
}

/**
 * 시계 글 「한국 HH:MM:SS」 — 「한국」 은 시각과 같은 글자(크기 · 굵기 · 색 — 사용자 결정 2026-10-21).
 * 크기는 시황 띠 13 — 굵기 · 색 · 숫자 폭 맞춤은 여기 한 곳.
 */
export function ClockText({ size }: { size: 'text-caption' }) {
  const time = useKstNow();
  return (
    <>
      <span className={`${size} font-semibold text-text-primary`}>한국</span>
      <time className={`${size} font-semibold tabular-nums text-text-primary`}>{time}</time>
    </>
  );
}
