import type { Price } from '../../types/toss';
import { formatPercent, formatSigned, moneyDigits } from '../../utils/formatters';

/**
 * 종목 등락 글(「+1.25 (+0.35%)」 · 국내는 원 정수 「+1,500 (+0.55%)」) — 큰 화면 종목 머리 줄과 폰 가격 줄이 같이 쓴다(v2.82.0 · 같은 값 · 같은 함수).
 */
export function priceChangeText(live: Price, currency: 'KRW' | 'USD'): string {
  // 부호는 보이는 숫자 기준(반올림해 0 이면 부호 없음 — `formatSigned` 한 곳)
  return `${formatSigned(live.change, moneyDigits(currency))} (${formatPercent(live.changeRate)})`;
}
