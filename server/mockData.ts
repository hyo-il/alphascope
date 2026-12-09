import type { BaseTimeframe, Candle, Orderbook, Price } from '../src/types/toss';
import { tossTokenSource } from '../src/services/toss/tokenSource';

/**
 * 토스 API 키가 아직 없을 때 UI를 검증하기 위한 모의 데이터.
 *
 * ⚠️ 실제 시세가 아니다. .env 에 유효한 TOSS_CLIENT_ID / TOSS_CLIENT_SECRET 을 넣으면
 * 자동으로 비활성화되고 실 API 를 호출한다. 응답에는 항상 mock: true 가 붙어
 * 화면 상단에 경고 배너가 뜬다.
 */

/**
 * 자격증명이 비어 있거나 .env.example 의 플레이스홀더 그대로인가?
 * 읽기 전용 모드(`TOSS_TOKEN_SOURCE=file` · 틀린 값 포함)는 키가 없어도 모의가 아니다 — 키는 토큰 관리 프로세스만 들고,
 * 공용 토큰이 없으면 「연결 실패」 로 보인다(모의 시세로 바꾸지 않는다).
 */
export function isMockMode(): boolean {
  if (tossTokenSource() !== 'issue') return false;
  const id = process.env.TOSS_CLIENT_ID;
  const secret = process.env.TOSS_CLIENT_SECRET;
  if (!id || !secret) return true;
  return id.startsWith('your_') || secret.startsWith('your_');
}

/** 심볼로부터 재현 가능한 시드를 만든다 (새로고침해도 같은 차트가 나오도록) */
function seedFrom(symbol: string): number {
  let hash = 2166136261;
  for (const char of symbol) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function makeRandom(seed: number): () => number {
  let state = seed || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 0xffffffff;
  };
}

/**
 * 심볼·주기별 시리즈의 고정 길이.
 * 요청 개수에 따라 길이를 바꾸면 랜덤워크가 다른 경로를 그려 끝값(=현재가)이 달라진다.
 * 항상 이 길이로 생성한 뒤 뒤에서 count 개만 잘라 쓴다.
 */
const SERIES_LENGTH: Record<BaseTimeframe, number> = { '1d': 400, '1m': 600 };

/** 랜덤워크로 OHLCV 캔들을 생성한다. */
export function mockCandles(
  symbol: string,
  timeframe: BaseTimeframe,
  count: number,
): Candle[] {
  const random = makeRandom(seedFrom(symbol));
  const stepMs = timeframe === '1d' ? 86_400_000 : 60_000;
  const volatility = timeframe === '1d' ? 0.018 : 0.0025;
  const length = Math.max(SERIES_LENGTH[timeframe], count);

  let price = 80 + (seedFrom(symbol) % 200);
  const now = Math.floor(Date.now() / stepMs) * stepMs;
  const candles: Candle[] = [];

  for (let i = length - 1; i >= 0; i--) {
    const drift = (random() - 0.48) * volatility;
    const open = price;
    const close = Math.max(1, open * (1 + drift));
    const high = Math.max(open, close) * (1 + random() * volatility * 0.6);
    const low = Math.min(open, close) * (1 - random() * volatility * 0.6);

    candles.push({
      timestamp: now - i * stepMs,
      open: round(open),
      high: round(high),
      low: round(low),
      close: round(close),
      volume: Math.round((0.6 + random()) * (timeframe === '1d' ? 4e7 : 3e5)),
    });
    price = close;
  }

  // 분봉 시리즈의 끝값을 일봉 마지막 종가에 맞춘다.
  // 그러지 않으면 두 시리즈가 서로 다른 가격대를 떠돌아, 타임프레임을 바꿀 때마다
  // 헤더의 현재가와 차트가 어긋난다.
  if (timeframe === '1m' && candles.length) {
    const target = mockCandles(symbol, '1d', 1).at(-1)!.close;
    const factor = target / candles.at(-1)!.close;
    for (const candle of candles) {
      candle.open = round(candle.open * factor);
      candle.high = round(candle.high * factor);
      candle.low = round(candle.low * factor);
      candle.close = round(candle.close * factor);
    }
  }

  return candles.slice(-count);
}

export function mockPrice(symbol: string): Price {
  const recent = mockCandles(symbol, '1d', 2);
  const [prev, last] = recent;
  const change = last.close - prev.close;
  return {
    symbol,
    close: last.close,
    change: round(change),
    changeRate: round((change / prev.close) * 100),
    volume: last.volume,
    fetchedAt: Date.now(),
  };
}

export function mockOrderbook(symbol: string): Orderbook {
  const base = mockPrice(symbol).close;
  const tick = Math.max(0.01, round(base * 0.0004));
  const random = makeRandom(seedFrom(symbol) + 7);

  return {
    symbol,
    asks: Array.from({ length: 10 }, (_, i) => ({
      price: round(base + tick * (i + 1)),
      quantity: Math.round(100 + random() * 900),
    })),
    bids: Array.from({ length: 10 }, (_, i) => ({
      price: round(base - tick * (i + 1)),
      quantity: Math.round(100 + random() * 900),
    })),
    fetchedAt: Date.now(),
  };
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
