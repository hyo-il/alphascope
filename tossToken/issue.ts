/**
 * 토스 OAuth 2.0(Client Credentials) 발급 요청 — AlphaScope `src/services/toss/auth.ts` `requestToken` 과 같은 꼴
 * (`POST {base}/oauth2/token` · form-urlencoded · `grant_type=client_credentials`). 서버 코드를 import 하지 않으려고 여기에 따로 둔다.
 *
 * ⚠️ 키 · 토큰 값은 로그에 쓰지 않는다. 실패는 종류(`FailKind`)만 돌려준다(응답 본문을 들고 다니지 않음).
 */
import fs from 'node:fs';
import { parse } from 'dotenv';
import type { FailKind } from './files';

export interface TossKey {
  clientId: string;
  clientSecret: string;
  baseUrl: string;
}

export class KeyFileError extends Error {
  name = 'KeyFileError';
}

/**
 * `key.env` 읽기 — 관리 프로세스만 부른다. 권한이 600 보다 넓으면(그룹 · 다른 사용자가 읽을 수 있으면) 읽지 않고 멈춘다.
 * 오류 글에는 파일 자리와 칸 이름만 넣는다(값 없음).
 */
export function readKeyFile(file: string): TossKey {
  let st: fs.Stats;
  try {
    st = fs.statSync(file);
  } catch {
    throw new KeyFileError(`키 파일이 없습니다: ${file}`);
  }
  if ((st.mode & 0o077) !== 0) throw new KeyFileError(`키 파일 권한이 600 이 아닙니다(chmod 600 ${file})`);
  const v = parse(fs.readFileSync(file));
  const clientId = v.TOSS_CLIENT_ID?.trim();
  const clientSecret = v.TOSS_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret || clientId.startsWith('your_') || clientSecret.startsWith('your_')) {
    throw new KeyFileError(`키 파일에 TOSS_CLIENT_ID · TOSS_CLIENT_SECRET 이 없습니다: ${file}`);
  }
  return { clientId, clientSecret, baseUrl: (v.TOSS_BASE_URL?.trim() || 'https://openapi.tossinvest.com').replace(/\/+$/, '') };
}

export type IssueResult =
  | { ok: true; accessToken: string; expiresInSec: number }
  | { ok: false; kind: FailKind };

/** 상태 코드 → 실패 종류 */
export function failKindOf(status: number): FailKind {
  if (status === 401) return '401';
  if (status === 429) return '429';
  return 'other';
}

const TIMEOUT_MS = 15_000;

/** 한 번 발급 요청 — 예외를 던지지 않고 결과로 돌려준다 */
export async function issueToken(key: TossKey, fetchFn: typeof fetch = fetch): Promise<IssueResult> {
  let res: Response;
  try {
    res = await fetchFn(`${key.baseUrl}/oauth2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'client_credentials', client_id: key.clientId, client_secret: key.clientSecret }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return { ok: false, kind: 'network' };
  }
  if (!res.ok) {
    await res.body?.cancel().catch(() => {});
    return { ok: false, kind: failKindOf(res.status) };
  }
  let data: { access_token?: unknown; expires_in?: unknown };
  try {
    data = (await res.json()) as typeof data;
  } catch {
    return { ok: false, kind: 'other' };
  }
  if (typeof data.access_token !== 'string' || !data.access_token) return { ok: false, kind: 'other' };
  const expiresInSec = typeof data.expires_in === 'number' && data.expires_in > 0 ? data.expires_in : 3600;
  return { ok: true, accessToken: data.access_token, expiresInSec };
}
