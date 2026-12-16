/// <reference lib="dom" />
/**
 * 1280 이상 제목 줄 「종목 찾기」 시험(`npm run titlesearch:test` · v2.89.0 · 테마 9-3 P2) — 지시서 「꼭 지킬 동작」 1 「검색이 사라지지 않음」.
 *
 * - 1280 × 1080(마우스)에서 홈(종목 없음) · 차트(NVDA 보던 중) · 기업 비교(NVDA 보던 중) 셋 × [누름 · ⌘K · Ctrl+K] 로 「애플」 → AAPL 을 고르면
 *   **주소 · 고른 종목(탭 제목 이름) · `/api/stocks/search` 요청**이 c25457c(v2.88.0) 의 옛 화면 안 검색칸으로 고른 기준값
 *   (`scripts/fixtures/titleSearch/baseline.json` — 고치기 전에 같은 장면 돌리기 `lib/titleSearchRun.ts` 로 적어 둠)과 같다.
 * - 모든 화면(메뉴 `NAV_GROUPS` 전부)에 제목 줄 52 · 「종목 찾기」 칸 260 · 시황 띠 40 이 있고, 홈 · 차트 · 기업 비교에 옛 화면 안 검색칸이 없다.
 * - 다른 창이 열려 있으면 ⌘K 가 창을 하나 더 열지 않는다.
 * `/api` 는 모두 가짜 응답(사용자 서버로 가지 않음) · 시계 고정 · 화면은 이 시험이 띄운 Vite(5204).
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import { testPort } from './lib/testServerEnv';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Page } from 'playwright';
import { createBrowserStepGuard } from './lib/browserStepGuard';
import { BASELINE_FILE, DESK, SCENES, runScene, typeAndChoose, type Result } from './lib/titleSearchRun';
import { NAV_GROUPS } from '../src/types/nav';
import { settle } from './lib/settle';

const root = path.resolve(import.meta.dirname, '..');
const PORT = testPort(5204); // 함께 돌리기 자리마다 다른 포트(lib/testServerEnv)
const WEB = `http://127.0.0.1:${PORT}`;
const BASE: { commit: string; scenes: Record<string, Result> } = JSON.parse(fs.readFileSync(BASELINE_FILE, 'utf8'));

/** `--summary` 면 통과 줄은 찍지 않는다(실패 줄 · 끝 요약만) */
const QUIET = process.argv.includes('--summary');
const guard = createBrowserStepGuard();
let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = '') {
  guard.mark(name);
  if (ok) pass++;
  else fail++;
  if (!ok || !QUIET) console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? ` — ${detail}` : ''}`);
}

/** 제목 줄 「종목 찾기」 창을 여는 세 길 */
const OPENERS: Record<string, (page: Page) => Promise<void>> = {
  누름: (page) => page.getByTestId('title-bar').getByRole('button', { name: '종목 찾기' }).click(),
  '⌘K': (page) => page.keyboard.press('Meta+k'),
  'Ctrl+K': (page) => page.keyboard.press('Control+k'),
};

const searchDialog = (page: Page) => page.getByRole('dialog', { name: '종목 찾기' });

const { createServer } = await import('vite');
const vite = await guard.step('Vite 띄우기', async () => {
  const v = await createServer({ root, configFile: path.join(root, 'vite.config.ts'), logLevel: 'error', server: { host: '127.0.0.1', port: PORT, strictPort: true, hmr: false } });
  await v.listen();
  return v;
});
const browser = await guard.step('브라우저 띄우기', () => chromium.launch({ channel: 'chrome' }));

try {
  // 1. 고른 곳이 옛 화면 안 검색칸과 같다(장면 × 여는 길)
  for (const scene of SCENES) {
    const want = BASE.scenes[scene];
    for (const [how, openIt] of Object.entries(OPENERS)) {
      const got = await guard.step(`${scene} · ${how}`, () =>
        runScene(browser, WEB, scene, async (page) => {
          await openIt(page);
          await typeAndChoose(page, searchDialog(page).getByRole('textbox', { name: '종목명 또는 티커' }));
        }),
      );
      check(`[1] ${scene} · ${how} — 주소 · 고른 종목 · 검색 요청이 ${BASE.commit} 옛 검색칸과 같음`, JSON.stringify(got) === JSON.stringify(want), `${JSON.stringify(got)} ≠ ${JSON.stringify(want)}`);
    }
  }

  // 2. 모든 화면 제목 줄 · 「종목 찾기」 · 시황 띠 / 옛 화면 안 검색칸 없음 / 창이 열려 있으면 ⌘K 무시
  const ctx = await browser.newContext({ viewport: DESK });
  await ctx.addInitScript('window.__name = (f) => f');
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-11-28T08:00:00.000Z'));
  await page.route(/\/api\//, (r) => {
    const u = r.request().url().replace(WEB, '');
    if (u === '/api/auth/me') return r.fulfill({ json: { loggedIn: true } });
    return r.fulfill({ status: 503, json: { error: '시험 — 없음' } });
  });
  await guard.step('페이지 열기', () => page.goto(`${WEB}/#/home`));
  await settle(page, 1500);
  const pages = NAV_GROUPS.flatMap((g) => g.pages.map((p) => p.id));
  const missing: string[] = [];
  for (const id of pages) {
    await page.evaluate((h) => (location.hash = h), `#/${id}`);
    await page.waitForTimeout(300);
    const m = await page.evaluate(() => {
      const bar = document.querySelector<HTMLElement>('[data-testid="title-bar"]')?.getBoundingClientRect();
      const field = document.querySelector<HTMLElement>('[data-testid="title-search"]')?.getBoundingClientRect();
      const strip = document.querySelector<HTMLElement>('[data-testid="market-strip"]')?.getBoundingClientRect();
      const title = document.querySelector<HTMLElement>('[data-testid="title-bar"] h1');
      return { bar: bar?.height, field: field?.width, strip: strip?.height, title: title?.innerText ?? '', size: title ? getComputedStyle(title).fontSize + '/' + getComputedStyle(title).fontWeight : '' };
    });
    if (m.bar !== 52 || m.field !== 260 || m.strip !== 40 || !m.title || m.size !== '18px/600') missing.push(`${id} ${JSON.stringify(m)}`);
  }
  check(`[1] 모든 화면(${pages.length}) 제목 줄 52 · 제목 18/600 · 「종목 찾기」 260 · 시황 띠 40`, missing.length === 0, missing.join(' · '));
  const oldBoxes: string[] = [];
  for (const id of ['home', 'chart', 'compare']) {
    await page.evaluate((h) => (location.hash = h), `#/${id}`);
    await page.waitForTimeout(300);
    // 관심 목록 패널의 「종목 추가」 칸(고르기 · 담기)은 그대로 둔다 — 그 밖의 종목 검색칸이 없어야 한다
    const n = await page.evaluate(() => [...document.querySelectorAll('input')].filter((i) => /종목명 또는 티커/.test(i.placeholder) && i.getBoundingClientRect().width > 0).length);
    if (n) oldBoxes.push(`${id} ${n}`);
  }
  check('[1] 홈 · 차트 · 기업 비교에 옛 화면 안 검색칸 없음', oldBoxes.length === 0, oldBoxes.join(' · '));
  await page.keyboard.press('Meta+k');
  await page.waitForTimeout(300);
  const opened = await searchDialog(page).count();
  await page.keyboard.press('Meta+k');
  await page.waitForTimeout(300);
  check('[1] ⌘K 로 연 창 위에서 ⌘K 를 또 눌러도 창은 하나', opened === 1 && (await page.getByRole('dialog').count()) === 1);
  // 첫 Esc 는 검색칸의 목록만 닫는다(`SymbolSearch` — 폰 · 패드 창과 같은 지금 동작) · 둘째 Esc 가 창을 닫는다
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  check('[1] Esc(목록 → 창 차례)로 「종목 찾기」 창 닫힘', (await searchDialog(page).count()) === 0);
  await ctx.close();
} finally {
  await guard.step('브라우저 닫기', () => browser.close());
  await guard.step('Vite 닫기', () => vite.close());
}

console.log(`\n제목 줄 「종목 찾기」 — 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
