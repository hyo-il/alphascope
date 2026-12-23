/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
/**
 * 「휴대폰에서 가로 넘침 0 · 좌우 흔들림 0 · 겹침 0」 시험(`npm run phonewidth:test` · v2.94.8 · v2.94.9 · 공통 알림 2026-12-23-1 · `공통_화면부품.md` 0절) —
 * 모든 화면 · 팝업 대표 × 휴대폰 폭 여섯(320 · 375 · 390 · 402 · 430 · 440) × 높이 둘(874 · 660 — 660 은 사파리 주소창 · 도구 막대를 뺀 보이는 높이) × 크롬 · WebKit(사파리 엔진).
 *
 * 크기마다 잰다:
 *   [폭] ① 문서의 `scrollWidth` = `clientWidth` = 그 폭 ② 옆으로 밀리는 상자 0(1px 도 안 됨 · 소수점 넘침은 0.5px 부터) — 정해진 미는 상자(`ui/ScrollTable` · `ui/ScrollRow`) 밖.
 *     폰 본문 상자(`App.tsx` `PHONE_BODY`)는 넘친 내용을 스스로 밀어 보여 ① 만 재면 넘침이 숨는다. ③ 화면 밖으로 나간 요소 0.
 *   [밀기] 위아래 상자가 모두 가로 손짓을 막았고, 본문을 손가락으로 왼쪽 · 오른쪽으로 민 뒤 가로 위치 0. 크롬은 진짜 손가락 길(CDP 터치),
 *     WebKit 은 Playwright 가 손가락 밀기를 못 보내 상자마다 옆으로 옮겨 보고 옮겨지는 것 0.
 *   [겹침] 큰 덩어리끼리 · 보이는 글끼리(`lib/phoneLayoutProbe`).
 *   [순위] 실시간 순위 50줄 — 미리보기 → 목록 → 고정 문구 차례 · 목록 안쪽 스크롤 없음 · 끝까지 닿음. 미리보기 머리는 이름 → 가격 → 기간 버튼 → 실적 줄 차례 ·
 *     보통 길이 이름(「미래에셋증권」 · 「Apple」)은 말줄임 없음 · 긴 이름은 머리 줄 폭을 다 쓴 뒤에만 말줄임(v2.94.10).
 *   [줄] 칸 가장자리 줄 맞춤(v2.95.0 · `lib/edgeAlignProbe`) — 폰 402 · 패드 834 에서 쌓인 덩어리 왼쪽 끝 · 오른쪽에 붙은 것 끝 차이 1 안.
 * 넘치면 가장 오른쪽으로 나간 요소 셋(선택자 · 폭)을 찍는다. 값은 긴 견본(`fixtures/phoneWidth`).
 * 이어서 입력 칸 글자 16 이상(손가락 · 마우스 좁은 창) · WebKit 에서 입력 칸을 눌러도 확대 1 · [손짓] 옆으로 밀려야 하는 것은 그대로 밀림(크롬 402 × 660).
 *
 * `/api` 는 모두 가짜 응답(기록한 견본 · 모르는 주소 503 · 쓰기 503 — 사용자 서버 · 토스 · Gemini 0). 화면은 이 시험이 띄운 Vite.
 * 손으로 볼 때: `--only <장면 정규식>` · `--engine chrome|webkit` · `--part 1/2`(나눠 돌리기) · `--edge`([줄] 만) · `--table`(실패를 표로) · `--shot <폴더>`(320 · 402 × 660 사진).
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
import { diagnoseDetail, diagnoseList, targetRecords, targetStats } from './fixtures/phoneWidth/listSamples';
import { edgeGaps } from './lib/edgeAlignProbe';
import { overlaps, PAN_BOXES, pushAll, slid, swipe, swipeSpot, unlockedBoxes } from './lib/phoneLayoutProbe';
import { heatmapSample } from './fixtures/mobileHeatmap/sample';
import { calendarSample } from './fixtures/mobileSched/calendarSample';
import { daySample, daysSample, mismatchSample, statusSample } from './fixtures/marketBrief/screenSample';

const root = path.resolve(import.meta.dirname, '..');
const PORT = testPort(5210); // 함께 돌리기 자리마다 다른 포트(lib/testServerEnv)
const WEB = `http://127.0.0.1:${PORT}`;
const WIDTHS = [320, 375, 390, 402, 430, 440];
const HEIGHTS = [874, 660];
/** 엔진 하나에서 함께 여는 장면 수 */
const LANES = 8;
const argOf = (name: string) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const ONLY = argOf('--only') ? new RegExp(argOf('--only')!) : null;
const ENGINE = argOf('--engine');
const TABLE = process.argv.includes('--table');
/** 줄 맞춤만 — 1440 의 어긋난 곳은 찍기만 */
const EDGE_ONLY = process.argv.includes('--edge');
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
  // 과거 봉 더 받기 — 견본에는 더 옛날 봉이 없다(다른 종목 봉으로 메우면 시간 차례가 어긋나 차트가 꺼진다)
  if (p === '/api/candles' && u.includes('&before=')) return { json: { candles: [] } };
  if (p === '/api/target-analysis') return { json: { ...(API[u] as object), records: targetRecords, stats: targetStats } };
  if (p === '/api/diagnose/reports') return { json: { reports: diagnoseList } };
  if (p.startsWith('/api/diagnose/reports/')) return { json: { detail: diagnoseDetail } };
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
  /** 그 화면만의 검사 — 크기마다 · 어긋난 것만 돌려줌 */
  also?: (page: Page) => Promise<string[]>;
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

/** 실시간 순위 — 미리보기 → 목록(50줄 · 안쪽 스크롤 없음) → 고정 문구 차례로 쌓이고, 밀어서 끝까지 닿는다 */
const rankingStack = (page: Page) =>
  page.evaluate(async () => {
    const bad: string[] = [];
    const preview = document.querySelector('section[aria-label="종목 미리보기"]');
    const list = document.querySelector('[aria-label^="순위 목록"]');
    const note = [...document.querySelectorAll('[data-layout-body] p')].find((p) => p.textContent?.includes('순위는 둘러보기용입니다'));
    const rows = list?.querySelectorAll('tr[data-index]') ?? [];
    if (!preview || !list || !note || rows.length < 50) return [`덩어리 없음 · 줄 ${rows.length}`];
    const inView = (el: Element) => {
      el.scrollIntoView({ block: 'nearest' });
      const r = el.getBoundingClientRect();
      const x = (Math.max(0, r.left) + Math.min(innerWidth, r.right)) / 2;
      const hit = document.elementFromPoint(x, r.top + r.height / 2);
      return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight + 0.5 && !!hit && (el.contains(hit) || hit.contains(el));
    };
    if (list.scrollHeight > list.clientHeight + 1) bad.push(`목록 안쪽 스크롤 ${list.scrollHeight}>${list.clientHeight}`);
    if (!inView(rows[0])) bad.push('첫 줄이 보이지 않음');
    if (!inView(rows[rows.length - 1])) bad.push('끝 줄에 닿지 않음');
    if (!inView(note)) bad.push('고정 문구에 닿지 않음');
    const [p, l, n, last] = [preview, list, note, rows[rows.length - 1]].map((el) => el.getBoundingClientRect());
    if (p.bottom > l.top + 0.5) bad.push(`미리보기 ↔ 목록 ${Math.round(p.bottom - l.top)}`);
    if (Math.max(l.bottom, last.bottom) > n.top + 0.5) bad.push(`목록 ↔ 고정 문구 ${Math.round(Math.max(l.bottom, last.bottom) - n.top)}`);
    rows[0].scrollIntoView({ block: 'end' });
    for (let el: Element | null = note; el; el = el.parentElement) el.scrollTop = 0;
    return bad;
  });
const US_CLOCK = '2026-11-28T13:00:00.000Z';
/** 실시간 순위 미리보기 머리 — 이름 → 가격 → 기간 버튼 → 실적 줄 차례 · 이름은 `name` 이 있으면 그 이름이 다 보이고, 긴 이름은 줄 폭을 다 쓴 뒤에만 말줄임 */
const previewHead = (name?: string) => (page: Page) =>
  page.evaluate((want) => {
    const head = document.querySelector('section[aria-label="종목 미리보기"] header');
    const label = head?.querySelector('[data-tip-clip]');
    const price = head?.querySelector('p.tabular-nums');
    const seg = head?.querySelector('[role="radiogroup"][aria-label="봉"]');
    const earn = head?.querySelector('[data-earnings-line]');
    if (!head || !label || !price || !seg || !earn) return ['미리보기 머리 칸 없음'];
    const bad: string[] = [];
    const [n, p, s, e] = [label, price, seg, earn].map((el) => el.getBoundingClientRect());
    if (p.top < n.bottom - 0.5) bad.push(`가격이 이름 아래가 아님 ${Math.round(p.top - n.bottom)}`);
    if (s.top < p.bottom - 0.5) bad.push(`기간 버튼이 가격 아래가 아님 ${Math.round(s.top - p.bottom)}`);
    if (e.top < s.bottom - 0.5) bad.push(`실적 줄이 기간 버튼 아래가 아님 ${Math.round(e.top - s.bottom)}`);
    const cut = label.scrollWidth > label.clientWidth;
    if (want) {
      if (label.textContent !== want) bad.push(`견본 이름이 아님 「${label.textContent}」`);
      if (cut) bad.push(`이름 말줄임 ${label.scrollWidth}>${label.clientWidth}`);
    } else if (cut) {
      const cs = getComputedStyle(head);
      const room = head.getBoundingClientRect().right - parseFloat(cs.paddingRight) - label.parentElement!.lastElementChild!.getBoundingClientRect().right;
      if (room > 1) bad.push(`줄 폭이 남았는데 말줄임(남은 폭 ${Math.round(room)})`);
    }
    return bad;
  }, name);
const rankingCheck = (name?: string) => async (page: Page) => [...(await previewHead(name)(page)), ...(await rankingStack(page))];
/** 순위 첫 줄만 보통 길이 이름으로 — 나머지는 긴 견본 그대로 */
const firstName = (symbol: string, name: string) => (u: string): Reply => {
  if (!u.startsWith('/api/rankings/live')) return undefined;
  const r = baseReply(u);
  const long = longReply(u, r?.json) as { rows: object[] };
  return { json: { ...long, rows: long.rows.map((row, i) => (i === 0 ? { ...row, symbol, name } : row)) } };
};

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
  { name: '실시간 순위', hash: '#/ranking', also: rankingCheck() },
  { name: '실시간 순위 · 미국', hash: '#/ranking', fixed: US_CLOCK, also: rankingCheck() },
  { name: '실시간 순위 · 보통 이름', hash: '#/ranking', override: firstName('006800', '미래에셋증권'), also: rankingCheck('미래에셋증권') },
  { name: '실시간 순위 · 미국 보통 이름', hash: '#/ranking', fixed: US_CLOCK, override: firstName('AAPL', 'Apple'), also: rankingCheck('Apple') },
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
/** 나눠 돌리기 — `--part 1/2`(장면을 번갈아 나눔). 여러 개를 함께 돌릴 때는 `TEST_SLOT` 으로 포트를 나눈다 */
const [PART, PARTS] = (argOf('--part') ?? '1/1').split('/').map(Number);
const SCENES = [...PAGES, ...POPUPS].filter((s) => !ONLY || ONLY.test(s.name)).filter((_, i) => i % PARTS === PART - 1);

// ───────── 재기 ─────────
interface Overflow { doc: number; client: number; tall: number; boxes: string[]; outs: string[] }
const measure = (page: Page) =>
  page.evaluate((PAN): Overflow => {
    const vw = document.documentElement.clientWidth;
    const skip = (el: Element) => Boolean(el.closest('[aria-hidden="true"], script, style'));
    const nameOf = (el: Element) => {
      const id = [...el.attributes].filter((a) => /^data-(?!state|size|tip|fade)/.test(a.name) || a.name === 'role' || a.name === 'aria-label').slice(0, 2).map((a) => `[${a.name}${a.value ? `="${a.value.slice(0, 24)}"` : ''}]`).join('');
      const cls = (el.getAttribute('class') ?? '').split(/\s+/).filter(Boolean).slice(0, 6).join('.');
      const text = ((el as HTMLElement).innerText ?? '').replace(/\s+/g, ' ').trim().slice(0, 18);
      return `${el.tagName.toLowerCase()}${id}${cls ? `.${cls}` : ''}${text ? ` 「${text}」` : ''}`;
    };
    // 앞 단계가 옆으로 밀어 둔 자리는 처음 자리로(단추를 누르려고 밀린 상자)
    for (const el of document.querySelectorAll('body *')) if (el.scrollLeft && !el.closest(PAN)) el.scrollLeft = 0;
    // 소수점 넘침 — `scrollWidth` 는 반올림이라 안 보인다. 위아래 상자의 안쪽 끝을 0.5px 넘게 지난 요소(사이에서 가린 것 빼고)
    const past = new Set<Element>();
    for (const el of document.querySelectorAll('body *')) {
      if (skip(el) || el.closest(PAN) || el.closest('svg *')) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      let p = el.parentElement;
      if (getComputedStyle(el).position === 'fixed') continue;
      while (p && getComputedStyle(p).overflowX === 'visible' && getComputedStyle(p).position !== 'fixed') p = p.parentElement;
      if (!p || !/auto|scroll/.test(getComputedStyle(p).overflowX)) continue;
      if (r.right > p.getBoundingClientRect().left + p.clientLeft + p.clientWidth + 0.5) past.add(p);
    }
    const boxes: string[] = [];
    const outs: { el: Element; right: number; left: number; w: number }[] = [];
    for (const el of document.querySelectorAll('body *')) {
      if (skip(el) || el.closest('svg') !== null && el.tagName !== 'svg') continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden') continue;
      if (/auto|scroll/.test(cs.overflowX) && (el.scrollWidth > el.clientWidth || past.has(el)) && !el.closest(PAN) && !/^(TEXTAREA|INPUT)$/.test(el.tagName)) {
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
      // 문서 자체가 위아래로 밀리는가 — 스크롤은 안쪽 상자 몫(상자를 빠져나간 absolute 가 문서를 늘린다)
      tall: document.documentElement.scrollHeight - document.documentElement.clientHeight,
      client: vw,
      boxes: boxes.slice(0, 3),
      outs: outs.slice(0, 3).map((o) => `${nameOf(o.el)} 폭 ${Math.round(o.w)} · ${Math.round(o.left)}~${Math.round(o.right)}`),
    };
  }, PAN_BOXES);
/** 글을 적는 칸 · 드롭다운의 글자 크기(16 미만만) */
const smallFields = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('input, select, textarea')]
      .filter((el) => !/^(checkbox|radio|range|hidden|file|button|submit)$/.test((el as HTMLInputElement).type) && !el.closest('[aria-hidden="true"]') && el.getBoundingClientRect().width > 0)
      .map((el) => ({ n: parseFloat(getComputedStyle(el).fontSize), t: `${el.tagName.toLowerCase()} 「${el.getAttribute('aria-label') ?? el.getAttribute('placeholder') ?? el.closest('label')?.textContent?.slice(0, 16) ?? ''}」` }))
      .map((x) => ({ ...x, ok: x.n >= 16 })),
  );

async function open(browser: Browser, scene: Scene, width: number, touch: boolean, height = HEIGHTS[0]) {
  const ctx = await browser.newContext({ viewport: { width, height }, ...(touch ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.addInitScript('window.__name = (f) => f');
  // 맥 WebKit 의 스크롤 막대는 폭 8 을 차지한다 — 아이폰은 내용 위에 떠서 폭 0. 아이폰과 같게(크롬 손가락 화면은 원래 떠 있음)
  if (touch) await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => {
    const s = document.createElement('style');
    s.textContent = '*::-webkit-scrollbar { width: 0 !important; height: 0 !important }';
    document.head.append(s);
  }));
  const page = await ctx.newPage();
  // 화면이 꺼지면(그리기 오류) 넘침 · 겹침이 0 으로 보인다 — 오류를 따로 센다
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e.stack ?? e).replace(/\s+/g, ' ').slice(0, 400)));
  await page.clock.setFixedTime(new Date(scene.fixed ?? '2026-11-28T08:00:00.000Z'));
  await page.route(/\/api\//, (r) => {
    const x = reply(r.request().url().replace(WEB, ''), r.request().method(), scene);
    return r.fulfill(x ? { status: x.status ?? 200, json: x.json ?? {} } : { status: 503, json: { error: '시험 — 없음' } }).catch(() => {});
  });
  await guard.step(`페이지 열기(${width} ${scene.name})`, () => page.goto(`${WEB}/${scene.hash}`));
  await settle(page, 3000);
  if (scene.act) await guard.step(`장면 열기(${scene.name})`, () => scene.act!(page));
  return { page, ctx, errors };
}

const rows: string[] = [];
const fields = new Map<string, number>();
const aligned = new Map<string, number>();
async function runScene(engine: string, browser: Browser, scene: Scene) {
  const label = `${engine} ${scene.name}`;
  try {
    const { page, ctx, errors } = await open(browser, scene, WIDTHS[0], true);
    const cdp = engine === 'chrome' ? await ctx.newCDPSession(page) : null;
    const line = (kind: string, size: string, ok: boolean, what: string, why: string) => {
      check(`[${kind}] ${label} ${size} — ${what}`, ok, why);
      if (!ok) rows.push(`| ${scene.name} | ${size} | ${engine} | ${kind} | ${why.replace(/\|/g, '/')} |`);
    };
    /** 줄 맞춤 — 폰(402) · 패드(834)는 어긋남 0 · 1440 은 `--edge` 로 볼 때 찍기만(1280 이상은 바꾸지 않음) */
    const edges = async (w: number, h: number) => {
      const size = `${w}×${h}`;
      await page.setViewportSize({ width: w, height: h });
      // 창 모양까지 바뀐 뒤(폰 아래 판 → 가운데 창). 안 바뀌면 열린 창이 옛 모양에 남은 것
      const turned = w < 768 || (await page.waitForFunction(() => !document.querySelector('[data-dialog-sheet]'), undefined, { timeout: 5000 }).then(() => true, () => false));
      await settle(page, 1200, 250);
      const g = await guard.step(`줄 맞춤 재기 ${label} ${size}`, () => edgeGaps(page));
      aligned.set(engine, (aligned.get(engine) ?? 0) + g.counted);
      const bad = [...g.left, ...g.right];
      if (w >= 1280) for (const x of bad) console.log(`EDGE|${w}|${engine}|${scene.name}|${x}`);
      else line('줄', size, turned && !bad.length, `쌓인 덩어리 왼쪽 · 오른쪽 끝 차이 1 안(${g.counted}곳)`, [!turned && '창이 옛 모양에 남음', ...bad].filter(Boolean).join(' | '));
    };
    if (EDGE_ONLY) {
      await edges(402, 874);
      await edges(834, 1112);
      if (engine === 'chrome') await edges(1440, 1000);
      await ctx.close();
      return;
    }
    for (const height of HEIGHTS) {
      for (const width of WIDTHS) {
        const size = `${width}×${height}`;
        if (width !== WIDTHS[0] || height !== HEIGHTS[0]) {
          await page.setViewportSize({ width, height });
          await settle(page, 900, 150); // 크기를 바꾼 뒤 — 요청 없이 배치만 바뀐다
        }
        const m = await guard.step(`재기 ${label} ${size}`, () => measure(page));
        const shown = !scene.popup || (await page.locator(scene.popup).count()) > 0;
        const ok = shown && m.doc === m.client && m.client === width && m.tall <= 0 && !m.boxes.length && !m.outs.length;
        const why = [!shown && '창이 열려 있지 않음', (m.doc !== m.client || m.client !== width) && `문서 ${m.doc} / ${m.client}`, m.tall > 0 && `문서가 위아래로 ${m.tall} 밀림`, m.boxes.length && `밀리는 상자 ${m.boxes.join(' | ')}`, m.outs.length && `나간 요소 ${m.outs.join(' | ')}`].filter(Boolean).join(' · ');
        if (SHOT && (width === 402 || width === 320) && height === 660) await page.screenshot({ path: path.join(SHOT, `${label.replace(/[^\w가-힣]+/g, '_')}_${width}.png`) });
        line('폭', size, ok, '가로 넘침 0', why);

        const o = await guard.step(`겹침 재기 ${label} ${size}`, () => overlaps(page));
        line('겹침', size, !o.blocks.length && !o.texts.length && (o.counted > 0 || !!scene.loggedOut), `덩어리 · 글 겹침 0`, [...o.blocks, ...o.texts].join(' | ') || '잰 것 없음');

        // 옆 밀기 — 위아래 상자의 손짓 막음 + 실제로 민 뒤 가로 위치
        const lock = await unlockedBoxes(page);
        const moved: string[] = [];
        if (cdp) {
          const spot = await swipeSpot(page);
          if (!spot) moved.push('손가락을 댈 자리 없음');
          else {
            // 옆 판은 60px 넘게 밀면 닫힌다(정한 손짓) — 그 아래로
            const mid = (spot.l + spot.r) / 2;
            const [l, r] = spot.side ? [mid - 25, mid + 25] : [spot.l, spot.r];
            for (const [from, to, y] of [[r, l, spot.ry], [l, r, spot.ly]]) {
              await guard.step(`옆 밀기 ${label} ${size}`, () => swipe(cdp, { x: from, y }, { x: to, y }));
              moved.push(...(await slid(page)));
            }
          }
        } else moved.push(...(await pushAll(page)));
        line('밀기', size, !lock.bad.length && !moved.length, `옆으로 밀어도 가로 위치 0 · 위아래 상자 ${lock.n}개 가로 손짓 막음`, [...moved.map((x) => `밀림 ${x}`), ...lock.bad.slice(0, 3).map((x) => `손짓 안 막음 ${x}`)].join(' | '));

        if (scene.also) {
          const bad = await guard.step(`화면 검사 ${label} ${size}`, () => scene.also!(page));
          line('순위', size, !bad.length, '머리(이름 → 가격 → 기간 버튼 → 실적) · 미리보기 → 목록 50줄 → 고정 문구', bad.join(' | '));
        }
      }
    }
    check(`[오류] ${label} — 화면 오류 0`, !errors.length, errors.slice(0, 2).join(' | '));
    const f = await smallFields(page);
    fields.set(engine, (fields.get(engine) ?? 0) + f.length);
    if (f.length) check(`[글자] ${label} — 손가락 화면 입력 칸 ${f.length}개 16 이상`, f.every((x) => x.ok), f.filter((x) => !x.ok).map((x) => `${x.t} ${x.n}`).join(' · '));
    await edges(402, 874);
    await edges(834, 1112);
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

/**
 * [손짓] 옆으로 밀려야 하는 것은 그대로 — 진짜 손가락 길(크롬 · 402 × 660). 막음이 실제로 듣는지도 본다(일부러 넘치게 한 칸).
 */
async function gestures(browser: Browser) {
  const at = async (name: string) => {
    const scene = [...PAGES, ...POPUPS].find((s) => s.name === name)!;
    const o = await open(browser, scene, 402, true, 660);
    return { ...o, cdp: await o.ctx.newCDPSession(o.page) };
  };
  const mid = async (page: Page, sel: string) => {
    const b = (await page.locator(sel).first().boundingBox())!;
    return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width };
  };
  const pos = (page: Page, sel: string) => page.locator(sel).first().evaluate((el) => {
    let up = el.parentElement;
    while (up && !(/auto|scroll/.test(getComputedStyle(up).overflowY) && up.scrollHeight > up.clientHeight)) up = up.parentElement;
    return { left: el.scrollLeft, top: up?.scrollTop ?? 0, side: up?.scrollLeft ?? 0 };
  });
  {
    const { page, ctx, cdp } = await at('실시간 순위');
    const CHART = '[data-testid="lite-candle-chart"]';
    const LIST = '[aria-label^="순위 목록"]';
    const before = await page.locator(CHART).screenshot(); // 사진을 찍으며 차트가 다 보이게 화면이 조금 밀릴 수 있다 — 자리는 그 뒤에 잰다
    const c = await mid(page, CHART);
    const p0 = await pos(page, CHART);
    await swipe(cdp, { x: c.x - 60, y: c.y - 40 }, { x: c.x + 60, y: c.y - 40 });
    await page.waitForTimeout(400); // 차트가 다시 그려질 시간
    const after = await page.locator(CHART).screenshot();
    const p1 = await pos(page, CHART);
    check('[손짓] 순위 미리보기 차트 — 옆으로 밀면 차트가 움직이고 화면은 그대로', !before.equals(after) && p1.top === p0.top && p1.side === 0, JSON.stringify({ moved: !before.equals(after), top0: p0.top, ...p1 }));
    const bar = page.getByRole('radiogroup', { name: '봉', exact: true });
    const picked: string[] = [];
    for (const t of ['주', '일']) {
      await bar.getByRole('radio', { name: t, exact: true }).tap();
      await settle(page, 1200);
      const on = await bar.getByRole('radio', { checked: true }).innerText();
      const foot = await page.locator('section[aria-label="종목 미리보기"] footer').innerText();
      if (on === t && foot.startsWith(`${t}봉`)) picked.push(t);
    }
    check('[손짓] 순위 미리보기 기간 버튼 — 누르면 봉이 바뀜(주 → 일)', picked.join() === '주,일', picked.join());
    await swipe(cdp, { x: c.x, y: c.y + 60 }, { x: c.x, y: c.y - 100 });
    await settle(page, 1500);
    const p2 = await pos(page, CHART);
    check('[손짓] 순위 미리보기 차트 — 위로 밀면 화면이 밀림', p2.top > p1.top + 50 && p2.side === 0, JSON.stringify({ top1: p1.top, ...p2 }));
    await page.locator(`${LIST} tr[data-index="6"]`).scrollIntoViewIfNeeded();
    const l = await mid(page, `${LIST} tr[data-index="5"]`);
    const x = await mid(page, LIST);
    const t0 = (await pos(page, LIST)).top;
    await swipe(cdp, { x: x.x + 120, y: l.y }, { x: x.x - 120, y: l.y });
    await settle(page, 1500);
    const p3 = await pos(page, LIST);
    const room = await page.locator(LIST).evaluate((el) => el.scrollWidth - el.clientWidth);
    check('[손짓] 순위 목록 표 — 옆으로 밀면 표만 밀림', room > 0 && p3.left > 0 && p3.side === 0 && p3.top === t0, JSON.stringify({ room, t0, ...p3 }));
    await page.locator(LIST).evaluate((el) => (el.scrollLeft = 0));
    await swipe(cdp, { x: x.x, y: l.y }, { x: x.x, y: l.y - 200 });
    await settle(page, 1500);
    const p4 = await pos(page, LIST);
    check('[손짓] 순위 목록 위에서 위로 밀면 화면이 밀림(눌린 것으로 보지 않음)', p4.top > t0 + 50 && page.url().includes('#/ranking'), JSON.stringify({ t0, ...p4, url: page.url() }));
    const more = page.getByRole('button', { name: /^더 보기/ });
    await more.scrollIntoViewIfNeeded();
    await more.tap();
    await settle(page, 1200);
    const n = await page.locator(`${LIST} tr[data-index]`).count();
    check('[손짓] 순위 [더 보기] — 50줄 뒤까지', n > 50, String(n));
    const star = page.locator(`${LIST} button[aria-label$="관심 목록에 추가"]`).first();
    const label = (await star.getAttribute('aria-label'))!;
    await star.tap();
    await settle(page, 1200);
    const starred = await page.locator(`${LIST} button[aria-label="${label.replace('관심 목록에 추가', '관심 종목')}"]`).count();
    check('[손짓] 순위 별 — 누르면 담기고 차트로 가지 않음', starred > 0 && page.url().includes('#/ranking'), `${label} · ${starred} · ${page.url()}`);
    await page.locator(`${LIST} tr[data-index="1"] td`).nth(2).tap();
    await settle(page, 2500);
    check('[손짓] 순위 행 — 누르면 차트로', page.url().includes('#/chart'), page.url());
    await ctx.close();
  }
  {
    const { page, ctx, cdp } = await at('증시 일정');
    await settle(page, 3000); // 칩 수가 정해지기 전에 밀면 줄이 다시 그려지며 처음으로 돌아간다
    const ROW = '[data-testid="phone-calendar-filters"] [data-scroll-row-inner]';
    const r = await mid(page, ROW);
    await swipe(cdp, { x: r.x + 120, y: r.y }, { x: r.x - 120, y: r.y });
    await settle(page, 1500);
    const p = await pos(page, ROW);
    check('[손짓] 거르기 칩 줄 — 옆으로 밀면 줄만 밀림', p.left > 0 && p.side === 0, JSON.stringify(p));
    await ctx.close();
  }
  {
    // 막음이 듣는지 — 위아래 상자에 일부러 넘치는 칸을 넣고 민다. 막음을 풀면 밀려야 이 시험이 뜻이 있다
    const { page, ctx, cdp } = await at('종목 지도');
    await page.locator('[data-heatmap-root]').evaluate((el) => {
      const d = document.createElement('div');
      d.id = 'wide';
      d.style.cssText = 'width:700px;height:80px;flex-shrink:0';
      el.prepend(d);
    });
    const push = async () => {
      const b = (await page.locator('#wide').boundingBox())!;
      await swipe(cdp, { x: 320, y: b.y + 40 }, { x: 80, y: b.y + 40 });
      await settle(page, 1200);
      return page.locator('[data-heatmap-root]').evaluate((el) => el.scrollLeft);
    };
    const locked = await push();
    await page.locator('[data-heatmap-root]').evaluate((el) => ((el as HTMLElement).style.touchAction = 'auto'));
    const free = await push();
    check('[손짓] 넘친 칸이 있어도 손가락으로 좌우로 밀리지 않음(막음을 풀면 밀림)', locked === 0 && free > 0, `막음 ${locked} · 풂 ${free}`);
    await ctx.close();
  }
  {
    const { page, ctx, cdp } = await at('관심 목록 관리 창');
    const boxes = () => page.locator(DIALOG).count();
    const n0 = await boxes();
    await swipe(cdp, { x: 80, y: 560 }, { x: 320, y: 560 });
    await settle(page, 900);
    const n1 = await boxes();
    check('[손짓] 관심 목록 관리 창 — 창 안을 옆으로 밀어도 닫히지 않음', n0 === 2 && n1 === n0, `${n0} → ${n1}`);
    await ctx.close();
    const s = await at('관심 목록 판');
    await swipe(s.cdp, { x: 120, y: 560 }, { x: 330, y: 560 });
    await settle(s.page, 900);
    const n2 = await s.page.locator(DIALOG).count();
    check('[손짓] 관심 목록 판 — 옆으로 밀면 닫힘(그대로)', n2 === 0, String(n2));
    await s.ctx.close();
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
    if (engine === 'chrome' && !EDGE_ONLY && (ONLY ? ONLY.test('손짓') : PART === 1)) await gestures(browser).catch((e) => check('[손짓] 예외', false, String(e).slice(0, 400)));
    // WebKit — 입력 칸을 눌러도 확대 1
    if (engine === 'webkit' && !ONLY && !EDGE_ONLY && PART === 1) {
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
    if (!ONLY) check(`[줄] ${engine} — 쌓인 덩어리를 실제로 쟀음(${aligned.get(engine) ?? 0}곳)`, (aligned.get(engine) ?? 0) >= 200);
    if (!ONLY && !EDGE_ONLY) check(`[글자] ${engine} — 입력 칸을 실제로 쟀음(${fields.get(engine) ?? 0}개)`, (fields.get(engine) ?? 0) >= 10);
    await guard.step(`${engine} 닫기`, () => browser.close());
  }),
);
await guard.step('Vite 닫기', () => vite.close());
if (TABLE) console.log(`\n| 장면 | 크기 | 엔진 | 무엇 | 곳 |\n|---|---|---|---|---|\n${rows.join('\n')}`);
console.log(`\n휴대폰 가로 넘침 · 흔들림 · 겹침 0 — 장면 ${SCENES.length}개 × 폭 ${WIDTHS.length} × 높이 ${HEIGHTS.length} × 엔진 ${ENGINES.length} · ${Math.round((Date.now() - started) / 1000)}초 · 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
