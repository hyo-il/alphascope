#!/bin/bash
# 토스 토큰 관리 프로세스(toss-token) 확인 — 오라클에서: bash ~/projects/alphascope/app/deploy/check-toss-token.sh
# 보는 것 셋(토큰 · 키 값은 찍지 않는다 — 상태 · 시각 · 권한 · 나이 · seq 만):
#   1. pm2 의 toss-token 상태(online 인가)
#   2. status.json 의 checkedAt 이 2분 안인가(관리 프로세스는 1분마다 쓴다 — 넘으면 꺼진 것)
#   3. token.json 권한 600 · 만료까지 남은 분(관리 프로세스는 만료 10분 전에 갈아 둔다)
# 하나라도 어긋나면 ⚠️ 줄과 종료 코드 1. 공용 자리는 TOSS_COMMON_DIR(없으면 paths.sh 의 COMMON_TOSS_DIR — tossToken/files.ts 기본과 같음).
# 규칙 문서: docs/토스토큰공유.md · 배포 순서: deploy/README.md 「토스 토큰 관리」
set -u
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/paths.sh"
DIR="${TOSS_COMMON_DIR:-$COMMON_TOSS_DIR}"
BAD=0

echo "━━━ 토스 토큰 관리 확인 ($DIR)"

STATE=$(pm2 jlist 2>/dev/null | node -e '
let s = "";
process.stdin.on("data", (d) => (s += d)).on("end", () => {
  try {
    const list = JSON.parse(s.slice(s.indexOf("[")));
    const p = list.find((x) => x.name === "toss-token");
    console.log(p ? p.pm2_env.status : "없음");
  } catch { console.log("읽지 못함"); }
});' 2>/dev/null || echo "읽지 못함")
if [ "$STATE" = "online" ]; then
  echo "  ✓ pm2 toss-token: online"
else
  echo "  ⚠️ pm2 toss-token: ${STATE:-읽지 못함} — 'pm2 logs toss-token --lines 30' 으로 확인"
  BAD=1
fi

node -e '
const fs = require("node:fs");
const path = require("node:path");
const dir = process.argv[1];
const now = Date.now();
let bad = 0;
const read = (f) => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")); } catch { return null; } };
const mode = (f) => { try { return (fs.statSync(path.join(dir, f)).mode & 0o777).toString(8); } catch { return null; } };

const dm = mode("");
if (dm !== "700") { console.log(`  ⚠️ 공용 자리 권한 ${dm ?? "없음"} — 700 이어야 함`); bad = 1; }

const st = read("status.json");
if (!st || typeof st.checkedAt !== "number") { console.log("  ⚠️ status.json 없음 · 읽지 못함 — 관리 프로세스가 한 번도 돌지 않았거나 꺼짐"); bad = 1; }
else {
  const age = Math.round((now - st.checkedAt) / 1000);
  const fails = typeof st.failures === "number" ? st.failures : 0;
  const kind = st.lastFailure && st.lastFailure.kind ? ` · 마지막 실패 종류 ${st.lastFailure.kind}` : "";
  if (age > 120) { console.log(`  ⚠️ status.json 마지막 살핌 ${age}초 전 — 2분 넘음(관리 프로세스 꺼짐)`); bad = 1; }
  else console.log(`  ✓ status.json 마지막 살핌 ${age}초 전 · 이어진 실패 ${fails}번${kind}`);
  if (fails > 0) { console.log("  ⚠️ 발급이 실패하는 중 — pm2 logs toss-token 확인"); bad = 1; }
}

const tm = mode("token.json");
const t = read("token.json");
if (!t || typeof t.expiresAt !== "number") { console.log("  ⚠️ token.json 없음 · 읽지 못함"); bad = 1; }
else {
  const left = Math.floor((t.expiresAt - now) / 60000);
  const okMode = tm === "600";
  const okLeft = left >= 9; // 관리 프로세스는 5초마다 살펴 만료 10분 전에 간다 — 그 사이 몇 초는 9분대
  console.log(`  ${okMode && okLeft ? "✓" : "⚠️"} token.json 권한 ${tm} · 만료까지 ${left}분 · seq ${t.seq}`);
  if (!okMode) { console.log("  ⚠️ token.json 권한이 600 이 아님"); bad = 1; }
  if (!okLeft) { console.log("  ⚠️ 만료 9분 안 — 갱신이 막혔을 수 있음(status.json · pm2 logs toss-token)"); bad = 1; }
}
process.exit(bad);
' "$DIR" || BAD=1

if [ "$BAD" = "0" ]; then echo "  결과: 정상"; else echo "  결과: ⚠️ 확인 필요"; fi
exit "$BAD"
