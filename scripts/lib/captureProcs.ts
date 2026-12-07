/**
 * 캡처 찾기 한 곳(v2.92.1 · 공통관리 알림 2026-12-05-4 · 2026-12-06-2) — 「지금 캡처 · 화면 테스트가 도는가」.
 * Stop 훅(`scripts/hooks/stopCheck.ts` — 도는 중이면 검사를 건너뜀)과 Bash · 고치기 전 훅(`scripts/hooks/bashGuard.sh` — 도는 중이면 Work 안 파일 고치기 ·
 * 읽기가 아닌 Bash 를 막음)이 함께 쓴다.
 *
 * - 대상: `design:check`(`scripts/designCheck.ts`) · 디자인 리뷰 캡처(`scripts/designReviewShots.ts`) · Playwright 를 쓰는 `*:test` 전부
 *   (`desktop:test` 포함 — 고르기는 `checkScope.ts` `splitTests` 와 같은 판단이라 새 브라우저 시험이 저절로 들어간다).
 * - 찾기: `pgrep -fl scripts/`(명령 줄에 그 글이 든 프로세스 · 읽기만 · 끄지 않음) → 명령 줄 낱말 하나가 `scripts/<대상 파일>` 로 끝나는 줄.
 *   `scripts/` 를 쓰는 프로세스가 하나도 없으면 시험 목록을 읽지 않는다(고치기마다 부르므로 빠르게).
 * - 시험 실행(`ALPHASCOPE_HOOK_TEST=1`)에서만 `ALPHASCOPE_CAPTURE_PROCS`(가짜 `pgrep -fl` 출력 — 「pid 명령」 줄들)를 진짜 프로세스 목록 대신 쓴다.
 * - 명령으로 부르면(`tsx scripts/lib/captureProcs.ts`) 찾은 줄을 표준 출력에 내고, 도는 중이면 종료 코드 3 · 아니면 0.
 * - `--bash '<읽기가 아닌 단계 JSON — readOnlyBash.ts nonReadStages>'`(v2.92.1 캡처 중 읽기만): 캡처가 도는 중이고 단계 가운데
 *   캡처를 돌리는 명령(`captureCommand`)도 · 캡처 PID 만 끄는 `kill`(`killsCapture`)도 아닌 것이 있으면 종료 코드 3(막음) · 아니면 0.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { splitTests } from './checkScope';
import { testing } from './checkPass';
import { command } from '../hooks/readOnlyBash.ts';

export const FAKE_PROCS_ENV = 'ALPHASCOPE_CAPTURE_PROCS';
const ROOT = path.resolve(import.meta.dirname, '..', '..');

/** 늘 대상인 캡처 스크립트(시험이 아닌 것) */
export const CAPTURE_SCRIPTS = ['scripts/designCheck.ts', 'scripts/designReviewShots.ts'];

/** `scripts/` 를 명령 줄에 가진 프로세스 줄 — 없거나 pgrep 을 못 쓰면 '' */
export function procLines(env: NodeJS.ProcessEnv = process.env): string {
  if (testing(env) && env[FAKE_PROCS_ENV] !== undefined) return env[FAKE_PROCS_ENV] ?? '';
  try {
    return execFileSync('/usr/bin/pgrep', ['-fl', 'scripts/'], { encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

/** 대상 파일(저장소 기준 `scripts/…`) — 캡처 스크립트 + Playwright 를 쓰는 `:test` 파일 */
export function captureFiles(root: string = ROOT): string[] {
  let tests: string[] = [];
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as { scripts?: Record<string, string> };
    tests = Object.keys(pkg.scripts ?? {}).filter((n) => n.endsWith(':test'));
  } catch {
    tests = [];
  }
  const split = splitTests(root, tests);
  const browser = split.browser.map((n) => path.relative(root, split.files[n]).split(path.sep).join('/'));
  return [...new Set([...CAPTURE_SCRIPTS, ...browser])].sort();
}

/** 낱말 하나가 대상 파일(`…/scripts/<대상>` 으로 끝남)을 가리키는가 */
function hitsFile(w: string, want: Set<string>): boolean {
  const i = w.lastIndexOf('scripts/');
  return i >= 0 && (i === 0 || w[i - 1] === '/') && want.has(w.slice(i));
}

/** 프로세스 줄 가운데 대상 파일을 도는 줄(자기 프로세스 빼고) */
export function matchCapture(lines: string, files: string[], self: number = process.pid): string[] {
  const want = new Set(files);
  return lines
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .filter((l) => {
      const [pid, ...words] = l.split(/\s+/);
      if (Number(pid) === self) return false;
      return words.some((w) => hitsFile(w, want));
    });
}

/** 대상 파일을 돌리는 npm 스크립트 이름(`design:check` · `desktop:test` …) — `package.json` 에서 대상 파일 낱말을 가진 것 */
export function captureScriptNames(root: string = ROOT, files: string[] = captureFiles(root)): string[] {
  const want = new Set(files);
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as { scripts?: Record<string, string> };
    return Object.entries(pkg.scripts ?? {})
      .filter(([, c]) => c.split(/\s+/).some((w) => hitsFile(w, want)))
      .map(([n]) => n)
      .sort();
  } catch {
    return [];
  }
}

/**
 * 단계 하나가 캡처 · 화면 테스트를 돌리는 명령인가 — 앞 환경 값(`DB_PATH=… `) 뒤가
 * `npm run [-s] <대상 스크립트>` 이거나 `npx tsx` · `tsx` · `node` 로 대상 파일을 돌림(결과를 파일로 보내도 됨).
 */
export function captureCommand(stage: string, files: string[], names: string[]): boolean {
  const argv = command(stage).argv;
  let i = 0;
  while (i < argv.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(argv[i])) i++;
  const [cmd, ...rest] = argv.slice(i);
  if (cmd === 'npm') {
    let j = 0;
    if (rest[j] !== 'run' && rest[j] !== 'run-script') return false;
    j++;
    while (rest[j] === '-s' || rest[j] === '--silent') j++;
    return rest[j] !== undefined && names.includes(rest[j]);
  }
  const base = (cmd ?? '').split('/').pop();
  if (base !== 'npx' && base !== 'tsx' && base !== 'node') return false;
  const want = new Set(files);
  return rest.some((w) => hitsFile(w, want));
}

/** 단계가 캡처 프로세스만 끄는 `kill [-신호] <PID…>` 인가(`pkill` · `killall` · 다른 PID 는 아님) */
export function killsCapture(stage: string, capturePids: Set<string>): boolean {
  const argv = command(stage).argv;
  if (argv[0] !== 'kill') return false;
  let i = 1;
  if (argv[i] === '-s') i += 2;
  else if (argv[i]?.startsWith('-')) i++;
  const pids = argv.slice(i);
  return pids.length > 0 && pids.every((p) => /^\d+$/.test(p) && capturePids.has(p));
}

/**
 * 캡처 중 읽기가 아닌 Bash 를 막을지 — `stages` = 읽기가 아닌 단계(`null` = 명령 바꿔 넣기 등 · 늘 막음 대상).
 * 캡처가 안 돌면 false · 돌면 단계마다 캡처 명령 · 캡처 PID kill 이 아닌 것이 하나라도 있으면 true.
 */
export function blockBash(stages: string[] | null, root: string = ROOT, env: NodeJS.ProcessEnv = process.env): boolean {
  const found = captureRunning(root, env);
  if (!found) return false;
  if (stages === null) return true;
  const files = captureFiles(root);
  const names = captureScriptNames(root, files);
  const pids = new Set(found.split('\n').map((l) => l.trim().split(/\s+/)[0]));
  return stages.some((st) => !captureCommand(st, files, names) && !killsCapture(st, pids));
}

/** 캡처 · 화면 테스트가 도는 중이면 그 프로세스 줄(여럿이면 줄바꿈) · 아니면 '' */
export function captureRunning(root: string = ROOT, env: NodeJS.ProcessEnv = process.env): string {
  const lines = procLines(env);
  if (!lines) return '';
  return matchCapture(lines, captureFiles(root)).join('\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  if (process.argv[2] === '--bash') {
    let stages: string[] | null = null;
    try {
      const v = JSON.parse(process.argv[3] ?? 'null') as unknown;
      stages = Array.isArray(v) ? v.map(String) : null;
    } catch {
      stages = null;
    }
    process.exitCode = blockBash(stages) ? 3 : 0;
  } else {
    const found = captureRunning();
    if (found) console.log(found);
    process.exitCode = found ? 3 : 0;
  }
}
