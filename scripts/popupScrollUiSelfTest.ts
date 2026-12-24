/// <reference lib="dom" />
/**
 * v2.92.9 팝업 크기 · 스크롤 막대 · [↑ 맨 위로] 시험(`npm run popupscroll:test`) — 지시서 「꼭 지킬 동작」 1 ~ 6 줄마다([팝업-n]).
 * v2.92.10 관심 판 [↑ 맨 위로] — 지시서 「꼭 지킬 동작」 1 ~ 5 줄마다([관심-n] · 1280 이상 오른쪽 관심 판 · 패드 · 폰 관심 목록 판).
 * ⚠️ `DB_PATH=<사본>` 으로만 돈다(맨 첫 import · DB 는 쓰지 않는다).
 *
 * 소스 검사 + Vite(5197) + Playwright. 화면은 앱 그대로(`/api` 는 모두 가짜 응답 · 모르는 주소는 503 — 사용자 서버 · 토스 · Gemini 호출 0).
 * 창은 `scripts/fixtures/popupScroll/harness.js` 로 바로 띄운다(앱과 같은 모듈). 1440 × 900 · 패드 1024 × 768 · 폰 402 × 874.
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import { testPort } from './lib/testServerEnv';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type Page } from 'playwright';
import { createBrowserStepGuard } from './lib/browserStepGuard';
import { chasuDiff } from './lib/chasuRange';
import { settle } from './lib/settle';

const root = path.resolve(import.meta.dirname, '..');
const PORT = testPort(5197); // 함께 돌리기 자리마다 다른 포트(lib/testServerEnv)
const WEB = `http://127.0.0.1:${PORT}`;
/** 기준 커밋(v2.92.8) — 6 은 여기서부터 바뀐 것을 본다 */
const BASE = 'a44bec5';
/** v2.92.10 기준(v2.92.9 끝) — 관심 판 맨 위로 */
const BASE10 = '1d15973';
const SIZES = ['confirm', 'small', 'medium', 'wide', 'large', 'full'] as const;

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
function walk(dir: string, out: string[] = []): string[] {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else if (/\.(tsx?|css)$/.test(p)) out.push(p);
  }
  return out;
}

// ───────── 1 · 4 · 6 소스 검사 ─────────
const dialog = read('src/components/ui/Dialog.tsx');
check("[팝업-1] Dialog.tsx 에 옛 이름('sm' | 'md' | 'lg' · xlFit) 0", !/'sm' \| 'md' \| 'lg'|xlFit/.test(dialog));
check('[팝업-1] DialogSize = 여섯 이름', /export type DialogSize = 'confirm' \| 'small' \| 'medium' \| 'wide' \| 'large' \| 'full';/.test(dialog));
const css = read('src/index.css');
const vars = SIZES.filter((n) => new RegExp(`--size-popup-${n}:`).test(css));
check('[팝업-1] CSS 변수 --size-popup-confirm ~ full 여섯 개(index.css 한 곳)', vars.length === 6, vars.join(','));
check('[팝업-1] Dialog 는 크기 폭을 변수로만 읽음(var(--size-popup-<이름>) 여섯)', SIZES.every((n) => dialog.includes(`var(--size-popup-${n})`)));
// 모든 Dialog · SideNavDialog 의 size 가 여섯 이름 중 하나(또는 기본 · 넘겨받은 값)
const tsx = walk(path.join(root, 'src')).filter((p) => p.endsWith('.tsx'));
const bad: string[] = [];
let dialogs = 0;
for (const f of tsx) {
  const s = fs.readFileSync(f, 'utf8');
  for (const m of s.matchAll(/<(Dialog|SideNavDialog)[\s>]/g)) {
    let depth = 0;
    let j = m.index!;
    for (; j < s.length; j++) {
      const c = s[j];
      if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (c === '>' && depth === 0 && s[j - 1] !== '=') break;
    }
    dialogs++;
    const size = s.slice(m.index!, j).match(/\bsize=(\{[^}]*\}|"[^"]*")/)?.[1];
    if (size && size !== '{size}' && !SIZES.some((n) => size === `"${n}"`)) bad.push(`${path.relative(root, f)} ${size}`);
  }
}
// 하한 15 — v2.93.0 에 지운 화면의 창 10곳이 빠짐(28 → 18)
check(`[팝업-1] 모든 Dialog(${dialogs}곳)가 여섯 이름 중 하나`, dialogs >= 15 && bad.length === 0, bad.join(' / '));
check('[팝업-2] 설정 모양 창(SideNavDialog) 기본 = wide', /size = 'wide',/.test(read('src/components/ui/SideNavDialog.tsx')));
check('[팝업-2] 확인 창(ModalHost) = confirm', /size="confirm"/.test(read('src/components/common/Modal.tsx')));
const hex444 = walk(path.join(root, 'src')).filter((f) => /#444444/i.test(fs.readFileSync(f, 'utf8')));
check('[팝업-4] src 에 #444444 0', hex444.length === 0, hex444.join(','));
// [↑ 맨 위로] 부품 하나 — 본문 한 곳 · 창 한 곳
const usesTop = tsx.filter((f) => /<ScrollTopButton\b/.test(fs.readFileSync(f, 'utf8'))).map((f) => path.relative(root, f)).sort();
// v2.92.10: 옆 판(Sheet.tsx — 폰 · 패드 관심 목록 판)이 셋째 자리
check('[팝업-5] [↑ 맨 위로] 둔 곳 = 본문(App.tsx) · 창(Dialog.tsx) · 옆 판(Sheet.tsx) 세 곳뿐 · ui/index.ts 목록', usesTop.join(',') === 'src/App.tsx,src/components/ui/Dialog.tsx,src/components/ui/Sheet.tsx' && /ScrollTopButton/.test(read('src/components/ui/index.ts')), usesTop.join(','));
const top = read('src/components/ui/ScrollTopButton.tsx');
check('[팝업-5] 툴팁은 앱 툴팁(data-tip) · 기본 title 없음', /data-tip="맨 위로"/.test(top) && !/\btitle=/.test(top));
// 그 차수 범위만(v2.93.0 — 뒤 차수가 서버를 바꿔도 그 차수 몫으로 세지 않음 · `chasuRange`)
const d9 = chasuDiff(root, { base: BASE, version: 'v2.92.9' }, ['--stat'], ['server', 'python', 'db']);
check('[팝업-6] a44bec5 → v2.92.9 끝 server python db 0줄', d9.status === 0 && d9.stdout.trim() === '', d9.stdout.trim() || d9.stderr.trim());
const d10 = chasuDiff(root, { base: BASE10, version: 'v2.92.10' }, ['--stat'], ['server', 'python', 'db']);
check('[관심-5] 1d15973 → v2.92.10 끝 server python db 0줄', d10.status === 0 && d10.stdout.trim() === '', d10.stdout.trim() || d10.stderr.trim());
const app = read('src/App.tsx');
check('[관심-1] 본문 단추의 지켜보는 범위 = 본문 칸 + 1280 이상 관심 판을 담은 줄(scrollTopScopeRef)', /<div ref=\{scrollTopScopeRef\}/.test(app) && /<ScrollTopButton scope=\{scrollTopScopeRef\} \/>/.test(app));
check('[관심-4] 폰 · 패드 관심 목록 판(Sheet watch-sheet)에 scrollTopButton', /testId="watch-sheet"\s+scrollTopButton/.test(app));

// ───────── 화면 ─────────
const spark = (base: number) => Array.from({ length: 24 }, (_, i) => base + (i % 5) - i * 0.2);
const OVERVIEW = {
  indices: [
    { symbol: '^KS11', label: '코스피', price: 4123.45, change: -56.78, changeRate: -1.36, sparkline: spark(4120) },
    { symbol: '^GSPC', label: 'S&P 500', price: 6850.25, change: 123.45, changeRate: 1.84, sparkline: spark(6840) },
  ],
  rate: { baseCurrency: 'USD', quoteCurrency: 'KRW', rate: 1456.78, sparkline: spark(1450) },
};
const HARNESS = '/scripts/fixtures/popupScroll/harness.js';

/** 관심 판 시험용 종목 — 한 화면 높이의 두 배가 넘게(가짜 이름) */
const MANY = Array.from({ length: 90 }, (_, i) => `T${String(i + 1).padStart(3, '0')}`);
async function open(browser: Browser, size: { width: number; height: number }, hash: string, watchSymbols: string[] = []) {
  const mobile = size.width < 1280;
  const ctx = await browser.newContext(mobile ? { viewport: size, isMobile: true, hasTouch: true } : { viewport: size });
  await ctx.addInitScript('window.__name = (f) => f');
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 120)));
  await page.route(/\/api\//, (r) => {
    const url = r.request().url();
    if (url.includes('/api/auth/me')) return r.fulfill({ json: { ok: true } });
    if (url.includes('/api/market-overview')) return r.fulfill({ json: OVERVIEW });
    if (url.includes('/api/user-data/watchlist')) {
      const folders = watchSymbols.length ? [{ id: 'default', name: '미분류', collapsed: false, symbols: watchSymbols }] : [];
      return r.fulfill({ json: { folders, recent: [], revision: 1, updatedAt: '2026-12-11T00:00:00.000Z' } });
    }
    return r.fulfill({ status: 503, json: { error: '시험 — 없음' } });
  });
  await guard.step(`페이지 열기(${size.width}×${size.height} ${hash})`, () => page.goto(`${WEB}/${hash}`));
  await settle(page, 1200);
  // 가짜 응답 503 의 오류 토스트는 지운다(토스트 겹침은 시험이 따로 띄워 본다)
  await page.evaluate(async (url) => {
    const m = await import(/* @vite-ignore */ url);
    for (const t of m.useUiStore.getState().toasts) m.useUiStore.getState().dismissToast(t.id);
  }, '/src/store/uiStore.ts');
  return { page, ctx, errors };
}
const call = async (page: Page, fn: string, ...args: unknown[]) => {
  await page.evaluate(
    async ({ url, fn: f, args: a }) => {
      const m = await import(/* @vite-ignore */ url);
      m[f](...a);
    },
    { url: HARNESS, fn, args },
  );
  await page.waitForTimeout(350);
};
const PANEL = '[role="dialog"] > div';
const panelBox = (page: Page) =>
  page.locator(PANEL).last().evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
  });
const near = (a: number, b: number) => Math.abs(a - b) <= 1;
/** 본문에서 실제로 길게 스크롤되는 칸(업데이트 내역 목록)에 표시를 붙인다 */
const SCROLLER = '[data-test-scroller]';
const markScroller = (page: Page) =>
  page.evaluate(async () => {
    // 업데이트 내역은 모든 버전이 처음부터 보여 긴 화면(v2.93.0 — [더 보기] 없음)
    await new Promise((r) => setTimeout(r, 150));
    const el = [...document.querySelectorAll<HTMLElement>('[data-main-content] *')].find((e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight * 2);
    el?.setAttribute('data-test-scroller', '');
  });
/** 관심 판(1280 이상 `watch-panel` · 폰 · 패드 `watch-sheet-panel`) 안 세로 스크롤 칸에 표시를 붙인다 */
const WATCH_SCROLLER = '[data-test-watch-scroller]';
const markWatchScroller = (page: Page, testId: string) =>
  page.evaluate((id) => {
    const panel = document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
    const el = panel && [...panel.querySelectorAll<HTMLElement>('*')].find((e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight * 2);
    el?.setAttribute('data-test-watch-scroller', '');
    return el ? { sh: el.scrollHeight, ch: el.clientHeight } : null;
  }, testId);
/** 알림(가짜 응답 503 오류 등)을 지운다 — 단추 자리는 토스트를 비키므로 자리를 잴 때는 없앤다 */
const clearToasts = (page: Page) =>
  page.evaluate(async (url) => {
    const m = await import(/* @vite-ignore */ url);
    for (const t of m.useUiStore.getState().toasts) m.useUiStore.getState().dismissToast(t.id);
  }, '/src/store/uiStore.ts');
/** 맨 위로 단추 자리 · 판(스크롤 칸 · 판 틀) 경계 안인지 */
const watchGeo = (page: Page, frame: string) =>
  page.evaluate((f) => {
    const btns = [...document.querySelectorAll<HTMLElement>('[data-testid="scroll-top"]')];
    const b = btns[0]?.getBoundingClientRect();
    const s = document.querySelector('[data-test-watch-scroller]')!.getBoundingClientRect();
    const p = document.querySelector(f)!.getBoundingClientRect();
    if (!b) return { count: 0 };
    return {
      count: btns.length,
      w: b.width,
      h: b.height,
      right: Math.round(s.right - b.right),
      bottom: Math.round(s.bottom - b.bottom),
      inside: b.left >= p.left && b.right <= p.right && b.top >= p.top && b.bottom <= p.bottom,
      fromViewportBottom: Math.round(innerHeight - b.bottom),
    };
  }, frame);

const { createServer } = await import('vite');
const vite = await guard.step('Vite 띄우기', async () => {
  const v = await createServer({ root, configFile: path.join(root, 'vite.config.ts'), logLevel: 'error', server: { host: '127.0.0.1', port: PORT, strictPort: true, hmr: false } });
  await v.listen();
  return v;
});
const browser = await guard.step('브라우저 띄우기', () => chromium.launch({ channel: 'chrome' }));

try {
  // ───────── 2 · 4 · 5 PC 1440 × 900 ─────────
  {
    const W = 1440;
    const H = 900;
    const { page, ctx, errors } = await open(browser, { width: W, height: H }, '#/settings-changelog');
    // 크기 여섯 — 폭 · 높이
    const expect: Record<string, { w: number; h?: number; maxH?: number }> = {
      confirm: { w: 400, maxH: H * 0.7 },
      small: { w: 480, maxH: H - 32 },
      medium: { w: 640, maxH: H * 0.85 },
      wide: { w: 880, h: H * 0.85 },
      large: { w: W * 0.9, h: H * 0.9 },
      full: { w: W - 32, h: H - 32 },
    };
    for (const n of SIZES) {
      await call(page, 'mountDialog', { size: n, long: true });
      const b = await panelBox(page);
      const e = expect[n];
      const ok = near(b.w, e.w) && (e.h != null ? near(b.h, e.h) : b.h <= Math.round(e.maxH!) + 1);
      check(`[팝업-2] 1440 ${n} — 폭 ${Math.round(e.w)}${e.h ? ` · 높이 ${Math.round(e.h)}` : ` · 높이 ≤ ${Math.round(e.maxH!)}`}`, ok, JSON.stringify(b));
      await call(page, 'unmount');
    }
    // 확인 창(앱 ModalHost) 400
    await call(page, 'openConfirm');
    const c = await panelBox(page);
    check('[팝업-2] 1440 확인 창(modal.confirm) 폭 400', near(c.w, 400), JSON.stringify(c));
    await page.getByRole('button', { name: '취소' }).click();
    // 설정 모양 — 880 × 85vh · 묶음을 바꿔도 같음
    await call(page, 'mountSettings');
    const s1 = await panelBox(page);
    await page.getByRole('tab', { name: '긴 묶음' }).click();
    await page.waitForTimeout(250);
    const s2 = await panelBox(page);
    check('[팝업-2] 1440 설정 창 880 × 85vh(765) · 묶음을 바꿔도 같음', near(s1.w, 880) && near(s1.h, 765) && s1.w === s2.w && s1.h === s2.h, JSON.stringify({ s1, s2 }));
    await call(page, 'unmount');

    // 스크롤 막대 8 · 손잡이 = --color-bg-elevated
    const bar = await page.evaluate(() => {
      const rules: CSSStyleRule[] = [];
      const visit = (list: CSSRuleList) => {
        for (const r of [...list]) {
          if (r instanceof CSSStyleRule) rules.push(r);
          else if ('cssRules' in r) visit((r as CSSGroupingRule).cssRules);
        }
      };
      for (const sh of [...document.styleSheets]) visit(sh.cssRules);
      const find = (sel: string) => rules.find((r) => r.selectorText === sel)?.style;
      const size = (v?: string) => v?.replace(/var\((--[\w-]+)\)/, (_, n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim());
      const elevated = getComputedStyle(document.documentElement).getPropertyValue('--color-bg-elevated').trim();
      // 손잡이 색을 실제로 풀어 본다(변수 → 값)
      const probe = document.createElement('div');
      probe.style.background = find('::-webkit-scrollbar-thumb')?.getPropertyValue('background') ?? '';
      document.body.append(probe);
      const thumb = getComputedStyle(probe).backgroundColor;
      probe.style.background = elevated;
      const want = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return {
        // 이름(--size-scrollbar)으로 적힌 값을 푼다(v2.95.4)
        width: size(find('::-webkit-scrollbar')?.width),
        height: size(find('::-webkit-scrollbar')?.height),
        radius: find('::-webkit-scrollbar-thumb')?.borderRadius,
        // 묶음 글자(background)는 크롬 판마다 「transparent」 · 「none」 으로 달라 바탕색 한 칸을 본다(v2.93.0 — 크롬 159 에서 「none」)
        track: find('::-webkit-scrollbar-track')?.getPropertyValue('background-color'),
        thumb,
        want,
      };
    });
    check('[팝업-4] 스크롤 막대 8 · 모서리 4 · 길 투명', bar.width === '8px' && bar.height === '8px' && bar.radius === '4px' && (bar.track === 'transparent' || bar.track === 'rgba(0, 0, 0, 0)'), JSON.stringify(bar));
    check('[팝업-4] 손잡이 색 = --color-bg-elevated 값', bar.thumb === bar.want && bar.want !== '', JSON.stringify(bar));

    // [↑ 맨 위로] — 긴 화면(업데이트 내역)
    await markScroller(page);
    const scroller = page.locator(SCROLLER);
    const topBtn = page.getByRole('button', { name: '맨 위로', exact: true });
    check('[팝업-5] 1440 맨 위에서는 숨김', (await topBtn.count()) === 0);
    const sc = await scroller.evaluate((el) => ({ sh: el.scrollHeight, ch: el.clientHeight }));
    check('[팝업-5] 업데이트 내역은 한 화면보다 김(시험 전제)', sc.sh > sc.ch * 2, JSON.stringify(sc));
    await scroller.evaluate((el) => (el.scrollTop = el.clientHeight * 0.8));
    await page.waitForTimeout(200);
    check('[팝업-5] 1440 한 화면 높이보다 덜 내려가면 숨김', (await topBtn.count()) === 0);
    await scroller.evaluate((el) => (el.scrollTop = el.clientHeight * 1.5));
    await page.waitForTimeout(200);
    check('[팝업-5] 1440 한 화면 높이보다 더 내려가면 보임', (await topBtn.count()) === 1);
    const geo = await page.evaluate(() => {
      const b = document.querySelector('[data-testid="scroll-top"]')!.getBoundingClientRect();
      const s = document.querySelector('[data-test-scroller]')!.getBoundingClientRect();
      return { w: b.width, h: b.height, right: Math.round(s.right - b.right), bottom: Math.round(s.bottom - b.bottom) };
    });
    check('[팝업-5] 1440 크기 44 × 44 · 내용 칸 오른쪽 아래 16', geo.w === 44 && geo.h === 44 && geo.right === 16 && geo.bottom === 16, JSON.stringify(geo));
    // 토스트와 겹침 0(알림 여러 개를 띄워 아래까지 내려오게)
    await call(page, 'pushToasts', 12);
    await page.waitForTimeout(300);
    const overlap = await page.evaluate(() => {
      const b = document.querySelector('[data-testid="scroll-top"]')!.getBoundingClientRect();
      return [...document.querySelectorAll('[data-toast-host] > *')].filter((t) => {
        const r = t.getBoundingClientRect();
        return b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top;
      }).length;
    });
    check('[팝업-5] 1440 토스트와 겹침 0', overlap === 0, String(overlap));
    await topBtn.click();
    await page.waitForFunction(() => document.querySelector('[data-test-scroller]')!.scrollTop === 0, null, { timeout: 5000 }).catch(() => {});
    check('[팝업-5] 1440 누르면 scrollTop 0', (await scroller.evaluate((el) => el.scrollTop)) === 0);
    await page.waitForTimeout(200);
    check('[팝업-5] 1440 맨 위로 간 뒤 숨김', (await topBtn.count()) === 0);

    // 창 몸에도 — 긴 몸을 내리면 창 안에 보이고 누르면 맨 위
    await call(page, 'mountDialog', { size: 'medium', long: true });
    const body = page.locator('[data-testid="harness-body"]').locator('..');
    await body.evaluate((el) => (el.scrollTop = el.clientHeight * 1.5));
    await page.waitForTimeout(200);
    const inDialog = page.getByRole('dialog').getByRole('button', { name: '맨 위로', exact: true });
    check('[팝업-5] 1440 창 몸을 한 화면보다 더 내리면 창 안에 보임', (await inDialog.count()) === 1);
    check('[팝업-5] 1440 창이 열려 있으면 본문 단추는 창 뒤에 없음(창 것 하나)', (await page.getByRole('button', { name: '맨 위로', exact: true }).count()) === 1);
    await inDialog.click();
    await page.waitForFunction(() => document.querySelector('[data-testid="harness-body"]')!.parentElement!.scrollTop === 0, null, { timeout: 5000 }).catch(() => {});
    check('[팝업-5] 1440 창 안 단추 누르면 몸 scrollTop 0', (await body.evaluate((el) => el.scrollTop)) === 0);
    await call(page, 'unmount');
    check('[팝업-5] 1440 콘솔 오류 0', errors.length === 0, errors.join(' / '));
    await ctx.close();
  }

  // ───────── 2 패드 1024 × 768 — 모든 크기가 화면 − 48 안 ─────────
  {
    const { page, ctx } = await open(browser, { width: 1024, height: 768 }, '#/settings-changelog');
    for (const n of SIZES) {
      await call(page, 'mountDialog', { size: n, long: true });
      const b = await panelBox(page);
      check(`[팝업-2] 패드 1024 × 768 ${n} — 폭 ≤ 976 · 높이 ≤ 720 · 가운데`, b.w <= 1024 - 48 && b.h <= 768 - 48 && near(b.x + b.w / 2, 512) && near(b.y + b.h / 2, 384), JSON.stringify(b));
      await call(page, 'unmount');
    }
    await ctx.close();
  }

  // ───────── 3 · 5 폰 402 × 874 — 아래 판 그대로 · 맨 위로 ─────────
  {
    const { page, ctx } = await open(browser, { width: 402, height: 874 }, '#/settings-changelog');
    for (const n of SIZES) {
      await call(page, 'mountDialog', { size: n });
      const b = await panelBox(page);
      const head = await page.locator('[data-dialog-head]').evaluate((el) => Math.round(el.getBoundingClientRect().height));
      check(`[팝업-3] 폰 ${n} — 아래 판(폭 402 · 아래에 붙음 · 머리 52)`, b.x === 0 && b.w === 402 && b.y + b.h === 874 && head === 52 && (await page.locator('[data-dialog-handle]').count()) === 1, JSON.stringify({ b, head }));
      await call(page, 'unmount');
    }
    await markScroller(page);
    const scroller = page.locator(SCROLLER);
    await scroller.evaluate((el) => (el.scrollTop = el.clientHeight * 1.5));
    await page.waitForTimeout(200);
    const g = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="scroll-top"]');
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { w: b.width, h: b.height, bottom: Math.round(innerHeight - b.bottom), right: Math.round(innerWidth - b.right) };
    });
    check('[팝업-5] 폰 내리면 보임 · 44 × 44 · 아래에서 16 이상(안전 여백 위)', g != null && g.w === 44 && g.h === 44 && g.bottom >= 16, JSON.stringify(g));
    await page.getByRole('button', { name: '맨 위로', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('[data-test-scroller]')!.scrollTop === 0, null, { timeout: 5000 }).catch(() => {});
    check('[팝업-5] 폰 누르면 scrollTop 0', (await scroller.evaluate((el) => el.scrollTop)) === 0);
    await ctx.close();
  }

  // ───────── [관심] 1 · 2 · 3 — 1280 이상 오른쪽 관심 판(1440 · 1280) ─────────
  for (const size of [{ width: 1440, height: 900 }, { width: 1280, height: 800 }]) {
    const W = size.width;
    const { page, ctx, errors } = await open(browser, size, '#/settings-changelog', MANY);
    const sc = await markWatchScroller(page, 'watch-panel');
    check(`[관심-1] ${W} 관심 판이 한 화면 높이의 두 배보다 김(시험 전제 · 종목 ${MANY.length})`, sc != null && sc.sh > sc.ch * 2, JSON.stringify(sc));
    const watch = page.locator(WATCH_SCROLLER);
    const topBtn = page.getByRole('button', { name: '맨 위로', exact: true });
    // 본문을 먼저 한 화면보다 더 내려 본문 단추를 띄워 둔다 — 판을 움직이면 판 것 하나만 남아야 한다
    await markScroller(page);
    const body = page.locator(SCROLLER);
    await body.evaluate((el) => (el.scrollTop = el.clientHeight * 1.5));
    await page.waitForTimeout(200);
    await clearToasts(page);
    const bodyBefore = await body.evaluate((el) => el.scrollTop);
    check(`[관심-2] ${W} 본문을 내리면 본문 단추 하나(시험 전제)`, (await topBtn.count()) === 1);
    // 판은 맨 위 근처(한 화면 높이보다 덜) — 판을 마지막으로 움직였으니 단추 없음
    await watch.evaluate((el) => (el.scrollTop = el.clientHeight * 0.8));
    await page.waitForTimeout(200);
    check(`[관심-3] ${W} 판이 맨 위 근처면 단추 없음(본문 것도 숨음 — 마지막으로 움직인 칸 하나)`, (await topBtn.count()) === 0);
    await watch.evaluate((el) => (el.scrollTop = el.clientHeight * 1.5));
    await page.waitForTimeout(200);
    await clearToasts(page);
    await page.waitForTimeout(200);
    const g = await watchGeo(page, '[data-testid="watch-panel"]');
    check(`[관심-1] ${W} 판만 한 화면보다 더 내리면 판 오른쪽 아래(16 · 16)에 맨 위로`, g.count === 1 && g.right === 16 && g.bottom === 16, JSON.stringify(g));
    check(`[관심-2] ${W} 단추 동시에 둘 0(본문 것 숨음)`, (await topBtn.count()) === 1 && g.count === 1, JSON.stringify(g));
    check(`[관심-3] ${W} 크기 44 × 44 · 판 경계 안`, g.w === 44 && g.h === 44 && g.inside === true, JSON.stringify(g));
    await topBtn.click();
    await page.waitForFunction(() => document.querySelector('[data-test-watch-scroller]')!.scrollTop === 0, null, { timeout: 5000 }).catch(() => {});
    check(`[관심-1] ${W} 누르면 판 scrollTop 0`, (await watch.evaluate((el) => el.scrollTop)) === 0);
    check(`[관심-1] ${W} 본문 칸 scrollTop 그대로`, (await body.evaluate((el) => el.scrollTop)) === bodyBefore, String(bodyBefore));
    await page.waitForTimeout(200);
    check(`[관심-3] ${W} 맨 위로 간 뒤 단추 없음`, (await topBtn.count()) === 0);
    check(`[관심-1] ${W} 콘솔 오류 0`, errors.length === 0, errors.join(' / '));
    await ctx.close();
  }

  // ───────── [관심] 4 — 폰 402 × 874 · 패드 1024 × 768 관심 목록 판(서랍) ─────────
  for (const [name, size] of [['폰', { width: 402, height: 874 }], ['패드', { width: 1024, height: 768 }]] as const) {
    const { page, ctx, errors } = await open(browser, size, '#/settings-changelog', MANY);
    await page.getByRole('button', { name: '관심 목록', exact: true }).first().click();
    await page.waitForTimeout(500);
    const sheet = page.getByRole('dialog', { name: '관심 목록' });
    check(`[관심-4] ${name} 관심 목록 판 열림(시험 전제)`, (await sheet.count()) === 1);
    const sc = await markWatchScroller(page, 'watch-sheet-panel');
    check(`[관심-4] ${name} 판이 한 화면 높이의 두 배보다 김(시험 전제)`, sc != null && sc.sh > sc.ch * 2, JSON.stringify(sc));
    const watch = page.locator(WATCH_SCROLLER);
    const inSheet = sheet.getByRole('button', { name: '맨 위로', exact: true });
    await watch.evaluate((el) => (el.scrollTop = el.clientHeight * 0.8));
    await page.waitForTimeout(200);
    check(`[관심-4] ${name} 판이 맨 위 근처면 단추 없음`, (await inSheet.count()) === 0);
    await watch.evaluate((el) => (el.scrollTop = el.clientHeight * 1.5));
    await page.waitForTimeout(200);
    await clearToasts(page);
    await page.waitForTimeout(200);
    const g = await watchGeo(page, '[data-testid="watch-sheet"] [role="dialog"]');
    check(`[관심-4] ${name} 판을 한 화면보다 더 내리면 판 안에 맨 위로 하나`, (await inSheet.count()) === 1 && g.count === 1, JSON.stringify(g));
    check(`[관심-4] ${name} 크기 44 × 44 · 판 경계 안 · 오른쪽 16`, g.w === 44 && g.h === 44 && g.inside === true && g.right === 16, JSON.stringify(g));
    check(`[관심-4] ${name} 아래에서 16 이상(아래 안전 여백 위 16)`, g.bottom === 16 && (g.fromViewportBottom ?? 0) >= 16, JSON.stringify(g));
    await inSheet.click();
    await page.waitForFunction(() => document.querySelector('[data-test-watch-scroller]')!.scrollTop === 0, null, { timeout: 5000 }).catch(() => {});
    check(`[관심-4] ${name} 누르면 판 scrollTop 0`, (await watch.evaluate((el) => el.scrollTop)) === 0);
    await page.waitForTimeout(200);
    check(`[관심-4] ${name} 맨 위로 간 뒤 단추 없음 · 판은 열린 채`, (await inSheet.count()) === 0 && (await sheet.count()) === 1);
    check(`[관심-4] ${name} 콘솔 오류 0`, errors.length === 0, errors.join(' / '));
    await ctx.close();
  }
} finally {
  await guard.step('브라우저 닫기', () => browser.close());
  await guard.step('Vite 닫기', () => vite.close());
  guard.stop();
}
console.log(`\n결과: PASS ${pass} · FAIL ${fail}`);
process.exit(fail > 0 ? 1 : 0);
