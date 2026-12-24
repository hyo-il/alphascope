/// <reference lib="dom" />
/**
 * 단추 크기 · 화면 틀 시험(v2.94.0 · 공통 `공통_화면부품.md` 9-1 · 테마 10절) — `npm run buttonsize:test` · ⚠️ `DB_PATH=<사본>` 으로만 돈다(맨 첫 import · DB 는 쓰지 않는다).
 *
 * v2.94.0 지시서 「꼭 지킬 동작」(시험 이름 앞의 [v2.94.0-n]):
 *   1 단추 여섯 높이 — 1440 · 402 에서 화면마다 재는 이름(`data-size`)이 단 요소 높이가 9-1 값(큰 44 · 보통 32 · 작은 28 · 아이콘 32 / 폰 44 · 보기 바꾸기 28 · 입력 칸 32 / 손가락 44)과 같음 · 여섯 종류 모두 한 번 이상
 *   2 옛 이름(`CONTROL_H` · `ICON_BUTTON_BOX` · `SEGMENT_H`) 0 · 화면 코드 단추 높이 숫자 0(`design:lint` 「단추 높이 숫자」 — 가짜 파일로 실패 확인)
 *   4 메뉴 · 설정 지금 고른 줄 앞 막대 3 × 24 강조색 · 불러오기 실패 · 알림 한 줄 빨강 0 · 매수 초록 / 매도 빨강 그대로
 *   6 설정은 화면(주소 `#/settings…` · 창 아님)
 *   7 서버 · 지표 엔진 · DB 정의 바뀐 줄 0(v2.94.0 동안만)
 * v2.94.1 [v2.94.1-3]: 목록 줄 · 칩 · 카드(여백으로 높이를 정한 맨 `<button>`)는 단추 여섯 밖 — `design:lint` 「단추 높이 숫자」 가 세지 않음(가짜 파일 세 줄)
 * 화면은 Vite + Playwright, `/api` 는 모두 `page.route` 가짜(만든 값 · 대부분 503 — 불러오기 실패 줄이 뜨게) — 구글 · 토스 · 서버 호출 0.
 * 요소는 역할 + 이름(`getByRole`) · `data-testid` · 재는 이름(`data-size`)으로 찾는다.
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import { testPort } from './lib/testServerEnv';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type Page } from 'playwright';
import { ORDER_BUY_COLOR, ORDER_SELL_COLOR } from '../src/components/ui/tokens';
import { defaultRuleBody, EMPTY_USAGE } from '../src/types/tradingRule';
import { createBrowserStepGuard } from './lib/browserStepGuard';
import { settle } from './lib/settle';

const root = path.resolve(import.meta.dirname, '..');
const PORT = testPort(5208); // 함께 돌리기 자리마다 다른 포트(lib/testServerEnv)
const WEB = `http://127.0.0.1:${PORT}`;
const BASE = '2beecd4'; // v2.94.0 기준 커밋(v2.93.3)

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
const tsx = path.join(root, 'node_modules/tsx/dist/cli.mjs');

/** 9-1 값 — 폭 1440(마우스) · 402(폰 · 손가락) */
const WANT: Record<string, { desk: number; phone: number }> = {
  'button-lg': { desk: 44, phone: 44 },
  button: { desk: 32, phone: 32 },
  'button-sm': { desk: 28, phone: 28 },
  'icon-button': { desk: 32, phone: 44 },
  'view-pick': { desk: 28, phone: 28 },
  field: { desk: 32, phone: 44 },
};

// ── [v2.94.0-2] 소스 — 옛 이름 0 · lint 새 칸이 가짜 화면 파일을 잡음 ──
{
  const walk = (dir: string, out: string[] = []) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p, out);
      else if (/\.tsx?$/.test(e.name)) out.push(p);
    }
    return out;
  };
  const old = walk(path.join(root, 'src')).filter((f) => /\b(CONTROL_H|ICON_BUTTON_BOX|SEGMENT_H|TOUCH_FIELD_H)\b/.test(fs.readFileSync(f, 'utf8')));
  check('[v2.94.0-2] 옛 이름 CONTROL_H · ICON_BUTTON_BOX · SEGMENT_H · TOUCH_FIELD_H 가 src 에 0곳', old.length === 0, old.map((f) => path.relative(root, f)).join(', '));
  const css = code('src/index.css');
  const vars = ['--size-button-lg: 44px', '--size-button: 32px', '--size-button-sm: 28px', '--size-icon-button: 32px', '--size-view-pick: 28px', '--size-field: 32px'];
  check('[v2.94.0-1] index.css 에 공통 이름 여섯 · 값(9-1)', vars.every((v) => css.includes(v)), vars.filter((v) => !css.includes(v)).join(', '));
  const dir = fs.mkdtempSync(path.join(root, '.lint-fake-940-'));
  const fake = path.join(dir, 'Fake.tsx');
  try {
    fs.writeFileSync(fake, "import { Button } from '../src/components/ui';\nexport function Fake() {\n  return (\n    <div className=\"h-8\">\n      <button type=\"button\" className=\"h-8 px-2\">a</button>\n      <Button className=\"touch:h-11\">b</Button>\n      <input className=\"min-h-9\" />\n      <button type=\"button\" className=\"flex w-full items-center px-3 py-2\">row</button>\n      <button type=\"button\" className=\"rounded-full px-2.5 py-1 text-caption\">chip</button>\n      <button type=\"button\" className=\"rounded-xl p-4 text-left\">card</button>\n    </div>\n  );\n}\n");
    const r = spawnSync(process.execPath, [tsx, 'scripts/designLint.ts'], { cwd: root, env: { ...process.env, DESIGN_LINT_EXTRA: fake }, encoding: 'utf8' });
    const out = r.stdout ?? '';
    const hit = (line: number) => new RegExp(`Fake\\.tsx:${line} {2}\\[단추 높이 숫자\\]`).test(out);
    check('[v2.94.0-2] design:lint — 단추 · 입력 칸 태그의 높이 숫자 3줄 실패 · 단추가 아닌 div 높이는 통과', r.status === 1 && hit(5) && hit(6) && hit(7) && !hit(4), out.slice(-600));
    // v2.94.1 — 목록 줄 · 칩 · 카드(여백으로 높이를 정한 맨 <button>)는 단추 여섯 밖 — 「단추 높이 숫자」 로 세지 않음(사용자 결정 2026-12-16)
    check('[v2.94.1-3] design:lint — 목록 줄 · 칩 · 카드(여백 py · p 로 높이) 맨 <button> 은 단추 높이 숫자로 세지 않음', !hit(8) && !hit(9) && !hit(10) && !/Fake\.tsx:(8|9|10) /.test(out), out.slice(-600));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  check('[v2.94.0-2] 시험용 가짜 파일 지움', !fs.existsSync(dir));
  const now = spawnSync(process.execPath, [tsx, 'scripts/designLint.ts'], { cwd: root, encoding: 'utf8' });
  check('[v2.94.0-2] design:lint 지금 코드 0개(단추 높이 숫자 포함)', now.status === 0, (now.stdout ?? '').slice(-400));
}

// ── [v2.94.0-4] 매수 초록 · 매도 빨강 그대로(오류 표시만 바꿈) ──
check('[v2.94.0-4] 매수 = 초록(bullish) · 매도 = 빨강(bearish) 정의 그대로', ORDER_BUY_COLOR === 'bg-bullish text-bg-primary hover:brightness-110' && ORDER_SELL_COLOR === 'bg-bearish text-bg-primary hover:brightness-110');

// ── [v2.94.0-7] 서버 · 지표 엔진 · DB 정의 바뀐 줄 0(v2.94.0 동안만) ──
{
  const head = code('src/data/changelog.ts').match(/version: '(v[\d.]+)'/)?.[1];
  if (head !== 'v2.93.3' && head !== 'v2.94.0') console.log(`건너뜀  [v2.94.0-7] 지금 버전 ${head} — v2.94.0 범위 시험`);
  else {
    const d = execFileSync('git', ['diff', '--name-only', BASE, '--', 'server', 'python', 'db'], { cwd: root, encoding: 'utf8' }).trim();
    check(`[v2.94.0-7] git diff ${BASE} -- server python db = 0줄`, d === '', d);
  }
}

// ── 화면 ──
const RULE = { id: 1, name: '기본 규칙', createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-11-01T00:00:00.000Z', usedBy: { ...EMPTY_USAGE, buyJudge: true }, ...defaultRuleBody() };
const JUDGE = { ruleId: 1, ruleName: '기본 규칙', symbols: ['AAPL'], retention: '6m', rows: [], computedAt: '2026-11-10T07:00:00.000Z' };

async function open(browser: Browser, size: { width: number; height: number }, hash: string, opts: { loggedOut?: boolean; fail?: boolean } = {}) {
  const phone = size.width < 768;
  const ctx = await browser.newContext({ viewport: size, ...(phone ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.addInitScript('window.__name = (f) => f');
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 120)));
  await page.route(/\/api\//, (r) => {
    const url = r.request().url();
    if (url.includes('/api/auth/me')) return opts.loggedOut ? r.fulfill({ status: 401, json: { error: '로그인 필요' } }) : r.fulfill({ json: { ok: true } });
    if (opts.fail) return r.fulfill({ status: 503, json: { error: '시험 — 없음' } });
    if (/\/api\/rules(\?|$)/.test(url)) return r.fulfill({ json: { rules: [RULE] } });
    if (/\/api\/buy-judge(\?|$)/.test(url)) return r.fulfill({ json: JUDGE });
    return r.fulfill({ status: 503, json: { error: '시험 — 없음' } });
  });
  await guard.step(`페이지 열기(${hash})`, () => page.goto(`${WEB}/${hash}`));
  await settle(page, 1500);
  return { page, ctx, errors };
}

/** 보이는 재는 요소(`data-size`)마다 종류 · 높이 */
const sizedNow = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('[data-size]')]
      .filter((e) => {
        const r = e.getBoundingClientRect();
        const cs = getComputedStyle(e);
        return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && !e.closest('[aria-hidden="true"]');
      })
      .map((e) => ({ kind: e.getAttribute('data-size') ?? '', h: Math.round(e.getBoundingClientRect().height * 10) / 10, name: (e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 16) })),
  );

/** 빨강 rgb 두 가지(하락 · 매도 bearish · 틀린 칸 invalid) */
const redsOf = (page: Page) =>
  page.evaluate(() => {
    const probe = document.createElement('div');
    document.body.appendChild(probe);
    const out = ['--color-bearish', '--color-invalid'].map((v) => {
      probe.style.color = `var(${v})`;
      return getComputedStyle(probe).color;
    });
    probe.remove();
    return out;
  });

const { createServer } = await import('vite');
const vite = await guard.step('Vite 띄우기', async () => {
  const v = await createServer({ root, configFile: path.join(root, 'vite.config.ts'), logLevel: 'error', server: { host: '127.0.0.1', port: PORT, strictPort: true, hmr: false } });
  await v.listen();
  return v;
});
const browser = await guard.step('브라우저 띄우기', () => chromium.launch({ channel: 'chrome' }));
try {
  for (const size of [{ width: 1440, height: 900 }, { width: 402, height: 874 }]) {
    const w = size.width;
    const mode = w < 768 ? 'phone' : 'desk';
    // [v2.94.0-1] 대표 화면 — 로그인(큰 단추 · 입력 칸) · 매매 규칙(아이콘 · 작은 단추) · 매수 판단(드롭다운 · 작은 단추 · 불러오기 실패 [다시 시도] 보통) · 검증 기록 · 실시간 순위(보기 바꾸기) · 앱 기능 설정(폼 고르기)
    const scenes: { hash: string; loggedOut?: boolean }[] = [{ hash: '#/home', loggedOut: true }, { hash: '#/rules' }, { hash: '#/swing' }, { hash: '#/records' }, { hash: '#/settings-app' }, { hash: '#/heatmap' }, { hash: '#/ranking' }];
    const seen = new Map<string, Set<number>>();
    const wrong: string[] = [];
    for (const sc of scenes) {
      const { page, ctx, errors } = await open(browser, size, sc.hash, { loggedOut: sc.loggedOut });
      for (const s of await sizedNow(page)) {
        if (!seen.has(s.kind)) seen.set(s.kind, new Set());
        seen.get(s.kind)!.add(s.h);
        const want = WANT[s.kind]?.[mode];
        if (want == null || Math.abs(s.h - want) > 0.5) wrong.push(`${sc.hash} ${s.kind} ${s.name} ${s.h}(기대 ${want})`);
      }
      check(`[v2.94.0-1] ${w}px ${sc.hash} 페이지 오류 0`, errors.length === 0, errors.join(' | '));
      await ctx.close();
    }
    const kinds = Object.keys(WANT);
    const missing = kinds.filter((k) => !seen.has(k));
    check(`[v2.94.0-1] ${w}px 단추 여섯 종류 모두 잼(${kinds.map((k) => `${k} ${[...(seen.get(k) ?? [])].join('/')}`).join(' · ')})`, missing.length === 0, `없음: ${missing.join(', ')}`);
    check(`[v2.94.0-1] ${w}px 종류마다 높이 = 9-1 값(${kinds.map((k) => `${k} ${WANT[k][mode]}`).join(' · ')})`, wrong.length === 0, wrong.slice(0, 8).join(' | '));

    // [v2.94.0-4] 불러오기 실패 줄 — 빨강 0 · 「!」 · [다시 시도] 보통 단추
    {
      // 매수 판단 — 규칙 · 판단을 모두 503 으로(처음 불러오기 실패 줄)
      const { page, ctx } = await open(browser, size, '#/swing', { fail: true });
      const reds = await redsOf(page);
      const errs = await page.evaluate((reds) => {
        return [...document.querySelectorAll<HTMLElement>('[data-load-error]')].map((e) => {
          const all = [e, ...e.querySelectorAll<HTMLElement>('*')];
          const red = all.some((x) => { const cs = getComputedStyle(x); return reds.includes(cs.color) || reds.includes(cs.backgroundColor) || reds.includes(cs.borderTopColor); });
          const retry = [...e.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('다시 시도'));
          return { red, mark: !!e.querySelector('[data-alert-mark]'), retryH: retry ? Math.round(retry.getBoundingClientRect().height) : null };
        });
      }, reds);
      check(`[v2.94.0-4] ${w}px 불러오기 실패 줄(${errs.length}개) — 빨강 0 · 「!」 표시 · [다시 시도] 보통 단추 32`, errs.length > 0 && errs.every((e) => !e.red && e.mark && (e.retryH == null || e.retryH === 32)), JSON.stringify(errs));
      // 알림 한 줄(오류) — 빨강 0 · 「!」 · 아래 가운데 · 높이 44 이상 · 닫을 때까지 남음
      await page.evaluate(async (url) => {
        const m = await import(/* @vite-ignore */ url);
        m.useUiStore.setState({ toasts: [] });
        m.toast.error('시험 오류 알림', '빨강 없음 확인');
      }, '/src/store/uiStore.ts');
      await page.waitForTimeout(3500); // 다른 알림이 사라지는 3초가 지나도 오류는 남는지 — 시간이 꼭 필요
      const t = await page.evaluate((reds) => {
        const el = document.querySelector<HTMLElement>('[data-toast="error"]');
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const all = [el, ...el.querySelectorAll<HTMLElement>('*')];
        const red = all.some((x) => { const cs = getComputedStyle(x); return reds.includes(cs.color) || reds.includes(cs.backgroundColor); });
        return { red, mark: !!el.querySelector('[data-alert-mark]'), h: Math.round(r.height), mid: Math.round(r.left + r.width / 2), vw: innerWidth, gap: Math.round(innerHeight - r.bottom), w: Math.round(r.width) };
      }, reds);
      const gapWant = mode === 'phone' ? 16 : 32;
      check(`[v2.94.0-4] ${w}px 오류 알림 한 줄 — 빨강 0 · 「!」 · 아래 가운데(아래 ${gapWant}) · 높이 44 · 폭 358 이하 · 3.5초 뒤에도 남음`, !!t && !t.red && t.mark && t.h >= 44 && Math.abs(t.mid - t.vw / 2) <= 1 && t.gap === gapWant && t.w <= 358, JSON.stringify(t));
      await ctx.close();
    }

    // [v2.94.0-4] [v2.94.0-6] 메뉴 · 설정 지금 고른 줄 앞 막대 · 설정은 화면(1440 — 왼쪽 메뉴 · 설정 왼쪽 묶음)
    if (mode === 'desk') {
      const { page, ctx } = await open(browser, size, '#/settings-app');
      const accent = await page.evaluate(() => {
        const p = document.createElement('div');
        p.style.color = 'var(--color-accent)';
        document.body.appendChild(p);
        const c = getComputedStyle(p).color;
        p.remove();
        return c;
      });
      const bars = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('.nav-current')].map((e) => {
          const b = getComputedStyle(e, '::before');
          const r = e.getBoundingClientRect();
          return { text: (e.textContent ?? '').trim().slice(0, 12), w: b.width, h: b.height, bg: b.backgroundColor, weight: getComputedStyle(e).fontWeight, inNav: !!e.closest('nav'), rowH: Math.round(r.height) };
        }),
      );
      const settingsBar = bars.find((b) => b.inNav && b.text.length > 0 && !/^설정$/.test(b.text));
      check(`[v2.94.0-4] ${w}px 지금 고른 줄 앞 막대 3 × 24 강조색 · 굵게(메뉴 · 설정 묶음 ${bars.length}줄)`, bars.length >= 2 && bars.every((b) => b.w === '3px' && b.h === '24px' && b.bg === accent && Number(b.weight) >= 600) && !!settingsBar, JSON.stringify(bars));
      const dialogs = await page.getByRole('dialog').count();
      const hash = await page.evaluate(() => location.hash);
      check(`[v2.94.0-6] ${w}px 설정은 화면(주소 ${hash} · 창 0)`, hash.startsWith('#/settings') && dialogs === 0 && (await page.getByTestId(/^settings-group-/).count()) === 1, `창 ${dialogs}`);
      await ctx.close();
    }
  }
} finally {
  await guard.step('브라우저 닫기', () => browser.close());
  await guard.step('Vite 닫기', () => vite.close());
  guard.stop();
}
console.log(`\n단추 크기 · 화면 틀 시험 — 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
