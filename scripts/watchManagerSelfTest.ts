/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
/**
 * 폰 「관심 종목 편집」(관심 목록 관리) 창 시험(`npm run watchmanager:test` · v2.95.1) — 위에서 아래로 한 줄씩 쌓은 모양과 하는 일. 크롬 · WebKit.
 *
 * [모양] 폭 여섯 × 높이 둘: 차례(폴더 칩 → 고른 폴더 줄 → 도구 → 찾기 칸 → 종목 → 안내 → 동기화) · 보통 길이 폴더 이름 말줄임 없음 ·
 *        찾기 칸 폭 전체 · 누르는 칸(보이지 않는 바깥 칸까지) 44 이상 · 서로 겹치지 않음 · 종목 칸 네 줄 이상.
 *        안내 글에 키 안내(Alt + ↑↓) 없음(v2.95.2 · 마우스 화면은 있음 — `dangertone:test` [키 안내]) ·
 *        가로 넘침 · 흔들림 · 글 겹침은 `phonewidth:test` 「관심 목록 관리 창」 두 장면이 잰다.
 * [동작] 402 × 874: 폴더 고르기 · 추가 · 이름 바꾸기 · 삭제(확인 창) · 군 이동 · 종목 추가 · 삭제 · 정렬 · 순서 바꾸기(종목 · 폴더 · 폴더 위에 놓기) · 서버와 다시 맞추기.
 *        저장은 가짜 서버(메모리)가 받은 폴더로 본다. 끌기는 크롬 = 손가락(길게 누르기 · CDP) · WebKit = 마우스(손가락 끌기를 보낼 수 없음).
 *
 * `/api` 는 모두 가짜 응답(사용자 서버 · 토스 · Gemini 0). 화면은 이 시험이 띄운 Vite. `--engine chrome|webkit` · `--shot [폴더]`(안 적으면 `docs/design-check/<지금 버전>`).
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import { testPort } from './lib/testServerEnv';
import path from 'node:path';
import { chromium, webkit, type Browser, type Locator, type Page } from 'playwright';
import { createBrowserStepGuard } from './lib/browserStepGuard';
import { shotDir } from './lib/sceneList';
import { settle, until } from './lib/settle';
import { POPUPS, press, reply, WATCH_FOLDER_SAMPLE } from './lib/phoneScenes';

const root = path.resolve(import.meta.dirname, '..');
const PORT = testPort(5188); // 함께 돌리기 자리마다 다른 포트(lib/testServerEnv)
const WEB = `http://127.0.0.1:${PORT}`;
const WIDTHS = [320, 375, 390, 402, 430, 440];
const HEIGHTS = [874, 660];
const argOf = (n: string) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : undefined);
const ENGINE = argOf('--engine');
const SHOT = shotDir();

const guard = createBrowserStepGuard();
let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = '') {
  guard.mark(name);
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? ` — ${detail}` : ''}`);
}

interface Folder { id: string; name: string; symbols: string[] }
const scene = POPUPS.find((s) => s.name === '관심 목록 관리 창 · 종목 추가')!;

async function open(browser: Browser, width: number, height: number) {
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true });
  await ctx.addInitScript('window.__name = (f) => f');
  // 맥 WebKit 의 스크롤 막대는 폭 8 을 차지한다 — 아이폰처럼 0 으로(`phoneWidthSelfTest` 와 같음)
  await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => {
    const s = document.createElement('style');
    s.textContent = '*::-webkit-scrollbar { width: 0 !important; height: 0 !important }';
    document.head.append(s);
  }));
  const page = await ctx.newPage();
  const server = { folders: structuredClone(WATCH_FOLDER_SAMPLE) as Folder[], revision: 1, puts: 0, gets: 0 };
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.route(/\/api\//, (r) => {
    const u = r.request().url().replace(WEB, '');
    const method = r.request().method();
    if (u.startsWith('/api/user-data/watchlist')) {
      if (method === 'PUT') {
        const body = r.request().postDataJSON() as { folders?: Folder[] };
        if (body.folders) server.folders = body.folders;
        server.revision++;
        server.puts++;
      } else server.gets++;
      return r.fulfill({ json: { folders: server.folders, recent: [], revision: server.revision, updatedAt: '2026-12-23T00:00:00.000Z' } }).catch(() => {});
    }
    if (u.startsWith('/api/stocks/search')) return r.fulfill({ json: { results: [{ symbol: 'TSLA', name: '테슬라', englishName: 'Tesla', market: 'NASDAQ' }] } }).catch(() => {});
    const x = reply(u, method, { ...scene, override: undefined });
    return r.fulfill(x ? { status: x.status ?? 200, json: x.json ?? {} } : { status: 503, json: { error: '시험 — 없음' } }).catch(() => {});
  });
  await guard.step(`페이지 열기(${width}×${height})`, () => page.goto(`${WEB}/#/portfolio`));
  await settle(page, 3000);
  await guard.step('관심 목록 관리 창 열기', async () => {
    await press('관심 목록')(page);
    await press(/관심 목록 관리/)(page);
  });
  return { ctx, page, server, errors, dlg: page.getByRole('dialog', { name: '관심 종목 편집' }) };
}

/** 창 안을 잰다 — 어긋난 것만 돌려준다 */
const shape = (page: Page) =>
  page.evaluate(() => {
    const bad: string[] = [];
    const dlg = [...document.querySelectorAll('[role="dialog"]')].pop()!;
    const box = (el: Element) => el.getBoundingClientRect();
    const need = (name: string, el: Element | null | undefined) => {
      if (!el) bad.push(`${name} 없음`);
      return el ?? dlg;
    };
    const chips = need('칩 줄', dlg.querySelector('[data-testid="phone-folder-chips"]'));
    const search = need('찾기 칸', dlg.querySelector('section input[data-size="field"]'));
    const list = need('종목 칸', dlg.querySelector('section [data-list]'));
    const text = (t: string) => [...dlg.querySelectorAll('p, span')].find((e) => e.textContent?.startsWith(t));
    const order: [string, Element][] = [
      ['칩 줄', chips],
      ['고른 폴더 줄', need('이름 바꾸기', dlg.querySelector('button[aria-label="이름 바꾸기"]'))],
      ['도구 줄', need('전체', dlg.querySelector('section label'))],
      ['찾기 칸', search],
      ['종목 칸', list],
      ['안내 글', need('안내 글', text('변경은 바로'))],
      ['동기화 줄', need('동기화 줄', text('서버'))],
    ];
    for (let i = 1; i < order.length; i++) if (box(order[i][1]).top < box(order[i - 1][1]).bottom - 0.5) bad.push(`차례 ${order[i - 1][0]} → ${order[i][0]}`);
    for (const c of chips.querySelectorAll('button')) if (c.scrollWidth > c.clientWidth) bad.push(`칩 말줄임 「${c.textContent}」`);
    const name = dlg.querySelector<HTMLElement>('nav span.truncate');
    if (!name || name.scrollWidth > name.clientWidth) bad.push(`폴더 이름 말줄임 「${name?.textContent}」`);
    if (Math.abs(box(search).width - (innerWidth - 32)) > 1) bad.push(`찾기 칸 폭 ${box(search).width}`);
    if (box(search).height < 44) bad.push(`찾기 칸 높이 ${box(search).height}`);
    if (list.clientHeight < 4 * 48 - 1) bad.push(`종목 칸 높이 ${list.clientHeight}`);
    // 누르는 칸 — 요소와 보이지 않는 바깥 칸(::after) 가운데 큰 것
    const hits = [...dlg.querySelectorAll('button, input, [role="tab"], a')].filter((e) => box(e).width > 0).map((e) => {
      const r = box(e);
      const a = getComputedStyle(e, '::after');
      const on = a.content !== 'none' && a.position === 'absolute';
      const w = Math.max(r.width, on ? parseFloat(a.width) || 0 : 0);
      const h = Math.max(r.height, on ? parseFloat(a.height) || 0 : 0);
      const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
      return { e, w, h, l: x - w / 2, r: x + w / 2, t: y - h / 2, b: y + h / 2, n: (e.getAttribute('aria-label') ?? (e.textContent || e.tagName)).slice(0, 20) };
    });
    for (const x of hits) if (Math.min(x.w, x.h) < 43.5) bad.push(`누르는 칸 ${x.n} ${Math.round(x.w)}×${Math.round(x.h)}`);
    // 종목 칸 안은 밀리므로 바깥 단추와 견주지 않는다
    const inList = (e: Element) => list.contains(e);
    for (let i = 0; i < hits.length; i++)
      for (let j = i + 1; j < hits.length; j++) {
        const [p, q] = [hits[i], hits[j]];
        if (inList(p.e) !== inList(q.e)) continue;
        const [ox, oy] = [Math.min(p.r, q.r) - Math.max(p.l, q.l), Math.min(p.b, q.b) - Math.max(p.t, q.t)];
        if (ox > 1 && oy > 1) bad.push(`겹침 ${p.n} ↔ ${q.n} (${Math.round(ox)}×${Math.round(oy)})`);
      }
    if (/Alt|↑↓/.test((text('변경은 바로') as HTMLElement | undefined)?.innerText ?? '')) bad.push('안내 글에 키 안내(손가락 화면 — 테마 9-1 R9)');
    return { bad, hits: hits.length };
  });

async function shapes(engine: string, browser: Browser) {
  const { ctx, page, dlg, errors } = await open(browser, WIDTHS[0], HEIGHTS[0]);
  await dlg.getByRole('button', { name: /^미국 반도체/ }).tap();
  await dlg.getByRole('button', { name: '종목 추가', exact: true }).tap();
  for (const height of HEIGHTS)
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height });
      await settle(page, 900, 150);
      const m = await guard.step(`재기 ${engine} ${width}×${height}`, () => shape(page));
      check(`[모양] ${engine} ${width}×${height} — 차례 · 이름 말줄임 0 · 찾기 칸 폭 전체 · 누르는 칸 ${m.hits}개 44 이상 · 겹침 0`, !m.bad.length && m.hits >= 14, m.bad.join(' | '));
      if (SHOT) await page.screenshot({ path: path.join(SHOT, `${engine}_${width}x${height}.png`) });
    }
  check(`[모양] ${engine} — 화면 오류 0`, !errors.length, errors.join(' | '));
  await ctx.close();
}

async function actions(engine: string, browser: Browser) {
  const { ctx, page, dlg, server, errors } = await open(browser, 402, 874);
  const cdp = engine === 'chrome' ? await ctx.newCDPSession(page) : null;
  const chip = (name: string) => dlg.getByTestId('phone-folder-chips').getByRole('button', { name: new RegExp(`^${name.replace(/[+]/g, '\\$&')}`) });
  const button = (name: string) => dlg.getByRole('button', { name, exact: true });
  const rows = () => dlg.locator('section [data-reorder-item]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.reorderItem).join());
  const of = (id: string) => server.folders.find((f) => f.id === id)?.symbols.join();
  const names = () => server.folders.slice(1).map((f) => f.name).join();
  const tap = async (l: Locator) => {
    await l.tap({ timeout: 8000 });
    await settle(page, 900, 150);
  };
  const confirm = (title: string) => tap(page.getByRole('dialog', { name: title }).getByRole('button', { name: '삭제', exact: true }));
  /** 서버(가짜)에 그 모양으로 저장될 때까지 — 저장은 타이머 뒤에 간다 */
  const saved = async (what: string, ok: () => boolean) => {
    await until(ok, 5000, 100);
    check(`[동작] ${engine} ${what}`, ok(), JSON.stringify(server.folders));
  };
  const drag = async (from: Locator, to: Locator) => {
    const [a, b] = [(await from.boundingBox())!, (await to.boundingBox())!];
    const p = { x: a.x + a.width / 2, y: a.y + a.height / 2 };
    const q = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    const path_ = Array.from({ length: 8 }, (_, i) => ({ x: p.x + ((q.x - p.x) * (i + 1)) / 8, y: p.y + ((q.y - p.y) * (i + 1)) / 8 }));
    if (cdp) {
      const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: { x: number; y: number }) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [at] : [] });
      await send('touchStart', p);
      await page.waitForTimeout(400); // 길게 누르기 0.3초 — 화면 바뀜으로 잡히지 않는 시간
      for (const at of path_) await send('touchMove', at);
      await page.waitForTimeout(200); // 비켜 주는 움직임 0.15초
      await send('touchEnd');
    } else {
      await page.mouse.move(p.x, p.y);
      await page.mouse.down();
      for (const at of path_) await page.mouse.move(at.x, at.y);
      await page.waitForTimeout(200); // 비켜 주는 움직임 0.15초
      await page.mouse.up();
    }
    await settle(page, 1200);
  };

  check(`[동작] ${engine} 처음 = 「폴더 없음」 종목`, (await rows()) === 'AAPL,005930,BRK.B', await rows());
  await tap(chip('미국 반도체'));
  check(`[동작] ${engine} 폴더 고르기 → 그 폴더 종목`, (await rows()) === 'NVDA,MRVL,GOOGL', await rows());

  const symbolRow = (s: string) => dlg.locator(`section [data-reorder-item="${s}"]`);
  await drag(symbolRow('NVDA'), symbolRow('GOOGL'));
  await saved('종목 순서 바꾸기(길게 눌러 끌기)', () => of('w-semi') === 'MRVL,GOOGL,NVDA');
  await drag(symbolRow('NVDA'), chip('배당'));
  await saved('종목을 폴더 칩 위에 놓기 → 그 폴더로', () => of('w-semi') === 'MRVL,GOOGL' && of('w-div') === 'BE,NVDA');
  await drag(chip('배당'), chip('미국 반도체'));
  await saved('폴더 순서 바꾸기(칩을 길게 눌러 옆으로)', () => names().startsWith('배당,미국 반도체'));

  await dlg.getByRole('checkbox', { name: 'MRVL 선택' }).tap();
  await tap(button('군 이동'));
  await tap(button('배당'));
  await saved('군 이동', () => of('w-semi') === 'GOOGL' && of('w-div') === 'BE,NVDA,MRVL');

  await tap(button('종목 추가'));
  const field = dlg.locator('section input[data-size="field"]');
  await field.fill('테슬라');
  await dlg.getByRole('button', { name: /TSLA/ }).tap({ timeout: 8000 });
  await saved('종목 추가(목록에서 고르기)', () => of('w-semi') === 'GOOGL,TSLA');
  await field.fill('AMD');
  await dlg.locator('[data-search-submit]').scrollIntoViewIfNeeded();
  await dlg.getByRole('button', { name: /TSLA — / }).waitFor();
  await dlg.locator('h2').first().tap(); // 바깥을 누르면 목록만 닫힌다 — 적은 티커 그대로(Esc 는 글을 지움 — 공통 13절)
  await tap(dlg.locator('[data-search-submit]'));
  await saved('종목 추가(아래 줄 단추 — 적은 티커 그대로)', () => of('w-semi') === 'GOOGL,TSLA,AMD');
  await tap(button('취소'));
  check(`[동작] ${engine} [취소] → 찾기 칸 닫힘`, (await field.count()) === 0);

  await tap(button('직접 설정한 순'));
  check(`[동작] ${engine} 정렬 전환`, (await button('이름순').count()) === 1);
  await tap(button('이름순'));
  await tap(button('등락률순'));

  await tap(dlg.getByRole('checkbox', { name: '전체' }));
  check(`[동작] ${engine} [전체] 고르기`, (await dlg.locator('section [data-list] input:checked').count()) === 3);
  await tap(dlg.getByRole('checkbox', { name: '전체' }));
  await dlg.getByRole('checkbox', { name: 'AMD 선택' }).tap();
  await tap(button('삭제'));
  await confirm('관심 종목 삭제');
  await saved('종목 삭제(확인 창)', () => of('w-semi') === 'GOOGL,TSLA');

  await tap(button('이름 바꾸기'));
  await dlg.getByRole('textbox', { name: '폴더 이름' }).fill('반도체');
  await page.keyboard.press('Enter');
  await saved('폴더 이름 바꾸기', () => names().startsWith('배당,반도체'));
  await tap(chip('+ 폴더 추가'));
  await dlg.getByPlaceholder('폴더 이름').fill('새 폴더');
  await page.keyboard.press('Enter');
  await saved('폴더 추가', () => names().endsWith('새 폴더'));
  await tap(dlg.getByRole('button', { name: '반도체 폴더 삭제' }));
  await confirm("'반도체' 폴더 삭제");
  await saved('폴더 삭제(확인 창) → 종목은 「폴더 없음」 으로', () => !names().includes('반도체') && of('default') === 'AAPL,005930,BRK.B,GOOGL,TSLA');
  check(`[동작] ${engine} 폴더 삭제 뒤 「폴더 없음」 이 고른 폴더 · 이름 바꾸기 단추 없음`, (await chip('폴더 없음').getAttribute('aria-pressed')) === 'true' && (await button('이름 바꾸기').count()) === 0);

  const before = server.gets;
  await tap(button('서버와 다시 맞추기'));
  await until(() => server.gets > before, 5000, 100);
  check(`[동작] ${engine} [서버와 다시 맞추기] — 서버를 다시 읽음`, server.gets > before, `${before} → ${server.gets}`);
  check(`[동작] ${engine} — 화면 오류 0`, !errors.length, errors.join(' | '));
  await ctx.close();
}

const { createServer } = await import('vite');
const vite = await guard.step('Vite 띄우기', async () => {
  const v = await createServer({ root, configFile: path.join(root, 'vite.config.ts'), logLevel: 'error', server: { host: '127.0.0.1', port: PORT, strictPort: true, hmr: false } });
  await v.listen();
  return v;
});
const ENGINES = ([['chrome', () => chromium.launch({ channel: 'chrome' })], ['webkit', () => webkit.launch()]] as const).filter(([n]) => !ENGINE || n === ENGINE);
await Promise.all(
  ENGINES.map(async ([engine, launch]) => {
    const browser = await guard.step(`${engine} 띄우기`, () => launch());
    await Promise.all(
      [shapes, actions].map((run) => run(engine, browser).catch((e) => check(`${engine} ${run.name} — 끝까지 돎`, false, String(e).replace(/\u001b\[\d+m/g, '').replace(/\s+/g, ' ').slice(0, 600)))),
    );
    await guard.step(`${engine} 닫기`, () => browser.close());
  }),
);
await guard.step('Vite 닫기', () => vite.close());
console.log(`\n폰 관심 목록 관리 창 — 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
