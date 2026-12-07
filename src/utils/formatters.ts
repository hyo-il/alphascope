import { isKrMarket } from './market';

/** 국내 시장 종목은 원화, 그 외는 달러로 본다 (시장만 알 때). 심볼로 가를 때는 `market.ts` 의 `currencyOfSymbol` */
export function currencyOf(market?: string | null): 'KRW' | 'USD' {
  return isKrMarket(market) ? 'KRW' : 'USD';
}

/**
 * 통화에 맞춘 가격 표기.
 * 원화는 소수점을 쓰지 않는다 (274,500원을 274,500.00 으로 적으면 어색하다).
 */
export function formatPrice(
  value: number | null | undefined,
  currency: 'KRW' | 'USD' = 'USD',
): string {
  if (value == null || !Number.isFinite(value)) return '—';
  if (currency === 'KRW') return `₩${Math.round(value).toLocaleString('ko-KR')}`;
  return `$${value.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * 부호가 붙는 금액(손익·변동액) — **화면 전용**. `−₩12,180` · `+$18.19` · `₩0`.
 * `formatPrice` 앞에 '+' 만 붙이면 손실이 `₩-12,180` 처럼 부호가 통화 기호 **뒤**에 붙는다(이익으로 잘못 읽힐 수 있다).
 * ⚠️ `formatPrice` 는 분석 프롬프트에도 쓰이므로 바꾸지 않는다 — 부호 금액을 그리는 화면만 이 함수를 쓴다.
 * 부호 = 마이너스 기호(U+2212 −) 또는 +, 0 은 부호 없음. 통화 규칙은 `formatPrice` 그대로(원화 소수점 없음).
 */
export function formatSignedMoney(
  value: number | null | undefined,
  currency: 'KRW' | 'USD' = 'USD',
): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const body = formatPrice(Math.abs(value), currency);
  // 반올림해서 0 이 되는 값(−0.004 달러 등)은 부호를 붙이지 않는다(판단은 `shownSign` 한 곳)
  const sign = shownSign(value, moneyDigits(currency));
  return sign === 0 ? body : `${sign > 0 ? '+' : MINUS}${body}`;
}

export function formatUsd(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `$${value.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * 화면의 음수 기호 (기준표 「화면 음수 = −」). 하이픈(-)은 줄표·구분 기호와 헷갈려 마이너스 기호(U+2212)로 쓴다.
 * ⚠️ **화면 전용** — 이 파일(`utils/formatters.ts`)은 분석 프롬프트·서버가 쓰지 않는다. 프롬프트·서버 문장·CSV 로 나가는 숫자는 바꾸지 않는다.
 */
export const MINUS = '−';

/** 문장 속 하이픈 음수(`-4.11%` · `-$12` · `(-0.5)`)만 마이너스 기호로 — 날짜(2026-10-08)·범위(1-3)·D-14 는 그대로 */
export function displayMinus(text: string): string {
  return text.replace(/(^|[^\w.,)\]])-(?=[$₩]?\d)/g, `$1${MINUS}`);
}

/**
 * 부호 있는 숫자 — `+1.23%` · `−1.23%` · `0.00%`(반올림해 0 이면 부호 없음). 화면 전용.
 * `plus: false` 면 양수에 + 를 붙이지 않는다(MDD 처럼 늘 음수인 값 등).
 */
export function formatSigned(
  value: number | null | undefined,
  digits = 2,
  suffix = '',
  { plus = true }: { plus?: boolean } = {},
): string {
  if (value == null || !Number.isFinite(value)) return '—';
  // 4자리 이상은 천 단위 쉼표(+1,010.53%)
  const body = Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const sign = shownSign(value, digits);
  if (sign === 0) return `${body}${suffix}`;
  return `${sign < 0 ? MINUS : plus ? '+' : ''}${body}${suffix}`;
}

/** 부호 없이(양수에 + 를 붙이지 않고) 숫자 — 천 단위 쉼표 · 음수는 마이너스 기호. 화면 전용 */
export function formatNumber(value: number | null | undefined, digits = 2, suffix = ''): string {
  return formatSigned(value, digits, suffix, { plus: false });
}

export function formatPercent(value: number | null | undefined): string {
  return formatSigned(value, 2, '%');
}

export function formatCompact(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  // 압축 표기에도 천 단위 쉼표(1,021억 · 4,035만) — ko-KR compact 기본은 쉼표가 없다. 음수는 마이너스 기호
  return displayMinus(Intl.NumberFormat('ko-KR', { notation: 'compact', useGrouping: 'always' } as unknown as Intl.NumberFormatOptions).format(value));
}

/**
 * 통화 기호 + 압축 표기 (시가총액·매출 등).
 * 국내 종목의 시총을 `$1663조` 로 적지 않기 위해 통화를 함께 받는다.
 */
export function formatCompactMoney(
  value: number | null | undefined,
  currency?: string | null,
): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${currency === 'KRW' ? '₩' : '$'}${formatCompact(value)}`;
}

/** 돈 표시 자릿수 — 원화 정수 · 달러 소수 2자리(`formatPrice` 와 같은 규칙) */
export function moneyDigits(currency: 'KRW' | 'USD'): number {
  return currency === 'KRW' ? 0 : 2;
}

/**
 * **보이는 숫자** 의 부호 — 화면에 보일 자릿수(`digits`)로 반올림한 값이 0 이면 0(보합).
 * 등락 색(`changeColor`)과 부호 글자(`formatSigned` · `formatSignedMoney` · 「+ / −」 를 붙이는 화면)는 모두 이 한 곳으로 판단한다
 * — 원래 값이 −0.004 라도 「0.00%」 로 보이면 빨강도 「−」 도 없다. 화면 전용(매매 · 계산 값은 바꾸지 않는다).
 */
export function shownSign(value: number | null | undefined, digits = 2): -1 | 0 | 1 {
  if (value == null || !Number.isFinite(value) || value === 0) return 0;
  const shown = Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: false });
  if (Number(shown) === 0) return 0;
  return value > 0 ? 1 : -1;
}

/**
 * 등락 색 Tailwind 클래스 — 판단 한 곳(`shownSign`). 오름 `text-bullish` · 내림 `text-bearish` · 보이는 숫자가 0 이면 보합 `flat`(기본 `text-text-secondary`).
 * `digits` = 그 숫자가 화면에 보이는 소수 자릿수(기본 2 · 원화 정수 0 · 소수 1자리 1). 값이 없으면 `none`.
 */
export function changeColor(
  value: number | null | undefined,
  digits = 2,
  { flat = 'text-text-secondary', none = '' }: { flat?: string; none?: string } = {},
): string {
  if (value == null || !Number.isFinite(value)) return none;
  const sign = shownSign(value, digits);
  return sign > 0 ? 'text-bullish' : sign < 0 ? 'text-bearish' : flat;
}
