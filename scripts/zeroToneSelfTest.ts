/**
 * 보합 색 시험(v2.92.3) — `npm run zerotone:test` · ⚠️ `DB_PATH=<사본>` 으로만 돈다(맨 첫 import · DB 는 쓰지 않는다 · 서버 · 화면 없음).
 *
 * 지시서 「꼭 지킬 동작」 1 · 2:
 * 1. 등락 색 · 부호는 **보이는 숫자** 기준 — 반올림해 0 이면 보합 색(`text-text-secondary`) · 부호 없음(`shownSign` · `changeColor` · `formatSigned` · `formatSignedMoney`).
 * 2. 판단 한 곳 — `src` 에 0 과 직접 비교해 상승 · 하락 색을 칠하는 식이 없다(`changeColor` · `shownSign` 만).
 * v2.92.4 「꼭 지킬 동작」 1:
 * 3. 보합 모양 하나 — 0 일 때 다른 색을 쓰던 곳(성과 카드 · 계좌 「총 손익」 · 종목 탐색 · 시장 카드 · 백테스트 결과)도 `changeColor` 회색.
 * 4. 시장 카드 · 시장 띠 등락 글 — `formatSigned` 한 곳(`marketChangeText.ts`) · 화면 파일에 `toFixed` 로 만든 등락 글 없음.
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import fs from 'node:fs';
import path from 'node:path';
import { changeColor, formatPercent, formatSigned, formatSignedMoney, shownSign } from '../src/utils/formatters';
import { priceChangeText } from '../src/components/chart/priceChange';
import { marketCardChangeText, marketRateText } from '../src/components/market/marketChangeText';
import type { Price } from '../src/types/toss';

const root = path.resolve(import.meta.dirname, '..');
let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = '') {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? ` — ${detail}` : ''}`);
}

const FLAT = 'text-text-secondary';
const UP = 'text-bullish';
const DOWN = 'text-bearish';

// ───────── 1. 보이는 숫자 기준 ─────────
for (const [v, digits, text, tone] of [
  [-0.004, 2, '0.00%', FLAT],
  [0.004, 2, '0.00%', FLAT],
  [-0.006, 2, '−0.01%', DOWN],
  [0.006, 2, '+0.01%', UP],
  [0, 2, '0.00%', FLAT],
  [-0, 2, '0.00%', FLAT],
  [-0.04, 1, '0.0%', FLAT],
  [0.04, 1, '0.0%', FLAT],
  [-0.06, 1, '−0.1%', DOWN],
  [0, 1, '0.0%', FLAT],
  [-0.4, 0, '0%', FLAT],
  [0.4, 0, '0%', FLAT],
  [-0.6, 0, '−1%', DOWN],
  [0.6, 0, '+1%', UP],
  [0, 0, '0%', FLAT],
] as const) {
  const gotText = formatSigned(v, digits, '%');
  const gotTone = changeColor(v, digits);
  check(`[1] ${v} (소수 ${digits}자리) → 「${text}」 · ${tone}`, gotText === text && gotTone === tone, `${gotText} · ${gotTone}`);
}
check('[1] formatPercent(−0.004) = 「0.00%」 · 부호 없음', formatPercent(-0.004) === '0.00%', formatPercent(-0.004));
check('[1] 돈 — 달러 −$0.004 → 「$0.00」 · 원화 −₩0.4 → 「₩0」(부호 없음)', formatSignedMoney(-0.004, 'USD') === '$0.00' && formatSignedMoney(-0.4, 'KRW') === '₩0', `${formatSignedMoney(-0.004, 'USD')} · ${formatSignedMoney(-0.4, 'KRW')}`);
check('[1] 돈 — 원화 −₩0.6 → 「−₩1」 · 달러 +$0.006 → 「+$0.01」', formatSignedMoney(-0.6, 'KRW') === '−₩1' && formatSignedMoney(0.006, 'USD') === '+$0.01');
check('[1] 「%p」 도 같은 규칙 — −0.004 → 「0.00%p」', formatSigned(-0.004, 2, '%p') === '0.00%p');
check('[1] 값 없음 — changeColor(null) = 「」 · none 을 주면 그 색', changeColor(null) === '' && changeColor(undefined, 2, { none: 'text-text-muted' }) === 'text-text-muted');
check('[1] 값 없음 색(none)을 줘도 보합은 회색 — 0 일 때 none 색을 쓰지 않음', changeColor(-0.001, 2, { none: 'text-text-primary' }) === FLAT && changeColor(-0.01, 2, { none: 'text-text-primary' }) === DOWN);
{
  const live = { change: -0.4, changeRate: -0.004 } as Price;
  const kr = priceChangeText(live, 'KRW');
  const us = priceChangeText({ change: -0.004, changeRate: -0.004 } as Price, 'USD');
  check('[1] 차트 머리 등락 글 — 원화 −0.4원 → 「0 (0.00%)」 · 달러 −$0.004 → 「0.00 (0.00%)」', kr === '0 (0.00%)' && us === '0.00 (0.00%)', `${kr} · ${us}`);
  check('[1] 차트 머리 색 — 원화 −0.4원(정수 표시) = 보합 · −0.6원 = 하락', changeColor(-0.4, 0) === FLAT && changeColor(-0.6, 0) === DOWN);
}
{
  // 색과 부호 글자가 늘 같은 판단인지 — 여러 값 · 자릿수로 훑는다
  let bad = '';
  for (let i = 0; i < 20000 && !bad; i++) {
    const digits = i % 3;
    const v = (Math.sin(i * 12.9898) * 43758.5453) % 1 * 10 ** (1 - (i % 5));
    const t = formatSigned(v, digits);
    const tone = changeColor(v, digits);
    const want = t.startsWith('−') ? DOWN : t.startsWith('+') ? UP : FLAT;
    if (tone !== want || shownSign(v, digits) !== (want === DOWN ? -1 : want === UP ? 1 : 0)) bad = `${v} (${digits}) → ${t} · ${tone}`;
  }
  check('[1] 색 · 부호 글자 · shownSign 이 늘 같은 판단(값 2만 개)', bad === '', bad);
}

// ───────── 3. 보합 모양 하나(v2.92.4 「꼭 지킬 동작」 1 ①) ─────────
{
  // 0 일 때 본문 색 · 흐린 색 · 색 없음을 쓰던 곳 — 모두 changeColor 의 회색을 받는다(화면마다 보합 색을 바꾸는 옵션이 없다)
  const PLACES: [string, string, RegExp][] = [
    ['성과 카드', 'src/components/paper-trading/PerformanceStats.tsx', /const tone = \(value: number \| null \| undefined\) => changeColor\(value, 2, \{ none: 'text-text-primary' \}\);/],
    ['계좌 「총 손익」', 'src/components/paper-trading/PaperTradingDashboard.tsx', /tone: changeColor\(detail\.totalPnl, moneyDigits\(currency\)\),/],
    ['종목 탐색', 'src/components/common/StockExplorer.tsx', /const tone = changeColor\(rate, 2, \{ none: 'text-text-muted' \}\);/],
    ['시장 카드', 'src/components/market/MarketCard.tsx', /const color = changeColor\(changePercent, 2, \{ none: 'text-text-muted' \}\);/],
    ['백테스트 결과', 'src/components/backtest/CustomResult.tsx', /const tone = \(v: number \| null \| undefined\) => changeColor\(v\);/],
  ];
  for (const [name, rel, re] of PLACES) {
    check(`[3] ${name} — 0 일 때 changeColor 회색(보합 색 따로 주지 않음)`, re.test(fs.readFileSync(path.join(root, rel), 'utf8')), rel);
  }
  // 각 자리에서 쓰는 옵션 그대로 0 · −0.004 를 넣으면 회색
  for (const opt of [{ none: 'text-text-primary' }, { none: 'text-text-muted' }, {}]) {
    check(`[3] changeColor(0 · −0.004 · +0.004, ${JSON.stringify(opt)}) = ${FLAT}`, [0, -0.004, 0.004].every((v) => changeColor(v, 2, opt) === FLAT));
  }
  const cc = fs.readFileSync(path.join(root, 'src/utils/formatters.ts'), 'utf8');
  const body = /export function changeColor[\s\S]*?\n\}/.exec(cc)?.[0] ?? '';
  check('[3] changeColor 에 보합 색을 바꾸는 옵션(flat) 없음', body !== '' && !/flat/.test(body), body);
}

// ───────── 4. 시장 카드 · 시장 띠 등락 글(v2.92.4 「꼭 지킬 동작」 1 ②) ─────────
for (const [v, text] of [
  [-0.004, '0.00%'],
  [1.234, '+1.23%'],
  [-1.236, '−1.24%'],
] as const) {
  const strip = marketRateText(v);
  const card = marketCardChangeText(null, v);
  check(`[4] 시장 띠 · 시장 카드 ${v}% → 「${text}」`, strip === text && card.endsWith(`(${text})`), `${strip} · ${card}`);
}
check('[4] 시장 카드 줄 꼴 — 금액 부호도 보이는 등락률 기준 「+12.35 (+1.23%)」 · 「−5.00 (−1.24%)」 · 「0.40 (0.00%)」',
  marketCardChangeText(12.345, 1.234) === '+12.35 (+1.23%)' && marketCardChangeText(-5, -1.236) === '−5.00 (−1.24%)' && marketCardChangeText(-0.4, -0.004) === '0.40 (0.00%)',
  `${marketCardChangeText(12.345, 1.234)} · ${marketCardChangeText(-5, -1.236)} · ${marketCardChangeText(-0.4, -0.004)}`);
{
  let bad = '';
  for (let i = 0; i < 20000 && !bad; i++) {
    const v = ((Math.sin(i * 12.9898) * 43758.5453) % 1) * 10 ** (1 - (i % 4));
    if (marketRateText(v) !== formatSigned(v, 2, '%') || changeColor(v) !== (marketRateText(v).startsWith('−') ? DOWN : marketRateText(v).startsWith('+') ? UP : FLAT)) bad = `${v} → ${marketRateText(v)}`;
  }
  check('[4] 시장 띠 글 = formatSigned(값, 2, 「%」) · 색과 부호가 같은 판단(값 2만 개)', bad === '', bad);
}
for (const rel of ['src/components/market/MarketCard.tsx', 'src/components/market/MarketStrip.tsx']) {
  const text = fs.readFileSync(path.join(root, rel), 'utf8');
  check(`[4] ${path.basename(rel)} — toFixed 로 등락 글을 만들지 않음`, !/toFixed\(/.test(text), rel);
}

// ───────── 2. 판단 한 곳 ─────────
{
  const files: string[] = [];
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.tsx?$/.test(e.name)) files.push(p);
    }
  };
  walk(path.join(root, 'src'));
  // 0 과 직접 비교해 상승 · 하락 색을 고르는 식(줄을 넘어도) — `formatters.ts` 의 판단 한 곳과 `shownSign(…) < 0` 처럼 그 판단을 거친 식은 빼고
  const DIRECT = /(?<!shownSign\([^()]*(?:\([^()]*\))?[^()]*\)\s*)(?:[<>]=?)\s*0\s*\)?\s*\?\s*(?:'|`)\s*text-(?:bullish|bearish)/g;
  const found: string[] = [];
  for (const f of files) {
    const rel = path.relative(root, f);
    if (rel === path.join('src', 'utils', 'formatters.ts')) continue;
    const text = fs.readFileSync(f, 'utf8');
    for (const m of text.matchAll(DIRECT)) found.push(`${rel}:${text.slice(0, m.index).split('\n').length}`);
  }
  check('[2] src 에 0 과 직접 비교해 등락 색을 칠하는 식 0(판단은 changeColor · shownSign 한 곳)', found.length === 0, found.join(' · '));
  const cc = fs.readFileSync(path.join(root, 'src/utils/formatters.ts'), 'utf8');
  check('[2] changeColor 는 shownSign 으로 판단', /export function changeColor[\s\S]*?shownSign\(value, digits\)/.test(cc));
}

console.log(`\n결과: ${pass}개 통과 / ${fail}개 실패`);
process.exit(fail ? 1 : 0);
