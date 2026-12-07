import { MINUS, formatSigned, shownSign } from '../../utils/formatters';

/**
 * 시황 등락 글 — 시장 띠(`MarketStrip`) · 시장 카드(`MarketCard`) 가 함께 쓴다(v2.92.4).
 * 부호 · 숫자 글은 `formatSigned` 한 곳(판단 `shownSign` · 보이는 소수 2자리 기준) — 「−0.004%」 는 「0.00%」(부호 없음).
 */
export function marketRateText(changeRate: number): string {
  return formatSigned(changeRate, 2, '%');
}

/** 시장 카드 등락 줄 — 「+12.35 (+1.23%)」. 금액 부호도 등락률(보이는 숫자) 기준 · 금액이 없으면 부호만 남는 지금 꼴 그대로(「+ (+1.23%)」) */
export function marketCardChangeText(change: number | null, changePercent: number): string {
  const sign = shownSign(changePercent);
  const amount = change == null ? '' : Math.abs(change).toLocaleString('ko-KR', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
  return `${sign > 0 ? '+' : sign < 0 ? MINUS : ''}${amount} (${marketRateText(changePercent)})`;
}
