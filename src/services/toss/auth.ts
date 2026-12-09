import fs from 'node:fs';
import path from 'node:path';
import type { TossTokenResponse } from '../../types/toss';
import { TOKEN_REFRESH_MARGIN_MS } from '../../utils/constants';
import { TOKEN_FILE, commonDir, readToken, type SharedToken } from '../../../tossToken/files';
import { createTokenReader } from '../../../tossToken/reader';
import { acquire, syncFromHeaders } from './rateLimiter';
import { tossTokenSource } from './tokenSource';

/**
 * 토스증권 OAuth 2.0 (Client Credentials Grant) 토큰 관리.
 * - 최초 요청 시 발급
 * - 만료 10분 전 자동 갱신 (타이머)
 * - 동시 요청이 겹쳐도 발급은 한 번만 (inflight 공유)
 *
 * 스위치 `TOSS_TOKEN_SOURCE=file`(오라클)이면 위를 하나도 하지 않고 공용 토큰 파일을 읽기만 한다(아래 「읽기 전용 모드」 ·
 * `docs/토스토큰공유.md`). 판단은 `getAccessToken` · `invalidateToken` 맨 앞 한 곳에서만 갈라진다 — 기본(`issue`)은 그대로다.
 *
 * 이 모듈은 서버 프로세스에서만 import 한다. CLIENT_SECRET 은 브라우저로 나가면 안 된다.
 */

/**
 * 토큰 발급 실패.
 *
 * 상태 코드를 함께 들고 다니는 이유: `httpClient` 가 재시도할지 말지를 여기서 판단한다.
 * 403(IP 미등록)·400(잘못된 키)은 몇 번을 다시 보내도 같은 답이 온다 —
 * 평범한 Error 면 재시도 그물에 걸려, 막힌 상태에서 요청 하나가
 * 4번 재시도 + 백오프로 5초를 쓰고 AUTH 레이트리밋 슬롯도 4칸씩 태운다.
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

interface CachedToken {
  accessToken: string;
  /** epoch ms */
  expiresAt: number;
}

let cached: CachedToken | null = null;
let inflight: Promise<CachedToken> | null = null;
let refreshTimer: NodeJS.Timeout | null = null;

/**
 * 받은 토큰을 프로세스 밖에 두는 곳 — 5분마다 새 프로세스로 뜨는 점검 도구(`scripts/usCloseSampler.ts`)가
 * 실행마다 토큰을 새로 발급받지 않게 한다. ⚠️ 서버는 부르지 않는다(서버 토큰은 이 프로세스 메모리에만 있다).
 */
interface TokenStore {
  load(): CachedToken | null;
  save(token: CachedToken): void;
  clear(): void;
  /** 발급하기 직전에 한 번 부른다. false 면 발급하지 않고 실패한다(발급 실패와 같게 — tossGet 이 다시 시도하지 않는다) */
  canIssue?(): boolean;
}
let store: TokenStore | null = null;
export function setTokenStore(next: TokenStore | null): void {
  store = next;
}
export type { CachedToken };

function config() {
  const clientId = process.env.TOSS_CLIENT_ID;
  const clientSecret = process.env.TOSS_CLIENT_SECRET;
  const baseUrl = process.env.TOSS_BASE_URL ?? 'https://openapi.tossinvest.com';
  if (!clientId || !clientSecret) {
    throw new Error(
      '토스 연결 정보가 설정되지 않았습니다 — 서버 설정에서 정합니다.',
    );
  }
  return { clientId, clientSecret, baseUrl };
}

async function requestToken(): Promise<CachedToken> {
  const { clientId, clientSecret, baseUrl } = config();
  await acquire('AUTH');

  // OAuth 2.0 표준대로 form-urlencoded 로 보낸다. JSON 본문은 400 invalid_request 로 거절된다.
  const res = await fetch(`${baseUrl}/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: clientId,
      client_secret: clientSecret,
    }),
  });

  syncFromHeaders('AUTH', res.headers);

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new TossAuthError(
      `토큰 발급 실패 (${res.status}): ${body.slice(0, 300)}`,
      res.status,
      body,
    );
  }

  const data = (await res.json()) as TossTokenResponse;
  if (!data.access_token) {
    throw new Error('토큰 응답에 access_token 이 없습니다.');
  }

  const expiresAt = Date.now() + (data.expires_in ?? 3600) * 1000;
  return { accessToken: data.access_token, expiresAt };
}

function scheduleRefresh(token: CachedToken) {
  if (refreshTimer) clearTimeout(refreshTimer);
  // 만료 10분 전, 최소 30초 뒤에 갱신
  const delay = Math.max(30_000, token.expiresAt - Date.now() - TOKEN_REFRESH_MARGIN_MS);
  refreshTimer = setTimeout(() => {
    void getAccessToken(true).catch((e) => {
      console.error('[toss/auth] 토큰 자동 갱신 실패:', e);
      // 실패해도 다음 요청 시 재시도되므로 캐시를 비워둔다.
      cached = null;
    });
  }, delay);
  refreshTimer.unref?.();
}

/** 유효한 access token 을 반환한다. 필요하면 발급/갱신한다(읽기 전용 모드면 파일에서 읽기만). */
export async function getAccessToken(forceRefresh = false): Promise<string> {
  if (tossTokenSource() !== 'issue') return sharedSource().get();
  if (!cached && store && !forceRefresh) cached = store.load();
  const stillValid =
    cached && !forceRefresh && cached.expiresAt - TOKEN_REFRESH_MARGIN_MS > Date.now();
  if (stillValid) return cached!.accessToken;

  if (!inflight && store?.canIssue && !store.canIssue()) {
    throw new TossAuthError('이 실행에서 더 발급하지 않습니다(점검 도구 발급 한도)', 0, '');
  }
  inflight ??= requestToken()
    .then((token) => {
      cached = token;
      store?.save(token);
      scheduleRefresh(token);
      return token;
    })
    .finally(() => {
      inflight = null;
    });

  const token = await inflight;
  return token.accessToken;
}

/** 401 응답을 받았을 때 캐시를 버리고 다음 요청에서 재발급하도록 한다(읽기 전용 모드면 메모리만 비우고 다음 요청이 파일을 다시 본다). */
export function invalidateToken() {
  if (tossTokenSource() !== 'issue') {
    sharedSource().invalidate();
    return;
  }
  cached = null;
  store?.clear();
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = null;
}

/*
 * ── 읽기 전용 모드(`TOSS_TOKEN_SOURCE=file`) ────────────────────────────────
 * 발급하는 곳은 토큰 관리 프로세스(`tossToken/manager.ts` · pm2 `toss-token`) 하나뿐이다. 여기서는
 * - 발급 요청 0 · 갱신 타이머 0 · 키를 읽지 않는다.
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
let invalidLogged = false;
/** 서버의 읽기 전용 토큰 — 공용 자리는 `TOSS_COMMON_DIR`(없으면 `~/projects/_common/toss`) */
function sharedSource(): FileTokenSource {
  if (tossTokenSource() === 'invalid') {
    if (!invalidLogged) console.error('[toss/auth] TOSS_TOKEN_SOURCE 값이 틀렸습니다(issue 또는 file) — 발급하지 않습니다');
    invalidLogged = true;
    return { get: () => Promise.reject(new TossAuthError('토스 토큰 스위치(TOSS_TOKEN_SOURCE) 값이 틀렸습니다 — issue 또는 file', 0, '')), invalidate() {} };
  }
  shared ??= createFileTokenSource({ dir: commonDir() });
  return shared;
}
