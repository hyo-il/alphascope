/**
 * 매수 · 매도 버튼 색 시험(118-1차 · v2.66.1) — `npm run ordercolor:test` · ⚠️ `DB_PATH=<사본>` 으로만 돈다(맨 첫 import · DB 는 쓰지 않는다).
 *
 * 118-1차 지시서 「꼭 지킬 동작」 1 · 2 · 4 를 확인한다(시험 이름 앞의 [색-n] — 3 은 그 화면을 v2.93.0 에 지워 빠짐). 소스 검사 + Vite + Playwright, `/api` 는 모두 `page.route` 가짜(만든 값) — 구글 · 토스 · 서버 호출 0 · 주문 0.
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import { testPort } from './lib/testServerEnv';
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type Locator, type Page } from 'playwright';
import { createBrowserStepGuard } from './lib/browserStepGuard';
import { settle } from './lib/settle';

const root = path.resolve(import.meta.dirname, '..');
const PORT = testPort(5189); // 함께 돌리기 자리마다 다른 포트(lib/testServerEnv)
const WEB = `http://127.0.0.1:${PORT}`;
/** 155차(v2.81.0) — 매수 초록 · 매도 빨강 바탕 위 글 = --color-bg-primary */
const BG_PRIMARY = 'rgb(20, 20, 20)';
const BULLISH = 'rgb(51, 196, 99)';
const BEARISH = 'rgb(255, 91, 91)';

const guard = createBrowserStepGuard();
let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = '') {
  guard.mark(name);
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? ` — ${detail}` : ''}`);
}

const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

/** 소스 폴더의 파일 전부(상대 경로 · 내용) */
function sources(dir: string): { file: string; text: string }[] {
  return fs.readdirSync(path.join(root, dir), { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.tsx?$/.test(f))
    .map((f) => ({ file: `${dir}/${f}`, text: read(`${dir}/${f}`) }));
}

// ── 소스 검사 ──
const panel = read('src/components/chart/QuickOrderPanel.tsx');
/** 주문 단추 하나(v2.91.0 — 모든 크기) — 고른 쪽이 매수면 공용 Button `buy`, 매도면 `sell`(색 정의 `ORDER_*_COLOR` 한 곳) */
const orderButtonBlock = (() => {
  const start = panel.indexOf('const orderButton = (');
  return start < 0 ? '' : panel.slice(start, panel.indexOf('</Button>', start));
})();
check('[색-1] 주문 단추 하나 — 매수 = Button buy(ORDER_BUY_COLOR) · 매도 = Button sell(ORDER_SELL_COLOR)', orderButtonBlock.includes("variant={pickSide === 'BUY' ? 'buy' : 'sell'}"), orderButtonBlock.slice(0, 200));
check('[색-1] 빠른 주문에 직접 그린 <button> 0(꺼짐 disabled:opacity-40 · 굵기는 공용 Button 한 곳)', !panel.includes('<button'));

/** 118-1차 전(9f64c61) 네 단추의 막힘 조건 — 단추 하나의 `orderDisabled` 가 같은 식을 고른 쪽 · 종류로 쓴다 */
const DISABLED_LINES = [
  `? busy || !price || !limitPrice || (side === 'BUY' ? buyQuantity : sellQuantity) <= 0`,
  `: busy || !price || (side === 'BUY' ? marketBuyQuantity : marketSellQuantity) <= 0;`,
];
const disabledBlock = panel.slice(panel.indexOf('const orderDisabled = '), panel.indexOf('const orderDisabled = ') + 400);
check('[색-2] 주문 단추 막힘 조건 = 9f64c61 네 단추 식(지정가: 가격 칸 · 수량 / 시장가: 현재가 수량) · 누름 = order(pickSide, pickType)', DISABLED_LINES.every((l) => disabledBlock.includes(l)) && orderButtonBlock.includes('onClick={() => order(pickSide, pickType)}') && orderButtonBlock.includes('disabled={orderDisabled(pickSide, pickType)}'), disabledBlock.slice(0, 300));

const allSrc = sources('src');
const defined = (needle: string) => allSrc.filter((s) => s.text.includes(needle)).map((s) => s.file);
check('[색-4] 빠른 주문 매수 색 글자(bg-bullish text-bg-primary)는 tokens.ts 한 곳', defined('bg-bullish text-bg-primary').join() === 'src/components/ui/tokens.ts', defined('bg-bullish text-bg-primary').join());
check('[색-4] 빠른 주문 매도 색 글자(bg-bearish text-bg-primary)는 tokens.ts 한 곳(확인 창 위험 단추 Button danger 는 따로)', defined('bg-bearish text-bg-primary').every((f) => f === 'src/components/ui/tokens.ts' || f === 'src/components/ui/Button.tsx') && defined('bg-bearish text-bg-primary').includes('src/components/ui/tokens.ts'), defined('bg-bearish text-bg-primary').join());
const orderFiles = panel;
check('[색-4] 주문 버튼에 bg-bearish/15 · bg-accent/15 글자 0곳', !orderFiles.includes('bg-bearish/15') && !orderFiles.includes('bg-accent/15'));
const button = read('src/components/ui/Button.tsx');
check('[색-4] 공용 Button 의 buy · sell 이 같은 정의를 씀', button.includes('buy: ORDER_BUY_COLOR') && button.includes('sell: ORDER_SELL_COLOR'));


const playwrightTests = ['scripts/orderButtonColorSelfTest.ts'].map(read);
check('[121-8] Playwright 시험(이 시험)이 브라우저 띄우기 · 닫기를 공용 시간 제한(browserStepGuard) 안에서', playwrightTests.every((t) => t.includes("guard.step('브라우저 띄우기'") && t.includes("guard.step('브라우저 닫기'") && t.includes('guard.mark(name)')));

// ── 화면 ──
const look = (l: Locator) => l.evaluate((el) => {
  const s = getComputedStyle(el);
  return { bg: s.backgroundColor, color: s.color, opacity: s.opacity, height: el.getBoundingClientRect().height, weight: s.fontWeight };
});

async function newPage(browser: Browser, viewport = { width: 1440, height: 900 }, touch = false) {
  const ctx = await browser.newContext(touch ? { viewport, isMobile: true, hasTouch: true } : { viewport });
  const page = await ctx.newPage();
  await page.route(/\/api\//, (r) => (r.request().url().includes('/api/auth/me') ? r.fulfill({ json: { ok: true } }) : r.fulfill({ status: 503, json: { error: '시험 — 없음' } })));
  return { page, ctx };
}

/**
 * 차트 화면의 빠른 주문(패드 1133 × 744 — 차트 오른쪽 칸) — `held` 주를 가진 계좌 · 현재가 `price`(null = 시세 없음 → 단추 꺼짐).
 * v2.91.0 부터 모든 크기가 [매수 | 매도] · [지정가 | 시장가] 를 고른 뒤 단추 하나(1280 · 402 색은 `quickorderui:test` · `designrules:test`).
 */
async function openQuickOrder(browser: Browser, price: number | null, held: number) {
  const { page, ctx } = await newPage(browser, { width: 1133, height: 744 }, true);
  const account = { id: 1, name: '시험 계좌', initialBalance: 100_000, currentCash: 100_000, currency: 'USD', commissionRate: 0.001, slippageRate: 0.001, createdAt: '2026-11-01T00:00:00.000Z', isActive: true };
  const position = { symbol: 'AAPL', name: 'Apple', quantity: held, averagePrice: 90, currency: 'USD', currentPrice: price ?? 90 };
  await page.route('**/api/paper/accounts', (r) => r.fulfill({ json: { accounts: [account] } }));
  await page.route('**/api/paper/accounts/1**', (r) => r.fulfill({ json: { account, positions: held > 0 ? [position] : [], orderable: 100_000, usdKrw: 1400 } }));
  await page.route('**/api/paper/orders**', (r) => r.fulfill({ json: { orders: [] } }));
  if (price != null) await page.route('**/api/prices?**', (r) => r.fulfill({ json: { price: { close: price } } }));
  await guard.step('페이지 열기(#/chart)', () => page.goto(`${WEB}/#/chart`));
  const storeUrl = '/src/store/appStore.ts';
  await guard.step('종목 고르기(AAPL)', () => page.evaluate(async (url) => {
    const m = (await import(/* @vite-ignore */ url)) as { useAppStore: { getState: () => { setSymbol: (s: string) => void } } };
    m.useAppStore.getState().setSymbol('AAPL');
  }, storeUrl));
  await guard.step('버튼 찾기(지정가 매수 — 처음 고른 상태)', () => page.getByRole('button', { name: '지정가 매수', exact: true }).waitFor({ timeout: 30_000 }));
  return { page, ctx };
}

/** [매수 | 매도] · [지정가 | 시장가] 를 고른 뒤의 주문 단추(글 = 「지정가 매도」 등) */
async function pickOrderButton(page: Page, label: string): Promise<Locator> {
  const [type, side] = label.split(' ');
  await page.getByRole('radiogroup', { name: '매수 · 매도' }).getByRole('radio', { name: side }).click();
  await page.getByRole('radiogroup', { name: '주문 종류' }).getByRole('radio', { name: type }).click();
  return page.getByRole('button', { name: label, exact: true });
}
const ORDER_LABELS = ['지정가 매도', '지정가 매수', '시장가 매도', '시장가 매수'];
/** 시세 · 보유를 받아 버튼 상태가 정해질 때까지 기다린다 */
async function waitEnabled(l: Locator) {
  const t0 = Date.now();
  while (await l.isDisabled()) {
    if (Date.now() - t0 > 15_000) throw new Error('버튼이 켜지지 않음');
    await new Promise((ok) => setTimeout(ok, 100));
  }
}

const { createServer } = await import('vite');
const vite = await guard.step('Vite 띄우기', async () => {
  const v = await createServer({ root, configFile: path.join(root, 'vite.config.ts'), logLevel: 'error', server: { host: '127.0.0.1', port: PORT, strictPort: true, hmr: false } });
  await v.listen();
  return v;
});
const browser = await guard.step('브라우저 띄우기', () => chromium.launch({ channel: 'chrome' }));
try {
  // ── 빠른 주문 — 켜진 단추(넷을 차례로 골라 잼) ──
  const on = await openQuickOrder(browser, 100, 3);
  const lookOf: Record<string, Awaited<ReturnType<typeof look>>> = {};
  for (const l of ORDER_LABELS) {
    const b = await pickOrderButton(on.page, l);
    await waitEnabled(b);
    await on.page.waitForTimeout(300); // transition-colors 가 끝나게
    lookOf[l] = await look(b);
  }
  const [limitSell, limitBuy, marketSell, marketBuy] = ORDER_LABELS.map((l) => lookOf[l]);
  check('[색-1] 지정가 매도 · 시장가 매도 계산된 배경 같음', limitSell.bg === marketSell.bg, `${limitSell.bg} / ${marketSell.bg}`);
  check('[색-1] 지정가 매수 · 시장가 매수 계산된 배경 같음', limitBuy.bg === marketBuy.bg, `${limitBuy.bg} / ${marketBuy.bg}`);
  check('[119-9] 시장가 글자 굵기 = 지정가(500)', [limitSell, marketSell, limitBuy, marketBuy].every((b) => b.weight === '500'), [limitSell, marketSell, limitBuy, marketBuy].map((b) => b.weight).join(','));
  check('[색-1] 매수 · 매도 배경은 서로 다름 — 매수 초록(bullish) · 매도 빨강(bearish)', limitBuy.bg !== limitSell.bg && limitBuy.bg === BULLISH && limitSell.bg === BEARISH, `${limitBuy.bg} / ${limitSell.bg}`);
  check('[색-1] 넷 모두 bg-primary 글자', [limitSell, marketSell, limitBuy, marketBuy].every((s) => s.color === BG_PRIMARY));
  check('[색-1] 켜진 단추는 옅지 않음(opacity 1)', [limitSell, marketSell, limitBuy, marketBuy].every((s) => s.opacity === '1'));
  await on.ctx.close();

  // ── 빠른 주문 — 꺼진 단추(시세 없음 · 넷을 차례로 골라 잼) ──
  const off = await openQuickOrder(browser, null, 0);
  await settle(off.page, 800);
  const offButtons: { disabled: boolean; opacity: string }[] = [];
  for (const l of ORDER_LABELS) {
    const b = await pickOrderButton(off.page, l);
    await off.page.waitForTimeout(300);
    offButtons.push({ disabled: await b.isDisabled(), ...(await look(b)) });
  }
  check('[색-1] 꺼진 단추만 옅음(opacity 0.4)', offButtons.every((s) => s.disabled && s.opacity === '0.4'), JSON.stringify(offButtons.map((s) => s.opacity)));
  await off.ctx.close();
} finally {
  await guard.step('브라우저 닫기', () => browser.close());
  await guard.step('Vite 닫기', () => vite.close());
  guard.stop();
}
console.log(`\n결과: PASS ${pass} · FAIL ${fail}`);
process.exit(fail > 0 ? 1 : 0);
