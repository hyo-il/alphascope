#!/bin/bash
# Claude Code PreToolUse(Bash · Edit · Write · MultiEdit) 훅 하나 — 여섯 가지를 막는다(관리 루트 `docs/rules/훅.md`).
#
# 1. 검사 출력 자르기(v2.83.0 · CLAUDE.md 2-1): 한 파이프 줄(;  &&  ||  줄바꿈으로 나뉜 조각)의 앞쪽에 `npm run` · `npx tsc` · `npx tsx scripts/` · `vite build` 가 있고,
#    그 뒤 파이프(`|` · `|&`) 단계가 `tail` · `head` · `grep` · `sed` · `awk` 로 시작하는 명령.
# 2. `rm` 에 글자 `*`(v2.92.1 · Work/CLAUDE.md 0-6 · 반복문 글롭도): 따옴표 안 글(커밋 메시지 · 문자열)과 heredoc 본문을 빼고, 명령 낱말로 `rm`(`/bin/rm` · `git rm` 포함)이
#    있고 남은 글에 `*` 가 있으면 막음. `sh -c '…'` · `bash -c "…"` 안의 명령도 본다. `rm -f "${X:?}/a"` 처럼 `*` 없는 지우기는 통과.
#    (`permissions.deny` 의 `Bash(...)` 에서 `*` 는 늘 「아무 글」 이라 글자 `*` 를 가리킬 수 없어 훅으로 막는다.)
# 3. 캡처 중 고치기(v2.92.1 · 공통관리 알림 2026-12-06-2): Edit · Write · MultiEdit 의 `file_path` 가 `Work/` 안이고 캡처 · 화면 테스트가 도는 중
#    (`scripts/lib/captureProcs.ts` — Stop 훅과 같은 찾기 · 경로가 Work 안일 때만 부른다)이면 막음. 안 돌면 · Work 밖이면 통과.
#    시험 실행(`ALPHASCOPE_HOOK_TEST=1`)에서만 `ALPHASCOPE_WORK_ROOT` 로 가짜 Work 폴더를 쓴다.
# 4. 캡처 중 읽기가 아닌 Bash(v2.92.1 캡처 중 읽기만 · 공통 일하는 법 7-1 ② · 공통관리 알림 2026-12-07): 모든 단계가 읽기 명령
#    (`scripts/hooks/readOnlyBash.ts` `READ_CMDS` · `GIT_READ` — `docs/rules/훅.md` 표와 같음)이고 파일로 보내기가 없으면 캡처를 찾지 않고 통과.
#    그 밖이면 `captureProcs.ts --bash` 한 곳에서 캡처가 도는지 · 남은 단계가 캡처를 돌리는 명령이거나 캡처 PID `kill` 인지 보고, 아니면 막음.
#    캡처가 안 돌면 지금과 같다(1 · 2 만).
# 5. 사용자가 켜 둔 앱을 이름으로 끄기(v2.92.8 · Work/CLAUDE.md 0-5): `killall` · `pkill` + AgentOffice · Electron — `kill <pid>` 는 통과.
# 6. 사용자 설정 두 파일에 쓰기(v2.92.8 · Work/CLAUDE.md 0-6): `~/.claude/settings.json` · `~/.cursor/hooks.json` 에 쓰는 Bash — 읽기는 통과.
#    5 · 6 판단은 `scripts/hooks/userGuards.ts` 한 곳.
# 막으면: 이유 한 줄을 stderr 로 내고 종료 코드 2(Claude Code 가 실행하지 않음). 그 밖 · 읽지 못한 입력은 종료 코드 0(그대로 실행).
# 설정: 관리 루트 `.claude/settings.json` 의 hooks.PreToolUse(matcher `Bash|Edit|Write|MultiEdit`) — 끄려면 그 줄을 지운다.
# 시험: `npm run hooks:test`(scripts/hooksSelfTest.ts).
set -u
input="$(cat)"
here="$(cd "$(dirname "$0")" && pwd)"
node -e '
const path = require("node:path");
const { split, dropHeredocs, unquoted, nonReadStages } = require(path.join(process.argv[2], "readOnlyBash.ts"));
const { appKill, homeSettingsWrite } = require(path.join(process.argv[2], "userGuards.ts"));
let inp = {};
try {
  inp = JSON.parse(process.argv[1] || "{}") ?? {};
} catch {
  process.exit(0); // 읽지 못한 입력은 막지 않는다(훅이 다른 명령을 막지 않게)
}
// 3. 캡처 중 Work 안 파일 고치기
if (["Edit", "Write", "MultiEdit"].includes(inp.tool_name)) {
  const file = inp.tool_input?.file_path;
  if (typeof file !== "string" || !file) process.exit(0);
  const here = process.argv[2];
  const test = process.env.ALPHASCOPE_HOOK_TEST === "1";
  const work = path.resolve(test && process.env.ALPHASCOPE_WORK_ROOT ? process.env.ALPHASCOPE_WORK_ROOT : path.join(here, "..", "..", "..", "..", ".."));
  const abs = path.resolve(typeof inp.cwd === "string" && inp.cwd ? inp.cwd : process.cwd(), file);
  if (abs !== work && !abs.startsWith(work + path.sep)) process.exit(0);
  const repo = path.join(here, "..", "..");
  const r = require("node:child_process").spawnSync(path.join(repo, "node_modules", ".bin", "tsx"), [path.join(repo, "scripts", "lib", "captureProcs.ts")], { encoding: "utf8" });
  if (r.status !== 3) process.exit(0); // 안 돎 · 찾지 못함 = 막지 않음
  process.stderr.write("캡처 · 화면 테스트가 도는 중이라 Work 안 파일(" + path.basename(abs) + ")을 고치지 않습니다 — 캡처가 끝난 뒤 고쳐 주세요(scripts/hooks/bashGuard.sh · docs/rules/훅.md)\n");
  process.exit(2);
}
const cmd = String(inp.tool_input?.command ?? "");
const CHECK = /(^|[\s;&|(])(npm\s+run\s|npx\s+tsc\b|npx\s+tsx\s+scripts\/|vite\s+build\b)/;
const TRIM = /^\s*(tail|head|grep|sed|awk)\b/;
// 2. rm + 글자 * — 따옴표 안 글을 뺀 명령에서 본다(`-c '…'` 안은 따로 다시 본다)
function rmGlob(c) {
  if (!c) return false;
  for (const m of c.matchAll(/-c\s+(["\x27])([\s\S]*?)\1/g)) if (rmGlob(m[2])) return true;
  const s = unquoted(c);
  if (!s.includes("*")) return false;
  return s.split(/[\s;&|()`{}<>]+|\$\(/).filter(Boolean).some((w) => w === "rm" || /\/rm$/.test(w));
}
if (rmGlob(dropHeredocs(cmd))) {
  process.stderr.write("`rm` 에 `*` 를 쓰지 않습니다(Work/CLAUDE.md 0-6 · 반복문 글롭도) — 지울 파일을 하나씩 적거나 \"${변수:?}\" 모양 경로를 쓰세요(scripts/hooks/bashGuard.sh · docs/rules/훅.md)\n");
  process.exit(2);
}
// 5. 사용자가 켜 둔 앱을 이름으로 끄기
if (appKill(cmd)) {
  process.stderr.write("사용자가 켜 둔 AgentOffice · Electron 앱을 이름으로 끄지 않습니다(`killall` · `pkill` — Work/CLAUDE.md 0-5) — 자기가 띄운 프로세스만 번호(`kill <pid>`)로 끄세요(scripts/hooks/bashGuard.sh · docs/rules/훅.md)\n");
  process.exit(2);
}
// 6. 사용자 설정 두 파일에 쓰기
if (homeSettingsWrite(cmd, typeof inp.cwd === "string" && inp.cwd ? inp.cwd : process.cwd())) {
  process.stderr.write("`~/.claude/settings.json` · `~/.cursor/hooks.json` 은 고치지 않습니다(읽기는 됨 · Work/CLAUDE.md 0-6)(scripts/hooks/bashGuard.sh · docs/rules/훅.md)\n");
  process.exit(2);
}
// 1. 검사 출력 자르기
for (const stages of split(dropHeredocs(cmd))) {
  const first = stages.findIndex((st) => CHECK.test(st));
  if (first < 0) continue;
  if (stages.slice(first + 1).some((st) => TRIM.test(st))) {
    process.stderr.write("검사 출력은 자르지 않습니다 — `--summary` · `summary.md` 를 보세요(scripts/hooks/bashGuard.sh · CLAUDE.md 2-1)\n");
    process.exit(2);
  }
}
// 4. 캡처 중 읽기가 아닌 Bash — 모두 읽기면 캡처를 찾지 않는다(빠르기 그대로)
const rest = nonReadStages(cmd);
if (rest && rest.length === 0) process.exit(0);
{
  const repo = path.join(process.argv[2], "..", "..");
  const r = require("node:child_process").spawnSync(path.join(repo, "node_modules", ".bin", "tsx"), [path.join(repo, "scripts", "lib", "captureProcs.ts"), "--bash", JSON.stringify(rest)], { encoding: "utf8" });
  if (r.status !== 3) process.exit(0); // 안 돎 · 캡처 명령 · 캡처 PID kill · 찾지 못함 = 막지 않음
  process.stderr.write("캡처 · 측정이 도는 중이라 읽기 명령(ls · cat · grep · git status 등)만 돌립니다 — 캡처 · 측정이 끝난 뒤 해 주세요(scripts/hooks/bashGuard.sh · docs/rules/훅.md)\n");
  process.exit(2);
}
' "$input" "$here"
