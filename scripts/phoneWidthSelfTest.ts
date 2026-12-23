/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
/**
 * 「휴대폰에서 가로 넘침 0」 시험(`npm run phonewidth:test` · v2.94.8 · 공통 알림 2026-12-23-1 · `공통_화면부품.md` 0절) — 모든 화면 · 팝업 대표 ×
 * 휴대폰 폭 여섯(320 · 375 · 390 · 402 · 430 · 440 · 높이 874) × 크롬 · WebKit(사파리 엔진).
 *
 * 장면마다 셋을 잰다:
 *   ① `document.documentElement` 의 `scrollWidth` = `clientWidth` = 그 폭
 *   ② 옆으로 밀리는 상자 0 — 정해진 미는 상자(`ui/ScrollTable` · `ui/ScrollRow`) 밖. 폰 본문 상자(`App.tsx` `PHONE_BODY`)는 넘친 내용을 스스로 밀어 보여
 *     ① 만 재면 넘침이 숨는다.
 *   ③ 화면 밖으로 나간 요소 0 — 가리는 상자(`overflow: hidden`)에 숨은 것도(말줄임 글 · 미는 상자 안 · 화면 밖 캡처 차트 빼고)
 * 넘치면 가장 오른쪽으로 나간 요소 셋(선택자 · 폭)을 찍는다. 값은 긴 견본(`fixtures/phoneWidth/longValues`).
 * 이어서 입력 칸 글자 16 이상(손가락 · 마우스 좁은 창) · WebKit 에서 입력 칸을 눌러도 확대 1.
 *
 * `/api` 는 모두 가짜 응답(기록한 견본 · 모르는 주소 503 · 쓰기 503 — 사용자 서버 · 토스 · Gemini 0). 화면은 이 시험이 띄운 Vite.
 * 손으로 볼 때: `--only <장면 정규식>` · `--engine chrome|webkit` · `--table`(넘친 곳을 표로) · `--shot <폴더>`(가장 좁은 폭 사진).
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import { testPort } from './lib/testServerEnv';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, webkit, type Browser, type Page } from 'playwright';
import { createBrowserStepGuard } from './lib/browserStepGuard';
import { settle } from './lib/settle';
import { stockNamesReply } from './lib/stockNamesReply';
import { longReply } from './fixtures/phoneWidth/longValues';
import { heatmapSample } from './fixtures/mobileHeatmap/sample';
import { calendarSample } from './fixtures/mobileSched/calendarSample';
import { daySample, daysSample, mismatchSample, statusSample } from './fixtures/marketBrief/screenSample';

const root = path.resolve(import.meta.dirname, '..');
const PORT = testPort(5210); // 함께 돌리기 자리마다 다른 포트(lib/testServerEnv)
const WEB = `http://127.0.0.1:${PORT}`;
const WIDTHS = [320, 375, 390, 402, 430, 440];
const HEIGHT = 874;
/** 엔진 하나에서 함께 여는 장면 수 */
const LANES = 4;
const argOf = (name: string) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const ONLY = argOf('--only') ? new RegExp(argOf('--only')!) : null;
const ENGINE = argOf('--engine');
const TABLE = process.argv.includes('--table');
const SHOT = process.argv.includes('--shot') ? process.argv[process.argv.indexOf('--shot') + 1] : null;

const guard = createBrowserStepGuard();
let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = '') {
  guard.mark(name);
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? ` — ${detail}` : ''}`);
}

// ───────── 가짜 응답 ─────────
const load = (f: string) => JSON.parse(fs.readFileSync(path.join(root, 'scripts/fixtures', f), 'utf8'));
const API: Record<string, unknown> = {
  ...load('mobileChart/api.json'),
  ...load('mobileExplore/api.json'),
  ...load('mobileTable/api.json'),
  ...load('mobileBuyJudge/api.json'),
  ...load('mobileQuant/api.json'),
  ...load('mobileAccount/api.json'),
};
const JUDGE = load('mobileBuyJudge/state.json').state;
const HIST = load('mobileBuyJudge/history.json');
const CLIENT_VERSION = /version: '(v[\d.]+)'/.exec(fs.readFileSync(path.join(root, 'src/data/changelog.ts'), 'utf8'))?.[1] ?? '';
const byPath = new Map<string, unknown>();
for (const [k, v] of Object.entries(API)) if (!byPath.has(k.split('?')[0])) byPath.set(k.split('?')[0], v);

type Reply = { status?: number; json?: unknown } | undefined;
function baseReply(u: string): Reply {
  const p = u.split('?')[0];
  if (p === '/api/heatmap') {
    const q = new URL(u, WEB).searchParams;
    return { json: heatmapSample(q.get('market') === 'us' ? 'us' : 'kr', q.get('view') === 'watch' ? 'watch' : 'market') };
  }
  if (p === '/api/calendar') return { json: calendarSample(u) };
  if (p === '/api/market-brief') return { json: daySample(mismatchSample()) };
  if (p === '/api/market-brief/days') return { json: daysSample };
  if (p === '/api/market-brief/status') return { json: statusSample() };
  if (p === '/api/buy-judge') return { json: JUDGE };
  if (p === '/api/buy-judge/history') return { json: HIST.history };
  if (p === '/api/buy-judge/days') return { json: HIST.days };
  if (p.startsWith('/api/buy-judge/history/')) return { json: HIST.symbolDays };
  const names = stockNamesReply(API, u);
  if (names) return names;
  if (u in API) return { json: API[u] };
  return byPath.has(p) ? { json: byPath.get(p) } : undefined;
}
function reply(u: string, method: string, scene: Scene): Reply {
  if (u.startsWith('/api/version')) return { json: { version: CLIENT_VERSION, startedAt: '2026-11-25T00:00:00.000Z' } };
  if (u.startsWith('/api/auth/me')) return scene.loggedOut ? { status: 401, json: { error: '로그인이 필요합니다' } } : { json: { ok: true, loggedIn: true } };
  const ov = scene.override?.(u);
  if (ov) return ov;
  // 관심 목록 저장은 받은 척(기록하지 않음) — 실패 알림이 오른쪽 위 단추를 가리지 않게
  if (method === 'PUT' && u.startsWith('/api/user-data/watchlist')) return { json: { ...(API['/api/user-data/watchlist'] as object), revision: 99 } };
  if (method !== 'GET') return { status: 503, json: { error: '시험 — 쓰지 않음' } };
  const r = baseReply(u);
  return r?.json === undefined ? r : { ...r, json: longReply(u, r.json) };
}

// ───────── 장면 ─────────
type Act = (page: Page) => Promise<void>;
interface Scene {
  name: string;
  hash: string;
  fixed?: string;
  act?: Act;
  /** 열려 있어야 하는 창(크기를 바꾼 뒤에도) — 없으면 `act` 가 헛돈 것 */
  popup?: string;
  override?: (u: string) => Reply;
  loggedOut?: boolean;
}
const press = (name: string | RegExp, role: 'button' | 'radio' | 'tab' = 'button'): Act => async (page) => {
  await page.getByRole(role, { name, exact: typeof name === 'string' }).first().click({ timeout: 6000 });
  await page.mouse.move(2, 500); // 마우스가 얹힌 채면 앱 툴팁이 다음 단추를 가린다(손가락 화면에는 없는 일)
  await settle(page, 1200);
};
const seq = (...acts: Act[]): Act => async (page) => {
  for (const a of acts) await a(page);
};
const openAccount: Act = async (page) => {
  await page.locator('article[role="button"]').first().click({ timeout: 6000 });
  await settle(page, 1800);
};
/** 종목 탐색 카드(긴 이름) → 차트 */
const openChart: Act = async (page) => {
  await page.locator('[data-layout-body]').getByRole('button', { name: /Berkshire/ }).first().click({ timeout: 8000 });
  await settle(page, 3000);
};
const chartTab = (t: string) => seq(openChart, press(t, 'tab'));
const expandFirstJudge: Act = async (page) => {
  await page.locator('[data-card]').first().click({ timeout: 6000 });
  await settle(page, 900);
};
const DIALOG = '[role="dialog"]';
const BJ_CLOCK = '2026-11-26T08:00:00.000Z';
const ACC_CLOCK = '2026-11-26T05:00:00.000Z';
const LIST_VIEW = (u: string): Reply => (u === '/api/paper/accounts-view' ? { json: { view: 'list' } } : undefined);

/** 화면 — `장면목록.json` 기본 15장면 + 화면 안 탭 */
const PAGES: Scene[] = [
  { name: '종목 탐색', hash: '#/home' },
  { name: '차트', hash: '#/home', act: openChart },
  { name: '차트 · 호가', hash: '#/home', act: chartTab('호가') },
  { name: '차트 · 빠른 주문', hash: '#/home', act: chartTab('빠른 주문') },
  { name: '차트 · 기업정보', hash: '#/home', act: chartTab('기업정보') },
  { name: '차트 · 투자자 동향', hash: '#/home', act: chartTab('투자자 동향') },
  { name: '차트 · 뉴스', hash: '#/home', act: chartTab('뉴스') },
  { name: '차트 · AI 분석', hash: '#/home', act: chartTab('AI 분석') },
  { name: '차트 · 분석 방식', hash: '#/home', act: seq(chartTab('AI 분석'), press('분석 방식·프롬프트 수정 보기')) },
  { name: '기업 비교', hash: '#/home', act: async (page) => { await openChart(page); await page.evaluate(() => (location.hash = '#/compare')); await settle(page, 2000); } },
  { name: '종목 지도', hash: '#/heatmap' },
  { name: '실시간 순위', hash: '#/ranking' },
  { name: '오늘 시황', hash: '#/market-brief', fixed: '2026-10-29T06:50:00.000Z', act: press('수집 상태 보기') },
  { name: '증시 일정', hash: '#/calendar', fixed: '2026-11-27T05:00:00.000Z' },
  { name: '계좌 관리 카드', hash: '#/portfolio/paper', fixed: ACC_CLOCK },
  { name: '계좌 관리 목록', hash: '#/portfolio/paper', fixed: ACC_CLOCK, override: LIST_VIEW },
  { name: '계좌 상세', hash: '#/portfolio/paper', fixed: ACC_CLOCK, act: openAccount },
  { name: '계좌 상세 · 거래내역', hash: '#/portfolio/paper', fixed: ACC_CLOCK, act: seq(openAccount, press('거래내역')) },
  { name: '새 계좌 만들기', hash: '#/portfolio/paper', fixed: ACC_CLOCK, act: press(/새 계좌/) },
  { name: '계좌 실제', hash: '#/portfolio/real', fixed: ACC_CLOCK },
  { name: '매수 판단', hash: '#/swing/list', fixed: BJ_CLOCK },
  { name: '매수 판단 · 펼침', hash: '#/swing/list', fixed: BJ_CLOCK, act: expandFirstJudge },
  { name: '매수 판단 · 히스토리', hash: '#/swing/history', fixed: BJ_CLOCK },
  { name: '백테스트', hash: '#/backtest' },
  { name: '매매 규칙', hash: '#/rules' },
  { name: '검증 기록 · 목표', hash: '#/records/target' },
  { name: '검증 기록 · AI 분석', hash: '#/records/analysis' },
  { name: '검증 기록 · 진단', hash: '#/records/diagnose' },
  { name: '계정 설정', hash: '#/settings-account' },
  { name: '앱 기능 설정', hash: '#/settings-app' },
  { name: '업데이트 내역', hash: '#/settings-changelog' },
  { name: '로그인', hash: '#/home', loggedOut: true },
];
/** 팝업 대표 — 폰에서 여는 것 */
const POPUPS: Scene[] = [
  { name: '메뉴 서랍', hash: '#/portfolio', act: press('메뉴'), popup: DIALOG },
  { name: '관심 목록 판', hash: '#/portfolio', act: press('관심 목록'), popup: DIALOG },
  { name: '종목 찾기 창', hash: '#/portfolio', act: press(/종목 찾기/), popup: DIALOG },
  { name: '시황 펼침', hash: '#/portfolio', act: press('시황 펼치기'), popup: DIALOG },
  { name: '관심 목록 관리 창', hash: '#/portfolio', act: seq(press('관심 목록'), press(/관심 목록 관리/)), popup: DIALOG },
  { name: '새 규칙 창', hash: '#/rules', act: press('새 규칙 만들기'), popup: DIALOG },
  { name: '규칙 조건 보기 창', hash: '#/rules', act: press('조건 보기'), popup: DIALOG },
  { name: '자동매매 처음 켜기 창', hash: '#/portfolio/paper', fixed: ACC_CLOCK, act: seq(press(/자동매매 처음 켜기/), press(/있는 계좌 고르기/)), popup: DIALOG },
  { name: '자동매매 설정 창', hash: '#/portfolio/paper', fixed: ACC_CLOCK, act: seq(openAccount, press('자동매매 설정')), popup: DIALOG },
  { name: '계좌 복사 창', hash: '#/portfolio/paper', fixed: ACC_CLOCK, act: seq(openAccount, press('계좌 복사')), popup: DIALOG },
  { name: '입금 창', hash: '#/portfolio/paper', fixed: ACC_CLOCK, act: seq(openAccount, press('입금')), popup: DIALOG },
  { name: '계좌 삭제 확인 창', hash: '#/portfolio/paper', fixed: ACC_CLOCK, act: seq(openAccount, press('삭제')), popup: DIALOG },
  { name: '매수 입력 확인 창', hash: '#/home', act: seq(chartTab('빠른 주문'), press(/^(시장가|지정가) 매수$/)), popup: DIALOG },
  { name: '차트 캡처 창', hash: '#/home', act: seq(chartTab('AI 분석'), press('분석 방식·프롬프트 수정 보기'), press(/상세 캡처/)), popup: DIALOG },
  { name: '목표 바꾸기 창', hash: '#/swing/list', fixed: BJ_CLOCK, act: seq(expandFirstJudge, press('조건 바꾸기')), popup: DIALOG },
  { name: '종목 추가 창', hash: '#/backtest', act: press('종목 추가'), popup: DIALOG },
  { name: '지도 보기 설정 창', hash: '#/heatmap', act: press(/^보기:/), popup: DIALOG },
  { name: '날짜 고르기', hash: '#/calendar', fixed: '2026-11-27T05:00:00.000Z', act: press(/날짜 고르기$/) },
];
const SCENES = [...PAGES, ...POPUPS].filter((s) => !ONLY || ONLY.test(s.name));

// ───────── 재기 ─────────
interface Overflow { doc: number; client: number; boxes: string[]; outs: string[] }
const measure = (page: Page) =>
  page.evaluate((): Overflow => {
    const vw = document.documentElement.clientWidth;
    // 시황 띠(테마 3-4 — 옆으로 미는 한 줄)도 정해진 미는 상자
    const PAN = '[data-scroll-table], [data-scroll-row], button[aria-label="시황 펼치기"]';
    const skip = (el: Element) => Boolean(el.closest('[aria-hidden="true"], script, style'));
    const nameOf = (el: Element) => {
      const id = [...el.attributes].filter((a) => /^data-(?!state|size|tip|fade)/.test(a.name) || a.name === 'role' || a.name === 'aria-label').slice(0, 2).map((a) => `[${a.name}${a.value ? `="${a.value.slice(0, 24)}"` : ''}]`).join('');
      const cls = (el.getAttribute('class') ?? '').split(/\s+/).filter(Boolean).slice(0, 6).join('.');
      const text = ((el as HTMLElement).innerText ?? '').replace(/\s+/g, ' ').trim().slice(0, 18);
      return `${el.tagName.toLowerCase()}${id}${cls ? `.${cls}` : ''}${text ? ` 「${text}」` : ''}`;
    };
    // 앞 단계가 옆으로 밀어 둔 자리는 처음 자리로(단추를 누르려고 밀린 상자)
    for (const el of document.querySelectorAll('body *')) if (el.scrollLeft && !el.closest(PAN)) el.scrollLeft = 0;
    const boxes: string[] = [];
    const outs: { el: Element; right: number; left: number; w: number }[] = [];
    for (const el of document.querySelectorAll('body *')) {
      if (skip(el) || el.closest('svg') !== null && el.tagName !== 'svg') continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden') continue;
      if (/auto|scroll/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1 && !el.closest(PAN) && !/^(TEXTAREA|INPUT)$/.test(el.tagName)) {
        // 원인 칸 — 상자 오른쪽 끝을 넘은 요소 가운데 가장 안쪽 것(넘친 자식이 없는 것)부터
        const edge = r.left + el.clientWidth;
        const dlg = el.closest('[role="dialog"]');
        // 오른쪽 끝 — 보이지 않는 누르는 칸(`touch-hit` ::after · 가운데 맞춤)까지
        const endOf = (x: Element) => {
          const b = x.getBoundingClientRect();
          const after = getComputedStyle(x, '::after');
          // 칸 밖으로 흘러나온 글(끊기지 않는 긴 낱말)
          let text = 0;
          for (const n of x.childNodes) {
            if (n.nodeType !== 3 || !n.textContent!.trim()) continue;
            const range = document.createRange();
            range.selectNodeContents(n);
            text = Math.max(text, range.getBoundingClientRect().right);
          }
          return Math.max(b.right, getComputedStyle(x).overflowX === 'visible' ? text : 0, after.content !== 'none' && after.position === 'absolute' ? b.left + b.width / 2 + (parseFloat(after.width) || 0) / 2 : 0);
        };
        const over = [...el.querySelectorAll('*')].filter((x) => endOf(x) > edge + 0.5 && x.closest('[role="dialog"]') === dlg && !x.parentElement!.closest(PAN) && !x.closest('svg *'));
        const leaf = over.filter((x) => !over.some((y) => y !== x && x.contains(y))).sort((a, b) => endOf(b) - endOf(a));
        boxes.push(`${nameOf(el)} ${el.scrollWidth}>${el.clientWidth} ← ${leaf.slice(0, 3).map((x) => `${nameOf(x)} 폭 ${Math.round(x.getBoundingClientRect().width)} · 끝 +${Math.round(endOf(x) - edge)}`).join(' , ')}`);
      }
      if (r.right <= vw + 0.5 && r.left >= -0.5) continue;
      if (el.closest(PAN)) continue;
      // 화면 안에서 끝나는 말줄임 글 · 그림 칸이 가린 것은 넘침이 아니다
      let hidden = false;
      for (let p = el.parentElement; p && !hidden; p = p.parentElement) {
        const pr = p.getBoundingClientRect();
        const ps = getComputedStyle(p);
        if (ps.overflowX !== 'visible' && pr.right <= vw + 0.5 && pr.left >= -0.5 && (ps.textOverflow === 'ellipsis' || ps.webkitLineClamp !== 'none')) hidden = true;
        // 닫힌 옆 판처럼 화면 밖에 통째로 있는 것
        if (ps.position === 'fixed' && (pr.left >= vw || pr.right <= 0)) hidden = true;
      }
      if (cs.position === 'fixed' && (r.left >= vw || r.right <= 0)) hidden = true;
      if (!hidden) outs.push({ el, right: r.right, left: r.left, w: r.width });
    }
    outs.sort((a, b) => Math.max(b.right - vw, -b.left) - Math.max(a.right - vw, -a.left));
    return {
      doc: document.documentElement.scrollWidth,
      client: vw,
      boxes: boxes.slice(0, 3),
      outs: outs.slice(0, 3).map((o) => `${nameOf(o.el)} 폭 ${Math.round(o.w)} · ${Math.round(o.left)}~${Math.round(o.right)}`),
    };
  });
/** 글을 적는 칸 · 드롭다운의 글자 크기(16 미만만) */
const smallFields = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('input, select, textarea')]
      .filter((el) => !/^(checkbox|radio|range|hidden|file|button|submit)$/.test((el as HTMLInputElement).type) && !el.closest('[aria-hidden="true"]') && el.getBoundingClientRect().width > 0)
      .map((el) => ({ n: parseFloat(getComputedStyle(el).fontSize), t: `${el.tagName.toLowerCase()} 「${el.getAttribute('aria-label') ?? el.getAttribute('placeholder') ?? el.closest('label')?.textContent?.slice(0, 16) ?? ''}」` }))
      .map((x) => ({ ...x, ok: x.n >= 16 })),
  );

async function open(browser: Browser, scene: Scene, width: number, touch: boolean) {
  const ctx = await browser.newContext({ viewport: { width, height: HEIGHT }, ...(touch ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.addInitScript('window.__name = (f) => f');
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(scene.fixed ?? '2026-11-28T08:00:00.000Z'));
  await page.route(/\/api\//, (r) => {
    const x = reply(r.request().url().replace(WEB, ''), r.request().method(), scene);
    return r.fulfill(x ? { status: x.status ?? 200, json: x.json ?? {} } : { status: 503, json: { error: '시험 — 없음' } }).catch(() => {});
  });
  await guard.step(`페이지 열기(${width} ${scene.name})`, () => page.goto(`${WEB}/${scene.hash}`));
  await settle(page, 3000);
  if (scene.act) await guard.step(`장면 열기(${scene.name})`, () => scene.act!(page));
  return { page, ctx };
}

const rows: string[] = [];
const fields = new Map<string, number>();
async function runScene(engine: string, browser: Browser, scene: Scene) {
  const label = `${engine} ${scene.name}`;
  try {
    const { page, ctx } = await open(browser, scene, WIDTHS[0], true);
    for (const width of WIDTHS) {
      if (width !== WIDTHS[0]) {
        await page.setViewportSize({ width, height: HEIGHT });
        await settle(page, 900, 150); // 크기를 바꾼 뒤 — 요청 없이 배치만 바뀐다
      }
      const m = await guard.step(`재기 ${label} ${width}`, () => measure(page));
      const shown = !scene.popup || (await page.locator(scene.popup).count()) > 0;
      const ok = shown && m.doc === m.client && m.client === width && !m.boxes.length && !m.outs.length;
      const why = [!shown && '창이 열려 있지 않음', (m.doc !== m.client || m.client !== width) && `문서 ${m.doc} / ${m.client}`, m.boxes.length && `밀리는 상자 ${m.boxes.join(' | ')}`, m.outs.length && `나간 요소 ${m.outs.join(' | ')}`].filter(Boolean).join(' · ');
      if (SHOT && width === WIDTHS[0]) await page.screenshot({ path: path.join(SHOT, `${label.replace(/[^\w가-힣]+/g, '_')}.png`) });
      check(`[폭] ${label} ${width} — 가로 넘침 0`, ok, why);
      if (!ok) rows.push(`| ${scene.name} | ${width} | ${engine} | ${why.replace(/\|/g, '/')} |`);
    }
    const f = await smallFields(page);
    fields.set(engine, (fields.get(engine) ?? 0) + f.length);
    if (f.length) check(`[글자] ${label} — 손가락 화면 입력 칸 ${f.length}개 16 이상`, f.every((x) => x.ok), f.filter((x) => !x.ok).map((x) => `${x.t} ${x.n}`).join(' · '));
    await ctx.close();
    // 마우스 좁은 창(맥 창을 줄임 — 손가락 화면이 아님) — 폭 조건은 CSS 한 줄이라 크롬에서만
    if (f.length && engine === 'chrome') {
      const m = await open(browser, scene, 402, false);
      const g = await smallFields(m.page);
      check(`[글자] ${label} — 마우스 좁은 창 입력 칸 ${g.length}개 16 이상`, g.length > 0 && g.every((x) => x.ok), g.filter((x) => !x.ok).map((x) => `${x.t} ${x.n}`).join(' · ') || '칸 없음');
      await m.ctx.close();
    }
  } catch (e) {
    check(`${label} — 장면 열기`, false, String(e).replace(/\u001b\[\d+m/g, '').replace(/\s+/g, ' ').replace(/^(.{160}).*?(.{400})$/, '$1 … $2'));
  }
}

const { createServer } = await import('vite');
const vite = await guard.step('Vite 띄우기', async () => {
  const v = await createServer({ root, configFile: path.join(root, 'vite.config.ts'), logLevel: 'error', server: { host: '127.0.0.1', port: PORT, strictPort: true, hmr: false } });
  await v.listen();
  return v;
});
const started = Date.now();
const ENGINES = ([['chrome', () => chromium.launch({ channel: 'chrome' })], ['webkit', () => webkit.launch()]] as const).filter(([n]) => !ENGINE || n === ENGINE);
await Promise.all(
  ENGINES.map(async ([engine, launch]) => {
    const browser = await guard.step(`${engine} 띄우기`, () => launch());
    const queue = [...SCENES];
    await Promise.all(Array.from({ length: LANES }, async () => {
      for (let s = queue.shift(); s; s = queue.shift()) await runScene(engine, browser, s);
    }));
    // WebKit — 입력 칸을 눌러도 확대 1
    if (engine === 'webkit' && !ONLY) {
      for (const s of [POPUPS.find((x) => x.name === '종목 찾기 창')!, PAGES.find((x) => x.name === '새 계좌 만들기')!, PAGES.find((x) => x.name === '로그인')!]) {
        const { page, ctx } = await open(browser, s, 390, true);
        const field = page.locator('input:not([type=checkbox]):not([type=radio])').first();
        await guard.step(`입력 칸 누르기(${s.name})`, () => field.tap({ timeout: 5000 }));
        await settle(page, 800);
        const z = await page.evaluate(() => ({ scale: window.visualViewport?.scale ?? 0, left: window.visualViewport?.offsetLeft ?? -1, focus: document.activeElement?.tagName }));
        check(`[확대] webkit ${s.name} — 입력 칸을 눌러도 확대 1 · 옆으로 밀리지 않음`, z.scale === 1 && z.left === 0 && z.focus === 'INPUT', JSON.stringify(z));
        await ctx.close();
      }
    }
    if (!ONLY) check(`[글자] ${engine} — 입력 칸을 실제로 쟀음(${fields.get(engine) ?? 0}개)`, (fields.get(engine) ?? 0) >= 10);
    await guard.step(`${engine} 닫기`, () => browser.close());
  }),
);
await guard.step('Vite 닫기', () => vite.close());
if (TABLE) console.log(`\n| 장면 | 폭 | 엔진 | 넘친 곳 |\n|---|---|---|---|\n${rows.join('\n')}`);
console.log(`\n휴대폰 가로 넘침 0 — 장면 ${SCENES.length}개 × 폭 ${WIDTHS.length} × 엔진 ${ENGINES.length} · ${Math.round((Date.now() - started) / 1000)}초 · 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
