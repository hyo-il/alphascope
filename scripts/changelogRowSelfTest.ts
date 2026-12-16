/**
 * 업데이트 내역 — 「보이는 변화 없음」 항목은 펼치지 않는 한 줄(v2.92.6) — `npm run changelogrow:test` · ⚠️ `DB_PATH=<사본>` 으로만 돈다(맨 첫 import · DB 는 쓰지 않는다).
 *
 * v2.92.6 지시서 「꼭 지킬 동작」(시험 이름 앞의 [v2.92.6-n]):
 *   1 v2.92.5 줄: 그 버전 이름의 단추 0개 · 「보이는 변화 없음 — …」 글이 화면에 한 번만(1280 · 폰)
 *   2 설명이나 목록이 있는 줄(v2.92.6 · v2.92.4): 단추로 펼치고 접힘(aria-expanded 바뀜 · 설명 보임)
 *   3 한 줄짜리와 단추 줄의 버전 글자 왼쪽 위치가 같음(boundingBox().x 차이 1px 안 — 1280 · 폰 함께 잼)
 *   4 기준(059ddff) → 작업 트리에서 server · python · db 바뀐 줄 0
 *   5 changelog.ts 에 v2.92.6 항목이 있음(맨 앞을 고정하지 않음 — 다음 버전이 앞에 붙어도 그대로 통과)
 * v2.93.0 「꼭 지킬 동작」 6 — 새 모양(공통 화면틀 8절 · 1280 · 1440 · 폰 402):
 *   맨 앞 = 「지금 버전」 딱지 하나 + 처음부터 펼침(다시 누르면 접힘) · 모든 버전이 보임([이전 버전 더 보기] 0) · 펼치는 줄 끝에 「N개」(바뀐 것 개수)
 * Vite + Playwright, `/api` 는 모두 `page.route` 가짜 — 서버 · 토스 호출 0. 요소는 역할 + 이름 · `data-testid` 로 찾는다.
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import { testPort } from './lib/testServerEnv';
import path from 'node:path';
import { chromium, type Browser } from 'playwright';
import { CHANGELOG } from '../src/data/changelog';
import { createBrowserStepGuard } from './lib/browserStepGuard';
import { chasuDiff } from './lib/chasuRange';

const root = path.resolve(import.meta.dirname, '..');
const PORT = testPort(5207); // 함께 돌리기 자리마다 다른 포트(lib/testServerEnv)
const WEB = `http://127.0.0.1:${PORT}`;
const BASE = '059ddff'; // v2.92.5
const SIZES = [{ width: 1280, height: 1080 }, { width: 1440, height: 900 }, { width: 402, height: 874 }];
const QUIET = 'v2.92.5';
const DETAILED = ['v2.92.6', 'v2.92.4'];

const guard = createBrowserStepGuard();
let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = '') {
  guard.mark(name);
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? ` — ${detail}` : ''}`);
}

// ── [v2.92.6-4] [v2.92.6-5] 소스 ──
{
  // 그 차수 범위만(v2.93.0 — 뒤 차수가 서버를 바꿔도 v2.92.6 몫으로 세지 않음 · `chasuRange`)
  const d = chasuDiff(root, { base: BASE, version: 'v2.92.6' }, [], ['server', 'python', 'db']);
  check(`[v2.92.6-4] ${BASE} → v2.92.6 끝 server · python · db 바뀐 줄 0`, d.status === 0 && d.stdout.trim() === '', d.stdout.slice(0, 300) || d.stderr.trim());
  check('[v2.92.6-5] changelog.ts 에 v2.92.6 항목이 있음(맨 앞 고정 안 함)', CHANGELOG.some((e) => e.version === 'v2.92.6'), CHANGELOG[0]?.version);
  const quiet = CHANGELOG.find((e) => e.version === QUIET);
  check(`[v2.92.6-1] ${QUIET} 데이터 — 설명 '' · 목록 [] · 제목 「보이는 변화 없음 — 」 로 시작`, !!quiet && quiet.description === '' && quiet.changes.length === 0 && quiet.title.startsWith('보이는 변화 없음 — '));
}

async function open(browser: Browser, size: { width: number; height: number }) {
  const mobile = size.width < 1280;
  const ctx = await browser.newContext(mobile ? { viewport: size, isMobile: true, hasTouch: true } : { viewport: size });
  await ctx.addInitScript('window.__name = (f) => f');
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 120)));
  await page.route(/\/api\//, (r) =>
    r.request().url().includes('/api/auth/me') ? r.fulfill({ json: { ok: true } }) : r.fulfill({ status: 503, json: { error: '시험 — 없음' } }),
  );
  await guard.step(`페이지 열기(${size.width}×${size.height})`, () => page.goto(`${WEB}/#/settings-changelog`));
  await guard.step('업데이트 내역 기다리기', () => page.getByTestId(`changelog-version-${QUIET}`).waitFor({ timeout: 30_000 }));
  return { page, ctx, errors };
}

const { createServer } = await import('vite');
const vite = await guard.step('Vite 띄우기', async () => {
  const v = await createServer({ root, configFile: path.join(root, 'vite.config.ts'), logLevel: 'error', server: { host: '127.0.0.1', port: PORT, strictPort: true, hmr: false } });
  await v.listen();
  return v;
});
const browser = await guard.step('브라우저 띄우기', () => chromium.launch({ channel: 'chrome' }));
try {
  for (const size of SIZES) {
    const w = size.width;
    const { page, ctx, errors } = await open(browser, size);
    const quiet = CHANGELOG.find((e) => e.version === QUIET)!;
    // 1 — 단추 0 · 글 한 번
    const quietButtons = await page.getByRole('button', { name: new RegExp(QUIET.replace(/\./g, '\\.')) }).count();
    const quietTextCount = async () => page.getByText(quiet.title, { exact: true }).count();
    const before = await quietTextCount();
    // 줄을 눌러도 펼쳐지지 않음(글 그대로 한 번)
    await page.getByTestId(`changelog-version-${QUIET}`).click();
    await page.waitForTimeout(200);
    const after = await quietTextCount();
    check(`[v2.92.6-1] ${w}px ${QUIET} 줄 — 그 버전 이름 단추 0개 · 「보이는 변화 없음 — …」 글 한 번(눌러도 한 번)`, quietButtons === 0 && before === 1 && after === 1, JSON.stringify({ quietButtons, before, after }));

    // 2 — 설명 · 목록이 있는 줄은 단추로 펼치고 접힘
    for (const v of DETAILED) {
      const entry = CHANGELOG.find((e) => e.version === v)!;
      const btn = page.getByRole('button', { name: new RegExp(v.replace(/\./g, '\\.')) });
      const n = await btn.count();
      const e0 = await btn.first().getAttribute('aria-expanded');
      await btn.first().click();
      const e1 = await btn.first().getAttribute('aria-expanded');
      const shown = await page.getByText(entry.description, { exact: true }).isVisible().catch(() => false);
      const items = entry.changes.length ? await page.getByText(entry.changes[0], { exact: true }).isVisible().catch(() => false) : true;
      await btn.first().click();
      const e2 = await btn.first().getAttribute('aria-expanded');
      const hidden = (await page.getByText(entry.description, { exact: true }).count()) === 0;
      check(`[v2.92.6-2] ${w}px ${v} 줄 — 단추 1개 · 펼침(aria-expanded false→true · 설명${entry.changes.length ? ' · 목록' : ''} 보임) · 다시 누르면 접힘`,
        n === 1 && e0 === 'false' && e1 === 'true' && shown && items && e2 === 'false' && hidden, JSON.stringify({ n, e0, e1, shown, items, e2, hidden }));
    }

    // 3 — 버전 글자 왼쪽 위치
    const xs: Record<string, number> = {};
    for (const v of [QUIET, ...DETAILED]) xs[v] = (await page.getByTestId(`changelog-version-${v}`).boundingBox())?.x ?? NaN;
    const spread = Math.max(...Object.values(xs)) - Math.min(...Object.values(xs));
    check(`[v2.92.6-3] ${w}px 한 줄짜리와 단추 줄의 버전 글자 왼쪽 위치 같음(차이 ${spread.toFixed(2)}px · 1px 안)`, Number.isFinite(spread) && spread <= 1, JSON.stringify(xs));

    // [v2.93.0-6] 새 모양 — 지금 버전 · 모두 보임 · 개수 · 맨 앞 펼침
    {
      const first = CHANGELOG[0];
      const sections = await page.locator('[data-measure-skip] > section').count();
      const more = await page.getByRole('button', { name: /이전 버전 더 보기/ }).count();
      const badges = await page.getByText('지금 버전', { exact: true }).count();
      const badgeInFirst = await page.locator('[data-measure-skip] > section').first().getByText('지금 버전', { exact: true }).count();
      check(`[v2.93.0-6] ${w}px 모든 버전 보임(${sections} / ${CHANGELOG.length}) · [이전 버전 더 보기] 0 · 「지금 버전」 딱지 하나(맨 앞 줄)`, sections === CHANGELOG.length && more === 0 && badges === 1 && badgeInFirst === 1, JSON.stringify({ sections, more, badges, badgeInFirst }));
      const fb = page.getByRole('button', { name: new RegExp(first.version.replace(/\./g, '\\.')) });
      if (!first.description && first.changes.length === 0) {
        // 맨 앞이 「보이는 변화 없음」 한 줄짜리(v2.92.6 — 단추 없음)면 펼칠 것이 없다 — 단추 0 · 제목 글 보임 · 「지금 버전」 딱지는 위에서 봄
        const nBtn = await fb.count();
        const titleShown = await page.getByText(first.title, { exact: true }).first().isVisible().catch(() => false);
        check(`[v2.93.0-6] ${w}px 맨 앞(${first.version})은 한 줄짜리 — 단추 0 · 「보이는 변화 없음 — …」 글 보임`, nBtn === 0 && titleShown, JSON.stringify({ nBtn, titleShown }));
      } else {
        const f0 = await fb.first().getAttribute('aria-expanded');
        const firstShown = first.changes.length ? await page.getByText(first.changes[0], { exact: true }).isVisible().catch(() => false) : true;
        await fb.first().click();
        const f1 = await fb.first().getAttribute('aria-expanded');
        await fb.first().click();
        const f2 = await fb.first().getAttribute('aria-expanded');
        check(`[v2.93.0-6] ${w}px 맨 앞(${first.version}) 처음부터 펼침 · 바뀐 것 보임 · 누르면 접힘 · 다시 누르면 펼침`, f0 === 'true' && firstShown && f1 === 'false' && f2 === 'true', JSON.stringify({ f0, firstShown, f1, f2 }));
      }
      const d = CHANGELOG.slice(1).find((e) => e.changes.length > 0)!; // 바뀐 것 목록이 있는 첫 지난 버전
      const row = page.getByRole('button', { name: new RegExp(d.version.replace(/\./g, '\\.')) }).first();
      const rowText = (await row.innerText()).replace(/\s+/g, ' ');
      check(`[v2.93.0-6] ${w}px 펼치는 줄 = 버전 · 날짜 · 바뀐 것 개수(「${rowText}」)`, rowText.includes(d.version) && rowText.includes(d.date) && rowText.includes(`${d.changes.length}개`), rowText);
      if (w < 1280) {
        const h = (await row.boundingBox())?.height ?? 0;
        check(`[v2.93.0-6] ${w}px 폰 줄 높이 44 이상(${h})`, h >= 44, String(h));
      }
    }
    check(`${w}px 화면 오류 0`, errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
} finally {
  await browser.close();
  await vite.close();
}
console.log(`\n결과: 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
