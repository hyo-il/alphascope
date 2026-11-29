/// <reference lib="dom" />
/**
 * 165차(v2.90.0) 1280 빠른 주문 · 계좌 카드 시험 — `npm run quickorderui:test` · ⚠️ `DB_PATH=<사본>` 으로만 돈다(맨 첫 import · DB 는 쓰지 않는다).
 *
 * 지시서 「꼭 지킬 동작」 줄마다(시험 이름 앞 [165-n]):
 * - 1 같은 주문 요청 — 1280 에서 [매수 | 매도] · [지정가 | 시장가] 를 고르고 단추 하나를 누른 확인 창 글 · 나간 요청(주소 · 몸)이
 *     `6063ab6` 의 옛 단추 넷(지정가 매도 · 지정가 매수 · 시장가 매도 · 시장가 매수)과 바이트까지 같다.
 *     기준 값은 고치기 전에 이 시험 `--record`(옛 단추 넷)로 적은 `scripts/fixtures/quickOrderUi/orders.json`.
 *     처음 고른 상태 = 「매수 · 지정가」 · 단추 바탕 매수 초록 · 매도 빨강(R3).
 * - 2 계좌 카드 숫자 — 1280 모아보기 카드의 현금 · 주식 = 같은 계좌 상세의 「현금」 · 「주식 평가액」.
 * - 3 시계 코드 — 옛 시계 주소 · 시계 설정 타입 이름이 src · server · scripts 에서 0(이 시험 파일의 찾는 글 제외) · `db/schema.sql` 바뀐 줄 0.
 * - 6 바뀐 서버 줄 — `6063ab6..` 에서 server · python 은 시계(B)만 · 주문 · 판단 · 계좌 계산 서버 파일 0.
 *
 * 화면은 이 시험이 띄운 Vite(5206)에 열고 `/api` 는 모두 가짜 응답(차트 = `fixtures/mobileChart/api.json` · 계좌 = `fixtures/mobileAccount/api.json`).
 * 쓰기는 주문(`POST /api/paper/orders`)만 받아 몸을 적고 가짜로 답한다 — 실제 주문 0 · 토스 0 · 서버로 가지 않음. 시계 고정.
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { chromium, type Browser, type Page } from 'playwright';
import { stockNamesReply } from './lib/stockNamesReply';
import { createBrowserStepGuard } from './lib/browserStepGuard';
import { chasuChanged, chasuPatch, type Chasu } from './lib/chasuRange';

const root = path.resolve(import.meta.dirname, '..');
const PORT = 5206;
const WEB = `http://127.0.0.1:${PORT}`;
const RECORD = process.argv.includes('--record');
const CHASU: Chasu = { base: '6063ab6', version: 'v2.90.0' };
const ORDERS_FILE = path.join(root, 'scripts/fixtures/quickOrderUi/orders.json');
const CHART_API: Record<string, unknown> = JSON.parse(fs.readFileSync(path.join(root, 'scripts/fixtures/mobileChart/api.json'), 'utf8'));
const ACCOUNT_API: Record<string, unknown> = JSON.parse(fs.readFileSync(path.join(root, 'scripts/fixtures/mobileAccount/api.json'), 'utf8'));
const FIXED = new Date('2026-11-27T05:00:00.000Z');
const CLIENT_VERSION = /version: '(v[\d.]+)'/.exec(fs.readFileSync(path.join(root, 'src/data/changelog.ts'), 'utf8'))?.[1] ?? '';
const DESK = { width: 1280, height: 1080 };
/** 옛 단추 넷을 누르던 차례(`mobilechart:test` 와 같음) — [고른 쪽, 고른 종류, 옛 단추 이름] */
const PAIRS: [string, string, string][] = [
  ['매도', '지정가', '지정가 매도'],
  ['매수', '지정가', '지정가 매수'],
  ['매도', '시장가', '시장가 매도'],
  ['매수', '시장가', '시장가 매수'],
];

const guard = createBrowserStepGuard();
let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = '') {
  guard.mark(name);
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? ` — ${detail}` : ''}`);
}

function replyFrom(api: Record<string, unknown>, u: string): unknown | undefined {
  const names = stockNamesReply(api, u);
  if (names) return names.json;
  if (u in api) return api[u];
  const p = u.split('?')[0];
  const k = Object.keys(api).find((x) => x.split('?')[0] === p);
  return k ? api[k] : undefined;
}

type Opened = { page: Page; ctx: Awaited<ReturnType<Browser['newContext']>>; orders: string[] };
async function open(browser: Browser, api: Record<string, unknown>, hash: string): Promise<Opened> {
  const ctx = await browser.newContext({ viewport: DESK });
  await ctx.addInitScript('window.__name = (f) => f');
  const page = await ctx.newPage();
  await page.clock.setFixedTime(FIXED);
  const orders: string[] = [];
  await page.route(/\/api\//, async (r) => {
    const req = r.request();
    const u = req.url().replace(WEB, '');
    if (u.startsWith('/api/auth/me')) return r.fulfill({ json: { ok: true } });
    if (u.startsWith('/api/version')) return r.fulfill({ json: { version: CLIENT_VERSION, startedAt: '2026-11-25T00:00:00.000Z' } });
    if (req.method() === 'POST' && u === '/api/paper/orders') {
      orders.push(`${u} ${req.postData()}`);
      return r.fulfill({ json: { pending: true, order: { id: 1 } } });
    }
    if (req.method() !== 'GET') return r.fulfill({ status: 503, json: { error: '시험 — 쓰지 않음' } });
    const j = replyFrom(api, u);
    if (j !== undefined) return r.fulfill({ json: j });
    return r.fulfill({ status: 503, json: { error: '시험 — 없음' } });
  });
  await guard.step(`페이지 열기(${hash})`, () => page.goto(`${WEB}/${hash}`));
  await page.waitForTimeout(2500);
  return { page, ctx, orders };
}

/** 확인 창 글 + 확인 누름 → 나간 주문 몸 */
async function confirmOrder(o: Opened): Promise<{ text: string; body: string }> {
  const dlg = o.page.getByRole('dialog').last();
  await dlg.waitFor({ timeout: 5000 });
  const text = (await dlg.innerText()).replace(/\s+/g, ' ').trim();
  const before = o.orders.length;
  await guard.step('확인 창 주문', () => dlg.getByRole('button', { name: /주문$/ }).click({ timeout: 5000 }));
  await o.page.waitForTimeout(1200);
  return { text, body: o.orders.slice(before).join('\n') };
}

const cssColor = (page: Page, name: string) =>
  page.evaluate((n) => {
    const d = document.createElement('div');
    d.className = n;
    document.body.appendChild(d);
    const c = n.startsWith('text-') ? getComputedStyle(d).color : getComputedStyle(d).backgroundColor;
    d.remove();
    return c;
  }, name);

const { createServer } = await import('vite');
const vite = await guard.step('Vite 띄우기', async () => {
  const v = await createServer({ root, configFile: path.join(root, 'vite.config.ts'), logLevel: 'error', server: { host: '127.0.0.1', port: PORT, strictPort: true, hmr: false } });
  await v.listen();
  return v;
});
const browser = await guard.step('브라우저 띄우기', () => chromium.launch({ channel: 'chrome' }));

try {
  // ───────── 1 같은 주문 요청 ─────────
  {
    const o = await open(browser, CHART_API, '#/home');
    await guard.step('애플 고르기', () => o.page.getByRole('button', { name: /애플/ }).first().click({ timeout: 8000 }));
    await o.page.waitForTimeout(3500);
    const got: Record<string, { text: string; body: string }> = {};
    if (RECORD) {
      // 기준(6063ab6 — 옛 단추 넷)
      for (const [, , name] of PAIRS) {
        await guard.step(`옛 단추 ${name}`, () => o.page.getByRole('button', { name, exact: true }).click({ timeout: 5000 }));
        got[name] = await confirmOrder(o);
      }
      fs.mkdirSync(path.dirname(ORDERS_FILE), { recursive: true });
      fs.writeFileSync(ORDERS_FILE, `${JSON.stringify(got, null, 2)}\n`);
      check('[165-1] 기준 적기 — 옛 단추 넷의 확인 창 글 · 요청 4건', Object.values(got).every((g) => g.body.length > 0 && g.text.length > 0), JSON.stringify(got).slice(0, 300));
    } else {
      const want: Record<string, { text: string; body: string }> = JSON.parse(fs.readFileSync(ORDERS_FILE, 'utf8'));
      const sideGroup = o.page.getByRole('radiogroup', { name: '매수 · 매도' });
      const typeGroup = o.page.getByRole('radiogroup', { name: '주문 종류' });
      const firstSide = await sideGroup.getByRole('radio', { checked: true }).innerText();
      const firstType = await typeGroup.getByRole('radio', { checked: true }).innerText();
      check('[165-1] 처음 고른 상태 = 매수 · 지정가 · 주문 단추 「지정가 매수」 하나', firstSide.trim() === '매수' && firstType.trim() === '지정가' && (await o.page.getByRole('button', { name: '지정가 매수', exact: true }).count()) === 1, `${firstSide} · ${firstType}`);
      const oldLeft = await Promise.all(['지정가 매도', '시장가 매도', '시장가 매수'].map((n) => o.page.getByRole('button', { name: n, exact: true }).count()));
      check('[165-1] 1280 옛 단추 넷 없음(처음 상태에서 다른 세 이름의 단추 0)', oldLeft.every((n) => n === 0), oldLeft.join(','));
      const buy = await cssColor(o.page, 'bg-bullish');
      const sell = await cssColor(o.page, 'bg-bearish');
      const fg = await cssColor(o.page, 'text-bg-primary');
      for (const [side, type, name] of PAIRS) {
        await sideGroup.getByRole('radio', { name: side }).click();
        await typeGroup.getByRole('radio', { name: type }).click();
        await o.page.waitForTimeout(400);
        const btn = o.page.getByRole('button', { name, exact: true });
        const look = await btn.evaluate((e) => ({ bg: getComputedStyle(e).backgroundColor, fg: getComputedStyle(e).color }));
        const color = side === '매수' ? buy : sell;
        check(`[165-1] ${name} — 단추 글 그대로 · 바탕 ${side === '매수' ? '초록' : '빨강'} · 글 bg-primary(R3)`, look.bg === color && look.fg === fg, JSON.stringify({ look, color, fg }));
        await guard.step(`1280 ${name}`, () => btn.click({ timeout: 5000 }));
        got[name] = await confirmOrder(o);
        const w = want[name];
        check(`[165-1] ${side} · ${type} = 6063ab6 [${name}] — 나간 요청(주소 · 몸) · 확인 창 글 바이트까지 같음`, Boolean(w) && got[name].body.length > 0 && got[name].body === w.body && got[name].text === w.text, `지금: ${got[name].body} | ${got[name].text.slice(0, 120)} ── 기준: ${w?.body} | ${w?.text.slice(0, 120)}`);
      }
      check('[165-1] 주문 요청은 가짜로만 4건(서버 · 토스로 가지 않음)', o.orders.length === 4, String(o.orders.length));
    }
    await o.ctx.close();
  }

  if (!RECORD) {
    // ───────── 2 계좌 카드 숫자 = 계좌 상세 ─────────
    {
      const o = await open(browser, ACCOUNT_API, '#/portfolio/paper');
      const card = o.page.getByRole('button', { name: /모의 투자 계좌/ }).first();
      await guard.step('계좌 카드 기다리기', () => card.waitFor({ timeout: 10_000 }));
      const cardCash = (await card.getByTestId('card-cash').innerText()).trim();
      const cardStock = (await card.getByTestId('card-stock').innerText()).trim();
      const cols = await o.page.evaluate(() => {
        const grid = document.querySelector('[data-testid="accounts-grid"]');
        return grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').length : 0;
      });
      check('[165-2] 1280 모아보기 카드 격자 3칸', cols === 3, String(cols));
      await guard.step('계좌 상세 열기', () => card.click({ timeout: 5000 }));
      await o.page.waitForTimeout(2500);
      const detailCash = (await o.page.getByTestId('detail-현금').innerText()).trim();
      const detailStock = (await o.page.getByTestId('detail-주식 평가액').innerText()).trim();
      check('[165-2] 카드 현금 = 상세 「현금」', cardCash.length > 0 && cardCash === detailCash, `${cardCash} / ${detailCash}`);
      check('[165-2] 카드 주식 = 상세 「주식 평가액」', cardStock.length > 0 && cardStock === detailStock, `${cardStock} / ${detailStock}`);
      await o.ctx.close();
    }

    // ───────── 3 시계 코드 · 6 바뀐 서버 줄 ─────────
    {
      const NEEDLE = ['settings', 'clock'].join('/');
      const NEEDLE2 = ['Clock', 'Setting'].join('');
      const rg = spawnSync('git', ['grep', '-n', '-E', `${NEEDLE}|${NEEDLE2}`, '--', 'src', 'server', 'scripts'], { cwd: root, encoding: 'utf8' });
      const hits = rg.stdout.split('\n').filter(Boolean);
      check('[165-3] 「settings/clock」 · 「ClockSetting」 이 src · server · scripts 에서 0', hits.length === 0, hits.slice(0, 5).join(' / '));
      const schema = chasuPatch(root, CHASU, ['db/schema.sql']);
      check('[165-3] db/schema.sql(app_settings 표 정의) 바뀐 줄 0', schema.trim() === '', schema.slice(0, 200));
      const serverFiles = chasuChanged(root, CHASU, ['server', 'python']);
      const allowed = new Set(['server/clockSetting.ts', 'server/index.ts']);
      check('[165-6] server · python 바뀐 파일은 시계(B)만 — server/clockSetting.ts · server/index.ts', serverFiles.every((f) => allowed.has(f)), serverFiles.join(' '));
      const indexPatch = chasuPatch(root, CHASU, ['server/index.ts']);
      const changedLines = indexPatch.split('\n').filter((l) => /^[+-]/.test(l) && !/^(\+\+\+|---)/.test(l));
      check('[165-6] server/index.ts 바뀐 줄은 모두 시계(지운 줄만 · 더한 줄 0)', changedLines.every((l) => l.startsWith('-')) && changedLines.some((l) => l.includes(NEEDLE) || l.includes('clockSetting')), changedLines.slice(0, 4).join(' / '));
    }
  }
} catch (e) {
  check('실패: 예외', false, String(e).slice(0, 400));
}

await guard.step('브라우저 닫기', () => browser.close());
await guard.step('Vite 닫기', () => vite.close());
console.log(`\n1280 빠른 주문 · 계좌 카드 시험${RECORD ? '(기준 적기)' : ''} — 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
