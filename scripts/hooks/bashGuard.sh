#!/bin/bash
# Claude Code PreToolUse(Bash) 훅 하나 — 두 가지를 막는다(관리 루트 `docs/rules/훅.md`).
#
# 1. 검사 출력 자르기(v2.83.0 · CLAUDE.md 2-1): 한 파이프 줄(;  &&  ||  줄바꿈으로 나뉜 조각)의 앞쪽에 `npm run` · `npx tsc` · `npx tsx scripts/` · `vite build` 가 있고,
#    그 뒤 파이프(`|` · `|&`) 단계가 `tail` · `head` · `grep` · `sed` · `awk` 로 시작하는 명령.
# 2. `rm` 에 글자 `*`(v2.92.1 · Work/CLAUDE.md 0-6 · 반복문 글롭도): 따옴표 안 글(커밋 메시지 · 문자열)과 heredoc 본문을 빼고, 명령 낱말로 `rm`(`/bin/rm` · `git rm` 포함)이
#    있고 남은 글에 `*` 가 있으면 막음. `sh -c '…'` · `bash -c "…"` 안의 명령도 본다. `rm -f "${X:?}/a"` 처럼 `*` 없는 지우기는 통과.
#    (`permissions.deny` 의 `Bash(...)` 에서 `*` 는 늘 「아무 글」 이라 글자 `*` 를 가리킬 수 없어 훅으로 막는다.)
# 막으면: 이유 한 줄을 stderr 로 내고 종료 코드 2(Claude Code 가 실행하지 않음). 그 밖 · 읽지 못한 입력은 종료 코드 0(그대로 실행).
# 설정: 관리 루트 `.claude/settings.json` 의 hooks.PreToolUse(matcher Bash) — 끄려면 그 줄을 지운다.
# 시험: `npm run hooks:test`(scripts/hooksSelfTest.ts).
set -u
input="$(cat)"
node -e '
let cmd = "";
try {
  cmd = String(JSON.parse(process.argv[1] || "{}")?.tool_input?.command ?? "");
} catch {
  process.exit(0); // 읽지 못한 입력은 막지 않는다(훅이 다른 명령을 막지 않게)
}
const CHECK = /(^|[\s;&|(])(npm\s+run\s|npx\s+tsc\b|npx\s+tsx\s+scripts\/|vite\s+build\b)/;
const TRIM = /^\s*(tail|head|grep|sed|awk)\b/;
// 따옴표 안의 글은 나누지 않는다(작은 · 큰따옴표) — 조각(; && || 줄바꿈) → 파이프 단계(| · |&)
function split(s) {
  const segs = [[""]];
  let q = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    const seg = segs[segs.length - 1];
    if (q) {
      if (c === q) q = null;
      seg[seg.length - 1] += c;
      continue;
    }
    if (c === "\x27" || c === "\"") { q = c; seg[seg.length - 1] += c; continue; }
    if (c === "\\" && i + 1 < s.length) { seg[seg.length - 1] += c + s[++i]; continue; }
    const two = s.slice(i, i + 2);
    if (two === "&&" || two === "||") { segs.push([""]); i++; continue; }
    if (c === ";" || c === "\n") { segs.push([""]); continue; }
    if (c === "|") { if (s[i + 1] === "&") i++; seg.push(""); continue; }
    seg[seg.length - 1] += c;
  }
  return segs;
}
// heredoc 본문(커밋 메시지 · 파일 내용)은 명령이 아니다 — `<<[-]["]끝["]` 다음 줄부터 「끝」 한 줄까지 뺀다
function dropHeredocs(s) {
  const lines = s.split("\n");
  const out = [];
  let end = null;
  for (const line of lines) {
    if (end !== null) {
      if (line.replace(/^\t+/, "") === end) end = null;
      continue;
    }
    out.push(line);
    const m = line.match(/<<-?\s*(["\x27]?)([A-Za-z_][A-Za-z0-9_]*)\1/);
    if (m) end = m[2];
  }
  return out.join("\n");
}
// 2. rm + 글자 * — 따옴표 안 글을 뺀 명령에서 본다(`-c '…'` 안은 따로 다시 본다)
function unquoted(c) {
  return c.replace(/\x27[^\x27]*\x27/g, "\x27\x27").replace(/"(?:\\.|[^"\\])*"/g, "\"\"");
}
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
// 1. 검사 출력 자르기
for (const stages of split(dropHeredocs(cmd))) {
  const first = stages.findIndex((st) => CHECK.test(st));
  if (first < 0) continue;
  if (stages.slice(first + 1).some((st) => TRIM.test(st))) {
    process.stderr.write("검사 출력은 자르지 않습니다 — `--summary` · `summary.md` 를 보세요(scripts/hooks/bashGuard.sh · CLAUDE.md 2-1)\n");
    process.exit(2);
  }
}
process.exit(0);
' "$input"
