import path from 'node:path';

/**
 * 시험 서버의 토스 칸(v2.93.2) — 시험 서버는 **진짜 토스 주소 · 진짜 공용 토큰 자리를 가리키지 않는다**.
 * - 가짜 토스(`lib/fakeToss` — 이 파일보다 먼저 import 한 시험)가 켜 둔 값이면 그대로 넘긴다(실제 모드 길 · 127.0.0.1).
 * - 그 밖에는 모의 데이터 모드(`TOSS_TOKEN_SOURCE` 빈 값) · 닫힌 주소(`127.0.0.1:9`) · 없는 자리 · 키 빈 값 —
 *   시험 서버의 dotenv 가 맥 `.env` 의 값을 덮지 못한다(이미 있는 칸은 그대로).
 */
/** 펼치는 그때의 토스 칸 — import 할 때 정하지 않는다(가짜 토스는 맨 위 await 로 포트를 받은 뒤에 env 를 정하므로, 형제 import 가 먼저 돌 수 있다) */
export function testTossEnv(env: NodeJS.ProcessEnv = process.env): Record<'TOSS_TOKEN_SOURCE' | 'TOSS_BASE_URL' | 'TOSS_COMMON_DIR' | 'TOSS_CLIENT_ID' | 'TOSS_CLIENT_SECRET', string> {
  const fakeTossOn = env.TOSS_TOKEN_SOURCE === 'file' && /^http:\/\/127\.0\.0\.1:\d+$/.test(env.TOSS_BASE_URL ?? '') && !!env.TOSS_COMMON_DIR;
  return fakeTossOn
    ? { TOSS_TOKEN_SOURCE: 'file', TOSS_BASE_URL: env.TOSS_BASE_URL!, TOSS_COMMON_DIR: env.TOSS_COMMON_DIR!, TOSS_CLIENT_ID: '', TOSS_CLIENT_SECRET: '' }
    : { TOSS_TOKEN_SOURCE: '', TOSS_BASE_URL: 'http://127.0.0.1:9', TOSS_COMMON_DIR: path.resolve(import.meta.dirname, '../../reports/no-toss-token'), TOSS_CLIENT_ID: '', TOSS_CLIENT_SECRET: '' };
}

/**
 * 시험 서버 스위치 — 사본 DB 로 띄운 시험 서버(`server/index.ts`)가 모의 주문 · Gemini · 외부 받기(유니버스 ·
 * 미국 매수 판단 다시 계산 · 오늘 시황 자동 오전판)를 하지 않게 모두 끈다(끄는 스위치 다섯) · 토스는 가짜 토스 또는 모의(위 `testTossEnv`).
 * HTTP 로 서버를 띄우는 시험은 모두 이것을 env 에 펼친다 — **스위치가 늘면 여기 한 곳에 더한다**(`CLAUDE.md` 2-2 테스트 서버).
 * `DIAGNOSE_OUTPUT_DIR` 은 끄는 스위치가 아니라 진단 출력 자리 — 원래 코드 폴더에서 시험해도 관리 루트 `docs/analysis/` 에
 * 쓰지 않게 git 이 무시하는 `reports/diagnose-test` 로 돌린다(`server/diagnose/report.ts` `outputDir()`).
 */
export const TEST_SERVER_SWITCHES = {
  AUTO_TRADING_ENABLED: 'false',
  GEMINI_ENABLED: 'false',
  UNIVERSE_UPDATE_ENABLED: 'false',
  BUYJUDGE_RECHECK_ENABLED: 'false',
  MARKET_BRIEF_ENABLED: 'false',
  DIAGNOSE_OUTPUT_DIR: path.resolve(import.meta.dirname, '../../reports/diagnose-test'),
  // 토스 칸 — 펼칠 때(`{ ...TEST_SERVER_SWITCHES }`) 그때의 env 로 정한다(getter)
  get TOSS_TOKEN_SOURCE() { return testTossEnv().TOSS_TOKEN_SOURCE; },
  get TOSS_BASE_URL() { return testTossEnv().TOSS_BASE_URL; },
  get TOSS_COMMON_DIR() { return testTossEnv().TOSS_COMMON_DIR; },
  get TOSS_CLIENT_ID() { return testTossEnv().TOSS_CLIENT_ID; },
  get TOSS_CLIENT_SECRET() { return testTossEnv().TOSS_CLIENT_SECRET; },
};
