/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
/**
 * 162차 실험실 폰 · 패드(v2.87.0) 동작 시험(`npm run surgebuy:test`) — 지시서 「꼭 지킬 동작」 2 · 3 · 5.
 * 모양만 고치는 차수라 모양은 시험하지 않는다(사용자 결정 2026-11-28 — 디자인 점검 측정 · `desktop:test`). 동작(주문 요청 · 누르면 하는 일)만 본다.
 *
 * - 2: 402 급등 카드 [모의 매수] → 확인 창 글 · [매수] 가 보내는 요청(주소 · 방법 · 본문)이 1280 같은 카드와 바이트까지 같다.
 *      `/api` 는 모두 가짜 응답 — 주문(`POST /api/paper/orders`)도 여기서 받아 적기만 한다(사용자 서버 · 실제 주문 0).
 * - 3: 402 거래정지 카드를 누르면 1280 같은 줄의 종목 이름을 누른 것과 같은 일(주소 · 차트 종목) · 토스에 없는 종목 카드는 1280 처럼 아무 일도 없다.
 * - 5: 이번 차수 범위(`9ee74ce` → 지금)에서 급등 · 거래정지 · 모의 주문 서버 코드 0줄.
 *
 * 화면은 이 시험이 띄운 Vite(5205)에 연다 · 시계 고정(10:00 ET — 미국 정규장).
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Browser } from 'playwright';
import { createBrowserStepGuard } from './lib/browserStepGuard';
import { chasuChanged, chasuLabel, chasuUntracked, type Chasu } from './lib/chasuRange';
import { stockNamesReply } from './lib/stockNamesReply';
import { LAB_FIXED, SURGE_SETTINGS_REPLY } from './lib/desktopScenes';
import { rankingSample, usHaltsSample } from './fixtures/usHalts/screenSample';

const root = path.resolve(import.meta.dirname, '..');
const PORT = 5205;
const WEB = `http://127.0.0.1:${PORT}`;
const CHASU: Chasu = { base: '9ee74ce', version: 'v2.87.0' };
const json = (rel: string) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
const TABLE_API: Record<string, unknown> = json('scripts/fixtures/mobileTable/api.json');
const ACCOUNT_API: Record<string, unknown> = json('scripts/fixtures/mobileAccount/api.json');
const ACCOUNTS = ACCOUNT_API['/api/paper/accounts'] as { accounts: { id: number }[] };
const ACCOUNT_ID = ACCOUNTS.accounts[0].id;
/** 계좌 상세 — 현금 · 환율(만든 값) */
const DETAIL = { account: { ...ACCOUNTS.accounts[0], currentCash: 9_570_469 }, usdKrw: 1456.78 };
const NOW = Date.parse(LAB_FIXED);
const CLIENT_VERSION = /version: '(v[\d.]+)'/.exec(fs.readFileSync(path.join(root, 'src/data/changelog.ts'), 'utf8'))?.[1] ?? '';

const guard = createBrowserStepGuard();
let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = '') {
  guard.mark(name);
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? ` — ${detail}` : ''}`);
}

const PHONE = { width: 402, height: 874 };
const DESK = { width: 1280, height: 1080 };

/** 쓰기 요청 기록(주소 · 방법 · 본문) — 가짜 응답이 받아 적기만 한다 */
type Sent = { url: string; method: string; body: string };

async function open(browser: Browser, size: { width: number; height: number }, hash: string, sent: Sent[]) {
  const touch = size !== DESK;
  const ctx = await browser.newContext({ viewport: size, isMobile: touch, hasTouch: touch });
  await ctx.addInitScript('window.__name = (f) => f');
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(NOW));
  await page.route(/\/api\//, async (r) => {
    const req = r.request();
    const u = req.url().replace(WEB, '');
    if (req.method() !== 'GET') {
      sent.push({ url: u, method: req.method(), body: req.postData() ?? '' });
      if (u === '/api/paper/orders') return r.fulfill({ json: { ok: true } });
      return r.fulfill({ status: 503, json: { error: '시험 — 쓰지 않음' } });
    }
    if (u.startsWith('/api/version')) return r.fulfill({ json: { version: CLIENT_VERSION, startedAt: '2026-11-25T00:00:00.000Z' } });
    if (u === '/api/auth/me') return r.fulfill({ json: { loggedIn: true } });
    if (u === '/api/paper/accounts') return r.fulfill({ json: ACCOUNTS });
    if (u.startsWith(`/api/paper/accounts/${ACCOUNT_ID}`)) return r.fulfill({ json: DETAIL });
    if (u.startsWith('/api/surge/settings')) return r.fulfill({ json: SURGE_SETTINGS_REPLY });
    if (u.startsWith('/api/us-halts')) return r.fulfill({ json: usHaltsSample(NOW, true, 3) });
    if (u.startsWith('/api/rankings/live')) {
      const kind = new URL(u, WEB).searchParams.get('kind') === 'losers' ? 'losers' : 'gainers';
      return r.fulfill({ json: rankingSample(kind, NOW) });
    }
    const names = stockNamesReply(TABLE_API, u);
    if (names) return r.fulfill(names);
    if (u in TABLE_API) return r.fulfill({ json: TABLE_API[u] });
    return r.fulfill({ status: 503, json: { error: '시험 — 없음' } });
  });
  await guard.step(`페이지 열기(${size.width}×${size.height} ${hash})`, () => page.goto(`${WEB}/${hash}`));
  await page.waitForTimeout(3000);
  return { page, ctx };
}

/** 2 — 첫 카드 [모의 매수] → 확인 창 글 → [매수] → 보낸 요청 */
async function surgeBuy(browser: Browser, size: typeof PHONE) {
  const sent: Sent[] = [];
  const { page, ctx } = await open(browser, size, '#/surge/list', sent);
  const card = page.locator('article').filter({ has: page.getByRole('button', { name: '모의 매수' }) }).first();
  const symbol = (await card.locator('header').innerText()).replace(/\s+/g, ' ').trim();
  await guard.step(`[모의 매수] 누르기 ${size.width}`, () => card.getByRole('button', { name: '모의 매수' }).click({ timeout: 5000 }));
  const dialog = page.getByRole('dialog');
  await dialog.waitFor({ timeout: 5000 });
  const text = (await dialog.innerText()).replace(/\s+/g, ' ').trim();
  await guard.step(`확인 창 [매수] ${size.width}`, () => dialog.getByRole('button', { name: '매수', exact: true }).click({ timeout: 5000 }));
  await page.waitForTimeout(800);
  await ctx.close();
  return { symbol, text, sent };
}

/** 3 — 거래정지 카드(402) / 줄 종목 이름(1280) 누름 → 주소 · 차트 종목 */
async function haltPress(browser: Browser, size: typeof PHONE, symbol: string) {
  const sent: Sent[] = [];
  const { page, ctx } = await open(browser, size, '#/ushalts', sent);
  const before = await page.evaluate(() => location.hash);
  const target =
    size === DESK
      ? page.locator(`[data-halt-row="${symbol}"]`).first().locator('button, [aria-disabled="true"]').first()
      : // 토스에 있는 종목 = 카드 단추(`DataCard`) · 없는 종목 = 누를 수 없는 카드 자신(`aria-disabled`)
        page.locator(`[data-halt-card="${symbol}"] [role="button"], [data-halt-card="${symbol}"][aria-disabled="true"]`).first();
  const found = (await target.count()) > 0;
  if (found) await guard.step(`${symbol} 누르기 ${size.width}`, () => target.click({ timeout: 5000 }));
  await page.waitForTimeout(1500);
  const after = await page.evaluate(() => location.hash);
  // 차트 화면이면 위 종목 줄에 그 종목 — 본문 첫 줄 글자로 본다(같은 셈을 두 크기에)
  const shown = await page.evaluate((s) => document.body.innerText.includes(s), symbol);
  await ctx.close();
  return { found, before, after, shown, sent: sent.length };
}

async function main() {
  // 5 — 서버 코드 0줄(먼저 — 브라우저 없이)
  const server = chasuChanged(root, CHASU, ['server']);
  const untracked = chasuUntracked(root, CHASU, ['server']);
  check(`[5] 이번 차수(${chasuLabel(root, CHASU)}) 서버 코드 바뀐 파일 0`, server.length + untracked.length === 0, [...server, ...untracked].join(', '));

  const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], { cwd: root, stdio: 'ignore', detached: true });
  const stop = () => {
    try {
      process.kill(-vite.pid!, 'SIGTERM');
    } catch {
      /* 이미 끝남 */
    }
  };
  process.on('exit', stop);
  let browser: Browser | null = null;
  try {
    for (let i = 0; i < 60; i++) {
      const ok = await fetch(WEB).then((r) => r.ok).catch(() => false);
      if (ok) break;
      await new Promise((r) => setTimeout(r, 500));
    }
    browser = await guard.step('브라우저 띄우기', () => chromium.launch({ channel: 'chrome' }));

    // 2 — [모의 매수]
    const desk = await surgeBuy(browser, DESK);
    const phone = await surgeBuy(browser, PHONE);
    const orders = (s: Sent[]) => s.filter((x) => x.url === '/api/paper/orders');
    check('[2] 1280 [모의 매수] — 확인 창이 뜨고 주문 요청 1개', desk.text.includes('모의 매수') && orders(desk.sent).length === 1, `${desk.text} · ${JSON.stringify(desk.sent)}`);
    check('[2] 402 카드가 1280 과 같은 종목', phone.symbol === desk.symbol, `${phone.symbol} ≠ ${desk.symbol}`);
    check('[2] 402 확인 창 글 = 1280(바이트)', phone.text === desk.text, `\n  402 : ${phone.text}\n  1280: ${desk.text}`);
    check('[2] 402 보낸 요청(주소 · 방법 · 본문) = 1280(바이트)', JSON.stringify(phone.sent) === JSON.stringify(desk.sent), `\n  402 : ${JSON.stringify(phone.sent)}\n  1280: ${JSON.stringify(desk.sent)}`);
    check('[2] 주문 요청은 모의 주문 주소 하나뿐(사용자 서버로 가지 않음 — 가짜 응답이 받음)', phone.sent.length === 1 && phone.sent[0].url === '/api/paper/orders', JSON.stringify(phone.sent));

    // 3 — 거래정지 누름(토스에 있는 종목 · 없는 종목)
    for (const sym of ['TSLA', 'LGNM']) {
      const d = await haltPress(browser, DESK, sym);
      const p = await haltPress(browser, PHONE, sym);
      check(`[3] ${sym} 402 카드 · 1280 줄이 화면에 있음`, d.found && p.found, `1280 ${d.found} · 402 ${p.found}`);
      check(`[3] ${sym} 402 카드 누름 = 1280 줄 누름(주소 ${d.before} → ${d.after})`, p.before === d.before && p.after === d.after && p.shown === d.shown, JSON.stringify({ p, d }));
      if (sym === 'TSLA') check('[3] TSLA 누르면 거래정지 화면을 떠남(차트)', d.after !== d.before, `${d.before} → ${d.after}`);
      else check('[3] LGNM(토스에 없음) 누름 — 아무 일 없음', d.after === d.before && p.after === p.before, `${p.before} → ${p.after}`);
      check(`[3] ${sym} 쓰기 요청 0`, d.sent + p.sent === 0, `${d.sent} · ${p.sent}`);
    }
  } finally {
    await browser?.close();
    stop();
  }
  console.log(`\nsurgebuy:test — 통과 ${pass} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
