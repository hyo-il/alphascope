/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
/**
 * 휴대폰 시험들이 함께 쓰는 장면과 가짜 응답(v2.95.0 에 `phoneWidthSelfTest` 에서 나눔 · `phonewidth:test` · `phoneshell:test`).
 * `/api` 는 모두 기록한 견본 — 모르는 주소 · 쓰기는 503(사용자 서버 · 토스 · Gemini 0). 값은 긴 견본(`fixtures/phoneWidth`).
 * v2.95.9 — `screenalign:test` 가 같은 장면을 PC 폭(1280 이상)에서도 연다: 폰 틀에만 있는 단추(서랍 · 관심 판 · 차트 아래 탭)는 `onPc` 로 가른다(폰에서 여는 길은 그대로).
 */
import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { settle } from './settle';
import { stockNamesReply } from './stockNamesReply';
import { longReply } from '../fixtures/phoneWidth/longValues';
import { diagnoseDetail, diagnoseList, targetRecords, targetStats } from '../fixtures/phoneWidth/listSamples';
import { heatmapSample } from '../fixtures/mobileHeatmap/sample';
import { calendarSample } from '../fixtures/mobileSched/calendarSample';
import { daySample, daysSample, mismatchSample, statusSample } from '../fixtures/marketBrief/screenSample';

const root = path.resolve(import.meta.dirname, '../..');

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

export type Reply = { status?: number; json?: unknown } | undefined;
function baseReply(u: string): Reply {
  const p = u.split('?')[0];
  if (p === '/api/heatmap') {
    const q = new URL(u, 'http://x').searchParams;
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
export function reply(u: string, method: string, scene: Scene): Reply {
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
export type Act = (page: Page) => Promise<void>;
export interface Scene {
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
export const press = (name: string | RegExp, role: 'button' | 'radio' | 'tab' = 'button'): Act => async (page) => {
  await page.getByRole(role, { name, exact: typeof name === 'string' }).first().click({ timeout: 15_000 });
  await page.mouse.move(2, 500); // 마우스가 얹힌 채면 앱 툴팁이 다음 단추를 가린다(손가락 화면에는 없는 일)
  await settle(page, 1200);
};
export const seq = (...acts: Act[]): Act => async (page) => {
  for (const a of acts) await a(page);
};
/** PC 틀(1280 이상) — 메뉴 · 관심 패널 · 호가 · 빠른 주문이 늘 떠 있어 여는 길이 다르다 */
const onPc = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1280;
const phoneOnly = (act: Act): Act => async (page) => {
  if (!onPc(page)) await act(page);
};
const openAccount: Act = async (page) => {
  await page.locator('article[role="button"]').first().click({ timeout: 6000 });
  await settle(page, 1800);
};
/** 종목 탐색 카드(긴 이름) → 차트 */
const openChart: Act = async (page) => {
  const from = onPc(page) ? page.getByTestId('watch-panel') : page.locator('[data-layout-body]');
  await from.getByRole('button', { name: /Berkshire/ }).first().click({ timeout: 8000 });
  await settle(page, 3000);
};
const chartTab = (t: string) => seq(openChart, press(t, 'tab'));
/** 호가 · 빠른 주문 — PC 는 차트 옆에 늘 있다 */
const chartSide = (t: string) => seq(openChart, phoneOnly(press(t, 'tab')));
const expandFirstJudge: Act = async (page) => {
  await page.locator(onPc(page) ? '[data-buy-judge-table] tbody tr' : '[data-card]').first().click({ timeout: 6000 });
  await settle(page, 900);
};
export const DIALOG = '[role="dialog"]';
const BJ_CLOCK = '2026-11-26T08:00:00.000Z';
export const ACC_CLOCK = '2026-11-26T05:00:00.000Z';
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
export const PAGES: Scene[] = [
  { name: '종목 탐색', hash: '#/home' },
  { name: '차트', hash: '#/home', act: openChart },
  { name: '차트 · 호가', hash: '#/home', act: chartSide('호가') },
  { name: '차트 · 빠른 주문', hash: '#/home', act: chartSide('빠른 주문') },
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
  { name: '계좌 상세 · 거래내역', hash: '#/portfolio/paper', fixed: ACC_CLOCK, act: seq(openAccount, press('거래내역', 'tab')) },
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
/** 관심 목록 관리 창 — 폴더를 고르고 찾기 칸을 연다(뒤 관심 판에도 같은 이름의 폴더 · [종목 추가] 가 있어 창 안에서 찾는다) */
const pickFolderAndAdd: Act = async (page) => {
  const dlg = page.getByRole('dialog', { name: '관심 종목 편집' });
  await dlg.getByRole('button', { name: /^미국 반도체/ }).first().click({ timeout: 15_000 });
  await dlg.getByRole('button', { name: '종목 추가', exact: true }).click({ timeout: 15_000 });
  await settle(page, 1200);
};
/** 관심 목록 관리 — 폴더 여럿(보통 길이 · 아주 긴 이름 · 빈 폴더) */
const WATCH_FOLDERS = (u: string): Reply =>
  u.startsWith('/api/user-data/watchlist')
    ? { json: { ...(API['/api/user-data/watchlist'] as object), folders: WATCH_FOLDER_SAMPLE } }
    : undefined;
export const WATCH_FOLDER_SAMPLE = [
  { id: 'default', name: '미분류', collapsed: false, symbols: ['AAPL', '005930', 'BRK.B'] },
  { id: 'w-semi', name: '미국 반도체', collapsed: false, symbols: ['NVDA', 'MRVL', 'GOOGL'] },
  { id: 'w-div', name: '배당', collapsed: false, symbols: ['BE'] },
  { id: 'w-long', name: '아주길게적은폴더이름은줄바꿈할자리가없어도창을밀지않아요', collapsed: false, symbols: [] },
];
/** 팝업 대표 — 폰에서 여는 것 */
export const POPUPS: Scene[] = [
  { name: '메뉴 서랍', hash: '#/portfolio', act: press('메뉴'), popup: DIALOG },
  { name: '관심 목록 판', hash: '#/portfolio', act: press('관심 목록'), popup: DIALOG },
  { name: '종목 찾기 창', hash: '#/portfolio', act: press(/종목 찾기/), popup: DIALOG },
  { name: '시황 펼침', hash: '#/portfolio', act: press('시황 펼치기'), popup: DIALOG },
  { name: '관심 목록 관리 창', hash: '#/portfolio', act: seq(phoneOnly(press('관심 목록')), press(/관심 목록 관리/)), popup: DIALOG },
  { name: '관심 목록 관리 창 · 종목 추가', hash: '#/portfolio', override: WATCH_FOLDERS, act: seq(phoneOnly(press('관심 목록')), press(/관심 목록 관리/), pickFolderAndAdd), popup: DIALOG },
  { name: '새 규칙 창', hash: '#/rules', act: press('새 규칙 만들기'), popup: DIALOG },
  { name: '규칙 조건 보기 창', hash: '#/rules', act: press('조건 보기'), popup: DIALOG },
  { name: '자동매매 처음 켜기 창', hash: '#/portfolio/paper', fixed: ACC_CLOCK, act: seq(press(/자동매매 처음 켜기/), press(/있는 계좌 고르기/)), popup: DIALOG },
  { name: '자동매매 설정 창', hash: '#/portfolio/paper', fixed: ACC_CLOCK, act: seq(openAccount, press('자동매매 설정')), popup: DIALOG },
  { name: '계좌 복사 창', hash: '#/portfolio/paper', fixed: ACC_CLOCK, act: seq(openAccount, press('계좌 복사')), popup: DIALOG },
  { name: '입금 창', hash: '#/portfolio/paper', fixed: ACC_CLOCK, act: seq(openAccount, press('입금')), popup: DIALOG },
  { name: '계좌 삭제 확인 창', hash: '#/portfolio/paper', fixed: ACC_CLOCK, act: seq(openAccount, press('삭제')), popup: DIALOG },
  { name: '매수 입력 확인 창', hash: '#/home', act: seq(chartSide('빠른 주문'), press(/^(시장가|지정가) 매수$/)), popup: DIALOG },
  { name: '차트 캡처 창', hash: '#/home', act: seq(chartTab('AI 분석'), press('분석 방식·프롬프트 수정 보기'), press(/상세 캡처/)), popup: DIALOG },
  { name: '목표 바꾸기 창', hash: '#/swing/list', fixed: BJ_CLOCK, act: seq(expandFirstJudge, press('조건 바꾸기')), popup: DIALOG },
  { name: '종목 추가 창', hash: '#/backtest', act: press('종목 추가'), popup: DIALOG },
  { name: '지도 보기 설정 창', hash: '#/heatmap', act: press(/^보기:/), popup: DIALOG },
  { name: '날짜 고르기', hash: '#/calendar', fixed: '2026-11-27T05:00:00.000Z', act: (page) => press(onPc(page) ? '2026년 11월' : /날짜 고르기$/)(page) },
];
