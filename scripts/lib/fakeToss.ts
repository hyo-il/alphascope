/**
 * 가짜 토스 — 「토스 실제 모드 코드 길」 이 필요한 시험이 **인터넷의 토스에 한 번도 가지 않고** 돌게 한다(v2.93.2 · 맥 토스 발급 끄기).
 * 시험 스크립트의 **둘째 import**(`requireCopyDb` 바로 다음 · `dotenv/config` · 서버 모듈보다 앞)로 둔다.
 *
 * 하는 일(import 하면 바로):
 * 1. `127.0.0.1` 빈 포트에 가짜 토스 HTTP 서버를 띄운다(이 시험 프로세스 안 · 프로세스가 끝나면 함께 끝남).
 * 2. 임시 폴더에 가짜 공용 토큰 파일(`token.json` · 권한 600)을 쓴다 — 오라클과 같은 「읽기 전용」 길(`TOSS_TOKEN_SOURCE=file`)을 탄다.
 * 3. 환경 변수를 정한다: `TOSS_TOKEN_SOURCE=file` · `TOSS_COMMON_DIR=<가짜 자리>` · `TOSS_BASE_URL=<가짜 주소>` · 토스 키 두 칸은 빈 값
 *    (dotenv 는 이미 있는 값을 덮지 않는다 — `.env` 에 키가 남아 있어도 읽히지 않는다). 이 시험이 띄우는 서버(자식 프로세스)도 `...process.env` 로 같은 길을 탄다.
 * 4. `globalThis.fetch` 를 감싸 진짜 토스 주소(`*.tossinvest.com`)로 나가는 요청을 **막고 센다**(실패로 던짐).
 *    프로세스가 끝날 때 한 줄: 「가짜 토스: 요청 N번 · 발급 요청 0 · 진짜 토스 요청 0」.
 *
 * 응답 자료(언제 돌려도 같은 모양 · 실제 시세 아님):
 * - 일봉: 사본 DB(`DB_PATH`)의 `candles` 일봉(시작할 때 한 번 읽어 둠 — 시험이 지워도 가짜 토스는 그대로 돌려준다) + 그 뒤 「가격 날」 까지
 *   종목마다 같은 씨앗의 랜덤워크로 만든 봉. DB 에 없는 종목은 통째로 만든 봉. 쉬는 날은 앱과 같은 판단(주말 · 사본 DB `market_holidays` · 미국 NYSE 표).
 * - 시장 기준(SPY · KODEX 200 `069500`)은 만든 봉이 내려간다 — 200일선 아래(v2.93.1 까지 실제 시세로 돈 시험과 같은 모양 · 시장 필터 시험).
 * - 시세 = 가격 날 봉 종가 · 순위 `basePrice` = 그 앞 영업일 봉 종가 · 상·하한가 = 기준가 ±30%(호가 단위) · 달력 = 같은 쉬는 날 판단.
 *
 * ⚠️ 발급 주소는 만들지 않는다 — 토스 API(`/api/v1/`) 밖으로 온 요청(발급 주소 등)은 404 · 따로 세어 끝 줄에(늘 0 이어야 함).
 */
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import type { AddressInfo } from 'node:net';
import { NYSE_HOLIDAYS } from '../../src/data/nyseHolidays';

export const FAKE_ACCESS_TOKEN = 'fake-toss-access-token';
/** 진짜 토스 주소 — 여기로 나가면 막는다 */
export const REAL_TOSS_HOST = /(^|\.)tossinvest\.com$/i;

type Market = 'KR' | 'US';
interface Bar { timestamp: number; open: number; high: number; low: number; close: number; volume: number }

export interface FakeTossStats {
  /** 가짜 토스가 받은 요청(주소 · 질의 없이) */
  requests: string[];
  /** 토스 API(`/api/v1/`) 밖으로 온 요청 수(발급 주소 등) — 늘 0 이어야 한다 */
  issueRequests: number;
  /** 막은 진짜 토스 요청 수 — 늘 0 이어야 한다 */
  realBlocked: number;
}

export const fakeTossStats: FakeTossStats = { requests: [], issueRequests: 0, realBlocked: 0 };

// ───────── 날짜 · 쉬는 날(앱 `isMarketClosed` · `priceDay` 와 같은 판단) ─────────
const isKr = (symbol: string) => /^\d{6}$/.test(symbol);
const marketOfSymbol = (symbol: string): Market => (isKr(symbol) ? 'KR' : 'US');
const TZ: Record<Market, string> = { KR: 'Asia/Seoul', US: 'America/New_York' };
const NYSE = new Set(NYSE_HOLIDAYS.map((h) => h.date));

const shift = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
function localParts(market: Market, ms: number): { day: string; hour: number } {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ[market], year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(ms);
  const get = (t: string) => p.find((x) => x.type === t)?.value ?? '';
  return { day: `${get('year')}-${get('month')}-${get('day')}`, hour: Number(get('hour')) % 24 };
}
/** 그 시장 시간대의 그날 0시(epoch ms) — 토스 일봉 시각 */
function dayStart(market: Market, day: string): number {
  if (market === 'KR') return Date.parse(`${day}T00:00:00+09:00`);
  for (const off of ['-04:00', '-05:00']) {
    const t = Date.parse(`${day}T00:00:00${off}`);
    if (localParts('US', t).day === day && localParts('US', t).hour === 0) return t;
  }
  return Date.parse(`${day}T00:00:00-05:00`);
}

let holidayDb: { prepare(sql: string): { get(...a: unknown[]): unknown } } | null = null;
function dbHoliday(market: Market, day: string): boolean {
  try {
    return Boolean(holidayDb?.prepare(`SELECT 1 FROM market_holidays WHERE market = ? AND date = ?`).get(market, day));
  } catch {
    return false;
  }
}
function isClosed(market: Market, day: string): boolean {
  const w = new Date(`${day}T12:00:00Z`).getUTCDay();
  if (w === 0 || w === 6) return true;
  if (market === 'US' && NYSE.has(day)) return true;
  return dbHoliday(market, day);
}
const prevOpen = (market: Market, day: string) => {
  let d = shift(day, -1);
  for (let i = 0; i < 15 && isClosed(market, d); i++) d = shift(d, -1);
  return d;
};
const nextOpen = (market: Market, day: string) => {
  let d = shift(day, 1);
  for (let i = 0; i < 15 && isClosed(market, d); i++) d = shift(d, 1);
  return d;
};
/** 가격 날 — 국내 08:00 KST 부터 그날 · 미국 20:00 ET 부터 다음 날 · 쉬는 날이면 그 앞 영업일(`server/previousClose.ts` `priceDay` 와 같음) */
function priceDay(market: Market, now: number): string {
  const { day, hour } = localParts(market, now);
  let d = day;
  if (market === 'KR' && hour < 8) d = shift(d, -1);
  if (market === 'US' && hour >= 20) d = shift(d, 1);
  for (let i = 0; i < 15 && isClosed(market, d); i++) d = shift(d, -1);
  return d;
}

// ───────── 봉 만들기 ─────────
function seedFrom(text: string): number {
  let h = 2166136261;
  for (const c of text) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function rng(seed: number): () => number {
  let s = seed || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 0xffffffff;
  };
}
/** 국내 호가 단위(2023 개정) */
function krTick(p: number): number {
  if (p < 2000) return 1;
  if (p < 5000) return 5;
  if (p < 20000) return 10;
  if (p < 50000) return 50;
  if (p < 200000) return 100;
  if (p < 500000) return 500;
  return 1000;
}
const roundPrice = (market: Market, p: number) => (market === 'KR' ? Math.max(1, Math.round(p / krTick(p)) * krTick(p)) : Math.max(0.01, Math.round(p * 100) / 100));

/** 내려가는 봉을 만드는 시장 기준 종목(`server/rules/marketRef.ts`) */
const FALLING = new Set(['SPY', '069500']);

/** 사본 DB 의 일봉(시작할 때 한 번) */
const dbBars = new Map<string, Bar[]>();
const series = new Map<string, Bar[]>();

/** 그 종목의 일봉 — 가격 날(`until`)까지. 같은 종목 · 같은 날이면 늘 같은 값 */
function dailyBars(symbol: string, until: string): Bar[] {
  const key = `${symbol}|${until}`;
  const hit = series.get(key);
  if (hit) return hit;
  const market = marketOfSymbol(symbol);
  const real = (dbBars.get(symbol) ?? []).filter((b) => b.timestamp <= dayStart(market, until));
  const random = rng(seedFrom(symbol));
  const out = [...real];
  let day: string;
  let price: number;
  let vol: number;
  if (real.length) {
    const last = real[real.length - 1];
    day = localParts(market, last.timestamp + 6 * 3600_000).day;
    price = last.close;
    const recent = real.slice(-20);
    vol = recent.reduce((a, b) => a + b.volume, 0) / recent.length || 1_000_000;
  } else {
    // DB 에 없는 종목 — 600 영업일 앞에서 시작
    day = until;
    for (let i = 0; i < 600; i++) day = prevOpen(market, day);
    day = prevOpen(market, day);
    price = market === 'KR' ? 10_000 + (seedFrom(symbol) % 90_000) : 20 + (seedFrom(symbol) % 300);
    vol = 500_000 + (seedFrom(symbol) % 5_000_000);
  }
  const center = FALLING.has(symbol) ? 0.6 : 0.49;
  for (let d = nextOpen(market, day), guard = 0; d <= until && guard < 2000; d = nextOpen(market, d), guard++) {
    const open = price;
    const close = Math.max(open * 0.75, open * (1 + (random() - center) * 0.036));
    const high = Math.max(open, close) * (1 + random() * 0.012);
    const low = Math.min(open, close) * (1 - random() * 0.012);
    out.push({
      timestamp: dayStart(market, d),
      open: roundPrice(market, open),
      high: roundPrice(market, high),
      low: roundPrice(market, low),
      close: roundPrice(market, close),
      volume: Math.round(vol * (0.6 + random() * 0.8)),
    });
    price = out[out.length - 1].close;
  }
  series.set(key, out);
  return out;
}

/** 가격 날 봉과 그 앞 영업일 봉 */
function lastTwo(symbol: string, now: number): { today: Bar; base: Bar } {
  const market = marketOfSymbol(symbol);
  const bars = dailyBars(symbol, priceDay(market, now));
  const today = bars[bars.length - 1];
  return { today, base: bars[bars.length - 2] ?? today };
}

/** 분봉 — 지금 분에서 거꾸로 · 가격 날 종가 둘레 */
function minuteBars(symbol: string, count: number, beforeMs: number): Bar[] {
  const market = marketOfSymbol(symbol);
  const { today } = lastTwo(symbol, beforeMs);
  const random = rng(seedFrom(`${symbol}|1m`));
  const end = Math.floor(beforeMs / 60_000) * 60_000 - 60_000;
  const out: Bar[] = [];
  let price = today.close;
  for (let i = 0; i < count; i++) {
    const t = end - i * 60_000;
    const close = price;
    const open = close * (1 + (random() - 0.5) * 0.004);
    out.push({
      timestamp: t,
      open: roundPrice(market, open),
      high: roundPrice(market, Math.max(open, close) * 1.001),
      low: roundPrice(market, Math.min(open, close) * 0.999),
      close: roundPrice(market, close),
      volume: Math.round(1000 + random() * 20_000),
    });
    price = open;
  }
  return out.reverse();
}

// ───────── 응답 ─────────
const iso = (ms: number) => new Date(ms).toISOString();
const barJson = (b: Bar) => ({
  timestamp: iso(b.timestamp),
  openPrice: String(b.open),
  highPrice: String(b.high),
  lowPrice: String(b.low),
  closePrice: String(b.close),
  volume: String(b.volume),
});

function candles(q: URLSearchParams, now: number) {
  const symbol = q.get('symbol') ?? '';
  const interval = q.get('interval') ?? '1d';
  const count = Math.max(1, Math.min(200, Number(q.get('count')) || 200));
  const before = q.get('before') ? Date.parse(q.get('before')!) : Infinity;
  const all = interval === '1m'
    ? minuteBars(symbol, 600, Number.isFinite(before) ? Math.min(before, now) : now)
    : dailyBars(symbol, priceDay(marketOfSymbol(symbol), now));
  const older = all.filter((b) => b.timestamp < before);
  const page = older.slice(-count);
  const more = older.length > page.length;
  return { result: { candles: [...page].reverse().map(barJson), nextBefore: more && page.length ? iso(page[0].timestamp) : undefined } };
}

/** 그 시장 오늘 세션이 끝나는 시각(국내 20:00 KST · 미국 20:00 ET) */
const sessionEnd = (market: Market, day: string) => dayStart(market, day) + 20 * 3600_000;

function prices(q: URLSearchParams, now: number) {
  const symbols = (q.get('symbols') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return {
    result: symbols.map((symbol) => {
      const market = marketOfSymbol(symbol);
      const { today } = lastTwo(symbol, now);
      return {
        symbol,
        lastPrice: String(today.close),
        currency: market === 'KR' ? 'KRW' : 'USD',
        timestamp: iso(Math.min(now, sessionEnd(market, priceDay(market, now)))),
      };
    }),
  };
}

function rankings(q: URLSearchParams, now: number) {
  const market: Market = q.get('marketCountry') === 'KR' ? 'KR' : 'US';
  const symbols = [...dbBars.keys()].filter((s) => marketOfSymbol(s) === market).sort();
  const rows = symbols.map((symbol) => {
    const { today, base } = lastTwo(symbol, now);
    return { symbol, today, base, amount: today.close * today.volume };
  });
  const type = q.get('type') ?? 'MARKET_TRADING_AMOUNT';
  const rate = (r: (typeof rows)[number]) => r.today.close / r.base.close - 1;
  rows.sort((a, b) =>
    type === 'TOP_GAINERS' ? rate(b) - rate(a) : type === 'TOP_LOSERS' ? rate(a) - rate(b) : type === 'MARKET_TRADING_VOLUME' ? b.today.volume - a.today.volume : b.amount - a.amount,
  );
  return {
    result: {
      rankedAt: iso(now),
      rankings: rows.slice(0, 100).map((r, i) => ({
        rank: i + 1,
        symbol: r.symbol,
        currency: market === 'KR' ? 'KRW' : 'USD',
        price: { lastPrice: String(r.today.close), basePrice: String(r.base.close), changeRate: String(rate(r)) },
        tradingVolume: String(r.today.volume),
        tradingAmount: String(Math.round(r.amount)),
      })),
    },
  };
}

function priceLimits(q: URLSearchParams, now: number) {
  const symbol = q.get('symbol') ?? '';
  const market = marketOfSymbol(symbol);
  if (market !== 'KR') return { result: {} };
  // 장 마감(20:00) 뒤에는 다음 영업일의 상·하한가(기준가 = 가격 날 종가) — 토스와 같은 모양
  const { today, base } = lastTwo(symbol, now);
  const ref = now >= sessionEnd(market, priceDay(market, now)) ? today.close : base.close;
  const t = krTick(ref);
  return { result: { upperLimitPrice: String(Math.floor((ref * 1.3) / t) * t), lowerLimitPrice: String(Math.ceil((ref * 0.7) / t) * t) } };
}

function sessions(market: Market, day: string) {
  const at = (h: number, m = 0) => {
    const base = dayStart(market, day) + (h * 60 + m) * 60_000;
    return iso(base);
  };
  if (market === 'KR') {
    return {
      date: day,
      integrated: {
        preMarket: { startTime: at(8), singlePriceAuctionStartTime: at(8, 50), endTime: at(9) },
        regularMarket: { startTime: at(9), singlePriceAuctionStartTime: at(15, 20), endTime: at(15, 30) },
        afterMarket: { startTime: at(15, 30), singlePriceAuctionEndTime: at(15, 40), endTime: at(20) },
      },
    };
  }
  return {
    date: day,
    preMarket: { startTime: at(4), endTime: at(9, 30) },
    regularMarket: { startTime: at(9, 30), endTime: at(16) },
    afterMarket: { startTime: at(16), endTime: at(20) },
  };
}
function calendar(market: Market, q: URLSearchParams, now: number) {
  const day = q.get('date') ?? localParts(market, now).day;
  const today = isClosed(market, day) ? { date: day } : sessions(market, day);
  return { result: { today, previousBusinessDay: sessions(market, prevOpen(market, day)), nextBusinessDay: sessions(market, nextOpen(market, day)) } };
}

function orderbook(q: URLSearchParams, now: number) {
  const symbol = q.get('symbol') ?? '';
  const market = marketOfSymbol(symbol);
  const { today } = lastTwo(symbol, now);
  const step = market === 'KR' ? krTick(today.close) : 0.01;
  const level = (i: number, side: 1 | -1) => ({ price: String(roundPrice(market, today.close + side * step * i)), volume: String(100 * (11 - i)) });
  return { result: { timestamp: iso(now), asks: Array.from({ length: 10 }, (_, i) => level(i + 1, 1)), bids: Array.from({ length: 10 }, (_, i) => level(i, -1)) } };
}

function route(url: URL, now: number): { status: number; body: unknown } {
  const p = url.pathname;
  const q = url.searchParams;
  if (p === '/api/v1/candles') return { status: 200, body: candles(q, now) };
  if (p === '/api/v1/prices') return { status: 200, body: prices(q, now) };
  if (p === '/api/v1/rankings') return { status: 200, body: rankings(q, now) };
  if (p === '/api/v1/price-limits') return { status: 200, body: priceLimits(q, now) };
  if (p === '/api/v1/orderbook') return { status: 200, body: orderbook(q, now) };
  if (p === '/api/v1/exchange-rate') return { status: 200, body: { result: { rate: '1400' } } };
  if (p === '/api/v1/stocks/all') return { status: 200, body: { result: [] } };
  if (p === '/api/v1/accounts' || p === '/api/v1/holdings') return { status: 200, body: { result: [] } };
  const cal = p.match(/^\/api\/v1\/market-calendar\/(KR|US)$/);
  if (cal) return { status: 200, body: calendar(cal[1] as Market, q, now) };
  if (/^\/api\/v1\/stocks\/[^/]+\/investor-trading$/.test(p)) return { status: 200, body: { result: { nextUntil: null, records: [] } } };
  if (/^\/api\/v1\/stocks\/[^/]+$/.test(p)) return { status: 200, body: { result: {} } };
  return { status: 404, body: { error: { code: 'NOT_FOUND', message: `가짜 토스에 없는 주소: ${p}` } } };
}

// ───────── 시작(import 하면 바로) ─────────
function loadDb(): void {
  const dbPath = process.env.DB_PATH;
  if (!dbPath || !fs.existsSync(dbPath)) return;
  const Database = createRequire(import.meta.url)('better-sqlite3') as new (f: string, o: object) => {
    prepare(sql: string): { all(...a: unknown[]): unknown[]; get(...a: unknown[]): unknown };
  };
  const db = new Database(path.resolve(dbPath), { readonly: true, fileMustExist: true });
  holidayDb = db;
  try {
    const rows = db.prepare(`SELECT symbol, timestamp, open, high, low, close, volume FROM candles WHERE timeframe = '1d' ORDER BY symbol, timestamp`).all() as (Bar & { symbol: string })[];
    for (const r of rows) {
      const list = dbBars.get(r.symbol) ?? [];
      list.push({ timestamp: r.timestamp, open: r.open, high: r.high, low: r.low, close: r.close, volume: r.volume });
      dbBars.set(r.symbol, list);
    }
  } catch {
    // 표가 아직 없음(빈 사본) — 모든 종목을 만든 봉으로
  }
}

function guardFetch(): void {
  const real = globalThis.fetch;
  globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
    const u = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    let host = '';
    try {
      host = new URL(u).hostname;
    } catch {
      host = '';
    }
    if (REAL_TOSS_HOST.test(host)) {
      fakeTossStats.realBlocked += 1;
      throw new Error(`가짜 토스 시험 — 진짜 토스(${host})로 나가는 요청을 막았습니다`);
    }
    return real(input, init);
  }) as typeof fetch;
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  fakeTossStats.requests.push(url.pathname);
  const send = (status: number, body: unknown) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  if (!url.pathname.startsWith('/api/v1/')) {
    fakeTossStats.issueRequests += 1;
    return send(404, { error: '가짜 토스는 토큰을 발급하지 않습니다' });
  }
  if (req.headers.authorization !== `Bearer ${FAKE_ACCESS_TOKEN}`) return send(401, { error: { code: 'UNAUTHORIZED' } });
  try {
    const { status, body } = route(url, Date.now());
    send(status, body);
  } catch (e) {
    send(500, { error: e instanceof Error ? e.message : String(e) });
  }
});

loadDb();
guardFetch();
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
server.unref();

/** 가짜 토스 주소 · 가짜 공용 자리 */
export const FAKE_TOSS_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
export const FAKE_TOSS_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'as-faketoss-'));
/** 토스로 가는 주소인가(가짜 · 진짜) — 「토스 받기 실패」 를 흉내 내는 시험이 토스만 끊을 때 쓴다 */
export const isTossUrl = (u: string): boolean => {
  if (u.startsWith(FAKE_TOSS_BASE_URL)) return true;
  try {
    return REAL_TOSS_HOST.test(new URL(u).hostname);
  } catch {
    return false;
  }
};

const issuedAt = Date.now();
fs.writeFileSync(
  path.join(FAKE_TOSS_DIR, 'token.json'),
  JSON.stringify({ accessToken: FAKE_ACCESS_TOKEN, expiresAt: issuedAt + 7 * 86_400_000, issuedAt, seq: 1 }),
  { mode: 0o600 },
);

Object.assign(process.env, {
  TOSS_TOKEN_SOURCE: 'file',
  TOSS_COMMON_DIR: FAKE_TOSS_DIR,
  TOSS_BASE_URL: FAKE_TOSS_BASE_URL,
  TOSS_CLIENT_ID: '',
  TOSS_CLIENT_SECRET: '',
});

process.on('exit', () => {
  console.log(`가짜 토스: 요청 ${fakeTossStats.requests.length}번 · 발급 요청 ${fakeTossStats.issueRequests} · 진짜 토스 요청 ${fakeTossStats.realBlocked}`);
  fs.rmSync(FAKE_TOSS_DIR, { recursive: true, force: true });
});
