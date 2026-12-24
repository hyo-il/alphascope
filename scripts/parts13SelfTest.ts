/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
/**
 * 공통 13절 부품 시험(`npm run parts13:test` · v2.95.4) — 탭 · 딱지와 칩 · 카드 · 표 · 검색 칸 · 스크롤 막대. 줄마다 지시서 「꼭 지킬 동작」 하나.
 *
 * [린트] `lib/parts13` 규칙 — 같은 일 부품 둘 · 직접 그린 것은 잡고 바른 줄은 통과 · 뺀 곳 목록이 살아 있음.
 * [탭] 보는 칸만 바뀜 · ← → 키 · 다시 열면 마지막 탭(주소에 탭이 있으면 주소 먼저) · [딱지] 누를 수 없음 · 칩 초점 테두리 · 지우기 칩 툴팁 ·
 * [카드] 전체 누름 · 뼈대 · 안 여백 위아래 12 / 좌우 16 · 줄 사이 8 · 카드 사이 8 · [표] 머리 줄 고정 · 숫자 오른쪽 · 폰은 상자 안에서만 밀기 · [검색] 0.3초 · × · Esc · 폰 글 16 · 1280 이상 자리(제목 줄 52 오른쪽 · 폭 260 · ⌘K) · [막대] 한 모양.
 * 「고친 곳 말고는 그대로」 는 `desktop:test` 가 본다.
 *
 * `/api` 는 모두 가짜 응답(사용자 서버 · 토스 · Gemini 0). 화면은 이 시험이 띄운 Vite.
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import { testPort } from './lib/testServerEnv';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Page } from 'playwright';
import { createBrowserStepGuard } from './lib/browserStepGuard';
import { settle } from './lib/settle';
import { PAGES, POPUPS, reply, type Scene } from './lib/phoneScenes';
import { PARTS13_NAMES_OK, PARTS13_OK, parts13Hits } from './lib/parts13';

const root = path.resolve(import.meta.dirname, '..');
const PORT = testPort(5217); // 함께 돌리기 자리마다 다른 포트(lib/testServerEnv)
const WEB = `http://127.0.0.1:${PORT}`;
const guard = createBrowserStepGuard();
let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = '') {
  guard.mark(name);
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? ` — ${detail}` : ''}`);
}
const code = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

// ───────── [린트] ─────────
{
  const F = 'src/components/x/Fake.tsx';
  // [줄 글, 잡혀야 하는 칸(없으면 통과)]
  const rows: [string, string?][] = [
    ['<button role="tab" onClick={f}>가</button>', '탭 직접'],
    ['<div className="[scrollbar-width:thin]" />', '스크롤 막대 직접'],
    ['<div className="rounded-card bg-bg-secondary p-4">', '카드 여백 직접'],
    ['<div className={`${CARD} text-sm`}>'],
    ['<thead className="bg-bg-secondary">', '표 머리 줄'],
    ['<td className="px-2 tabular-nums">1</td>', '표 숫자 왼쪽'],
    ['<span className="rounded bg-bg-tertiary px-1.5 text-caption">가</span>', '딱지 직접'],
    ['<span\n  data-x\n  className={`rounded px-1.5 text-caption ${on ? \'bg-accent/15\' : \'\'}`}>가</span>', '딱지 직접'],
    ['<button className="rounded-full px-3" onClick={() => f(1)}>가</button>', '칩 직접'],
    ['<Input value={v} onChange={(e) => set(e)} placeholder="종목 검색" />', '검색 칸 직접'],
    ['<input type="search" />', '검색 칸 직접'],
    ['function MyTabs() { return <div />; }', '같은 일 부품 둘'],
    ['const StateBadge = () => <span />;', '같은 일 부품 둘'],
    ['<thead className={`${TABLE_HEAD} whitespace-nowrap`}>'],
    ['<td className="text-right tabular-nums">1</td>'],
    ['<td className={`${TABLE_NUM_COL} tabular-nums`}>1</td>'],
    ['<Badge tone="warning">모의</Badge>'],
    ['<Input placeholder="계좌 이름" />'],
    ['const StateBadge = () => <Badge>가</Badge>;'],
    ['// <button role="tab">'],
  ];
  const wrong = rows.flatMap(([src, id]) => {
    const got = parts13Hits(F, src).map((h) => h.id);
    return (id ? got.length === 1 && got[0] === id : got.length === 0) ? [] : [`${src} → ${got.join(',') || '통과'}`];
  });
  check(`[린트] 가짜 줄 ${rows.length}개 — 같은 일 부품 둘 · 직접 그린 부품은 실패 · 바른 줄은 통과`, wrong.length === 0, wrong.join(' | '));
  const noName = parts13Hits('src/components/ui/SearchField.tsx', code('src/components/ui/SearchField.tsx').replace('aria-label="지우기"', ''));
  check('[린트] 검색 칸 지우기의 aria-label 을 빼면 실패', noName.some((h) => h.id === '검색 지우기 이름'), JSON.stringify(noName));
  const dead = [
    ...PARTS13_OK.filter((o) => !fs.existsSync(path.join(root, o.file)) || !code(o.file).includes(o.has)).map((o) => `${o.file} ${o.has}`),
    ...Object.keys(PARTS13_NAMES_OK).filter((n) => !fs.readdirSync(path.join(root, 'src/components'), { recursive: true, encoding: 'utf8' }).some((f) => f.endsWith('.tsx') && code(`src/components/${f}`).includes(n))),
  ];
  check('[린트] 뺀 곳 목록이 모두 지금 코드에 있음', dead.length === 0, dead.join(' · '));
}

// ───────── 화면 ─────────
const { createServer } = await import('vite');
const vite = await guard.step('Vite 띄우기', async () => {
  const v = await createServer({ root, configFile: path.join(root, 'vite.config.ts'), logLevel: 'error', server: { host: '127.0.0.1', port: PORT, strictPort: true, hmr: false } });
  await v.listen();
  return v;
});
const browser = await guard.step('브라우저 띄우기', () => chromium.launch({ channel: 'chrome' }));

const scene = (name: string) => [...PAGES, ...POPUPS].find((s) => s.name === name)!;
interface Opened { page: Page; urls: string[]; close: () => Promise<void> }
/** 장면 하나 열기 — `hold` 에 맞는 응답은 오지 않는다(불러오는 중에 머무름) */
async function open(s: Scene, width: 402 | 1440, hold?: RegExp): Promise<Opened> {
  const phone = width === 402;
  const ctx = await browser.newContext({ viewport: { width, height: phone ? 874 : 900 }, hasTouch: phone, isMobile: phone });
  await ctx.addInitScript('window.__name = (f) => f');
  const urls: string[] = [];
  await ctx.route(/\/api\//, (r) => {
    const u = r.request().url().replace(WEB, '');
    urls.push(u);
    if (hold?.test(u)) return;
    const x = reply(u, r.request().method(), s);
    return r.fulfill({ status: x ? (x.status ?? 200) : 503, json: x ? (x.json ?? {}) : { error: '시험 — 없음' } }).catch(() => {});
  });
  const page = await ctx.newPage();
  if (s.fixed) await page.clock.setFixedTime(new Date(s.fixed));
  await guard.step(`${width} ${s.name} 열기`, () => page.goto(`${WEB}/${s.hash}`));
  await settle(page, 2500);
  if (s.act) await guard.step(`${width} ${s.name} 준비`, () => s.act!(page));
  return { page, urls, close: () => ctx.close() };
}
const focused = (page: Page) => page.evaluate(() => (document.activeElement as HTMLElement | null)?.innerText?.trim() ?? '');
/** 화면 탭 줄(오른쪽 관심 판의 탭은 뺌) */
const TABS = '[role="tablist"]:not([data-testid="watch-panel"] *)';
const selectedTab = (page: Page) => page.locator(`${TABS} [role="tab"][aria-selected="true"]`).first().innerText();

async function tabs() {
  const { page, close } = await open(scene('매수 판단'), 1440);
  const outside = () =>
    page.evaluate((sel) => {
      const list = document.querySelector(sel)!;
      const r = list.getBoundingClientRect();
      const side = [...document.querySelectorAll('nav, [data-testid="watch-panel"], [role="tab"]')].map((e) => JSON.stringify(e.getBoundingClientRect().toJSON()));
      return `${r.x},${r.y},${r.width} ${side.join('|')}`;
    }, TABS);
  const before = await outside();
  const label = await selectedTab(page);
  await page.getByRole('tab', { name: '히스토리', exact: true }).click();
  await settle(page, 800);
  const after = await outside();
  check('[탭] 누르면 보는 칸만 바뀜 — 메뉴 · 관심 판 · 탭 줄 자리는 그대로', label === '매수 판단' && (await selectedTab(page)) === '히스토리' && before === after, `${label} · ${before === after}`);
  await page.keyboard.press('ArrowLeft');
  await settle(page, 300);
  const left = [await selectedTab(page), await focused(page)];
  await page.keyboard.press('ArrowRight');
  await settle(page, 300);
  const right = [await selectedTab(page), await focused(page)];
  check('[탭] ← → 키로 옆 탭(초점도 따라감)', left.join() === '매수 판단,매수 판단' && right.join() === '히스토리,히스토리', `${left} / ${right}`);
  const stops = await page.locator(`${TABS} [role="tab"][tabindex="0"]`).count();
  check('[탭] Tab 키는 고른 탭 하나에만 멈춤', stops === 1, String(stops));
  // 메뉴로 나갔다 다시 열기
  await page.getByRole('button', { name: '매매 규칙', exact: true }).first().click();
  await settle(page, 600);
  await page.getByRole('button', { name: '매수 판단', exact: true }).first().click();
  await settle(page, 800);
  check('[탭] 다시 열면 마지막에 본 탭(메뉴로 다시 옴)', (await selectedTab(page)) === '히스토리', await selectedTab(page));
  await page.evaluate(() => (location.hash = '#/swing/list'));
  await settle(page, 800);
  check('[탭] 주소에 탭이 적혀 있으면 주소가 먼저', (await selectedTab(page)) === '매수 판단', await selectedTab(page));
  await close();

  const c = await open(scene('차트 · 뉴스'), 402);
  await guard.step('차트 다시 열기', () => c.page.reload());
  await settle(c.page, 2500);
  await scene('차트').act!(c.page);
  const news = await c.page.getByRole('tab', { name: '뉴스', exact: true }).first().getAttribute('aria-selected');
  check('[탭] 차트 아래 탭 — 앱을 다시 열어도 마지막 탭', news === 'true', String(news));
  await c.close();
}

async function badges() {
  const a = await open(scene('계좌 관리 카드'), 1440);
  const bad = await a.page.evaluate(() => {
    const all = [...document.querySelectorAll<HTMLElement>('[data-badge]')];
    return { n: all.length, bad: all.filter((b) => b.tagName !== 'SPAN' || b.tabIndex >= 0 || b.hasAttribute('role') || b.querySelector('button, a') || Math.round(b.getBoundingClientRect().height) !== 20).map((b) => b.outerHTML.slice(0, 120)) };
  });
  check(`[딱지] 보기만 하는 딱지 ${bad.n}개 — 누를 수 없음(단추 · 초점 · 역할 없음) · 높이 20`, bad.n > 0 && bad.bad.length === 0, bad.bad.join(' | '));
  await a.close();

  const c = await open(scene('증시 일정'), 1440);
  const chip = c.page.locator('button[data-chip]').first();
  await chip.focus();
  await c.page.keyboard.press('Tab');
  await c.page.keyboard.press('Shift+Tab');
  await settle(c.page, 400);
  const ring = await chip.evaluate((el) => {
    const s = getComputedStyle(el);
    return `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}`;
  });
  const on = await chip.getAttribute('aria-pressed');
  await c.page.keyboard.press('Space');
  check('[딱지] 누르는 칩 — 키보드 초점 테두리 · 눌러서 켜고 끔', /^solid 1px/.test(ring) && (await chip.getAttribute('aria-pressed')) !== on, `${ring} · ${on}`);
  await c.close();

  // 지정 종목 창의 고른 종목 칩(가짜 목록 둘)
  const base = reply('/api/gemini/scheduled', 'GET', scene('백테스트'))?.json as object;
  const picked: Scene = { ...scene('검증 기록 · AI 분석'), override: (u) => (u === '/api/gemini/scheduled' ? { json: { ...base, symbols: ['AAPL', 'NVDA'] } } : undefined) };
  const b = await open(picked, 1440);
  await b.page.getByText('내가 지정한 종목').first().locator('xpath=..').getByRole('button', { name: '설정', exact: true }).first().click();
  await settle(b.page, 800);
  await b.page.getByRole('dialog').getByRole('button', { name: /펼치기/ }).click();
  await settle(b.page, 500);
  const x = b.page.locator('[data-chip="remove"] button').first();
  const n = await b.page.locator('[data-chip="remove"]').count();
  await x.hover();
  const tip = b.page.locator('[role="tooltip"]');
  const seen = await tip.first().innerText({ timeout: 5000 }).catch(() => '');
  await x.click();
  check('[딱지] 지우기 칩 — × 에 툴팁 「지우기」 · 누르면 빠짐', n === 2 && seen === '지우기' && (await b.page.locator('[data-chip="remove"]').count()) === 1, `${n}개 · 툴팁 「${seen}」`);
  await b.close();
}

async function cards() {
  const a = await open(scene('종목 탐색'), 1440);
  const card = a.page.locator('section button').filter({ hasText: 'NVDA' }).first();
  const box = (await card.boundingBox())!;
  // 글이 없는 아래 오른쪽 구석을 눌러도 카드가 눌린다
  await a.page.mouse.click(box.x + box.width - 5, box.y + box.height - 5);
  await settle(a.page, 1500);
  const hash = await a.page.evaluate(() => location.hash);
  check('[카드] 카드 전체가 눌림(글 없는 구석도)', hash.startsWith('#/chart'), hash);
  await a.close();

  const b = await open(scene('계좌 관리 카드'), 1440);
  const acc = (await b.page.locator('article[role="button"]').first().boundingBox())!;
  await b.page.mouse.click(acc.x + 8, acc.y + acc.height - 8);
  await settle(b.page, 1500);
  check('[카드] 계좌 카드도 전체가 눌림', (await b.page.getByRole('button', { name: /계좌 모아보기/ }).count()) > 0);
  await b.close();

  for (const w of [402, 1440] as const) {
    const c = await open(scene('계좌 관리 카드'), w, /^\/api\/paper\/accounts(\?|$|\/overview)|^\/api\/paper\/overview/);
    const got = await c.page.evaluate(() => ({ sk: document.querySelectorAll('.skeleton').length, art: document.querySelectorAll('article[role="button"]').length }));
    check(`[카드] ${w} 불러오는 중에는 카드 모양 뼈대`, got.sk > 0 && got.art === 0, `${JSON.stringify(got)} ${c.urls.filter((u) => u.includes('paper')).join(' ')}`);
    await c.close();
  }
}

/** 카드 하나 — 안 여백 · 보이는 자식끼리의 위아래 사이 · 옆 카드와의 사이 */
const measureCards = (page: Page, sel: string) =>
  page.evaluate((q) => {
    const all = [...document.querySelectorAll<HTMLElement>(q)].filter((e) => e.getClientRects().length);
    const px = (v: string) => Math.round(parseFloat(v) * 10) / 10;
    const rect = (e: Element) => e.getBoundingClientRect();
    const gaps = (box: HTMLElement) => {
      const kids = [...box.children].filter((k) => k.getClientRects().length).map(rect);
      return kids.slice(1).map((r, i) => Math.round((r.top - kids[i].bottom) * 10) / 10);
    };
    const between = all.slice(1).flatMap((e, i) => {
      const [a, b] = [rect(all[i]), rect(e)];
      if (e.parentElement !== all[i].parentElement && e.parentElement?.parentElement !== all[i].parentElement?.parentElement) return [];
      return [Math.round((Math.abs(a.top - b.top) < 2 ? b.left - a.right : b.top - Math.max(...all.slice(0, i + 1).map((x) => rect(x).bottom))) * 10) / 10];
    });
    return {
      n: all.length,
      pad: [...new Set(all.map((e) => { const c = getComputedStyle(e); return `${px(c.paddingTop)}/${px(c.paddingBottom)}/${px(c.paddingLeft)}`; }))],
      // 카드가 펼침 틀(누르는 곳 + 아래 줄)이면 그 안쪽 틀의 줄도 본다
      lines: [...new Set(all.flatMap((e) => [...gaps(e), ...[...e.querySelectorAll<HTMLElement>(':scope > dl, :scope > [role="button"]')].flatMap(gaps)]))],
      between: [...new Set(between)],
    };
  }, sel);

/** 카드 안 여백 위아래 12 / 좌우 16 · 줄 사이 8 · 카드 사이 8(테마 「공통 13절」 카드 줄) — 1440 · 402 */
async function cardSpace() {
  const same = (got: number[], want: number) => got.length > 0 && got.every((x) => Math.abs(x - want) <= 0.5);
  for (const [name, w, sel, neighbours] of [
    ['계좌 관리 카드', 1440, 'article[role="button"]', true],
    ['계좌 관리 카드', 402, 'article[role="button"]', true],
    ['종목 탐색', 1440, 'section .grid > div > button:first-child', true],
    // 402 는 카드 오른쪽 따로 칸(×) 때문에 누르는 곳이 카드의 일부 — 카드 사이는 1440 이 본다
    ['종목 탐색', 402, '[data-explore-card] > button', false],
    ['오늘 시황', 1440, '[data-brief-card]', true],
    ['계좌 상세', 402, '[data-card]', true],
    ['매수 판단', 402, '[data-card]', true],
  ] as const) {
    const { page, close } = await open(scene(name), w);
    const got = await measureCards(page, sel);
    check(`[카드] ${w} ${name} — 안 여백 위아래 12 · 좌우 16`, got.n > 0 && got.pad.join() === '12/12/16', JSON.stringify(got));
    check(`[카드] ${w} ${name} — 줄 사이 8`, same(got.lines, 8), JSON.stringify(got));
    if (name === '종목 탐색') {
      const out = await page.locator(sel).evaluateAll((els) => els.filter((e) => [...e.querySelectorAll('span')].some((x) => x.getBoundingClientRect().right > e.getBoundingClientRect().right + 0.5)).length);
      check(`[카드] ${w} ${name} — 긴 이름이 카드 밖으로 나가지 않음`, out === 0, `${out}장`);
    }
    if (neighbours) check(`[카드] ${w} ${name} — 카드 사이 8`, got.n < 2 || same(got.between, 8), JSON.stringify(got));
    await close();
  }
}

/** 검색 칸 PC 자리 — 제목 줄 52 오른쪽 끝 · 폭 260 · 높이 32 · ⌘K 로 열림 · 본문에 따로 둔 종목 검색 칸 없음(관심 판 맨 아래 「종목 추가」 칸은 찾기가 아니라 뺌 — 판을 못 찾으면 실패) */
async function searchPlace() {
  for (const name of ['종목 탐색', '계좌 관리 카드', '매수 판단']) {
    const { page, close } = await open(scene(name), 1440);
    const got = await page.evaluate(() => {
      const bar = document.querySelector('[data-testid="title-bar"]')!;
      const box = document.querySelector('[data-testid="title-search"]')!;
      const [b, s] = [bar.getBoundingClientRect(), box.getBoundingClientRect()];
      return { bar: b.height, w: s.width, h: s.height, right: b.right - parseFloat(getComputedStyle(bar).paddingRight) - s.right, key: box.querySelector('kbd')?.textContent, inner: [...document.querySelectorAll('[data-search-field]')].filter((e) => e.getClientRects().length && !e.closest('[data-testid="watch-panel"]')).length, watch: document.querySelectorAll('[data-testid="watch-panel"] [data-search-field]').length };
    });
    await page.keyboard.press('Meta+k');
    const opened = await page.getByRole('dialog', { name: '종목 찾기' }).waitFor({ timeout: 5000 }).then(() => true, () => false);
    check(`[검색] 1440 ${name} — 제목 줄 52 오른쪽 · 폭 260 · ⌘K · 화면 안 검색 칸 없음`, got.bar === 52 && got.w === 260 && got.h === 32 && Math.abs(got.right) <= 1 && got.key === '⌘K' && got.inner === 0 && got.watch === 1 && opened, `${JSON.stringify(got)} · 열림 ${opened}`);
    await close();
  }
}

async function tables() {
  for (const name of ['실시간 순위', '계좌 상세', '계좌 상세 · 거래내역', '계좌 실제', '매수 판단', '매매 규칙']) {
    const { page, close } = await open(scene(name), 1440);
    const got = await page.evaluate(() => {
      const heads = [...document.querySelectorAll<HTMLElement>('table > thead')].filter((h) => h.getClientRects().length);
      const nums = [...document.querySelectorAll<HTMLTableCellElement>('tbody td')].filter((td) => td.getClientRects().length && /^[+\-−]?[$₩]?[\d,.]+(%|억|만|주)?$/.test(td.innerText.trim()) && td.colSpan === 1);
      return {
        heads: heads.length,
        loose: heads.filter((h) => getComputedStyle(h).position !== 'sticky' || getComputedStyle(h).top !== '0px').length,
        nums: nums.length,
        left: nums.filter((td) => !['right', 'end'].includes(getComputedStyle(td).textAlign)).map((td) => td.innerText),
      };
    });
    check(`[표] ${name} — 머리 줄 고정 · 숫자 칸 ${got.nums}개 오른쪽`, got.heads > 0 && got.loose === 0 && got.left.length === 0, JSON.stringify(got));
    if (name === '실시간 순위') {
      const move = await page.evaluate(async () => {
        const head = document.querySelector('table > thead')!;
        const last = document.querySelector('table')!.querySelectorAll('tbody tr');
        const y = () => Math.round(head.querySelector('th')!.getBoundingClientRect().top);
        let box: HTMLElement | null = head.parentElement;
        while (box && !(box.scrollHeight > box.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
        if (!box) return null;
        box.scrollTop = 300;
        await new Promise((r) => requestAnimationFrame(r));
        return { head: y(), box: Math.round(box.getBoundingClientRect().top), rows: last.length };
      });
      check('[표] 줄을 밀어도 머리 줄이 위에 남음', !!move && Math.abs(move.head - move.box) <= 1, JSON.stringify(move));
    }
    await close();
  }
  for (const [name, kind] of [['실시간 순위', 'scroll'], ['계좌 상세 · 거래내역', 'scroll'], ['계좌 상세', 'card'], ['계좌 실제', 'card'], ['매수 판단', 'card']] as const) {
    const { page, close } = await open(scene(name), 402);
    const got = await page.evaluate(() => ({
      tables: [...document.querySelectorAll('[data-layout-body] table:has(> thead)')].filter((t) => t.getClientRects().length).length,
      loose: [...document.querySelectorAll('[data-layout-body] table:has(> thead)')].filter((t) => t.getClientRects().length && !t.closest('[data-scroll-table]')).length,
      cards: document.querySelectorAll('[data-layout-body] [data-card]').length,
      page: document.documentElement.scrollWidth - innerWidth,
    }));
    check(`[표] 402 ${name} — ${kind === 'card' ? '카드로' : '표 상자 안에서만 옆으로 밀기'} · 화면은 밀리지 않음`, got.loose === 0 && got.page <= 0 && (kind === 'card' ? got.cards > 0 : got.tables > 0), JSON.stringify(got));
    await close();
  }
}

async function search() {
  const { page, urls, close } = await open(scene('종목 탐색'), 402);
  const field = page.locator('[data-layout-body] [data-search-field] input').first();
  const asked = () => urls.filter((u) => u.startsWith('/api/stocks/search')).length;
  check('[검색] 402 입력 글자 16', (await field.evaluate((e) => getComputedStyle(e).fontSize)) === '16px');
  const t0 = asked();
  await field.focus();
  await page.keyboard.type('apple', { delay: 60 });
  const typing = asked() - t0;
  await page.waitForTimeout(150); // 0.3초가 되기 전 — 아직 찾지 않음(시간 자체를 재는 시험)
  const early = asked() - t0;
  await page.waitForTimeout(500); // 0.3초를 넘김
  const late = asked() - t0;
  check('[검색] 글자를 멈추고 0.3초 뒤 한 번만 찾음', typing === 0 && early === 0 && late === 1, `${typing} · ${early} · ${late}`);
  const x = page.locator('[data-layout-body] [data-search-field]').first().getByRole('button', { name: '지우기' });
  await x.click();
  check('[검색] × 를 누르면 글이 지워지고 칸에 초점이 남음 · 빈 칸에는 × 없음', (await field.inputValue()) === '' && (await field.evaluate((e) => e === document.activeElement)) && (await x.count()) === 0);
  await page.keyboard.type('ap');
  await page.keyboard.press('Escape');
  check('[검색] Esc 로 글 지우기', (await field.inputValue()) === '', await field.inputValue());
  await close();
}

async function bars() {
  const css = code('src/index.css');
  const touch = /@media not \(pointer: coarse\)\s*\{[\s\S]*?::-webkit-scrollbar\s*\{/.test(css);
  check('[막대] 손가락 화면은 기기 기본 모양(마우스 화면에만 규칙)', touch);
  for (const s of [scene('실시간 순위'), scene('새 규칙 창'), scene('종목 추가 창')]) {
    const { page, close } = await open(s, 1440);
    const got = await page.evaluate(() => {
      const top = [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].pop() ?? document.body;
      const boxes = [...top.querySelectorAll<HTMLElement>('*')].filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && getComputedStyle(e).scrollbarWidth !== 'none');
      const look = (e: HTMLElement) => {
        const bar = getComputedStyle(e, '::-webkit-scrollbar');
        const thumb = getComputedStyle(e, '::-webkit-scrollbar-thumb');
        return `${bar.width} ${thumb.backgroundColor} ${thumb.borderTopLeftRadius} ${getComputedStyle(e).scrollbarColor}`;
      };
      return { n: boxes.length, looks: [...new Set(boxes.map(look))] };
    });
    check(`[막대] ${s.name} — 스크롤 칸 ${got.n}개 모두 한 모양(8 · 한 단계 밝은 바탕 · 모서리 4)`, got.n > 0 && got.looks.length === 1 && got.looks[0] === '8px rgb(56, 56, 56) 4px auto', got.looks.join(' | '));
    await close();
  }
}

for (const [name, run] of Object.entries({ 탭: tabs, 딱지: badges, 카드: cards, '카드 여백': cardSpace, '검색 자리': searchPlace, 표: tables, 검색: search, 막대: bars })) {
  try {
    await run();
  } catch (e) {
    check(`[${name}] 예외 없이 끝남`, false, String(e).slice(0, 300));
  }
}
await guard.step('브라우저 닫기', () => browser.close());
await guard.step('Vite 닫기', () => vite.close());
console.log(`\n공통 13절 부품 — 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
