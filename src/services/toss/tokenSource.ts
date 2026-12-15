/**
 * 토스 토큰을 어디서 얻나 — 스위치 `TOSS_TOKEN_SOURCE` 판단 한 곳(`auth.ts` · `server/mockData.ts` 가 함께 쓴다 · v2.93.2).
 *
 * - `file` → `file`: 공용 토큰 파일을 읽기만 한다(오라클 — 토큰 관리 프로세스 `toss-token` 이 발급 · `docs/토스토큰공유.md`).
 * - 그 밖(없음 · 빈 값 · 옛 값 `issue` · 틀린 값 · 키가 있어도) → `mock`: 모의 데이터 모드(가짜 시세). 앱은 토스 토큰을 발급하지 않는다 —
 *   같은 키로 새로 받으면 오라클 공용 토큰이 끊기기 때문이다(2026-12-15 맥 개발 서버가 발급해 운영 시세 0).
 */
export type TossTokenSource = 'file' | 'mock';

export function tossTokenSource(env: NodeJS.ProcessEnv = process.env): TossTokenSource {
  return (env.TOSS_TOKEN_SOURCE ?? '').trim() === 'file' ? 'file' : 'mock';
}

/** 모의 모드인 까닭 종류(로그 한 줄 — 값은 남기지 않는다) */
export function mockReason(env: NodeJS.ProcessEnv = process.env): '스위치 없음' | '옛 값 issue' | '틀린 값' | null {
  const v = (env.TOSS_TOKEN_SOURCE ?? '').trim();
  if (v === 'file') return null;
  if (v === '') return '스위치 없음';
  return v === 'issue' ? '옛 값 issue' : '틀린 값';
}
