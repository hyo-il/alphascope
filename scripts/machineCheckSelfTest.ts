/**
 * 기계 검사 나누기 시험(154차 · 버전 그대로 v2.80.0) — `npm run machinecheck:test` · ⚠️ `DB_PATH=<사본>` 으로만 돈다(맨 첫 import · 시험 DB 는 쓰지 않는다).
 * 브라우저 시험이 아니다(Playwright 를 쓰지 않는다).
 *
 * 1. [154-1] 가르기: 브라우저 시험 + 아닌 시험 = `:test` 전부(빠진 것 · 겹친 것 0) · 가짜 파일로 「몇 단계 건너 Playwright」 도 브라우저
 * 2. [154-2] `--quick` 은 브라우저 시험을 하나도 부르지 않는다 — 가짜 시험 목록(임시 폴더)으로 실제로 돌려 부른 표시 파일을 센다 ·
 *    결과표 · `last.json` 에 「브라우저」 칸
 * 3. [154-3] `--plan`: 5분 넘는 시험은 혼자 묶음 · 묶음마다 합이 그 분 안(가짜 시간) · 시험마다 한 번
 * 4. [154-4] `--changed`: 증시 일정 화면 파일 하나 → 일정을 여는 브라우저 시험만(차트 · 매수 판단 시험 없음) · `src/components/ui/` 파일 → 쓰는 화면 시험(v2.83.0) ·
 *    package.json `scripts` 줄만 바뀐 것은 전부가 아님
 * 5. [154-7] 관리 루트 `CLAUDE.md` 150줄 · 15,360바이트 안(CLAUDE.md 2-6 · v2.92.8) · 2-4 새 규칙 줄
 * 6. [154-8] 154차 커밋(메시지 「154차」) · 작업 트리의 앱 코드(`src` · `server` · `python`) 바뀐 줄 0
 * v2.83.0 검사 줄이기 「꼭 지킬 동작」(가짜 저장소 — 임시 폴더 · git · 시험이 부른 표시 파일을 센다):
 * E1 빠짐 0 — 옛 시험 7개의 1280 · 1440 장면(`fixtures/desktop/legacyScenes.json`) ⊂ `desktopScenes.ts` · 장면마다 두 크기 정답 파일 · 이 목록 파일은 Playwright 를 쓰지 않음
 * E2 `--changed` — 가짜 `src/components/ui/Button.tsx` 를 바꾸면 그것을 쓰는 화면의 시험만(까닭 줄) · 안 쓰는 화면 시험은 안 고름 · `desktop:test` 는 늘 · `--run` 이 그것만 부름
 * E3 `--failed` — 가짜 `last.json`(실패 2 · 통과 5) → 실패 2 + `--also` 1 만 부름
 * E4 `--batch` — `--plan 8` 묶음 n 번만 부름(시간 기록이 바뀌어도 얼린 묶음 그대로) · 5분 넘는 시험 혼자 · 같은 시간이면 묶음 목록이 같음 · 이름 순
 * E5 훅 — `hooks:test`(막을 명령 5 · 막지 않을 명령 5 이상) 통과
 * E6 앱 코드 — 이 차수 커밋(메시지 「v2.83.0 검사 줄이기」) · 작업 트리의 `src` · `server` · `python` 바뀐 파일 0
 * v2.92.1 나눠 돌린 전체 검사 기록(가짜 git 저장소 · 가짜 `last.json`):
 * F1 `fullCovered` — 모두 같은 열쇠로 통과면 참 · 하나 빠짐 · 다른 열쇠 · 실패면 거짓
 * F2 앞 묶음(타입 · 린트 · 빌드 + t1)이 같은 코드로 통과한 기록 + 이번 `--only t2` 통과 → 「전체 통과」 기록(`lastFull`) · `--last-full` 이 그 버전을 냄
 * F3 앞 묶음 하나가 빠짐(빌드 기록 없음) · 다른 코드에서 통과 → 「전체」 아님(`lastFull` 없음 · 「남은 것」 줄)
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import { giveUpAfter, LAUNCH_LIMIT_MS, LAUNCH_TRIES, retryOnTimeout } from './lib/retryHang';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { ALWAYS, SCREEN_TEST, DEFAULT_BROWSER_SEC, DEFAULT_JOBS, DEFAULT_PLAIN_SEC, LONG_SEC, estimateSec, jobsFor, makespan, packageJsonScriptsOnly, parallelSeconds, planBatches, planParallel, selectChanged, selectQuick, depsOf, splitTests, testFiles, usesBrowser } from './lib/checkScope';
import { MAX_TEST_SLOT, testPort } from './lib/testServerEnv';
import { allScenes, DESKTOP_GROUPS, DESKTOP_SIZES, fixtureFile, sizeKey } from './lib/desktopScenes';
import { codeState, fullCovered } from './lib/checkPass';

const root = path.resolve(import.meta.dirname, '..');
let pass = 0;
let failCount = 0;
function check(name: string, ok: boolean, detail = '') {
  if (ok) pass++;
  else failCount++;
  console.log(`${ok ? '통과' : '실패'}  ${name}${!ok && detail ? ` — ${detail}` : ''}`);
}
const git = (args: string[]) => spawnSync('git', ['-c', 'core.quotePath=false', ...args], { cwd: root, encoding: 'utf8' }).stdout.split('\n').filter(Boolean);

// ── [154-1] 가르기 ──
const names = Object.keys(testFiles(root));
const split = splitTests(root, names);
{
  const both = split.browser.filter((n) => split.plain.includes(n));
  const missing = names.filter((n) => !split.browser.includes(n) && !split.plain.includes(n));
  check(`[154-1] 브라우저 ${split.browser.length} + 아님 ${split.plain.length} = :test ${names.length} · 겹침 0 · 빠짐 0`, both.length === 0 && missing.length === 0 && split.browser.length + split.plain.length === names.length, `겹침 ${both} · 빠짐 ${missing}`);
  console.log(`  브라우저 시험: ${split.browser.join(' ')}`);
  check('[154-1] 이 시험(machinecheck:test)은 브라우저 아님', split.plain.includes('machinecheck:test'));
  // 브라우저로 가른 시험 파일은 실제로 playwright 를 (직접 또는 건너) 쓰고, 아닌 것은 그 글이 직접 없다
  const directPw = (n: string) => /^\s*import\s[^'"]*from\s+['"](playwright|@playwright\/test)['"]/m.test(fs.readFileSync(split.files[n], 'utf8'));
  check('[154-1] 브라우저 아님으로 가른 시험 파일에 playwright import 0', split.plain.every((n) => !directPw(n)), split.plain.filter(directPw).join(', '));

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'as-mc-split-'));
  try {
    fs.mkdirSync(path.join(tmp, 'lib'));
    fs.writeFileSync(path.join(tmp, 'lib', 'deep.ts'), "import { chromium } from 'playwright';\nexport const x = chromium;\n");
    fs.writeFileSync(path.join(tmp, 'lib', 'mid.ts'), "export { x } from './deep';\n");
    fs.writeFileSync(path.join(tmp, 'a.ts'), "import { x } from './lib/mid';\nconsole.log(x);\n");
    fs.writeFileSync(path.join(tmp, 'b.ts'), "import fs from 'node:fs';\n// playwright 라는 글자만 있음 — chromium.launch()\nconsole.log(fs);\n");
    // 이 파일 글이 동적 import 로 읽히지 않게 이름을 나눠 적는다
    fs.writeFileSync(path.join(tmp, 'c.ts'), `const m = await import('@play${'wright'}/test');\nconsole.log(m);\n`);
    check('[154-1] 가짜: 두 단계 건너 Playwright = 브라우저', usesBrowser(tmp, path.join(tmp, 'a.ts')));
    check('[154-1] 가짜: 글자만 있고 import 없음 = 아님', !usesBrowser(tmp, path.join(tmp, 'b.ts')));
    check('[154-1] 가짜: 동적 import(@playwright/test) = 브라우저', usesBrowser(tmp, path.join(tmp, 'c.ts')));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// ── [154-2] --quick 은 브라우저 시험을 부르지 않는다(가짜 시험 목록으로 실제로 돌림) ──
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'as-mc-quick-'));
  try {
    fs.mkdirSync(path.join(tmp, 'scripts', 'lib'), { recursive: true });
    fs.copyFileSync(path.join(root, 'scripts', 'machineCheck.ts'), path.join(tmp, 'scripts', 'machineCheck.ts'));
    fs.copyFileSync(path.join(root, 'scripts', 'lib', 'checkScope.ts'), path.join(tmp, 'scripts', 'lib', 'checkScope.ts'));
    fs.copyFileSync(path.join(root, 'scripts', 'lib', 'checkPass.ts'), path.join(tmp, 'scripts', 'lib', 'checkPass.ts'));
    fs.copyFileSync(path.join(root, 'scripts', 'lib', 'stepTimes.ts'), path.join(tmp, 'scripts', 'lib', 'stepTimes.ts'));
    fs.symlinkSync(path.join(root, 'node_modules'), path.join(tmp, 'node_modules'));
    fs.symlinkSync(path.join(root, 'python'), path.join(tmp, 'python')); // 지표 엔진 5002 가 없으면 띄운다(끝나면 스스로 끔)
    const mark = (n: string) => `import fs from 'node:fs';\nfs.writeFileSync(${JSON.stringify(path.join(tmp, 'ran'))} + '/${n}', '');\n`;
    fs.mkdirSync(path.join(tmp, 'ran'));
    fs.writeFileSync(path.join(tmp, 'scripts', 'lib', 'browserHelper.ts'), "import { chromium } from 'playwright';\nexport const launch = () => chromium;\n");
    fs.writeFileSync(path.join(tmp, 'scripts', 'plainA.ts'), mark('plainA'));
    fs.writeFileSync(path.join(tmp, 'scripts', 'plainB.ts'), mark('plainB'));
    fs.writeFileSync(path.join(tmp, 'scripts', 'browserA.ts'), "import { chromium } from 'playwright';\n" + mark('browserA') + 'void chromium;\n');
    fs.writeFileSync(path.join(tmp, 'scripts', 'browserB.ts'), "import { launch } from './lib/browserHelper';\n" + mark('browserB') + 'void launch;\n');
    const tsx = 'tsx';
    fs.writeFileSync(path.join(tmp, 'package.json'), JSON.stringify({ name: 'fake', private: true, type: 'module', scripts: {
      'plaina:test': `${tsx} scripts/plainA.ts`, 'plainb:test': `${tsx} scripts/plainB.ts`, 'browsera:test': `${tsx} scripts/browserA.ts`, 'browserb:test': `${tsx} scripts/browserB.ts`,
    } }, null, 2));
    fs.mkdirSync(path.join(tmp, 'db'));
    const db = new Database(path.join(tmp, 'db', 'alphascope.db'));
    db.exec('CREATE TABLE t (a)');
    db.close();
    const cli = path.join(root, 'node_modules/tsx/dist/cli.mjs');
    const env = { ...process.env };
    delete env.DB_PATH;
    const plan = spawnSync(process.execPath, [cli, 'scripts/machineCheck.ts', '--quick', '--plan', '8'], { cwd: tmp, encoding: 'utf8', env });
    check('[154-2] --quick --plan 목록에 가짜 브라우저 시험 0 · 아닌 시험 둘', plan.status === 0 && !/browser[ab]:test/.test(plan.stdout) && /plaina:test/.test(plan.stdout) && /plainb:test/.test(plan.stdout), plan.stdout + plan.stderr);
    const r = spawnSync(process.execPath, [cli, 'scripts/machineCheck.ts', '--quick', '--skip-types', '--skip-lint', '--skip-build'], { cwd: tmp, encoding: 'utf8', env, timeout: 180_000 });
    const ran = fs.readdirSync(path.join(tmp, 'ran')).sort();
    check('[154-2] --quick 을 실제로 돌림 — 부른 것 = plainA · plainB(브라우저 0)', r.status === 0 && ran.join(',') === 'plainA,plainB', `종료 ${r.status} · 부름 ${ran} · ${r.stdout.slice(-600)}${r.stderr.slice(-300)}`);
    const day = fs.readdirSync(path.join(tmp, 'reports', 'machine-check'))[0];
    const ledger = JSON.parse(fs.readFileSync(path.join(tmp, 'reports', 'machine-check', day, 'last.json'), 'utf8')) as { entries: Record<string, { browser?: boolean }> };
    const summary = fs.readFileSync(path.join(tmp, 'reports', 'machine-check', day, 'summary.md'), 'utf8');
    check('[154-2] last.json 시험마다 browser 칸(아니요) · summary.md 「브라우저」 칸', ledger.entries['plaina:test']?.browser === false && /\| 이름 \| 브라우저 \| 결과 \| 초 \|/.test(summary) && /\| browsera:test \| 예 \| 기록 없음/.test(summary), summary);
    check('[154-2] --quick 범위를 다 돌림(2 / 2)', /돌린 시험 2 \/ 2\(--quick 범위\)/.test(r.stdout), r.stdout.slice(-400));
    const b = spawnSync(process.execPath, [cli, 'scripts/machineCheck.ts', '--browser-only', '--plan', '8'], { cwd: tmp, encoding: 'utf8', env });
    check('[154-2] --browser-only --plan 은 가짜 브라우저 시험 둘만 · 타입 · 린트 · 빌드 없음', b.status === 0 && /browsera:test/.test(b.stdout) && /browserb:test/.test(b.stdout) && !/plain[ab]:test/.test(b.stdout) && !/빌드 포함/.test(b.stdout), b.stdout + b.stderr);
    const bad = spawnSync(process.execPath, [cli, 'scripts/machineCheck.ts', '--quick', '--only', 'browsera:test'], { cwd: tmp, encoding: 'utf8', env });
    check('[154-2] --quick 에 브라우저 시험을 --only 로 주면 멈춤(범위 밖)', bad.status === 2 && /범위 밖/.test(bad.stderr), bad.stderr);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// ── [154-3] --plan 묶음(가짜 시간) ──
{
  const sec: Record<string, number> = { a: 400, b: 100, c: 200, d: 250, e: 30, f: 600, g: 120, h: 470 };
  const tests = Object.keys(sec);
  const limit = 8 * 60;
  const head = 60;
  const batches = planBatches(tests, (n) => sec[n], limit, head);
  const flat = batches.flatMap((b) => b.tests);
  check('[154-3] 시험마다 한 번(빠짐 · 겹침 0)', flat.length === tests.length && tests.every((t) => flat.filter((x) => x === t).length === 1), flat.join(','));
  const longs = tests.filter((t) => sec[t] > LONG_SEC);
  check(`[154-3] ${LONG_SEC / 60}분 넘는 시험(${longs})은 혼자 묶음`, longs.every((t) => batches.some((b) => b.tests.length === 1 && b.tests[0] === t && b.alone)));
  check('[154-3] 묶음마다 합 8분 안(혼자 묶음 빼고 · 머리 포함)', batches.filter((b) => !b.alone).every((b) => b.seconds <= limit), batches.map((b) => `${b.tests}:${b.seconds}`).join(' | '));
  check('[154-3] 첫 묶음 = 타입 · 린트 · 빌드(머리)', batches[0].head && batches.filter((b) => b.head).length === 1);
  const noRecord = planBatches(['x', 'y'], () => undefined, limit, null);
  check('[154-3] 시간 기록 없는 시험은 혼자 묶음(planBatches 에 시간을 주지 않을 때)', noRecord.length === 2 && noRecord.every((b) => b.alone && !b.known));
  // 기본 예상 시간 — 기록 없는 브라우저 시험 300초(v2.84.0) · 아닌 시험 10초(새 worktree 첫 실행에서 시험마다 혼자 묶음이 되지 않게 · 한 묶음이 10분을 넘지 않게)
  const isBrowser = new Set(['b1', 'b2', 'b3']);
  const guess = (t: string) => estimateSec(undefined, isBrowser.has(t));
  check(`[v2.84.0] 기록 없음 → 브라우저 ${DEFAULT_BROWSER_SEC}초 · 아님 ${DEFAULT_PLAIN_SEC}초(guessed) · 기록이 있으면 그 값`, DEFAULT_BROWSER_SEC === 300 && DEFAULT_PLAIN_SEC === 10 && guess('b1').seconds === 300 && guess('p1').seconds === 10 && guess('b1').guessed && estimateSec(7, true).seconds === 7 && !estimateSec(7, true).guessed);
  const fresh = ['b1', 'b2', 'b3', 'p1', 'p2', 'p3', 'p4', 'p5'];
  const freshBatches = planBatches(fresh, (t) => guess(t).seconds, limit, null);
  check(
    '[v2.84.0] 기록 없는 시험 8개(브라우저 3 · 아님 5) → 묶음마다 8분 안 · 혼자 묶음 0 · 기록 없는 브라우저 시험은 묶음마다 하나(셋이 한 묶음에 들어가 10분을 넘던 것)',
    freshBatches.every((b) => !b.alone && b.seconds <= limit) && freshBatches.every((b) => b.tests.filter((t) => isBrowser.has(t)).length <= 1) && freshBatches.flatMap((b) => b.tests).length === 8,
    freshBatches.map((b) => `${b.tests}:${b.seconds}`).join(' | '),
  );
}

// ── [154-4] --changed ──
{
  const bt = Object.fromEntries(split.browser.map((n) => [n, split.files[n]]));
  // v2.93.0 — 본보기 화면을 지운 화면에서 증시 일정으로
  const calendarFile = 'src/components/calendar/CalendarView.tsx';
  const r = selectChanged(root, [calendarFile], bt);
  const picked = r.picks.map((p) => p.test).filter((t) => t !== SCREEN_TEST); // 1px 정렬은 화면 파일이면 늘 — 아래 [v2.95.9]
  const hasCalendar = (n: string) => /#\/calendar(?![\w-])|CalendarView/.test(fs.readFileSync(bt[n], 'utf8'));
  check(`[154-4] 증시 일정 화면 파일 → 전부 아님 · 고른 ${picked.length}개 모두 일정 화면을 엶(#/calendar)`, r.full.length === 0 && picked.length > 0 && picked.every(hasCalendar), JSON.stringify(r));
  check('[154-4] 폰 일정 브라우저 시험(mobilesched)은 고름', picked.includes('mobilesched:test'), picked.join(', '));
  const notWanted = ['chartview:test', 'mobilebuyjudge:test', 'mobileaccount:test', 'autotradenotes:test'];
  check(`[154-4] 차트 · 매수 판단 · 계좌 시험은 고르지 않음(${notWanted.join(' · ')})`, notWanted.every((n) => !picked.includes(n)), picked.join(', '));
  // v2.83.0 — 공용 부품도 「전부」 가 아니라 그 부품을 쓰는 화면 시험(사용자 결정 1) · 자세한 확인은 아래 [v2.83.0-E2]
  const ui = selectChanged(root, ['src/components/ui/Button.tsx'], bt);
  check('[154-4] src/components/ui/ 파일 → 「전부」 아님 · 쓰는 화면 시험을 까닭 길과 함께 고름', ui.full.length === 0 && ui.picks.length > 0 && ui.picks.every((p) => p.why.startsWith('바뀐 `ui/Button.tsx`')), JSON.stringify(ui.full));
  // v2.93.3(사용자 결정 2) — 매매 · 서버 공통 파일은 「전부」 가 아니라 그 파일까지 의존이 닿는 브라우저 시험(서버를 띄우는 시험)만
  const trade = selectChanged(root, ['server/autoTrading/sizing.ts', 'server/db.ts'], bt);
  const serverSpawn = ['designrules:test', 'dragreorder:test', 'mobileexplore:test'];
  check(`[154-4 · v2.93.3] 매매 판단 · 서버 공통 파일 → 「전부」 아님 · 서버를 띄우는 브라우저 시험(${serverSpawn.join(' · ')})은 고름`, trade.full.length === 0 && serverSpawn.every((t) => trade.picks.some((p) => p.test === t)), JSON.stringify({ full: trade.full, picks: trade.picks.map((p) => p.test) }));
  check('[v2.93.3] 앱 틀 · 빌드 설정 · 검사 도구 파일 → 「전부」', ['src/App.tsx', 'vite.config.ts', 'scripts/lib/requireCopyDb.ts', 'scripts/machineCheck.ts'].every((f) => selectChanged(root, [f], bt).full.length === 1));
  const swing = selectChanged(root, ['src/components/swing/BuyJudgeView.tsx'], bt);
  check('[154-4] 매수 판단 화면 파일 → mobilebuyjudge 고름 · 일정 전용 시험(mobilesched) 안 고름', swing.picks.some((p) => p.test === 'mobilebuyjudge:test') && !swing.picks.some((p) => p.test === 'mobilesched:test'));
  const onScreen = (f: string) => selectChanged(root, [f], bt).picks.some((p) => p.test === SCREEN_TEST);
  check('[v2.95.9] 화면 파일을 바꾼 차수 → 1px 정렬 시험(screenalign)을 고름 · 화면 밖 파일(환율 계산 · 지표 엔진)은 안 고름', ['src/components/swing/BuyJudgeView.tsx', 'src/components/ui/tokens.ts', calendarFile].every(onScreen) && !['src/utils/fx.ts', 'python/indicators.py'].some(onScreen));
  const pkg = fs.readFileSync(path.join(root, 'package.json'), 'utf8');
  const obj = JSON.parse(pkg) as { scripts: Record<string, string>; dependencies: Record<string, string> };
  const onlyScripts = JSON.stringify({ ...obj, scripts: { ...obj.scripts, 'new:test': 'tsx scripts/x.ts' } });
  const depChange = JSON.stringify({ ...obj, dependencies: { ...obj.dependencies, 'left-pad': '1.0.0' } });
  check('[154-4] package.json scripts 줄만 바뀜 = 전부 아님 · 의존성 바뀜 = 전부', packageJsonScriptsOnly(pkg, onlyScripts) && !packageJsonScriptsOnly(pkg, depChange));
}

// ── [154-7] CLAUDE.md(관리 루트 · git 밖) ──
{
  const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root, encoding: 'utf8' }).trim();
  const md = path.resolve(common, '../../../CLAUDE.md');
  if (!fs.existsSync(md)) console.log(`건너뜀  [154-7] CLAUDE.md 없음(관리 루트 — ${md})`);
  else {
    const text = fs.readFileSync(md, 'utf8');
    const bytes = fs.statSync(md).size;
    // v2.85.0 — 2-4 기계 검사 순서(제자리 수정 · 사용자 결정 2026-11-28 「브라우저 시험은 고친 부분만」) · 1280 그대로 = desktop:test
    const rules = [/`npm run check:quick`/, /그 차수의 새 시험[^\n]*`desktop:test`/, /--failed --also/, /브라우저 시험은 고친 부분만/, /Bash 한 번에 묶음 하나/, /1280 그대로 = `desktop:test`/];
    // v2.92.1 — CLAUDE.md 크기를 줄이며 자세한 두 줄은 `docs/rules/workflow.md` 「검증 등급」 으로 옮김(CLAUDE.md 2-4 가 그 절을 가리킴) — 그 자리에서 본다
    const wf = path.resolve(md, '..', 'docs', 'rules', 'workflow.md');
    const wfText = fs.existsSync(wf) ? fs.readFileSync(wf, 'utf8') : '';
    const moved = [/사용자가 요청할 때만/, /5분 넘는 시험은 혼자/];
    const miss = [...rules.filter((re) => !re.test(text)), ...moved.filter((re) => !re.test(wfText)).map((re) => `workflow.md ${re}`), ...(/`workflow\.md` 「검증 등급」/.test(text) ? [] : ['CLAUDE.md 2-4 → workflow.md 「검증 등급」 가리킴'])].map(String);
    // 한도는 CLAUDE.md 2-6 「150줄 · 15,360바이트 안」 · 공통 구조 문서 10-2(v2.92.8 — 목표 여유는 따로 두지 않음)
    const lines = text.replace(/\n$/, '').split('\n').length;
    check(`[154-7] CLAUDE.md ${lines}줄 ≤ 150 · ${bytes}바이트 ≤ 15,360 · 2-4 규칙 줄(v2.85.0 순서 · 자세한 두 줄은 workflow.md 「검증 등급」)`, lines <= 150 && bytes <= 15_360 && miss.length === 0, miss.join(' · '));
  }
}

// ── [v2.92.8 지침 점검] CLAUDE.md · .claude/rules(관리 루트 · git 밖) — 강조어 0 · paths 머리 · 옛 규칙 줄 0개 지움 ──
{
  const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root, encoding: 'utf8' }).trim();
  const mgmt = path.resolve(common, '../../..');
  const md = path.join(mgmt, 'CLAUDE.md');
  const rulesDir = path.join(mgmt, '.claude', 'rules');
  if (!fs.existsSync(md) || !fs.existsSync(rulesDir)) console.log(`건너뜀  [v2.92.8] CLAUDE.md · .claude/rules 없음(관리 루트 — ${mgmt})`);
  else {
    const ruleFiles = fs.readdirSync(rulesDir).filter((f) => f.endsWith('.md')).map((f) => path.join(rulesDir, f));
    // G1 강조어 — 「IMPORTANT · 반드시 · 절대」 0 · 한 줄에 굵게(**) 쌍이 2개 넘는 줄 0
    const loud: string[] = [];
    for (const f of [md, ...ruleFiles]) {
      fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => {
        if (/IMPORTANT|반드시|절대/.test(l) || (l.match(/\*\*/g) ?? []).length / 2 > 2) loud.push(`${path.basename(f)}:${i + 1}`);
      });
    }
    check(`[v2.92.8 G1] CLAUDE.md · .claude/rules 강조어 0 · 굵게 쌍 2개 넘는 줄 0(${ruleFiles.length + 1}개 파일)`, loud.length === 0, loud.join(' · '));
    // G2 .claude/rules 파일마다 머리 `paths:`(그 파일을 다룰 때만 읽힘) · 경로는 관리 루트 기준 `workspace/alphascope/…` 등
    const noPaths = ruleFiles.filter((f) => !/^---\npaths:\n(\s+- "[^"]+"\n)+---\n/.test(fs.readFileSync(f, 'utf8'))).map((f) => path.basename(f));
    check(`[v2.92.8 G2] .claude/rules ${ruleFiles.length}개 모두 머리 paths:`, ruleFiles.length > 0 && noPaths.length === 0, noPaths.join(' · '));
    // G3 옛 CLAUDE.md(관리 루트 커밋 93e3b44 — v2.92.8 시작 때) 규칙 줄(- · 표 · > · 번호)마다 새 자리가 있다(굵게 · ⚠️ 를 빼고 같은 줄)
    let old = '';
    try {
      old = execFileSync('git', ['-C', mgmt, 'show', '93e3b44:CLAUDE.md'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    } catch {
      old = '';
    }
    if (!old) console.log('건너뜀  [v2.92.8 G3] 관리 루트 커밋 93e3b44 없음');
    else {
      const norm = (l: string) => l.replace(/\*\*/g, '').replace(/⚠️/g, '').replace(/^\s*(?:[->]|\d+\.)\s*/, '').replace(/\s+/g, ' ').trim();
      const isRule = (l: string) => { const t = l.trim(); return t.startsWith('|') ? !/^\|[-| ]+\|$/.test(t) : /^(-|>|\d+\.)\s/.test(t); };
      const dirFiles = (d: string) => (fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.md')).map((f) => path.join(d, f)) : []);
      const pool = new Set<string>();
      let allText = '';
      for (const f of [md, ...ruleFiles, ...dirFiles(path.join(mgmt, 'docs', 'rules')), ...dirFiles(path.join(mgmt, 'docs', '일지'))]) {
        const text = fs.readFileSync(f, 'utf8');
        allText += `${text}\n`;
        for (const l of text.split('\n')) pool.add(norm(l));
      }
      // v2.92.8 이 뜻을 바꾼 두 줄(푸시 · 크기 한도)은 새 글로 본다 · v2.93.2(맥 토스 발급 끄기)가 뜻을 바꾼 두 줄(시험 둘째 import = 가짜 토스 · 모의 데이터 모드 조건) · v2.93.3 네 줄도
      const changed: Record<number, RegExp> = {
        27: /푸시는 기계 검사 통과 · 비밀값 스캔 0 뒤 Claude Code 가/, // 알림 2026-12-24-1
        // v2.95.2(푸시 · 배포 = Claude Code — 알림 2026-12-24-1 · 위험 동작 = 주황 — 공통 12절)가 뜻을 바꾼 다섯 줄
        29: /끝나면 ① 검증 ② 비밀값 스캔 ③ \**단계마다 걸린 시간 표\**[^\n]*를 보고하고 푸시 · 배포한다/,
        36: /배포는 시간 상관없이 지시서 끝에 바로\(2026-12-24 사용자\)/, // v2.95.3 — 배포 시간대 없앰(사용자 결정 2026-12-24)
        125: /오라클 \**처음 설정 · 첫 배포\**[^\n]*그 뒤 배포도 Claude Code/,
        167: /빨강은 셋에만\(하락 · 매도 · 틀린 칸[^\n]*위험 동작 = 주황 `danger`/,
        168: /빨간 표시는 필수 칸이 틀렸을 때만[^\n]*`--color-invalid` · 맨 `border-invalid` 는 `design:lint` 실패/,
        97: /150줄 · 15,360바이트 안/,
        44: /시험은 `DB_PATH=<사본>` 으로만 — `\*:test` 전부와 `design:check` 는 첫 import 가 사용자 DB 면 멈춘다/,
        122: /`\.env` 는 이름만 적는다 · `TOSS_TOKEN_SOURCE=file`\(오라클\) 말고는 모의 데이터 모드/,
        // v2.93.3(검사 시간 줄이기)이 뜻을 바꾼 네 줄 — 등급 3 의 전체 검사 · 「하나씩 — 토큰 429」 · 전체 검사 조건 · 빠른 검사 범위
        70: /\| 3 매매 판단 \|[^\n]*\| 1 \+ 바이트 비교\(2-3\) \+ 「꼭 지킬 동작」 테스트/,
        75: /1\. 작업 중: 바뀐 곳 시험만\(`check:\*` 는 함께 돎\)/,
        80: /`check:all` 은 전체 검사 뒤 5버전 · 지시서 머리 「전체 검사」 때만/,
        76: /`npm run check:quick`\(타입 · 린트 · 빌드 · 늘 도는 시험 · 바뀐 곳이 닿는 시험\)/,
        // v2.94.0(단추 크기 · 화면 틀)이 뜻을 바꾼 두 줄 — 옛 CLAUDE.md 에서 `.claude/rules/화면_디자인.md` 로 옮겨 간 줄이라 그 파일에서 찾는다
        54: /실패는 `ui\/LoadError`\(「!」 · 빨강 없음\) \+ \[다시 시도\]/,
        164: /단추 크기는 공통 여섯 가지\(`공통_화면부품\.md` 9-1/,
        // v2.94.2(포트 자기 칸만 · 공통 6-2-1)가 뜻을 바꾼 한 줄 — 옛 「사용자 포트가 떠 있으면 시작하지 않고 보고」 → 「건드리지 않되 기다리지 않음」(새 글은 `workflow.md` 「CLAUDE.md 에서 옮긴 전문」 테스트 서버 줄)
        45: /테스트 서버[^\n]*스위치 일곱 끔[^\n]*사용자 포트\(4000 · 5001 · 5173\)는 건드리지 않되 기다리지 않음\**\(자기 칸만 봄 · 공통 6-2-1\)/,
      };
      const oldLines = old.split('\n');
      const ruleNos = oldLines.map((l, i) => (isRule(l) ? i + 1 : 0)).filter(Boolean);
      const lost = ruleNos.filter((n) => (changed[n] ? !changed[n].test(allText) : !pool.has(norm(oldLines[n - 1]))));
      check(`[v2.92.8 G3] 옛 CLAUDE.md 규칙 줄 ${ruleNos.length}개 — 새 자리 없는 줄 0(CLAUDE.md · .claude/rules · docs/rules · docs/일지)`, ruleNos.length > 100 && lost.length === 0, lost.map((n) => `${n}: ${oldLines[n - 1].slice(0, 40)}`).join(' · '));
    }
  }
}

// ── [154-8] 앱 코드 바뀐 줄 0 — 154차 커밋(메시지 「154차」) · (지금 하는 중이면) 작업 트리 ──
{
  const APP = ['src', 'server', 'python'];
  const commits = git(['log', '--format=%h', '--grep=^154차', '69dd7e0..HEAD']);
  const touched = commits.flatMap((c) => git(['show', '--format=', '--name-only', c, '--', ...APP]).map((f) => `${c}:${f}`));
  const headIs154 = commits.length > 0 && git(['rev-parse', '--short', 'HEAD'])[0] === git(['rev-parse', '--short', commits[0]])[0];
  const work = headIs154 ? [...git(['diff', '--name-only', 'HEAD', '--', ...APP]), ...git(['ls-files', '--others', '--exclude-standard', '--', ...APP]).filter((f) => !fs.lstatSync(path.join(root, f)).isSymbolicLink())] : [];
  check(`[154-8] 154차 커밋 ${commits.length}개${headIs154 ? ' + 작업 트리' : ''} — 앱 코드(src · server · python) 바뀐 파일 0`, commits.length > 0 && touched.length === 0 && work.length === 0, [...touched, ...work].join(', '));
}

// ── v2.83.0 검사 줄이기 E1 ~ E6 ──
const cli = path.join(root, 'node_modules/tsx/dist/cli.mjs');
const kstDay = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
/** 가짜 저장소 — machineCheck · checkScope · checkPass 사본 + 가짜 시험(부르면 ran/<이름> 표시) + 사본 DB 자리 */
function fakeRepo(tag: string, tests: Record<string, { browser?: boolean; file?: string }>, extra: (dir: string) => void = () => {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `as-mc-${tag}-`));
  fs.mkdirSync(path.join(dir, 'scripts', 'lib'), { recursive: true });
  fs.copyFileSync(path.join(root, 'scripts', 'machineCheck.ts'), path.join(dir, 'scripts', 'machineCheck.ts'));
  fs.copyFileSync(path.join(root, 'scripts', 'lib', 'checkScope.ts'), path.join(dir, 'scripts', 'lib', 'checkScope.ts'));
  fs.copyFileSync(path.join(root, 'scripts', 'lib', 'checkPass.ts'), path.join(dir, 'scripts', 'lib', 'checkPass.ts'));
  fs.copyFileSync(path.join(root, 'scripts', 'lib', 'stepTimes.ts'), path.join(dir, 'scripts', 'lib', 'stepTimes.ts'));
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(dir, 'node_modules'));
  fs.symlinkSync(path.join(root, 'python'), path.join(dir, 'python'));
  fs.mkdirSync(path.join(dir, 'ran'));
  const scripts: Record<string, string> = {};
  for (const [name, t] of Object.entries(tests)) {
    const file = t.file ?? `scripts/${name.replace(/:test$/, '').replace(/\W/g, '_')}.ts`;
    const mark = `import fs from 'node:fs';\nfs.writeFileSync(${JSON.stringify(path.join(dir, 'ran'))} + '/${name.replace(/:test$/, '')}', '');\n`;
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    if (!fs.existsSync(path.join(dir, file))) fs.writeFileSync(path.join(dir, file), (t.browser ? "import { chromium } from 'playwright';\nvoid chromium;\n" : '') + mark);
    scripts[name] = `tsx ${file}`;
  }
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'fake', private: true, type: 'module', scripts }, null, 2));
  fs.mkdirSync(path.join(dir, 'db'));
  const db = new Database(path.join(dir, 'db', 'alphascope.db'));
  db.exec('CREATE TABLE t (a)');
  db.close();
  extra(dir);
  return dir;
}
const mc = (dir: string, args: string[]) => {
  const env = { ...process.env };
  delete env.DB_PATH;
  return spawnSync(process.execPath, [cli, 'scripts/machineCheck.ts', ...args], { cwd: dir, encoding: 'utf8', env, timeout: 240_000 });
};
const ranOf = (dir: string) => fs.readdirSync(path.join(dir, 'ran')).sort();
const clearRan = (dir: string) => {
  for (const f of fs.readdirSync(path.join(dir, 'ran'))) fs.rmSync(path.join(dir, 'ran', f));
};
const writeLedger = (dir: string, entries: Record<string, { result: string; seconds: number; browser?: boolean }>) => {
  const day = path.join(dir, 'reports', 'machine-check', kstDay());
  fs.mkdirSync(day, { recursive: true });
  const e = Object.fromEntries(Object.entries(entries).map(([n, v]) => [n, { kind: 'test', browser: v.browser ?? false, result: v.result, seconds: v.seconds, at: '2026-11-28 00:00:00' }]));
  fs.writeFileSync(path.join(day, 'last.json'), JSON.stringify({ updatedAt: '2026-11-28 00:00:00', entries: e }, null, 2));
};

// E1 빠짐 0
{
  const legacy = JSON.parse(fs.readFileSync(path.join(root, 'scripts/fixtures/desktop/legacyScenes.json'), 'utf8')).scenes as { test: string; check: string; size: string; name: string }[];
  const sizes = new Set(DESKTOP_SIZES.map(sizeKey));
  const missing = legacy.filter((l) => {
    const g = DESKTOP_GROUPS.find((x) => x.from.test === l.test);
    return !g || !sizes.has(l.size) || !g.runs.some((r) => r.steps.some((st) => st.name === l.name));
  });
  const tests = [...new Set(legacy.map((l) => l.test))].sort();
  check(`[v2.83.0-E1] 빠짐 0 — 옛 시험 ${tests.length}개(${tests.join(' · ')})의 1280 · 1440 장면 ${legacy.length}개 ⊂ desktopScenes.ts`, legacy.length === 62 && missing.length === 0, missing.map((m) => `${m.test} ${m.size} ${m.name}`).join(' | '));
  const scenes = allScenes();
  const noFile = scenes.flatMap((sc) => DESKTOP_SIZES.filter((sz) => !fs.existsSync(fixtureFile(sz, sc.group, sc.name))).map((sz) => `${sizeKey(sz)} ${sc.id}`));
  check(`[v2.83.0-E1] 장면 ${scenes.length}개 × 두 크기 정답 파일 있음 · 장면 이름 겹침 0`, noFile.length === 0 && new Set(scenes.map((x) => x.id)).size === scenes.length, noFile.join(' | '));
  check('[v2.83.0-E1] desktopScenes.ts 는 Playwright 를 쓰지 않음(브라우저 없는 시험이 읽음) · desktop:test 는 브라우저 시험', !usesBrowser(root, path.join(root, 'scripts/lib/desktopScenes.ts')) && split.browser.includes('desktop:test'));
  const oldFixtures = ['mobileAccount', 'mobileBuyJudge', 'mobileChart', 'mobileFrame', 'mobileSched', 'mobileTable', 'mobileTouch'].filter((d) => fs.existsSync(path.join(root, 'scripts/fixtures', d, 'desk.json')));
  const oldCode = Object.entries(split.files).filter(([n, f]) => /^mobile/.test(n) && /deskSnapshot|desk\.json/.test(fs.readFileSync(f, 'utf8'))).map(([n]) => n);
  check('[v2.83.0-E1] 옛 시험의 desk.json 0개 · 1280 비교 코드(deskSnapshot) 0곳', oldFixtures.length === 0 && oldCode.length === 0, [...oldFixtures, ...oldCode].join(' '));
}

// E2 --changed — 가짜 src(화면 a 는 Button 을 씀 · 화면 b 는 안 씀)
{
  const dir = fakeRepo('changed', { 'ta:test': { browser: true }, 'tb:test': { browser: true }, 'desktop:test': { browser: true }, 'plain:test': {} }, (d) => {
    const w = (f: string, t: string) => {
      fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true });
      fs.writeFileSync(path.join(d, f), t);
    };
    w('src/App.tsx', "import PageA from './components/a/PageA';\nimport PageB from './components/b/PageB';\nexport function App(p: string) {\n  switch (p) {\n    case 'pagea':\n      return <PageA />;\n    case 'pageb':\n      return <PageB />;\n  }\n}\n");
    w('src/components/ui/Button.tsx', 'export const Button = () => null;\n');
    w('src/components/a/Panel.tsx', "import { Button } from '../ui/Button';\nexport const Panel = Button;\n");
    w('src/components/a/PageA.tsx', "import { Panel } from './Panel';\nexport default Panel;\n");
    w('src/components/b/PageB.tsx', 'export default () => null;\n');
    // 시험 글 — ta 는 #/pagea 를 엶 · tb 는 #/pageb
    fs.appendFileSync(path.join(d, 'scripts/ta.ts'), "const HASH = '#/pagea';\nvoid HASH;\n");
    fs.appendFileSync(path.join(d, 'scripts/tb.ts'), "const HASH = '#/pageb';\nvoid HASH;\n");
  });
  try {
    const g = (args: string[]) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd: dir, encoding: 'utf8' });
    fs.writeFileSync(path.join(dir, '.gitignore'), 'node_modules\npython\nran\nreports\ndb\n');
    g(['init', '-q']);
    g(['add', '-A']);
    g(['commit', '-q', '-m', 'base']);
    fs.appendFileSync(path.join(dir, 'src/components/ui/Button.tsx'), '// 바꿈\n');
    const bt = { 'ta:test': path.join(dir, 'scripts/ta.ts'), 'tb:test': path.join(dir, 'scripts/tb.ts'), 'desktop:test': path.join(dir, 'scripts/desktop.ts') };
    const r = selectChanged(dir, ['src/components/ui/Button.tsx'], bt);
    check('[v2.83.0-E2] 가짜 ui/Button.tsx → 쓰는 화면 시험 ta 만 고름(안 쓰는 화면 tb 안 고름) · 「전부」 아님', r.full.length === 0 && r.picks.map((p) => p.test).join(',') === 'ta:test', JSON.stringify(r));
    check('[v2.83.0-E2] 까닭 줄 = 바뀐 파일 → 쓰는 파일 → 화면 폴더 → #/page → 시험', r.picks[0]?.why === '바뀐 `ui/Button.tsx` → `a/Panel.tsx` → `#/pagea` → ta:test', r.picks[0]?.why);
    const list = mc(dir, ['--changed', 'HEAD']);
    check('[v2.83.0-E2] --changed 목록 = ta + desktop:test(늘) · tb · 브라우저 아닌 시험 없음 · 돌리지 않음', list.status === 0 && /ta:test/.test(list.stdout) && /\+ desktop:test: 1280 그대로/.test(list.stdout) && !/tb:test/.test(list.stdout) && ranOf(dir).length === 0 && ALWAYS.includes('desktop:test'), list.stdout + list.stderr);
    writeLedger(dir, { 'ta:test': { result: 'pass', seconds: 3, browser: true }, 'desktop:test': { result: 'pass', seconds: 3, browser: true } });
    const run = mc(dir, ['--changed', 'HEAD', '--run']);
    check('[v2.83.0-E2] --changed --run 이 부른 것 = desktop · ta(tb · plain 0)', run.status === 0 && ranOf(dir).join(',') === 'desktop,ta', `종료 ${run.status} · 부름 ${ranOf(dir)} · ${run.stdout.slice(-500)}${run.stderr.slice(-300)}`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// E3 --failed — 실패 2 · 통과 5 + --also 1
{
  const names = ['t1', 't2', 't3', 't4', 't5', 't6', 't7'].map((n) => `${n}:test`);
  const dir = fakeRepo('failed', Object.fromEntries(names.map((n) => [n, {}])));
  try {
    writeLedger(dir, Object.fromEntries(names.map((n) => [n, { result: n === 't2:test' ? 'fail' : n === 't6:test' ? 'timeout' : 'pass', seconds: 2 }])));
    const r = mc(dir, ['--failed', '--also', 't4:test']);
    check('[v2.83.0-E3] --failed --also t4 → 부른 것 = 실패 t2 · 시간 초과 t6 + t4(통과 5개 중 다른 것 0)', r.status === 0 && ranOf(dir).join(',') === 't2,t4,t6', `종료 ${r.status} · 부름 ${ranOf(dir)} · ${r.stdout.slice(-400)}${r.stderr.slice(-300)}`);
    const bad = mc(dir, ['--failed', '--only', 't1:test']);
    check('[v2.83.0-E3] --failed 에 --only 를 함께 주면 멈춤(종료 2)', bad.status === 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// E4 --batch — 얼린 묶음 · 5분 넘는 시험 혼자 · 같은 시간이면 같은 목록 · 이름 순
{
  const sec: Record<string, number> = { t1: 100, t2: 400, t3: 200, t4: 250, t5: 30, t6: 120, t7: 470 };
  const names = Object.keys(sec).map((n) => `${n}:test`);
  const dir = fakeRepo('batch', Object.fromEntries(names.map((n) => [n, {}])));
  try {
    writeLedger(dir, Object.fromEntries(names.map((n) => [n, { result: 'pass', seconds: sec[n.replace(':test', '')] }])));
    // 옛 묶음(하나씩 — 합 · 5분 넘는 시험 혼자)은 `--jobs 1` 로 본다(v2.93.3 — 기본은 함께 돌리기 · 아래 [v2.93.3-P])
    const scope = ['--skip-types', '--skip-lint', '--skip-build', '--jobs', '1'];
    const p1 = mc(dir, [...scope, '--plan', '8']);
    const lines = (o: string) => o.split('\n').filter((l) => /^\d+\. /.test(l)).map((l) => l.replace(/^\d+\. [^—]*— /, ''));
    const want = ['t1:test', 't2:test', 't3:test, t4:test, t5:test', 't6:test', 't7:test'];
    check('[v2.83.0-E4] --plan 8 묶음 = 이름 순 · 5분 넘는 t2 · t7 혼자 · 묶음마다 8분 안', p1.status === 0 && JSON.stringify(lines(p1.stdout)) === JSON.stringify(want), lines(p1.stdout).join(' | '));
    const p2 = mc(dir, [...scope, '--plan', '8']);
    check('[v2.83.0-E4] 같은 시간이면 묶음 목록이 같음(두 번 짬)', JSON.stringify(lines(p2.stdout)) === JSON.stringify(lines(p1.stdout)));
    // 시간 기록을 바꿔도(t3 → 10초 · t6 → 400초) 얼린 묶음 3 은 그대로
    writeLedger(dir, Object.fromEntries(names.map((n) => [n, { result: 'pass', seconds: ({ t3: 10, t6: 400 } as Record<string, number>)[n.replace(':test', '')] ?? sec[n.replace(':test', '')] }])));
    const b3 = mc(dir, [...scope, '--batch', '3']);
    check('[v2.83.0-E4] --batch 3 → 얼린 묶음 3(t3 · t4 · t5)만 부름 — 시간 기록이 바뀌어도 같음', b3.status === 0 && ranOf(dir).join(',') === 't3,t4,t5', `종료 ${b3.status} · 부름 ${ranOf(dir)} · ${b3.stdout.slice(-400)}${b3.stderr.slice(-300)}`);
    clearRan(dir);
    const b2 = mc(dir, [...scope, '--batch', '2']);
    check('[v2.83.0-E4] --batch 2 → 5분 넘는 t2 혼자', b2.status === 0 && ranOf(dir).join(',') === 't2');
    const none = mc(dir, [...scope, '--batch', '9']);
    check('[v2.83.0-E4] 없는 묶음 번호 → 멈춤(종료 2)', none.status === 2 && /묶음 9 이 없습니다/.test(none.stderr), none.stderr);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// ── v2.92.1 F1 ~ F3 나눠 돌린 전체 검사 기록 ──
{
  const e = (result: string, key?: string) => ({ result, ...(key ? { key } : {}) });
  const req = ['tsc app', 'build', 't1', 't2'];
  const all = { 'tsc app': e('pass', 'K'), build: e('pass', 'K'), t1: e('pass', 'K'), t2: e('pass', 'K') };
  check('[v2.92.1-F1] fullCovered — 모두 같은 열쇠로 통과 → 전체', fullCovered(all, req, 'K').ok);
  check('[v2.92.1-F1] 하나 빠짐 → 아님(빠진 이름)', JSON.stringify(fullCovered({ ...all, build: undefined as never }, req, 'K').missing) === '["build"]');
  check('[v2.92.1-F1] 다른 코드(열쇠)에서 통과 · 열쇠 없음 → 아님', !fullCovered({ ...all, t1: e('pass', 'J') }, req, 'K').ok && !fullCovered({ ...all, t1: e('pass') }, req, 'K').ok);
  check('[v2.92.1-F1] 실패 · 시간 초과가 있으면 → 아님', !fullCovered({ ...all, t2: e('fail', 'K') }, req, 'K').ok && !fullCovered({ ...all, t2: e('timeout', 'K') }, req, 'K').ok);
  check('[v2.92.1-F1] 꼭 있을 것이 비면 → 아님', !fullCovered({}, [], 'K').ok);

  const HEAD = ['tsc app', 'tsc node', 'design:lint', 'build'];
  const gitRepo = (dir: string) => {
    fs.writeFileSync(path.join(dir, '.gitignore'), 'reports/\nran/\ndb/\nnode_modules\npython\n');
    fs.mkdirSync(path.join(dir, 'src', 'data'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'src', 'data', 'changelog.ts'), "export const CHANGELOG = [{ version: 'v9.9.9' }];\n");
    const g = (...a: string[]) => execFileSync('git', ['-C', dir, '-c', 'user.name=시험', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8' });
    g('init', '-q');
    g('add', '-A');
    g('commit', '-q', '-m', '처음');
  };
  const fakeLedger = (dir: string, names: string[], key: string) => {
    const day = path.join(dir, 'reports', 'machine-check', kstDay());
    fs.mkdirSync(day, { recursive: true });
    const entries = Object.fromEntries(names.map((n) => [n, { kind: HEAD.includes(n) ? 'build' : 'test', result: 'pass', seconds: 1, at: '2026-12-06 00:00:00', key }]));
    fs.writeFileSync(path.join(day, 'last.json'), JSON.stringify({ updatedAt: '2026-12-06 00:00:00', entries }, null, 2));
  };
  const recordOf = (dir: string) => {
    try {
      return JSON.parse(fs.readFileSync(path.join(dir, 'reports', 'machine-check', 'check-passed.json'), 'utf8')) as { lastFull?: { version: string }; passed?: { scope: string } };
    } catch {
      return {};
    }
  };
  // F2 — 앞 묶음 + 이번 묶음 = 전체
  const d2 = fakeRepo('full', { 't1:test': {}, 't2:test': {} }, gitRepo);
  try {
    const key = codeState(d2)!.key;
    fakeLedger(d2, [...HEAD, 't1:test'], key);
    const r = mc(d2, ['--only', 't2:test', '--skip-types', '--skip-lint', '--skip-build']);
    const rec = recordOf(d2);
    const last = mc(d2, ['--last-full']);
    check('[v2.92.1-F2] 앞 묶음(타입 · 린트 · 빌드 + t1) 같은 코드 통과 + 이번 --only t2 통과 → 「전체 통과」 기록 남김', r.status === 0 && rec.lastFull?.version === '9.9.9' && rec.passed?.scope === 'full' && /전체 통과 기록 남김\(나눠 돌린 묶음 합침\)/.test(r.stdout), `종료 ${r.status} · ${JSON.stringify(rec)} · ${r.stdout.slice(-300)}${r.stderr.slice(-300)}`);
    check('[v2.92.1-F2] --last-full → 「마지막 전체 검사 v9.9.9」(돌리지 않음)', last.status === 0 && /^마지막 전체 검사 v9\.9\.9 · /.test(last.stdout) && ranOf(d2).join(',') === 't2', `${last.stdout}${last.stderr}`);
  } finally {
    fs.rmSync(d2, { recursive: true, force: true });
  }
  // F3 — 하나 빠짐 · 다른 코드
  const d3 = fakeRepo('notfull', { 't1:test': {}, 't2:test': {} }, gitRepo);
  try {
    const key = codeState(d3)!.key;
    fakeLedger(d3, ['tsc app', 'tsc node', 'design:lint', 't1:test'], key);
    const r1 = mc(d3, ['--only', 't2:test', '--skip-types', '--skip-lint', '--skip-build']);
    check('[v2.92.1-F3] 앞 묶음 하나 빠짐(빌드 기록 없음) → 「전체」 아님 · 남은 것 줄', r1.status === 0 && !recordOf(d3).lastFull && /전체 통과까지 남은 것 1개.*build/.test(r1.stdout), `${JSON.stringify(recordOf(d3))} · ${r1.stdout.slice(-300)}`);
    fakeLedger(d3, [...HEAD, 't1:test'], 'f'.repeat(64));
    const r2 = mc(d3, ['--only', 't2:test', '--skip-types', '--skip-lint', '--skip-build']);
    const none = mc(d3, ['--last-full']);
    check('[v2.92.1-F3] 앞 묶음이 다른 코드에서 통과 → 「전체」 아님 · --last-full 은 「기록 없음」', r2.status === 0 && !recordOf(d3).lastFull && none.stdout.trim() === '마지막 전체 검사 기록 없음', `${JSON.stringify(recordOf(d3))} · ${none.stdout}`);
  } finally {
    fs.rmSync(d3, { recursive: true, force: true });
  }
}

// E5 훅
{
  // 한도 180초 — 혼자면 30초 안팎이지만 빌드 · 다른 시험과 함께 돌면 69초까지 걸려 60초에서 중간에 잘렸다(v2.95.1)
  const r = spawnSync(process.execPath, [cli, 'scripts/hooksSelfTest.ts'], { cwd: root, encoding: 'utf8', env: process.env, timeout: 180_000 });
  const blocked = (r.stdout.match(/^PASS {2}\[C-훅\] 막음/gm) ?? []).length;
  const allowed = (r.stdout.match(/^PASS {2}\[C-훅\] 통과/gm) ?? []).length;
  check(`[v2.83.0-E5] 훅 — 막을 명령 ${blocked}개 종료 2 · 막지 않을 명령 ${allowed}개 통과(hooks:test)`, r.status === 0 && blocked >= 5 && allowed >= 5, r.stdout.slice(-600));
}

// E6 앱 코드 바뀐 파일 0 — 이 차수 중(HEAD 가 기준 2c3265d 이거나 이 차수 커밋)이면 기준 → 작업 트리를 git diff 로 직접 ·
//    뒤 차수에서는 이 차수 커밋(메시지 「v2.83.0 검사 줄이기」)만 본다(뒤 차수의 정당한 변경을 세지 않게)
{
  const APP = ['src', 'server', 'python'];
  const BASE_COMMIT = '2c3265d';
  const commits = git(['log', '--format=%h', '--grep=^v2.83.0 검사 줄이기', `${BASE_COMMIT}..HEAD`]);
  const headShort = git(['rev-parse', '--short=7', 'HEAD'])[0];
  const headMsg = git(['log', '-1', '--format=%s'])[0] ?? '';
  const during = headShort === BASE_COMMIT || /^v2\.83\.0 검사 줄이기/.test(headMsg);
  const files = during
    ? [...git(['diff', '--name-only', BASE_COMMIT, '--', ...APP]), ...git(['ls-files', '--others', '--exclude-standard', '--', ...APP]).filter((f) => !fs.lstatSync(path.join(root, f)).isSymbolicLink())]
    : commits.flatMap((c) => git(['show', '--format=', '--name-only', c, '--', ...APP]).map((f) => `${c}:${f}`));
  check(`[v2.83.0-E6] 앱 코드(src · server · python) 바뀐 파일 0 — ${during ? `${BASE_COMMIT} → 작업 트리(git diff 직접)` : `이 차수 커밋 ${commits.length}개`}`, (during || commits.length > 0) && files.length === 0, files.join(', '));
}

// ── v2.93.3 빠른 검사 고르기 Q1 ~ Q3 ──
// Q1 진짜 저장소 — 화면 파일 하나 · 서버 파일 하나(꼭 지킬 동작 2)
{
  const plain = Object.fromEntries(split.plain.map((n) => [n, split.files[n]]));
  const AREA = ['autotrade:test', 'buyjudge:test', 'cashflow:test', 'accountsview:test', 'auth:test', 'homepage:test', 'quickorder:test', 'recheck:test', 'rules:test', 'tossguard:test', 'tossauthfile:test', 'tosstoken:test', 'deploy:test', 'deployremote:test', 'oraclereport:test', 'prevclose:test', 'investorflow:test', 'heatmapsession:test', 'marketbrief:test', 'testclock:test'];
  const screen = selectQuick(root, ['src/components/settings/Changelog.tsx'], plain);
  const sp = screen.picks.map((p) => p.test);
  check(`[v2.93.3-Q1] 화면 파일 하나(Changelog.tsx) → 토스 · 서버 · 매매 · 자동매매 시험 0 · 「전부」 아님(고른 것: ${sp.join(' · ') || '없음'})`, screen.full.length === 0 && sp.every((t) => !AREA.includes(t)), sp.filter((t) => AREA.includes(t)).join(', '));
  check('[v2.93.3-Q1] 늘 도는 시험 = machinecheck · hooks · tidy · testguard · imagesize(5)', screen.always.map((a) => a.test).join(',') === 'hooks:test,imagesize:test,machinecheck:test,testguard:test,tidy:test', screen.always.map((a) => a.test).join(','));
  const srv = selectQuick(root, ['server/autoTrading/sizing.ts'], plain);
  const vp = srv.picks.map((p) => p.test);
  check(`[v2.93.3-Q1] 서버 파일 하나(server/autoTrading/sizing.ts) → 그 영역 시험(autotrade · buyjudge · cashflow + 서버를 띄우는 시험) 들어감 · 「전부」 아님(${vp.length}개)`, srv.full.length === 0 && ['autotrade:test', 'buyjudge:test', 'cashflow:test', 'auth:test'].every((t) => vp.includes(t)) && vp.length < split.plain.length, vp.join(' · '));
  check('[v2.93.3-Q1] 까닭 줄 = 바뀐 파일 ← 따라간 길 → 시험', srv.picks.find((p) => p.test === 'autotrade:test')?.why === '바뀐 `server/autoTrading/sizing.ts` ← `scripts/autoTradingSelfTest.ts`(import · 글 경로) → autotrade:test', srv.picks.find((p) => p.test === 'autotrade:test')?.why);
  check('[v2.93.3-Q1] 문서만 바뀜 → 고른 시험 0(늘 도는 것만)', selectQuick(root, ['docs/x.md'], plain).picks.length === 0);
  check('[v2.93.3-Q1] 앱 틀 · 빌드 설정 · 검사 도구 → 「전부」(App.tsx · package-lock · requireCopyDb)', ['src/App.tsx', 'package-lock.json', 'scripts/lib/requireCopyDb.ts'].every((f) => selectQuick(root, [f], plain).full.length === 1));
  check('[v2.93.3-Q1] 소스를 훑는 시험은 모두 고르기 표에 있음(QUICK_ALWAYS · SCAN_DIRS · SCAN_FIXED — 새 시험이 저절로 빠지지 않게)', screen.unlisted.length === 0, screen.unlisted.join(', '));
}
// Q2 따라가기 — 주석 · 문서 속 경로는 따라가지 않음 · 코드의 글 경로는 따라감
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'as-mc-deps-'));
  try {
    const w = (f: string, t: string) => {
      fs.mkdirSync(path.dirname(path.join(tmp, f)), { recursive: true });
      fs.writeFileSync(path.join(tmp, f), t);
    };
    w('server/index.ts', "import { a } from './a';\nexport const x = a;\n");
    w('server/a.ts', "// 'server/b.ts' 는 주석이라 따라가지 않음\nexport const a = 1;\n");
    w('server/b.ts', 'export const b = 2;\n');
    w('docs/x.md', '`server/b.ts`\n');
    // 서버를 띄우는 모양(글 경로) — tossguard 의 「서버를 띄우는 시험」 찾기에 걸리지 않게 경로를 변수로 둔다
    w('scripts/t.ts', "const entry = 'server/index.ts';\nrun('tsx', [entry]);\nconst d = 'docs/x.md';\n");
    const deps = depsOf(tmp, 'scripts/t.ts');
    check('[v2.93.3-Q2] 글 경로(spawn server/index.ts) → 그 import 까지 따라감 · 주석 · 문서 속 경로는 따라가지 않음', deps.files.has('server/index.ts') && deps.files.has('server/a.ts') && deps.files.has('docs/x.md') && !deps.files.has('server/b.ts'), [...deps.files.keys()].join(', '));
    check('[v2.93.3-Q2] 따라간 길 = 시험 파일부터', JSON.stringify(deps.files.get('server/a.ts')) === '["scripts/t.ts","server/index.ts","server/a.ts"]', JSON.stringify(deps.files.get('server/a.ts')));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
// Q3 가짜 저장소에서 실제로 — 통과 기록의 커밋이 기준 · 늘 + 닿는 시험만 부름 · 빌드 설정이 바뀌면 전부 · --all 은 전부
{
  // 늘 도는 machinecheck:test 의 가짜 파일은 다른 이름(맥 파일 이름은 대소문자를 가리지 않아 scripts/machinecheck.ts = machineCheck.ts)
  const dir = fakeRepo('quick', { 'machinecheck:test': { file: 'scripts/mc_self.ts' }, 'a:test': {}, 'b:test': {}, 'c:test': {} }, (d) => {
    fs.mkdirSync(path.join(d, 'server'), { recursive: true });
    fs.writeFileSync(path.join(d, 'server', 'x.ts'), 'export const x = 1;\n');
    fs.writeFileSync(path.join(d, 'server', 'y.ts'), 'export const y = 1;\n');
    fs.appendFileSync(path.join(d, 'scripts', 'a.ts'), "import { x } from '../server/x';\nvoid x;\n");
    fs.appendFileSync(path.join(d, 'scripts', 'b.ts'), "const SERVER = 'server/y.ts';\nvoid SERVER;\n");
    fs.writeFileSync(path.join(d, '.gitignore'), 'node_modules\npython\nran\nreports\ndb\n');
  });
  try {
    const g = (...a: string[]) => execFileSync('git', ['-C', dir, '-c', 'user.name=시험', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8' });
    g('init', '-q');
    g('add', '-A');
    g('commit', '-q', '-m', '처음');
    const head = g('rev-parse', 'HEAD').trim();
    fs.mkdirSync(path.join(dir, 'reports', 'machine-check'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'reports', 'machine-check', 'check-passed.json'), JSON.stringify({ repo: fs.realpathSync(dir), passed: { key: 'k', head, dirty: false, scope: 'quick', version: '', at: '2026-12-16T00:00:00Z', seconds: 1 } }));
    const skip = ['--quick', '--skip-types', '--skip-lint', '--skip-build'];
    const none = mc(dir, skip);
    check('[v2.93.3-Q3] 아무것도 안 바뀜 → 늘 도는 시험만(machinecheck) · 고른 까닭 줄', none.status === 0 && ranOf(dir).join(',') === 'machinecheck' && /빠른 검사 고르기 — 기준 [0-9a-f]{7}\(마지막 통과 기록/.test(none.stdout) && /· machinecheck:test: 늘 — /.test(none.stdout), `${ranOf(dir)} · ${none.stdout.slice(0, 600)}${none.stderr.slice(-300)}`);
    clearRan(dir);
    fs.appendFileSync(path.join(dir, 'server', 'y.ts'), '// 바꿈\n');
    const one = mc(dir, skip);
    check('[v2.93.3-Q3] server/y.ts 를 바꿈 → 그 경로를 글로 적은 b + 늘(machinecheck)만 부름(a · c 0) · 범위를 다 돌림', one.status === 0 && ranOf(dir).join(',') === 'b,machinecheck' && /\+ 바뀐 `server\/y\.ts` ← `scripts\/b\.ts`/.test(one.stdout) && /돌린 시험 2 \/ 2\(--quick 범위\)/.test(one.stdout), `${ranOf(dir)} · ${one.stdout.slice(0, 800)}`);
    clearRan(dir);
    const all = mc(dir, [...skip, '--all']);
    check('[v2.93.3-Q3] --all → 브라우저 없는 시험 전부(4)', all.status === 0 && ranOf(dir).join(',') === 'a,b,c,machinecheck', `${ranOf(dir)}`);
    clearRan(dir);
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')) as Record<string, unknown>;
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ ...pkg, dependencies: { 'left-pad': '1.0.0' } }, null, 2));
    const full = mc(dir, skip);
    check('[v2.93.3-Q3] 빌드 · 의존성 설정(package.json 의존성)이 바뀜 → 「전부」 안내 · 전부 부름', full.status === 0 && ranOf(dir).join(',') === 'a,b,c,machinecheck' && /⚠️ 전부 — 브라우저 없는 시험 전부/.test(full.stdout), `${ranOf(dir)} · ${full.stdout.slice(0, 500)}`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// ── v2.93.3 함께 돌리기 P1 ~ P4 ──
// P1 함께 도는 수 · 묶음(예상 벽시계)
{
  check('[v2.93.3-P1] 함께 도는 수 기본 브라우저 3 · 아님 4 · 코어 수 안(11 → 3 · 4 · 4 → 3 · 1 · 2 → 1 · 1)', DEFAULT_JOBS.browser === 3 && DEFAULT_JOBS.plain === 4 && JSON.stringify(jobsFor(DEFAULT_JOBS, 11)) === '{"browser":3,"plain":4}' && JSON.stringify(jobsFor(DEFAULT_JOBS, 4)) === '{"browser":3,"plain":1}' && JSON.stringify(jobsFor(DEFAULT_JOBS, 2)) === '{"browser":1,"plain":1}');
  check('[v2.93.3-P1] makespan — 긴 것부터 빈 자리에 나눔(300 · 200 · 100 · 100 을 둘에 → 300+100 · 200+100 = 400 · 하나에 → 700)', makespan([100, 300, 100, 200], 2) === 400 && makespan([100, 300, 100, 200], 1) === 700);
  const sec: Record<string, number> = { b1: 320, b2: 250, b3: 160, b4: 150, b5: 100, b6: 80, p1: 50, p2: 30, p3: 20 };
  const names = Object.keys(sec);
  const isB = (n: string) => n.startsWith('b');
  const plan = planParallel(names, (n) => sec[n], isB, { browser: 3, plain: 4 }, 480, 15);
  const flat = plan.flatMap((b) => b.tests);
  check('[v2.93.3-P1] 함께 묶음 — 시험마다 한 번 · 묶음마다 예상 벽시계 8분 안(머리 포함)', flat.length === names.length && new Set(flat).size === names.length && plan.every((b) => b.seconds <= 480), plan.map((b) => `${b.tests}:${b.seconds}`).join(' | '));
  check('[v2.93.3-P1] 하나씩이면 1,160초인 시험 9개가 함께(3 · 4)면 한 묶음 · 예상 405초(머리 15 + 브라우저 줄 셋에 긴 것부터 나눠 가장 늦은 줄 390)', plan.length === 1 && plan[0].seconds === 405, JSON.stringify(plan));
  check('[v2.93.3-P1] parallelSeconds — 혼자 시험(ALONE)은 다른 시험과 겹치지 않게 더함', parallelSeconds(['b1', 'b2'], (n) => sec[n], isB, { browser: 3, plain: 4 }) === 320);
}

// R1 멈춘 크롬 다시 띄우기(lib/retryHang · lib/chromeLaunch · v2.94.6)
{
  const timeout = () => Object.assign(new Error('멈춤'), { name: 'TimeoutError' });
  const tryRun = async (failures: Error[]) => {
    let runs = 0;
    const notes: number[] = [];
    const out = await retryOnTimeout(async () => { runs++; const e = failures.shift(); if (e) throw e; return 'ok'; }, 3, (n) => notes.push(n)).catch((e: Error) => e.message);
    return `${out}/${runs}/${notes.join('')}`;
  };
  check('[v2.94.6-R1] 띄우기 — 시간 초과면 다시(두 번 멈춤 → 셋째에 성공) · 세 번 다 멈추면 실패 · 다른 오류는 다시 하지 않고 바로 실패', (await tryRun([timeout(), timeout()])) === 'ok/3/12' && (await tryRun([timeout(), timeout(), timeout()])) === '멈춤/3/12' && (await tryRun([new Error('다른 오류')])) === '다른 오류/1/');
  let late = 0;
  await giveUpAfter(new Promise(() => undefined), 20, () => late++);
  await giveUpAfter(Promise.resolve(), 1000, () => (late += 10));
  const thrown = await giveUpAfter(Promise.reject(new Error('닫기 오류')), 1000, () => (late += 100)).then(() => '', (e: Error) => e.message);
  check('[v2.94.6-R1] 닫기 — 늦으면 넘어감 · 제때 끝나면 그대로 · 난 오류는 숨기지 않음', late === 1 && thrown === '닫기 오류', `${late} · ${thrown}`);
  check('[v2.94.6-R1] 세 번 다 멈춰도 단계 감시(55초) 안', LAUNCH_LIMIT_MS * LAUNCH_TRIES < 55_000);
  // 따로 띄운 서버(detached)가 시험이 process.exit 로 끝날 때 함께 꺼지는지 — 가짜 서버(60초 기다리기)로
  const script = `import { spawn } from 'node:child_process'; import { killOnExit } from ${JSON.stringify(path.join(root, 'scripts/lib/killOnExit.ts'))}; const c = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { detached: true, stdio: 'ignore' }); killOnExit(c); c.on('spawn', () => { console.log(c.pid); process.exit(1); });`;
  const left = spawnSync(process.execPath, [path.join(root, 'node_modules/tsx/dist/cli.mjs'), '--input-type=module', '-e', script], { cwd: root, encoding: 'utf8', timeout: 20_000 });
  const pid = Number(left.stdout.trim());
  let alive = pid > 0;
  for (let i = 0; i < 40 && alive; i++) {
    try { process.kill(pid, 0); await new Promise((r) => setTimeout(r, 50)); } catch { alive = false; }
  }
  check('[v2.94.6-R1] killOnExit — 시험이 process.exit(1) 로 끝나도 따로 띄운 서버가 남지 않음', pid > 0 && left.status === 1 && !alive, `pid ${pid} · 종료 ${left.status} · ${left.stderr.slice(-200)}`);
  const bare = fs.readdirSync(path.join(root, 'scripts')).filter((f) => f.endsWith('.ts') && f !== 'machineCheckSelfTest.ts').filter((f) => { const t = fs.readFileSync(path.join(root, 'scripts', f), 'utf8'); return t.includes('chromium.launch(') && !/import [^\n]*'\.\/lib\/(browserStepGuard|chromeLaunch)'/.test(t); });
  check('[v2.94.6-R1] 크롬을 띄우는 스크립트는 모두 이 길로(browserStepGuard 또는 chromeLaunch import)', bare.length === 0, bare.join(', '));
}

// P2 포트 · 사본 DB 자리 — 시험 파일마다 `testPort` · 자리끼리 겹침 0 · 사용자 포트와 겹침 0
{
  const files = Object.values(split.files);
  const fixed = files.flatMap((f) => fs.readFileSync(f, 'utf8').split('\n').map((l, i) => ({ f, l, i })).filter(({ l }) => /^const \w*PORT = \d+;|listen\(\d{4}|withServer\(\d{4}|port: \d{4}\b/.test(l)).map(({ f, i, l }) => `${path.basename(f)}:${i + 1} ${l.trim().slice(0, 50)}`));
  check(`[v2.93.3-P2] 시험 파일 ${files.length}개 — 포트를 숫자로 바로 쓰는 줄 0(모두 testPort)`, fixed.length === 0, fixed.join(' | '));
  const bases = [...new Set(files.flatMap((f) => [...fs.readFileSync(f, 'utf8').matchAll(/testPort\((\d+)\)/g)].map((m) => Number(m[1]))))].sort();
  const seen = new Map<number, string>();
  const clash: string[] = [];
  for (let slot = 0; slot <= MAX_TEST_SLOT; slot++) {
    for (const b of bases) {
      const p = testPort(b, { TEST_SLOT: String(slot) });
      const who = `자리 ${slot} · ${b}`;
      if (seen.has(p)) clash.push(`${p}: ${seen.get(p)} = ${who}`);
      seen.set(p, who);
      if ([4000, 5001, 5173, 5002].includes(p) || p >= 49152) clash.push(`${p}: ${who} — 사용자 · 지표 엔진 · 임시 포트 범위`);
    }
  }
  check(`[v2.93.3-P2] 적힌 포트 ${bases.length}개 × 자리 0 ~ ${MAX_TEST_SLOT} — 포트 겹침 0 · 사용자 포트(4000 · 5001 · 5173) · 지표 엔진 5002 · 임시 포트 범위와 겹침 0`, bases.length >= 20 && clash.length === 0, clash.slice(0, 5).join(' | '));
  check('[v2.93.3-P2] 자리 없음(손으로 돌림) = 적힌 포트 그대로 · 범위 밖 포트는 멈춤', testPort(5197, {}) === 5197 && testPort(5197, { TEST_SLOT: '0' }) === 5197 && (() => { try { testPort(4000, {}); return false; } catch { return true; } })());
  const mk = files.flatMap((f) => fs.readFileSync(f, 'utf8').split('\n').filter((l) => /os\.tmpdir\(\)/.test(l) && !/mkdtemp|process\.pid|^\s*(\*|\/\/)/.test(l) && !/['"`]as-outside\.txt/.test(l)).map((l) => `${path.basename(f)}: ${l.trim().slice(0, 60)}`));
  check('[v2.93.3-P2] 시험 임시 폴더 — os.tmpdir() 아래는 mkdtemp(시험마다 새 이름) 또는 프로세스 번호 이름뿐(고정 이름 0)', mk.length === 0, mk.join(' | '));
}

// P3 한순간에 함께 돈 가장 많은 수 — 시작하는 때마다 그때 돌던 것을 센다(「한 번이라도 겹친 수」 로 세면 긴 시험 하나에 앞뒤 시험이 차례로 겹쳐 실제보다 많게 나온다)
const peakTogether = (spans: { start: number; end: number }[]) => Math.max(0, ...spans.map((s) => spans.filter((o) => o.start <= s.start && s.start < o.end).length));
check('[v2.94.4-P3] 함께 돈 수 세기 — 긴 것 하나에 앞뒤로 차례로 겹쳐도 한순간 수만(둘씩 → 2 · 셋이 한꺼번에 → 3 · 맞닿음은 겹침 아님)', peakTogether([{ start: 0, end: 9 }, { start: 1, end: 3 }, { start: 3, end: 5 }, { start: 6, end: 8 }]) === 2 && peakTogether([{ start: 0, end: 5 }, { start: 1, end: 5 }, { start: 2, end: 5 }]) === 3 && peakTogether([]) === 0);

// P3 함께 돌리기를 실제로(가짜 시험 — 1.5초씩 · 브라우저 5 · 아님 6 · 혼자 1)
{
  const b = ['b1', 'b2', 'b3', 'b4', 'b5'];
  const pl = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'];
  const tests: Record<string, { browser?: boolean }> = Object.fromEntries([...b.map((n) => [`${n}:test`, { browser: true }]), ...pl.map((n) => [`${n}:test`, {}]), ['solo:test', {}]]);
  const dir = fakeRepo('parallel', tests, (d) => {
    const ran = path.join(d, 'ran');
    for (const n of [...b, ...pl, 'solo']) {
      const body = `${b.includes(n) ? "import { chromium } from 'playwright';\nvoid chromium;\n" : ''}import fs from 'node:fs';\nconst start = Date.now();\nawait new Promise((r) => setTimeout(r, 1500));\nfs.writeFileSync(${JSON.stringify(ran)} + '/${n}', JSON.stringify({ slot: process.env.TEST_SLOT, db: process.env.DB_PATH, start, end: Date.now() }));\n`;
      fs.writeFileSync(path.join(d, 'scripts', `${n}.ts`), body);
    }
    const scope = path.join(d, 'scripts', 'lib', 'checkScope.ts');
    fs.writeFileSync(scope, fs.readFileSync(scope, 'utf8').replace('export const ALONE: Record<string, string> = {};', "export const ALONE: Record<string, string> = { 'solo:test': '가짜 — 혼자 돎 시험' };"));
  });
  try {
    const r = mc(dir, ['--skip-types', '--skip-lint', '--skip-build', '--jobs', '3,4']);
    const got = Object.fromEntries(fs.readdirSync(path.join(dir, 'ran')).map((n) => [n, JSON.parse(fs.readFileSync(path.join(dir, 'ran', n), 'utf8')) as { slot: string; db: string; start: number; end: number }]));
    const most = (ns: string[]) => peakTogether(ns.filter((n) => got[n]).map((n) => got[n]));
    check('[v2.93.3-P3] 12개 모두 돌고 통과(종료 0)', r.status === 0 && Object.keys(got).length === 12, `종료 ${r.status} · ${Object.keys(got)} · ${r.stdout.slice(-500)}${r.stderr.slice(-300)}`);
    check('[v2.93.3-P3] 함께 돈 수 — 브라우저 줄 3 · 아닌 줄 4(넘지 않음 · 실제로 겹침)', most(b) === 3 && most(pl) === 4, `브라우저 ${most(b)} · 아님 ${most(pl)}`);
    const all = Object.keys(got);
    const overlapClash = all.flatMap((n) => all.filter((m) => m > n && got[m].start < got[n].end && got[n].start < got[m].end && (got[m].slot === got[n].slot || got[m].db === got[n].db)).map((m) => `${n}·${m}`));
    check('[v2.93.3-P3] 겹쳐 돈 시험끼리 자리 번호(TEST_SLOT — 포트) · 사본 DB 겹침 0 · 사본은 시험마다 다른 파일', overlapClash.length === 0 && new Set(all.map((n) => got[n].db)).size === all.length, overlapClash.join(' | '));
    const solo = got.solo;
    check('[v2.93.3-P3] 혼자 시험(ALONE)은 다른 시험이 모두 끝난 뒤 혼자 · 까닭 줄', !!solo && all.filter((n) => n !== 'solo').every((n) => got[n].end <= solo.start) && /solo:test 혼자 돎 — 가짜/.test(r.stdout), r.stdout.slice(-400));
    check('[v2.93.3-P3] 벽시계 줄 · 결과표 모양 그대로(이름 · 브라우저 · 결과 · 초)', /걸린 시간\(벽시계\) [\d.]+초 .*함께 돌림\(브라우저 3 · 아님 4/.test(r.stdout) && /\| 이름 \| 브라우저 \| 결과 \| 초 \|/.test(r.stdout), r.stdout.slice(-600));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

console.log(`\n결과: 통과 ${pass} · 실패 ${failCount}`);
process.exit(failCount ? 1 : 0);
