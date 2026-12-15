/**
 * 토큰 관리 프로세스를 켜도 되나 — `main.ts` 가 키 파일을 읽기 **전에** 부른다(v2.93.2 · 맥 토스 발급 끄기).
 *
 * 토스는 같은 키로 새 토큰을 발급하면 앞 토큰을 끊는다. 발급하는 곳은 오라클 pm2 `toss-token` 하나뿐이어야 한다 —
 * 맥(개발 · 시험)에서 켜면 오라클 공용 토큰이 끊긴다(2026-12-15 운영 시세 0 의 까닭과 같은 길).
 *
 * 1. `darwin`(맥)이면 켜지 않는다 — 표시가 있어도.
 * 2. 표시 환경 변수 `TOSS_TOKEN_MANAGER=on` 이 없으면 켜지 않는다 — 이 표시는 pm2 설정(`deploy/ecosystem.config.cjs` 의 `toss-token`)에만 있다.
 * 막으면 까닭 한 줄(값 없음), 괜찮으면 null.
 */
export const MANAGER_FLAG = 'TOSS_TOKEN_MANAGER';
export const MANAGER_FLAG_ON = 'on';

export function managerBlock(platform: string, env: NodeJS.ProcessEnv): string | null {
  if (platform === 'darwin') return '맥(darwin)에서는 토스 토큰을 발급하지 않습니다 — 오라클 pm2 toss-token 에서만 돕니다';
  if (env[MANAGER_FLAG] !== MANAGER_FLAG_ON) return `표시 환경 변수 ${MANAGER_FLAG}=${MANAGER_FLAG_ON} 이 없습니다 — pm2 설정(deploy/ecosystem.config.cjs)으로만 켭니다`;
  return null;
}
