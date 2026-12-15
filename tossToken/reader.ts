/**
 * 읽는 쪽 본보기 — 공용 토큰을 **읽기만** 하는 쪽(AlphaScope 읽기 전용 모드 · AssetNote)이 이대로 만든다(`docs/토스토큰공유.md`).
 *
 * - 발급하지 않는다(키 파일을 읽지 않는다 · 토스 발급 주소를 부르지 않는다 — 발급은 `issue.ts` 한 곳).
 * - `token.json` 을 지우거나 고치지 않는다. 쓰는 것은 `refresh.request` 하나뿐(401 뒤 다시 읽어도 같은 seq 일 때).
 */
import path from 'node:path';
import { REQUEST_FILE, readToken, writeJsonAtomic, type SharedToken } from './files';

/** 만료가 이만큼 남으면 쓰기 전에 파일을 다시 읽는다(관리 프로세스는 10분 전에 갈아 두므로 보통 새 토큰이 있다) */
export const REREAD_MARGIN_MS = 5 * 60_000;

export interface TokenReader {
  /** 쓸 토큰 — 없거나 이미 만료면 null(그 요청은 하지 않는다 · 발급하지 않는다) */
  get(now?: number): SharedToken | null;
  /** 토스가 401 을 주면 부른다 — 파일을 다시 읽어 새 seq 면 그것, 같은 seq 면 다시 받기 요청을 남기고 null */
  onUnauthorized(usedSeq: number, now?: number): SharedToken | null;
  /** 파일을 바로 다시 읽는다 — 다시 받기 요청 뒤 새 seq 를 잠깐 기다릴 때(AlphaScope 읽기 전용 모드) */
  reload(now?: number): SharedToken | null;
}

export function createTokenReader(dir: string): TokenReader {
  let cached: SharedToken | null = null;
  const reread = () => (cached = readToken(dir));
  const usable = (t: SharedToken | null, now: number) => (t && t.expiresAt > now ? t : null);
  return {
    get(now = Date.now()) {
      if (!cached || cached.expiresAt - now <= REREAD_MARGIN_MS) reread();
      return usable(cached, now);
    },
    onUnauthorized(usedSeq, now = Date.now()) {
      const t = reread();
      if (t && t.seq !== usedSeq) return usable(t, now);
      writeJsonAtomic(path.join(dir, REQUEST_FILE), { seq: usedSeq });
      return null;
    },
    reload(now = Date.now()) {
      return usable(reread(), now);
    },
  };
}
