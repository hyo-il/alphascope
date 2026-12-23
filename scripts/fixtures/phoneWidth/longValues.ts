/**
 * 「휴대폰 가로 넘침 0」 시험(`phonewidth:test` · v2.94.8)의 긴 값 견본 — 기록한 가짜 응답의 이름 · 금액 · 글만 실제 같은 긴 값으로 바꾼다(모양은 그대로 · 만든 값).
 * 긴 종목 이름(40자 넘는 영문 회사 이름 · 긴 국내 이름) · 큰 금액(₩ 12자리 · $ 9자리 + 소수) · 큰 수량 · 80자 글(규칙 이름 · AI 이유 · 판단 까닭).
 */
export const LONG_US = 'Berkshire Hathaway Incorporated Class B Common Stock Holdings';
export const LONG_KR = '미래에셋글로벌반도체소부장액티브상장지수투자신탁주식형(합성)';
/** 띄어쓰기 없는 낱말이 섞인 80자 — 규칙 이름 · 이유 글 */
export const LONG_RULE = '스윙_20일선_눌림목_거래량급증_손익비2이상_200일선위_실적3일전제외_반도체대형주전용_SwingPullbackVolumeBreakoutRule_v12';
export const LONG_NOTE = '점수 58 < 65 라서 사지 않음 — 20일선 위로 올라왔지만 거래량이 평균의 0.62배이고 손익비가 1.42 로 낮으며 실적 발표가 3거래일 남아 다음 판단까지 기다립니다';
const LONG_ACCOUNT = '반도체 대형주 추세 따라가기 장기 비교용 모의 투자 계좌 2호(규칙형)';

const isKr = (symbol: string) => /^\d{6}$/.test(symbol);
/** 원화 계좌 금액 — 1천만 원대를 12자리로 */
const KRW_SCALE = 50_000;
/** 달러 금액 — 수천 달러를 9자리로 · 가격은 수십만 달러로 */
const USD_SCALE = 180_000;
const PRICE_SCALE = 1_800;

const ACCOUNT_KEYS = new Set(['initialBalance', 'currentCash', 'cash', 'totalValue', 'stockValue', 'totalPnl', 'orderable', 'withdrawable', 'marketValueInAccount', 'cashDelta', 'dailyPnl']);
const TOTAL_KEYS = new Set(['marketValue', 'totalCost', 'unrealizedPnl', 'realizedPnl', 'amount', 'purchaseAmount', 'evaluationAmount', 'profitLoss', 'dailyProfitLoss', 'commission', 'slippage']);
const PRICE_KEYS = new Set(['price', 'close', 'open', 'high', 'low', 'change', 'avgPrice', 'averagePrice', 'currentPrice', 'executedPrice', 'entry', 'stop', 'target1', 'target2', 'support', 'resistance', 'high52w', 'low52w']);
const NOTE_KEYS = new Set(['reason', 'tradeNote', 'action', 'consensus', 'issue', 'resolution', 'must_follow', 'regime_summary', 'market_summary', 'vix_comment']);

type Obj = Record<string, unknown>;

function longen(v: unknown, parent: Obj | null, key: string): unknown {
  if (Array.isArray(v)) return v.map((x) => longen(x, parent, key));
  if (v && typeof v === 'object') {
    const o = v as Obj;
    // `{ 종목: 이름 }` 표(`/api/stocks/names`)
    if (key === 'names') return Object.fromEntries(Object.keys(o).map((s) => [s, isKr(s) ? LONG_KR : LONG_US]));
    return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, longen(x, o, k)]));
  }
  const symbol = typeof parent?.symbol === 'string' ? parent.symbol : null;
  if (typeof v === 'string') {
    if (key === 'name' && symbol) return isKr(symbol) ? LONG_KR : LONG_US;
    if (key === 'name' && parent && 'initialBalance' in parent) return LONG_ACCOUNT;
    if ((key === 'name' && parent && 'buy' in parent) || key === 'ruleName') return LONG_RULE;
    if (NOTE_KEYS.has(key) && !/^[A-Z_]+$/.test(v)) return LONG_NOTE;
    return v;
  }
  if (typeof v === 'number') {
    if (ACCOUNT_KEYS.has(key)) return v * KRW_SCALE;
    const won = symbol ? isKr(symbol) : parent?.currency === 'KRW';
    if (TOTAL_KEYS.has(key)) return v * (won ? KRW_SCALE : USD_SCALE);
    if (key === 'quantity') return v * 123_457;
  }
  return v;
}

/** 가격 줄 — 시세(`/api/quotes` · `/api/prices`)와 차트 봉을 같은 배수로(봉 · 지표 · 호가 축이 서로 맞게) */
function scalePrices(v: unknown, key = ''): unknown {
  if (Array.isArray(v)) return v.map((x) => scalePrices(x, key));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v as Obj).map(([k, x]) => [k, scalePrices(x, k)]));
  return typeof v === 'number' && (PRICE_KEYS.has(key) || /^(sma|ema|bb|vwap|macd|atr)/.test(key)) ? v * PRICE_SCALE : v;
}

const PRICE_PATH = /^\/api\/(quotes|prices|candles|indicators|orderbook|stats\/52w)\b/;
/** 응답 하나를 긴 값으로 — 원래 값은 그대로 둔다(새 값을 만든다) */
export function longReply(url: string, body: unknown): unknown {
  const long = longen(body, null, '');
  return PRICE_PATH.test(url) ? scalePrices(long) : long;
}
