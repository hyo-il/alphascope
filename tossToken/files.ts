/**
 * 토스 토큰 공유 — 공용 자리 · 파일 형식 · 파일 읽고 쓰기 한 곳(관리 프로세스 `toss-token` 과 읽는 쪽 본보기 `reader.ts` 가 함께 쓴다).
 *
 * 공용 자리(기본 `~/projects/_common/toss/` · 환경 변수 `TOSS_COMMON_DIR` 로 바꿈 — 시험은 가짜 자리):
 * - `token.json`(600)       관리 프로세스만 씀 · `{ accessToken, expiresAt, issuedAt, seq }`(시각은 epoch ms · seq 는 발급마다 +1)
 * - `refresh.request`(600)  읽는 쪽이 401 뒤 다시 읽어도 같은 seq 일 때만 만듦 · `{ seq }`
 * - `status.json`(600)      관리 프로세스만 씀 · 값 없는 상태 한 줄(마지막 발급 · 다음 갱신 · 마지막 실패 종류 · 살아 있는 시각)
 * - `key.env`(600)          관리 프로세스만 읽음 · `TOSS_CLIENT_ID` · `TOSS_CLIENT_SECRET`(· 선택 `TOSS_BASE_URL`)
 *
 * 규칙 문서: `docs/토스토큰공유.md`. ⚠️ AlphaScope 서버 코드를 import 하지 않는다(따로 도는 프로세스).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const TOKEN_FILE = 'token.json';
export const REQUEST_FILE = 'refresh.request';
export const STATUS_FILE = 'status.json';
export const KEY_FILE = 'key.env';

/** 만료가 이만큼 남으면 갱신한다(10분) — AlphaScope `TOKEN_REFRESH_MARGIN_MS` 와 같은 값 */
export const REFRESH_MARGIN_MS = 10 * 60 * 1000;

export interface SharedToken {
  accessToken: string;
  /** epoch ms */
  expiresAt: number;
  /** epoch ms */
  issuedAt: number;
  /** 발급마다 1씩 늘어난다 */
  seq: number;
}

/** 실패 이유 종류 — 로그 · 상태 파일에는 이것만 남긴다(응답 본문 · 값 없음) */
export type FailKind = 'network' | '401' | '429' | 'other';

export interface Status {
  /** 관리 프로세스가 마지막으로 살아 있던 시각(epoch ms · 1분마다 새로) */
  checkedAt: number;
  lastIssuedAt: number | null;
  nextRefreshAt: number | null;
  seq: number | null;
  lastFailure: { kind: FailKind; at: number } | null;
  /** 지금 이어진 실패 횟수(성공하면 0) */
  failures: number;
}

/** 공용 자리 — `TOSS_COMMON_DIR` 이 있으면 그것, 없으면 `~/projects/_common/toss` */
export function commonDir(env: NodeJS.ProcessEnv = process.env): string {
  return path.resolve(env.TOSS_COMMON_DIR || path.join(os.homedir(), 'projects', '_common', 'toss'));
}

/**
 * JSON 을 임시 파일(권한 600)에 쓴 뒤 이름 바꾸기로 바꾼다 — 같은 폴더 안 rename 은 한 번에 바뀌어 읽는 쪽이 반쯤 쓴 파일을 읽지 않는다.
 * 임시 파일 이름은 프로세스 · 시각마다 달라 늘 새 파일이다(이미 있던 파일에는 mode 가 먹지 않는 일이 없게).
 */
export function writeJsonAtomic(file: string, value: unknown): void {
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`);
  try {
    fs.writeFileSync(tmp, JSON.stringify(value), { mode: 0o600, flag: 'wx' });
    fs.renameSync(tmp, file);
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    throw e;
  }
}

function readJson(file: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** `token.json` — 없거나 모양이 틀리면 null */
export function readToken(dir: string): SharedToken | null {
  const t = readJson(path.join(dir, TOKEN_FILE)) as Partial<SharedToken> | null;
  if (!t || typeof t.accessToken !== 'string' || !t.accessToken || !isNum(t.expiresAt) || !isNum(t.issuedAt) || !isNum(t.seq)) return null;
  return { accessToken: t.accessToken, expiresAt: t.expiresAt, issuedAt: t.issuedAt, seq: t.seq };
}

/** `refresh.request` — 없으면 undefined · 모양이 틀리면 null(관리 프로세스가 지운다) */
export function readRequest(dir: string): { seq: number } | null | undefined {
  const file = path.join(dir, REQUEST_FILE);
  if (!fs.existsSync(file)) return undefined;
  const r = readJson(file) as { seq?: unknown } | null;
  return r && isNum(r.seq) ? { seq: r.seq } : null;
}

export function readStatus(dir: string): Status | null {
  return readJson(path.join(dir, STATUS_FILE)) as Status | null;
}
