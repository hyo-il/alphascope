/**
 * 토스 토큰 관리 — 공용 자리에서 **발급 · 갱신을 하는 유일한 곳**(pm2 `toss-token` · 시작 `tossToken/main.ts`).
 *
 * 한 번의 `tick(now)` 이 하는 일(시계는 밖에서 넘긴다 — 시험은 가짜 시계):
 * 1. `refresh.request` 를 본다 — 지금 토큰과 같은 seq 면 다시 발급할 이유, 다른 seq · 틀린 모양이면 지운다(무시).
 * 2. 토큰이 없거나 만료 10분 안이면 발급 · 같은 seq 요청이 있으면 마지막 발급 1분 뒤부터 발급(1분에 한 번 이하 — 그 전에는 요청을 남겨 둔다).
 * 3. 발급 실패: 종류만 로그 · 남은 토큰 파일은 그대로 · 물러났다가 다시(30초부터 두 배씩 · 상한 10분).
 * 4. `status.json` 은 바뀌었을 때와 1분마다 쓴다(값 없음 — 꺼졌는지는 `checkedAt` 으로 안다).
 *
 * ⚠️ 토큰 · 키 값을 로그에 쓰지 않는다(seq · 시각 · 실패 종류만).
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  REFRESH_MARGIN_MS,
  REQUEST_FILE,
  STATUS_FILE,
  TOKEN_FILE,
  readRequest,
  readToken,
  writeJsonAtomic,
  type SharedToken,
  type Status,
} from './files';
import { issueToken, type TossKey } from './issue';

/** 같은 seq 다시 받기 요청은 이 간격에 한 번 이하 */
export const REQUEST_MIN_GAP_MS = 60_000;
/** 실패 뒤 물러나는 시간 — 처음 30초, 실패마다 두 배, 상한 10분 */
export const BACKOFF_BASE_MS = 30_000;
export const BACKOFF_MAX_MS = 10 * 60_000;
/** 바뀐 것이 없어도 상태 파일을 쓰는 간격(살아 있음 표시) */
export const STATUS_EVERY_MS = 60_000;

export interface ManagerOptions {
  dir: string;
  key: TossKey;
  fetchFn?: typeof fetch;
  log?: (line: string) => void;
}

const hhmm = (ms: number) => new Date(ms).toISOString().slice(11, 19) + 'Z';

export function backoffMs(failures: number): number {
  return Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** Math.max(0, failures - 1));
}

export class TokenManager {
  private readonly dir: string;
  private readonly key: TossKey;
  private readonly fetchFn: typeof fetch;
  private readonly log: (line: string) => void;
  private token: SharedToken | null;
  private lastSeq: number;
  private failures = 0;
  private nextAttemptAt = 0;
  private lastFailure: Status['lastFailure'] = null;
  private lastStatusAt = -Infinity;
  private lastStatusKey = '';
  /** 이 프로세스가 발급을 요청한 횟수(시험 · 로그용) */
  issueCalls = 0;

  constructor(opts: ManagerOptions) {
    this.dir = opts.dir;
    this.key = opts.key;
    this.fetchFn = opts.fetchFn ?? fetch;
    this.log = opts.log ?? ((line) => console.log(`[toss-token] ${line}`));
    fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    // 남은 토큰을 이어 쓴다 — 만료가 10분 넘게 남았으면 첫 tick 이 발급하지 않는다
    this.token = readToken(this.dir);
    this.lastSeq = this.token?.seq ?? 0;
  }

  current(): SharedToken | null {
    return this.token;
  }

  /** 한 번 살펴보고 필요하면 발급한다 */
  async tick(now: number): Promise<void> {
    const token = this.token;
    let requested = false;
    const req = readRequest(this.dir);
    if (req === null) {
      this.removeRequest();
      this.log('다시 받기 요청 모양이 틀려 지웠습니다');
    } else if (req !== undefined) {
      if (token && req.seq === token.seq) requested = true;
      else {
        this.removeRequest();
        this.log(`지난 seq 의 다시 받기 요청이라 지웠습니다(요청 seq=${req.seq} · 지금 seq=${token?.seq ?? '없음'})`);
      }
    }

    const expiring = !token || token.expiresAt - now <= REFRESH_MARGIN_MS;
    const byRequest = requested && now - (token?.issuedAt ?? -Infinity) >= REQUEST_MIN_GAP_MS;
    if ((expiring || byRequest) && now >= this.nextAttemptAt) {
      await this.issue(now, expiring ? (token ? '만료 10분 전' : '토큰 없음') : '다시 받기 요청');
    }
    this.writeStatus(now);
  }

  private async issue(now: number, why: string): Promise<void> {
    this.issueCalls++;
    const r = await issueToken(this.key, this.fetchFn);
    if (!r.ok) {
      this.failures++;
      this.lastFailure = { kind: r.kind, at: now };
      const wait = backoffMs(this.failures);
      this.nextAttemptAt = now + wait;
      this.log(`발급 실패(${why}) — 종류=${r.kind} · ${this.failures}번째 · ${Math.round(wait / 1000)}초 뒤 다시 · 남은 토큰 파일은 그대로`);
      return;
    }
    const seq = this.lastSeq + 1;
    const token: SharedToken = { accessToken: r.accessToken, expiresAt: now + r.expiresInSec * 1000, issuedAt: now, seq };
    writeJsonAtomic(path.join(this.dir, TOKEN_FILE), token);
    this.token = token;
    this.lastSeq = seq;
    this.failures = 0;
    this.nextAttemptAt = 0;
    // 이 발급으로 처리된 요청(지난 seq)은 지운다
    const req = readRequest(this.dir);
    if (req !== undefined && req?.seq !== seq) this.removeRequest();
    this.log(`발급(${why}) — seq=${seq} · 만료 ${hhmm(token.expiresAt)} · 다음 갱신 ${hhmm(token.expiresAt - REFRESH_MARGIN_MS)}`);
  }

  private removeRequest(): void {
    fs.rmSync(path.join(this.dir, REQUEST_FILE), { force: true });
  }

  private writeStatus(now: number): void {
    const t = this.token;
    const body: Omit<Status, 'checkedAt'> = {
      lastIssuedAt: t?.issuedAt ?? null,
      nextRefreshAt: t ? t.expiresAt - REFRESH_MARGIN_MS : null,
      seq: t?.seq ?? null,
      lastFailure: this.lastFailure,
      failures: this.failures,
    };
    const key = JSON.stringify(body);
    if (key === this.lastStatusKey && now - this.lastStatusAt < STATUS_EVERY_MS) return;
    writeJsonAtomic(path.join(this.dir, STATUS_FILE), { checkedAt: now, ...body } satisfies Status);
    this.lastStatusKey = key;
    this.lastStatusAt = now;
  }
}
