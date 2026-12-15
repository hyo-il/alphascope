import fs from 'node:fs';
import path from 'node:path';
import { TOKEN_FILE, commonDir, readToken, type SharedToken } from '../../../tossToken/files';
import { createTokenReader } from '../../../tossToken/reader';
import { tossTokenSource } from './tokenSource';

/**
 * 토스증권 토큰 — **앱은 발급하지 않는다**(v2.93.2). 발급하는 곳은 토큰 관리 프로세스(`tossToken/issue.ts` · pm2 `toss-token`) 한 곳뿐이다.
 *
 * - `TOSS_TOKEN_SOURCE=file`(오라클) → 공용 토큰 파일을 읽기만 한다(아래 「읽기 전용 모드」 · `docs/토스토큰공유.md`).
 * - 그 밖(맥 개발 · 시험 — 스위치 없음 · 옛 값 `issue` · 틀린 값) → 모의 데이터 모드(`server/mockData.ts` `isMockMode`)라 토스를 부르지 않는다.
 *   그래도 누가 부르면 요청 없이 바로 실패한다(`TossAuthError` — `tossGet` 이 다시 시도하지 않음).
 *   까닭: 같은 키로 토큰을 새로 받으면 토스가 앞 토큰을 끊는다 — 맥이 발급해 오라클 공용 토큰이 끊긴 일(2026-12-15 시세 0).
 *
 * 이 모듈은 서버 프로세스에서만 import 한다.
 */

/**
 * 토큰을 쓰지 못함(공용 토큰 없음 · 401 뒤 새 토큰 안 옴 · 발급하지 않는 모드).
 *
 * 상태 코드를 함께 들고 다니는 이유: `httpClient` 가 재시도할지 말지를 여기서 판단한다(4xx · 0 은 다시 보내지 않는다).
 */
export class TossAuthError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: string,
  ) {
    super(message);
    this.name = 'TossAuthError';
  }
}

/** 발급하지 않는 모드(모의)에서 토큰을 찾을 때 — 요청 없이 바로 실패 */
const NO_ISSUE = '맥 · 시험은 토스 발급을 하지 않습니다 — 가짜 시세(TOSS_TOKEN_SOURCE=file 일 때만 공용 토큰을 읽음)';

/** 유효한 access token — 공용 토큰 파일에서 읽기만 한다(`file` 이 아니면 바로 실패) */
export async function getAccessToken(): Promise<string> {
  if (tossTokenSource() !== 'file') throw new TossAuthError(NO_ISSUE, 0, '');
  return sharedSource().get();
}

/** 401 응답을 받았을 때 — 메모리만 비우고 다음 요청이 파일을 다시 본다(`refresh.request` 는 reader 가) */
export function invalidateToken() {
  if (tossTokenSource() !== 'file') return;
  sharedSource().invalidate();
}

/*
 * ── 읽기 전용 모드(`TOSS_TOKEN_SOURCE=file`) ────────────────────────────────
 * 발급하는 곳은 토큰 관리 프로세스(`tossToken/manager.ts` · pm2 `toss-token`) 하나뿐이다. 여기서는
 * - 발급 요청 0 · 갱신 타이머 0 · 키를 읽지 않는다(앱에는 발급 코드가 없다).
 * - 읽기는 `tossToken/reader.ts` 한 곳(메모리에 두고 만료 5분 안쪽일 때만 파일을 다시 읽는다).
 * - 401 → 파일 다시 읽기 → 새 seq 면 그것 · 같은 seq 면 `refresh.request` 를 남기고 새 seq 를 잠깐(상한 `FILE_WAIT_MS`) 기다린다 →
 *   그래도 같으면 지금처럼 실패를 올린다(`TossAuthError` — `tossGet` 이 다시 시도하지 않는다). 그 뒤 같은 seq 를 다시 받으면 기다리지 않고 바로 실패.
 * - 파일 없음 · 깨짐 · 만료 → 「연결 실패」 길(모의 모드로 바꾸지 않는다) · 로그에는 이유 종류만(바뀔 때 한 번).
 * - 공용 파일을 지우거나 고치지 않는다(`refresh.request` 만들기만 — reader 가 한다).
 */

/** 401 뒤 새 seq 를 기다리는 상한 · 살피는 간격(관리 프로세스는 5초마다 본다) */
export const FILE_WAIT_MS = 15_000;
export const FILE_POLL_MS = 1_000;

export interface FileTokenSource {
  get(): Promise<string>;
  invalidate(): void;
}

export interface FileTokenOptions {
  dir: string;
  /** 시험만 바꾼다(가짜 시계) */
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  waitMs?: number;
  pollMs?: number;
  log?: (line: string) => void;
}

type MissReason = '파일 없음' | '파일 모양이 틀림' | '토큰 만료';

export function createFileTokenSource(opts: FileTokenOptions): FileTokenSource {
  const now = opts.now ?? Date.now;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const waitMs = opts.waitMs ?? FILE_WAIT_MS;
  const pollMs = opts.pollMs ?? FILE_POLL_MS;
  const log = opts.log ?? ((line: string) => console.error(`[toss/auth] ${line}`));
  const reader = createTokenReader(opts.dir);
  /** 마지막으로 내준 토큰 — 401 이 오면 이 seq 로 다시 받기를 부탁한다 */
  let handed: SharedToken | null = null;
  /** 401 을 받은 seq(다음 get 이 처리한다) */
  let unauthorizedSeq: number | null = null;
  /** 기다려도 새로 오지 않은 seq — 같은 seq 를 또 읽으면 기다리지 않고 실패 */
  let deadSeq: number | null = null;
  let inflight: Promise<string> | null = null;
  let lastLogged = '';

  const once = (line: string) => {
    if (line !== lastLogged) log(line);
    lastLogged = line;
  };
  const missReason = (): MissReason => {
    if (!fs.existsSync(path.join(opts.dir, TOKEN_FILE))) return '파일 없음';
    return readToken(opts.dir) ? '토큰 만료' : '파일 모양이 틀림';
  };
  const fail = (why: string, status: number) => {
    once(`공용 토큰을 쓰지 못합니다 — ${why}(발급하지 않음 · 토큰 관리 프로세스 toss-token 확인)`);
    return new TossAuthError(`공용 토스 토큰을 쓰지 못합니다 — ${why} · 토큰 관리 프로세스(toss-token)를 확인하세요`, status, '');
  };
  const hand = (t: SharedToken) => {
    handed = t;
    deadSeq = null;
    if (lastLogged) once(`공용 토큰을 다시 씁니다(seq=${t.seq})`);
    return t.accessToken;
  };

  async function afterUnauthorized(seq: number): Promise<string> {
    let t = reader.onUnauthorized(seq, now());
    const until = now() + waitMs;
    while (!t && now() < until) {
      await sleep(pollMs);
      const next = reader.reload(now());
      t = next && next.seq !== seq ? next : null;
    }
    unauthorizedSeq = null;
    if (!t) {
      deadSeq = seq;
      throw fail(`토스가 토큰을 받지 않았고(401) ${Math.round(waitMs / 1000)}초 안에 새 토큰이 오지 않았습니다`, 401);
    }
    return hand(t);
  }

  return {
    get() {
      if (inflight) return inflight;
      if (unauthorizedSeq !== null) {
        inflight = afterUnauthorized(unauthorizedSeq).finally(() => {
          inflight = null;
        });
        return inflight;
      }
      const t = deadSeq === null ? reader.get(now()) : reader.reload(now());
      if (!t) return Promise.reject(fail(missReason(), 0));
      if (t.seq === deadSeq) return Promise.reject(fail('토스가 받지 않은 토큰이 아직 그대로입니다(401 · 새 토큰 기다리는 중)', 401));
      return Promise.resolve(hand(t));
    },
    invalidate() {
      if (handed && deadSeq === null) unauthorizedSeq = handed.seq;
      handed = null;
    },
  };
}

let shared: FileTokenSource | null = null;
/** 서버의 읽기 전용 토큰 — 공용 자리는 `TOSS_COMMON_DIR`(없으면 `~/projects/_common/toss`) */
function sharedSource(): FileTokenSource {
  shared ??= createFileTokenSource({ dir: commonDir() });
  return shared;
}
