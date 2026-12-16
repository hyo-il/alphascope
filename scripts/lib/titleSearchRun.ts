/// <reference lib="dom" />
/**
 * `titlesearch:test`(v2.89.0) 의 장면 돌리기 한 곳 — 1280 × 1080 에서 종목을 하나 고르고 「주소 · 탭 제목(고른 종목 이름) · `/api/stocks/search` 요청」 을 적는다.
 * 기준값(`scripts/fixtures/titleSearch/baseline.json`)은 c25457c(v2.88.0) 코드에서 옛 화면 안 검색칸으로 고른 결과 — 새 제목 줄 「종목 찾기」 로 고른 결과가 같아야 한다.
 * `/api` 는 모두 가짜 응답(`scripts/fixtures/mobileExplore/api.json` — 「애플」 검색 응답 · 인기 종목 시세 · 이름) · 모르는 주소 503 · 쓰기 503 · 시계 고정.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { Browser, Page } from 'playwright';
import { stockNamesReply } from './stockNamesReply';
import { settle } from './settle';

const root = path.resolve(import.meta.dirname, '../..');
const API: Record<string, unknown> = JSON.parse(fs.readFileSync(path.join(root, 'scripts/fixtures/mobileExplore/api.json'), 'utf8'));
const FIXED = new Date('2026-11-28T08:00:00.000Z');
const CLIENT_VERSION = /version: '(v[\d.]+)'/.exec(fs.readFileSync(path.join(root, 'src/data/changelog.ts'), 'utf8'))?.[1] ?? '';
export const DESK = { width: 1280, height: 1080 };
export const BASELINE_FILE = path.join(root, 'scripts/fixtures/titleSearch/baseline.json');

/** 장면 — 홈(종목 없음) · 차트(NVDA 를 보던 중) · 기업 비교(NVDA 를 보던 중) */
export const SCENES = ['home', 'chart', 'compare'] as const;
export type Scene = (typeof SCENES)[number];
export type Result = { hash: string; title: string; searches: string[] };

/** 장면 하나 — 새 페이지(앞 장면이 남지 않게)에서 준비 → `pick` 으로 「애플」 을 찾아 AAPL 을 고름 → 적음 */
export async function runScene(browser: Browser, web: string, scene: Scene, pick: (page: Page) => Promise<void>): Promise<Result> {
  const ctx = await browser.newContext({ viewport: DESK });
  await ctx.addInitScript('window.__name = (f) => f');
  const page = await ctx.newPage();
  await page.clock.setFixedTime(FIXED);
  await page.route(/\/api\//, async (r) => {
    const req = r.request();
    const u = req.url().replace(web, '');
    if (req.method() !== 'GET') return r.fulfill({ status: 503, json: { error: '시험 — 쓰지 않음' } });
    if (u.startsWith('/api/version')) return r.fulfill({ json: { version: CLIENT_VERSION, startedAt: '2026-11-25T00:00:00.000Z' } });
    if (u === '/api/auth/me') return r.fulfill({ json: { loggedIn: true } });
    const names = stockNamesReply(API, u);
    if (names) return r.fulfill(names);
    if (u in API) return r.fulfill({ json: API[u] });
    return r.fulfill({ status: 503, json: { error: '시험 — 없음' } });
  });
  try {
    await page.goto(`${web}/#/home`);
    await settle(page, 2500);
    if (scene !== 'home') {
      // 보던 종목 NVDA — 종목 탐색 인기 종목 카드(옛 · 새 코드 같음)
      await page.getByRole('button', { name: /NVDA/ }).first().click();
      await settle(page, 1200);
      if (scene === 'compare') {
        await page.evaluate(() => (location.hash = '#/compare'));
        await settle(page, 1500);
      }
    }
    const searches: string[] = [];
    page.on('request', (req) => {
      const u = req.url().replace(web, '');
      if (u.startsWith('/api/stocks/search')) searches.push(u);
    });
    await pick(page);
    await settle(page, 1500);
    return { hash: await page.evaluate(() => location.hash), title: await page.title(), searches };
  } finally {
    await ctx.close();
  }
}

/** 검색칸(이미 찾은 입력)에 「애플」 → 목록의 AAPL 줄을 누름 */
export async function typeAndChoose(page: Page, input: ReturnType<Page['getByRole']>) {
  await input.click();
  await input.fill('애플');
  await page.getByRole('button', { name: /^AAPL/ }).first().click({ timeout: 5000 });
}
