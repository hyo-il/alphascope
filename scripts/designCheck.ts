/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
/**
 * 디자인 숫자 측정 (`npm run design:check`) — 디자인 점검 세 겹의 둘째(docs/rules/design.md 「디자인 점검 세 겹」).
 *
 * 테스트 서버(기본 http://localhost:5180)의 **모든 화면 주소**(메뉴·탭 — `types/nav.ts` 의 NAV_GROUPS·PAGE_TABS 에서 읽는다) +
 * 주요 창(종목 추가 · 자동매매 설정 · 판단 기준 편집 · 날짜 고르기)을 **1280×1080 · 1440×900 · 1920×1080 · 2560×1440** 에서 열어 잰다:
 *   1. 같은 줄의 입력칸 · 드롭박스 · 버튼(단추 종류 `data-size` 가 있는 것) · 묶음 버튼 — 같은 종류끼리 높이 같음(종류마다 높이는 공통 9-1)
 *   2. 같은 묶음(창·구역)의 `FormRow` — 칸 오른쪽 끝 · 단위 열 왼쪽 끝 · 설명 시작점 차이 0px, 숫자 칸 폭 = 종류 변수, 이름 넘침 0
 *   3. 글자 넘침·잘림(overflow 가 숨김인데 scrollWidth > clientWidth) — 말줄임(truncate)은 「말줄임」 으로 따로 센다
 *   4. 요소 겹침(일반 흐름의 형제 요소 사각형이 2px 넘게 겹침)
 *   5. 목록(`data-list`) 줄 사이 간격 ≥ 4px
 *   6. 글자 크기 — 13px 미만 0, 기준표(13·14·16·18) 밖 0(로그인 앱 제목 22 · 인라인 style 로 크기를 정하는 종목 지도 칸 예외)
 *   7. 화면 내용이 화면 폭을 꽉 채움(가운데로 좁힌 넓은 상자 — 좌우 여백이 같고 max-width 가 걸린 것)
 *   8. 콘솔 오류 0
 *   9. 표 숫자 칸 벌어짐 — 숫자 칸 폭이 내용보다 64px 넘게 넓으면(남는 폭은 이름 칸이 가져가야 한다)
 *  10. 탭 줄 첫 탭 ↔ 같은 영역 내용 첫 요소의 왼쪽 끝
 *  11. 숫자 입력칸 — 스피너 없음 · 같은 묶음 FormRow 숫자 오른쪽 끝 0px
 *  12. 4자리 이상 숫자에 쉼표 없음(날짜·시각·버전·연도·종목 코드·「포트 N」 제외) · 13. 하이픈 음수 · 14. 같은 표 열의 소수 자릿수 다름
 *  15. 날짜 표기 — 오전/오후 시각 · 「YYYY. M. D.」 형식 0 (형식 2026-10-08 14:30)
 *  17. 화면 가로 넘침 — 문서 폭 > 화면 폭(폰 · 패드에서 화면이 옆으로 밀림 · v2.73.0)
 *  18. 누르는 칸 44 미만 · 19. 누르는 칸 겹침 — 손가락 화면(폰 · 패드 크기 · `pointer: coarse`)에서만(v2.74.0 · 테마 6절). 누르는 칸 = 요소 + 보이지 않는 바깥 칸(`touch-hit` 의 ::after) · 겹침은 스크롤 · 잘림 상자 안 보이는 부분끼리(v2.91.0)
 *  16. 차트 축 숫자 잘림 — 칸이 여럿인 차트의 오른쪽 축 글자가 칸 위아래 끝에 닿음 0(가격 칸 맨 아래 · 거래량 칸 맨 위 숫자가 경계에서 맞붙지 않게)
 *  `[data-measure-skip]` 안(업데이트 내역 같은 기록 글)은 12~14 를 재지 않는다 · 요소마다 뺀 항목은 `measure` 의 `EXEMPT` 한 곳(종목 지도 칸 — 3 말줄임 · 18)
 * 결과: 잰 크기마다 `<OUT>/report-<폭>.md`(머리에 잰 범위 · 화면별 표 · 장면마다 「예외로 뺀 수」 · 맨 아래 합 줄 — v2.94.2) · `<OUT>/result-<폭>.json` · `<OUT>/<폭>/<이름>.png`
 *   (v2.94.3 — 크기마다 따로 따로 돌려도 서로 덮어쓰지 않는다 · `writeReports`).
 * v2.92.1 — 1440 에서 기본 장면(화면 id — `scripts/lib/sceneList.ts` `planScenes`)을 찍으면 `<OUT>/scene-<화면 id>.png` + `<OUT>/장면목록.json`
 *   (AgentOffice 기획서 그림) · OUT 이 버전 폴더면 새 폴더에 없는 장면을 옛 버전 폴더에서 복사해 합친다(옛 폴더 지우기는 `npm run design:prune`).
 *
 * 쓰는 법(테스트 서버를 띄운 뒤):
 *   DB_PATH=<사본 DB> npm run design:check            — 사본 DB 에 점검용 로그인 세션을 만든다
 *   BASE=http://localhost:5180 OUT=../../docs/design-check/<버전> …   (기본 OUT = 관리 루트 docs/design-check/<changelog 맨 앞 버전>)
 * ⚠️ 실제 Windows 크롬은 재지 못한다(맥 크롬 — 스크롤바는 앱이 꾸며서 자리를 차지하는 같은 조건).
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Locator, type Page } from 'playwright';
import './lib/chromeLaunch'; // 크롬이 멈추면 끄고 다시 띄움
import { NAV_GROUPS, PAGE_TABS } from '../src/types/nav';
import { briefSample, daySample, daysSample, mismatchSample, outlookSample, statusSample } from './fixtures/marketBrief/screenSample';
import { CHANGELOG } from '../src/data/changelog';
import { sortDayRows } from '../src/utils/buyJudgeOrder';
import { SCENE_SIZE, mergeOlder, planScenes, recordScenes, versionKey } from './lib/sceneList';

const ROOT = path.resolve(import.meta.dirname, '..');
const BASE = process.env.BASE ?? 'http://localhost:5180';
const OUT = path.resolve(ROOT, process.env.OUT ?? `../../docs/design-check/${CHANGELOG[0].version}`);
/** 1280 이상 여러 크기를 쓴다(사용자). 1440×900 은 1080 보다 낮다(오른쪽 열 예비 스크롤). `SIZES=1920x1080,2560x1440` 로 일부만 */
/* 폰 · 패드 모양(v2.73.0)은 `SIZES=402x874`(폰) · `874x402`(폰 가로) · `1133x744`(패드 가로) · `744x1133`(패드 세로 = 폰 모양) — 1280 밑은 `isMobile` · `hasTouch` 로 연다(main 의 창 열기). */
const SIZES = (process.env.SIZES ?? '1280x1080,1440x900,1920x1080,2560x1440').split(',').map((x) => {
  const [w, h] = x.split('x').map(Number);
  return { w, h };
});

export interface Target {
  name: string;
  hash: string;
  /** 창을 여는 동작(주소로 간 뒤) */
  open?: (page: Page) => Promise<void>;
  /** 주소로 가기 전 — 응답 바꿔치기(`page.route`)로 「규칙 없음」 같은 상태를 DB 를 건드리지 않고 만든다 */
  before?: (page: Page) => Promise<void>;
  /** 잰 뒤 되돌리기 */
  after?: (page: Page) => Promise<void>;
}

/** 계좌 모아보기의 보기(서버 저장) — 목록 보기를 잰 뒤 카드로 되돌린다(사본 DB) */
async function setAccountsView(page: Page, view: 'card' | 'list') {
  await page.evaluate((v) => fetch('/api/paper/accounts-view', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ view: v }) }), view);
}

/** 종목 지도 시장 — 열 때마다 한국 시간으로 고르므로(localStorage 에 기억하지 않는다) 연 뒤에 직접 누른다 */
async function pickMarket(page: Page, market: 'us' | 'kr') {
  await page.getByRole('radiogroup', { name: '시장' }).getByRole('radio', { name: market === 'us' ? '미국' : '국내' }).click();
  await page.waitForTimeout(1500);
}

/** 화면 주소 — 메뉴(NAV_GROUPS)의 모든 page × 그 page 의 탭(PAGE_TABS) */
/**
 * v2.72.2 — 장면 뒤 정리: 「저장하지 않고 닫을까요?」 가 떠 있으면 [저장하지 않고 닫기], 창이 남아 있으면 Esc(최대 6번).
 * 측정(판정)과 상관없다 — 다음 장면의 주소 바꾸기가 확인 창에 막히지 않게.
 */
/**
 * 끄는 중 장면(v2.93.1 · `useDragReorder`) — 첫 줄 · 카드를 실제 마우스로 잡아 둘째 자리로 옮기고 **놓지 않는다**(빈 칸 · 떠 있는 사본이 찍힌다).
 * 줄이 둘 미만이면 아무것도 하지 않는다. 장면을 찍은 뒤 Esc 가 끌기를 그만둔다(순서 그대로).
 */
async function holdDrag(page: Page, selector: string) {
  const items = page.locator(selector);
  if ((await items.count()) < 2) return;
  const a = (await items.nth(0).boundingBox())!;
  const b = (await items.nth(1).boundingBox())!;
  await page.mouse.move(a.x + 40, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + 46, a.y + a.height / 2 + 6, { steps: 2 });
  // 빈 칸과 떠 있는 사본이 함께 보이게 놓을 자리 가운데보다 조금 아래(줄 높이의 0.4)에 멈춘다
  await page.mouse.move(b.x + 40, b.y + b.height * 0.9, { steps: 10 });
  await page.waitForTimeout(400);
}

export async function closeLeftovers(page: Page) {
  // 늦춘 저장(막는 로딩)이 끝날 때까지 — 막는 동안은 Esc · 주소 바꾸기가 듣지 않는다
  await page.waitForFunction(() => document.querySelector('[data-testid="blocking-loader"]') == null, null, { timeout: 10_000 }).catch(() => {});
  for (let i = 0; i < 6; i++) {
    const ask = page.getByRole('dialog', { name: '저장하지 않고 닫을까요?' });
    if ((await ask.count().catch(() => 0)) > 0) await ask.getByRole('button', { name: '저장하지 않고 닫기' }).click().catch(() => {});
    else if ((await page.getByRole('dialog').count().catch(() => 0)) > 0) await page.keyboard.press('Escape').catch(() => {});
    else return;
    await page.waitForTimeout(150);
  }
}

export function targets(): Target[] {
  const list: Target[] = [];
  for (const g of NAV_GROUPS) {
    for (const p of g.pages) {
      const tabs = (PAGE_TABS as unknown as Record<string, readonly { id: string; path: string }[]>)[p.id];
      // v2.92.1 — 기본 장면(화면 id 이름 · 처음 연 모양 — 탭이 있는 화면은 탭 없는 주소 = 첫 탭) · 기획서 그림 `장면목록.json`(scripts/lib/sceneList.ts)
      list.push({ name: p.id, hash: `#/${p.id}` });
      if (tabs?.length) for (const t of tabs) list.push({ name: `${p.id}-${t.path}`, hash: `#/${p.id}/${t.path}` });
    }
  }
  const click = (text: string | RegExp) => async (page: Page) => {
    await page.getByRole('button', { name: text }).first().click();
    await page.waitForTimeout(900);
  };
  /** 접힌 「고급 설정」 을 모두 펼친다(펼치면 안에 또 있을 수 있어 몇 번 돈다) — 접힌 폼 줄도 재기 위해 */
  const expandAdvanced = async (page: Page) => {
    for (let i = 0; i < 4; i++) {
      const closed = page.getByRole('button', { name: '고급 설정', expanded: false });
      const n = await closed.count();
      if (!n) break;
      for (let k = 0; k < n; k++) await closed.first().click().catch(() => {});
      await page.waitForTimeout(400);
    }
  };
  /** 계좌 상세로 — 앞 대상이 연 창은 닫고, 이미 상세(같은 주소라 화면이 남는다)면 그대로 */
  const openAccountDetail = async (page: Page) => {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    if (!(await page.getByRole('button', { name: /계좌 모아보기/ }).count())) {
      await page.getByText('현재 계좌').first().click();
    }
    await page.waitForTimeout(1500);
  };
  const openAccountSettings = async (page: Page) => {
    await page.getByText('현재 계좌').first().click();
    await page.waitForTimeout(1200);
    await click('자동매매 설정')(page);
  };
  /** v2.69.0 — 앱 툴팁을 연 채로 잰다(마우스를 대상 가운데에 · 0.5초 뒤 열림 + 여유 — v2.93.0) */
  const hoverTip = async (page: Page, target: Locator) => {
    await page.mouse.move(2, 2);
    await page.waitForTimeout(300);
    const b = await target.first().boundingBox().catch(() => null);
    if (b) await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForTimeout(800);
  };
  /** v2.73.0 — 폰 · 패드 앱 틀: 폰은 위쪽 막대 [메뉴] · 패드는 접힌 메뉴 [메뉴 펼치기] */
  const openMenu = async (page: Page) => {
    await page.waitForTimeout(800);
    // 1280 이상은 펼친 메뉴가 늘 보여 누를 단추가 없다(그 크기는 틀 그대로를 잰다)
    const phone = page.getByRole('button', { name: '메뉴', exact: true });
    const pad = page.getByRole('button', { name: '메뉴 펼치기', exact: true });
    if (await phone.count()) await phone.first().click();
    else if (await pad.count()) await pad.first().click();
    await page.waitForTimeout(500);
  };
  list.push(
    // v2.73.0 — 폰 · 패드 앱 틀(위쪽 막대 · 시황 띠 · 본문 상자) · 메뉴 서랍(패드는 덮개 메뉴) · 관심 목록 옆 판 · 시황 띠를 눌러 연 창. 1280 이상에서는 지금 모양 그대로를 잰다
    { name: '앱틀-기본', hash: '#/portfolio', open: async (page) => { await page.waitForTimeout(800); } },
    { name: '앱틀-서랍', hash: '#/portfolio', open: openMenu },
    { name: '앱틀-관심판', hash: '#/portfolio', open: async (page) => { await page.waitForTimeout(800); await page.getByRole('button', { name: '관심 목록', exact: true }).first().click().catch(() => {}); await page.waitForTimeout(600); } },
    { name: '앱틀-시황창', hash: '#/portfolio', open: async (page) => { await page.waitForTimeout(800); await page.getByRole('button', { name: '시황 펼치기', exact: true }).first().click().catch(() => {}); await page.waitForTimeout(600); } },
    // v2.74.0 — 폰 창(아래 판 — 짧은 확인 창 · 긴 매매 규칙 창) · 패드 창(같은 장면을 패드 크기에서) · 시황 띠 시계(띠를 끝까지 밀어도 그 자리) · 손가락으로 누른 [ⓘ]
    {
      name: '147-창-확인',
      hash: '#/rules',
      open: async (page: Page) => {
        await page.waitForTimeout(800);
        await page.evaluate(async (url) => {
          const m = await import(/* @vite-ignore */ url);
          m.modal.confirm({ title: '규칙을 지울까요?', message: '「점검용 규칙」 을 지웁니다. 이 규칙을 쓰는 계좌는 자동매매가 꺼집니다.', danger: true, confirmText: '삭제' });
        }, '/src/store/uiStore.ts');
        await page.waitForTimeout(600);
      },
    },
    { name: '147-창-긴규칙', hash: '#/rules', open: async (page) => { await page.waitForTimeout(1200); await page.getByRole('button', { name: '새 규칙 만들기' }).first().click().catch(() => {}); await page.waitForTimeout(900); } },
    {
      name: '147-시황띠시계-끝까지',
      hash: '#/portfolio',
      open: async (page: Page) => {
        await page.waitForTimeout(800);
        await page.evaluate(() => {
          const b = document.querySelector<HTMLElement>('[data-testid="market-strip"] button[aria-label="시황 펼치기"]');
          if (b) b.scrollLeft = b.scrollWidth;
        });
        await page.waitForTimeout(300);
      },
    },
    {
      name: '147-툴팁-누르기',
      hash: '#/calendar',
      open: async (page: Page) => {
        await page.waitForTimeout(800);
        const target = page.getByRole('button', { name: '데이터 출처', exact: true }).first();
        // 손가락 화면(폰 · 패드 크기)은 누르기 · 1280 이상은 마우스 올림(같은 상자)
        if (await page.evaluate(() => matchMedia('(pointer: coarse)').matches)) await target.tap().catch(() => {});
        else await hoverTip(page, target);
        await page.waitForTimeout(500);
      },
    },
    // v2.69.0 — [ⓘ] 설명이 열린 장면(증시 일정 「데이터 출처」 — 앱 툴팁과 같은 상자)
    { name: 'tooltip-정보-증시일정', hash: '#/calendar', open: async (page) => { await page.waitForTimeout(800); await hoverTip(page, page.getByRole('button', { name: '데이터 출처', exact: true })); } },
    // v2.69.1 — 앱 전체 툴팁(129차 묶음 A · B · C 대표 자리)이 열린 장면
    { name: 'tooltip-A-메뉴접기', hash: '#/rules', open: async (page) => { await page.waitForTimeout(800); await hoverTip(page, page.getByRole('button', { name: '메뉴 접기', exact: true })); } },
    {
      // 실제 순위(토스 시세 조회만) — 가짜 순위의 없는 종목은 줄 미리보기가 봉을 못 받아 콘솔 오류
      name: 'tooltip-B-실시간순위-관심별',
      hash: '#/ranking',
      open: async (page: Page) => { await page.waitForTimeout(1500); await hoverTip(page, page.getByRole('button', { name: /관심 목록에 추가$/ })); },
    },
    { name: 'dialog-자동매매설정-고급', hash: '#/portfolio/paper', open: async (page) => { await openAccountSettings(page); await expandAdvanced(page); } },
    { name: 'backtest-고급', hash: '#/backtest', open: expandAdvanced },
    // 계좌 상세 윗줄의 [입금] · [출금] 창(v2.52.0) — 금액을 넣은 모양으로 잰다. 출금은 출금할 수 있는 돈보다 많이 넣어 막힌 모양
    ...(['입금', '출금'] as const).map((label) => ({
      name: `dialog-${label}`,
      hash: '#/portfolio/paper',
      open: async (page: Page) => {
        await openAccountDetail(page);
        await click(label)(page);
        await page.getByRole('textbox', { name: `${label}할 금액` }).fill(label === '입금' ? '1000000' : '999999999999');
        await page.waitForTimeout(300);
      },
    })),
    // 계좌 상세 「거래내역」 탭 — 입출금 줄이 체결과 섞인다(사본 DB 에 입출금이 있으면)
    { name: 'account-거래내역', hash: '#/portfolio/paper', open: async (page) => { await openAccountDetail(page); await page.getByRole('tab', { name: '거래내역', exact: true }).click(); } },
    // 오른쪽 패널 계좌 탭 — 맨 아래 고정 「총 평가 · 총 손익」(v2.52.0)
    // 끝나면 관심 탭으로 되돌린다 — 계좌 탭이 남으면 다음 대상의 「계좌」 고르기 상자가 둘로 잡힌다
    { name: 'panel-계좌탭', hash: '#/chart', open: async (page) => { await page.getByTestId('watch-panel').getByRole('tab', { name: '계좌', exact: true }).click(); await page.waitForTimeout(1500); }, after: async (page) => { await page.getByTestId('watch-panel').getByRole('tab', { name: '관심', exact: true }).click().catch(() => undefined); } },
    // v2.69.3 — 오른쪽 패널 최근 탭(톱니 자리를 비워 탭 줄이 관심 탭과 같은 x) · 끝나면 관심 탭으로
    { name: 'panel-최근탭', hash: '#/chart', open: async (page) => { await page.getByTestId('watch-panel').getByRole('tab', { name: '최근', exact: true }).click(); await page.waitForTimeout(800); }, after: async (page) => { await page.getByTestId('watch-panel').getByRole('tab', { name: '관심', exact: true }).click().catch(() => undefined); } },
    { name: 'form-새계좌', hash: '#/portfolio/paper', open: click(/새 계좌/) },
    // 차트 아래 「AI 분석」 탭(간단 · 전체 모드), 검증 기록(AI 검증 계좌 하나 · 빈 화면 · AI 분석 성적표), 퀀트 메뉴 접힘
    ...(['간단', '전체'] as const).map((mode) => ({
      name: `chart-아래AI탭-${mode}`,
      hash: '#/home',
      open: async (page: Page) => {
        await page.locator('header input').first().fill('AAPL');
        await page.keyboard.press('Enter');
        await page.waitForTimeout(3000);
        await page.getByRole('tab', { name: 'AI 분석', exact: true }).first().click();
        await page.waitForTimeout(1500);
        if (mode === '전체') await click('분석 방식·프롬프트 수정 보기')(page);
      },
    })),
    {
      name: 'records-aicheck-계좌하나',
      hash: '#/records/aicheck',
      open: async (page) => {
        await page.waitForTimeout(1200);
        const sel = page.getByRole('combobox', { name: '계좌', exact: true }); // 오른쪽 계좌 탭의 「모의투자 계좌 선택」 과 갈리게
        // 기록이 있는 계좌(점검 DB 에 심은 「AI 검증 비교 A」)가 있으면 그것, 없으면 첫 계좌
        const named = sel.locator('option', { hasText: 'AI 검증 비교' });
        const v = await ((await named.count()) ? named.first() : sel.locator('option').nth(1)).getAttribute('value');
        if (v) await sel.selectOption(v);
        await page.waitForTimeout(1500);
      },
    },
    {
      name: 'records-빈화면',
      hash: '#/records/target',
      before: async (page) => {
        await page.route('**/api/target-analysis?**', (r) =>
          r.fulfill({ json: { records: [], stats: { scored: 0, aiHit: 0, baseHit: 0, aiRate: null, baseRate: null, weak: true, rawScored: 0 }, progress: { running: false, total: 0, done: 0, results: [] } } }));
        await page.route('**/api/ai-check/records**', (r) =>
          r.fulfill({ json: { rows: [], total: 0, stats: { blocked: { n: { 5: 0, 10: 0, 20: 0 }, avg: { 5: null, 10: null, 20: null } }, passed: { n: { 5: 0, 10: 0, 20: 0 }, avg: { 5: null, 10: null, 20: null } }, unavailable: 0 } } }));
      },
      after: async (page) => {
        await page.unroute('**/api/target-analysis?**');
        await page.unroute('**/api/ai-check/records**');
      },
      open: async (page) => {
        await page.waitForTimeout(1500);
        await page.getByRole('tab', { name: 'AI 검증' }).click();
        await page.waitForTimeout(1500);
      },
    },
    // v2.68.3 — 탭 줄 아래 가림 띠(공용 ScrollTopShade): 매수 판단 · 검증 기록을 스크롤해 첫 칸 아래 끝이 위 끝 3px 아래에 오게(내용이 짧으면 끝에 빈 칸을 붙여 스크롤이 생기게)
    ...(['#/swing/list', '#/records/analysis'] as const).map((hash) => ({
      name: `${hash.split('/')[1]}-스크롤탭줄`,
      hash,
      open: async (page: Page) => {
        await page.waitForTimeout(2500);
        await page.evaluate(() => {
          const sc = document.querySelector('[data-page-scroll]') as HTMLElement | null;
          if (!sc) return;
          const pad = document.createElement('div');
          pad.style.height = '1500px';
          sc.appendChild(pad);
          // 첫 칸 — 탭 내용을 감싼 상자(검증 기록)면 그 안의 첫 칸
          const wrap = sc.children[1] as HTMLElement | undefined;
          const first = wrap && wrap.getBoundingClientRect().height > 300 ? ((wrap.firstElementChild as HTMLElement | null) ?? wrap) : wrap;
          if (first) sc.scrollTop = first.getBoundingClientRect().bottom - sc.getBoundingClientRect().top - 3;
        }).catch(() => {});
        await page.waitForTimeout(200);
      },
    })),
    { name: 'records-analysis-성적표', hash: '#/records/analysis', open: async (page) => { await page.waitForTimeout(1200); await page.getByRole('radio', { name: '성적표' }).click().catch(() => page.getByRole('button', { name: '성적표' }).click()); await page.waitForTimeout(1500); } },
    { name: 'nav-퀀트접힘', hash: '#/rules', open: click(/^퀀트/) },
    // 접힌 메뉴 플라이아웃(소메뉴 넷인 퀀트)
    {
      name: 'nav-접힌메뉴-퀀트',
      hash: '#/rules',
      open: async (page: Page) => {
        await page.getByRole('button', { name: '메뉴 접기' }).click();
        await page.waitForTimeout(400);
        await page.getByRole('navigation').getByRole('button', { name: '퀀트', exact: true }).hover();
        await page.waitForTimeout(400);
      },
    },
    // 계좌 모아보기 목록 보기(서버 저장 값을 목록으로 바꿔 두고 재고, 끝나면 카드로 되돌린다) · 목록에서 끄는 중(첫 줄을 둘째 줄 자리로 — 놓지 않는다 · 실제 마우스)
    ...(['account-목록', 'account-목록-끄는중'] as const).map((name) => ({
      name,
      hash: '#/portfolio/paper',
      before: (page: Page) => setAccountsView(page, 'list'),
      after: (page: Page) => setAccountsView(page, 'card'),
      open: async (page: Page) => {
        // 폰은 목록 보기도 카드(v2.88.0 — 끌기 없음 · ↑↓ 만)
        // 계좌가 하나면 끌 수 있는 줄이 없다(줄 자체는 role=button)
        await page.waitForSelector('tr[data-reorder-item], tr[role="button"], [data-card-list] [data-card]', { timeout: 8000 });
        if (name !== 'account-목록-끄는중') return;
        await holdDrag(page, 'tr[data-reorder-item]');
      },
    })),
    // 계좌 모아보기 카드 끄는 중(첫 카드를 둘째 카드 자리로 끄는 순간 — 놓지 않는다 · 실제 마우스)
    {
      name: 'account-순서-끄는중',
      hash: '#/portfolio/paper',
      // 앞 대상이 목록 보기를 쟀어도 카드로 다시 그린다(홈을 거쳐 보기를 새로 받는다)
      before: (page: Page) => setAccountsView(page, 'card'),
      open: async (page: Page) => {
        await page.waitForSelector('article[data-reorder-item]', { timeout: 8000 });
        await holdDrag(page, 'article[data-reorder-item]');
      },
    },
    // 매수 판단 [실행] 중(서버 응답을 늦춘다) · 완료 알림
    {
      name: 'swing-실행중',
      hash: '#/swing/list',
      before: async (page: Page) => {
        await page.route('**/api/buy-judge/recalc', async (r) => {
          await new Promise((res) => setTimeout(res, 8000));
          await r.continue().catch(() => undefined);
        });
      },
      after: (page: Page) => page.unroute('**/api/buy-judge/recalc'),
      open: async (page: Page) => {
        await page.waitForSelector('table', { timeout: 30000 });
        await page.getByRole('button', { name: '실행', exact: true }).click();
        await page.waitForTimeout(700);
      },
    },
    // v2.72.2 — 저장하지 않고 나갈 때 묻기(규칙 창 Esc)
    {
      name: 'leave-규칙창-묻기',
      hash: '#/rules',
      open: async (page: Page) => {
        await page.getByRole('button', { name: '새 규칙 만들기' }).first().click();
        await page.getByRole('dialog', { name: '새 규칙 만들기' }).getByRole('textbox').first().fill('점검 규칙');
        await page.keyboard.press('Escape');
        await page.waitForTimeout(500);
      },
    },
    {
      name: 'swing-실행완료',
      hash: '#/swing/list',
      open: async (page: Page) => {
        await page.waitForSelector('table', { timeout: 30000 });
        // 앞 대상(실행 중)의 늦춘 요청이 끝나고 남긴 알림을 지운다 — 같은 창을 이어 쓰므로 알림이 두 개로 찍혔다
        await page.waitForFunction(() => !document.querySelector('[aria-busy=true]'), undefined, { timeout: 20000 });
        await page.waitForTimeout(300);
        for (const b of await page.getByRole('button', { name: '닫기' }).all()) await b.click().catch(() => undefined);
        await page.getByRole('button', { name: '실행', exact: true }).click();
        await page.getByText('실행이 완료됐습니다').first().waitFor({ timeout: 30000 });
        await page.waitForTimeout(300);
      },
    },
    // 백테스트 히스토리 날짜별 목록(펼침). 기록은 바꿔치기(규칙은 지금 목록의 첫 규칙)
    {
      name: 'backtest-히스토리-날짜펼침',
      hash: '#/backtest',
      before: async (page: Page) => {
        const rules = (await page.evaluate(async () => (await (await fetch('/api/rules')).json()) as { rules: { id: number; name: string; buy: unknown; sell: unknown; reentryWaitDays: number }[] })).rules;
        const r0 = rules[0];
        // 규칙 목록 한 줄 = 규칙 본문 + id·이름 — 기록에는 본문만(buy · sell · reentryWaitDays)
        const body = r0 ? { buy: r0.buy, sell: r0.sell, reentryWaitDays: r0.reentryWaitDays } : undefined;
        const item = (id: number, createdAt: string, symbols: string[], years: number, n: number) => ({
          id, createdAt, server: 'mac',
          summary: {
            kind: 'custom', createdAt, symbols: symbols.length, requested: symbols.length, years,
            input: { symbols, years, conditions: Array.from({ length: n }, (_, k) => ({ label: 'ABC'[k], ruleId: r0?.id ?? 1, ruleName: r0?.name ?? '기본 규칙', rule: body })) },
            inputKey: `k${id}`, rule: 3.21 * (id % 3) - 2, hold: 12.5,
          },
        });
        const reports = [
          item(9003, '2026-10-16T02:10:00Z', ['AAPL', 'NVDA', 'MSFT', 'AMZN', 'GOOGL', 'META', 'TSLA', 'LLY', 'JPM', 'XOM'], 3, 2),
          item(9002, '2026-10-16T01:05:00Z', ['005930', '000660'], 1, 1),
          item(9001, '2026-10-14T06:30:00Z', ['AAPL', 'NVDA'], 2, 1),
        ];
        // (목록 바꿔치기보다 먼저) 화면은 맨 위 기록의 상세를 연다 — 사본 DB 의 실제 기록 하나를 빌려 id 만 바꿔 준다.
        // 사본 DB 에 기록이 없으면 폰 퀀트 시험이 기록한 상세(가짜 응답)를 준다(v2.92.3 — 404 콘솔 오류 없앰 · 사본 DB 에 기록을 만들지 않는다)
        const api = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/fixtures/mobileQuant/api.json'), 'utf8')) as Record<string, Record<string, unknown>>;
        const fallback = api['/api/backtest/reports/1'];
        const real = await page.evaluate(async () => {
          const list = (await (await fetch('/api/backtest/reports')).json()) as { reports: { id: number }[] };
          const id = list.reports[0]?.id;
          if (id == null) return null;
          const res = await fetch(`/api/backtest/reports/${id}`);
          return res.ok ? await res.json() : null;
        });
        await page.route('**/api/backtest/reports', (r) => r.fulfill({ json: { reports } }));
        await page.route('**/api/backtest/reports/*', (r) => {
          const id = Number(r.request().url().split('/').pop());
          return r.fulfill({ json: { ...(real ?? fallback), id } });
        });
      },
      after: async (page: Page) => {
        await page.unroute('**/api/backtest/reports');
        await page.unroute('**/api/backtest/reports/*');
      },
      open: async (page: Page) => {
        await page.waitForTimeout(800);
        await page.getByRole('button', { name: /2026-10-16/ }).first().click();
        await page.waitForTimeout(500);
      },
    },
    // 종목 지도(시장 상위 미국 100 · 내 관심 국내), 「N초 전 갱신」(장이 닫힌 시각에도 보이게 응답의 marketOpen 만 바꿔치기 — DB 는 그대로),
    // 처음 켜기 안내 종목 단계, 지정 종목 설정 창의 [종목 추가]
    ...(
      [
        ['heatmap-시장상위-미국100', { view: 'market', market: 'us', top: 100 }],
        ['heatmap-관심-국내', { view: 'watch', market: 'kr', top: 50 }],
      ] as const
    ).map(([name, { market, ...v }]) => ({
      name,
      hash: '#/heatmap',
      before: async (page: Page) => {
        await page.evaluate((v) => localStorage.setItem('alphascope.heatmapView', JSON.stringify({ ...v, period: '1d', off: { market: [], watch: [] }, watchSize: 'cap' })), v);
      },
      open: (page: Page) => pickMarket(page, market),
    })),
    // 오늘 시황 — 채워진 브리핑(오전판 · 오후판) · AI 없음(데이터만) · 진행 중(가짜 응답 — DB · Gemini 그대로)
    ...(
      [
        ['오전판', 'morning', true, {}],
        ['오후판', 'afternoon', true, {}],
        ['AI없음', 'morning', false, { gemini: false }],
        ['진행중', 'afternoon', true, { running: true }],
      ] as const
    ).map(([label, edition, withAi, st]) => ({
      name: `market-brief-${label}`,
      hash: '#/market-brief',
      before: async (page: Page) => {
        const brief = briefSample(edition, withAi);
        await page.route('**/api/market-brief/status', (r) => r.fulfill({ json: statusSample(st) }).catch(() => {}));
        await page.route('**/api/market-brief/days', (r) => r.fulfill({ json: daysSample }).catch(() => {}));
        await page.route(/\/api\/market-brief\?/, (r) => r.fulfill({ json: daySample(brief) }).catch(() => {}));
      },
      open: async (page: Page) => {
        // 수집 상태를 펼쳐 함께 잰다
        await page.getByRole('button', { name: '수집 상태 보기' }).click().catch(() => {});
      },
      after: async (page: Page) => {
        await page.unroute('**/api/market-brief/status');
        await page.unroute('**/api/market-brief/days');
        await page.unroute(/\/api\/market-brief\?/);
      },
    })),
    // 오늘 시황 — 지난 날 브리핑(「오늘 예상 방향」 채점됨 · 맞음/틀림 · 실제 등락률, v2.60.0)
    {
      name: 'market-brief-지난날채점',
      hash: '#/market-brief',
      before: async (page: Page) => {
        const past = briefSample('morning', true, 11);
        await page.route('**/api/market-brief/status', (r) => r.fulfill({ json: statusSample() }).catch(() => {}));
        await page.route('**/api/market-brief/days', (r) => r.fulfill({ json: daysSample }).catch(() => {}));
        await page.route(/\/api\/market-brief\?/, (r) => r.fulfill({ json: daySample(past, outlookSample('morning', 'past')) }).catch(() => {}));
      },
      after: async (page: Page) => {
        await page.unroute('**/api/market-brief/status');
        await page.unroute('**/api/market-brief/days');
        await page.unroute(/\/api\/market-brief\?/);
      },
    },
    // 오늘 시황 — 문장 ↔ 숫자 어긋남 「숫자와 다름」 · 대표 종목 링크 · 검사 줄(v2.59.6)
    {
      name: 'market-brief-숫자와다름',
      hash: '#/market-brief',
      before: async (page: Page) => {
        await page.route('**/api/market-brief/status', (r) => r.fulfill({ json: statusSample() }).catch(() => {}));
        await page.route('**/api/market-brief/days', (r) => r.fulfill({ json: daysSample }).catch(() => {}));
        await page.route(/\/api\/market-brief\?/, (r) => r.fulfill({ json: daySample(mismatchSample()) }).catch(() => {}));
      },
      open: async (page: Page) => {
        await page.getByRole('button', { name: '수집 상태 보기' }).click().catch(() => {});
      },
      after: async (page: Page) => {
        await page.unroute('**/api/market-brief/status');
        await page.unroute('**/api/market-brief/days');
        await page.unroute(/\/api\/market-brief\?/);
      },
    },
    // 기준가를 확인하지 못한 종목은 등락률이 null → 「—」(지도 칸 · 관심 패널). 응답의 절반을 null 로 바꿔치기 — DB 는 그대로
    {
      name: 'heatmap-등락률없음',
      hash: '#/heatmap',
      before: async (page) => {
        await page.evaluate(() => localStorage.setItem('alphascope.heatmapView', JSON.stringify({ view: 'watch', top: 50, period: '1d', off: { market: [], watch: [] }, watchSize: 'cap' })));
        // 다음 대상으로 넘어가며 unroute 하는 사이 도착한 응답은 이미 처리된 것으로 나온다 — 그 경우는 넘어간다(점검이 통째로 멈추지 않게)
        await page.route('**/api/heatmap**', async (r) => {
          try {
            const res = await r.fetch();
            const body = (await res.json()) as { cells: { changeRate: number | null }[] };
            body.cells.forEach((c, i) => i % 2 === 0 && (c.changeRate = null));
            await r.fulfill({ response: res, json: body });
          } catch {
            /* 이미 처리됨 · 페이지 닫힘 */
          }
        });
        await page.route('**/api/quotes**', async (r) => {
          try {
            const res = await r.fetch();
            const body = (await res.json()) as { quotes: { changeRate: number | null }[] };
            body.quotes?.forEach((q, i) => i % 2 === 0 && (q.changeRate = null));
            await r.fulfill({ response: res, json: body });
          } catch {
            /* 이미 처리됨 · 페이지 닫힘 */
          }
        });
      },
      after: async (page) => {
        await page.unroute('**/api/heatmap**');
        await page.unroute('**/api/quotes**');
      },
      open: async (page) => { await pickMarket(page, 'kr'); await page.waitForTimeout(2500); },
    },
    {
      name: 'heatmap-장중-N초전갱신',
      hash: '#/heatmap',
      before: async (page) => {
        await page.evaluate(() => localStorage.setItem('alphascope.heatmapView', JSON.stringify({ view: 'market', top: 50, period: '1d', off: { market: [], watch: [] }, watchSize: 'cap' })));
        await page.route('**/api/heatmap**', async (r) => {
          const res = await r.fetch();
          const body = (await res.json()) as Record<string, unknown>;
          await r.fulfill({ response: res, json: { ...body, marketOpen: true } });
        });
      },
      after: (page) => page.unroute('**/api/heatmap**'),
      open: async (page) => { await pickMarket(page, 'us'); await page.waitForTimeout(3000); },
    },
    {
      name: 'dialog-처음켜기-종목단계',
      hash: '#/portfolio/paper',
      open: async (page) => {
        await page.getByRole('button', { name: /계좌 모아보기/ }).first().click().catch(() => {});
        await page.waitForTimeout(1000);
        await click(/자동매매 처음 켜기/)(page);
        await click('있는 계좌 고르기')(page);
        await click(/^다음$/)(page);
        await click(/^다음$/)(page);
      },
    },
    // v2.88.0 — 처음 켜기 4단계(확인 · 고정 경고 두 글 — 폰 · 패드는 한 상자). 사본 DB 의 첫 규칙을 고른다(켜기는 누르지 않음)
    {
      name: 'dialog-처음켜기-4확인',
      hash: '#/portfolio/paper',
      open: async (page) => {
        await page.getByRole('button', { name: /계좌 모아보기/ }).first().click().catch(() => {});
        await page.waitForTimeout(1000);
        await click(/자동매매 처음 켜기/)(page);
        await click('있는 계좌 고르기')(page);
        await click(/^다음$/)(page);
        await page.getByRole('dialog').locator('select').first().selectOption({ index: 1 });
        await page.waitForTimeout(300);
        await click(/^다음$/)(page);
        await click(/^다음$/)(page);
      },
    },
    {
      name: 'dialog-지정종목-설정',
      hash: '#/records/analysis',
      // 종목이 있으면 접힌 한 줄로 연다(응답의 종목만 바꿔치기)
      before: async (page) => {
        await page.route('**/api/gemini/scheduled', async (r) => {
          if (r.request().method() !== 'GET') return r.continue();
          const res = await r.fetch();
          const body = (await res.json()) as Record<string, unknown>;
          await r.fulfill({ response: res, json: { ...body, symbols: ['AAPL', 'NVDA', 'MSFT', '005930', 'LLY', 'XOM'] } });
        });
      },
      after: (page) => page.unroute('**/api/gemini/scheduled'),
      open: async (page) => {
        await page.getByText('내가 지정한 종목').first().locator('xpath=..').getByRole('button', { name: '설정', exact: true }).first().click();
        await page.waitForTimeout(800);
      },
    },
    // 계좌 「지금 조건」 펼침(「다음 판단」 시장별 개장 시각 — 서버가 휴장일까지 보고 계산)
    {
      name: 'account-지금조건-다음판단',
      hash: '#/portfolio/paper',
      open: async (page) => {
        await page.getByText('현재 계좌').first().click();
        await page.waitForTimeout(1200);
        await click('조건 상세 보기')(page);
      },
    },
    { name: 'dialog-종목추가', hash: '#/backtest', open: click('종목 추가') },
    // v2.67.2 — 공용 SymbolSearch 를 쓰는 다른 자리(「종목 추가」 버튼 그대로)
    {
      name: 'search-관심목록관리',
      hash: '#/chart',
      open: async (page) => {
        const manage = page.getByRole('button', { name: '관심 목록 관리 (폴더·순서)' });
        // 폰 · 패드는 관심 목록 판을 먼저 연다(v2.95.0)
        if (!(await manage.first().isVisible())) await page.getByRole('button', { name: '관심 목록', exact: true }).first().click();
        await manage.click();
        await page.getByRole('dialog').last().getByRole('button', { name: '종목 추가', exact: true }).click();
        await page.waitForTimeout(500);
      },
    },
    {
      name: 'search-비교',
      hash: '#/compare',
      open: async (page) => {
        await page.reload(); // 앞 장면(관심 목록 관리)의 창이 열려 있으면 버튼을 가린다
        await page.waitForTimeout(1200);
        const storeUrl = '/src/store/appStore.ts';
        await page.evaluate(async (url) => {
          const m = (await import(/* @vite-ignore */ url)) as { useAppStore: { getState: () => { clearCompareSymbols: () => void } } };
          m.useAppStore.getState().clearCompareSymbols();
        }, storeUrl);
        await page.waitForTimeout(300);
        await click('종목 검색')(page);
      },
    },
    {
      name: 'search-종목추가창',
      hash: '#/backtest',
      open: async (page) => {
        await click('종목 추가')(page);
        await page.getByRole('tab', { name: '새 종목 검색' }).click();
        await page.waitForTimeout(400);
      },
    },
    {
      name: 'dialog-자동매매설정',
      hash: '#/portfolio/paper',
      open: async (page) => {
        await page.getByText('현재 계좌').first().click();
        await page.waitForTimeout(1200);
        await click('자동매매 설정')(page);
      },
    },
    // 매매 규칙 — 보기(잠김) · 수정 + 고급 설정 펼침 · 새 규칙(빈 규칙)
    { name: 'dialog-매매규칙-보기', hash: '#/rules', open: click('조건 보기') },
    {
      name: 'dialog-매매규칙-수정-고급',
      hash: '#/rules',
      open: async (page) => {
        await click('조건 보기')(page);
        await click(/^수정$/)(page);
        await expandAdvanced(page);
      },
    },
    { name: 'dialog-매매규칙-새규칙', hash: '#/rules', open: click('새 규칙 만들기') },
    // 자동매매 설정 「규칙 없음」 · 「손절 끔 경고」(규칙 목록 응답을 바꿔치기 — DB 는 건드리지 않는다), 처음 켜기 2단계,
    // 백테스트 방법 3개 + 종목 표 12줄(이 기기 초안) · 규칙 없음 · [계좌에 적용] 확인 창
    {
      name: 'dialog-자동매매설정-규칙없음',
      hash: '#/portfolio/paper',
      before: async (page) => { await page.route('**/api/rules', (r) => r.fulfill({ json: { rules: [] } })); },
      after: (page) => page.unroute('**/api/rules'),
      open: openAccountSettings,
    },
    {
      name: 'dialog-자동매매설정-손절끔경고',
      hash: '#/portfolio/paper',
      before: async (page) => {
        await page.route('**/api/rules', async (r) => {
          const res = await r.fetch();
          const body = (await res.json()) as { rules: { sell: { stopLoss: { on: boolean } } }[] };
          for (const x of body.rules) x.sell.stopLoss.on = false;
          await r.fulfill({ response: res, json: body });
        });
      },
      after: (page) => page.unroute('**/api/rules'),
      open: openAccountSettings,
    },
    // v2.91.0 — 처음 켜기 1단계(새 계좌 만들기 폼) · 주 단추는 단추 줄 [다음] 하나(폼 [만들기] 는 보조 · 테마 3-5)
    {
      name: 'dialog-처음켜기-1단계',
      hash: '#/portfolio/paper',
      open: async (page) => {
        await page.getByRole('button', { name: /계좌 모아보기/ }).first().click().catch(() => {});
        await page.waitForTimeout(1000);
        await click(/자동매매 처음 켜기/)(page);
      },
    },
    {
      name: 'dialog-처음켜기-2단계',
      hash: '#/portfolio/paper',
      open: async (page) => {
        await page.getByRole('button', { name: /계좌 모아보기/ }).first().click().catch(() => {});
        await page.waitForTimeout(1000);
        await click(/자동매매 처음 켜기/)(page);
        await click('있는 계좌 고르기')(page);
        await click(/^다음$/)(page);
      },
    },
    {
      name: 'backtest-방법3개-종목표',
      hash: '#/backtest',
      before: async (page) => {
        await page.evaluate(async () => {
          const rules = (await (await fetch('/api/rules')).json()) as { rules: { id: number }[] };
          const id = rules.rules[0]?.id ?? null;
          const uni = (await (await fetch('/api/backtest/universe')).json()) as { sectors: { symbols: { symbol: string }[] }[] };
          const symbols = uni.sectors.flatMap((g) => g.symbols.map((x) => x.symbol)).slice(0, 12);
          localStorage.setItem('alphascope.backtestDraft', JSON.stringify({ symbols, added: [], years: 1, conditions: [{ ruleId: id }, { ruleId: id }, { ruleId: id }] }));
        });
      },
      after: (page) => page.evaluate(() => localStorage.removeItem('alphascope.backtestDraft')),
      // ① 종목은 접힌 채로 연다 → 표를 재려면 펼친다
      open: click('펼치기'),
    },
    // 트레일링 기준 차이 안내(백테스트 안내 · 결과 위 한 줄) · 계좌 「지금 조건」 · 「최근 판단」 총점 순위 문장.
    // 응답을 받아 고쳐 보낸다: 규칙의 트레일링을 켜고, 최근 판단에 총점 순위 줄을 넣는다(엔진이 만드는 문장 그대로)
    { name: 'backtest-안내-트레일링', hash: '#/backtest', open: click('백테스트는 무엇인가요?') },
    {
      name: 'backtest-결과-트레일링',
      hash: '#/backtest',
      before: async (page: Page) => {
        await page.route('**/api/backtest/reports/*', async (r) => {
          if (r.request().method() !== 'GET') return r.continue();
          const res = await r.fetch();
          const body = await res.json();
          const walk = (o: unknown): void => {
            if (!o || typeof o !== 'object') return;
            for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
              if (k === 'sell' && v && typeof v === 'object' && 'trailing' in v) (v as { trailing: { on: boolean } }).trailing.on = true;
              else walk(v);
            }
          };
          walk(body);
          await r.fulfill({ response: res, json: body });
        });
      },
      after: (page: Page) => page.unroute('**/api/backtest/reports/*'),
      open: async (page: Page) => {
        await page.reload();
        await page.waitForTimeout(2500);
        await page.getByText('트레일링은 계좌는 실시간 최고가', { exact: false }).last().scrollIntoViewIfNeeded();
        await page.waitForTimeout(300);
      },
    },
    // v2.92.1 — DesignMate 확인 장면(테마 9-3 P6 · P7 · 1440 · 사용자 결정 2026-12-07). 값은 모두 가짜 응답(`page.route`) — 사본 DB 에 만들지 않는다
    // P6: 계좌 모아보기 카드 3칸 격자 — 계좌 4개(한 줄 3장 + 다음 줄 1장) · 자동매매 가동 · 멈춤 · 꺼짐 · 대기 섞음 · 카드 보기 · 상세 안 연 처음 모양
    {
      name: 'p6-계좌모아보기-격자',
      hash: '#/portfolio/paper',
      before: async (page: Page) => {
        // 첫 계좌는 사본 DB 의 실제 계좌 id 를 빌린다(고른 계좌의 상세 · 거래 조회가 없는 id 로 가지 않게) · 규칙도 실제 첫 규칙 id
        const real = await page.evaluate(async () => {
          const a = (await (await fetch('/api/paper/accounts')).json()) as { accounts: { id: number; createdAt: string }[] };
          const r = (await (await fetch('/api/rules')).json()) as { rules: { id: number }[] };
          return { id: a.accounts[0]?.id ?? 1, createdAt: a.accounts[0]?.createdAt ?? '2026-10-01T00:00:00.000Z', ruleId: r.rules[0]?.id ?? null };
        });
        const rows = [
          { name: '스윙 기본', cash: 3_412_500, stock: 6_870_300, init: 10_000_000, positions: 4, auto: 'running' },
          { name: '추세 따라가기', cash: 8_105_000, stock: 1_540_200, init: 10_000_000, positions: 1, auto: 'blocked' },
          { name: '눌림 매수 비교', cash: 5_000_000, stock: 0, init: 5_000_000, positions: 0, auto: 'off' },
          { name: '국내 대형주', cash: 2_250_800, stock: 2_916_400, init: 5_000_000, positions: 3, auto: 'waiting' },
        ] as const;
        const ids = rows.map((_, i) => (i === 0 ? real.id : real.id + 9000 + i));
        const accounts = rows.map((x, i) => ({
          id: ids[i], name: x.name, initialBalance: x.init, currentCash: x.cash, currency: 'KRW', commissionRate: 0.00015, slippageRate: 0.0005, createdAt: real.createdAt, isActive: true,
        }));
        const items = accounts.map((account, i) => {
          const total = rows[i].cash + rows[i].stock;
          return { account, totalValue: total, stockValue: rows[i].stock, totalPnl: total - rows[i].init, totalReturn: ((total - rows[i].init) / rows[i].init) * 100, pendingOrders: i === 0 ? 1 : 0, positions: rows[i].positions, error: null };
        });
        const strategies = accounts.map((a, i) => {
          const auto = rows[i].auto;
          const enabled = auto !== 'off';
          return {
            strategy: { accountId: a.id, enabled, ruleId: real.ruleId, symbols: ['AAPL', 'NVDA', 'MSFT', '005930'].slice(0, 2 + (i % 3)), positionSizePercent: 20, maxPositions: 5, earningsBlackoutDays: 3, dailyLossLimitPercent: 0, aiCheck: false },
            status: {
              accountId: a.id, enabled, running: false, lastRunAt: enabled ? '2026-12-04T14:31:00.000Z' : null, lastError: null,
              blockedReason: auto === 'blocked' ? '대상 종목이 없어 자동매매를 돌릴 수 없습니다.' : auto === 'waiting' ? '장이 닫혀 있습니다.' : null,
              blockedKind: auto === 'blocked' ? 'config' : auto === 'waiting' ? 'market_closed' : null,
              serverEnabled: true, judgedToday: enabled ? 2 : 0, nextOpen: { US: '2026-12-07T14:30:00.000Z', KR: '2026-12-08T00:00:00.000Z' }, lastNotes: [], lastNotesAt: null,
            },
          };
        });
        await page.route(/\/api\/paper\/accounts(\?|$)/, (r) => (r.request().method() === 'GET' ? r.fulfill({ json: { accounts } }) : r.fulfill({ status: 503, json: { error: '사진 — 쓰지 않음' } })).catch(() => {}));
        await page.route(/\/api\/paper\/accounts\/overview(\?|$)/, (r) => r.fulfill({ json: { items } }).catch(() => {}));
        await page.route(/\/api\/auto-trading\/overview(\?|$)/, (r) => r.fulfill({ json: { items: strategies } }).catch(() => {}));
        await page.route(/\/api\/paper\/accounts-view(\?|$)/, (r) => (r.request().method() === 'GET' ? r.fulfill({ json: { view: 'card' } }) : r.fulfill({ status: 503, json: { error: '사진 — 쓰지 않음' } })).catch(() => {}));
        // 앱이 처음에 받아 둔 계좌 목록(하나)을 가짜 넷으로 다시 받게 — 바꿔치기를 건 뒤 다시 연다
        await page.reload();
        await page.waitForTimeout(2500);
      },
      open: async (page: Page) => {
        await page.getByText('국내 대형주').first().waitFor({ timeout: 10_000 }).catch(() => {});
        await page.waitForTimeout(800);
      },
    },
    // P7: 백테스트 결과 — 요약(+ 구간별) → 종목별 위아래(v2.92.2 · 칸 전체 폭). 사본 DB 에 기록이 없어(기본 장면 = 결과 없음) 폰 퀀트 시험이 기록한 응답(방법 2개 · 종목 3개)을 그대로 돌려준다
    {
      name: 'p7-백테스트-결과',
      hash: '#/backtest',
      before: async (page: Page) => {
        const api = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/fixtures/mobileQuant/api.json'), 'utf8')) as Record<string, unknown>;
        await page.route(/\/api\/backtest\/reports(\?|$)/, (r) => (r.request().method() === 'GET' ? r.fulfill({ json: api['/api/backtest/reports'] }) : r.fulfill({ status: 503, json: { error: '사진 — 쓰지 않음' } })).catch(() => {}));
        await page.route(/\/api\/backtest\/reports\/\d+(\?|$)/, (r) => (r.request().method() === 'GET' ? r.fulfill({ json: api['/api/backtest/reports/1'] }) : r.fulfill({ status: 503, json: { error: '사진 — 쓰지 않음' } })).catch(() => {}));
      },
      open: async (page: Page) => {
        const top = page.getByText(/기간 1년 · 종목 3개/).first();
        await top.waitFor({ timeout: 10_000 }).catch(() => {});
        // 요약 칸 머리를 화면 위로 — 요약 · 종목별 두 표가 한 화면에 보이게(칸 위 여백까지 보이게 16px 덜 내린다)
        await top
          .evaluate((el) => {
            el.scrollIntoView({ block: 'start' });
            let box = el.parentElement;
            while (box && !(box.scrollHeight > box.clientHeight && /(auto|scroll)/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
            box?.scrollBy(0, -16);
          })
          .catch(() => {});
        await page.waitForTimeout(500);
      },
    },
    // 「최근 판단」 묶음 접기(처음엔 가장 최근만 펼침) · 둘째 묶음도 펼침 · 보기 「매수·매도」 · 「못 산 이유」(실적 회피 「미국 날짜」 줄)
    ...(['접힘', '펼침', '매수매도', '못산이유'] as const).map((v) => ({
      name: `account-최근판단-${v}`,
      hash: '#/portfolio/paper',
      before: async (page: Page) => {
        await page.route('**/api/auto-trading/status/*', async (r) => {
          const res = await r.fetch();
          const body = await res.json();
          // 하루치: 미국 판단(22:31) 묶음 + 국내 판단(09:05) 묶음, 최근이 위
          const us = new Date(); us.setHours(22, 31, 0, 0);
          const kr = new Date(); kr.setHours(9, 5, 0, 0);
          const U = { at: us.toISOString(), market: 'US' };
          const K = { at: kr.toISOString(), market: 'KR' };
          const notes = [
            { symbol: 'MSFT', action: 'BUY', reason: '매수 점수 80점(기준 65점) → 35주 · 총점 순위 1위(3종목 중)', code: 'score_buy', rank: { n: 1, of: 3 }, ...U },
            { symbol: 'NVDA', action: 'HOLD', reason: '보유 종목 수가 가득 차 사지 않았습니다 (총점 순위 2위 / 3종목 중)', code: 'max_positions', rank: { n: 2, of: 3 }, ...U },
            { symbol: 'AAPL', action: 'HOLD', reason: '보유 종목 수가 가득 차 사지 않았습니다 (총점 순위 3위 / 3종목 중)', code: 'max_positions', rank: { n: 3, of: 3 }, ...U },
            { symbol: 'TSLA', action: 'HOLD', reason: 'TSLA 실적 발표 11/19(예정 · 미국 날짜) 2거래일 전 — 신규 매수 건너뜀', code: 'earnings_blackout', ...U },
            { symbol: '005930', action: 'HOLD', reason: '점수 72/100 — 시장 기준 KODEX 200 가 200일선 아래라 사지 않습니다 (KODEX 200 ₩88,750 · 200일선 ₩99,193) (10-15 마감 기준)', code: 'gate_block', gateReason: 'market', ...K },
            { symbol: '035420', action: 'SELL', reason: '점수 40점 — 50점 아래로 떨어져 매도 (10-15 마감 기준)', code: 'score_sell', ...K },
            { symbol: '000660', action: 'HOLD', reason: '점수 40/100 — 기준 65점 미만 (10-15 마감 기준)', code: 'no_signal_buy', ...K },
          ];
          const status = (body.status ?? body) as { lastNotes: unknown[]; lastNotesAt: string | null };
          status.lastNotes = notes;
          status.lastNotesAt = new Date().toISOString();
          await r.fulfill({ response: res, json: body });
        });
        await page.route('**/api/rules', async (r) => {
          if (r.request().method() !== 'GET') return r.continue();
          const res = await r.fetch();
          const body = (await res.json()) as { rules: { sell: { trailing: { on: boolean } } }[] };
          for (const rule of body.rules) rule.sell.trailing.on = true;
          await r.fulfill({ response: res, json: body });
        });
      },
      after: async (page: Page) => {
        await page.unroute('**/api/auto-trading/status/*');
        await page.unroute('**/api/rules');
      },
      open: async (page: Page) => {
        await page.reload();
        await page.waitForTimeout(1500);
        await page.getByText('현재 계좌').first().click();
        await page.waitForTimeout(1500);
        await click('조건 상세 보기')(page);
        await click(/최근 판단 보기/)(page);
        await page.waitForTimeout(400);
        if (v === '펼침') await page.locator('[data-notes-group]').nth(1).getByRole('button').first().click();
        if (v === '매수매도') await page.getByRole('radio', { name: '매수·매도', exact: true }).click();
        if (v === '못산이유') await page.getByRole('radio', { name: '못 산 이유', exact: true }).click();
        await page.waitForTimeout(300);
      },
    })),
    {
      // 보관 100개: 날짜 목록 [더 보기] 를 한 번 누른 모습(기록이 30일보다 많아야 버튼이 보인다).
      // 사본 DB 기록 수에 기대지 않게 가짜 응답 35일치(폰 퀀트 시험 기록 한 줄을 날짜만 바꿔 — v2.92.3 · 사본 DB 에 기록을 만들지 않는다)
      name: 'backtest-히스토리-더보기',
      hash: '#/backtest',
      before: async (page: Page) => {
        const api = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/fixtures/mobileQuant/api.json'), 'utf8')) as Record<string, Record<string, unknown>>;
        const base = (api['/api/backtest/reports'] as { reports: { summary: Record<string, unknown> }[] }).reports[0];
        const reports = Array.from({ length: 35 }, (_, k) => {
          const createdAt = new Date(Date.UTC(2026, 10, 28 - k, 2, 10)).toISOString();
          return { ...base, id: 9100 - k, createdAt, summary: { ...base.summary, createdAt } };
        });
        await page.route('**/api/backtest/reports', (r) => r.fulfill({ json: { reports } }));
        await page.route('**/api/backtest/reports/*', (r) => r.fulfill({ json: { ...api['/api/backtest/reports/1'], id: Number(r.request().url().split('/').pop()) } }));
      },
      after: async (page: Page) => {
        await page.unroute('**/api/backtest/reports');
        await page.unroute('**/api/backtest/reports/*');
      },
      open: async (page: Page) => {
        // 앞 대상(날짜펼침)이 그린 목록이 같은 창에 남아 있다 — 이 장면의 가짜 목록으로 새로 읽는다
        await page.reload();
        const more = page.getByRole('button', { name: '더 보기', exact: true });
        await more.waitFor({ timeout: 15000 });
        await more.click();
        await page.waitForTimeout(500);
        await page.getByRole('list', { name: '날짜별 백테스트' }).locator('li').last().scrollIntoViewIfNeeded();
        await page.waitForTimeout(300);
      },
    },
    {
      // 종목 12개면 ① 이 「…외 N개」 한 줄로 접혀 있다(아래 ② 방법이 밀리지 않는다)
      name: 'backtest-종목접힘',
      hash: '#/backtest',
      before: async (page) => {
        await page.evaluate(async () => {
          const uni = (await (await fetch('/api/backtest/universe')).json()) as { sectors: { symbols: { symbol: string }[] }[] };
          const symbols = uni.sectors.flatMap((g) => g.symbols.map((x) => x.symbol)).slice(0, 12);
          localStorage.setItem('alphascope.backtestDraft', JSON.stringify({ symbols, added: [], years: 1, conditions: [{ ruleId: null }] }));
        });
      },
      after: (page) => page.evaluate(() => localStorage.removeItem('alphascope.backtestDraft')),
    },
    {
      name: 'backtest-규칙없음',
      hash: '#/backtest',
      before: async (page) => { await page.route('**/api/rules', (r) => r.fulfill({ json: { rules: [] } })); },
      after: (page) => page.unroute('**/api/rules'),
    },
    {
      name: 'dialog-백테스트-계좌에적용-확인',
      hash: '#/backtest',
      // 앞 대상(규칙 없음 바꿔치기)의 화면이 남지 않게 홈을 거쳐 다시 그린다
      before: async () => {},
      open: async (page) => {
        await click('계좌에 적용')(page);
        await page.locator('[role=dialog] li button').first().click();
        await page.waitForTimeout(700);
      },
    },
    // 매수 판단 — 상태는 응답 바꿔치기로 만든다(DB 를 건드리지 않는다)
    {
      name: 'swing-빈목록',
      hash: '#/swing/list',
      before: async (page) => {
        await page.route('**/api/buy-judge', (r) =>
          r.fulfill({ json: { ruleId: 1, ruleName: '기본 규칙', symbols: [], retention: '1y', computedAt: new Date().toISOString(), rows: [] } }));
      },
      after: (page) => page.unroute('**/api/buy-judge'),
    },
    {
      name: 'swing-규칙없음',
      hash: '#/swing/list',
      before: async (page) => {
        await page.route('**/api/buy-judge', (r) =>
          r.fulfill({ json: { ruleId: null, ruleName: null, symbols: ['AAPL', 'NVDA', '005930'], retention: '1y', computedAt: new Date().toISOString(), rows: [] } }));
      },
      after: (page) => page.unroute('**/api/buy-judge'),
    },
    {
      name: 'swing-줄펼침',
      hash: '#/swing/list',
      // 앞 대상(바꿔치기)의 화면이 남지 않게 홈을 거쳐 다시 그린다
      before: async () => {},
      open: async (page) => {
        await page.locator('[data-buy-judge-table] tbody tr').first().click();
        await page.waitForTimeout(500);
      },
    },
    {
      name: 'swing-목표수익가능성결과',
      hash: '#/swing/list',
      before: async (page) => {
        const goal = (await page.evaluate(async () => (await (await fetch('/api/swing/goal')).json()))) as { targetPct: number; stopPct: number; days: number };
        const sym = (await page.evaluate(async () => (await (await fetch('/api/buy-judge')).json()).symbols[0])) as string;
        const rec = {
          id: 9001, symbol: sym, createdAt: new Date().toISOString(), baseDate: '2026-10-14', entryPrice: 100,
          targetPct: goal.targetPct, stopPct: goal.stopPct, days: goal.days, pTarget: 42, pStop: 35, pNeither: 23, normalized: false,
          summary: '점검용 결과입니다. 최근 추세는 유지되고 있으나 실적 발표가 기간 안에 있습니다.',
          reasons: ['20일선 위에서 움직입니다', '거래량이 평균보다 많습니다'], risks: ['실적 발표가 기간 안에 있습니다'],
          agents: [], base: { target: 31, stop: 38, neither: 31, expectancy: -0.12, samples: 250 },
          promptVersion: 't1', model: 'test', tokens: 0, outcome: null, outcomeDate: null, dueDate: '2026-11-12',
        };
        await page.route('**/api/target-analysis?**', (r) =>
          r.fulfill({ json: { records: [rec], stats: { scored: 0, aiHit: 0, baseHit: 0, aiRate: null, baseRate: null, weak: true, rawScored: 0 } } }));
      },
      after: (page) => page.unroute('**/api/target-analysis?**'),
      open: async (page) => {
        await page.locator('[data-buy-judge-table] tbody tr').first().click();
        await page.waitForTimeout(500);
      },
    },
    {
      // 실제 응답의 두 번째 줄을 「손익비 부족」 으로 바꾼다(판단 글자 · 경고 아이콘 · 손절가~비중 칸 확인용)
      name: 'swing-손익비부족섞임',
      hash: '#/swing/list',
      before: async (page) => {
        await page.route('**/api/buy-judge', async (r) => {
          const res = await r.fetch();
          const body = (await res.json()) as { rows: { verdict: string; reference: unknown }[] };
          const withRef = body.rows.find((x) => x.reference);
          if (body.rows[1] && withRef) Object.assign(body.rows[1], { verdict: 'rr_block', reference: withRef.reference });
          // 국내 줄(원화 큰 가격 — 가장 넓은 숫자 칸)도 하나: 같은 계획을 원화 크기로 키운다
          const kr = body.rows.find((x) => /^\d/.test((x as unknown as { symbol: string }).symbol));
          const ref = withRef?.reference as Record<string, number> | undefined;
          if (kr && ref) {
            const big = Object.fromEntries(Object.entries(ref).map(([k, v]) => [k, typeof v === 'number' && k !== 'ratio' && k !== 'sizePercent' ? Math.round(v * 4000) : v]));
            Object.assign(kr, { verdict: 'rr_block', reference: big });
          }
          await r.fulfill({ response: res, json: body });
        });
      },
      after: (page) => page.unroute('**/api/buy-judge'),
    },
    {
      // 「거름망에 걸림 · 70/100」(빨강). 실제 응답의 첫 줄을 바꾼다
      name: 'swing-거름망',
      hash: '#/swing/list',
      before: async (page) => {
        await page.route('**/api/buy-judge', async (r) => {
          const res = await r.fetch();
          const body = (await res.json()) as { rows: { verdict: string; score: number }[] };
          // 이유 4가지를 앞 네 줄에(1280 에서 가장 긴 「(시장 데이터 없음)」 이 판단 칸에 들어가는지)
          const reasons = ['market_nodata', 'market', 'below200', 'short'];
          body.rows.slice(0, 4).forEach((row, k) => Object.assign(row, { verdict: 'gate_block', score: 70, gateReason: reasons[k] }));
          await r.fulfill({ response: res, json: body });
        });
      },
      after: (page) => page.unroute('**/api/buy-judge'),
    },
    // 매매 규칙 「거름망」 칸: 예시 규칙 보기(잠김 · 켜짐) · 수정에서 50/200 고르기(추천)
    {
      name: 'dialog-매매규칙-예시200',
      hash: '#/rules',
      open: async (page: Page) => {
        await page.getByRole('row').filter({ hasText: '기본 규칙 + 200일선' }).getByRole('button', { name: '조건 보기' }).click();
        await page.waitForTimeout(500);
        await page.locator('[data-gate="above200"]').scrollIntoViewIfNeeded();
        await page.waitForTimeout(200);
      },
    },
    {
      // 거름망 꺼진 규칙(기본 규칙)의 보기 상태 — 잠김 · 빈 체크
      name: 'dialog-매매규칙-거름망끔',
      hash: '#/rules',
      open: async (page: Page) => {
        await page.getByRole('row').filter({ has: page.getByRole('cell', { name: '기본 규칙', exact: true }) }).first().getByRole('button', { name: '조건 보기' }).click();
        await page.waitForTimeout(500);
        await page.locator('[data-gate="above200"]').scrollIntoViewIfNeeded();
        await page.waitForTimeout(200);
      },
    },
    {
      name: 'dialog-매매규칙-50200',
      hash: '#/rules',
      open: async (page: Page) => {
        await click('조건 보기')(page);
        await click(/^수정$/)(page);
        await expandAdvanced(page);
        await page.getByRole('checkbox', { name: '이동평균 교차 사용' }).check();
        await page.getByLabel('장기 이동평균').selectOption('200');
        await page.getByLabel('단기 이동평균').selectOption('50');
        await page.getByRole('checkbox', { name: '주가가 200일선 위일 때만 매수 사용' }).check();
        await page.locator('[data-gate="above200"]').scrollIntoViewIfNeeded();
        await page.waitForTimeout(300);
      },
    },
    { name: 'dialog-매수판단-조건보기', hash: '#/swing/list', before: async () => {}, open: click('조건 보기') },
    // 매수 판단 히스토리 = 날짜별 목록(펼침) · 아래 접힌 「종목별 사지 않은 이유」(펼침). 응답 바꿔치기 — DB 는 그대로
    ...(['날짜펼침', '사지않은이유'] as const).map((which) => ({
      name: `swing-history-${which}`,
      hash: '#/swing/history',
      before: async (page: Page) => {
        const row = (symbol: string, verdict: 'buy' | 'below' | 'rr_block' | 'gate_block', score: number, r5: number | null = null, r10: number | null = null, r20: number | null = null) =>
          ({ symbol, ruleName: '기본 규칙', verdict, score, maxScore: 100, r5, r10, r20 });
        const days = [
          { marketDate: '2026-10-15', rows: [row('005930', 'below', 51), row('AAPL', 'buy', 72, 2.31, -1.4, 5.02), row('LLY', 'rr_block', 66), row('NVDA', 'buy', 68, -0.85, null, null), row('XOM', 'below', 45), { ...row('MSFT', 'gate_block', 70), gateReason: 'market' }], buys: 2, nonBuys: 4 },
          { marketDate: '2026-10-14', rows: [row('005930', 'below', 47), row('AAPL', 'below', 60), row('LLY', 'below', 41), row('NVDA', 'buy', 70, 1.2, 3.4, null), row('XOM', 'below', 44)], buys: 1, nonBuys: 4 },
          { marketDate: '2026-10-13', rows: [row('AAPL', 'below', 58), row('NVDA', 'below', 62)], buys: 0, nonBuys: 2 },
        ];
        // 서버(`historyDays`)와 같은 순서로 보낸다 — 사도 됨 → 손익비 부족 → 기준 미달
        const served = days.map((d) => ({ ...d, rows: sortDayRows(d.rows) }));
        await page.route('**/api/buy-judge/days?**', (r) => r.fulfill({ json: { days: served, totalDays: 45 } }));
        const reasons = [
          { symbol: 'AAPL', days: 20, below: 15, rrBlock: 2, gateBlock: 2, gateReasons: { market: 1, below200: 1 }, buy: 1, mostMissing: '추세' },
          { symbol: 'LLY', days: 20, below: 20, rrBlock: 0, gateBlock: 0, buy: 0, mostMissing: '타이밍' },
          { symbol: '005930', days: 18, below: 15, rrBlock: 2, gateBlock: 0, buy: 1, mostMissing: '거래량' },
        ];
        await page.route('**/api/buy-judge/history', (r) =>
          r.fulfill({ json: { stats: { n5: 2, n10: 2, n20: 1, avg5: 0.73, avg10: -0.1, avg20: 5.02, smallSample: true }, reasons, counts: { all: 61, nonBuy: 58 } } }));
        await page.route('**/api/buy-judge/history/*', (r) =>
          r.fulfill({ json: { days: [
            { marketDate: '2026-10-14', ruleName: '기본 규칙', verdict: 'below', score: 47, maxScore: 100, minScore: 65, reason: '점수 47점 — 기준 65점 미달' },
            { marketDate: '2026-10-13', ruleName: '기본 규칙', verdict: 'rr_block', score: 66, maxScore: 100, minScore: 65, reason: '손익비 0.84 — 1 미만이라 매수하지 않습니다' },
          ] } }));
      },
      after: async (page: Page) => {
        await page.unroute('**/api/buy-judge/history');
        await page.unroute('**/api/buy-judge/history/*');
        await page.unroute('**/api/buy-judge/days?**');
      },
      open: async (page: Page) => {
        await page.waitForTimeout(800);
        if (which === '날짜펼침') {
          await page.getByRole('button', { name: /2026-10-15/ }).first().click();
        } else {
          await click('종목별 사지 않은 이유 보기')(page);
          await page.getByRole('button', { name: /애플/ }).first().click();
        }
        await page.waitForTimeout(600);
      },
    })),
    {
      name: 'dialog-매수판단-기록지우기',
      hash: '#/swing/history',
      before: async (page) => {
        await page.route('**/api/buy-judge/history', (r) =>
          r.fulfill({ json: { stats: { n5: 0, n10: 0, n20: 0, avg5: null, avg10: null, avg20: null, smallSample: true }, reasons: [], counts: { all: 61, nonBuy: 58 } } }));
      },
      after: (page) => page.unroute('**/api/buy-judge/history'),
      open: click('기록 삭제'),
    },
    {
      name: 'dialog-보관기간-줄이기',
      hash: '#/settings-app',
      // 지워질 줄 수만 바꿔치기 — [삭제] 를 누르지 않으므로 실제로 바뀌지 않는다
      before: async (page) => { await page.route('**/api/buy-judge/retention?dryRun=1', (r) => r.fulfill({ json: { willDelete: 42 } })); },
      after: (page) => page.unroute('**/api/buy-judge/retention?dryRun=1'),
      open: async (page) => {
        await page.getByRole('radiogroup', { name: '매수 판단 기록 보관 기간' }).getByText('6개월').click()
          .catch(() => page.getByText('6개월', { exact: true }).first().click());
        await page.waitForTimeout(600);
      },
    },
    // AI 검증 · 계좌 복사 — 사본 DB 에 심은 계좌(「AI 검증 비교 A」 · 「AI 검증 빈 계좌」)를 골라 둔다(앱이 처음 읽는 선택 계좌라 새로 고침)
    ...((): Target[] => {
      const pickAccount = (name: string) => async (page: Page) => {
        await page.evaluate(async (name) => {
          const { accounts } = (await (await fetch('/api/paper/accounts')).json()) as { accounts: { id: number; name: string }[] };
          const id = accounts.find((a) => a.name === name)?.id;
          if (id) localStorage.setItem('alphascope.paperAccountId', String(id));
        }, name);
        await page.reload();
        await page.waitForTimeout(2000);
      };
      const openDetail = async (page: Page) => {
        await page.getByText('현재 계좌').first().click();
        await page.waitForTimeout(1500);
      };
      const A = 'AI 검증 비교 A';
      return [
        {
          name: 'account-AI검증-최근판단',
          hash: '#/portfolio/paper',
          before: pickAccount(A),
          open: async (page) => {
            await openDetail(page);
            await click(/최근 판단 보기/)(page);
            await page.getByRole('button', { name: 'AI 이유 보기' }).first().click();
            await page.getByRole('button', { name: '까닭 보기' }).first().click();
            await page.waitForTimeout(400);
          },
        },
        {
          name: 'account-AI검증기록',
          hash: '#/portfolio/paper',
          before: pickAccount(A),
          open: async (page) => {
            await openDetail(page);
            await page.getByRole('tab', { name: 'AI 검증 기록' }).first().click();
            await page.waitForTimeout(1500);
            await page.locator('tbody tr[aria-expanded]').nth(1).click();
            await page.waitForTimeout(400);
          },
        },
        {
          name: 'dialog-자동매매설정-AI켬-접힘',
          hash: '#/portfolio/paper',
          before: pickAccount(A),
          open: async (page) => {
            await openDetail(page);
            await click('자동매매 설정')(page);
          },
        },
        {
          name: 'dialog-자동매매설정-AI켬-펼침',
          hash: '#/portfolio/paper',
          before: pickAccount(A),
          open: async (page) => {
            await openDetail(page);
            await click('자동매매 설정')(page);
            await click('펼치기')(page);
          },
        },
        {
          // Gemini 가 켜진 서버처럼(경고 없음) · 끔 상태 — 응답 바꿔치기
          name: 'dialog-자동매매설정-AI끔-Gemini켬',
          hash: '#/portfolio/paper',
          before: async (page) => {
            await page.route('**/api/gemini/status', (r) => r.fulfill({ json: { enabled: true, model: 'test', reason: null, usage: { date: '2026-10-15', items: [], totalCalls: 0 } } }));
            await pickAccount(A)(page);
          },
          after: (page) => page.unroute('**/api/gemini/status'),
          open: async (page) => {
            await openDetail(page);
            await click('자동매매 설정')(page);
            await page.getByRole('radiogroup', { name: 'AI 검증' }).getByText('끔').click();
            await page.waitForTimeout(300);
          },
        },
        {
          name: 'dialog-자동매매설정-0종목',
          hash: '#/portfolio/paper',
          before: pickAccount('AI 검증 빈 계좌'),
          open: async (page) => {
            await openDetail(page);
            await click('자동매매 설정')(page);
          },
        },
        {
          name: 'dialog-계좌복사',
          hash: '#/portfolio/paper',
          before: pickAccount(A),
          open: async (page) => {
            await openDetail(page);
            await click('계좌 복사')(page);
            await page.waitForTimeout(800);
          },
        },
      ];
    })(),
    // 사이드 메뉴 — 보고 있는 대메뉴를 접은 상태
    {
      name: 'nav-보고있는대메뉴-접힘',
      hash: '#/compare',
      open: async (page) => {
        await page.getByRole('navigation').getByRole('button', { name: '차트·비교', expanded: true }).click();
        await page.waitForTimeout(400);
      },
    },
    {
      name: 'popover-날짜고르기',
      hash: '#/calendar',
      open: async (page) => {
        await page.locator('button[aria-haspopup="dialog"]').first().click();
        await page.waitForTimeout(500);
      },
    },
    // v2.69.4 차트 보기 — 크게 확대한 일봉 · 가격 축 휠 · 드로잉 선택 「삭제」 버튼 · 오른쪽 클릭 메뉴(잰 뒤 [초기화] · 그림 지움)
    ...(() => {
      const chartBox = async (page: Page) => (await page.getByTestId('candle-chart').boundingBox())!;
      const zoomIn = async (page: Page) => {
        const b = await chartBox(page);
        await page.mouse.move(b.x + b.width * 0.85, b.y + b.height * 0.3);
        for (let i = 0; i < 8; i++) {
          await page.mouse.wheel(0, -100);
          await page.waitForTimeout(60);
        }
        await page.waitForTimeout(400);
      };
      const drawTrend = async (page: Page) => {
        const b = await chartBox(page);
        await page.getByRole('radio', { name: '추세선', exact: true }).click();
        await page.mouse.click(b.x + b.width * 0.25, b.y + b.height * 0.2);
        await page.mouse.click(b.x + b.width * 0.55, b.y + b.height * 0.5);
        await page.waitForTimeout(700);
      };
      /** 차트를 왼쪽으로 끌어 마지막 봉 오른쪽 빈 곳을 넓힌 뒤 그 빈 곳에 자를 끈다 — `release` 가 아니면 끄는 중(놓지 않음). 돌려주는 값 = 자 안쪽 한 점 */
      const rulerInEmpty = async (page: Page, release: boolean) => {
        const b = await chartBox(page);
        await page.mouse.move(b.x + b.width * 0.7, b.y + b.height * 0.85);
        await page.mouse.down();
        await page.mouse.move(b.x + b.width * 0.3, b.y + b.height * 0.85, { steps: 8 });
        await page.mouse.up();
        await page.waitForTimeout(300);
        await page.getByRole('radio', { name: '자', exact: true }).click();
        const from = { x: b.x + b.width * 0.62, y: b.y + b.height * 0.22 };
        const to = { x: b.x + b.width * 0.8, y: b.y + b.height * 0.42 };
        await page.mouse.move(from.x, from.y);
        await page.mouse.down();
        await page.mouse.move(to.x, to.y, { steps: 8 });
        await page.waitForTimeout(200);
        if (release) {
          await page.mouse.up();
          await page.mouse.move(0, 0);
          await page.waitForTimeout(700);
        }
        return { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
      };
      const reset = async (page: Page) => {
        await page.keyboard.press('Escape');
        const clear = page.getByRole('button', { name: '모두 삭제', exact: true });
        if (await clear.isEnabled()) await clear.click();
        await page.getByRole('button', { name: '초기화', exact: true }).click();
        await page.mouse.move(0, 0);
        await page.waitForTimeout(300);
      };
      return [
        { name: 'chart-크게확대-일봉', hash: '#/chart', open: zoomIn, after: reset },
        {
          name: 'chart-가격축휠-늘림',
          hash: '#/chart',
          open: async (page: Page) => {
            const b = await chartBox(page);
            await page.mouse.move(b.x + b.width - 30, b.y + b.height * 0.3);
            await page.mouse.wheel(0, -100);
            await page.mouse.wheel(0, -100);
            await page.waitForTimeout(400);
          },
          after: reset,
        },
        {
          name: 'chart-드로잉선택-삭제버튼',
          hash: '#/chart',
          open: async (page: Page) => {
            await drawTrend(page);
            const b = await chartBox(page);
            await page.mouse.click(b.x + b.width * 0.4, b.y + b.height * 0.35);
            await page.waitForTimeout(400);
          },
          after: reset,
        },
        {
          name: 'chart-드로잉-오른쪽클릭메뉴',
          hash: '#/chart',
          open: async (page: Page) => {
            await drawTrend(page);
            const b = await chartBox(page);
            await page.mouse.click(b.x + b.width * 0.4, b.y + b.height * 0.35, { button: 'right' });
            await page.waitForTimeout(400);
          },
          after: reset,
        },
        // v2.69.5 — 마지막 봉 오른쪽 빈 곳에 그린 자(그리는 중 · 그린 뒤) · 모양 위 「삭제」 · 모양 위 오른쪽 클릭 메뉴
        { name: 'chart-자-빈곳-그리는중', hash: '#/chart', open: async (page: Page) => { await zoomIn(page); await rulerInEmpty(page, false); }, after: async (page: Page) => { await page.mouse.up(); await reset(page); } },
        { name: 'chart-자-빈곳-그린뒤', hash: '#/chart', open: async (page: Page) => { await zoomIn(page); await rulerInEmpty(page, true); }, after: reset },
        {
          name: 'chart-모양위-삭제버튼',
          hash: '#/chart',
          open: async (page: Page) => {
            await zoomIn(page);
            const r = await rulerInEmpty(page, true);
            await page.mouse.click(r.x, r.y);
            await page.waitForTimeout(400);
          },
          after: reset,
        },
        {
          name: 'chart-모양위-오른쪽클릭메뉴',
          hash: '#/chart',
          open: async (page: Page) => {
            await zoomIn(page);
            const r = await rulerInEmpty(page, true);
            await page.mouse.click(r.x, r.y, { button: 'right' });
            await page.waitForTimeout(400);
          },
          after: reset,
        },
      ];
    })(),
    // v2.69.5 — 가벼운 캔들 차트(실시간 순위 미리보기 · 기업 비교)를 크게 확대 — 봉 높이 차이(메인 · 캡처와 같은 축 설정)
    ...(['#/ranking', '#/compare'] as const).map((hash) => ({
      name: `${hash === '#/ranking' ? 'ranking-미리보기' : 'compare-차트'}-크게확대`,
      hash,
      open: async (page: Page) => {
        // 기업 비교가 비어 있으면 관심 목록의 SK하이닉스를 한 칸에 넣는다(클릭: 빈 칸에 차례로 추가)
        if (hash === '#/compare' && !(await page.getByTestId('lite-candle-chart').count())) {
          await page.getByRole('button', { name: /SK하이닉스/ }).first().click();
        }
        await page.waitForTimeout(5000); // 봉이 다 들어온 뒤 확대(먼저 확대하면 데이터가 들어오며 처음 범위로 돌아간다)
        const lite = page.getByTestId('lite-candle-chart').first();
        if (!(await lite.count())) return;
        const b = (await lite.boundingBox())!;
        await page.mouse.move(b.x + b.width * 0.85, b.y + b.height * 0.4);
        // 라이브러리 기본 휠 확대는 한 번에 조금씩 — 봉 10~20개가 될 만큼
        for (let i = 0; i < 40; i++) {
          await page.mouse.wheel(0, -100);
          await page.waitForTimeout(40);
        }
        await page.mouse.move(0, 0);
        await page.waitForTimeout(500);
      },
    })),
  );
  // v2.77.0 — 매수 판단 폰 카드 · 규칙 고르기 줄 · 목표 바꾸기 창(판단 목록은 견본 응답 — 사도 됨 · 손익비 부족 · 거름망 · 기준 미달 · 판단 못 함)
  {
    const judgeState = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/fixtures/mobileBuyJudge/state.json'), 'utf8')).state;
    const routeJudge = async (page: Page) => {
      await page.route(/\/api\/buy-judge$/, (r) => (r.request().method() === 'GET' ? r.fulfill({ json: judgeState }) : r.fallback()));
    };
    const unrouteJudge = (page: Page) => page.unroute(/\/api\/buy-judge$/);
    // 폰은 카드, 패드 · 1280 이상은 표 줄 — 첫 종목을 펼친다
    const openFirstJudge = async (page: Page) => {
      const card = page.getByRole('button', { name: /판단 자세히$/ });
      if (await card.count()) await card.first().click();
      else await page.locator('[data-buy-judge-table] tbody tr').first().click();
      await page.waitForTimeout(700);
    };
    list.push(
      { name: 'swing-판단카드', hash: '#/swing/list', before: routeJudge, after: unrouteJudge },
      { name: 'swing-판단카드펼침', hash: '#/swing/list', before: routeJudge, after: unrouteJudge, open: openFirstJudge },
      {
        name: 'swing-규칙고르기줄',
        hash: '#/swing/list',
        before: routeJudge,
        after: unrouteJudge,
        open: async (page) => {
          await page.locator('select[aria-label="매매 규칙"]').first().scrollIntoViewIfNeeded();
          await page.waitForTimeout(300);
        },
      },
      {
        name: 'swing-목표바꾸기창',
        hash: '#/swing/list',
        before: routeJudge,
        after: unrouteJudge,
        open: async (page) => {
          await openFirstJudge(page);
          await page.getByRole('button', { name: '조건 바꾸기' }).first().click();
          await page.waitForTimeout(800);
        },
      },
    );
  }
  // v2.82.0 — 차트 아래 탭마다(폰 = [호가] [빠른 주문] + 다섯 · 패드 · 1280 = 다섯 — 그 크기에 없는 탭은 누르지 않고 처음 화면) · 캡처 창.
  // 폰은 탭 줄이 맨 위에 오게 본문을 민다(탭 내용이 차트 아래로 이어짐 — 탭 줄은 위에 붙음)
  const openChartTab = (tab: string) => async (page: Page) => {
    const t = page.getByRole('tab', { name: tab, exact: true });
    if (!(await t.count())) return;
    await t.first().click();
    await page.waitForTimeout(1500);
    // 폰 탭 줄은 옆으로 미는 줄 — 고른 탭이 보이게 밀린 채면 첫 탭이 화면 밖이라 「왼쪽 끝」 비교가 어긋난다(처음 자리로)
    await page.evaluate(() => {
      const row = document.querySelector('[data-testid="phone-tab-row"]');
      row?.scrollIntoView({ block: 'start' });
      if (row?.firstElementChild) row.firstElementChild.scrollLeft = 0;
    });
    await page.waitForTimeout(300);
  };
  for (const tab of ['호가', '빠른 주문', '차트 지표', '기업정보', '투자자 동향', '뉴스', 'AI 분석']) list.push({ name: `chart-탭-${tab}`, hash: '#/chart', open: openChartTab(tab) });
  list.push({
    name: 'chart-캡처창',
    hash: '#/chart',
    open: async (page) => {
      await openChartTab('AI 분석')(page);
      const b = page.getByRole('button', { name: /상세 캡처/ });
      if (await b.count()) await b.first().click();
      await page.waitForTimeout(2500);
    },
    after: async (page) => {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
    },
  });
  return list;
}

/** 페이지 안에서 재는 함수 — 반환은 항목별 문제 목록 */
export function measure() {
  /** `exempt` = 예외 목록(`EXEMPT`)에 맞아 **뺀 것**(고칠 곳이 아님 — 결과표 「예외로 뺀 수」 로만 셈 · v2.94.2) */
  type Issue = { kind: string; detail: string; exempt?: true };
  const issues: Issue[] = [];
  const visible = (el: Element) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    if (r.right < 0 || r.left > innerWidth || r.bottom < 0 || r.top > innerHeight * 3) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05;
  };
  const label = (el: Element) => ((el as HTMLElement).innerText || el.getAttribute('aria-label') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 24);
  const offscreen = (el: Element) => Boolean(el.closest('[aria-hidden="true"]'));
  /**
   * 점검 예외 목록 — 이 한 곳(요소 + 그 요소에서 재지 않는 항목). 예외는 요소 하나로 좁혀 둔다(그 둘레 단추 · 탭 · 범례는 그대로 잰다).
   * 종목 지도 칸(폰 · 패드 — 지도 안 종목 칸 · 업종 칸 이름): 칸 크기는 시세(시가총액) 크기로 정해지는 그림이라 44 로 키우거나
   * 이름을 다 보이게 넓힐 수 없다(사용자 결정 2026-12-16). 작은 칸을 눌러도 옆 칸이 열리지 않는지는 `mobileheatmap:test` [v2.94.1] 이 잰다.
   */
  const EXEMPT: { sel: string; kinds: string[] }[] = [{ sel: '[data-tiles] [data-heatmap-tile], [data-tiles] [data-sector-name]', kinds: ['누르는 칸 44 미만', '말줄임'] }];
  /** 예외면 뺀 것으로 적고 true(v2.94.2 — 예외가 너무 넓어져도 결과표 「예외로 뺀 수」 로 보이게) */
  const exempt = (el: Element, kind: string, detail: string) => {
    if (!EXEMPT.some((x) => x.kinds.includes(kind) && el.matches(x.sel))) return false;
    issues.push({ kind, detail, exempt: true });
    return true;
  };

  // 1. 같은 줄 높이
  const controls = [...document.querySelectorAll('button, input:not([type=checkbox]):not([type=radio]):not([type=range]), select, [role=radiogroup]')]
    // 칸 상자(숫자 칸 · 단위 칸 — 재는 이름 `data-size` 가 바깥 상자에)는 상자째 잰다(안쪽 입력은 테두리만큼 작다)
    .map((el) => (el.tagName === 'INPUT' && el.parentElement?.hasAttribute('data-size') ? el.parentElement! : el))
    .filter((el) => visible(el) && !offscreen(el))
    // 버튼은 단추 종류(`data-size` — 공통 9-1 · v2.94.0)가 있는 공용 단추만(목록 줄 · 카드는 제외), 묶음 버튼 안의 칸은 묶음 하나로 잰다
    .filter((el) => el.tagName !== 'BUTTON' || (el.hasAttribute('data-size') && !el.closest('[role=radiogroup]')));
  /** 단추 종류 — 종류마다 높이가 다르다(9-1 · 보통 32 · 작은 28 …) · 같은 종류끼리만 높이를 견준다 */
  const sizeKind = (el: Element) => el.getAttribute('data-size') ?? el.closest('[data-size]')?.getAttribute('data-size') ?? el.tagName;
  // 부모가 달라도 **눈으로 한 줄**이면 같은 줄이다 — 같은 창·구역 안에서 세로 가운데가 6px 안이고 옆 칸과 32px 안으로 붙어 있는 것끼리 묶는다
  const byArea = new Map<Element, Element[]>();
  for (const el of controls) {
    const area = el.closest('[role=dialog], section, header, nav, main, aside') ?? document.body;
    byArea.set(area, [...(byArea.get(area) ?? []), el]);
  }
  for (const [, els] of byArea) {
    if (els.length < 2) continue;
    const sorted = els
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .sort((x, y) => x.r.top + x.r.height / 2 - (y.r.top + y.r.height / 2) || x.r.left - y.r.left);
    const lines: { el: Element; r: DOMRect }[][] = [];
    for (const it of sorted) {
      const mid = it.r.top + it.r.height / 2;
      const line = lines.find((g) => Math.abs(g[0].r.top + g[0].r.height / 2 - mid) < 6);
      if (line) line.push(it);
      else lines.push([it]);
    }
    for (const line of lines) {
      line.sort((x, y) => x.r.left - y.r.left);
      // 가로로 32px 넘게 떨어지면 다른 묶음(같은 높이의 다른 구역)
      let run = [line[0]];
      const flush = () => {
        if (run.length < 2) return;
        for (const k of new Set(run.map((e) => sizeKind(e.el)))) {
          const same = run.filter((e) => sizeKind(e.el) === k);
          if (same.length < 2) continue;
          const hs = same.map((e) => Math.round(e.r.height));
          if (Math.max(...hs) - Math.min(...hs) > 1) issues.push({ kind: '같은 줄 높이', detail: same.map((e, i) => `${label(e.el)}=${hs[i]}`).join(' · ') });
        }
      };
      for (let i = 1; i < line.length; i++) {
        if (line[i].r.left - line[i - 1].r.right > 32) {
          flush();
          run = [line[i]];
        } else run.push(line[i]);
      }
      flush();
    }
  }

  // 2. 폼 줄(FormRow) — 같은 묶음(창·구역) 안에서 (기준표 「폼 줄 · 입력칸」)
  //    칸 오른쪽 끝 0px · 단위 열 왼쪽 끝 0px · 설명 시작점 0px · 숫자 칸 폭 = 종류 변수(short 64 · long 128 · fill 값 칸 폭) · 이름 넘침 0
  const groups = new Map<Element, Element[]>();
  for (const row of document.querySelectorAll('[data-formrow]')) {
    if (!visible(row)) continue;
    const g = row.closest('[role=dialog], section, main') ?? document.body;
    groups.set(g, [...(groups.get(g) ?? []), row]);
  }
  const spread = (xs: number[]) => (xs.length < 2 ? 0 : Math.max(...xs) - Math.min(...xs));
  for (const [, rows] of groups) {
    const cellRight: number[] = [];
    const unitLeft: number[] = [];
    const hintLeft: number[] = [];
    for (const row of rows) {
      const cell = row.querySelector('[data-formrow-value]');
      // 감싼 요소가 아니라 **보이는 조작 요소 자체**의 오른쪽 끝(숫자 칸은 칸 상자) — 감싼 span 에 빈 단위 자리가 남아 있으면 그 폭이 끝으로 잡혀 어긋남을 놓쳤다
      const ctrls = cell
        ? [...cell.querySelectorAll('input:not([type=checkbox]):not([type=radio]), select, [role=radiogroup], label, button')]
            .map((c) => (c.tagName === 'INPUT' ? c.parentElement! : c))
            .filter((c) => visible(c) && !c.closest('ul')) // 열린 검색 목록(떠 있는 층)의 버튼은 칸이 아니다
        : [];
      if (ctrls.length) cellRight.push(Math.max(...ctrls.map((c) => Math.round(c.getBoundingClientRect().right))));
      const unit = row.querySelector('[data-formrow-unit]');
      if (unit && visible(unit)) unitLeft.push(Math.round(unit.getBoundingClientRect().left));
      const hint = row.querySelector('[data-formrow-hint]');
      if (hint && visible(hint)) hintLeft.push(Math.round(hint.getBoundingClientRect().left));
      const lab = row.querySelector('label');
      if (lab && (lab as HTMLElement).scrollWidth > (lab as HTMLElement).clientWidth + 1)
        issues.push({ kind: '입력칸 끝 맞춤', detail: `이름이 이름 칸을 넘침 — 「${label(lab)}」` });
      for (const box of cell?.querySelectorAll('input[type=number], input[inputmode=decimal]') ?? []) {
        const w = Math.round(box.parentElement!.getBoundingClientRect().width);
        if (![64, 128, Math.round(cell!.getBoundingClientRect().width)].includes(w)) issues.push({ kind: '입력칸 끝 맞춤', detail: `숫자 칸 폭 ${w}px — 종류 변수(64·128 · 값 칸 채움)와 다름 「${label(row.querySelector('label') ?? row)}」` });
      }
    }
    const dr = spread(cellRight);
    const du = spread(unitLeft);
    const dh = spread(hintLeft);
    if (dr > 0 || du > 0 || dh > 0) issues.push({ kind: '입력칸 끝 맞춤', detail: `${rows.length}줄 — 칸 오른쪽 끝 차이 ${dr}px · 단위 열 ${du}px · 설명 시작 ${dh}px` });
  }

  // 3. 넘침·잘림
  for (const el of document.querySelectorAll('body *')) {
    if (!visible(el) || offscreen(el)) continue;
    const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
    if (!hasText) continue;
    // 화면 읽기용으로만 남긴 글(`sr-only` — 1 × 1 로 잘라 숨김 · v2.89.0 1280 이상 화면 안 제목)은 보이는 글이 아니다
    if (el.closest('.sr-only')) continue;
    const cs = getComputedStyle(el);
    const he = el as HTMLElement;
    if (!(cs.overflowX === 'hidden' || cs.overflowX === 'clip') || he.scrollWidth <= he.clientWidth + 1) continue;
    // 말줄임(…)도 센다 — 「글자를 줄이거나 말줄임으로 숨기지 않는다」. 다만 긴 종목명·문장처럼 의도한 말줄임이 있어 따로 센다
    const ellipsis = cs.textOverflow === 'ellipsis' || /truncate|line-clamp/.test(he.className);
    if (ellipsis && exempt(el, '말줄임', `${label(el)} (${he.scrollWidth}>${he.clientWidth})`)) continue;
    issues.push({ kind: ellipsis ? '말줄임' : '글자 잘림', detail: `${label(el)} (${he.scrollWidth}>${he.clientWidth})` });
  }

  // 4. 겹침 — 일반 흐름의 형제끼리
  for (const parent of document.querySelectorAll('body *')) {
    const kids = [...parent.children].filter((c) => {
      if (!visible(c) || offscreen(c)) return false;
      const cs = getComputedStyle(c);
      return cs.position !== 'absolute' && cs.position !== 'fixed' && cs.position !== 'sticky' && cs.float === 'none';
    });
    if (kids.length < 2 || kids.length > 60) continue;
    if (parent.closest('.tv-lightweight-charts, canvas, svg, table')) continue;
    const pcs = getComputedStyle(parent);
    if (pcs.display === 'grid' && pcs.gridTemplateAreas !== 'none') continue;
    const rects = kids.map((k) => k.getBoundingClientRect());
    for (let i = 0; i < rects.length; i++)
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i];
        const b = rects[j];
        const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (ox > 2 && oy > 2) issues.push({ kind: '겹침', detail: `${label(kids[i])} ↔ ${label(kids[j])} (${Math.round(ox)}×${Math.round(oy)})` });
      }
  }

  // 5. 목록 줄 사이 간격
  for (const list of document.querySelectorAll('[data-list]')) {
    if (!visible(list)) continue;
    const kids = [...list.children].filter((c) => visible(c) && getComputedStyle(c).position !== 'absolute');
    for (let i = 1; i < kids.length; i++) {
      const gap = kids[i].getBoundingClientRect().top - kids[i - 1].getBoundingClientRect().bottom;
      if (gap < 3.5 && gap > -1) {
        issues.push({ kind: '목록 줄 간격', detail: `${label(list.closest('section, nav, [role=dialog]') ?? list)}: ${label(kids[i - 1])}→${label(kids[i])} ${gap.toFixed(1)}px` });
        break;
      }
    }
  }

  // 6. 글자 크기
  const sizes = new Map<number, string>();
  for (const el of document.querySelectorAll('body *')) {
    if (!visible(el) || offscreen(el)) continue;
    const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
    if (!hasText || (el as HTMLElement).style.fontSize) continue;
    const fs = Math.round(parseFloat(getComputedStyle(el).fontSize) * 10) / 10;
    if (![13, 14, 16, 18].includes(fs) && !sizes.has(fs)) sizes.set(fs, label(el));
  }
  for (const [fs, ex] of sizes) issues.push({ kind: fs < 13 ? '13px 미만' : '기준표 밖 크기', detail: `${fs}px 예: ${ex}` });

  // 7. 화면 폭 — 가운데로 좁힌 넓은 상자
  for (const el of document.querySelectorAll('body *')) {
    if (!visible(el) || offscreen(el) || el.closest('[role=dialog]')) continue;
    const cs = getComputedStyle(el);
    if (cs.maxWidth === 'none') continue;
    const ml = parseFloat(cs.marginLeft);
    const mr = parseFloat(cs.marginRight);
    const w = el.getBoundingClientRect().width;
    if (w > 500 && ml > 24 && Math.abs(ml - mr) < 2) issues.push({ kind: '화면 폭 좁힘', detail: `${label(el)} 폭 ${Math.round(w)}px · 좌우 ${Math.round(ml)}px` });
  }
  // 9. 표 숫자 칸 벌어짐 — 숫자 칸은 내용 폭 + 고정 여백. 칸 폭이 내용보다 64px 넘게 넓으면 남는 폭이 숫자 칸으로 간 것이다
  const NUM = /^[−+\-]?[₩$]?[−+\-]?[\d,.]+(%|%p|억|조|만|주|일|회|R)?$|^—$/;
  for (const table of document.querySelectorAll('table')) {
    if (!visible(table) || offscreen(table) || table.getBoundingClientRect().width < 600) continue;
    const rows = [...table.querySelectorAll('tbody tr')].filter((r) => r.children.length > 1).slice(0, 30);
    if (rows.length < 2) continue;
    const head = table.querySelector('thead tr');
    const cols = Math.max(...rows.map((r) => r.children.length));
    for (let c = 0; c < cols; c++) {
      const cells = rows.map((r) => r.children[c] as HTMLTableCellElement | undefined).filter((x): x is HTMLTableCellElement => !!x && x.colSpan === 1);
      const texts = cells.map((x) => x.innerText.trim()).filter(Boolean);
      if (texts.length < 2 || texts.filter((t) => NUM.test(t.replace(/\s/g, ''))).length < texts.length * 0.8) continue;
      let slack = Infinity;
      for (const cell of cells) {
        const range = document.createRange();
        range.selectNodeContents(cell);
        const content = range.getBoundingClientRect().width;
        const cs = getComputedStyle(cell);
        slack = Math.min(slack, cell.getBoundingClientRect().width - content - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight));
      }
      if (slack > 64) {
        const name = (head?.children[c] as HTMLElement | undefined)?.innerText.trim() || `${c + 1}번째 칸`;
        issues.push({ kind: '표 숫자 칸 벌어짐', detail: `${label(table.closest('section, main, [role=dialog]') ?? table)} · 「${name}」 칸이 내용보다 ${Math.round(slack)}px 넓음` });
      }
    }
  }
  // 10. 탭 줄 · 내용 왼쪽 끝 — 탭 줄(role=tablist)의 첫 탭 왼쪽과, 같은 영역에서 그 다음에 오는 내용의 첫 요소 왼쪽이 같아야 한다
  const firstLeaf = (root: Element): Element | null => {
    let el: Element | null = root;
    for (let d = 0; el && d < 12; d++) {
      const kids: Element[] = [...el.children].filter((c) => visible(c) && getComputedStyle(c).position !== 'absolute' && getComputedStyle(c).position !== 'fixed');
      const hasOwnText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
      // 바탕색이 있는 상자(카드·안내 상자)는 상자의 왼쪽 끝으로 잰다 — 상자 안 글자의 안쪽 여백은 상자의 일이다
      const bg = getComputedStyle(el).backgroundColor;
      const boxed = el !== root && bg !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(bg);
      if (boxed || hasOwnText || !kids.length || /^(BUTTON|INPUT|SELECT|TEXTAREA|TABLE|svg|CANVAS|IMG)$/i.test(el.tagName) || el.getAttribute('role') === 'tablist') return el;
      el = kids[0];
    }
    return el;
  };
  for (const tl of document.querySelectorAll('[role=tablist]')) {
    if (!visible(tl) || offscreen(tl) || tl.closest('[data-measure-skip]')) continue;
    const firstTab = [...tl.children].find((c) => visible(c));
    if (!firstTab) continue;
    const tabLeft = firstTab.getBoundingClientRect().left;
    let node: Element = tl;
    for (let up = 0; up < 4 && node.parentElement; up++) {
      const parent: Element = node.parentElement;
      const sibs = [...parent.children];
      // 탭 줄과 같은 줄(옆)에 있는 것(오른쪽 끝 배지·버튼)은 내용이 아니다 — 탭 줄 **아래**에서 시작하는 첫 요소
      const tlBottom = tl.getBoundingClientRect().bottom;
      const next = sibs
        .slice(sibs.indexOf(node) + 1)
        .find((c) => visible(c) && !['absolute', 'fixed'].includes(getComputedStyle(c).position) && c.getBoundingClientRect().top >= tlBottom - 1);
      if (next) {
        const leaf = firstLeaf(next);
        if (leaf && visible(leaf)) {
          const cs = getComputedStyle(leaf);
          // 가운데 정렬한 안내(빈 화면 등)는 왼쪽 끝 대상이 아니다
          if (cs.textAlign !== 'center' && !leaf.closest('.text-center, .justify-center')) {
            const d = Math.round(leaf.getBoundingClientRect().left - tabLeft);
            if (Math.abs(d) > 1)
              issues.push({ kind: '탭·내용 왼쪽 끝', detail: `「${label(firstTab)}」 탭 줄 ↔ 「${label(leaf)}」 ${d > 0 ? '+' : ''}${d}px` });
          }
        }
        break;
      }
      node = parent;
    }
  }

  // 11. 숫자 입력칸 — 스피너 없음 · 같은 묶음(창·구역)의 FormRow 숫자 오른쪽 끝 0px
  const numGroups = new Map<Element, HTMLInputElement[]>();
  for (const inp of document.querySelectorAll<HTMLInputElement>('input[type=number], input[inputmode=decimal], input[inputmode=numeric]')) {
    if (!visible(inp) || offscreen(inp)) continue;
    if (inp.type === 'number' && getComputedStyle(inp).appearance !== 'textfield') issues.push({ kind: '숫자 입력칸', detail: `스피너 있음 — ${inp.getAttribute('aria-label') ?? inp.name ?? '입력칸'}` });
    const row = inp.closest('[data-formrow-value]');
    if (!row) continue;
    const g = row.closest('[role=dialog], section, main') ?? document.body;
    numGroups.set(g, [...(numGroups.get(g) ?? []), inp]);
  }
  for (const [, ins] of numGroups) {
    if (ins.length < 2) continue;
    const rights = ins.map((i) => {
      const r = i.getBoundingClientRect();
      return Math.round(r.right - parseFloat(getComputedStyle(i).paddingRight));
    });
    const d = Math.max(...rights) - Math.min(...rights);
    if (d > 0) issues.push({ kind: '숫자 입력칸', detail: `숫자 오른쪽 끝 차이 ${d}px (${ins.length}칸)` });
  }

  // 12·13. 화면 글자의 숫자 표기 — 4자리 이상 쉼표 없음 · 하이픈 음수
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seenNum = new Set<string>();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement;
    const text = n.textContent ?? '';
    if (!el || !text.trim() || !visible(el) || offscreen(el) || el.closest('pre, code, textarea, script, style, [data-measure-skip], .tv-lightweight-charts')) continue;
    // 날짜·시각·버전·연도를 먼저 지운다(쉼표를 붙이지 않는 숫자)
    const cleaned = text
      .replace(/\d{4}-\d{2}-\d{2}|\d{4}\.\s?\d{1,2}\.\s?\d{1,2}\.?|\d{2}:\d{2}(:\d{2})?|v\d+\.\d+\.\d+|\b(19|20)\d{2}(?=년|\b)/g, ' ')
      .replace(/\(\d{6}\)|\b[0-9][0-9A-Z]{5}\b(?=\s*$)|포트 \d+/g, ' ');
    const trimmed = text.trim();
    // 종목 코드만 적힌 칸(티커 자리 — 6자리 코드)은 제외
    if (/^[0-9][0-9A-Z]{5}$/.test(trimmed)) continue;
    const big = cleaned.match(/(?<![\d.,])\d{4,}(?![\d,])/);
    if (big && !seenNum.has('c' + trimmed)) {
      seenNum.add('c' + trimmed);
      issues.push({ kind: '쉼표 없는 큰 수', detail: `${big[0]} — 「${trimmed.slice(0, 30)}」` });
    }
    const hy = cleaned.match(/(^|[\s(:·\[/])-\$?₩?\d/);
    if (hy && !seenNum.has('h' + trimmed)) {
      seenNum.add('h' + trimmed);
      issues.push({ kind: '하이픈 음수', detail: `「${trimmed.slice(0, 30)}」` });
    }
  }

  // 14. 같은 표 열 안에서 소수 자릿수 다름
  for (const table of document.querySelectorAll('table')) {
    // 줄마다 다른 값을 담는 설정표(`data-rows-differ` — 판단 기준 숫자표)는 열의 자릿수가 섞이는 게 맞다
    if (!visible(table) || offscreen(table) || table.closest('[data-measure-skip]') || table.hasAttribute('data-rows-differ')) continue;
    const rows = [...table.querySelectorAll('tbody tr')].filter((r) => r.children.length > 1).slice(0, 40);
    const cols = rows.length ? Math.max(...rows.map((r) => r.children.length)) : 0;
    const head = table.querySelector('thead tr');
    for (let c = 0; c < cols; c++) {
      const decs = new Set<number>();
      let anyDec = false;
      for (const r of rows) {
        const cell = r.children[c] as HTMLElement | undefined;
        const t = cell?.innerText.trim().split('\n')[0] ?? '';
        const m = t.match(/^[−+\-]?[₩$]?[−+\-]?[\d,]+(\.(\d+))?(%|%p)?$/);
        if (!m) continue;
        if (m[2]) anyDec = true;
        decs.add(m[2]?.length ?? 0);
      }
      if (anyDec && decs.size > 1) {
        const name = (head?.children[c] as HTMLElement | undefined)?.innerText.trim() || `${c + 1}번째 칸`;
        issues.push({ kind: '소수 자릿수', detail: `「${name}」 칸: 소수 ${[...decs].sort().join('·')}자리가 섞임` });
      }
    }
  }
  // 15. 날짜 표기 — 오전/오후 시각 · 「2026. 9. 3.」 형식이 화면에 남아 있으면 안 된다(형식 `2026-10-08 14:30`)
  const dw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seenDate = new Set<string>();
  for (let n = dw.nextNode(); n; n = dw.nextNode()) {
    const el = n.parentElement;
    const text = n.textContent ?? '';
    if (!el || !text.trim() || !visible(el) || offscreen(el) || el.closest('pre, code, textarea, [data-measure-skip]')) continue;
    if (/(오전|오후)\s?\d{1,2}:\d{2}|\d{4}\.\s?\d{1,2}\.\s?\d{1,2}\./.test(text) && !seenDate.has(text.trim())) {
      seenDate.add(text.trim());
      issues.push({ kind: '날짜 표기', detail: `「${text.trim().slice(0, 40)}」` });
    }
  }
  // 16. 차트 축 숫자 잘림 — 칸(pane)이 여럿인 차트(가격 · 거래량 · 지표)의 오른쪽 축 글자가 칸 위아래 끝에 닿으면(잘려서 옆 칸 숫자와 맞붙음).
  //     축 글자는 캔버스라 글자 상자가 없다 — 오른쪽 축 캔버스에서 축 글자색(회색) 점이 있는 줄을 찾아 첫 줄 · 끝 줄이 칸 끝에 닿는지 본다.
  //     현재가 상자(초록 · 빨강 바탕 · 흰 글자)는 회색이 아니라 빠진다. 마지막 줄(tr)은 시간 축이라 뺀다.
  document.querySelectorAll('.tv-lightweight-charts').forEach((root) => {
    if (!visible(root) || offscreen(root)) return;
    const paneRows = [...root.querySelectorAll('tr')].filter((tr) => tr.children.length >= 3).slice(0, -1);
    if (paneRows.length < 2) return;
    paneRows.forEach((tr, pi) => {
      const cv = tr.children[tr.children.length - 1].querySelector('canvas');
      const h = cv?.height ?? 0;
      const w = cv?.width ?? 0;
      if (!cv || h < 2 || w < 2) return;
      const data = cv.getContext('2d')?.getImageData(0, 0, w, h).data;
      if (!data) return;
      const scale = h / Math.max(1, cv.getBoundingClientRect().height);
      const inkRow = (y: number) => {
        for (let x = Math.ceil(4 * scale); x < w; x++) {
          const i = (y * w + x) * 4;
          if (Math.abs(data[i] - data[i + 1]) < 12 && Math.abs(data[i + 1] - data[i + 2]) < 12 && data[i] > 60 && data[i] < 200) return true;
        }
        return false;
      };
      const edge = Math.max(1, Math.round(scale));
      const top = [...Array(edge).keys()].some((y) => inkRow(y));
      const bottom = [...Array(edge).keys()].some((y) => inkRow(h - 1 - y));
      if (top || bottom) issues.push({ kind: '차트 축 숫자 잘림', detail: `${label(root.closest('section, main') ?? root)} · ${pi + 1}번째 칸 ${top ? '위' : ''}${top && bottom ? ' · ' : ''}${bottom ? '아래' : ''} 끝(칸 높이 ${Math.round(h / scale)}px)` });
    });
  });
  /*
   * 20 · 21. 가운데 맞춤(v2.93.1 · 공통 화면부품 0절 「가운데 맞춤」 · 「한 줄 세로 가운데」 · 사용자 결정 2026-12-14) — 허용 차이 1px.
   * - 20 「글 가운데」: 단추 · 아이콘 단추 · 탭 칸 · 고르기 단추 · 칩 · 딱지(바탕이 있는 작은 글 상자) 안의 글(+ 아이콘 한 묶음) 상자 중심과
   *   그 요소 상자 중심의 차이 — 위아래는 모두 · 좌우는 가운데로 놓는 요소(가운데 정렬)만. 왼쪽 정렬 목록 줄 단추는 좌우를 재지 않는다.
   * - 21 「한 줄 세로 가운데」: 가로로 늘어선 한 줄(가로 flex · 자식이 모두 48px 이하) 안에서 단추 · 입력칸 · 딱지 · 아이콘 · 글의 세로 중심 차이.
   *   바탕 · 테두리가 보이는 상자(단추 · 딱지 · 입력칸 · 아이콘)는 상자 중심, 맨 글은 글 상자 중심으로 잰다.
   *   글자 크기만 다른 글끼리(단추 · 아이콘이 없는 줄)는 밑선 맞춤을 써도 된다(공통 0절) — 재지 않는다.
   */
  const CENTER_TOL = 1.01;
  const contentBox = (el: Element): DOMRect | null => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5);
    if (!rects.length) return null;
    const left = Math.min(...rects.map((r) => r.left));
    const right = Math.max(...rects.map((r) => r.right));
    const top = Math.min(...rects.map((r) => r.top));
    const bottom = Math.max(...rects.map((r) => r.bottom));
    return new DOMRect(left, top, right - left, bottom - top);
  };
  /** 글 첫 줄 상자 — 맨 위 줄에 놓인 글 조각(아래 줄과 겹치지 않는 것)만 합친다 */
  const firstLine = (el: Element): DOMRect | null => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5);
    if (!rects.length) return null;
    const top = Math.min(...rects.map((r) => r.top));
    const firstBottom = Math.min(...rects.filter((r) => r.top - top < 2).map((r) => r.bottom));
    const line = rects.filter((r) => r.top < firstBottom - 2);
    const t = Math.min(...line.map((r) => r.top));
    const b = Math.max(...line.map((r) => r.bottom));
    return new DOMRect(0, t, 0, b - t);
  };
  const paintedBox = (el: Element) => {
    const cs = getComputedStyle(el);
    const bg = cs.backgroundColor;
    const hasBg = bg !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(bg);
    const hasBorder = ['Top', 'Right', 'Bottom', 'Left'].some((s) => parseFloat(cs.getPropertyValue(`border-${s.toLowerCase()}-width`)) > 0 && cs.getPropertyValue(`border-${s.toLowerCase()}-style`) !== 'none');
    return hasBg || hasBorder;
  };
  const singleLine = (el: Element, box: DOMRect) => {
    const lh = parseFloat(getComputedStyle(el).lineHeight) || parseFloat(getComputedStyle(el).fontSize) * 1.5;
    return box.height <= lh * 1.6;
  };
  const centerTargets = new Set<Element>();
  for (const el of document.querySelectorAll('button, [role=tab], [role=radio], [data-badge]')) centerTargets.add(el);
  // 딱지 · 알약 — 바탕이 있는 작은 글 상자(부품 `Badge` 밖에서 직접 만든 「현재 계좌」 같은 꼬리표도)
  for (const el of document.querySelectorAll('span, div, p')) {
    if (el.closest('button, [role=tab], [role=radio], table thead')) continue;
    const r = el.getBoundingClientRect();
    if (r.height > 28 || r.height < 12 || r.width > 160 || r.width < 12) continue;
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())) continue;
    if ([...el.children].some((c) => !['SPAN', 'svg', 'B', 'STRONG', 'EM'].includes(c.tagName))) continue;
    const cs = getComputedStyle(el);
    if (parseFloat(cs.borderTopLeftRadius) < 2 || !paintedBox(el)) continue;
    centerTargets.add(el);
  }
  for (const el of centerTargets) {
    if (!visible(el) || offscreen(el) || el.closest('[data-measure-skip], .tv-lightweight-charts, [data-reorder-ghost]')) continue;
    const box = el.getBoundingClientRect();
    if (box.height > 48) continue; // 큰 줄 단추(목록 카드 · 줄 전체 단추)는 단추 모양 요소가 아니다
    const he = el as HTMLElement;
    if (he.scrollWidth > he.clientWidth + 1) continue; // 말줄임 · 넘침은 3번이 센다
    const inner = contentBox(el);
    if (!inner || !singleLine(el, inner)) continue;
    const cs = getComputedStyle(el);
    const dy = inner.top + inner.height / 2 - (box.top + box.height / 2);
    const flexCentered = /flex/.test(cs.display) && cs.justifyContent === 'center';
    const textCentered = !/flex|grid/.test(cs.display) && cs.textAlign === 'center';
    const shrinkWrapped = box.width <= inner.width + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth) + 1;
    const horizontal = flexCentered || textCentered || (shrinkWrapped && el.tagName !== 'BUTTON') || el.getAttribute('role') === 'radio';
    const dx = horizontal ? inner.left + inner.width / 2 - (box.left + box.width / 2) : 0;
    if (Math.abs(dy) > CENTER_TOL || Math.abs(dx) > CENTER_TOL)
      issues.push({ kind: '글 가운데', detail: `「${label(el)}」 ${Math.round(box.width)}×${Math.round(box.height)} — 위아래 ${dy > 0 ? '+' : ''}${dy.toFixed(1)}px${horizontal ? ` · 좌우 ${dx > 0 ? '+' : ''}${dx.toFixed(1)}px` : ''}` });
  }
  const seenRow = new Set<string>();
  for (const row of document.querySelectorAll('body *')) {
    if (!visible(row) || offscreen(row) || row.closest('[data-measure-skip], .tv-lightweight-charts, svg, table thead, [data-reorder-ghost]')) continue;
    const cs = getComputedStyle(row);
    if (!/flex/.test(cs.display) || !cs.flexDirection.startsWith('row')) continue;
    const kids = [...row.children].filter((c) => {
      if (!visible(c)) return false;
      const ks = getComputedStyle(c);
      return ks.position !== 'absolute' && ks.position !== 'fixed';
    });
    if (kids.length < 2) continue;
    const boxes = kids.map((k) => k.getBoundingClientRect());
    if (boxes.some((b) => b.height > 48)) continue;
    const isControl = (k: Element) =>
      /^(BUTTON|INPUT|SELECT|svg|IMG)$/i.test(k.tagName) || k.matches('[role=tab], [role=radio], [role=radiogroup], [role=checkbox], [data-badge]') || (paintedBox(k) && k.getBoundingClientRect().height <= 32);
    if (!kids.some(isControl)) continue; // 글만 있는 줄 — 밑선 맞춤 허용
    const centers = kids.map((k, i) => {
      // 두 줄짜리 글 단추(바탕 · 테두리 없음 — 일정 줄의 「종목 이름 / 실적」)는 상자가 보이지 않는다 — 글처럼 아래에서 첫 줄로 잰다(v2.95.9)
      const textButton = k.tagName === 'BUTTON' && !paintedBox(k) && !!contentBox(k) && !singleLine(k, contentBox(k)!);
      if ((isControl(k) && !textButton) || !k.textContent?.trim()) return { el: k, y: boxes[i].top + boxes[i].height / 2 };
      // 여러 줄 글: 가운데 맞춤 줄(`items-center` — 단추 옆 줄바꿈된 안내)은 묶음 중심 · 그 밖(이름 + 설명 옆 체크 상자)은 **첫 줄** 중심
      const first = firstLine(k);
      if (!first) return { el: k, y: boxes[i].top + boxes[i].height / 2 };
      const inner = contentBox(k)!;
      const multi = inner.height > first.height + 2;
      if (multi && cs.alignItems === 'center') return { el: k, y: boxes[i].top + boxes[i].height / 2 };
      return { el: k, y: multi ? first.top + first.height / 2 : inner.top + inner.height / 2 };
    });
    // 가로로 줄이 바뀐(flex-wrap) 자식은 같은 줄끼리만 — 세로로 겹치는 것끼리 묶는다
    const lines: (typeof centers)[] = [];
    centers.forEach((c, i) => {
      const line = lines.find((g) => {
        const j = centers.indexOf(g[0]);
        return Math.min(boxes[i].bottom, boxes[j].bottom) - Math.max(boxes[i].top, boxes[j].top) > 2;
      });
      if (line) line.push(c);
      else lines.push([c]);
    });
    for (const line of lines) {
      if (line.length < 2) continue;
      const ys = line.map((c) => c.y);
      const d = Math.max(...ys) - Math.min(...ys);
      if (d <= CENTER_TOL) continue;
      const key = `${label(row)}|${d.toFixed(1)}`;
      if (seenRow.has(key)) continue;
      seenRow.add(key);
      const hi = line.reduce((a, b) => (a.y > b.y ? a : b));
      const lo = line.reduce((a, b) => (a.y < b.y ? a : b));
      issues.push({ kind: '한 줄 세로 가운데', detail: `「${label(row)}」 ${d.toFixed(1)}px — 「${label(lo.el)}」 ↔ 「${label(hi.el)}」` });
    }
  }
  // 17. 화면 가로 넘침(v2.73.0) — 문서 전체가 화면 폭보다 넓으면 폰 · 패드에서 화면이 옆으로 밀린다
  const docW = document.documentElement.scrollWidth;
  if (docW > innerWidth + 1) issues.push({ kind: '화면 가로 넘침', detail: `문서 폭 ${docW}px > 화면 ${innerWidth}px` });
  // 18 · 19. 손가락 화면 누르는 칸(v2.74.0) — 폰 · 패드 크기 + 손가락 화면에서만. 같은 묶음 단추(radiogroup) 안의 칸끼리는 한 부품이라 겹침을 세지 않는다
  if (innerWidth < 1280 && matchMedia('(pointer: coarse)').matches) {
    const MIN = 44;
    const hits: { el: Element; x: number; y: number; w: number; h: number }[] = [];
    const sel = 'button, a[href], [role="tab"], [role="radio"], [role="button"], [role="checkbox"], input:not([type="hidden"]), select, textarea';
    // v2.88.0 — 창 · 옆 판(`aria-modal`)이 떠 있으면 그 밖의 요소는 덮개 아래라 손가락이 닿지 않는다(덮개가 누름을 받음) — 세지 않는다.
    // 덮개 위에 따로 뜬 것(날짜 고르기 팝오버 등)은 그 자리 맨 위 요소가 자기라 그대로 센다.
    const modals = [...document.querySelectorAll('[aria-modal="true"]')].filter((m) => m.getClientRects().length > 0);
    const zOf = (m: Element) => Number(getComputedStyle(m).zIndex) || Number(getComputedStyle(m.parentElement ?? m).zIndex) || 0;
    const topModal = modals.reduce<Element | null>((t, m) => (!t || t.contains(m) || (!m.contains(t) && zOf(m) >= zOf(t)) ? m : t), null);
    const behindModal = (el: Element, r: DOMRect) => {
      // 창이 겹쳐 떠 있으면 맨 위 창 안만 그대로 센다(v2.95.0 — 관심 목록 판 위에 뜬 관리 창 뒤의 줄이 겹침으로 잡혔다)
      if (!modals.length || topModal!.contains(el)) return false;
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !(top && (top === el || el.contains(top)));
    };
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      if ((el as HTMLButtonElement).disabled || el.closest('[inert], [aria-hidden="true"], [data-floating]')) continue;
      const r = el.getBoundingClientRect();
      if (behindModal(el, r)) continue;
      if (r.width < 1 || r.height < 1 || r.right <= 0 || r.left >= innerWidth || getComputedStyle(el).visibility === 'hidden') continue;
      const after = getComputedStyle(el, '::after');
      const on = after.content !== 'none' && after.content !== 'normal' && after.position === 'absolute';
      const w = Math.max(r.width, on ? parseFloat(after.width) || 0 : 0);
      const h = Math.max(r.height, on ? parseFloat(after.height) || 0 : 0);
      hits.push({ el, x: r.left + r.width / 2 - w / 2, y: r.top + r.height / 2 - h / 2, w, h });
      if (Math.min(w, h) < MIN - 0.5 && !exempt(el, '누르는 칸 44 미만', `${label(el)} ${Math.round(w)}×${Math.round(h)}`)) issues.push({ kind: '누르는 칸 44 미만', detail: `${label(el)} ${Math.round(w)}×${Math.round(h)}` });
    }
    /*
     * v2.91.0 — 겹침은 **보이는 부분끼리만** 잰다: 스크롤 · 잘림 상자(overflow ≠ visible) 밖으로 밀려 가려진 부분은 손가락이 닿지 않는다
     * (창 몸이 스크롤되고 아래 단추 줄이 따로 있는 창 — 단추 줄 밑으로 밀린 입력 칸이 [취소] 와 겹친다고 잡혔다).
     * 크기(44 미만)는 지금처럼 잘리기 전 칸으로 잰다.
     */
    const visibleHit = (hit: { el: Element; x: number; y: number; w: number; h: number }) => {
      let x1 = hit.x;
      let y1 = hit.y;
      let x2 = hit.x + hit.w;
      let y2 = hit.y + hit.h;
      for (let p = hit.el.parentElement; p && p !== document.documentElement; p = p.parentElement) {
        const cs = getComputedStyle(p);
        if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
        const c = p.getBoundingClientRect();
        if (cs.overflowX !== 'visible') {
          x1 = Math.max(x1, c.left);
          x2 = Math.min(x2, c.right);
        }
        if (cs.overflowY !== 'visible') {
          y1 = Math.max(y1, c.top);
          y2 = Math.min(y2, c.bottom);
        }
      }
      return { ...hit, x: x1, y: y1, w: Math.max(0, x2 - x1), h: Math.max(0, y2 - y1) };
    };
    hits.splice(0, hits.length, ...hits.map(visibleHit).filter((t) => t.w > 0 && t.h > 0));
    for (let i = 0; i < hits.length; i++) {
      for (let j = i + 1; j < hits.length; j++) {
        const a = hits[i];
        const b = hits[j];
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
        const g = a.el.closest('[role="radiogroup"]');
        if (g && g === b.el.closest('[role="radiogroup"]')) continue;
        // v2.95.0 — 버튼에 붙어 뜨는 창(`ui/Popover`)과 그 아래 가려진 화면은 다른 층이라 겹침이 아니다(창 안끼리 · 화면끼리는 그대로 잰다)
        if (a.el.closest('[data-popover]') !== b.el.closest('[data-popover]')) continue;
        const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        if (ox > 2 && oy > 2) issues.push({ kind: '누르는 칸 겹침', detail: `${label(a.el)} ↔ ${label(b.el)} (${Math.round(ox)}×${Math.round(oy)})` });
      }
    }
  }
  return issues;
}

/** 장면 하나의 결과 — `exempted` = 예외 목록으로 뺀 것(고칠 곳 아님 · v2.94.2) */
export interface SceneResult {
  size: string;
  name: string;
  issues: { kind: string; detail: string }[];
  exempted: { kind: string; detail: string }[];
  console: string[];
}

const KINDS = ['같은 줄 높이', '입력칸 끝 맞춤', '글자 잘림', '말줄임', '겹침', '목록 줄 간격', '13px 미만', '기준표 밖 크기', '화면 폭 좁힘', '표 숫자 칸 벌어짐', '탭·내용 왼쪽 끝', '숫자 입력칸', '쉼표 없는 큰 수', '하이픈 음수', '소수 자릿수', '날짜 표기'];
KINDS.push('화면 가로 넘침'); // v2.73.0
KINDS.push('누르는 칸 44 미만', '누르는 칸 겹침'); // v2.74.0 — 손가락 화면(폰 · 패드 크기)에서만 잰다
KINDS.push('글 가운데', '한 줄 세로 가운데'); // v2.93.1 — 공통 0절 가운데 맞춤 · 허용 1px

/** 뺀 것 항목별 — 「누르는 칸 44 미만 3 · 말줄임 2」(없으면 빈 글) */
export function exemptBreakdown(exempted: { kind: string }[]): string {
  const by = new Map<string, number>();
  for (const e of exempted) by.set(e.kind, (by.get(e.kind) ?? 0) + 1);
  return [...by].map(([k, n]) => `${k} ${n}`).join(' · ');
}

/**
 * 결과표(`report-<폭>.md`) 줄들 — 장면마다 항목별 고칠 곳 · 콘솔 오류 · **예외로 뺀 수**(합 + 항목별 · v2.94.2) · 표 맨 아래 합 줄.
 * 머리에 잰 범위(`ONLY` 값이 있으면 「범위: ONLY=… · 장면 N개」 · 없으면 「범위: 전체 장면 N개」 — v2.94.4).
 * 예외(`measure` 의 `EXEMPT`)가 너무 넓어져 고칠 곳을 가리면 이 칸 수가 늘어 보인다.
 */
export function reportLines(all: SceneResult[], sizes: { w: number; h: number }[], base: string, only?: string): string[] {
  const scenes = all.length / sizes.length;
  const md: string[] = [
    `# 디자인 숫자 측정 — ${CHANGELOG[0].version}`,
    '',
    `- 측정: ${new Date().toISOString()} · ${base} · 맥 크롬(Playwright) · ${sizes.map((s) => `${s.w}×${s.h}`).join(' · ')}`,
    `- 범위: ${only ? `ONLY=${only} · 장면 ${scenes}개` : `전체 장면 ${scenes}개`}`,
    `- 화면 ${scenes}개 × 크기 ${sizes.length} · 캡처는 같은 폴더의 ${sizes.map((s) => `${s.w}/`).join(' · ')}`,
    '- 「예외로 뺀 수」 = 예외 목록(`designCheck.ts` `measure` 의 `EXEMPT`)에 맞아 재지 않은 것(고칠 곳에 세지 않음) — 합(항목별)',
    '',
    `| 크기 | 화면 | ${KINDS.join(' | ')} | 콘솔 오류 | 예외로 뺀 수 |`,
    `|---|---|${KINDS.map(() => '---').join('|')}|---|---|`,
  ];
  const exemptCell = (ex: { kind: string }[]) => (ex.length ? `${ex.length}(${exemptBreakdown(ex)})` : '0');
  for (const r of all) {
    const cnt = (k: string) => r.issues.filter((i) => i.kind === k).length;
    md.push(`| ${r.size} | ${r.name} | ${KINDS.map((k) => (cnt(k) ? `**${cnt(k)}**` : '맞음')).join(' | ')} | ${r.console.length ? `**${r.console.length}**` : '0'} | ${exemptCell(r.exempted)} |`);
  }
  const sum = (k: string) => all.reduce((n, r) => n + r.issues.filter((i) => i.kind === k).length, 0);
  const consoleSum = all.reduce((n, r) => n + r.console.length, 0);
  md.push(`| 합 | 장면 ${all.length} | ${KINDS.map((k) => (sum(k) ? `**${sum(k)}**` : '0')).join(' | ')} | ${consoleSum ? `**${consoleSum}**` : '0'} | ${exemptCell(all.flatMap((r) => r.exempted))} |`);
  md.push('', '## 고칠 곳 상세', '');
  for (const r of all) {
    if (!r.issues.length && !r.console.length) continue;
    md.push(`### ${r.size} · ${r.name}`);
    for (const i of r.issues) md.push(`- [${i.kind}] ${i.detail}`);
    for (const c of r.console) md.push(`- [콘솔 오류] ${c}`);
    md.push('');
  }
  return md;
}

/**
 * v2.94.3 — 결과표 · 결과 JSON 을 **잰 크기마다** `report-<폭>.md` · `result-<폭>.json` 으로 쓴다(한 번에 여러 크기를 재도 크기마다 하나씩).
 * 같은 폴더에 크기마다 따로 돌려도(`SIZES=402x874` 한 번 · `SIZES=1440x900` 한 번) 서로 덮어쓰지 않는다. 쓴 결과표 경로들을 돌려준다.
 */
export function writeReports(out: string, all: SceneResult[], sizes: { w: number; h: number }[], base: string, only?: string): string[] {
  const files: string[] = [];
  for (const size of sizes) {
    const rows = all.filter((r) => r.size === String(size.w));
    const md = path.join(out, `report-${size.w}.md`);
    fs.writeFileSync(md, reportLines(rows, [size], base, only).join('\n'));
    fs.writeFileSync(path.join(out, `result-${size.w}.json`), JSON.stringify(rows, null, 1));
    files.push(md);
  }
  return files;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  let token = process.env.TOKEN;
  if (!token) {
    if (!process.env.DB_PATH) throw new Error('DB_PATH(사본 DB) 또는 TOKEN 이 필요합니다 — 점검용 로그인 세션을 만듭니다');
    const { createSession } = await import('../server/auth');
    token = createSession('design-check');
  }
  const browser = await chromium.launch({ channel: 'chrome' });
  // v2.73.0 — 1280 밑(폰 · 패드 모양)은 손가락 기기처럼(`isMobile` · `hasTouch`) 연다. 1280 이상은 받은 값 그대로
  const openContext = browser.newContext.bind(browser);
  browser.newContext = (o) => openContext(o?.viewport && o.viewport.width < 1280 ? { ...o, isMobile: true, hasTouch: true } : o);
  const all: SceneResult[] = [];
  const planNames = new Set(planScenes());
  const sceneShots: Record<string, string> = {};
  for (const size of SIZES) {
    const dir = path.join(OUT, String(size.w));
    fs.mkdirSync(dir, { recursive: true });
    const ctx = await browser.newContext({ viewport: { width: size.w, height: size.h } });
    await ctx.addCookies([{ name: 'as_session', value: token!, url: BASE }]);
    // tsx(esbuild) 가 함수에 넣는 __name 도우미 — 브라우저에는 없어서 측정 함수가 깨진다
    await ctx.addInitScript('window.__name = (f) => f');
    let consoleErrors: string[] = [];
    // v2.85.0 — 장면마다 새 페이지(앞 장면의 창 · 판 — 시황 창 · 메뉴 서랍 · 관심 판 · 아래 판 — 이 남은 채 찍히지 않게 · 사용자 결정 2026-11-28).
    // 같은 context 라 로그인 쿠키 · localStorage(고른 종목 등)는 이어진다
    const openFresh = async () => {
      const pg = await ctx.newPage();
      pg.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text().slice(0, 160)));
      pg.on('pageerror', (e) => consoleErrors.push(String(e).slice(0, 160)));
      await pg.goto(`${BASE}/#/home`);
      await pg.waitForTimeout(2500);
      // 시험 서버가 옛 코드면 「서버가 옛 버전」 띠가 사진 · 측정에 들어간다 — 이번 코드로 다시 켜고 찍는다(그 사진은 쓰지 않음)
      if ((await pg.getByText(/서버가 옛 버전\(/).count()) > 0) throw new Error('「서버가 옛 버전」 띠가 보입니다 — 시험 서버를 이번 코드로 다시 켜고 찍으세요');
      // 종목이 있어야 의미가 있는 화면(차트·AI 분석) — 홈 첫 카드(애플)를 골라 둔다(주소에는 종목이 없다)
      await pg.getByRole('button', { name: /애플/ }).first().click().catch(() => {});
      await pg.waitForTimeout(1500);
      return pg;
    };
    for (const t of targets().filter((x) => !process.env.ONLY || new RegExp(process.env.ONLY).test(x.name))) {
      consoleErrors = [];
      const page = await openFresh();
      // 마우스를 화면 구석으로 — 앞 화면에서 누른 자리에 남아 있으면 새 화면의 줄에 올라가 있는 상태(마우스 오버 미리보기 등)로 찍힌다
      await page.mouse.move(0, 0);
      if (t.before) {
        // 같은 화면이 이미 떠 있으면 새로 받지 않으므로 홈을 거쳐 다시 그리게 한다
        await page.evaluate(() => (location.hash = '#/home'));
        await page.waitForTimeout(500);
        await t.before(page);
      }
      await page.evaluate((h) => (location.hash = h), t.hash);
      await page.waitForTimeout(2200);
      if (t.open) await t.open(page).catch((e) => consoleErrors.push(`창 열기 실패: ${String(e).slice(0, 120)}`));
      const measured = await page.evaluate(measure);
      const issues = measured.filter((i) => !i.exempt);
      const exempted = measured.filter((i) => i.exempt);
      await page.screenshot({ path: path.join(dir, `${t.name}.png`) });
      if (size.w === SCENE_SIZE && planNames.has(t.name)) sceneShots[t.name] = path.join(dir, `${t.name}.png`);
      all.push({ size: String(size.w), name: t.name, issues, exempted, console: [...consoleErrors] });
      if (t.open) await page.keyboard.press('Escape').catch(() => {});
      if (t.after) await t.after(page).catch(() => {});
      // v2.72.2 — 값을 넣은 창 · 화면이 남으면 다음 장면으로 갈 때 「저장하지 않고 닫을까요?」 가 막는다 — 남은 확인 창 · 창을 정리
      await closeLeftovers(page);
      await page.close();
      console.log(`${size.w} ${t.name}: ${issues.length}건${consoleErrors.length ? ` · 콘솔 오류 ${consoleErrors.length}` : ''}${exempted.length ? ` · 예외로 뺀 수 ${exempted.length}(${exemptBreakdown(exempted)})` : ''}`);
    }
    await ctx.close();
  }
  await browser.close();

  const files = writeReports(OUT, all, SIZES, BASE, process.env.ONLY);
  // 기획서 그림 — 이번에 찍은 기본 장면 + (버전 폴더면) 옛 폴더에서 새 폴더에 없는 장면 복사
  if (Object.keys(sceneShots).length || versionKey(path.basename(OUT))) {
    const list = recordScenes(OUT, sceneShots);
    const got = versionKey(path.basename(OUT)) ? mergeOlder(path.dirname(OUT), path.basename(OUT), 'copy') : [];
    const count = Object.keys(list).length + got.length;
    console.log(`장면목록.json — 이번에 찍은 기본 장면 ${Object.keys(sceneShots).length}개${got.length ? ` · 옛 폴더에서 합친 ${got.length}개` : ''} · 모두 ${count} / ${planNames.size}`);
  }
  const total = all.reduce((n, r) => n + r.issues.length + r.console.length, 0);
  const exemptTotal = all.reduce((n, r) => n + r.exempted.length, 0);
  console.log(`\n디자인 측정 — 고칠 곳 ${total}건 · 예외로 뺀 수 ${exemptTotal} · 보고서 ${files.map((f) => path.relative(process.cwd(), f)).join(' · ')}`);
  process.exit(0);
}

// 측정 함수만 가져다 쓰는 자체 점검(알려진 문제를 심은 페이지)에서는 실행하지 않는다
if (process.argv[1]?.endsWith('designCheck.ts'))
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
