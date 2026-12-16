import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ROW_BUTTON_H } from '../ui/tokens';
import Dialog from '../ui/Dialog';
import { Skeleton } from '../common/SkeletonLoader';
import { useMarketOverview } from '../../hooks/useMarketOverview';
import { ClockText } from '../common/KstClock';
import { useClockStore } from '../../hooks/useClockBox';
import { useLayoutMode } from '../../hooks/useLayoutMode';
import type { MarketIndex } from '../../types/analysis';
import type { ExchangeRate } from '../../types/toss';
import MarketCard from './MarketCard';
import SparklineChart from './SparklineChart';
import { changeColor, shownSign } from '../../utils/formatters';
import { marketRateText } from './marketChangeText';

/**
 * 오늘 시황 한 줄 띠 — 모든 크기(폰 · 패드 v2.73.0 · 테마 3-4 / 1280 이상 v2.89.0 · 테마 9-3 P1).
 *
 * - 높이 40 · 지수마다 「이름(13 secondary) 값 등락」 · 넘치면 가로로 밀어 봄 · 더 밀 수 있으면 오른쪽 끝 흐림 32(1280 이상 48 — 잘린 글자가 시계에 붙어 보이지 않게 · 캡처 검토).
 * - 띠 전체가 단추 — 누르면 펼친 시황(카드)을 창으로 연다(공용 `Dialog`).
 * - 한국 시간 시계: 폰 · 패드는 **맨 왼쪽**(v2.74.0 사용자 결정 1 — 떠 있는 상자 대신), 1280 이상은 **맨 오른쪽**(P1).
 *   띠를 가로로 밀어도 그 자리(지수 글만 밀림) · 지수 글 쪽 흐림 24 · 띠 단추 밖이라 시계를 눌러도 창이 열리지 않는다.
 * - 1280 이상만 더하는 것(P1): 지수마다 작은 선 그림 44 × 16 · 환율(원/달러 — 옛 큰 화면 시황 카드 줄과 같은 종류) · 아래 선.
 *   폰 · 패드는 지금 모양 그대로(선 그림 · 환율 없음).
 */
export default function MarketStrip() {
  const { indices, rate, loaded } = useMarketOverview();
  const desk = useLayoutMode() === 'desk';
  const [open, setOpen] = useState(false);
  const scrollRef = useRef<HTMLButtonElement>(null);
  const [more, setMore] = useState(false);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const check = () => setMore(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
    check();
    el.addEventListener('scroll', check, { passive: true });
    window.addEventListener('resize', check);
    return () => {
      el.removeEventListener('scroll', check);
      window.removeEventListener('resize', check);
    };
  }, [indices, rate, desk]);

  const items = indices.map((index) => (
    <StripItem key={index.symbol} label={index.label} price={index.price} changeRate={index.changeRate} spark={desk ? (index.sparkline ?? []) : null} />
  ));

  return (
    <div className={desk ? 'relative flex h-10 shrink-0 border-b border-border bg-bg-primary' : 'relative flex h-10 shrink-0 bg-bg-primary'} data-testid="market-strip">
      {!desk && <StripClock side="left" />}
      <ScrollBox desk={desk}>
      <button
        ref={scrollRef}
        type="button"
        aria-label="시황 펼치기"
        onClick={() => setOpen(true)}
        // 겉모양은 띠 40(테마 3-4 그대로 · 바탕은 띠가 그림) · 누르는 칸만 44(테마 6절 · 점검 126 — v2.88.0): 40 띠 안 가운데(self-center)라 위아래 2씩 넘친다. 글은 가운데라 자리 그대로
        className={`flex ${ROW_BUTTON_H.touch} min-w-0 flex-1 items-center gap-4 self-center overflow-x-auto whitespace-nowrap ${desk ? 'pl-4 pr-6' : 'pl-2 pr-4'} text-caption [scrollbar-width:none]`}
      >
        {!loaded &&
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-2.5 w-24 shrink-0" />)}
        {items}
        {desk && rate && (
          <StripItem
            label={`${rate.baseCurrency}/${rate.quoteCurrency}`}
            price={rate.rate}
            changeRate={null}
            spark={rate.sparkline ?? []}
          />
        )}
      </button>
      {more && <span aria-hidden="true" className={`pointer-events-none absolute inset-y-0 right-0 ${desk ? 'w-12' : 'w-8'} bg-gradient-to-r from-transparent to-bg-primary`} />}
      </ScrollBox>
      {desk && <StripClock side="right" />}
      {open && (
        <Dialog title="시황" onClose={() => setOpen(false)} size="medium">
          <MarketCardGrid indices={indices} rate={rate} className="grid grid-cols-2 gap-2" />
        </Dialog>
      )}
    </div>
  );
}

/** 1280 이상은 지수 줄 + 끝 흐림을 한 상자에 — 흐림이 오른쪽 시계 바로 왼쪽에 붙는다. 폰 · 패드는 상자 없이 지금 그대로 */
function ScrollBox({ desk, children }: { desk: boolean; children: ReactNode }) {
  return desk ? <div className="relative flex min-w-0 flex-1">{children}</div> : <>{children}</>;
}

/** 띠 안 지수 하나 — 이름 · 값 · 등락(+ 1280 이상은 작은 선 그림 44 × 16) */
function StripItem({ label, price, changeRate, spark }: { label: string; price: number | null; changeRate: number | null; spark: number[] | null }) {
  // 선 색은 보이는 등락률(소수 2자리) 기준 — 판단 한 곳(`shownSign`) · 등락 글은 `marketRateText`(`formatSigned`)
  const down = shownSign(changeRate) < 0;
  // 등락률이 없는 것(환율)은 선 그림 처음 ↔ 끝으로 색을 정한다(`MarketCard` 와 같은 규칙)
  const trendUp = changeRate != null ? !down : !spark || spark.length < 2 || spark[spark.length - 1] >= spark[0];
  return (
    <span className={`inline-flex shrink-0 ${spark ? 'items-center' : 'items-baseline'} gap-1.5`}>
      <span className="text-text-secondary">{label}</span>
      <span className="tabular-nums text-text-primary">{price?.toLocaleString('ko-KR', { maximumFractionDigits: 2 }) ?? '—'}</span>
      <span className={`tabular-nums ${changeColor(changeRate)}`}>
        {changeRate != null && marketRateText(changeRate)}
      </span>
      {spark && <SparklineChart data={spark} isUp={trendUp} width={44} height={16} />}
    </span>
  );
}

/**
 * 시황 띠 안 한국 시간 시계 — 띠 줄의 자리를 토스트가 피하게 알린다(`useClockStore.box` — 토스트 묶음이 띠 아래로 내려가
 * 시황 띠를 가리지 않는다). 시계가 띠 안에 붙어 있으므로 띠 줄 전체를 알린다.
 */
function StripClock({ side }: { side: 'left' | 'right' }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const strip = ref.current?.parentElement;
    if (!strip) return;
    const report = () => {
      const r = strip.getBoundingClientRect();
      useClockStore.setState({ box: { left: r.left, top: r.top, width: r.width, height: r.height } });
    };
    report();
    const ro = new ResizeObserver(report);
    ro.observe(strip);
    window.addEventListener('resize', report);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', report);
      useClockStore.setState({ box: null });
    };
  }, [side]);
  return (
    <div
      ref={ref}
      role="group"
      aria-label="한국 시간"
      data-strip-clock
      className={`relative z-10 flex shrink-0 select-none items-center gap-1.5 bg-bg-primary ${side === 'left' ? 'pl-4 pr-3' : 'pl-4 pr-4'}`}
    >
      <ClockText size="text-caption" />
      {/* 밀린 지수 글이 시계에 바로 붙어 보이지 않게 — 띠 바탕색 흐림(폰 · 패드 · 왼쪽 시계) */}
      {side === 'left' && <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-full w-6 bg-gradient-to-r from-bg-primary to-transparent" />}
    </div>
  );
}

/**
 * 펼친 시황 카드들 — 시황 띠를 누르면 여는 창이 쓴다(모든 크기 같은 창 · 2칸).
 */
export function MarketCardGrid({ indices, rate, className }: { indices: MarketIndex[]; rate: ExchangeRate | null; className: string }) {
  return (
    <div className={className}>
      {/* 첫 응답 전에는 카드 자리를 스켈레톤으로 잡아 둔다 */}
      {indices.length === 0 &&
        Array.from({ length: 7 }).map((_, index) => (
          <div key={index} className="rounded-xl bg-bg-secondary px-3 py-2">
            <Skeleton className="mb-1.5 h-2.5 w-14" />
            <Skeleton className="mb-1 h-5 w-24" />
            <Skeleton className="h-2.5 w-16" />
          </div>
        ))}
      {indices.map((index) => (
        <MarketCard
          key={index.symbol}
          name={index.label}
          value={index.price}
          change={index.change ?? null}
          changePercent={index.changeRate}
          sparklineData={index.sparkline ?? []}
        />
      ))}
      {rate && (
        <MarketCard
          name={`${rate.baseCurrency}/${rate.quoteCurrency}`}
          value={rate.rate}
          change={null}
          changePercent={null}
          sparklineData={rate.sparkline ?? []}
          unit="₩"
        />
      )}
    </div>
  );
}
