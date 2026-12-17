/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
/**
 * 161차 종목 지도(폰 · 패드) + 실시간 순위 손가락 안내 시험(`npm run mobileheatmap:test` · v2.86.0) — 지시서 「꼭 지킬 동작」 1 ~ 6 줄마다.
 *
 * 화면은 이 시험이 띄운 Vite(5204)에 열고, `/api` 는 모두 가짜 응답 — 종목 지도는 `scripts/fixtures/mobileHeatmap/sample.ts`(만든 값),
 * 그 밖(실시간 순위 · 시황 띠 · 관심 목록)은 `scripts/fixtures/mobileExplore/api.json`(v2.85.0 · 사본 DB 테스트 서버에서 한 번 기록).
 * 모르는 주소 · 쓰기는 503(사용자 서버로 가지 않음 · 토스 세션 실제 호출 0). 시계는 고정(12:00 KST — 지도 시장 = 국내).
 * 폰 · 패드는 `isMobile` · `hasTouch`(손가락 화면). 누르는 칸 · 겹침은 `design:check` 18 · 19 와 같은 셈을 그 화면 본문 · 열린 판 안으로만 잰다 —
 * **지도 종목 칸은 뺀다**(칸 크기 = 시가총액 그림 · 44 로 키우면 지도가 깨짐 — 지시서 「제가 정한 것」 · 점검 88 · 95). 뺀 것은 줄 이름에 적는다.
 * v2.94.2 [v2.94.2-1 · 2]: 「섹터 정보 없음」 줄이 뜬 날 ⓘ 누르는 칸과 [시장] · [기간] 단추 겹침 0(폰 · 패드) · 1280 간격 그대로.
 * v2.94.1 [v2.94.1-2]: 그 대신 402 에서 가장 작은 지도 칸 셋을 가운데 · 네 경계 2px 안쪽에서 눌러 그 종목만 고르는지 잰다(`design:check` 도 지도 칸을 `EXEMPT` 로 뺌).
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import { testPort } from './lib/testServerEnv';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type Page } from 'playwright';
import { createBrowserStepGuard } from './lib/browserStepGuard';
import { chasuChanged, chasuDiff, chasuLabel, chasuUntracked, type Chasu } from './lib/chasuRange';
import { stockNamesReply } from './lib/stockNamesReply';
import { heatmapSample } from './fixtures/mobileHeatmap/sample';
import { settle } from './lib/settle';

const root = path.resolve(import.meta.dirname, '..');
const PORT = testPort(5204); // 함께 돌리기 자리마다 다른 포트(lib/testServerEnv)
const WEB = `http://127.0.0.1:${PORT}`;
/** 기준 커밋(v2.85.0 끝) — 1 · 6 은 여기서부터 이번 차수 범위 */
const CHASU: Chasu = { base: '0a60e63', version: 'v2.86.0' };
const API: Record<string, unknown> = JSON.parse(fs.readFileSync(path.join(root, 'scripts/fixtures/mobileExplore/api.json'), 'utf8'));
const FIXED = new Date('2026-11-28T03:00:00.000Z');
const CLIENT_VERSION = /version: '(v[\d.]+)'/.exec(fs.readFileSync(path.join(root, 'src/data/changelog.ts'), 'utf8'))?.[1] ?? '';

const guard = createBrowserStepGuard();
let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = '') {
  guard.mark(name);
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? ` — ${detail}` : ''}`);
}

const PHONE = { width: 402, height: 874 };
const PAD = { width: 1133, height: 744 };
const DESK = { width: 1280, height: 1080 };
const VIEW_KEY = 'alphascope.heatmapView';
const BODY = '[data-layout-body]';
/** 지도 종목 칸 — 누르는 칸 측정에서 뺀다(위 머리글) */
const TILE = '[data-tiles] > button';

async function open(browser: Browser, size: { width: number; height: number }, hash: string, o: { touch?: boolean; wait?: number; view?: object; missing?: number; noSectors?: boolean } = {}) {
  const touch = o.touch ?? size !== DESK;
  const ctx = await browser.newContext({ viewport: size, isMobile: touch, hasTouch: touch });
  await ctx.addInitScript('window.__name = (f) => f');
  if (o.view) await ctx.addInitScript(([k, v]) => localStorage.setItem(k as string, v as string), [VIEW_KEY, JSON.stringify(o.view)]);
  const page = await ctx.newPage();
  await page.clock.setFixedTime(FIXED);
  await page.route(/\/api\//, async (r) => {
    const req = r.request();
    const u = req.url().replace(WEB, '');
    if (req.method() !== 'GET') return r.fulfill({ status: 503, json: { error: '시험 — 쓰지 않음' } });
    if (u.startsWith('/api/version')) return r.fulfill({ json: { version: CLIENT_VERSION, startedAt: '2026-11-25T00:00:00.000Z' } });
    if (u === '/api/auth/me') return r.fulfill({ json: { loggedIn: true } });
    if (u.startsWith('/api/heatmap?')) {
      const q = new URL(u, WEB).searchParams;
      const j = heatmapSample(q.get('market') === 'us' ? 'us' : 'kr', q.get('view') === 'watch' ? 'watch' : 'market');
      // v2.94.2 — 「섹터 정보 없음 N종목」 줄이 뜨는 날 · noSectors = 업종 값이 아직 없어 한 줄 요약도 없는 때(v2.94.1 design:check 402 변형 장면)
      return r.fulfill({ json: o.missing ? { ...j, missingSectors: o.missing, ...(o.noSectors ? { sectors: [] } : {}) } : j });
    }
    const names = stockNamesReply(API, u);
    if (names) return r.fulfill(names);
    if (u in API) return r.fulfill({ json: API[u] });
    return r.fulfill({ status: 503, json: { error: '시험 — 없음' } });
  });
  await guard.step(`페이지 열기(${size.width}×${size.height} ${hash})`, () => page.goto(`${WEB}/${hash}`));
  await settle(page, o.wait ?? 3000); // 될 때까지(길어도 옛 값 — 늦게 오는 응답이 있으면 그 값을 다 기다림)
  return { page, ctx };
}

/** 누르는 칸(design:check 18 · 19 와 같은 셈) — 범위(scope) 안 · 스크롤로 가려지지 않은 것만 · `skip` 에 맞는 요소는 뺌 */
async function touchIssues(page: Page, scope: string, skip = TILE) {
  return page.evaluate(
    ([sel, skipSel]) => {
      const scopes = [...document.querySelectorAll(sel)];
      const area = scopes[scopes.length - 1];
      if (!area) return { small: ['범위 없음'], overlap: [] as string[], count: 0, skipped: 0 };
      const label = (el: Element) => ((el as HTMLElement).innerText || el.getAttribute('aria-label') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 24);
      const shown = (el: Element, r: DOMRect) => {
        let x0 = r.left;
        let y0 = r.top;
        let x1 = r.right;
        let y1 = r.bottom;
        for (let p = el.parentElement; p; p = p.parentElement) {
          const cs = getComputedStyle(p);
          if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
          const pr = p.getBoundingClientRect();
          x0 = Math.max(x0, pr.left);
          y0 = Math.max(y0, pr.top);
          x1 = Math.min(x1, pr.right);
          y1 = Math.min(y1, pr.bottom);
        }
        x1 = Math.min(x1, innerWidth);
        y1 = Math.min(y1, innerHeight);
        return x1 > x0 && y1 > y0 && (x1 - x0) * (y1 - y0) >= 0.95 * r.width * r.height;
      };
      const MIN = 44;
      const small: string[] = [];
      const overlap: string[] = [];
      let skipped = 0;
      const hits: { el: Element; x: number; y: number; w: number; h: number }[] = [];
      const q = 'button, a[href], [role="tab"], [role="radio"], [role="button"], [role="checkbox"], input:not([type="hidden"]), select, textarea';
      for (const el of area.querySelectorAll<HTMLElement>(q)) {
        if ((el as HTMLButtonElement).disabled || el.closest('[inert], [aria-hidden="true"], [data-floating]')) continue;
        if (skipSel && el.matches(skipSel)) {
          skipped++;
          continue;
        }
        const r = el.getBoundingClientRect();
        if (r.width < 1 || r.height < 1 || getComputedStyle(el).visibility === 'hidden' || !shown(el, r)) continue;
        const after = getComputedStyle(el, '::after');
        const on = after.content !== 'none' && after.content !== 'normal' && after.position === 'absolute';
        const w = Math.max(r.width, on ? parseFloat(after.width) || 0 : 0);
        const h = Math.max(r.height, on ? parseFloat(after.height) || 0 : 0);
        hits.push({ el, x: r.left + r.width / 2 - w / 2, y: r.top + r.height / 2 - h / 2, w, h });
        if (Math.min(w, h) < MIN - 0.5) small.push(`${label(el)} ${Math.round(w)}×${Math.round(h)}`);
      }
      for (let i = 0; i < hits.length; i++) {
        for (let j = i + 1; j < hits.length; j++) {
          const a = hits[i];
          const b = hits[j];
          if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
          const g = a.el.closest('[role="radiogroup"]');
          if (g && g === b.el.closest('[role="radiogroup"]')) continue;
          const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
          const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
          if (ox > 2 && oy > 2) overlap.push(`${label(a.el)} ↔ ${label(b.el)} (${Math.round(ox)}×${Math.round(oy)})`);
        }
      }
      return { small, overlap, count: hits.length, skipped };
    },
    [scope, skip] as const,
  );
}

async function touchCheck(page: Page, label: string, scope = BODY, skip = TILE) {
  const t = await touchIssues(page, scope, skip);
  const note = t.skipped ? ` · 지도 종목 칸 ${t.skipped}개 뺌` : '';
  check(`[5] ${label} — 누르는 칸 44 미만 0(${t.count}개 중${note})`, t.small.length === 0 && t.count > 0, t.small.join(' | '));
  check(`[5] ${label} — 누르는 칸 겹침 0`, t.overlap.length === 0, t.overlap.join(' | '));
}

const box = (page: Page, sel: string) =>
  page.evaluate((s) => {
    const r = document.querySelector(s)?.getBoundingClientRect();
    return r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null;
  }, sel);

async function part(name: string, fn: () => Promise<void>) {
  try {
    await fn();
  } catch (e) {
    check(`실패: 예외(${name})`, false, String(e).slice(0, 300));
  }
}

const MARKET_VIEW = { view: 'market', period: '1d', top: 50, off: { market: [], watch: [] }, watchSize: 'cap' };

// ── 1 · 6. 1280 그대로 · 바뀐 파일(브라우저 전) ──
await part('1 · 6. 1280 그대로 · 바뀐 파일', async () => {
  const DESK_FIX = 'scripts/fixtures/desktop';
  // 있던 정답은 한 줄도 바뀌지 않음(다시 뜨기 0) · 새 정답은 이번에 더한 「종목 지도」 장면뿐(기준 커밋 코드로 뜬 것 — 보고)
  const modified = chasuDiff(root, CHASU, ['--name-only', '--diff-filter=MDR'], [DESK_FIX]).stdout.split('\n').filter(Boolean);
  check(`[1] 1280 그대로 — 이번 차수(${chasuLabel(root, CHASU)})에 바뀐 · 지운 1280 · 1440 정답 0`, modified.length === 0, modified.join(', '));
  const added = [...chasuDiff(root, CHASU, ['--name-only', '--diff-filter=A'], [DESK_FIX]).stdout.split('\n').filter(Boolean), ...chasuUntracked(root, CHASU, [DESK_FIX])];
  const odd = added.filter((f) => !/\/heatmap__[^/]+\.json$/.test(f));
  check(`[1] 새로 더한 정답은 「종목 지도」 장면만(${added.length}개)`, odd.length === 0, odd.join(', '));
  const trade = ['server', 'python', 'db', 'deploy', 'src/services', 'src/types', 'src/utils', 'src/store', 'src/hooks', 'src/components/paper-trading', 'src/components/portfolio', 'src/components/swing', 'src/components/rules', 'src/components/backtest'];
  const changed = [...chasuChanged(root, CHASU, trade), ...chasuUntracked(root, CHASU, trade)];
  check('[6] 종목 지도 서버 · 토스 세션 · 시세 · 매매 · 공유 코드 바뀐 파일 0(server · python · db · deploy · services · types · utils · store · hooks · 매매 화면)', changed.length === 0, changed.join(', '));
});

const { createServer } = await import('vite');
const vite = await guard.step('Vite 띄우기', async () => {
  const v = await createServer({ root, configFile: path.join(root, 'vite.config.ts'), logLevel: 'error', server: { host: '127.0.0.1', port: PORT, strictPort: true, hmr: false } });
  await v.listen();
  return v;
});
const browser = await guard.step('브라우저 띄우기', () => chromium.launch({ channel: 'chrome' }));

/** 지도 칸 이름 줄 — 칸마다 { 이름, 줄들, 줄마다 실제 줄 수(한 줄이어야) } */
const tileLines = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('[data-heatmap-tile]')].map((b) => {
      const lines = [...b.querySelectorAll<HTMLElement>('[data-tile-line]')];
      return {
        label: b.dataset.tileLabel ?? '',
        lines: lines.map((l) => l.textContent ?? ''),
        wraps: lines.map((l) => {
          const range = document.createRange();
          range.selectNodeContents(l);
          const tops = [...range.getClientRects()].filter((x) => x.width > 0).map((x) => Math.round(x.top));
          return new Set(tops).size;
        }),
        over: lines.some((l) => l.scrollWidth > l.clientWidth + 1),
      };
    }),
  );

await part('2. 이름 꺾임', async () => {
  for (const size of [PHONE, PAD]) {
    for (const market of ['kr', 'us'] as const) {
      const { page, ctx } = await open(browser, size, '#/heatmap', { view: MARKET_VIEW });
      if (market === 'us') {
        await guard.step('미국', () => page.getByRole('radio', { name: '미국' }).click({ timeout: 5000 }));
        await settle(page, 1500);
      }
      const tiles = await tileLines(page);
      const named = tiles.filter((t) => t.lines.length);
      // 줄마다 첫 글자가 단어 시작 = 줄을 띄어쓰기로 이으면 원래 이름 · 줄 안에서 다시 꺾이지 않음 · 칸 밖으로 넘치지 않음
      const bad = named.filter((t) => t.lines.join(' ') !== t.label || t.wraps.some((n) => n !== 1) || t.over).map((t) => `${t.label} → ${t.lines.join('/')}`);
      check(`[2] ${size.width} ${market === 'kr' ? '국내' : '미국'} 지도 — 단어 중간에서 꺾인 칸 이름 0(이름 보임 ${named.length}/${tiles.length} · 이름 없는 칸 ${tiles.length - named.length})`, tiles.length > 0 && named.length > 0 && bad.length === 0, bad.join(' | '));
      if (market === 'kr') {
        // 「삼/성SDI」 꼴(붙여 쓴 이름이 두 줄) 0 — 두 줄 이름은 띄어 쓴 이름뿐
        const two = named.filter((t) => t.lines.length === 2);
        check(`[2] ${size.width} 국내 — 두 줄 이름은 띄어 쓴 이름뿐(${two.map((t) => t.lines.join('/')).join(' · ') || '없음'})`, two.every((t) => t.label.includes(' ')));
        // 업종 이름: 칸 폭이 되면 다 보임 · 모자라면 말줄임 + 누르면 전체(이름 글이 누름을 받음)
        const sec = await page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>('[data-sector-name]')].map((s) => ({ name: s.dataset.tipClip, cut: s.scrollWidth > s.clientWidth + 1, pe: getComputedStyle(s).pointerEvents })),
        );
        check(`[2] ${size.width} 업종 이름 — 누르면 전체(누름 받음 · data-tip-clip)(${sec.length}개 · 잘린 것 ${sec.filter((s) => s.cut).length})`, sec.length > 0 && sec.every((s) => s.pe !== 'none' && !!s.name), JSON.stringify(sec.filter((s) => s.pe === 'none')));
        const cut = sec.find((s) => s.cut);
        if (cut) {
          await guard.step('잘린 업종 이름 누르기', () => page.locator(`[data-sector-name="${cut.name}"]`).first().tap({ timeout: 5000 }));
          await page.waitForTimeout(500);
          const tip = await page.evaluate(() => [...document.querySelectorAll('[role="tooltip"]')].map((t) => t.textContent ?? '').join(' | '));
          check(`[2] ${size.width} 잘린 업종 이름 「${cut.name}」 을 누르면 전체 이름 툴팁`, tip.includes(cut.name!), tip);
        }
      }
      await ctx.close();
    }
  }
});

await part('2. 잘린 업종 이름 누르기(좁은 폰 360)', async () => {
  // 견본 지도에서 업종 이름이 잘리는 폭(360 — 「커뮤니케이션」 · 「유틸리티」) — 누르면 전체 이름 툴팁
  const { page, ctx } = await open(browser, { width: 360, height: 780 }, '#/heatmap', { touch: true, view: MARKET_VIEW });
  const cut = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-sector-name]')].filter((s) => s.scrollWidth > s.clientWidth + 1).map((s) => s.dataset.tipClip!));
  check(`[2] 360 잘린 업종 이름 있음(${cut.join(' · ')})`, cut.length > 0);
  for (const name of cut.slice(0, 2)) {
    await guard.step(`잘린 업종 이름 「${name}」 누르기`, () => page.locator(`[data-sector-name="${name}"]`).first().tap({ timeout: 5000 }));
    await page.waitForTimeout(500);
    const tip = await page.evaluate(() => [...document.querySelectorAll('[role="tooltip"]')].map((t) => t.textContent ?? '').join(' | '));
    check(`[2] 360 잘린 업종 이름 「${name}」 을 누르면 전체 이름 툴팁`, tip.includes(name), tip);
    await page.mouse.click(5, 5);
    await page.waitForTimeout(300);
  }
  await ctx.close();
});

await part('3. 폰 위 도구 줄 · 색 구간 줄', async () => {
  const { page, ctx } = await open(browser, PHONE, '#/heatmap', { view: MARKET_VIEW });
  const r = await page.evaluate(() => {
    const tools = document.querySelector('[data-heatmap-tools]')!;
    const row = tools.querySelector('[data-scroll-row]');
    const tabs = [...tools.querySelectorAll<HTMLElement>('[role="tab"]')].map((t) => t.getBoundingClientRect());
    const seg = (name: string) => tools.querySelector(`[role="radiogroup"][aria-label="${name}"]`)!.getBoundingClientRect();
    const view = tools.querySelector<HTMLElement>('button[aria-haspopup="dialog"]')!.getBoundingClientRect();
    const ctl = [seg('시장'), seg('기간')];
    const b = document.querySelector('[data-layout-body]')!;
    const cs = getComputedStyle(b);
    const right = Math.round(b.getBoundingClientRect().right - parseFloat(cs.paddingRight));
    return {
      inRow: !!row && tabs.length === 2 && tabs.every((t) => row.contains(document.elementFromPoint(t.x + 2, t.y + 2))),
      tabLines: new Set(tabs.map((t) => Math.round(t.top))).size,
      // [보기] = 탭 줄 오른쪽 끝(같은 줄 · 탭과 겹치지 않음)
      viewSameRow: view.top < Math.max(...tabs.map((t) => t.bottom)) && view.bottom > Math.min(...tabs.map((t) => t.top)) && view.left >= Math.max(...tabs.map((t) => t.right)),
      ctlTops: ctl.map((x) => Math.round(x.top)),
      heights: [...ctl, view].map((x) => Math.round(x.height)),
      right: Math.round(Math.max(view.right, ...ctl.map((x) => x.right))),
      body: right,
      tabsBottom: Math.max(...tabs.map((t) => t.bottom), view.bottom),
      ctlTop: Math.min(...ctl.map((x) => x.top)),
      over: document.documentElement.scrollWidth - innerWidth,
    };
  });
  check('[3] 402 탭 칩 줄 1줄 · 가로 밀기 줄(ScrollRow) 안 · [보기 ▾] 는 그 줄 오른쪽 끝', r.inRow && r.tabLines === 1 && r.viewSameRow, JSON.stringify(r));
  check(`[3] 402 다음 줄 [시장] [기간] 한 줄 · [시장] [기간] 높이 44 · [보기] 보통 단추 32(${r.heights.join(' · ')} — 단추 종류 v2.94.0) · 본문 안(${r.right} ≤ ${r.body})`, new Set(r.ctlTops).size === 1 && r.heights[0] === 44 && r.heights[1] === 44 && r.heights[2] === 32 && r.right <= r.body && r.over <= 0, JSON.stringify(r));
  check('[3] 402 탭 줄 아래에 [시장] [기간] 줄(위아래 겹침 0)', r.ctlTop >= r.tabsBottom, JSON.stringify(r));
  await touchCheck(page, '402 종목 지도 위 도구 줄', '[data-heatmap-tools]');
  const legend = await box(page, '[data-heatmap-legend]');
  const map = await box(page, '[data-tiles]');
  check(
    `[3] 402 색 구간 줄은 지도 바로 위 · 폭 전체(줄 아래 ${legend ? Math.round(legend.y + legend.h) : '-'} · 지도 위 ${map ? Math.round(map.y) : '-'})`,
    !!legend && !!map && legend.y + legend.h <= map.y && map.y - (legend.y + legend.h) <= 12 && Math.abs(legend.w - map.w) <= 1,
    JSON.stringify({ legend, map }),
  );
  await ctx.close();
});

await part('4. 칸 누르기 · [보기] 아래 판', async () => {
  const { page, ctx } = await open(browser, PHONE, '#/heatmap', { view: MARKET_VIEW });
  const tile = page.locator('[data-heatmap-tile][data-tile-label="삼성전자"]');
  await guard.step('종목 칸 누르기', () => tile.tap({ timeout: 5000 }));
  await page.waitForTimeout(500);
  const pick = page.locator('[data-heatmap-pick]');
  const text = (await pick.count()) ? await pick.innerText() : '';
  check('[4] 402 종목 칸을 누르면 이름 · 값 판(주소 그대로 · 차트로 가지 않음)', /삼성전자/.test(text) && /₩|원|\d/.test(text) && (await page.evaluate(() => location.hash)).startsWith('#/heatmap'), text.replace(/\s+/g, ' '));
  await touchCheck(page, '402 이름 · 값 판 안 단추', '[data-heatmap-pick]', '');
  // 이름이 안 들어간 칸도 누르면 이름이 보인다
  const hidden = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-heatmap-tile]')].find((b) => !b.querySelector('[data-tile-line]'))?.dataset.tileLabel ?? null);
  if (hidden) {
    await guard.step('이름 없는 칸 누르기', () => page.locator(`[data-heatmap-tile][data-tile-label="${hidden}"]`).tap({ timeout: 5000 }));
    await page.waitForTimeout(400);
    const t2 = await pick.innerText().catch(() => '');
    check(`[4] 402 이름이 안 들어간 칸(「${hidden}」)도 누르면 판에 이름`, t2.includes(hidden), t2);
  }
  await guard.step('판 [차트 보기]', () => pick.getByRole('button', { name: '차트 보기' }).tap({ timeout: 5000 }));
  await settle(page, 800);
  const hash = await page.evaluate(() => location.hash);
  check(`[4] 402 판 [차트 보기] → 차트(${hash})`, hash.startsWith('#/chart'), hash);
  await ctx.close();

  // [보기] — 폰은 아래 판 · 고른 값이 1280 과 같은 상태(같은 보기 값)
  const pickTop30AndSector = async (size: typeof PHONE) => {
    const { page: p, ctx: c } = await open(browser, size, '#/heatmap', { view: MARKET_VIEW });
    await guard.step('[보기] 열기', () => p.locator('[data-heatmap-root] button[aria-haspopup="dialog"], header button[aria-haspopup="dialog"]').first().click({ timeout: 5000 }));
    await p.waitForTimeout(500);
    const dlg = p.getByRole('dialog', { name: '지도 보기 설정' });
    const sheet = (await dlg.locator('[data-dialog-sheet]').count()) > 0 || (await p.locator('[data-dialog-sheet]').count()) > 0;
    let sheetBox: { y: number; h: number } | null = null;
    if (size === PHONE) {
      sheetBox = await p.evaluate(() => {
        const r = document.querySelector('[data-dialog-sheet]')?.getBoundingClientRect();
        return r ? { y: r.y, h: r.height } : null;
      });
      await touchCheck(p, '402 [보기] 아래 판 안', '[data-dialog-sheet]', '');
    }
    const top30 = dlg.getByRole(size === PHONE ? 'radio' : 'button', { name: '상위 30' });
    await guard.step('상위 30', () => top30.click({ timeout: 5000 }));
    await p.waitForTimeout(300);
    await guard.step('분야 하나 끄기', () => dlg.getByRole('checkbox').nth(1).click({ timeout: 5000 }));
    await p.waitForTimeout(300);
    const saved = await p.evaluate((k) => localStorage.getItem(k), VIEW_KEY);
    await c.close();
    return { sheet, sheetBox, saved };
  };
  const phone = await pickTop30AndSector(PHONE);
  check('[4] 402 [보기] 는 아래 판(Dialog 아래 판 · 화면 아래에 붙음)', phone.sheet && !!phone.sheetBox && Math.abs(phone.sheetBox.y + phone.sheetBox.h - PHONE.height) <= 1, JSON.stringify(phone));
  const desk = await pickTop30AndSector(DESK);
  check('[4] 402 에서 고른 보기 값 = 1280 에서 같은 것을 고른 값(상위 30 · 끈 분야)', !!phone.saved && phone.saved === desk.saved && JSON.parse(phone.saved).top === 30, `${phone.saved} · ${desk.saved}`);
});

await part('5. 누르는 칸', async () => {
  for (const size of [PHONE, PAD]) {
    // 긴 화면(본문 전체 — 업종 칸 · 고정 문구까지)
    const tall = { width: size.width, height: size === PHONE ? 2600 : 2000 };
    for (const view of ['market', 'watch'] as const) {
      const { page, ctx } = await open(browser, tall, '#/heatmap', { touch: true, view: { ...MARKET_VIEW, view } });
      await touchCheck(page, `${size.width} 종목 지도 ${view === 'market' ? '시장 상위' : '내 관심 종목'}(본문 전체)`);
      if (size === PAD && view === 'market') {
        const map = await box(page, '[data-tiles]');
        const aside = await page.evaluate(() => {
          const a = [...document.querySelectorAll('aside')].find((x) => x.textContent?.includes('섹터 강세 순위'))!.getBoundingClientRect();
          return { x: a.x, y: a.y, w: a.width, h: a.height };
        });
        check('[5 · 점검 97] 1133 섹터 강세 순위는 지도 아래 · 폭 전체(w-72 고정 아님)', !!map && aside.y >= map.y + map.h && Math.abs(aside.w - map.w) <= 1 && aside.w !== 288, JSON.stringify({ map, aside }));
      }
      await ctx.close();
    }
    {
      // [보기] 펼침(패드 = 펼침 · 폰 = 아래 판 — 4 에서 잼)
      if (size === PAD) {
        const { page, ctx } = await open(browser, size, '#/heatmap', { view: MARKET_VIEW });
        await guard.step('[보기] 열기', () => page.locator('header button[aria-haspopup="dialog"]').click({ timeout: 5000 }));
        await page.waitForTimeout(400);
        await touchCheck(page, '1133 [보기] 펼침 안', '[role="dialog"][aria-label="지도 보기 설정"]', '');
        await ctx.close();
      }
    }
    {
      const { page, ctx } = await open(browser, size, '#/ranking', { wait: 3500 });
      await touchCheck(page, `${size.width} 실시간 순위`);
      await ctx.close();
    }
  }
});

/*
 * v2.94.1 — 지도 칸은 `design:check` 누르는 칸 44 에서 뺀다(시세 크기로 정해지는 칸 · 사용자 결정 2026-12-16). 대신 402 에서 가장 작은 칸 셋을
 * 가운데 · 네 경계 2px 안쪽에서 눌러 **그 종목만** 고르는지 잰다(옆 칸 0). 누르기 전마다 다른 칸(가장 큰 칸)을 먼저 골라, 누름이 빗나가 옛 고름이 남은 것을 통과로 세지 않는다.
 */
await part('v2.94.1. 작은 칸 누르기', async () => {
  const { page, ctx } = await open(browser, PHONE, '#/heatmap', { view: MARKET_VIEW });
  const tiles = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('[data-heatmap-tile]')].map((b) => {
      const r = b.getBoundingClientRect();
      return { label: b.dataset.tileLabel ?? '', area: r.width * r.height, w: r.width, h: r.height };
    }),
  );
  const bySize = [...tiles].sort((a, b) => a.area - b.area);
  const small = bySize.slice(0, 3);
  const big = bySize[bySize.length - 1];
  check(`[v2.94.1-2] 402 지도 칸 ${tiles.length}개 중 가장 작은 셋(${small.map((t) => `${t.label} ${Math.round(t.w)}×${Math.round(t.h)}`).join(' · ')})`, small.length === 3 && !!big && small.every((t) => t.label && t.label !== big.label));
  /** 지금 고른 칸 — 눌린 칸(aria-pressed) 이름들 · 판 글 */
  const picked = () =>
    page.evaluate(() => ({
      pressed: [...document.querySelectorAll<HTMLElement>('[data-heatmap-tile][aria-pressed="true"]')].map((b) => b.dataset.tileLabel ?? ''),
      pick: (document.querySelector<HTMLElement>('[data-heatmap-pick]')?.innerText ?? '').replace(/\s+/g, ' '),
    }));
  const tapPoint = async (label: string, where: 'center' | 'left' | 'right' | 'top' | 'bottom') => {
    const p = await page.evaluate(
      ([l, w]) => {
        const b = [...document.querySelectorAll<HTMLElement>('[data-heatmap-tile]')].find((x) => x.dataset.tileLabel === l);
        if (!b) return null;
        const r = b.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const pt = { center: [cx, cy], left: [r.left + 2, cy], right: [r.right - 2, cy], top: [cx, r.top + 2], bottom: [cx, r.bottom - 2] }[w]!;
        const hit = document.elementFromPoint(pt[0], pt[1])?.closest<HTMLElement>('[data-heatmap-tile]')?.dataset.tileLabel ?? null;
        return { x: pt[0], y: pt[1], hit };
      },
      [label, where] as const,
    );
    if (!p) return null;
    await page.touchscreen.tap(p.x, p.y);
    await page.waitForTimeout(250); // 고름은 화면 상태만 바뀜(요청 없음) — 그리기 한 번 기다림
    return p;
  };
  for (const t of small) {
    for (const where of ['center', 'left', 'right', 'top', 'bottom'] as const) {
      await tapPoint(big.label, 'center');
      const before = await picked();
      const p = await tapPoint(t.label, where);
      const after = await picked();
      const name = { center: '가운데', left: '왼쪽 경계 2px 안', right: '오른쪽 경계 2px 안', top: '위 경계 2px 안', bottom: '아래 경계 2px 안' }[where];
      check(
        `[v2.94.1-2] 402 작은 칸 「${t.label}」 ${name} 누르기 → 그 종목만(눌린 칸 ${after.pressed.join(' · ') || '없음'})`,
        before.pressed.length === 1 && before.pressed[0] === big.label && !!p && after.pressed.length === 1 && after.pressed[0] === t.label && after.pick.includes(t.label),
        JSON.stringify({ before: before.pressed, at: p, after }),
      );
    }
  }
  await ctx.close();
});

/*
 * v2.94.2 — 섹터 정보가 빠진 날 뜨는 「섹터 정보 없음 N종목 → 「기타」 ⓘ」 줄. ⓘ 누르는 칸 44 가 위 [기간] 단추(44)와 겹치던 것(v2.94.1 `design:check` 402 변형 장면 5px) —
 * 그 줄이 뜬 상태(한 줄 요약 있음 · 없음 — 없으면 그 줄이 [시장] [기간] 줄 바로 밑)로 폰 · 패드 본문 누르는 칸 겹침 0 · ⓘ 누르는 칸과 [기간] · [시장] 단추 사이 세로 겹침 0 을 잰다. 1280 은 그 줄 위 간격이 그대로인지(`mb-1`)만.
 */
/** 미국 시장으로 — 시계(12:00 KST)는 국내를 고름 */
async function pickMarket(page: Page) {
  await page.getByRole('radiogroup', { name: '시장' }).getByRole('radio', { name: '미국' }).click();
  await settle(page, 1500);
}

await part('v2.94.2. 섹터 정보 없음 줄', async () => {
  for (const size of [PHONE, PAD]) {
    for (const [market, noSectors] of [['kr', false], ['us', true]] as const) {
      const { page, ctx } = await open(browser, size, '#/heatmap', { view: MARKET_VIEW, missing: 7, noSectors });
      const sum = noSectors ? '요약 없음' : '요약 있음';
      if (market === 'us') await pickMarket(page);
      const line = page.locator('[data-heatmap-missing]');
      const shown = await line.isVisible();
      check(`[v2.94.2-1] ${size.width} ${market} ${sum} 「섹터 정보 없음 7종목」 줄이 보임`, shown && (await line.innerText()).includes('섹터 정보 없음 7종목'));
      const gap = await page.evaluate(() => {
        const tip = document.querySelector<HTMLElement>('[data-heatmap-missing] [data-infotip]');
        const tools = [...document.querySelectorAll<HTMLElement>('[data-heatmap-tools] [role="radio"]')];
        if (!tip || !tools.length) return null;
        const r = tip.getBoundingClientRect();
        const a = getComputedStyle(tip, '::after');
        const h = Math.max(r.height, parseFloat(a.height) || 0);
        const hitTop = r.top + r.height / 2 - h / 2;
        const toolBottom = Math.max(...tools.map((t) => t.getBoundingClientRect().bottom));
        return { hitTop, toolBottom, hitH: h };
      });
      check(
        `[v2.94.2-1] ${size.width} ${market} ${sum} ⓘ 누르는 칸(${gap ? Math.round(gap.hitH) : '?'}) 위 끝이 [시장] · [기간] 단추 아래 끝보다 아래(사이 ${gap ? Math.round(gap.hitTop - gap.toolBottom) : '?'}px)`,
        !!gap && gap.hitH >= 44 - 0.5 && gap.hitTop >= gap.toolBottom - 0.5,
        JSON.stringify(gap),
      );
      await touchCheck(page, `${size.width} ${market} ${sum} 섹터 정보 없음 줄`);
      await ctx.close();
    }
  }
  const { page, ctx } = await open(browser, DESK, '#/heatmap', { view: MARKET_VIEW, missing: 7 });
  const mb = await page.locator('[data-heatmap-missing]').evaluate((e) => getComputedStyle(e).marginTop + ' ' + getComputedStyle(e).marginBottom);
  check(`[v2.94.2-2] 1280 「섹터 정보 없음」 줄 바깥 간격 그대로(위 0 · 아래 4 — ${mb})`, mb === '0px 4px', mb);
  await ctx.close();
});

await part('B. 실시간 순위 손가락 안내(R9)', async () => {
  for (const size of [PHONE, PAD, DESK]) {
    const { page, ctx } = await open(browser, size, '#/ranking', { wait: 3500 });
    const foot = await page.locator('section[aria-label="종목 미리보기"] footer').innerText();
    const want = size === DESK ? '왼쪽으로 끌면 과거 봉' : '왼쪽으로 밀면 과거 봉';
    check(`[B · R9] ${size.width} 미리보기 아래 안내 「${want}」`, foot.includes(want) && !(size !== DESK && foot.includes('끌면')), foot);
    await ctx.close();
  }
});

await guard.step('브라우저 닫기', () => browser.close());
await guard.step('Vite 닫기', () => vite.close());
console.log(`\nmobileheatmap — 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
