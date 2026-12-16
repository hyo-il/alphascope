/**
 * 막는 로딩 · 저장하지 않고 나갈 때 묻기 시험(145차 · v2.72.2) — `npm run blockleaveui:test` · ⚠️ `DB_PATH=<사본>` 으로만 돈다(맨 첫 import).
 * 145차 「꼭 지킬 동작」 1~6 을 줄마다 확인한다(시험 이름 앞의 [145-n]).
 *   1 막는 로딩 — 보던 화면을 v2.93.0 에 지워 빠짐(규칙 편집 「저장 중 닫히지 않음」 은 3 이 봄)
 *   2 design:lint 「직접 덮개」 — 가짜 화면 파일(임시 폴더 · 커밋 안 함)이면 실패 · 지금 코드는 0
 *   3 나갈 때 묻기 — 규칙 편집 — 바깥 누름 · 저장 중 · 뒤로 가기
 *   4 문구(소스 검사) · 5 바뀐 파일(주문 · 자동매매 · 서버 · 로그인 · 서버가 함께 쓰는 src · designCheck 판정) · 6 목록 문서 줄 수
 * Vite + Playwright, `/api` 는 모두 `page.route` 가짜(만든 값) — 구글 · 토스 · 서버 호출 0(모르는 `/api` 는 503). 요소는 역할 + 이름 · `data-testid` · data 속성으로 찾는다.
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import { testPort } from './lib/testServerEnv';
import 'dotenv/config';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { chromium, type Browser, type Page } from 'playwright';
import { createBrowserStepGuard } from './lib/browserStepGuard';
import { chasuDiff, type Chasu } from './lib/chasuRange';

const root = path.resolve(import.meta.dirname, '..');
const PORT = testPort(5193); // 함께 돌리기 자리마다 다른 포트(lib/testServerEnv)
const WEB = `http://127.0.0.1:${PORT}`;
/** 이 일의 기준 커밋(v2.72.1) — 5 · 6 은 여기서부터 바뀐 것을 본다 */
const BASE = '9fe0139';
const CHASU: Chasu = { base: BASE, version: 'v2.72.2', end: 'd44bfcf' }; // 끝 = PROMPTS_INDEX 그 줄 마지막 해시(changelog 커밋 뒤 고침 커밋이 더 있었음)

const guard = createBrowserStepGuard();
let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = '') {
  guard.mark(name);
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? ` — ${detail}` : ''}`);
}
/** 손으로 돌릴 때 묶음만 — `PART=3` 등(기계 검사는 늘 전부) */
const PART = process.env.PART ?? '';
const part = (n: string) => PART === '' || PART.split(',').includes(n);

interface Gate {
  wait: Promise<void>;
  open: () => void;
}
function gate(): Gate {
  let open = () => {};
  const wait = new Promise<void>((r) => (open = r));
  return { wait, open };
}

/** 가짜 응답을 늦추는 손잡이 — null 이면 바로 답한다 */
interface Ctl {
  rules: Gate | null;
}

async function open(browser: Browser, size: { width: number; height: number }, hash: string, wait: (p: Page) => Promise<unknown>) {
  const ctx = await browser.newContext({ viewport: size });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 120)));
  const ctl: Ctl = { rules: null };
  // 모르는 /api 는 모두 503(사용자 서버로 가지 않게 — 먼저 단 길이 가장 늦게 본다)
  await page.route('**/api/**', (r) => (r.request().url().includes('/api/auth/me') ? r.fulfill({ json: { ok: true } }) : r.fulfill({ status: 503, json: { error: '시험 — 없음' } })));
  await page.route('**/api/rules', async (r) => {
    if (r.request().method() === 'GET') return r.fulfill({ json: { rules: [] } });
    const g = ctl.rules;
    if (g) await g.wait;
    await r.fulfill({ status: 400, json: { error: '시험 — 저장 안 함' } }).catch(() => {});
  });
  await guard.step(`페이지 열기(${hash})`, () => page.goto(`${WEB}/${hash}`));
  await guard.step('화면 기다리기', () => wait(page));
  return { page, ctx, errors, ctl };
}

const dialogCount = (page: Page, name: string) => page.getByRole('dialog', { name }).count();
const ASK = '저장하지 않고 닫을까요?';
/** 앞에 다른 화면 기록을 하나 쌓는다(뒤로 가기 시험 — 처음 연 화면에서는 뒤로 갈 곳이 없다) */
async function withBackEntry(page: Page, wait: (p: Page) => Promise<unknown>) {
  const here = await page.evaluate(() => location.hash);
  await page.evaluate(() => {
    location.hash = '#/calendar';
  });
  await page.waitForFunction(() => location.hash.startsWith('#/calendar'));
  await page.evaluate((h) => {
    location.hash = h;
  }, here);
  await wait(page);
}
/** 묻는 확인 창 — 제목 · 내용 · 단추 순서(글 단추 — 제목 줄 × 는 글이 없어 빠짐) · 기본 초점 */
async function askShape(page: Page) {
  const d = page.getByRole('dialog', { name: ASK });
  await d.waitFor({ timeout: 5000 });
  const text = (await d.textContent()) ?? '';
  const buttons = (await d.getByRole('button').allTextContents()).map((t) => t.trim()).filter((t) => t !== '');
  const focused = await page.evaluate(() => document.activeElement?.textContent?.trim() ?? '');
  return { text, buttons, focused };
}
const askOk = (s: { text: string; buttons: string[]; focused: string }) =>
  s.text.includes('바꾼 내용이 사라져요') && s.buttons.join('|') === '취소|저장하지 않고 닫기' && s.focused === '취소';

const { createServer } = await import('vite');
const vite = await guard.step('Vite 띄우기', async () => {
  const v = await createServer({ root, configFile: path.join(root, 'vite.config.ts'), logLevel: 'error', server: { host: '127.0.0.1', port: PORT, strictPort: true, hmr: false } });
  await v.listen();
  return v;
});
const browser = await guard.step('브라우저 띄우기', () => chromium.launch({ channel: 'chrome' }));
try {
  // ───────── 2 design:lint 직접 덮개 ─────────
  if (part('2')) {
    const tsx = path.join(root, 'node_modules/tsx/dist/cli.mjs');
    const lint = (env: Record<string, string>) => spawnSync(process.execPath, [tsx, 'scripts/designLint.ts'], { cwd: root, env: { ...process.env, ...env }, encoding: 'utf8' });
    const clean = lint({});
    check('[145-2] 지금 코드 — 직접 덮개 0 · lint 통과', clean.status === 0 && !clean.stdout.includes('[직접 덮개]'), clean.stdout.slice(-300));
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alphascope-lint-145-'));
    try {
      const fake = path.join(dir, 'FakeOverlay.tsx');
      fs.writeFileSync(
        fake,
        [
          'export function Fake({ busy }: { busy: boolean }) {',
          '  return (',
          '    <div>',
          '      <div className="fixed inset-0 z-50 bg-black/70" />',
          '      <div className="absolute inset-0 bg-bg-primary/60" />',
          "      <div className={busy ? 'pointer-events-none opacity-60' : ''} />",
          '      <div className="absolute inset-0 bg-bg-primary" />',
          '    </div>',
          '  );',
          '}',
          '',
        ].join('\n'),
      );
      const r = lint({ DESIGN_LINT_EXTRA: fake });
      const hits = r.stdout.split('\n').filter((l) => l.includes('FakeOverlay.tsx') && l.includes('[직접 덮개]'));
      check('[145-2] 가짜 화면 — fixed 덮개 · 반투명 absolute 덮개 · busy 로 pointer-events 막기 = 3곳 실패(불투명 판은 통과)', r.status === 1 && hits.length === 3, `${r.status} · ${hits.length}`);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // ───────── 3 나갈 때 묻기 ─────────
  if (part('3')) {
    const size = { width: 1440, height: 900 };
    // ④ 규칙 편집(새 규칙) — 묻기 · 저장 중 닫히지 않음
    {
      const { page, ctx, errors, ctl } = await open(browser, size, '#/rules', (p) => p.getByRole('button', { name: '새 규칙 만들기' }).first().waitFor({ timeout: 30_000 }));
      const NAME = '새 규칙 만들기';
      await page.getByRole('button', { name: NAME }).first().click();
      const dlg = page.getByRole('dialog', { name: NAME });
      await dlg.waitFor({ timeout: 5000 });
      await page.keyboard.press('Escape');
      check('[145-3] 규칙 — 바꾸지 않았으면 Esc 로 바로 닫힘', (await dialogCount(page, NAME)) === 0 && (await dialogCount(page, ASK)) === 0);
      await page.getByRole('button', { name: NAME }).first().click();
      await dlg.getByRole('textbox').first().fill('시험 규칙');
      await page.keyboard.press('Escape');
      const s = await askShape(page);
      check('[145-3] 규칙 — 바꾼 뒤 Esc → 확인 창(문구 · 단추 · 기본 초점)', askOk(s), JSON.stringify(s));
      await page.getByRole('dialog', { name: ASK }).getByRole('button', { name: '취소' }).click();
      await dlg.getByRole('button', { name: '취소' }).click();
      await page.getByRole('dialog', { name: ASK }).waitFor({ timeout: 5000 });
      await page.getByRole('dialog', { name: ASK }).getByRole('button', { name: '취소' }).click();
      check('[145-3] 규칙 — 아래 [취소] → 확인 창 → [취소] = 창 그대로', (await dialogCount(page, NAME)) === 1);
      await page.mouse.click(5, 5);
      check('[145-3] 규칙 — 바꾼 뒤 바깥 누름 = 닫히지 않음', (await dialogCount(page, NAME)) === 1 && (await dialogCount(page, ASK)) === 0);
      // 저장 중
      ctl.rules = gate();
      await dlg.getByRole('button', { name: '저장' }).click();
      await page.keyboard.press('Escape');
      check('[145-3] 규칙 — 저장 중에는 Esc 로 닫히지 않음 · 묻지도 않음', (await dialogCount(page, NAME)) === 1 && (await dialogCount(page, ASK)) === 0);
      ctl.rules.open();
      ctl.rules = null;
      await page.waitForFunction(() => document.querySelector('[data-testid="blocking-loader"]') == null, null, { timeout: 5000 });
      // 뒤로 가기(앞에 기록을 쌓은 뒤 다시 열어 바꿈)
      await page.getByRole('dialog', { name: NAME }).getByRole('button', { name: '닫기' }).click();
      await page.getByRole('dialog', { name: ASK }).getByRole('button', { name: '저장하지 않고 닫기' }).click();
      await withBackEntry(page, (p) => p.getByRole('button', { name: NAME }).first().waitFor({ timeout: 10_000 }));
      await page.getByRole('button', { name: NAME }).first().click();
      await dlg.getByRole('textbox').first().fill('시험 규칙');
      const hash0 = await page.evaluate(() => location.hash);
      await page.evaluate(() => history.back());
      await page.getByRole('dialog', { name: ASK }).waitFor({ timeout: 5000 });
      check('[145-3] 규칙 — 바꾼 뒤 뒤로 가기 → 확인 창 · 주소 그대로', (await page.evaluate(() => location.hash)) === hash0 && (await dialogCount(page, NAME)) === 1);
      check('[145-3] 규칙 — 페이지 오류 0', errors.length === 0, errors.join(' | '));
      await ctx.close();
    }
  }

  // ───────── 4 문구(소스 검사) ─────────
  {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.tsx?$/.test(e.name)) files.push(p);
      }
    };
    walk(path.join(root, 'src'));
    const bad: string[] = [];
    let titles = 0;
    for (const f of files) {
      fs.readFileSync(f, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          if (/^\s*(\*|\/\/|\/\*)/.test(line)) return;
          const code = line.replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, '');
          if (/계속 고르기|그냥 닫기|버리기/.test(code)) bad.push(`${path.relative(root, f)}:${i + 1}`);
          if (/title\s*[:=]\s*['"`{]*\s*['"`]저장하지 않고 닫기['"`]/.test(code)) bad.push(`${path.relative(root, f)}:${i + 1} (제목)`);
          // 업데이트 내역(`src/data/changelog.ts`)은 바뀐 것을 알리는 글이라 세지 않는다
          if (/저장하지 않고 닫을까요\?/.test(code) && !f.endsWith(path.join('src', 'data', 'changelog.ts'))) titles++;
        });
    }
    check('[145-4] 화면 글에 「계속 고르기」 · 「그냥 닫기」 · 「버리기」 · 제목 「저장하지 않고 닫기」 0', bad.length === 0, bad.join(', '));
    check('[145-4] 묻는 제목은 「저장하지 않고 닫을까요?」 한 곳(store/leaveGuard)', titles === 1, String(titles));
  }

  // ───────── 5 바뀐 파일 ─────────
  {
    const changed = chasuDiff(root, CHASU, ['--name-only'], []).stdout.split('\n').filter(Boolean);
    // 주문(차트 빠른 주문 · 모의 주문 훅) · 자동매매 실행(server/autoTrading) · 서버 · 로그인
    const forbidden = changed.filter((f) => f.startsWith('server/') || /^src\/(components\/chart\/QuickOrderPanel|hooks\/usePaperTrading|hooks\/usePaperQuickBuy|components\/auth\/|services\/toss\/|hooks\/useAuth)/.test(f));
    check('[145-5] 주문 · 자동매매 실행 · 서버 · 로그인 코드 바뀐 파일 0', forbidden.length === 0, forbidden.join(', '));
    // 자동매매 설정 창 · 처음 켜기 창은 창 막기 · 묻기만 — 서버로 보내는 줄(요청 주소 · 보내는 값)은 그대로
    const sendLines = ['src/components/paper-trading/AutoTradeSettings.tsx', 'src/components/paper-trading/AutoTradeWizard.tsx']
      .flatMap((f) => chasuDiff(root, CHASU, [], [f]).stdout.split('\n'))
      .filter((l) => /^[-+](?![-+])/.test(l) && /\/api\/|json\(|fetch\(|onSave\(|body:/.test(l));
    check('[145-5] 자동매매 설정 · 처음 켜기 창 — 서버로 보내는 줄 바뀐 것 0(창 막기 · 묻기만)', sendLines.length === 0, sendLines.slice(0, 3).join(' | '));
    // 서버가 함께 쓰는 src — 서버 컴파일 목록(`tsconfig.node.json` 프로그램이 실제로 읽는 src 파일)과 겹치는 바뀐 파일 · 업데이트 내역 더하기 말고 0
    const nodeSrc = new Set(
      execFileSync(process.execPath, [path.join(root, 'node_modules/typescript/bin/tsc'), '-p', 'tsconfig.node.json', '--listFilesOnly'], { cwd: root, encoding: 'utf8' })
        .split('\n')
        .map((l) => path.relative(root, l.trim()))
        .filter((f) => f.startsWith('src/')),
    );
    // 145차 범위만 본다(`lib/chasuRange` — 뒤 차수가 ui/tokens.ts 등을 바꿔도 걸리지 않음)
    const shared = chasuDiff(root, CHASU, ['--name-only'], [...nodeSrc]).stdout.split('\n').filter((f) => f && f !== 'src/data/changelog.ts');
    check('[145-5] 서버가 함께 쓰는 src 바뀐 줄 0', shared.length === 0, shared.join(', '));
    const dc = chasuDiff(root, CHASU, [], ['scripts/designCheck.ts']).stdout;
    const removed = dc.split('\n').filter((l) => l.startsWith('-') && !l.startsWith('---'));
    check('[145-5] designCheck.ts 판정 부분 바뀐 줄 0(장면 더하기만 — 지운 줄 0)', removed.length === 0, removed.slice(0, 3).join(' | '));
  }

  // ───────── 6 목록 문서 줄 수 ─────────
  {
    const git = (...a: string[]) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim();
    const common = git('rev-parse', '--path-format=absolute', '--git-common-dir');
    const doc = path.resolve(path.dirname(common), '../../docs/reference/2026-11-18_막는로딩_나갈때묻기_목록.md');
    const at = (f: string) => git('show', `${BASE}:${f}`);
    const files = git('ls-tree', '-r', '--name-only', BASE, 'src').split('\n').filter((f) => f.endsWith('.tsx'));
    const overlayFiles = files.filter((f) => at(f).includes('LoadingOverlay'));
    const dialogFiles = files.filter((f) => /<Dialog\b/.test(at(f)));
    if (!fs.existsSync(doc)) {
      check('[145-6] 목록 문서가 있음', false, doc);
    } else {
      const text = fs.readFileSync(doc, 'utf8');
      const rows = (head: string) => {
        const part = text.split(/^## /m).find((s) => s.startsWith(head)) ?? '';
        return part.split('\n').filter((l) => /^\|\s*`src\//.test(l)).map((l) => l.split('|')[1].trim().replace(/`/g, ''));
      };
      const r1 = rows('1.');
      const r2 = rows('2.');
      const r3 = rows('3.');
      check(`[145-6] 목록 1 — LoadingOverlay 를 쓰던 ${overlayFiles.length}파일이 한 줄씩`, overlayFiles.every((f) => r1.includes(f)) && overlayFiles.length === 19, `${overlayFiles.length} · 빠짐 ${overlayFiles.filter((f) => !r1.includes(f)).join(',')}`);
      check(`[145-6] 목록 2 — <Dialog 를 쓰던 ${dialogFiles.length}파일이 한 줄씩`, dialogFiles.every((f) => r2.includes(f)) && dialogFiles.length === 22, `${dialogFiles.length} · 빠짐 ${dialogFiles.filter((f) => !r2.includes(f)).join(',')}`);
      check('[145-6] 목록 3 — 편집 화면 · 직접 덮개 줄이 있음(1 개 이상)', r3.length >= 1, String(r3.length));
    }
  }
} finally {
  await guard.step('브라우저 닫기', () => browser.close());
  await guard.step('Vite 닫기', () => vite.close());
  guard.stop();
}
console.log(`\n결과: PASS ${pass} · FAIL ${fail}`);
process.exit(fail > 0 ? 1 : 0);
