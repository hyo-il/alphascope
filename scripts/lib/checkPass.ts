/**
 * 검사 통과 기록 한 곳(v2.92.1) — `npm run check:quick` · `check:all`(`scripts/machineCheck.ts`)과 Stop 훅(`scripts/hooks/stopCheck.ts`)이 함께 쓴다.
 *
 * - 기록 = 그때의 코드 상태(검사가 보는 파일들 — git 이 추적하는 파일 + 무시 목록 밖 새 파일 — 의 **내용 해시** · 커밋 번호는 넣지 않음)를 한 값(`key`)으로
 *   줄인 것 · 범위 · 버전 · 걸린 시간. 검사를 통과한 뒤 같은 내용을 커밋만 해도 같은 열쇠다(공통 일하는 법 7-1).
 *   Stop 훅은 지금 코드가 기록과 같으면 검사를 다시 돌리지 않는다(끝 점검의 마지막 검사와 두 번 돌지 않게 — 공통 일하는 법 7절).
 * - 자리: `<저장소>/reports/machine-check/check-passed.json` — `reports/` 는 `.gitignore`. Stop 훅 실행 기록은 `~/Library/Caches/Alphascope/hooks.log`(최근 50줄 — 공통 일하는 법 7-1 ③).
 *   Stop 훅이 검사를 실제로 도는 동안만 「검사 중」 표시 `~/Library/Caches/Alphascope/checking/stop-<pid>.json`(끝 · 실패 · 시간 넘음 · 꺼짐에 지움).
 *   시험 실행(`ALPHASCOPE_HOOK_TEST=1`)은 `ALPHASCOPE_CHECK_PASS_FILE`(절대 경로 · 진짜 기록과 다른 파일)만 쓴다 · 실행 기록 · 「검사 중」 은 그 옆 ·
 *   없으면 쓰지도 읽지도 않음(null).
 * - git 은 읽기만(`--no-optional-locks` — 색인 파일도 고치지 않는다).
 * - 자세한 것: 관리 루트 `docs/rules/훅.md`.
 */
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TEST_ENV = 'ALPHASCOPE_HOOK_TEST';
const FAKE_FILE_ENV = 'ALPHASCOPE_CHECK_PASS_FILE';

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

/**
 * 지금 코드 상태 — 열쇠 = 검사가 보는 파일들(추적 파일 + 무시 목록 밖 새 파일)의 이름 · 내용 해시. 커밋 번호는 넣지 않는다.
 * 지운 추적 파일은 「없음」 으로 셈(지운 것도 바뀜) · 링크는 가리키는 글. head · dirty 는 기록용. git 이 아니거나 읽지 못하면 null.
 */
export function codeState(repo: string): CodeState | null {
  const list = git(repo, ['ls-files', '-z', '--cached', '--others', '--exclude-standard']);
  const status = git(repo, ['status', '--porcelain', '-z', '--untracked-files=normal']);
  if (!list || !status) return null;
  const head = git(repo, ['rev-parse', '-q', '--verify', 'HEAD'])?.toString('utf8').trim() ?? '';
  const h = crypto.createHash('sha256');
  const files = [...new Set(list.toString('utf8').split('\0').filter(Boolean))].sort();
  for (const f of files) {
    h.update(`\0file\0${f}\0`);
    const abs = path.join(repo, f);
    try {
      const st = fs.lstatSync(abs);
      if (st.isSymbolicLink()) h.update(`link\0${fs.readlinkSync(abs)}`);
      else if (st.isFile()) h.update(fs.readFileSync(abs));
      else h.update('(파일 아님)');
    } catch {
      h.update('(없음)');
    }
  }
  return { key: h.digest('hex'), head, dirty: status.length > 0 };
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
function repoVersion(repo: string): string {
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

/** 「마지막 전체 검사」 한 줄 — `npm run check:all -- --last-full` 이 낸다(보고 줄 「마지막 전체 검사 v○」) */
export function lastFullLine(rec: PassRecord): string {
  const f = rec.lastFull;
  return f?.version ? `마지막 전체 검사 v${f.version} · ${f.at} · 커밋 ${f.head.slice(0, 7)}` : '마지막 전체 검사 기록 없음';
}

// ───────── 나눠 돌린 전체 검사(v2.92.1) ─────────
/** 날짜별 결과(`last.json`) 한 줄 — 그 단계를 돌린 코드 열쇠(`key` — 돌기 앞뒤 코드가 같을 때만 남김) */
export interface LedgerEntry { result: string; key?: string }
/**
 * 「전체 통과」 인가 — 꼭 있어야 할 단계(타입 · 린트 · 빌드 + `:test` 전부)가 모두 통과이고 모두 같은 코드(`key`)에서 돌았나.
 * `check:all` 을 `--batch` · `--failed` · `--only` 로 나눠 돌려도 같은 코드에서 모두 통과하면 참.
 */
export function fullCovered(entries: Record<string, LedgerEntry>, required: string[], key: string): { ok: boolean; missing: string[] } {
  const missing = required.filter((n) => {
    const e = entries[n];
    return !e || e.result !== 'pass' || e.key !== key;
  });
  return { ok: required.length > 0 && missing.length === 0, missing };
}

// ───────── Stop 훅 실행 기록 · 「검사 중」 표시 ─────────
export const HOOK_LOG_LINES = 50;
/** 저장소 밖 자리(실행 기록 · 「검사 중」) 한 곳 — `~/Library/Caches/Alphascope` */
const cacheDir = () => path.join(os.homedir(), 'Library', 'Caches', 'Alphascope');
/** 실행 기록 자리 — 진짜 = `~/Library/Caches/Alphascope/hooks.log`(AgentOffice 「보고 점검」 이 읽음) · 시험 실행은 가짜 기록 옆(없으면 null) */
export function hookLogPath(repo: string, env: NodeJS.ProcessEnv = process.env): string | null {
  if (!testing(env)) return path.join(cacheDir(), 'hooks.log');
  const file = recordPath(repo, env);
  return file ? path.join(path.dirname(file), 'hooks.log') : null;
}
function kst(d = new Date()): string {
  return new Date(d.getTime() + 9 * 3600_000).toISOString().slice(0, 19).replace('T', ' ');
}
/** 한 번마다 한 줄(시작 · 끝 · 걸린 초 · 결과) — 최근 `HOOK_LOG_LINES` 줄만 둔다 */
export function hookLog(repo: string, startedMs: number, result: string, env: NodeJS.ProcessEnv = process.env): boolean {
  const file = hookLogPath(repo, env);
  if (!file) return false;
  try {
    const end = Date.now();
    const line = `${kst(new Date(startedMs))} → ${kst(new Date(end))} · ${((end - startedMs) / 1000).toFixed(1)}초 · stop · ${result}`;
    let lines: string[] = [];
    try {
      lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
    } catch {
      lines = [];
    }
    lines.push(line);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, `${lines.slice(-HOOK_LOG_LINES).join('\n')}\n`);
    fs.renameSync(tmp, file);
    return true;
  } catch {
    return false;
  }
}

/** 「검사 중」 폴더 — 진짜 = `~/Library/Caches/Alphascope/checking` · 시험 실행은 가짜 기록 옆 `checking`(없으면 null) */
export function checkingDir(repo: string, env: NodeJS.ProcessEnv = process.env): string | null {
  if (!testing(env)) return path.join(cacheDir(), 'checking');
  const file = recordPath(repo, env);
  return file ? path.join(path.dirname(file), 'checking') : null;
}
/** 검사를 실제로 돌릴 때만 `stop-<pid>.json`({pid, startedAt, limitSec}) — 임시 이름에 쓴 뒤 이름 바꾸기 · 자리 · 쓰기 실패는 null */
export function startMarker(repo: string, limitSec: number, env: NodeJS.ProcessEnv = process.env): string | null {
  const dir = checkingDir(repo, env);
  if (!dir) return null;
  const file = path.join(dir, `stop-${process.pid}.json`);
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(`${file}.tmp`, JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString(), limitSec }));
    fs.renameSync(`${file}.tmp`, file);
    return file;
  } catch {
    return null;
  }
}
/** 자기 표시만 지움(몇 번 불러도 됨) */
export function endMarker(file: string | null): void {
  if (!file) return;
  for (const f of [file, `${file}.tmp`]) fs.rmSync(f, { force: true });
}
