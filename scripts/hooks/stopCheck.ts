/**
 * Stop 훅(v2.92.1): 끝내기 전 빠른 검사(`npm run check:quick`) — 관리 루트 `.claude/settings.json` 이 부른다. 자세한 것: 관리 루트 `docs/rules/훅.md`.
 *
 * 입력(표준 입력 JSON — Claude Code hooks 문서 Stop 절): `stop_hook_active` = 이미 Stop 훅 때문에 다시 일하는 중.
 * 차례(겹치지 않게 — 공통 일하는 법 7-1 · 참고 구현 AgentOffice `scripts/hooks/stop-check.cjs`):
 *   ① 지금 코드(커밋 + 작업 트리)가 통과 기록과 같음 → 0(검사 안 돎 · 끝 점검의 마지막 검사와 두 번 돌지 않음)
 *   ② 지난 Stop 때 본 코드(seen)와 같고 그때 통과 → 0(질문에 답만)
 *   ③ stop_hook_active 참 · seen 과 같은 코드 · 그때 실패(고치지 않고 끝내려 함) → 0(같은 실패로 또 막지 않음 · 다음 차례에 다시 검사)
 *   ④ 그 밖 → check:quick · 실패면 실패 요약을 표준 오류로 + 종료 코드 2(Claude 가 끝내지 못하고 다시 고침) · 통과면 0 + 통과 기록
 * git 을 읽지 못하는 등 판단할 수 없으면 막지 않는다(0).
 * 시험 실행(`ALPHASCOPE_HOOK_TEST=1`)에서만 `ALPHASCOPE_STOP_REPO` · `ALPHASCOPE_STOP_CHECK_CMD`(JSON {cmd,args}) 로 가짜 저장소 · 가짜 검사를 쓴다.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { codeState, markPassed, markSeen, recordFor, testing } from '../lib/checkPass';

const FAIL_LINES = 120;

function readInput(): { stop_hook_active?: unknown } {
  try {
    const raw = fs.readFileSync(0, 'utf8');
    return raw.trim() ? (JSON.parse(raw) as { stop_hook_active?: unknown }) : {};
  } catch {
    return {};
  }
}

function setup(env: NodeJS.ProcessEnv = process.env): { repo: string; check: { cmd: string; args: string[] } } {
  const fake = testing(env);
  const repo = fake && env.ALPHASCOPE_STOP_REPO ? path.resolve(env.ALPHASCOPE_STOP_REPO) : path.resolve(import.meta.dirname, '..', '..');
  const check = fake && env.ALPHASCOPE_STOP_CHECK_CMD ? (JSON.parse(env.ALPHASCOPE_STOP_CHECK_CMD) as { cmd: string; args: string[] }) : { cmd: 'npm', args: ['run', '-s', 'check:quick'] };
  return { repo, check };
}

function summary(out: string): string {
  const lines = out.replace(/\x1b\[[0-9;]*m/g, '').trimEnd().split('\n');
  return lines.length > FAIL_LINES ? [`… (앞 ${lines.length - FAIL_LINES}줄 생략)`, ...lines.slice(-FAIL_LINES)].join('\n') : lines.join('\n');
}

function main(): number {
  const again = readInput().stop_hook_active === true;
  const { repo, check } = setup();
  const state = codeState(repo);
  if (!state) {
    process.stderr.write(`stopCheck: git 상태를 읽지 못해 건너뜀 (${repo})\n`);
    return 0;
  }
  const { rec } = recordFor(repo);
  if (rec.passed && rec.passed.key === state.key) return 0;
  const same = !!rec.seen && rec.seen.key === state.key;
  if (same && rec.seen!.ok === true) return 0;
  if (same && again && rec.seen!.ok === false) return 0;
  const t0 = Date.now();
  const r = spawnSync(check.cmd, check.args ?? [], { cwd: repo, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' } });
  const sec = ((Date.now() - t0) / 1000).toFixed(1);
  const ok = r.status === 0 && !r.error;
  markSeen(repo, state, ok);
  if (ok) {
    const after = codeState(repo);
    if (after && after.key === state.key) markPassed(repo, after, 'quick', Number(sec));
    return 0;
  }
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}${r.error ? `\n${r.error.message}` : ''}`;
  process.stderr.write(
    `끝내기 전 빠른 검사(npm run check:quick)가 실패했습니다 · ${sec}초 · 종료 코드 ${r.status ?? '없음'}\n` +
      `원인을 고친 뒤 다시 끝내세요(Stop 훅 — docs/rules/훅.md).\n--- 실패 요약 ---\n${summary(out)}\n--- 끝 ---\n`,
  );
  return 2;
}

process.exitCode = main();
