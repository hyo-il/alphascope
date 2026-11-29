/**
 * 한국 시각 글자 점검 — `npm run kstclock:test` · ⚠️ `DB_PATH=<사본>` 으로만 돈다(맨 첫 import · DB 는 쓰지 않는다 · 서버 없음).
 *
 * `kstClockText`(시황 띠 시계 · 시황 · 거래정지 화면 글자)가 PC 시간대와 상관없이 한국 시각인지 본다 — `TZ=America/New_York` · `TZ=UTC` 로 다시 돌려 확인.
 * (v2.90.0 — 옛 시계 자리 저장 시험에서 이 부분만 옮김. 시계 자리 저장 서버 코드는 지움)
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import { kstClockText } from '../src/utils/marketDate';

let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = '') {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

console.log(`TZ=${process.env.TZ ?? '(기본)'} · PC 시간대 ${Intl.DateTimeFormat().resolvedOptions().timeZone}`);
for (const [iso, want] of [
  ['2026-10-21T05:05:09Z', '14:05:09'],
  ['2026-10-21T15:00:00Z', '00:00:00'],
  ['2026-10-21T14:59:59Z', '23:59:59'],
  ['2026-03-08T13:30:00Z', '22:30:00'], // 미국 서머타임 시작일 — 한국 시간은 그대로
] as const) {
  const got = kstClockText(Date.parse(iso));
  check(`kstClockText ${iso} → ${want}`, got === want, got);
}

console.log(`\n결과: ${pass}개 통과 / ${fail}개 실패`);
process.exit(fail ? 1 : 0);
