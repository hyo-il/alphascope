import type { HTMLAttributes, ReactNode } from 'react';
import { ORDER_BUY_BADGE, ORDER_SELL_BADGE } from './tokens';

const TONE = {
  neutral: 'bg-bg-tertiary text-text-secondary',
  accent: 'bg-accent/15 text-accent',
  bullish: 'bg-bullish/15 text-bullish',
  /** 하락 · 하락 위험만(빨강은 셋에만 — 테마 9-1 R2) */
  bearish: 'bg-bearish/15 text-bearish',
  warning: 'bg-warning/15 text-warning',
  /** 매수 · 매도 — 글자 「매수」 「매도」 를 늘 함께 */
  buy: ORDER_BUY_BADGE,
  sell: ORDER_SELL_BADGE,
} as const;
export type BadgeTone = keyof typeof TONE;
const DATA_TONE: Partial<Record<BadgeTone, string>> = { bearish: 'down', sell: 'sell' };

/**
 * 보기만 하는 딱지(공통 13절 · 테마 「공통 13절」) — 높이 20 · 좌우 6 · 글 13 600 · 모서리 4 · 역할 색 글 + 그 색 15% 바탕. 누를 수 없다(누르는 것은 `ui/Chip`).
 * 글은 한두 낱말만 — 긴 안내는 딱지 옆 글로 뺀다. 화면 코드에서 딱지를 직접 그리지 않는다(`design:lint` 「딱지 직접」).
 */
export default function Badge({
  tone = 'neutral',
  className = '',
  children,
  ...rest
}: Omit<HTMLAttributes<HTMLSpanElement>, 'title'> & { tone?: BadgeTone; 'data-tip'?: string; children: ReactNode }) {
  return (
    <span
      {...rest}
      data-badge
      data-tone={DATA_TONE[tone]}
      className={`inline-flex h-(--size-badge) shrink-0 items-center gap-1 whitespace-nowrap rounded-badge px-1.5 text-caption font-semibold ${TONE[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
