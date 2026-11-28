/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
/**
 * 160차 탐색 화면(오늘 시황 · 실시간 순위 · 종목 탐색 · 종목 찾기) 폰 · 패드 + 원래 폴더 시험 자리 시험(`npm run mobileexplore:test` · v2.85.0) —
 * 지시서 「꼭 지킬 동작」 1 ~ 6 줄마다.
 *
 * 화면은 이 시험이 띄운 Vite(5203)에 열고, `/api` 는 모두 가짜 응답 — `scripts/fixtures/mobileExplore/api.json`(사본 DB 테스트 서버에서 한 번 기록한 응답 ·
 * 자산 · 실제 계좌 · 토스 계좌 · 모의 계좌 상세 주소 없음) · 오전판은 `scripts/fixtures/marketBrief/screenSample`(만든 값). 모르는 주소는 503(사용자 서버로 가지 않음) ·
 * 쓰기는 모두 503. 시계는 고정. 폰 · 패드는 `isMobile` · `hasTouch`(손가락 화면).
 * 누르는 칸 · 겹침은 `design:check` 18 · 19 와 같은 셈을 **그 화면 본문 · 열린 창 안**으로만 잰다(앱 틀 · 창 뒤 화면은 다른 차수 몫 · 빼고 잰 것은 줄 이름에).
 * 1 은 원래 코드 폴더에서 시험 서버(4108 · 사본 DB · `TEST_SERVER_SWITCHES`)를 띄웠다 끄고 `git status` · 관리 루트 `docs/analysis` 를 견준다.
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { chromium, type Browser, type Page } from 'playwright';
import { createBrowserStepGuard } from './lib/browserStepGuard';
import { chasuChanged, chasuLabel, chasuPatch, chasuUntracked, type Chasu } from './lib/chasuRange';
import { stockNamesReply } from './lib/stockNamesReply';
import { TEST_SERVER_SWITCHES } from './lib/testServerEnv';
import { outputDirFor } from '../server/diagnose/report';
import { briefSample, daySample, daysSample, statusSample } from './fixtures/marketBrief/screenSample';

const root = path.resolve(import.meta.dirname, '..');
const PORT = 5203;
const API_PORT = 4108;
const WEB = `http://127.0.0.1:${PORT}`;
/** 기준 커밋(v2.84.0 끝) — 6 은 여기서부터 이번 차수 범위 */
const CHASU: Chasu = { base: 'afa9d40', version: 'v2.85.0' };
const API: Record<string, unknown> = JSON.parse(fs.readFileSync(path.join(root, 'scripts/fixtures/mobileExplore/api.json'), 'utf8'));
const FIXED = new Date('2026-11-28T08:00:00.000Z');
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

type Reply = { status?: number; json?: unknown };
type Override = (url: string, method: string) => Reply | undefined;

async function open(browser: Browser, size: { width: number; height: number }, hash: string, o: { override?: Override; wait?: number } = {}) {
  const ctx = await browser.newContext({ viewport: size, isMobile: true, hasTouch: true });
  await ctx.addInitScript('window.__name = (f) => f');
  const page = await ctx.newPage();
  await page.clock.setFixedTime(FIXED);
  await page.route(/\/api\//, async (r) => {
    const req = r.request();
    const u = req.url().replace(WEB, '');
    const ov = o.override?.(u, req.method());
    if (ov) return r.fulfill({ status: ov.status ?? 200, json: ov.json ?? {} }).catch(() => {});
    if (req.method() !== 'GET') return r.fulfill({ status: 503, json: { error: '시험 — 쓰지 않음' } });
    if (u.startsWith('/api/version')) return r.fulfill({ json: { version: CLIENT_VERSION, startedAt: '2026-11-25T00:00:00.000Z' } });
    if (u === '/api/auth/me') return r.fulfill({ json: { loggedIn: true } });
    const names = stockNamesReply(API, u);
    if (names) return r.fulfill(names);
    if (u in API) return r.fulfill({ json: API[u] });
    return r.fulfill({ status: 503, json: { error: '시험 — 없음' } });
  });
  await guard.step(`페이지 열기(${size.width}×${size.height} ${hash})`, () => page.goto(`${WEB}/${hash}`));
  await page.waitForTimeout(o.wait ?? 3000);
  return { page, ctx };
}

/** 누르는 칸(design:check 18 · 19 와 같은 셈) — 범위(scope) 안 · 스크롤로 가려지지 않은 것만 */
async function touchIssues(page: Page, scope: string) {
  return page.evaluate((sel) => {
    const scopes = [...document.querySelectorAll(sel)];
    const area = scopes[scopes.length - 1];
    if (!area) return { small: ['범위 없음'], overlap: [] as string[], count: 0 };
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
    const hits: { el: Element; x: number; y: number; w: number; h: number }[] = [];
    const q = 'button, a[href], [role="tab"], [role="radio"], [role="button"], [role="checkbox"], input:not([type="hidden"]), select, textarea';
    for (const el of area.querySelectorAll<HTMLElement>(q)) {
      if ((el as HTMLButtonElement).disabled || el.closest('[inert], [aria-hidden="true"]')) continue;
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
    return { small, overlap, count: hits.length };
  }, scope);
}

/** 드롭박스 고른 글이 칸 안에 다 들어가는가(말줄임 0) — 글 폭(같은 글꼴) + 좌우 안쪽 여백 ≤ 칸 안쪽 폭 */
const selectFits = (page: Page, label: string) =>
  page.evaluate((name) => {
    const s = document.querySelector<HTMLSelectElement>(`[data-layout-body] select[aria-label="${name}"]`);
    if (!s || s.selectedIndex < 0) return null;
    const cs = getComputedStyle(s);
    const c = document.createElement('canvas').getContext('2d')!;
    c.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const text = s.options[s.selectedIndex].text.replace(/\s+/g, ' ').trim();
    const need = c.measureText(text).width + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
    return { text, need: Math.ceil(need), have: s.clientWidth };
  }, label);

/** 범위 안 글끼리 겹침 — 글 조각(텍스트 노드)의 줄 상자끼리 */
const textOverlaps = (page: Page, sel: string) =>
  page.evaluate((s) => {
    const area = document.querySelector(s);
    if (!area) return ['범위 없음'];
    const boxes: { t: string; r: DOMRect }[] = [];
    const walk = document.createTreeWalker(area, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const t = (n.textContent ?? '').trim();
      if (!t) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) if (r.width > 1 && r.height > 1) boxes.push({ t: t.slice(0, 16), r });
    }
    const out: string[] = [];
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i].r;
        const b = boxes[j].r;
        const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (ox > 2 && oy > 2) out.push(`${boxes[i].t} ↔ ${boxes[j].t}`);
      }
    return out;
  }, sel);

const BODY = '[data-layout-body]';
const DIALOG = '[role="dialog"]';
const SIZES = [PHONE, PAD];
/** 오전판(만든 값) — designCheck 「market-brief-오전판」 과 같은 견본 */
const morning: Override = (u) => {
  if (u === '/api/market-brief/status') return { json: statusSample({}) };
  if (u === '/api/market-brief/days') return { json: daysSample };
  if (u.startsWith('/api/market-brief?')) return { json: daySample(briefSample('morning', true)) };
  return undefined;
};
/** 실적 발표 글이 가장 긴 꼴(추정 · D−62 · 미국 종목이면 「미국 날짜」 딱지) */
const longEarnings: Override = (u) => (u.startsWith('/api/earnings/next?') ? { json: { date: '2027-01-29', isEstimate: true, daysUntil: 62 } } : undefined);

async function part(name: string, fn: () => Promise<void>) {
  try {
    await fn();
  } catch (e) {
    check(`실패: 예외(${name})`, false, String(e).slice(0, 300));
  }
}

// ── 1. 원래 폴더 시험(브라우저 전) ──
await part('1. 원래 폴더 시험', async () => {
  const mgmtAnalysis = path.resolve(root, '../../docs/analysis');
  const list = () => (fs.existsSync(mgmtAnalysis) ? fs.readdirSync(mgmtAnalysis).sort() : []);
  const status = () => spawnSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).stdout;
  const want = path.join(root, 'reports', 'diagnose-test');
  check('[1] 시험 서버 스위치의 진단 출력 자리 = 코드 폴더 reports/diagnose-test(git 이 무시)', TEST_SERVER_SWITCHES.DIAGNOSE_OUTPUT_DIR === want, TEST_SERVER_SWITCHES.DIAGNOSE_OUTPUT_DIR);
  const ignored = spawnSync('git', ['check-ignore', '-q', 'reports/diagnose-test/x.md'], { cwd: root }).status === 0;
  check('[1] reports/diagnose-test 는 git 이 무시하는 자리', ignored);
  // DIAGNOSE_OUTPUT_DIR 이 없을 때 — 지금과 같다(맥 = 관리 루트 docs/analysis · 오라클 = 앱 폴더 reports)
  const appRoot = '/srv/oracle-app'; // 오라클 앱 폴더 자리(가짜 — 경로 이름은 `deploy/paths.sh` 한 곳)
  const mac = outputDirFor({ hostname: 'hyone-mac', platform: 'darwin', root });
  const oracle = outputDirFor({ hostname: 'alphascope-server', platform: 'linux', root: appRoot });
  check('[1] 변수 없음 · 맥 → 관리 루트 docs/analysis(지금과 같음)', mac.server === 'mac' && mac.dir === mgmtAnalysis, JSON.stringify(mac));
  check('[1] 변수 없음 · 오라클 → 앱 폴더 reports(지금과 같음 · 바이트까지)', oracle.server === 'oracle' && oracle.dir === `${appRoot}/reports`, JSON.stringify(oracle));
  const env = outputDirFor({ hostname: 'alphascope-server', platform: 'linux', root: appRoot, envDir: want });
  check('[1] 변수 있음 → 그 자리(기기 이름은 그대로)', env.dir === want && env.server === 'oracle', JSON.stringify(env));

  const beforeStatus = status();
  const beforeList = list();
  // 시험 서버와 같은 환경(스위치 펼침)의 프로세스가 고르는 진단 출력 자리
  const probe = spawnSync('node_modules/.bin/tsx', ['-e', "import('./server/diagnose/report.ts').then((m) => console.log(m.outputDir().dir))"], {
    cwd: root,
    env: { ...process.env, ...TEST_SERVER_SWITCHES },
    encoding: 'utf8',
  });
  check('[1] 시험 서버 환경에서 outputDir() = reports/diagnose-test', probe.stdout.trim() === want, (probe.stdout + probe.stderr).slice(-300));
  // 원래 폴더에서 시험 서버를 띄웠다 끈다
  const server = spawn('node_modules/.bin/tsx', ['server/index.ts'], {
    cwd: root,
    detached: true,
    env: { ...process.env, INDICATORS_PORT: process.env.INDICATORS_PORT ?? '5002', API_PORT: String(API_PORT), ...TEST_SERVER_SWITCHES },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  server.stdout.on('data', (d) => (log += d));
  server.stderr.on('data', (d) => (log += d));
  let up = false;
  for (let i = 0; i < 120 && !up; i++) {
    up = await fetch(`http://127.0.0.1:${API_PORT}/api/version`).then((r) => r.ok).catch(() => false);
    if (!up) await new Promise((r) => setTimeout(r, 500));
  }
  check('[1] 원래 폴더에서 시험 서버가 뜸(4108 · 사본 DB · 스위치 끔)', up, log.slice(-400));
  try {
    process.kill(-server.pid!, 'SIGTERM');
  } catch {
    /* 이미 끝남 */
  }
  let down = false;
  for (let i = 0; i < 40 && !down; i++) {
    down = !(await fetch(`http://127.0.0.1:${API_PORT}/api/version`).then(() => true).catch(() => false));
    if (!down) await new Promise((r) => setTimeout(r, 250));
  }
  check('[1] 끝난 뒤 자기가 띄운 서버 0(4108 응답 없음)', down);
  check('[1] 시험 서버를 띄웠다 끈 뒤 git status 같음(만든 파일은 git 이 무시하는 곳에만)', status() === beforeStatus, status());
  const added = list().filter((f) => !beforeList.includes(f));
  check('[1] 관리 루트 docs/analysis 새 파일 0', added.length === 0, added.join(', '));
});

const { createServer } = await import('vite');
const vite = await guard.step('Vite 띄우기', async () => {
  const v = await createServer({ root, configFile: path.join(root, 'vite.config.ts'), logLevel: 'error', server: { host: '127.0.0.1', port: PORT, strictPort: true, hmr: false } });
  await v.listen();
  return v;
});
const browser = await guard.step('브라우저 띄우기', () => chromium.launch({ channel: 'chrome' }));

/** 5. 누르는 칸 — 그 화면 본문(창이면 창 안)만 · 앱 틀(위쪽 막대 · 시황 띠 · 왼쪽 메뉴)은 다른 차수 */
async function touchCheck(page: Page, label: string, scope = BODY) {
  const t = await touchIssues(page, scope);
  check(`[5] ${label} — 누르는 칸 44 미만 0(${t.count}개 중)`, t.small.length === 0 && t.count > 0, t.small.join(' | '));
  check(`[5] ${label} — 누르는 칸 겹침 0`, t.overlap.length === 0, t.overlap.join(' | '));
}

await part('2 · 6. 1280 그대로 · 바뀐 파일', async () => {
  const fixtures = [...chasuChanged(root, CHASU, ['scripts/fixtures/desktop']), ...chasuUntracked(root, CHASU, ['scripts/fixtures/desktop'])];
  check(`[2] 1280 그대로 — 이번 차수(${chasuLabel(root, CHASU)})에 다시 뜬 1280 · 1440 정답 0(desktop:test 가 정답 그대로 통과)`, fixtures.length === 0, fixtures.join(', '));
  const trade = ['server', 'python', 'db', 'src/services/toss', 'src/utils/marketBrief.ts', 'src/types/ranking.ts', 'src/types/marketBrief.ts'];
  const changed = [...chasuChanged(root, CHASU, trade), ...chasuUntracked(root, CHASU, trade)];
  check('[6] 서버 · 시세 · 시황 · 순위 · 매매 코드 바뀐 파일 = server/diagnose/report.ts 하나', changed.length === 1 && changed[0] === 'server/diagnose/report.ts', changed.join(', '));
  // 그 파일의 바뀐 줄은 outputDir() · outputDirFor() 안뿐
  const after = fs.readFileSync(path.join(root, 'server/diagnose/report.ts'), 'utf8').split('\n');
  const from = after.findIndex((l) => l.includes('* 출력 위치 — 맥은 관리 루트'));
  const to = after.findIndex((l, i) => i > from && l.startsWith('export class EngineDownError'));
  const hunks = [...chasuPatch(root, CHASU, ['server/diagnose/report.ts']).matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm)].map((m) => [Number(m[1]), Number(m[1]) + Number(m[2] ?? 1)]);
  const outside = hunks.filter(([a, b]) => a < from || b > to + 1);
  check(`[6] server/diagnose/report.ts 바뀐 곳은 outputDir() 한 곳(${hunks.length}덩이 · 줄 ${from + 1} ~ ${to})`, hunks.length > 0 && outside.length === 0, JSON.stringify(outside));
});

await part('3. 오늘 시황', async () => {
  for (const size of SIZES) {
    const tag = size.width;
    {
      const { page, ctx } = await open(browser, size, '#/market-brief', { wait: 3000 });
      const fit = await selectFits(page, '날짜');
      check(`[3] ${tag} 오늘 시황 날짜 고르기 — 글이 칸 안에 다(말줄임 0 · ${fit?.text})`, !!fit && fit.need <= fit.have, JSON.stringify(fit));
      const text = await page.locator(BODY).innerText();
      const auto = text.split('자동 만들기가 꺼져 있습니다').length - 1;
      const now = text.split('지금 누르면').length - 1;
      check(`[3 · R6] ${tag} 빈 오늘 — 「자동 만들기가 꺼져 있습니다」 한 번(${auto}) · 「지금 누르면 …」 한 번(${now})`, auto === 1 && now === 1, `${auto} · ${now}`);
      await touchCheck(page, `${tag} 오늘 시황(빈 오늘)`);
      await ctx.close();
    }
    {
      const { page, ctx } = await open(browser, size, '#/market-brief', { override: morning, wait: 3000 });
      for (const name of ['날짜', '판 · 만든 시각']) {
        const fit = await selectFits(page, name);
        check(`[3] ${tag} 오전판 「${name}」 고르기 — 글이 칸 안에 다(${fit?.text})`, !!fit && fit.need <= fit.have, JSON.stringify(fit));
      }
      const over = await textOverlaps(page, '[data-brief-card="market"]');
      check(`[3 · 9-2 58] ${tag} 오전판 시장 데이터 — 글 겹침 0`, over.length === 0, over.slice(0, 5).join(' | '));
      const stacks = await page.locator('[data-brief-card="market"] [data-stack-row]').count();
      check(`[3 · R10] ${tag} 시장 데이터 — ${tag === 402 ? '폰은 위 이름 · 아래 값(StackRow)' : '패드는 두 칸 표 그대로(쌓은 줄 0)'} (${stacks})`, tag === 402 ? stacks >= 10 : stacks === 0, String(stacks));
      await guard.step('수집 상태 펼치기', () => page.getByRole('button', { name: '수집 상태 보기' }).click({ timeout: 5000 }));
      await page.waitForTimeout(400);
      const fixed = await page.locator('#brief-sources .w-64').count();
      const stacked = await page.locator('#brief-sources [data-brief-source-stack]').count();
      check(`[3 · 점검 77] ${tag} 수집 상태 — ${tag === 402 ? '폰은 고정 폭 256 칸 0 · 위 이름 · 아래 값' : '패드는 그대로'}`, tag === 402 ? fixed === 0 && stacked > 0 : stacked === 0, `${fixed} · ${stacked}`);
      await touchCheck(page, `${tag} 오늘 시황(오전판 · 수집 상태 펼침)`);
      await ctx.close();
    }
  }
});

await part('3 · 5. 오늘 시황 본문 전체(긴 화면)', async () => {
  // 본문 아래쪽 카드(일정 · 섹터 · 액션 · 시장 기조)까지 — 화면 높이를 본문 전체만큼 키워 한 번에 잰다
  for (const size of [{ width: 402, height: 4200 }, { width: 1133, height: 3000 }]) {
    for (const [ed, ai] of [['morning', true], ['afternoon', true], ['morning', false]] as const) {
      const brief: Override = (u) => (u.startsWith('/api/market-brief?') ? { json: daySample(briefSample(ed, ai)) } : morning(u, 'GET'));
      const { page, ctx } = await open(browser, size, '#/market-brief', { override: brief, wait: 3000 });
      await touchCheck(page, `${size.width} 오늘 시황 본문 전체(${ed === 'morning' ? '오전판' : '오후판'}${ai ? '' : ' · AI 없음'})`);
      await ctx.close();
    }
  }
});

await part('4. 실시간 순위', async () => {
  for (const size of SIZES) {
    const tag = size.width;
    const { page, ctx } = await open(browser, size, '#/ranking', { override: longEarnings, wait: 3500 });
    await guard.step('미국', () => page.getByRole('radio', { name: '미국' }).click({ timeout: 5000 }));
    await page.waitForTimeout(2500);
    const line = await page.locator('[data-earnings-line]').first().evaluate((e) => {
      const range = document.createRange();
      range.selectNodeContents(e);
      // 줄 = 글 조각 가운데 높이를 8px 안으로 묶은 수(「미국 날짜」 딱지처럼 높이가 조금 다른 조각은 같은 줄)
      const mids = [...range.getClientRects()].filter((x) => x.width > 0).map((x) => x.top + x.height / 2).sort((p, q) => p - q);
      const lines = mids.filter((m, i) => i === 0 || m - mids[i - 1] > 8).length;
      const box = e.closest('header')!.getBoundingClientRect();
      const r = e.getBoundingClientRect();
      return { lines, inside: r.right <= box.right + 0.5, text: e.textContent };
    });
    check(`[4] ${tag} 종목 머리 실적 발표 글 1줄 · 상자 안(${line.text})`, line.lines === 1 && line.inside, JSON.stringify(line));
    if (tag === 402) {
      const below = await page.evaluate(() => {
        const seg = document.querySelector('section[aria-label="종목 미리보기"] [role="radiogroup"][aria-label="봉"]')!.getBoundingClientRect();
        const e = document.querySelector('[data-earnings-line]')!.getBoundingClientRect();
        return e.top >= seg.bottom - 0.5;
      });
      check('[4] 402 실적 발표 글은 봉 단추 줄 아래', below);
    }
    const chart = (await page.getByTestId('lite-candle-chart').boundingBox())!;
    check(`[4] ${tag} 미리보기 차트 높이 240 이상(${Math.round(chart.height)})`, chart.height >= 239.5, String(chart.height));
    // 십자선 — 차트 위 여러 높이로 훑어 왼쪽 가격 칸이 늘 현재가 칸(오른쪽 가격 축) 반대쪽에
    const axisLeft = chart.x + chart.width - 70;
    const bad: string[] = [];
    let seen = 0;
    for (const f of [0.15, 0.3, 0.45, 0.6]) {
      await page.mouse.move(chart.x + chart.width * 0.5, chart.y + chart.height * f);
      await page.waitForTimeout(250);
      const lab = await page.getByTestId('lite-cross-price').boundingBox().catch(() => null);
      if (!lab) continue;
      seen++;
      if (lab.x + lab.width > axisLeft || lab.x > chart.x + chart.width / 2) bad.push(JSON.stringify(lab));
    }
    check(`[4] ${tag} 십자선 값 칸은 차트 왼쪽 — 오른쪽 현재가 칸(가격 축)과 겹침 0(${seen}번 훑음)`, seen >= 2 && bad.length === 0, bad.join(' | '));
    await page.mouse.move(1, 1);
    await page.waitForTimeout(250);
    await touchCheck(page, `${tag} 실시간 순위`);
    await ctx.close();
  }
});

await part('5. 종목 탐색 · 종목 찾기', async () => {
  for (const size of SIZES) {
    const tag = size.width;
    const { page, ctx } = await open(browser, size, '#/home', { wait: 3500 });
    const submit = await page.locator(`${BODY} [data-search-submit]`).boundingBox();
    const input = await page.locator(`${BODY} input[placeholder="종목명 또는 티커"]`).first().boundingBox();
    check(`[5 · 점검 91 · 99] ${tag} 종목 탐색 [조회] — 공용 단추 · 입력 칸과 같은 높이 44`, !!submit && !!input && Math.abs(submit.height - input.height) < 1 && submit.height >= 43.5, `${submit?.height} · ${input?.height}`);
    await touchCheck(page, `${tag} 종목 탐색`);
    if (tag === 402) {
      await guard.step('검색 글', () => page.locator(`${BODY} input[placeholder="종목명 또는 티커"]`).first().fill('애플'));
      await page.waitForTimeout(1500);
      const drop = await page.evaluate((b) => {
        const ul = document.querySelector(`${b} form + ul`) as HTMLElement | null;
        const form = document.querySelector(`${b} form`)!.getBoundingClientRect();
        return ul ? { w: ul.getBoundingClientRect().width, form: form.width, over: document.documentElement.scrollWidth - innerWidth } : null;
      }, BODY);
      check('[점검 84] 402 검색 목록 — 검색칸 폭 전체 · 화면 가로 넘침 0', !!drop && Math.abs(drop.w - drop.form) < 1 && drop.over <= 0, JSON.stringify(drop));
    }
    await ctx.close();
  }
  {
    const { page, ctx } = await open(browser, PHONE, '#/ranking', { wait: 3000 });
    await guard.step('종목 찾기 열기', () => page.getByRole('button', { name: /종목 찾기/ }).first().click({ timeout: 5000 }));
    await page.waitForTimeout(900);
    const dlg = page.getByRole('dialog', { name: '종목 찾기' });
    check('[5] 402 종목 찾기 창이 열림', (await dlg.count()) === 1);
    await touchCheck(page, '402 종목 찾기 창(창 안만 — 창 뒤 화면은 덮개 아래라 측정 잡음)', DIALOG);
    await ctx.close();
  }
  {
    // 85 — 한 종목 검색칸(매수 판단 · 급등 탐지 「종목 검색」 공용 틀) 폰 폭 전체
    const { page, ctx } = await open(browser, PHONE, '#/surge/search', { wait: 3000 });
    const r = await page.evaluate((b) => {
      const input = document.querySelector<HTMLElement>(`${b} input[placeholder="종목명 또는 티커"]`);
      const body = document.querySelector(b)!;
      const wrap = input?.closest('form')?.parentElement?.parentElement;
      return input && wrap ? { w: wrap.getBoundingClientRect().width, over: document.documentElement.scrollWidth - innerWidth, body: (body as HTMLElement).clientWidth } : null;
    }, BODY);
    check('[점검 85] 402 한 종목 검색칸(급등 탐지 종목 검색) — 384 고정 폭 아님 · 화면 가로 넘침 0', !!r && r.w !== 384 && r.over <= 0, JSON.stringify(r));
    await ctx.close();
  }
});

await guard.step('브라우저 닫기', () => browser.close());
await guard.step('Vite 닫기', () => vite.close());
console.log(`\nmobileexplore — 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
