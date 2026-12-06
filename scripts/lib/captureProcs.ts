/**
 * 캡처 찾기 한 곳(v2.92.1 · 공통관리 알림 2026-12-05-4 · 2026-12-06-2) — 「지금 캡처 · 화면 테스트가 도는가」.
 * Stop 훅(`scripts/hooks/stopCheck.ts` — 도는 중이면 검사를 건너뜀)과 Bash · 고치기 전 훅(`scripts/hooks/bashGuard.sh` — 도는 중이면 Work 안 파일 고치기를 막음)이 함께 쓴다.
 *
 * - 대상: `design:check`(`scripts/designCheck.ts`) · 디자인 리뷰 캡처(`scripts/designReviewShots.ts`) · Playwright 를 쓰는 `*:test` 전부
 *   (`desktop:test` 포함 — 고르기는 `checkScope.ts` `splitTests` 와 같은 판단이라 새 브라우저 시험이 저절로 들어간다).
 * - 찾기: `pgrep -fl scripts/`(명령 줄에 그 글이 든 프로세스 · 읽기만 · 끄지 않음) → 명령 줄 낱말 하나가 `scripts/<대상 파일>` 로 끝나는 줄.
 *   `scripts/` 를 쓰는 프로세스가 하나도 없으면 시험 목록을 읽지 않는다(고치기마다 부르므로 빠르게).
 * - 시험 실행(`ALPHASCOPE_HOOK_TEST=1`)에서만 `ALPHASCOPE_CAPTURE_PROCS`(가짜 `pgrep -fl` 출력 — 「pid 명령」 줄들)를 진짜 프로세스 목록 대신 쓴다.
 * - 명령으로 부르면(`tsx scripts/lib/captureProcs.ts`) 찾은 줄을 표준 출력에 내고, 도는 중이면 종료 코드 3 · 아니면 0.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { splitTests } from './checkScope';
import { testing } from './checkPass';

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
      return words.some((w) => {
        const i = w.lastIndexOf('scripts/');
        return i >= 0 && (i === 0 || w[i - 1] === '/') && want.has(w.slice(i));
      });
    });
}

/** 캡처 · 화면 테스트가 도는 중이면 그 프로세스 줄(여럿이면 줄바꿈) · 아니면 '' */
export function captureRunning(root: string = ROOT, env: NodeJS.ProcessEnv = process.env): string {
  const lines = procLines(env);
  if (!lines) return '';
  return matchCapture(lines, captureFiles(root)).join('\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const found = captureRunning();
  if (found) console.log(found);
  process.exitCode = found ? 3 : 0;
}
