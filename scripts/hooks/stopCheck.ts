/**
 * Stop 훅(v2.92.1): 끝내기 전 빠른 검사(`npm run check:quick`) — 관리 루트 `.claude/settings.json` 이 부른다. 자세한 것: 관리 루트 `docs/rules/훅.md`.
 *
 * 입력(표준 입력 JSON — Claude Code hooks 문서 Stop 절): `stop_hook_active` = 이미 Stop 훅 때문에 다시 일하는 중.
 * 차례(겹치지 않게 — 공통 일하는 법 7-1 · 참고 구현 AgentOffice `scripts/hooks/stop-check.cjs`):
 *   ⓪ 캡처 · 화면 테스트가 도는 중(`scripts/lib/captureProcs.ts` — 고치기 전 훅과 같은 찾기) → 0 · 검사 · 막기 없음 · 통과 기록 · 본 코드 기록을 남기지 않음
 *   ① 지금 코드(검사가 보는 파일들의 내용 해시 — 커밋 번호는 보지 않음)가 통과 기록과 같음 → 0(검사 안 돎 · 검사 뒤 커밋만 해도 같음)
 *   ② 지난 Stop 때 본 코드(seen)와 같고 그때 통과 → 0(질문에 답만)
 *   ③ stop_hook_active 참 · seen 과 같은 코드 · 그때 실패(고치지 않고 끝내려 함) → 0(같은 실패로 또 막지 않음 · 다음 차례에 다시 검사)
 *   ④ 그 밖 → check:quick(돌리는 동안만 「검사 중」 표시) · 실패면 실패 요약을 표준 오류로 + 종료 코드 2 · 통과면 0 + 통과 기록
 *      · 한도(`LIMIT_SEC` — 설정 timeout 보다 조금 짧게 · 빠른 검사 평소 약 181초의 2배 안)를 넘으면 검사 프로세스 무리를 끄고 막지 않음(0)
 * 한 번마다 실행 기록 한 줄(`~/Library/Caches/Alphascope/hooks.log` · 최근 50줄 — `checkPass.ts` hookLog). git 을 읽지 못하는 등 판단할 수 없으면 막지 않는다(0).
 * 시험 실행(`ALPHASCOPE_HOOK_TEST=1`)에서만 `ALPHASCOPE_STOP_REPO` · `ALPHASCOPE_STOP_CHECK_CMD`(JSON {cmd,args}) · `ALPHASCOPE_STOP_LIMIT_MS` 로
 * 가짜 저장소 · 가짜 검사 · 짧은 한도를 쓴다(캡처 찾기는 `ALPHASCOPE_CAPTURE_PROCS` — `captureProcs.ts`).
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { codeState, endMarker, hookLog, markPassed, markSeen, recordFor, startMarker, testing } from '../lib/checkPass';
import { captureRunning } from '../lib/captureProcs';

const FAIL_LINES = 120;
/** 관리 루트 `.claude/settings.json` Stop 훅 timeout(초) — `hooks:test` 가 같은지 본다 */
export const SETTINGS_TIMEOUT_SEC = 360;
/** 이 한도를 넘으면 검사를 끄고 막지 않는다 — 설정 timeout 보다 조금 짧게(Claude Code 가 먼저 끊지 않게) */
export const LIMIT_SEC = 340;
const KILL_GRACE_MS = 3000;

function readInput(): { stop_hook_active?: unknown } {
  try {
    const raw = fs.readFileSync(0, 'utf8');
    return raw.trim() ? (JSON.parse(raw) as { stop_hook_active?: unknown }) : {};
  } catch {
    return {};
  }
}

function setup(env: NodeJS.ProcessEnv = process.env) {
  const fake = testing(env);
  const repo = fake && env.ALPHASCOPE_STOP_REPO ? path.resolve(env.ALPHASCOPE_STOP_REPO) : path.resolve(import.meta.dirname, '..', '..');
  const check = fake && env.ALPHASCOPE_STOP_CHECK_CMD ? (JSON.parse(env.ALPHASCOPE_STOP_CHECK_CMD) as { cmd: string; args: string[] }) : { cmd: 'npm', args: ['run', '-s', 'check:quick'] };
  const limitMs = fake && Number(env.ALPHASCOPE_STOP_LIMIT_MS) > 0 ? Number(env.ALPHASCOPE_STOP_LIMIT_MS) : LIMIT_SEC * 1000;
  // 캡처 찾기는 늘 이 저장소의 시험 목록으로(가짜 저장소에는 package.json 이 없다)
  const self = path.resolve(import.meta.dirname, '..', '..');
  return { repo, check, limitMs, self };
}

function summary(out: string): string {
  const lines = out.replace(/\x1b\[[0-9;]*m/g, '').trimEnd().split('\n');
  return lines.length > FAIL_LINES ? [`… (앞 ${lines.length - FAIL_LINES}줄 생략)`, ...lines.slice(-FAIL_LINES)].join('\n') : lines.join('\n');
}

/** 자기가 띄운 무리에만 신호 */
function killGroup(pid: number | undefined, sig: NodeJS.Signals) {
  if (!pid) return;
  try {
    process.kill(-pid, sig);
  } catch {
    /* 이미 끝남 */
  }
}

/** 검사를 새 프로세스 무리로 돌림 · 한도를 넘으면 그 무리를 끔 · 훅이 꺼지면(timeout · 중단) 무리도 끄고 표시를 지움 */
function runCheck(check: { cmd: string; args: string[] }, cwd: string, limitMs: number, marker: string | null): Promise<{ status: number | null; error: Error | null; out: string; timedOut: boolean }> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let timedOut = false;
    let error: Error | null = null;
    let done = false;
    const timers: NodeJS.Timeout[] = [];
    const child = spawn(check.cmd, check.args ?? [], { cwd, detached: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' } });
    const onSignal = () => {
      killGroup(child.pid, 'SIGTERM');
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500);
      killGroup(child.pid, 'SIGKILL');
      endMarker(marker);
      process.exit(0);
    };
    const finish = (status: number | null) => {
      if (done) return;
      done = true;
      for (const t of timers) clearTimeout(t);
      for (const s of ['SIGTERM', 'SIGINT', 'SIGHUP'] as const) process.off(s, onSignal);
      endMarker(marker);
      if (timedOut) killGroup(child.pid, 'SIGKILL');
      child.stdout?.destroy();
      child.stderr?.destroy();
      resolve({ status, error, out: Buffer.concat(chunks).toString('utf8'), timedOut });
    };
    child.stdout?.on('data', (d: Buffer) => chunks.push(d));
    child.stderr?.on('data', (d: Buffer) => chunks.push(d));
    timers.push(
      setTimeout(() => {
        timedOut = true;
        killGroup(child.pid, 'SIGTERM');
        timers.push(setTimeout(() => killGroup(child.pid, 'SIGKILL'), KILL_GRACE_MS));
        // 무리 밖으로 나간 손자가 파이프를 쥐고 있어도 기다리지 않음
        timers.push(setTimeout(() => finish(null), KILL_GRACE_MS + 2000));
      }, limitMs),
    );
    child.on('error', (e) => {
      error = e;
      finish(null);
    });
    child.on('close', (status) => finish(status));
    for (const s of ['SIGTERM', 'SIGINT', 'SIGHUP'] as const) process.once(s, onSignal);
  });
}

async function main(): Promise<number> {
  const t0 = Date.now();
  const again = readInput().stop_hook_active === true;
  const { repo, check, limitMs, self } = setup();
  const log = (result: string) => hookLog(repo, t0, result);
  // ⓪ 캡처 · 화면 테스트 중에는 검사를 돌리지 않는다(캡처 결과가 틀어짐 — 공통관리 알림 2026-12-05-4) · seen 도 남기지 않음(다음 차례 끝에 검사)
  if (captureRunning(self)) {
    process.stderr.write('stopCheck: 캡처 · 화면 테스트가 도는 중이라 빠른 검사를 건너뜀 — 끝난 뒤 다음 차례에 검사\n');
    log('캡처 중이라 건너뜀');
    return 0;
  }
  const state = codeState(repo);
  if (!state) {
    process.stderr.write(`stopCheck: git 상태를 읽지 못해 건너뜀 (${repo})\n`);
    log('건너뜀 · git 을 읽지 못함');
    return 0;
  }
  const { rec } = recordFor(repo);
  if (rec.passed && rec.passed.key === state.key) {
    log('건너뜀 · 통과 기록 같음');
    return 0;
  }
  const same = !!rec.seen && rec.seen.key === state.key;
  if (same && rec.seen!.ok === true) {
    log('건너뜀 · 본 코드 같음');
    return 0;
  }
  if (same && again && rec.seen!.ok === false) {
    log('건너뜀 · 다시 일하는 중');
    return 0;
  }
  const marker = startMarker(repo, SETTINGS_TIMEOUT_SEC);
  let r: Awaited<ReturnType<typeof runCheck>>;
  try {
    r = await runCheck(check, repo, limitMs, marker);
  } finally {
    endMarker(marker);
  }
  const sec = ((Date.now() - t0) / 1000).toFixed(1);
  if (r.timedOut) {
    const lim = Math.round(limitMs / 1000);
    process.stderr.write(`stopCheck: 빠른 검사가 ${lim}초를 넘어 끄고 건너뜀(막지 않음) — 끝 점검에서 직접 돌릴 것\n`);
    log(`시간 넘음 · ${lim}초 · 막지 않음`);
    return 0;
  }
  const ok = r.status === 0 && !r.error;
  markSeen(repo, state, ok);
  if (ok) {
    const after = codeState(repo);
    if (after && after.key === state.key) markPassed(repo, after, 'quick', Number(sec));
    log('검사 통과');
    return 0;
  }
  const out = `${r.out}${r.error ? `\n${r.error.message}` : ''}`;
  process.stderr.write(
    `끝내기 전 빠른 검사(npm run check:quick)가 실패했습니다 · ${sec}초 · 종료 코드 ${r.status ?? '없음'}\n` +
      `원인을 고친 뒤 다시 끝내세요(Stop 훅 — docs/rules/훅.md).\n--- 실패 요약 ---\n${summary(out)}\n--- 끝 ---\n`,
  );
  log(`실패 · 종료 코드 ${r.status ?? '없음'}`);
  return 2;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename))
  main().then(
    (code) => (process.exitCode = code),
    (e: unknown) => {
      process.stderr.write(`stopCheck: 뜻밖의 오류로 건너뜀 — ${e instanceof Error ? e.message : String(e)}\n`);
      process.exitCode = 0;
    },
  );
