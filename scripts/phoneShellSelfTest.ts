/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
/**
 * 휴대폰 앱 틀 시험(`npm run phoneshell:test` · v2.95.0 · `공통_화면부품.md` 0절) — 크롬 · WebKit 둘 다.
 *
 *   [뒤로] 「뒤로」(`page.goBack`) = 맨 위 창 하나만 닫힘 · 화면 주소 그대로 → 다 닫은 뒤 한 번 더 = 그전 화면. [닫기] · Esc 로 닫으면 쌓은 칸이 남지 않음.
 *     바뀐 내용이 있으면 확인 창 · 저장 중이면 그대로 · 새로고침 · 앞으로 가기 · 메뉴로 옮긴 뒤 · 패드 · 1440.
 *   [안전] 위 59 · 아래 34(세로) · 옆 59 · 아래 21(가로)에서 누르는 것 · 글이 그 안쪽 — 창 전부와 화면 대표 · 알림 · 서버 안내 띠 · 로그인.
 *     흉내: 브라우저는 `env(safe-area-inset-*)` 를 바꿀 수 없어 앱이 쓰는 이름(`--safe-*` · `index.css`)을 덮는다. 그래서 `src` 에 `env()` 직접 쓰기 0 도 함께 본다.
 *   [키보드] 입력 칸을 누르면 그 칸과 창의 단추 줄이 보이는 높이 안 · 내려가면 처음 모양.
 *     흉내: 진짜 화면 키보드는 못 띄워 `visualViewport` 의 높이 · 밀린 자리를 바꾸고 `resize` 를 보낸다(사파리가 스스로 화면을 미는 움직임은 못 본다).
 * 손으로 볼 때: `--only 뒤로|안전|키보드` · `--engine chrome|webkit`.
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import { testPort } from './lib/testServerEnv';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { chromium, webkit, type Browser, type Page } from 'playwright';
import { createBrowserStepGuard } from './lib/browserStepGuard';
import { DIALOG, PAGES, POPUPS, press, reply, type Scene } from './lib/phoneScenes';
import { settle } from './lib/settle';

const root = path.resolve(import.meta.dirname, '..');
const PORT = testPort(5213); // 함께 돌리기 자리마다 다른 포트(lib/testServerEnv)
const WEB = `http://127.0.0.1:${PORT}`;
const LANES = 5;
const argOf = (name: string) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const ONLY = argOf('--only');
const ENGINE = argOf('--engine');
const PHONE = { width: 390, height: 844 };
const PAD = { width: 834, height: 1112 };
const DESK = { width: 1440, height: 900 };
/** 창을 열기 전 화면 — 「한 번 더 뒤로」 가 닿을 곳 */
const BEFORE = '#/settings-changelog';

const guard = createBrowserStepGuard();
let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = '') {
  guard.mark(name);
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? ` — ${detail}` : ''}`);
}

interface Opts { size?: { width: number; height: number }; safe?: { t: number; r: number; b: number; l: number }; keyboard?: boolean; version?: string; rulesGate?: Promise<void> }
/** `BEFORE` → 장면 화면(한 칸 쌓임) → 장면 열기 */
async function open(browser: Browser, scene: Scene, o: Opts = {}) {
  const size = o.size ?? PHONE;
  const ctx = await browser.newContext({ viewport: size, ...(size === DESK ? {} : { isMobile: true, hasTouch: true }) });
  await ctx.addInitScript('window.__name = (f) => f');
  if (o.safe)
    await ctx.addInitScript((s) => addEventListener('DOMContentLoaded', () => {
      const el = document.createElement('style');
      el.textContent = `:root { --safe-top: ${s.t}px !important; --safe-right: ${s.r}px !important; --safe-bottom: ${s.b}px !important; --safe-left: ${s.l}px !important; }`;
      document.head.append(el);
    }), o.safe);
  if (o.keyboard)
    await ctx.addInitScript(() => {
      const w = window as unknown as { __kb: { h: number; top: number } | null; __setKb: (v: { h: number; top: number } | null) => void };
      w.__kb = null;
      const h = Object.getOwnPropertyDescriptor(VisualViewport.prototype, 'height')!.get!;
      const t = Object.getOwnPropertyDescriptor(VisualViewport.prototype, 'offsetTop')!.get!;
      Object.defineProperty(VisualViewport.prototype, 'height', { configurable: true, get() { return w.__kb ? innerHeight - w.__kb.h : h.call(this); } });
      Object.defineProperty(VisualViewport.prototype, 'offsetTop', { configurable: true, get() { return w.__kb ? w.__kb.top : t.call(this); } });
      w.__setKb = (v) => {
        w.__kb = v;
        visualViewport!.dispatchEvent(new Event('resize'));
      };
    });
  const page = await ctx.newPage();
  const errors: string[] = [];
  // 새로고침으로 끊긴 요청은 WebKit 이 오류로 알린다 — 앱 오류가 아니다
  page.on('pageerror', (e) => /access control checks/.test(String(e)) || errors.push(String(e).slice(0, 300)));
  await page.clock.setFixedTime(new Date(scene.fixed ?? '2026-11-28T08:00:00.000Z'));
  await page.route(/\/api\//, async (r) => {
    const u = r.request().url().replace(WEB, '');
    if (o.rulesGate && u === '/api/rules' && r.request().method() !== 'GET') await o.rulesGate;
    const x = o.version && u.startsWith('/api/version') ? { json: { version: o.version, startedAt: '2026-11-25T00:00:00.000Z' } } : reply(u, r.request().method(), scene);
    return r.fulfill(x ? { status: x.status ?? 200, json: x.json ?? {} } : { status: 503, json: { error: '시험 — 없음' } }).catch(() => {});
  });
  await guard.step(`열기(${scene.name})`, () => page.goto(`${WEB}/${scene.loggedOut ? scene.hash : BEFORE}`));
  await settle(page, 1500);
  if (!scene.loggedOut) {
    await page.evaluate((h) => (location.hash = h), scene.hash);
    await settle(page, 2500);
  }
  if (scene.act) await guard.step(`장면 열기(${scene.name})`, () => scene.act!(page));
  return { page, ctx, errors };
}

const dialogs = (page: Page) => page.locator(DIALOG).count();
const where = (page: Page) => page.evaluate(() => location.hash);
const layer = (page: Page) => page.evaluate(() => (history.state as { asLayer?: number } | null)?.asLayer ?? 0);
const back = async (page: Page) => {
  await guard.step('뒤로', () => page.goBack({ waitUntil: 'commit', timeout: 5000 }));
  await settle(page, 1500, 350);
};
const scene = (name: string) => [...PAGES, ...POPUPS].find((s) => s.name === name)!;

type Job = [string, (browser: Browser, engine: string) => Promise<void>];
const jobs: Job[] = [];

// ───────── 뒤로 ─────────
/** 고른 것이 있으면 묻는 창이라 고르기 전까지만 */
const CLEAN: Record<string, Scene['act']> = { '자동매매 처음 켜기 창': press(/자동매매 처음 켜기/) };
for (const s of POPUPS.map((x) => ({ ...x, act: CLEAN[x.name] ?? x.act })))
  jobs.push([`[뒤로] ${s.name}`, async (browser, engine) => {
    const tag = `[뒤로] ${engine} ${s.name}`;
    const { page, ctx, errors } = await open(browser, s);
    const here = await where(page);
    /** 창을 열려고 화면을 옮긴 장면(차트)은 옮기기 전 화면이 그전 화면이다 */
    const before = here.startsWith(s.hash) ? BEFORE : s.hash;
    const n = await dialogs(page);
    const counts: number[] = [];
    let stayed = true;
    for (let i = 0; i < n; i++) {
      await back(page);
      counts.push(await dialogs(page));
      stayed &&= (await where(page)) === here;
    }
    check(`${tag} — 뒤로마다 맨 위 창 하나만 닫히고 화면은 그대로(창 ${n})`, n > 0 && stayed && counts.every((c, i) => c === n - 1 - i), JSON.stringify({ n, counts, stayed }));
    await back(page);
    check(`${tag} — 다 닫은 뒤 한 번 더 뒤로 = 그전 화면`, (await where(page)).startsWith(before) && (await dialogs(page)) === 0, `${await where(page)} · 바란 것 ${before}`);

    // [닫기] · Esc 로 닫기
    await page.reload(); // 화면 안에 남은 것(연 계좌 등)을 비운다
    await settle(page, 1500);
    if (before === BEFORE) await page.evaluate((h) => (location.hash = h), s.hash);
    await settle(page, 2000);
    await s.act!(page);
    const o = { page };
    for (let i = 0; i < 4 && (await dialogs(o.page)); i++) {
      const k = await dialogs(o.page);
      const x = o.page.locator(DIALOG).last().getByRole('button', { name: '닫기', exact: true });
      if (i % 2 === 0 && (await x.count())) await x.first().click({ timeout: 15_000 });
      else await o.page.keyboard.press('Escape');
      await o.page.waitForFunction(([d, k]) => document.querySelectorAll(d as string).length < (k as number), [DIALOG, k], { timeout: 3000 }).catch(() => null);
      await settle(o.page, 1200, 350);
    }
    const left = [await dialogs(o.page), await layer(o.page)];
    await back(o.page);
    check(`${tag} — [닫기] 로 닫으면 쌓은 칸이 남지 않음(바로 그전 화면)`, left.join() === '0,0' && (await where(o.page)).startsWith(before), `${left.join()} · ${await where(o.page)}`);
    check(`${tag} — 화면 오류 0`, !errors.length, errors[0]);
    await ctx.close();
  }]);

const ASK = '저장하지 않고 닫을까요?';
for (const [shape, size] of [['폰', PHONE], ['1440', DESK]] as const)
  jobs.push([`[뒤로] 바뀐 내용 ${shape}`, async (browser, engine) => {
    const tag = `[뒤로] ${engine} 바뀐 내용이 있는 창(${shape})`;
    let release = () => {};
    const gate = new Promise<void>((r) => (release = r));
    const { page, ctx } = await open(browser, scene('새 규칙 창'), { size, rulesGate: gate });
    const here = await where(page);
    const form = page.getByRole('dialog', { name: '새 규칙 만들기' });
    const ask = page.getByRole('dialog', { name: ASK });
    const state = async () => `${await form.count()}${await ask.count()}${(await where(page)) === here ? '=' : '≠'}`;
    await form.getByRole('textbox').first().fill('시험 규칙');
    await back(page);
    const a = await state();
    await back(page); // 확인 창만 닫힘 = 남기
    const b = await state();
    await back(page);
    const c = await state();
    await ask.getByRole('button', { name: '취소', exact: true }).click();
    await settle(page, 1200, 350);
    const d = [await state(), await layer(page), await form.getByRole('textbox').first().inputValue()].join('/');
    check(`${tag} — 뒤로 = 확인 창 · 다시 뒤로 = 확인 창만 닫힘 · [취소] = 창과 쓴 내용 그대로`, a === '11=' && b === '10=' && c === '11=' && d === '10=/1/시험 규칙', JSON.stringify({ a, b, c, d }));
    await form.getByRole('button', { name: '저장', exact: true }).click();
    await back(page);
    check(`${tag} — 저장 중 뒤로 = 창 그대로 · 묻지 않음`, (await state()) === '10=', await state());
    release();
    await page.waitForFunction(() => !document.querySelector('[data-testid="blocking-loader"]'), undefined, { timeout: 5000 });
    await back(page);
    await ask.getByRole('button', { name: '저장하지 않고 닫기' }).click();
    await settle(page, 1200, 350);
    const e = `${await state()}/${await layer(page)}`;
    await back(page);
    check(`${tag} — [저장하지 않고 닫기] = 창만 닫힘 · 한 번 더 뒤로 = 그전 화면`, e === '00=/0' && (await where(page)).startsWith(BEFORE), `${e} · ${await where(page)}`);
    await ctx.close();
  }]);

jobs.push(['[뒤로] 섞어 쓰기', async (browser, engine) => {
  const tag = `[뒤로] ${engine}`;
  const { page, ctx } = await open(browser, scene('메뉴 서랍'));
  const here = await where(page);
  await back(page);
  await page.goForward({ waitUntil: 'commit' }).catch(() => null);
  await settle(page, 1500, 350);
  const f = [await dialogs(page), (await where(page)) === here, await layer(page)].join();
  check(`${tag} 닫은 뒤 앞으로 가기 — 빈 칸에 서지 않음`, f === '0,true,0', f);
  await page.getByRole('button', { name: '메뉴', exact: true }).click();
  await settle(page, 1200, 350);
  await page.reload();
  await settle(page, 2500);
  const r = [await dialogs(page), (await where(page)) === here, await layer(page)].join();
  check(`${tag} 창을 연 채 새로고침 — 쌓은 칸이 남지 않음`, r === '0,true,0', r);
  // 메뉴 서랍에서 화면 옮기기 — 서랍의 칸이 새 화면의 칸이 된다
  await page.getByRole('button', { name: '메뉴', exact: true }).click();
  await settle(page, 1200, 350);
  await page.getByRole('dialog', { name: '메뉴' }).getByRole('button', { name: /^탐색/ }).first().click();
  await settle(page, 1500, 350);
  await page.getByRole('dialog', { name: '메뉴' }).getByRole('button', { name: '종목 지도', exact: true }).click();
  await settle(page, 2000, 350);
  const m = [await where(page), await dialogs(page), await layer(page)].join();
  await back(page);
  check(`${tag} 메뉴 서랍에서 묶음 → 화면으로 옮긴 뒤 뒤로 = 서랍 없이 그전 화면`, m === '#/heatmap,0,0' && (await where(page)) === here && (await dialogs(page)) === 0, `${m} → ${await where(page)} · ${await dialogs(page)}`);
  await back(page);
  check(`${tag} 한 번 더 뒤로 = 그 앞 화면`, (await where(page)).startsWith(BEFORE), await where(page));
  await ctx.close();
}]);
for (const [shape, size] of [['패드', PAD], ['1440', DESK]] as const)
  for (const name of ['지도 보기 설정 창', '계좌 복사 창', '종목 추가 창'])
    jobs.push([`[뒤로] ${shape} ${name}`, async (browser, engine) => {
      const { page, ctx } = await open(browser, scene(name), { size });
      const [n, here] = [await dialogs(page), await where(page)];
      await back(page);
      const a = [await dialogs(page), (await where(page)) === here].join();
      await back(page);
      check(`[뒤로] ${engine} ${shape} ${name} — 창만 닫힘 · 한 번 더 = 그전 화면`, n === 1 && a === '0,true' && (await where(page)).startsWith(BEFORE), `${n} · ${a} · ${await where(page)}`);
      await ctx.close();
    }]);

// ───────── 안전 영역 ─────────
/** 보이는 글 · 누르는 것 중 안전 영역 밖에 걸친 것 — 스크롤 상자를 맨 위로 · 맨 아래로 두고 두 번 */
const outside = (page: Page, s: { t: number; r: number; b: number; l: number }) =>
  page.evaluate(async (safe) => {
    const bad = new Set<string>();
    let counted = 0;
    const scan = () => {
      for (const el of document.querySelectorAll<HTMLElement>('#root *, body > [role="dialog"] *')) {
        const leaf = el.matches('button, a, input, select, textarea') || [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
        if (!leaf || el.closest('[aria-hidden="true"], .sr-only, svg')) continue;
        let r = el.getBoundingClientRect();
        if (!el.matches('button, a, input, select, textarea')) {
          const range = document.createRange();
          range.selectNodeContents(el);
          r = range.getBoundingClientRect();
        }
        if (r.width < 2 || r.height < 2) continue;
        const mid = [r.left + r.width / 2, r.top + r.height / 2];
        const sides: [string, boolean, number, number][] = [
          ['위', r.top < safe.t - 0.5, mid[0], Math.max(1, r.top + 1)],
          ['아래', r.bottom > innerHeight - safe.b + 0.5, mid[0], Math.min(innerHeight - 1, r.bottom - 1)],
          ['왼쪽', safe.l > 0 && r.left < safe.l - 0.5, Math.max(1, r.left + 1), mid[1]],
          ['오른쪽', safe.r > 0 && r.right > innerWidth - safe.r + 0.5, Math.min(innerWidth - 1, r.right - 1), mid[1]],
        ];
        counted++;
        for (const [side, out, x, y] of sides) {
          if (!out) continue;
          const hit = document.elementFromPoint(x, y);
          if (hit && (el === hit || el.contains(hit))) bad.add(`${side} ${el.tagName.toLowerCase()} 「${(el.innerText || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').slice(0, 16)}」 ${Math.round(r.left)},${Math.round(r.top)}~${Math.round(r.right)},${Math.round(r.bottom)}`);
        }
      }
    };
    for (const end of [false, true]) {
      for (const el of document.querySelectorAll('body *')) if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) el.scrollTop = end ? el.scrollHeight : 0;
      await new Promise((r) => setTimeout(r, 120));
      scan();
    }
    return { bad: [...bad], counted };
  }, s);
const PORTRAIT = { t: 59, r: 0, b: 34, l: 0 };
const LANDSCAPE = { t: 0, r: 59, b: 21, l: 59 };
const SAFE_PAGES = ['종목 탐색', '차트', '종목 지도', '계좌 상세', '매매 규칙', '업데이트 내역', '로그인'].map(scene);
for (const s of [...SAFE_PAGES, ...POPUPS])
  jobs.push([`[안전] ${s.name}`, async (browser, engine) => {
    const { page, ctx } = await open(browser, s, { safe: PORTRAIT });
    const a = await outside(page, PORTRAIT);
    check(`[안전] ${engine} ${s.name} 세로 — 위 59 · 아래 34 안쪽`, a.counted > 3 && !a.bad.length, a.bad.slice(0, 4).join(' | ') || `잰 것 ${a.counted}`);
    await page.addStyleTag({ content: `:root { --safe-top: ${LANDSCAPE.t}px !important; --safe-right: ${LANDSCAPE.r}px !important; --safe-bottom: ${LANDSCAPE.b}px !important; --safe-left: ${LANDSCAPE.l}px !important; }` });
    await page.setViewportSize({ width: PHONE.height, height: PHONE.width });
    await settle(page, 1500, 300);
    const b = await outside(page, LANDSCAPE);
    check(`[안전] ${engine} ${s.name} 가로 — 옆 59 · 아래 21 안쪽`, b.counted > 3 && !b.bad.length, b.bad.slice(0, 4).join(' | ') || `잰 것 ${b.counted}`);
    await ctx.close();
  }]);
jobs.push(['[안전] 서버 안내 띠 · 알림', async (browser, engine) => {
  const { page, ctx } = await open(browser, scene('계좌 상세'), { safe: PORTRAIT, version: 'v0.0.1' });
  const band = await page.locator('[data-top-banner]').count();
  const a = await outside(page, PORTRAIT);
  const gap = await page.evaluate(() => document.querySelector('[data-testid="top-bar"] button')!.getBoundingClientRect().top - document.querySelector('[data-top-banner]')!.getBoundingClientRect().bottom);
  check(`[안전] ${engine} 서버 안내 띠 — 위 59 안쪽 · 위쪽 막대에 여백이 두 번 들어가지 않음`, band === 1 && !a.bad.length && gap < 12, `${band} · ${gap} · ${a.bad.slice(0, 3).join(' | ')}`);
  await page.evaluate(async () => {
    const { toast } = (await import(/* @vite-ignore */ '/src/store/uiStore.ts' as string)) as { toast: Record<string, (t: string) => void> };
    (toast.success ?? toast.info ?? toast.show)('시험 알림');
  });
  await settle(page, 1200, 300);
  const t = await page.evaluate(() => {
    const r = document.querySelector('[data-toast-host] > *')?.getBoundingClientRect();
    return r ? innerHeight - r.bottom : -1;
  });
  check(`[안전] ${engine} 알림 — 아래 34 위 16`, Math.abs(t - 50) <= 1, String(t));
  await ctx.close();
}]);

// ───────── 키보드 ─────────
const KB = 336;
interface Kb { h: number; top: number }
const setKb = async (page: Page, v: Kb | null) => {
  await page.evaluate((x) => (window as unknown as { __setKb: (v: Kb | null) => void }).__setKb(x), v);
  await settle(page, 900, 250);
};
const FIELD = 'input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=hidden]), textarea';
for (const name of ['입금 창', '계좌 복사 창', '새 규칙 창', '자동매매 설정 창', '종목 찾기 창', '종목 추가 창', '새 계좌 만들기', '차트 · 빠른 주문', '로그인'])
  jobs.push([`[키보드] ${name}`, async (browser, engine) => {
    const { page, ctx } = await open(browser, scene(name), { keyboard: true });
    const box = (await dialogs(page)) ? page.locator(DIALOG).last() : page.locator('#root');
    const shape = () => page.evaluate(() => JSON.stringify([...document.querySelectorAll('[data-dialog-sheet], [data-layout-body], form')].map((el) => { const r = el.getBoundingClientRect(); return [r.top, r.height].map(Math.round); })));
    const fields = box.locator(FIELD).filter({ visible: true });
    const n = await fields.count();
    const bad: string[] = [];
    let tried = 0;
    for (const i of [...new Set([0, Math.floor(n / 2), n - 1])]) {
      const f = fields.nth(i);
      if (i < 0 || !(await f.isEnabled())) continue;
      await f.scrollIntoViewIfNeeded();
      const s0 = await shape();
      await f.focus();
      tried++;
      for (const kb of [{ h: KB, top: 0 }, { h: KB, top: 120 }]) {
        await setKb(page, kb);
        const m = await page.evaluate((k) => {
          const [lo, hi] = [k.top, k.top + innerHeight - k.h];
          const inside = (el: Element) => { const r = el.getBoundingClientRect(); return r.top >= lo - 0.5 && r.bottom <= hi + 0.5 ? '' : `${Math.round(r.top)}~${Math.round(r.bottom)} 밖 ${lo}~${hi}`; };
          const el = document.activeElement!;
          const r = el.getBoundingClientRect();
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          const foot = [...(el.closest('[role="dialog"]')?.querySelectorAll('[data-dialog-foot] button') ?? [])];
          return { field: inside(el) || (hit && (el.contains(hit) || hit.contains(el)) ? '' : '덮임'), foot: foot.map(inside).filter(Boolean) };
        }, kb);
        if (m.field) bad.push(`칸 ${i} 밀림 ${kb.top}: ${m.field}`);
        if (m.foot.length) bad.push(`단추 줄 ${i} 밀림 ${kb.top}: ${m.foot[0]}`);
      }
      await setKb(page, null);
      const s1 = await shape();
      if (s1 !== s0) bad.push(`내린 뒤 모양 ${s0} → ${s1}`);
    }
    check(`[키보드] ${engine} ${name} — 누른 칸 · 창 단추 줄이 키보드 위(칸 ${tried}개 · 화면이 밀린 때도) · 내리면 처음 모양`, tried > 0 && !bad.length, bad.slice(0, 4).join(' | ') || `칸 ${n}`);
    await ctx.close();
  }]);

if (!ONLY || ONLY === '안전') {
  let found = '';
  try {
    found = execFileSync('grep', ['-rnE', 'env\\(safe-area', 'src', '--include=*.ts', '--include=*.tsx'], { cwd: root, encoding: 'utf8' });
  } catch {
    /* 없음 = 종료 코드 1 */
  }
  check('[안전] 화면 코드에 `env(safe-area-…)` 직접 쓰기 0(이름은 `index.css` 한 곳)', found === '', found.slice(0, 200));
}

const { createServer } = await import('vite');
const vite = await guard.step('Vite 띄우기', async () => {
  const v = await createServer({ root, configFile: path.join(root, 'vite.config.ts'), logLevel: 'error', server: { host: '127.0.0.1', port: PORT, strictPort: true, hmr: false } });
  await v.listen();
  return v;
});
const started = Date.now();
const todo = jobs.filter(([n]) => !ONLY || n.includes(ONLY));
const ENGINES = ([['chrome', () => chromium.launch({ channel: 'chrome' })], ['webkit', () => webkit.launch()]] as const).filter(([n]) => !ENGINE || n === ENGINE);
await Promise.all(
  ENGINES.map(async ([engine, launch]) => {
    const browser = await guard.step(`${engine} 띄우기`, () => launch());
    const queue = [...todo];
    await Promise.all(Array.from({ length: LANES }, async () => {
      for (let j = queue.shift(); j; j = queue.shift()) {
        const [name, run] = j;
        await run(browser, engine).catch((e) => check(`${name} ${engine} — 예외`, false, String(e).replace(/\u001b\[\d+m/g, '').replace(/\s+/g, ' ').slice(0, 1600)));
      }
    }));
    await guard.step(`${engine} 닫기`, () => browser.close());
  }),
);
await guard.step('Vite 닫기', () => vite.close());
console.log(`\n휴대폰 앱 틀 — 뒤로 · 안전 영역 · 키보드 · 엔진 ${ENGINES.length} · ${Math.round((Date.now() - started) / 1000)}초 · 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
