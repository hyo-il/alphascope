/// <reference lib="dom" />
/**
 * 끌어서 순서 바꾸기 모양 시험(v2.93.1 · 공통 화면부품 6절 · `hooks/useDragReorder` 한 곳) — `npm run dragreorder:test` · ⚠️ `DB_PATH=<사본>` 으로만 돈다(맨 첫 import).
 *
 * 사본 DB 로 시험 서버(4119 · 스위치 끔 `testServerEnv`)와 Vite(5199 · 프록시만 그 서버로)를 이 시험이 띄우고, 실제 마우스로 끈다.
 * 관심 목록 관리(폴더 · 종목 · 폴더 위에 놓기) · 계좌 모아보기(카드 · 목록)마다:
 * - 끄는 동안: 놓을 자리에 잡은 줄과 같은 크기의 빈 칸(`data-reorder-placeholder`) · 파란 선(높이 3px 이하 강조색 막대) 0 ·
 *   잡은 줄 사본(`data-reorder-ghost`)이 포인터를 따라옴 · 다른 줄이 비켜 줌 · 움직임 0.15초 · 끌기 아이콘 0.
 * - 놓으면 순서가 바뀌고 저장됨 — 새로 열어도 같음. 움직임 줄이기면 움직임 0.
 * - v2.94.0(공통 6절 · 테마 10절): 잡은 줄 사본은 크기 · 기울기를 바꾸지 않음(시작 · 중간 · 끝 폭 · 높이 같음 · scale · rotate 0) · 테두리 1px 강조색 + 떠 있는 그림자.
 * 사본 DB 에 시험용 관심 목록 · 계좌를 넣고, 끝나면 원래대로 되돌린다(사본만).
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import { TEST_SERVER_SWITCHES, testPort } from './lib/testServerEnv';
import 'dotenv/config';
import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import { chromium, type Browser, type Locator, type Page } from 'playwright';
import './lib/chromeLaunch'; // 크롬이 멈추면 끄고 다시 띄움
import { getDb } from '../server/db';
import { createAccount, deleteAccount, getAccountsView, listAccounts, reorderAccounts, setAccountsView } from '../server/paperTradingService';
import { getWatchlist, saveWatchlist } from '../server/userData';
import { settle, until } from './lib/settle';

const root = path.resolve(import.meta.dirname, '..');
const API_PORT = testPort(4119); // 함께 돌리기 자리마다 다른 포트(lib/testServerEnv)
const WEB_PORT = testPort(5199); // 함께 돌리기 자리마다 다른 포트(lib/testServerEnv)
const API = `http://127.0.0.1:${API_PORT}`;
const WEB = `http://127.0.0.1:${WEB_PORT}`;

let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = '') {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? ` — ${detail}` : ''}`);
}

// ── 사본 DB 준비 — 끝나면 되돌린다 ──
const savedWatch = getWatchlist();
const savedView = getAccountsView();
const savedOrder = listAccounts().map((a) => a.id);
const made: number[] = [];
const FOLDERS = [
  { id: 'default', name: '미분류', collapsed: false, symbols: ['AAPL', 'MSFT', 'NVDA'] },
  { id: 'drag-a', name: '가폴더', collapsed: false, symbols: ['TSLA'] },
  { id: 'drag-b', name: '나폴더', collapsed: false, symbols: [] },
  { id: 'drag-c', name: '다폴더', collapsed: false, symbols: [] },
];
saveWatchlist({ folders: FOLDERS, baseRevision: getWatchlist().revision });
for (const name of ['끌기시험-1', '끌기시험-2', '끌기시험-3']) made.push(createAccount({ name, initialBalance: 1_000_000 }).id);
// 시험 계좌를 맨 앞에 차례대로
reorderAccounts([...made, ...savedOrder]);
setAccountsView('card');

/** 끄는 동안의 화면 상태 */
interface Mid {
  placeholders: number;
  phH: number;
  srcH: number;
  phTop: number;
  slotTop: number;
  ghost: boolean;
  ghostDx: number;
  ghostDy: number;
  lines: number;
  grips: number;
  shiftedTransition: string;
  dragging: boolean;
  /** v2.94.0 — 잡은 줄 사본 모양(시작 · 중간 · 끝): 폭 · 높이 · transform 에 크기 · 기울기 바뀜 · 테두리 */
  shapes: GhostShape[];
  srcW: number;
}
interface GhostShape {
  at: string;
  w: number;
  h: number;
  /** transform 행렬의 크기 · 기울기 성분(a · b · c · d)이 1 · 0 · 0 · 1 이 아님 */
  scaleOrRotate: boolean;
  /** 테두리 = 1px 강조색 고리(ring) — box-shadow 안 `0 0 0 1px <강조색>` */
  ring1Accent: boolean;
}
/** 지금 잡은 줄 사본의 모양 */
const ghostShape = (page: Page, at: string) =>
  page.evaluate((at) => {
    const g = document.querySelector<HTMLElement>('[data-reorder-ghost]');
    if (!g) return { at, w: -1, h: -1, scaleOrRotate: true, ring1Accent: false };
    const r = g.getBoundingClientRect();
    const t = getComputedStyle(g).transform;
    const m = t === 'none' ? [1, 0, 0, 1] : (t.match(/matrix\(([^)]+)\)/)?.[1].split(',').map(Number).slice(0, 4) ?? [0, 0, 0, 0]);
    const probe = document.createElement('div');
    probe.style.color = 'var(--color-accent)';
    document.body.appendChild(probe);
    const accent = getComputedStyle(probe).color;
    probe.remove();
    const shadow = getComputedStyle(g).boxShadow;
    return { at, w: r.width, h: r.height, scaleOrRotate: !(m[0] === 1 && m[1] === 0 && m[2] === 0 && m[3] === 1), ring1Accent: shadow.includes(`${accent} 0px 0px 0px 1px`) };
  }, at);

/**
 * `from` 줄을 잡아 `to` 줄 자리로 끈다(놓지 않음) — 끄는 동안 상태를 재고, `drop` 이면 놓는다.
 * 사본은 잡은 점과 포인터의 차이를 그대로 유지해야 한다(포인터를 따라옴).
 */
async function dragMeasure(page: Page, items: Locator, from: number, to: number, opts: { drop?: boolean; over?: Locator } = {}): Promise<Mid> {
  const src = (await items.nth(from).boundingBox())!;
  const dst = (await items.nth(to).boundingBox())!;
  const sx = src.x + Math.min(40, src.width / 2);
  const sy = src.y + src.height / 2;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx + 3, sy + 6, { steps: 2 });
  await page.waitForTimeout(60); // 사본이 생기는 첫 그림 뒤 — 화면 바뀜으로 잡히지 않는 짧은 틈
  const shapes: GhostShape[] = [await ghostShape(page, '시작')];
  let tx = dst.x + Math.min(40, dst.width / 2);
  let ty = dst.y + dst.height / 2;
  if (opts.over) {
    const o = (await opts.over.boundingBox())!;
    tx = o.x + o.width / 2;
    ty = o.y + o.height / 2;
  }
  await page.mouse.move((sx + tx) / 2, (sy + ty) / 2, { steps: 6 });
  shapes.push(await ghostShape(page, '중간'));
  await page.mouse.move(tx, ty, { steps: 6 });
  await page.waitForTimeout(260);
  shapes.push(await ghostShape(page, '끝'));
  const mid: Mid = await page.evaluate(
    ({ sx, sy, tx, ty, srcH, slotTop, to }) => {
      const ph = document.querySelector<HTMLElement>('[data-reorder-placeholder]');
      const ghost = document.querySelector<HTMLElement>('[data-reorder-ghost]');
      const g = ghost?.getBoundingClientRect();
      // 파란 선 — 높이 3px 이하 · 폭 20px 넘는 강조색 막대(옛 놓을 자리 표시)
      const accent = getComputedStyle(document.documentElement).getPropertyValue('--color-accent').trim();
      const probe = document.createElement('div');
      probe.style.color = accent;
      document.body.appendChild(probe);
      const accentRgb = getComputedStyle(probe).color;
      probe.remove();
      const lines = [...document.querySelectorAll<HTMLElement>('body *')].filter((el) => {
        const r = el.getBoundingClientRect();
        return ((r.height > 0 && r.height <= 3 && r.width > 20) || (r.width > 0 && r.width <= 4 && r.height > 20)) && getComputedStyle(el).backgroundColor === accentRgb;
      }).length;
      const items = [...document.querySelectorAll<HTMLElement>('[data-reorder-item]')].filter((el) => el.getBoundingClientRect().height > 0);
      const shifted = items.find((el) => el !== ph && el.style.transform);
      void to;
      return {
        placeholders: document.querySelectorAll('[data-reorder-placeholder]').length,
        phH: ph?.getBoundingClientRect().height ?? -1,
        srcH,
        phTop: ph?.getBoundingClientRect().top ?? -1,
        slotTop,
        ghost: Boolean(ghost),
        // 사본 왼쪽 위 = 원래 줄 왼쪽 위 + 포인터가 움직인 만큼
        ghostDx: g ? g.left - (tx - sx) : NaN,
        ghostDy: g ? g.top - (ty - sy) : NaN,
        lines,
        grips: document.querySelectorAll('.lucide-grip-vertical, .lucide-grip-horizontal, .lucide-grip').length,
        shiftedTransition: shifted ? getComputedStyle(shifted).transitionDuration : '',
        dragging: document.documentElement.hasAttribute('data-reorder-dragging'),
        shapes: [],
        srcW: 0,
      };
    },
    { sx, sy, tx, ty, srcH: src.height, slotTop: dst.y, to },
  );
  // 사본 위치를 원래 줄 위치와 견준다
  mid.shapes = shapes;
  mid.srcW = src.width;
  mid.ghostDx -= src.x;
  mid.ghostDy -= src.y;
  if (opts.drop !== false) {
    await page.mouse.up();
    await page.waitForTimeout(500);
  }
  return mid;
}

function checkMid(where: string, m: Mid, opts: { expectShift?: boolean; expectSlot?: boolean } = {}) {
  check(`[2] ${where} — 끄는 동안 빈 칸 하나 · 잡은 줄과 같은 높이`, m.placeholders === 1 && Math.abs(m.phH - m.srcH) <= 0.5, `빈 칸 ${m.placeholders}개 · ${m.phH} vs ${m.srcH}`);
  if (opts.expectSlot !== false) check(`[2] ${where} — 빈 칸이 놓을 자리로 옮겨 감`, Math.abs(m.phTop - m.slotTop) <= 1, `${m.phTop} vs ${m.slotTop}`);
  check(`[2] ${where} — 잡은 줄 사본이 포인터를 따라옴(차이 1px 안)`, m.ghost && Math.abs(m.ghostDx) <= 1 && Math.abs(m.ghostDy) <= 1, `사본 ${m.ghost} · ${m.ghostDx.toFixed(1)}, ${m.ghostDy.toFixed(1)}`);
  check(`[2] ${where} — 파란 선 0 · 끌기 아이콘 0 · 잡은 손`, m.lines === 0 && m.grips === 0 && m.dragging, `선 ${m.lines} · 아이콘 ${m.grips} · 잡은 손 ${m.dragging}`);
  const badShape = m.shapes.filter((g) => Math.abs(g.w - m.srcW) > 0.5 || Math.abs(g.h - m.srcH) > 0.5 || g.scaleOrRotate || !g.ring1Accent);
  check(`[v2.94.0-5] ${where} — 잡은 줄 크기 · 기울기 그대로(시작 · 중간 · 끝 폭 · 높이 = 원래 줄 · transform 에 scale · rotate 0 · 테두리 1px 강조색)`, m.shapes.length === 3 && badShape.length === 0, JSON.stringify({ src: [m.srcW, m.srcH], shapes: m.shapes }));
  if (opts.expectShift !== false) check(`[2] ${where} — 다른 줄이 0.15초 동안 비켜 줌`, m.shiftedTransition.split(',').includes('0.15s'), m.shiftedTransition);
}

async function openManager(page: Page) {
  await page.goto(`${WEB}/#/chart`);
  await page.getByRole('button', { name: '관심 목록 관리 (폴더·순서)' }).click();
  const dlg = page.getByRole('dialog', { name: '관심 종목 편집' });
  await dlg.waitFor();
  await page.waitForTimeout(400);
  return dlg;
}
const folderNames = (dlg: Locator) => dlg.locator('nav li[data-reorder-item]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.reorderItem));
const symbolOrder = (dlg: Locator) => dlg.locator('section [data-reorder-item]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.reorderItem));
const serverFolders = () => (getWatchlist().folders ?? []) as typeof FOLDERS;

async function watchTests(browser: Browser, token: string) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addCookies([{ name: 'as_session', value: token, url: WEB }]);
  const page = await ctx.newPage();
  let dlg = await openManager(page);
  check('[2] 관심 목록 관리 — 시험 폴더 셋이 보임', JSON.stringify(await folderNames(dlg)) === '["drag-a","drag-b","drag-c"]', JSON.stringify(await folderNames(dlg)));

  // 폴더: 가 → 다 자리
  const folders = dlg.locator('nav li[data-reorder-item]');
  checkMid('관심 목록 관리 폴더', await dragMeasure(page, folders, 0, 2));
  check('[2] 관심 목록 관리 폴더 — 놓으면 순서 바뀜(나 · 다 · 가)', JSON.stringify(await folderNames(dlg)) === '["drag-b","drag-c","drag-a"]', JSON.stringify(await folderNames(dlg)));
  check('[2] 관심 목록 관리 폴더 — 놓은 뒤 빈 칸 · 사본 · 비켜 준 자리 0', (await page.locator('[data-reorder-placeholder], [data-reorder-ghost]').count()) === 0 && (await folders.evaluateAll((els) => els.every((e) => !(e as HTMLElement).style.transform))));

  // 종목(폴더 없음): AAPL → 맨 끝
  await dlg.getByRole('button', { name: /폴더 없음/ }).click();
  await page.waitForTimeout(300);
  const rows = dlg.locator('section [data-reorder-item]');
  check('[2] 관심 목록 관리 종목 — 시험 종목 셋이 보임', JSON.stringify(await symbolOrder(dlg)) === '["AAPL","MSFT","NVDA"]', JSON.stringify(await symbolOrder(dlg)));
  checkMid('관심 목록 관리 종목', await dragMeasure(page, rows, 0, 2));
  check('[2] 관심 목록 관리 종목 — 놓으면 순서 바뀜(MSFT · NVDA · AAPL)', JSON.stringify(await symbolOrder(dlg)) === '["MSFT","NVDA","AAPL"]', JSON.stringify(await symbolOrder(dlg)));

  // 종목을 폴더 위에 놓기: NVDA → 다폴더(받는 곳 강조 · 목록 안 줄은 제자리)
  const target = dlg.locator('nav li[data-drop-target="drag-c"]');
  const over = await dragMeasure(page, rows, 1, 1, { over: target, drop: false });
  const ring = await target.evaluate((el) => getComputedStyle(el).boxShadow !== 'none');
  check('[2] 종목을 폴더 위로 — 받는 폴더 강조 · 빈 칸은 제자리', ring && over.placeholders === 1 && Math.abs(over.phTop - over.slotTop) <= 1, `강조 ${ring} · ${over.phTop} vs ${over.slotTop}`);
  await page.mouse.up();
  await page.waitForTimeout(500);
  check('[2] 종목을 폴더 위로 — 놓으면 그 폴더로 옮겨짐', JSON.stringify(await symbolOrder(dlg)) === '["MSFT","AAPL"]', JSON.stringify(await symbolOrder(dlg)));

  // 저장 — 서버(사본 DB)에 그대로 · 새로 열어도 같음. 저장은 타이머(디바운스) 뒤에 간다 — 서버 값이 바뀔 때까지(길어도 5초 · 그 뒤 검사 줄이 판정)
  await until(() => JSON.stringify(serverFolders().map((f) => f.id)) === '["default","drag-b","drag-c","drag-a"]', 5000, 100);
  await settle(page, 1500);
  const saved = serverFolders();
  check('[2] 관심 목록 — 서버에 저장(폴더 순서 나 · 다 · 가 · 다폴더에 NVDA · 폴더 없음 MSFT · AAPL)',
    JSON.stringify(saved.map((f) => f.id)) === '["default","drag-b","drag-c","drag-a"]' && JSON.stringify(saved.find((f) => f.id === 'drag-c')?.symbols) === '["NVDA"]' && JSON.stringify(saved.find((f) => f.id === 'default')?.symbols) === '["MSFT","AAPL"]',
    JSON.stringify(saved));
  await ctx.close();
  const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx2.addCookies([{ name: 'as_session', value: token, url: WEB }]);
  const page2 = await ctx2.newPage();
  dlg = await openManager(page2);
  check('[2] 관심 목록 관리 — 다시 열어도 같은 순서(새 기기)', JSON.stringify(await folderNames(dlg)) === '["drag-b","drag-c","drag-a"]', JSON.stringify(await folderNames(dlg)));
  await ctx2.close();

  // 움직임 줄이기 — 비켜 줄 때 움직임 0
  const ctx3 = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await ctx3.addCookies([{ name: 'as_session', value: token, url: WEB }]);
  const page3 = await ctx3.newPage();
  dlg = await openManager(page3);
  const m = await dragMeasure(page3, dlg.locator('nav li[data-reorder-item]'), 0, 1, { drop: false });
  check('[2] 움직임 줄이기 — 비켜 줄 때 움직임 0(빈 칸은 그대로)', m.placeholders === 1 && m.shiftedTransition.split(',').every((d) => d.trim() === '0s'), m.shiftedTransition);
  await page3.keyboard.press('Escape');
  await page3.mouse.up();
  await page3.waitForTimeout(300);
  check('[2] Esc — 끌기를 그만두면 순서 그대로', JSON.stringify(await folderNames(dlg)) === '["drag-b","drag-c","drag-a"]', JSON.stringify(await folderNames(dlg)));
  await ctx3.close();
}

const shownAccounts = (page: Page) => page.locator('[data-reorder-item]').evaluateAll((els) => els.map((e) => Number((e as HTMLElement).dataset.reorderItem)));
const madeFirst = () => listAccounts().map((a) => a.id).filter((id) => made.includes(id));

async function accountTests(browser: Browser, token: string, view: 'card' | 'list') {
  setAccountsView(view);
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addCookies([{ name: 'as_session', value: token, url: WEB }]);
  const page = await ctx.newPage();
  await page.goto(`${WEB}/#/portfolio/paper`);
  const sel = view === 'card' ? 'article[data-reorder-item]' : 'tr[data-reorder-item]';
  await page.waitForSelector(sel, { timeout: 15000 });
  await settle(page, 800);
  const items = page.locator(sel);
  const before = (await shownAccounts(page)).filter((id) => made.includes(id));
  const where = `계좌 모아보기 ${view === 'card' ? '카드' : '목록'}`;
  checkMid(where, await dragMeasure(page, items, 0, 2));
  await settle(page, 800);
  const after = (await shownAccounts(page)).filter((id) => made.includes(id));
  const want = [before[1], before[2], before[0]];
  check(`[2] ${where} — 놓으면 순서 바뀜`, JSON.stringify(after) === JSON.stringify(want), `${JSON.stringify(before)} → ${JSON.stringify(after)}`);
  check(`[2] ${where} — 서버에 저장`, JSON.stringify(madeFirst()) === JSON.stringify(want), JSON.stringify(madeFirst()));
  // 놓은 자리의 클릭이 계좌 열기로 번지지 않음(주소 그대로)
  // 계좌를 열면 모아보기 줄이 사라진다(주소는 그대로인 화면)
  check(`[2] ${where} — 놓은 뒤 계좌 상세가 열리지 않음(모아보기 그대로)`, (await items.count()) >= 3, String(await items.count()));
  await page.reload();
  await page.waitForSelector(sel, { timeout: 15000 });
  await page.waitForTimeout(500);
  check(`[2] ${where} — 다시 열어도 같은 순서`, JSON.stringify((await shownAccounts(page)).filter((id) => made.includes(id))) === JSON.stringify(want));
  // 짧은 클릭은 그대로 열기
  await items.first().click();
  await page.waitForTimeout(500);
  check(`[2] ${where} — 짧은 클릭은 그대로 계좌 열기(모아보기 줄이 사라짐)`, (await items.count()) === 0, String(await items.count()));
  await ctx.close();
}

let server: ChildProcess | null = null;
let serverLog = '';
let viteClose: (() => Promise<void>) | null = null;
try {
  server = spawn('node_modules/.bin/tsx', ['server/index.ts'], {
    cwd: root,
    detached: true,
    env: { ...process.env, API_PORT: String(API_PORT), INDICATORS_PORT: process.env.INDICATORS_PORT ?? '5002', ...TEST_SERVER_SWITCHES },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stdout!.on('data', (d) => (serverLog += d));
  server.stderr!.on('data', (d) => (serverLog += d));
  for (let i = 0; ; i++) {
    try {
      if ((await fetch(`${API}/api/version`)).ok) break;
    } catch {
      /* 아직 */
    }
    if (i > 100) throw new Error(`시험 서버가 뜨지 않았습니다\n${serverLog.slice(-1500)}`);
    await new Promise((r) => setTimeout(r, 500));
  }
  const { createServer } = await import('vite');
  const vite = await createServer({
    root,
    configFile: path.join(root, 'vite.config.ts'),
    logLevel: 'error',
    server: { host: '127.0.0.1', port: WEB_PORT, strictPort: true, hmr: false, proxy: { '/api': { target: API, changeOrigin: false } } },
  });
  await vite.listen();
  viteClose = () => vite.close();
  const { createSession } = await import('../server/auth');
  const token = createSession('dragreorder-test');
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    await watchTests(browser, token);
    await accountTests(browser, token, 'card');
    await accountTests(browser, token, 'list');
  } finally {
    await browser.close();
  }
} catch (e) {
  fail++;
  console.log(`FAIL  시험 중 오류 — ${(e as Error).message}`);
} finally {
  if (viteClose) await (viteClose as () => Promise<void>)().catch(() => {});
  if (server) {
    try {
      process.kill(-server.pid!, 'SIGTERM');
    } catch {
      server.kill('SIGTERM');
    }
  }
  // 사본 DB 되돌리기
  for (const id of made) deleteAccount(id);
  reorderAccounts(savedOrder);
  setAccountsView(savedView);
  saveWatchlist({ folders: savedWatch.folders ?? [], baseRevision: getWatchlist().revision });
  getDb().prepare(`DELETE FROM auth_sessions WHERE user_agent = 'dragreorder-test'`).run();
}

console.log(`\n끌어서 순서 바꾸기 시험 — 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
