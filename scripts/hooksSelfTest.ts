/**
 * 훅 시험(`npm run hooks:test` · v2.83.0 출력 자르기 · v2.92.1 훅 넣기 — 관리 루트 `docs/rules/훅.md`). 브라우저 · DB 를 쓰지 않는다
 * (첫 import `requireCopyDb` 는 모든 `:test` 와 같은 안전 줄이라 그대로 둔다).
 * - Bash 실행 전 훅 `scripts/hooks/bashGuard.sh`: Claude Code 와 같은 모양의 입력(`{"tool_input":{"command":"…"}}`)으로
 *   ① 검사 출력 자르기 ② `rm` + 글자 `*` — 막을 명령은 종료 코드 2 · 막지 않을 명령은 0.
 * - Stop 훅 `scripts/hooks/stopCheck.ts`: 가짜 저장소 · 가짜 검사(`ALPHASCOPE_HOOK_TEST=1`)로 네 차례(통과 기록 같음 · 본 코드 통과 ·
 *   다시 일하는 중 같은 실패 · 그 밖 검사) + v2.92.1 내용 해시 열쇠(커밋만 바뀌면 다시 안 돎) · 한도 넘김(막지 않음 · 검사 무리 꺼짐) · 실행 기록 50줄 · 자리 ·
 *   「검사 중」 파일(도는 동안만) · 캡처 중 건너뜀(가짜 프로세스 목록 `ALPHASCOPE_CAPTURE_PROCS` — 통과 · 본 코드 기록 안 남김). 진짜 세션을 끝내는 시험은 하지 않는다.
 * - 고치기 전 훅(같은 `bashGuard.sh`): 캡처 중 Work 안 Edit · Write · MultiEdit 막힘 · 안 돌 때 통과 · Work 밖 통과(가짜 Work `ALPHASCOPE_WORK_ROOT`). 가짜 저장소는 `os.tmpdir()` 아래 `mkdtemp`(맥 `/var/folders/…/T` — `/tmp` 아님 · 다른 시험과 같은 자리 · 저장소가 iCloud 「문서」 안이라 저장소 안에 만들고 지우면 빈 폴더가 다시 생긴 적 있음) · 끝나면 지운다.
 * - 캡처 중 Bash 읽기만(같은 `bashGuard.sh` 4번 · v2.92.1): 캡처 중 쓰기 · 목록 밖 · 바꿔 넣기 · 다른 PID kill 막힘 · 읽기 · 캡처 명령 · 캡처 PID kill 통과 ·
 *   안 돌 때 그대로 · 코드 읽기 명령 목록(`readOnlyBash.ts`) = 관리 루트 `docs/rules/훅.md` 5절 표.
 * - 관리 루트 `.claude/settings.json` · `docs/rules/훅.md` 가 보이는 자리(본 저장소)에서는 금지 8줄(v2.92.8) · 두 훅 연결 · 읽기 명령 표를 본다(scratch worktree 는 건너뜀).
 * - ② ⓔ · ⓕ(v2.92.8): `killall` · `pkill` 로 AgentOffice · Electron 끄기 막힘 · `kill <pid>` 통과 / 사용자 설정 두 파일에 쓰기 막힘 · 읽기 통과.
 * - 비밀값 옮기기(v2.92.7): 원격 `user@host:` 로 보내는 `scp` 는 훅 ② 통과 · 내용이 나오는 읽기(`cat` 등)는 금지 규칙 ① 경로 꼴에 걸림 · 금지 4줄 그대로(① 은 Claude Code 가 판단 — 설정 줄만 본다).
 * - `~/.claude/settings.json` 해시가 시험 앞뒤로 그대로인지 본다(읽기만).
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { checkingDir, HOOK_LOG_LINES, hookLogPath, realRecordPath, recordPath } from './lib/checkPass';
import { captureFiles, captureScriptNames, matchCapture } from './lib/captureProcs';
import { GIT_OPTS, GIT_READ, READ_CMDS } from './hooks/readOnlyBash.ts';
import { LIMIT_SEC, SETTINGS_TIMEOUT_SEC } from './hooks/stopCheck';

const root = path.resolve(import.meta.dirname, '..');
const HOOK = path.join(root, 'scripts/hooks/bashGuard.sh');
const STOP = path.join(root, 'scripts/hooks/stopCheck.ts');
const TSX = path.join(root, 'node_modules/.bin/tsx');
let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = '') {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? ` — ${detail}` : ''}`);
}
// 「캡처 안 돎」 가짜 프로세스 목록으로 — 진짜 목록을 읽으면 함께 도는 브라우저 시험(v2.93.3 함께 돌리기) 때문에 읽기 아닌 명령이 막힌다
const run = (command: string) => spawnSync('bash', [HOOK], { input: JSON.stringify({ tool_name: 'Bash', tool_input: { command } }), encoding: 'utf8', env: { ...process.env, ALPHASCOPE_HOOK_TEST: '1', ALPHASCOPE_CAPTURE_PROCS: '' } });

/** 막을 명령 — 검사 · 시험 · 빌드 출력을 파이프로 자름 */
const BLOCK = [
  'npm run check:quick 2>&1 | tail -40',
  'cd workspace/alphascope && npm run check:all -- --browser-only --only desktop:test | grep FAIL',
  'npx tsc -p tsconfig.app.json --noEmit | head -20',
  'DB_PATH=/tmp/x.db npx tsx scripts/buyJudgeSelfTest.ts 2>&1 |& sed -n 1,30p',
  'npx vite build | awk "/error/"',
];
/** 막지 않을 명령 */
const ALLOW = [
  'npm run check:quick',
  'git log --oneline | head -5',
  'npm run check:all -- --summary > /tmp/s.md; tail -5 /tmp/s.md',
  'grep -n "npm run check:all | tail" docs/rules/workflow.md',
  'npx tsx scripts/machineCheck.ts --plan 8 || echo "계획 실패"',
  // heredoc 본문(커밋 메시지)에 적은 글은 명령이 아니다
  "git add -A && git commit -q -F - <<'EOF'\n검사 줄이기 — npm run check:quick 출력을 | tail 로 자르면 막음\nEOF\ngit log -1 --oneline",
];

for (const c of BLOCK) {
  const r = run(c);
  check(`[C-훅] 막음(종료 2 · 안내 글): ${c}`, r.status === 2 && r.stderr.includes('검사 출력은 자르지 않습니다'), `종료 ${r.status} · ${r.stderr}`);
}
for (const c of ALLOW) {
  const r = run(c);
  check(`[C-훅] 통과(종료 0): ${c}`, r.status === 0 && r.stderr === '', `종료 ${r.status} · ${r.stderr}`);
}
{
  const r = spawnSync('bash', [HOOK], { input: 'not json', encoding: 'utf8' });
  check('[C-훅] 읽지 못한 입력은 막지 않음(종료 0)', r.status === 0, `종료 ${r.status}`);
}

/** 막을 명령 — `rm` 에 글자 `*`(반복문 글롭 · `sh -c` 안 포함) */
const RM_BLOCK = ['rm -f reports/*.log', 'for f in *.png; do rm "$f"; done', "bash -c 'rm -rf dist/*'", 'git rm --cached docs/*.md', 'cd x && /bin/rm -f a*'];
/** 막지 않을 명령 — `*` 없는 지우기 · 따옴표 안 `*` · heredoc 본문 · rm 없는 글롭 */
const RM_ALLOW = ['rm -f "${X:?}/a"', 'rm -f "${SP:?}/api.pid"', 'git commit -q -m "rm * 막기"', 'ls *.md', "git add -A && git commit -q -F - <<'EOF'\nrm 에 * 를 쓰면 막음\nEOF", 'find reports -name "*.log" -print'];
for (const c of RM_BLOCK) {
  const r = run(c);
  check(`[B-훅②] 막음(종료 2 · 까닭 한 줄): ${c}`, r.status === 2 && r.stderr.includes('`rm` 에 `*` 를 쓰지 않습니다') && r.stderr.trim().split('\n').length === 1, `종료 ${r.status} · ${r.stderr}`);
}
for (const c of RM_ALLOW) {
  const r = run(c);
  check(`[B-훅②] 통과(종료 0): ${c}`, r.status === 0 && r.stderr === '', `종료 ${r.status} · ${r.stderr}`);
}

// ───────── 비밀값 옮기기(v2.92.7 · 공통 구조 문서 12절 「처음 설정 · 첫 배포」 — 열지 않고 원격으로 `scp` 는 통과 · 내용이 나오는 읽기는 ① 이 막음) ─────────
{
  const guard = (command: string) =>
    spawnSync('bash', [HOOK], { input: JSON.stringify({ tool_name: 'Bash', tool_input: { command } }), encoding: 'utf8', env: { ...process.env, ALPHASCOPE_HOOK_TEST: '1', ALPHASCOPE_CAPTURE_PROCS: '' } });
  /** 원격 `user@host:` 로 보내는 scp — 실제로 돌리지 않고 훅 판단만 본다(주소는 문서용 192.0.2.1) */
  const SCP_ALLOW = [
    'scp ../../secrets/x ubuntu@192.0.2.1:~/projects/alphascope/',
    'scp workspace/alphascope/.env ubuntu@192.0.2.1:~/projects/alphascope/app/.env',
    'scp -i "$ORACLE_SSH_KEY" secrets/x "$ORACLE_HOST":~/projects/alphascope/backups/',
  ];
  for (const c of SCP_ALLOW) {
    const r = guard(c);
    check(`[훅 scp] 원격 scp 는 훅 ② 통과(종료 0): ${c}`, r.status === 0 && r.stderr === '', `종료 ${r.status} · ${r.stderr}`);
  }
  /** 내용이 화면에 나오는 읽기 — 훅 ② 의 몫이 아니고(종료 0) 금지 규칙 ① 의 경로 꼴(.env · secrets/)에 모두 걸린다 */
  const SHOW = ['cat workspace/alphascope/.env', 'head -3 secrets/x', 'less .env', 'grep KEY workspace/alphascope/.env', 'base64 secrets/x', 'xxd secrets/x', 'cp secrets/x /dev/stdout'];
  const denyCovers = (c: string) => c.split(/\s+/).some((w) => /(^|\/)\.env$/.test(w) || /(^|\/)\.env\.[^/]+$/.test(w) || /(^|\/)\.dev\.vars$/.test(w) || /(^|\/)secrets\/./.test(w));
  for (const c of SHOW) {
    const r = guard(c);
    check(`[훅 scp] 읽기 명령은 금지 규칙 ① 경로 꼴에 걸림(훅 ② 는 판단 안 함 · 종료 ${r.status}): ${c}`, r.status === 0 && denyCovers(c), `종료 ${r.status} · ${r.stderr}`);
  }
}

// ───────── ② ⓔ · ⓕ 사용자 것 지키기(v2.92.8 지침 점검 — 같은 bashGuard.sh · 판단 `scripts/hooks/userGuards.ts`) ─────────
{
  const KILL_BLOCK = ['killall AgentOffice', 'pkill -f Electron', 'pkill -f agent-office', 'sudo killall -9 "Electron"', "bash -c 'pkill -x AgentOffice'", 'sleep 1; killall agentoffice'];
  const KILL_ALLOW = [
    'kill 12345',
    'kill -TERM 12345 12346',
    'pkill -f vite-test-5180',
    'pgrep -fl Electron',
    'git commit -qm "killall AgentOffice 막기"',
    // heredoc 본문(파일 내용 · 커밋 메시지)에 적은 `-c '…'` 는 명령이 아니다
    "python3 - <<'EOF'\nx = \"bash -c 'killall Electron'\"\nEOF",
  ];
  for (const c of KILL_BLOCK) {
    const r = run(c);
    check(`[훅② ⓔ] 앱 이름으로 끄기 → 막힘(종료 2): ${c}`, r.status === 2 && r.stderr.includes('kill <pid>'), `종료 ${r.status} · ${r.stderr}`);
  }
  for (const c of KILL_ALLOW) {
    const r = run(c);
    check(`[훅② ⓔ] 번호 kill · 다른 이름 · 글 → 통과(0): ${c.split('\n')[0]}`, r.status === 0, `종료 ${r.status} · ${r.stderr}`);
  }
  const WRITE_BLOCK = [
    'echo x >> ~/.claude/settings.json',
    "sed -i '' s/a/b/ ~/.cursor/hooks.json",
    'echo {} > $HOME/.claude/settings.json',
    'jq . a.json | tee ~/.cursor/hooks.json',
    'cp /x/a.json ~/.claude/settings.json',
    'mv ~/.claude/settings.json /x/b.json',
    'rm -f ~/.cursor/hooks.json',
    "perl -pi -e 's/a/b/' ${HOME}/.claude/settings.json",
    `echo x > ${path.join(os.homedir(), '.claude', 'settings.json')}`,
    "sh -c 'echo x >> ~/.claude/settings.json'",
  ];
  const WRITE_ALLOW = [
    'cat ~/.claude/settings.json',
    'jq .permissions ~/.claude/settings.json',
    'grep -n hooks ~/.cursor/hooks.json',
    'cp ~/.claude/settings.json /x/copy.json',
    'echo x > .claude/settings.json.bak',
    'git diff -- .claude/settings.json',
    'shasum ~/.claude/settings.json > /x/hash.txt',
  ];
  for (const c of WRITE_BLOCK) {
    const r = run(c);
    check(`[훅② ⓕ] 사용자 설정 두 파일에 쓰기 → 막힘(종료 2): ${c}`, r.status === 2 && r.stderr.includes('고치지 않습니다'), `종료 ${r.status} · ${r.stderr}`);
  }
  for (const c of WRITE_ALLOW) {
    const r = run(c);
    check(`[훅② ⓕ] 읽기 · 다른 파일 → 통과(0): ${c}`, r.status === 0, `종료 ${r.status} · ${r.stderr}`);
  }
}

// ───────── ② 캡처 중 고치기 막기(v2.92.1 — 같은 bashGuard.sh · 가짜 Work · 가짜 프로세스 목록) ─────────
{
  const fakeWork = fs.mkdtempSync(path.join(os.tmpdir(), 'as-work-'));
  try {
    const capturing = '5150 node /x/node_modules/tsx/dist/cli.mjs scripts/designCheck.ts';
    const edit = (tool: string, file: string, procs: string, cwd = fakeWork) =>
      spawnSync('bash', [HOOK], { input: JSON.stringify({ tool_name: tool, cwd, tool_input: { file_path: file, old_string: 'a', new_string: 'b', content: 'c' } }), encoding: 'utf8', env: { ...process.env, ALPHASCOPE_HOOK_TEST: '1', ALPHASCOPE_WORK_ROOT: fakeWork, ALPHASCOPE_CAPTURE_PROCS: procs } });
    const inside = path.join(fakeWork, 'Alphascope', 'CLAUDE.md');
    for (const tool of ['Edit', 'Write', 'MultiEdit']) {
      const r = edit(tool, inside, capturing);
      check(`[훅② 캡처] 캡처 중 Work 안 ${tool} → 막힘(종료 2 · 「캡처가 끝난 뒤 고쳐 주세요」)`, r.status === 2 && r.stderr.includes('캡처가 끝난 뒤 고쳐 주세요'), `종료 ${r.status} · ${r.stderr}`);
    }
    const rel = edit('Edit', 'Alphascope/docs/a.md', capturing);
    check('[훅② 캡처] 상대 경로도 cwd 기준으로 Work 안이면 막힘', rel.status === 2, `종료 ${rel.status}`);
    for (const tool of ['Edit', 'Write']) {
      const r = edit(tool, inside, '');
      check(`[훅② 캡처] 캡처가 안 돌면 Work 안 ${tool} 통과(0)`, r.status === 0 && r.stderr === '', `종료 ${r.status} · ${r.stderr}`);
    }
    const other = edit('Edit', inside, '77 sh -c node scripts/check-pass.mjs start\n78 node scripts/designCheckHelper.ts');
    check('[훅② 캡처] 다른 프로젝트 · 다른 이름 스크립트는 캡처가 아님 → 통과(0)', other.status === 0, `종료 ${other.status} · ${other.stderr}`);
    const outside = edit('Write', path.join(os.tmpdir(), 'as-outside.txt'), capturing);
    check('[훅② 캡처] 캡처 중이어도 Work 밖 파일은 통과(0)', outside.status === 0 && outside.stderr === '', `종료 ${outside.status} · ${outside.stderr}`);
    const bash = spawnSync('bash', [HOOK], { input: JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'git status' } }), encoding: 'utf8', env: { ...process.env, ALPHASCOPE_HOOK_TEST: '1', ALPHASCOPE_WORK_ROOT: fakeWork, ALPHASCOPE_CAPTURE_PROCS: capturing } });
    check('[훅② 캡처] Bash 읽기 명령(git status)은 캡처 중이어도 통과', bash.status === 0, `종료 ${bash.status}`);
  } finally {
    fs.rmSync(fakeWork, { recursive: true, force: true });
  }
  // ───────── ④ 캡처 중 Bash 는 읽기 명령만(v2.92.1 — 같은 bashGuard.sh 4번 · 가짜 프로세스 목록) ─────────
  {
    const CAP_PID = '5150';
    const capturing = `${CAP_PID} node /x/node_modules/tsx/dist/cli.mjs scripts/designCheck.ts`;
    const bash = (command: string, procs: string) =>
      spawnSync('bash', [HOOK], { input: JSON.stringify({ tool_name: 'Bash', tool_input: { command } }), encoding: 'utf8', env: { ...process.env, ALPHASCOPE_HOOK_TEST: '1', ALPHASCOPE_CAPTURE_PROCS: procs } });
    /** 꼭 지킬 동작 1 — 캡처 중 막힘 */
    const CAP_BLOCK = ['python3 x.py', "sed -i '' s/a/b/ f", 'echo a > f', 'cat a | tee f', 'npm run build', 'git commit -m x', 'ls $(pwd)', 'pkill node', 'kill 999', 'ls `pwd`', 'ls & touch f', 'find . -name x -delete', 'git -c core.pager=x log', 'A=1 ls', `kill ${CAP_PID} 999`, 'echo a >> f'];
    /** 꼭 지킬 동작 2 — 캡처 중 통과(읽기 · 캡처를 돌리는 명령 · 캡처 PID kill) */
    const CAP_ALLOW = ['ls', 'grep x f | wc -l', 'git status', 'git log -1', 'sleep 5', 'ps aux | grep node', 'cat f > /dev/null', 'grep ">" f', 'git -C x diff --stat', 'ls 2>&1'];
    const CAP_RUN = ['npm run design:check -- --only x', 'npm run desktop:test', 'DB_PATH=/a/b.db INDICATORS_PORT=5002 npx tsx scripts/desktopSelfTest.ts > /x/log 2>&1', `kill ${CAP_PID}`, `kill -9 ${CAP_PID}`];
    for (const c of CAP_BLOCK) {
      const r = bash(c, capturing);
      check(`[훅④ 캡처 Bash] 캡처 중 막힘(종료 2 · 「캡처 · 측정이 끝난 뒤 해 주세요」): ${c}`, r.status === 2 && r.stderr.includes('캡처 · 측정이 끝난 뒤 해 주세요') && r.stderr.trim().split('\n').length === 1, `종료 ${r.status} · ${r.stderr}`);
    }
    for (const c of [...CAP_ALLOW, ...CAP_RUN]) {
      const r = bash(c, capturing);
      check(`[훅④ 캡처 Bash] 캡처 중 통과(0): ${c}`, r.status === 0 && r.stderr === '', `종료 ${r.status} · ${r.stderr}`);
    }
    // 꼭 지킬 동작 3 — 캡처가 안 돌면 그대로(1 의 명령 통과 · 자르기 · rm + * 는 그대로 막음)
    for (const c of CAP_BLOCK) {
      const r = bash(c, '');
      check(`[훅④ 캡처 Bash] 캡처 안 돌 때 통과(0): ${c}`, r.status === 0 && r.stderr === '', `종료 ${r.status} · ${r.stderr}`);
    }
    const other = bash('python3 x.py', '77 sh -c node scripts/check-pass.mjs start');
    check('[훅④ 캡처 Bash] 다른 이름 스크립트는 캡처가 아님 → 통과(0)', other.status === 0, `종료 ${other.status} · ${other.stderr}`);
    const trim = bash('npm run check:quick | tail -5', '');
    const rmg = bash('rm -f a*', '');
    check('[훅④ 캡처 Bash] 캡처 안 돌 때도 자르기 · rm + * 는 그대로 막음', trim.status === 2 && trim.stderr.includes('검사 출력은 자르지 않습니다') && rmg.status === 2 && rmg.stderr.includes('`rm` 에 `*`'), `${trim.status} · ${rmg.status}`);
    const rmCap = bash('rm -f a*', capturing);
    check('[훅④ 캡처 Bash] 캡처 중 rm + * 는 rm 까닭으로 막음(먼저)', rmCap.status === 2 && rmCap.stderr.includes('`rm` 에 `*`'), rmCap.stderr);
    const names = captureScriptNames(root);
    check('[훅④ 캡처 Bash] 캡처를 돌리는 npm 스크립트 = 캡처 찾기 한 곳에서(design:check · desktop:test 들어 있음 · check:quick 아님)', names.includes('design:check') && names.includes('desktop:test') && !names.includes('check:quick') && !names.includes('hooks:test'), names.join(','));
  }
  // 캡처 찾기 한 곳 — 대상 고르기 · 줄 맞추기
  const files = captureFiles(root);
  check('[캡처 찾기] 대상 = design:check · 디자인 리뷰 캡처 · desktop:test · Playwright 시험(브라우저 아닌 시험은 아님)', ['scripts/designCheck.ts', 'scripts/designReviewShots.ts', 'scripts/desktopSelfTest.ts', 'scripts/mobileFrameSelfTest.ts'].every((f) => files.includes(f)) && !files.includes('scripts/hooksSelfTest.ts') && !files.includes('scripts/machineCheck.ts'), files.join(','));
  const lines = ['1 node /a/tsx/dist/cli.mjs scripts/desktopSelfTest.ts', '2 node /a/alphascope/scripts/designCheck.ts', '3 node scripts/machineCheck.ts --quick', '4 vim my-scripts/desktopSelfTest.ts', `${process.pid} node scripts/designCheck.ts`].join('\n');
  const got = matchCapture(lines, files).map((l) => l.split(' ')[0]);
  check('[캡처 찾기] 명령 줄 낱말이 scripts/<대상> 으로 끝나는 줄만(자기 프로세스 · 검사 실행기 · 다른 폴더 이름 빼고)', got.join(',') === '1,2', got.join(','));
}

// ───────── Stop 훅 네 차례(가짜 저장소 · 가짜 검사) ─────────
const userSettings = path.join(os.homedir(), '.claude', 'settings.json');
const hashOf = (f: string) => (fs.existsSync(f) ? crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex') : null);
const userHashBefore = hashOf(userSettings);
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'as-hooks-'));
try {
  const repo = path.join(work, 'repo');
  fs.mkdirSync(repo, { recursive: true });
  const record = path.join(work, 'check-passed.json');
  const counter = path.join(work, 'count.txt');
  const exitFile = path.join(work, 'exit.txt');
  const g = (...a: string[]) => execFileSync('git', ['-C', repo, '-c', 'user.name=시험', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8' });
  g('init', '-q');
  fs.writeFileSync(path.join(repo, 'a.txt'), '하나\n');
  g('add', '-A');
  g('commit', '-q', '-m', '처음');
  const fakeCheck = { cmd: process.execPath, args: ['-e', `const fs=require('fs');fs.appendFileSync(${JSON.stringify(counter)},'x');console.log('가짜 검사 실패 줄');process.exit(Number(fs.readFileSync(${JSON.stringify(exitFile)},'utf8')))`] };
  // 캡처 찾기는 가짜 프로세스 목록(빈 것 = 안 돎)으로 — 진짜 캡처가 같이 돌아도 시험이 흔들리지 않게
  const env: NodeJS.ProcessEnv = { ...process.env, ALPHASCOPE_HOOK_TEST: '1', ALPHASCOPE_CHECK_PASS_FILE: record, ALPHASCOPE_STOP_REPO: repo, ALPHASCOPE_STOP_CHECK_CMD: JSON.stringify(fakeCheck), ALPHASCOPE_CAPTURE_PROCS: '' };
  const stop = (again: boolean, e: NodeJS.ProcessEnv = env) => spawnSync(TSX, [STOP], { input: JSON.stringify({ hook_event_name: 'Stop', stop_hook_active: again }), encoding: 'utf8', env: e });
  const runs = () => (fs.existsSync(counter) ? fs.readFileSync(counter, 'utf8').length : 0);

  fs.writeFileSync(exitFile, '1');
  let r = stop(false);
  check('[B-훅③ ④] 그 밖(처음 본 코드) → 검사 · 실패면 종료 2 + 실패 요약', r.status === 2 && r.stderr.includes('--- 실패 요약 ---') && r.stderr.includes('가짜 검사 실패 줄') && runs() === 1, `종료 ${r.status} · 검사 ${runs()}번 · ${r.stderr}`);
  r = stop(true);
  check('[B-훅③ ③] 다시 일하는 중 · 같은 코드 · 그때 실패 → 0(같은 실패로 또 막지 않음 · 검사 안 돎)', r.status === 0 && runs() === 1, `종료 ${r.status} · 검사 ${runs()}번`);
  r = stop(false);
  check('[B-훅③ ④] 같은 실패 코드로 새 차례가 끝남 → 다시 검사(종료 2)', r.status === 2 && runs() === 2, `종료 ${r.status} · 검사 ${runs()}번`);
  fs.writeFileSync(path.join(repo, 'a.txt'), '둘\n');
  fs.writeFileSync(exitFile, '0');
  r = stop(true);
  check('[B-훅③ ④] 코드가 바뀜 → 다시 일하는 중이어도 검사 · 통과면 0 + 통과 기록', r.status === 0 && runs() === 3 && !!(JSON.parse(fs.readFileSync(record, 'utf8')) as { passed?: unknown }).passed, `종료 ${r.status} · 검사 ${runs()}번`);
  fs.writeFileSync(exitFile, '1');
  r = stop(false);
  check('[B-훅③ ①] 지금 코드 = 통과 기록 → 0(검사 안 돎)', r.status === 0 && runs() === 3, `종료 ${r.status} · 검사 ${runs()}번`);
  const rec = JSON.parse(fs.readFileSync(record, 'utf8')) as { passed?: unknown; seen?: { ok: boolean } };
  delete rec.passed;
  fs.writeFileSync(record, JSON.stringify(rec));
  r = stop(false);
  check('[B-훅③ ②] 지난번 본 코드와 같고 그때 통과 → 0(검사 안 돎)', rec.seen?.ok === true && r.status === 0 && runs() === 3, `종료 ${r.status} · 검사 ${runs()}번`);
  // ── v2.92.1 ③ 열쇠 = 파일 내용 해시: 통과한 뒤 같은 내용을 커밋만 함 → 다시 안 돎
  {
    r = stop(false);
    const n0 = runs();
    // 통과 기록을 다시 만든다(바로 앞 차례에서 passed 를 지웠으므로) — 통과하는 검사로 한 번
    fs.writeFileSync(path.join(repo, 'b.txt'), '셋\n');
    fs.writeFileSync(exitFile, '0');
    r = stop(false);
    const n1 = runs();
    g('add', '-A');
    g('commit', '-q', '-m', '검사 뒤 커밋만');
    fs.writeFileSync(exitFile, '1');
    r = stop(false);
    check('[훅③ 해시] 통과 뒤 같은 내용을 커밋만 함(커밋 번호만 바뀜) → 다시 안 돎(0)', n1 === n0 + 1 && r.status === 0 && runs() === n1, `종료 ${r.status} · 검사 ${n0}→${n1}→${runs()}`);
    fs.writeFileSync(path.join(repo, 'b.txt'), '넷\n');
    r = stop(false);
    check('[훅③ 해시] 파일 내용이 바뀜 → 다시 돎', r.status === 2 && runs() === n1 + 1, `종료 ${r.status} · 검사 ${runs()}`);
  }
  // ── 「검사 중」 파일: 검사가 도는 동안만 있음 · 실패 뒤 지워짐
  const checking = checkingDir(repo, env)!;
  const seenMarker = path.join(work, 'marker-seen.txt');
  const markerCheck = (code: number, sleepMs = 0) => ({ cmd: process.execPath, args: ['-e', `const fs=require('fs');fs.appendFileSync(${JSON.stringify(counter)},'x');let l=[];try{l=fs.readdirSync(${JSON.stringify(checking)})}catch{};fs.writeFileSync(${JSON.stringify(seenMarker)},l.join(','));fs.writeFileSync(${JSON.stringify(path.join(work, 'child.pid'))},String(process.pid));setTimeout(()=>process.exit(${code}),${sleepMs})`] });
  {
    fs.writeFileSync(path.join(repo, 'b.txt'), '다섯\n');
    r = stop(false, { ...env, ALPHASCOPE_STOP_CHECK_CMD: JSON.stringify(markerCheck(1)) });
    const during = fs.existsSync(seenMarker) ? fs.readFileSync(seenMarker, 'utf8') : '';
    const after = fs.existsSync(checking) ? fs.readdirSync(checking) : [];
    check('[훅③ 검사 중] 검사가 도는 동안 checking/stop-<pid>.json 이 있고 · 끝나면(실패) 지워짐', r.status === 2 && /^stop-\d+\.json$/.test(during) && after.length === 0, `종료 ${r.status} · 도는 중 「${during}」 · 뒤 ${after.join(',')}`);
    check('[훅③ 검사 중] 진짜 자리 = ~/Library/Caches/Alphascope/checking(시험 실행은 가짜 기록 옆)', checkingDir(root, {}) === path.join(os.homedir(), 'Library', 'Caches', 'Alphascope', 'checking') && checking === path.join(work, 'checking'));
  }
  // ── 한도 넘김 → 검사 무리를 끄고 막지 않음(0) · 「검사 중」 지워짐 · 본 코드 기록 안 남김
  {
    fs.writeFileSync(path.join(repo, 'b.txt'), '여섯\n');
    const seenBefore = JSON.stringify((JSON.parse(fs.readFileSync(record, 'utf8')) as { seen?: unknown }).seen);
    const t = Date.now();
    r = stop(false, { ...env, ALPHASCOPE_STOP_CHECK_CMD: JSON.stringify(markerCheck(1, 30_000)), ALPHASCOPE_STOP_LIMIT_MS: '800' });
    const ms = Date.now() - t;
    const pid = Number(fs.readFileSync(path.join(work, 'child.pid'), 'utf8'));
    let alive = true;
    try {
      process.kill(pid, 0);
    } catch {
      alive = false;
    }
    const seenAfter = JSON.stringify((JSON.parse(fs.readFileSync(record, 'utf8')) as { seen?: unknown }).seen);
    const after = fs.existsSync(checking) ? fs.readdirSync(checking) : [];
    const last = fs.readFileSync(path.join(work, 'hooks.log'), 'utf8').trim().split('\n').pop() ?? '';
    check('[훅③ 한도] 한도를 넘음 → 막지 않음(0) · 검사 프로세스 꺼짐 · 「검사 중」 지워짐 · 본 코드 기록 그대로 · 기록 「시간 넘음」', r.status === 0 && ms < 15_000 && !alive && after.length === 0 && seenAfter === seenBefore && /시간 넘음/.test(last), `종료 ${r.status} · ${ms}ms · 살아 있음 ${alive} · ${last}`);
    check(`[훅③ 한도] 설정 timeout ${SETTINGS_TIMEOUT_SEC}초 = 빠른 검사 평소(약 181초)의 2배 안 · 안쪽 한도 ${LIMIT_SEC}초 < 설정`, SETTINGS_TIMEOUT_SEC <= 181 * 2 && LIMIT_SEC < SETTINGS_TIMEOUT_SEC);
  }
  // ── 캡처 중 → 검사 · 막기 없이 0 · 통과 · 본 코드 기록 안 남김 · 기록 「캡처 중이라 건너뜀」
  {
    fs.writeFileSync(path.join(repo, 'b.txt'), '일곱\n');
    const recBefore = fs.readFileSync(record, 'utf8');
    const n = runs();
    const procs = '4242 node /x/node_modules/tsx/dist/cli.mjs scripts/desktopSelfTest.ts\n4243 sh -c node scripts/check-pass.mjs start';
    r = stop(false, { ...env, ALPHASCOPE_CAPTURE_PROCS: procs });
    const last = fs.readFileSync(path.join(work, 'hooks.log'), 'utf8').trim().split('\n').pop() ?? '';
    check('[훅③ 캡처] 캡처 · 화면 테스트가 도는 중 → 검사 안 돎 · 0 · 통과 · 본 코드 기록 그대로 · 기록 「캡처 중이라 건너뜀」', r.status === 0 && runs() === n && fs.readFileSync(record, 'utf8') === recBefore && /캡처 중이라 건너뜀/.test(last), `종료 ${r.status} · 검사 ${n}→${runs()} · ${last}`);
    r = stop(false);
    check('[훅③ 캡처] 캡처가 끝난 다음 차례 → 검사함', r.status === 2 && runs() === n + 1, `종료 ${r.status} · 검사 ${runs()}`);
  }
  // ── 실행 기록 50줄
  {
    const logFile = path.join(work, 'hooks.log');
    fs.writeFileSync(logFile, Array.from({ length: 70 }, (_, i) => `옛 줄 ${i}`).join('\n') + '\n');
    r = stop(false);
    const lines = fs.readFileSync(logFile, 'utf8').trim().split('\n');
    check(`[훅③ 기록] 한 번마다 한 줄(시작 → 끝 · 초 · 결과) · 최근 ${HOOK_LOG_LINES}줄만`, lines.length === HOOK_LOG_LINES && /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d → \d{4}-\d\d-\d\d \d\d:\d\d:\d\d · [\d.]+초 · stop · /.test(lines[lines.length - 1]) && lines[0] === '옛 줄 21', `${lines.length}줄 · 끝 ${lines[lines.length - 1]} · 첫 ${lines[0]}`);
  }
  // ── v2.95.8 실행 기록 자리: 시험 아닌 실행 = ~/Library/Caches/Alphascope/hooks.log(HOME 을 임시 폴더로 바꿔 경로만 봄 · 파일은 쓰지 않음)
  {
    const home = path.join(work, 'home');
    const oldHome = process.env.HOME;
    let real: string | null = null;
    try {
      process.env.HOME = home;
      real = hookLogPath(root, {});
    } finally {
      if (oldHome === undefined) delete process.env.HOME;
      else process.env.HOME = oldHome;
    }
    check('[훅③ 기록] 진짜 자리 = ~/Library/Caches/Alphascope/hooks.log(경로만 · 파일 안 만듦)', real === path.join(home, 'Library', 'Caches', 'Alphascope', 'hooks.log') && !fs.existsSync(home), String(real));
    check('[훅③ 기록] 시험 실행은 가짜 기록 옆(가짜 자리 없으면 null) — 진짜 기록을 쓰지 않음', hookLogPath(repo, env) === path.join(work, 'hooks.log') && hookLogPath(root, { ALPHASCOPE_HOOK_TEST: '1' }) === null, String(hookLogPath(repo, env)));
  }
  const nMissing = runs();
  r = stop(false, { ...env, ALPHASCOPE_STOP_REPO: path.join(work, '없는-폴더') });
  check('[B-훅③] git 을 읽지 못하는 자리(없는 폴더) → 막지 않음(0)', r.status === 0 && runs() === nMissing, `종료 ${r.status} · 검사 ${runs()}번`);
  check('[B-훅③] 시험 실행은 진짜 기록 자리를 쓰지 않음(가짜 자리 없으면 null)', recordPath(root, { ALPHASCOPE_HOOK_TEST: '1' }) === null && recordPath(root, { ALPHASCOPE_HOOK_TEST: '1', ALPHASCOPE_CHECK_PASS_FILE: realRecordPath(root) }) === null && recordPath(root, {}) === realRecordPath(root));
  {
    const ign = spawnSync('git', ['-C', root, 'check-ignore', '-q', realRecordPath(root)]);
    check('[B-훅③] 통과 기록 파일은 git 이 무시함(.gitignore)', ign.status === 0, `check-ignore 종료 ${ign.status}`);
  }
} finally {
  fs.rmSync(work, { recursive: true, force: true });
}
check('[B-훅] 가짜 저장소 · 임시 파일 남지 않음', !fs.existsSync(work));

// 관리 루트 설정(git 밖) — 본 저장소에서만 보인다
{
  const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root, encoding: 'utf8' }).trim();
  const settings = path.resolve(common, '../../../.claude/settings.json');
  const mine = path.resolve(path.dirname(common)) === path.resolve(root);
  if (!mine || !fs.existsSync(settings)) console.log(`SKIP  [B-훅] 관리 루트 설정이 보이지 않는 자리(scratch worktree) — 본 저장소에서 잰다`);
  else {
    type H = { matcher?: string; hooks?: { type: string; command: string; timeout?: number }[] };
    const cfg = JSON.parse(fs.readFileSync(settings, 'utf8')) as { permissions?: { deny?: string[]; allow?: string[] }; hooks?: { PreToolUse?: H[]; Stop?: H[] } };
    const deny = ['Read(**/.env)', 'Read(**/.env.*)', 'Read(**/.dev.vars)', 'Read(**/secrets/**)'];
    // v2.92.8 지침 점검 — 사용자 설정 두 파일 고치기 금지(`Write(…)` 꼴은 넣지 않음) · 푸시 · 배포는 허용(알림 2026-12-24-1 — Claude Code 가 함)
    const added = ['Edit(~/.claude/settings.json)', 'Edit(~/.cursor/hooks.json)'];
    const allow = ['Bash(git push)', 'Bash(git push:*)', 'Bash(./deploy.sh)', 'Bash(./deploy.sh:*)', 'Bash(npm run deploy)', 'Bash(npm run deploy:*)'];
    check('[B-훅①] permissions.deny — 비밀값 읽기 금지 4줄', deny.every((d) => cfg.permissions?.deny?.includes(d)), JSON.stringify(cfg.permissions ?? null));
    check('[B-훅①] permissions.deny 는 6줄 그대로(비밀값 4 + 사용자 설정 2 · Bash · Write 꼴 없음) · allow 는 푸시 · 배포 6줄뿐', cfg.permissions?.deny?.length === 6 && added.every((d) => cfg.permissions?.deny?.includes(d)) && !cfg.permissions.deny.some((d) => /^(?:Bash|Write)\(/.test(d)) && JSON.stringify([...(cfg.permissions.allow ?? [])].sort()) === JSON.stringify([...allow].sort()), JSON.stringify(cfg.permissions ?? null));
    const pre = cfg.hooks?.PreToolUse ?? [];
    check('[B-훅②] PreToolUse(Bash|Edit|Write|MultiEdit) 가 bashGuard.sh 하나를 부름(훅을 늘리지 않음)', pre.length === 1 && pre[0].matcher === 'Bash|Edit|Write|MultiEdit' && pre[0].hooks?.length === 1 && pre[0].hooks[0].command.includes('scripts/hooks/bashGuard.sh'), JSON.stringify(pre));
    const st = cfg.hooks?.Stop ?? [];
    check(`[B-훅③] Stop 훅이 stopCheck.ts 를 부름(제한 ${SETTINGS_TIMEOUT_SEC}초 = stopCheck.ts 와 같음)`, st.length === 1 && st[0].hooks?.length === 1 && st[0].hooks[0].command.includes('scripts/hooks/stopCheck.ts') && st[0].hooks[0].timeout === SETTINGS_TIMEOUT_SEC, JSON.stringify(st));
    check('[B-훅] 훅 종류 두 개(Bash 실행 전 · Stop)', Object.keys(cfg.hooks ?? {}).sort().join(',') === 'PreToolUse,Stop', Object.keys(cfg.hooks ?? {}).join(','));
  }
}
// 꼭 지킬 동작 4 — 코드의 읽기 명령 목록 = 관리 루트 `docs/rules/훅.md` 5절 표(본 저장소에서만 보인다)
{
  const doc = path.resolve(root, '../../docs/rules/훅.md');
  const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root, encoding: 'utf8' }).trim();
  if (path.resolve(path.dirname(common)) !== path.resolve(root) || !fs.existsSync(doc)) console.log('SKIP  [훅④ 표] 관리 루트 docs/rules/훅.md 가 보이지 않는 자리(scratch worktree) — 본 저장소에서 잰다');
  else {
    const text = fs.readFileSync(doc, 'utf8');
    const sec = text.slice(text.indexOf('## 5.'));
    const rows = new Map<string, string>();
    for (const line of sec.split('\n')) {
      const m = line.match(/^\| `([^`]+)` \| (.*) \|$/);
      if (!m) continue;
      const bad = [...m[2].matchAll(/`([^`]+)`/g)].map((x) => x[1]);
      rows.set(m[1], bad.sort().join(','));
    }
    const code = new Map<string, string>();
    for (const [k, v] of Object.entries(READ_CMDS)) code.set(k, [...v].sort().join(','));
    for (const [k, v] of Object.entries(GIT_READ)) code.set(`git ${k}`, [...v].sort().join(','));
    const same = rows.size === code.size && [...code].every(([k, v]) => rows.get(k) === v);
    check(`[훅④ 표] 코드 읽기 명령 목록(${code.size}) = 훅.md 5절 표(${rows.size}) · 막는 낱말까지`, same, `표 ${JSON.stringify([...rows])} · 코드 ${JSON.stringify([...code])}`);
    check('[훅④ 표] git 앞 옵션(GIT_OPTS)이 훅.md 5절에 적혀 있음', GIT_OPTS.every((o) => sec.includes(`\`${o}`)), GIT_OPTS.join(','));
  }
}
if (userHashBefore === null) console.log('SKIP  [B-훅] ~/.claude/settings.json 없음');
else check('[B-훅] ~/.claude/settings.json 해시 그대로(시험 앞뒤)', hashOf(userSettings) === userHashBefore);

console.log(`\n훅 시험 — 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
