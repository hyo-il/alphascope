/**
 * 토스 토큰을 어디서 얻나 — 스위치 `TOSS_TOKEN_SOURCE` 판단 한 곳(`auth.ts` · `server/mockData.ts` 가 함께 쓴다).
 *
 * - 없음 · 빈 값 · `issue` → `issue`: 이 프로세스가 직접 발급 · 갱신한다(맥 개발 · 시험 — 지금까지의 동작).
 * - `file` → `file`: 발급하지 않고 공용 토큰 파일을 읽기만 한다(오라클 — 토큰 관리 프로세스 `toss-token` · `docs/토스토큰공유.md`).
 * - 그 밖의 값(오타 등) → `invalid`: 발급하지 않는다(토스 요청은 「연결 실패」). 오타로 `issue` 가 되면 관리 프로세스와 서로 토큰을 끊기 때문이다.
 */
export type TossTokenSource = 'issue' | 'file' | 'invalid';

export function tossTokenSource(env: NodeJS.ProcessEnv = process.env): TossTokenSource {
  const v = (env.TOSS_TOKEN_SOURCE ?? '').trim();
  if (v === '' || v === 'issue') return 'issue';
  if (v === 'file') return 'file';
  return 'invalid';
}
