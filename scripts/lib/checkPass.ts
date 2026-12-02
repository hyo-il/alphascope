/**
 * 검사 통과 기록 한 곳(v2.92.1) — `npm run check:quick` · `check:all`(`scripts/machineCheck.ts`)과 Stop 훅(`scripts/hooks/stopCheck.ts`)이 함께 쓴다.
 *
 * - 기록 = 그때의 코드 상태(HEAD + 커밋 안 된 바뀜 + 새 파일 내용)를 한 값(`key`)으로 줄인 것 · 범위 · 버전 · 걸린 시간.
 *   Stop 훅은 지금 코드가 기록과 같으면 검사를 다시 돌리지 않는다(끝 점검의 마지막 검사와 두 번 돌지 않게 — 공통 일하는 법 7절).
 * - 자리: `<저장소>/reports/machine-check/check-passed.json`(`reports/` 는 `.gitignore` — 기록이 코드 상태 값에 섞이지 않는다).
 *   시험 실행(`ALPHASCOPE_HOOK_TEST=1`)은 `ALPHASCOPE_CHECK_PASS_FILE`(절대 경로 · 진짜 기록과 다른 파일)만 쓴다 · 없으면 쓰지도 읽지도 않음(null).
 * - git 은 읽기만(`--no-optional-locks` — 색인 파일도 고치지 않는다).
 * - 자세한 것: 관리 루트 `docs/rules/훅.md`.
 */
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const TEST_ENV = 'ALPHASCOPE_HOOK_TEST';
export const FAKE_FILE_ENV = 'ALPHASCOPE_CHECK_PASS_FILE';

export type Scope = 'quick' | 'full';
export interface CodeState { key: string; head: string; dirty: boolean }
export interface PassRecord {
  repo?: string;
  passed?: { key: string; head: string; dirty: boolean; scope: Scope; version: string; at: string; seconds: number };
  lastFull?: { version: string; head: string; at: string };
  seen?: { key: string; ok: boolean; at: string };
}

export const testing = (env: NodeJS.ProcessEnv = process.env) => env[TEST_ENV] === '1';

/** 진짜 기록 자리 */
export function realRecordPath(repo: string): string {
  return path.join(path.resolve(repo), 'reports', 'machine-check', 'check-passed.json');
}

/** 이번 실행의 기록 자리 — 시험 실행은 가짜 자리만(없거나 · 상대 경로거나 · 진짜 기록과 같으면 null) */
export function recordPath(repo: string, env: NodeJS.ProcessEnv = process.env): string | null {
  if (!testing(env)) return realRecordPath(repo);
  const p = env[FAKE_FILE_ENV];
  if (!p || !path.isAbsolute(p)) return null;
  const abs = path.resolve(p);
  return abs === realRecordPath(repo) ? null : abs;
}

function git(repo: string, args: string[]): Buffer | null {
  const r = spawnSync('git', ['--no-optional-locks', '-C', repo, ...args], { maxBuffer: 512 * 1024 * 1024 });
  if (r.status !== 0 || r.error) return null;
  return r.stdout;
}

/** 지금 코드 상태 — git 이 아니거나 읽지 못하면 null */
export function codeState(repo: string): CodeState | null {
  const head = git(repo, ['rev-parse', 'HEAD']);
  const diff = git(repo, ['diff', 'HEAD', '--binary', '--no-ext-diff', '--no-color']);
  const others = git(repo, ['ls-files', '--others', '--exclude-standard', '-z']);
  if (!head || !diff || !others) return null;
  const h = crypto.createHash('sha256');
  h.update(head.toString('utf8').trim());
  h.update('\0diff\0');
  h.update(diff);
  const untracked = others.toString('utf8').split('\0').filter(Boolean).sort();
  for (const f of untracked) {
    h.update(`\0new\0${f}\0`);
    try {
      h.update(fs.readFileSync(path.join(repo, f)));
    } catch {
      h.update('(읽지 못함)');
    }
  }
  return { key: h.digest('hex'), head: head.toString('utf8').trim(), dirty: diff.length > 0 || untracked.length > 0 };
}

function readRecord(file: string | null): PassRecord {
  if (!file) return {};
  try {
    const j = JSON.parse(fs.readFileSync(file, 'utf8')) as unknown;
    return j && typeof j === 'object' ? (j as PassRecord) : {};
  } catch {
    return {};
  }
}

function writeRecord(file: string | null, rec: PassRecord): boolean {
  if (!file) return false;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(rec, null, 2)}\n`);
  fs.renameSync(tmp, file);
  return true;
}

/** 앱 버전 — `src/data/changelog.ts` 맨 앞 항목(단일 출처 · `CLAUDE.md` 1절) · 없으면 '' */
export function repoVersion(repo: string): string {
  try {
    const m = fs.readFileSync(path.join(repo, 'src', 'data', 'changelog.ts'), 'utf8').match(/version:\s*'v?([0-9][^']*)'/);
    return m ? m[1] : '';
  } catch {
    return '';
  }
}

/** 같은 저장소의 기록만 본다(다른 저장소 기록은 빈 것으로) */
export function recordFor(repo: string, env: NodeJS.ProcessEnv = process.env): { file: string | null; rec: PassRecord } {
  const file = recordPath(repo, env);
  const rec = readRecord(file);
  return { file, rec: rec.repo === path.resolve(repo) ? rec : {} };
}

/** 통과 기록 남기기 — 전체 검사면 `lastFull` 도 */
export function markPassed(repo: string, state: CodeState | null, scope: Scope, seconds: number, env: NodeJS.ProcessEnv = process.env): boolean {
  const { file, rec } = recordFor(repo, env);
  if (!file || !state) return false;
  const at = new Date().toISOString();
  const version = repoVersion(repo);
  const next: PassRecord = { ...rec, repo: path.resolve(repo), passed: { key: state.key, head: state.head, dirty: state.dirty, scope, version, at, seconds } };
  if (scope === 'full') next.lastFull = { version, head: state.head, at };
  return writeRecord(file, next);
}

/** Stop 훅이 본 코드 상태 + 그때 결과(`ok` 참 = 통과) */
export function markSeen(repo: string, state: CodeState | null, ok: boolean, env: NodeJS.ProcessEnv = process.env): boolean {
  const { file, rec } = recordFor(repo, env);
  if (!file || !state) return false;
  return writeRecord(file, { ...rec, repo: path.resolve(repo), seen: { key: state.key, ok, at: new Date().toISOString() } });
}

/** 보고 한 줄 — 「검사 범위 · 걸린 시간 · 마지막 전체 검사 v○」(공통 일하는 법 ③) */
export function reportLine(scope: Scope, seconds: number, rec: PassRecord): string {
  const name = scope === 'full' ? '전체(check:all)' : '빠른(check:quick)';
  const last = rec.lastFull?.version ? `v${rec.lastFull.version}` : '기록 없음(보고에 PROMPTS_INDEX 로 적음)';
  return `검사 범위 ${name} · 걸린 시간 ${Math.round(seconds)}초 · 마지막 전체 검사 ${last}`;
}
