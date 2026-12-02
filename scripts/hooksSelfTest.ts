/**
 * 훅 시험(`npm run hooks:test` · v2.83.0 출력 자르기 · v2.92.1 훅 넣기 — 관리 루트 `docs/rules/훅.md`). 브라우저 · DB 를 쓰지 않는다
 * (첫 import `requireCopyDb` 는 모든 `:test` 와 같은 안전 줄이라 그대로 둔다).
 * - Bash 실행 전 훅 `scripts/hooks/bashGuard.sh`: Claude Code 와 같은 모양의 입력(`{"tool_input":{"command":"…"}}`)으로
 *   ① 검사 출력 자르기 ② `rm` + 글자 `*` — 막을 명령은 종료 코드 2 · 막지 않을 명령은 0.
 * - Stop 훅 `scripts/hooks/stopCheck.ts`: 가짜 저장소 · 가짜 검사(`ALPHASCOPE_HOOK_TEST=1`)로 네 차례(통과 기록 같음 · 본 코드 통과 ·
 *   다시 일하는 중 같은 실패 · 그 밖 검사). 진짜 세션을 끝내는 시험은 하지 않는다. 가짜 저장소는 `reports/hooks-test/<pid>`(git 이 무시) · 끝나면 지운다.
 * - 관리 루트 `.claude/settings.json` 이 보이는 자리(본 저장소)에서는 금지 4줄 · 두 훅 연결을 본다(scratch worktree 는 건너뜀).
 * - `~/.claude/settings.json` 해시가 시험 앞뒤로 그대로인지 본다(읽기만).
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { realRecordPath, recordPath } from './lib/checkPass';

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
const run = (command: string) => spawnSync('bash', [HOOK], { input: JSON.stringify({ tool_name: 'Bash', tool_input: { command } }), encoding: 'utf8' });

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
  check(`[B-훅 자르기] 막음(종료 2 · 안내 글): ${c}`, r.status === 2 && r.stderr.includes('검사 출력은 자르지 않습니다'), `종료 ${r.status} · ${r.stderr}`);
}
for (const c of ALLOW) {
  const r = run(c);
  check(`[B-훅 자르기] 통과(종료 0): ${c}`, r.status === 0 && r.stderr === '', `종료 ${r.status} · ${r.stderr}`);
}
{
  const r = spawnSync('bash', [HOOK], { input: 'not json', encoding: 'utf8' });
  check('[B-훅 자르기] 읽지 못한 입력은 막지 않음(종료 0)', r.status === 0, `종료 ${r.status}`);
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

// ───────── Stop 훅 네 차례(가짜 저장소 · 가짜 검사) ─────────
const userSettings = path.join(os.homedir(), '.claude', 'settings.json');
const hashOf = (f: string) => (fs.existsSync(f) ? crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex') : null);
const userHashBefore = hashOf(userSettings);
const work = path.join(root, 'reports', 'hooks-test', String(process.pid));
try {
  fs.rmSync(work, { recursive: true, force: true });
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
  const env = { ...process.env, ALPHASCOPE_HOOK_TEST: '1', ALPHASCOPE_CHECK_PASS_FILE: record, ALPHASCOPE_STOP_REPO: repo, ALPHASCOPE_STOP_CHECK_CMD: JSON.stringify(fakeCheck) };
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
  r = stop(false, { ...env, ALPHASCOPE_STOP_REPO: path.join(work, '없는-폴더') });
  check('[B-훅③] git 을 읽지 못하는 자리(없는 폴더) → 막지 않음(0)', r.status === 0 && runs() === 3, `종료 ${r.status} · 검사 ${runs()}번`);
  check('[B-훅③] 시험 실행은 진짜 기록 자리를 쓰지 않음(가짜 자리 없으면 null)', recordPath(root, { ALPHASCOPE_HOOK_TEST: '1' }) === null && recordPath(root, { ALPHASCOPE_HOOK_TEST: '1', ALPHASCOPE_CHECK_PASS_FILE: realRecordPath(root) }) === null && recordPath(root, {}) === realRecordPath(root));
  {
    const ign = spawnSync('git', ['-C', root, 'check-ignore', '-q', realRecordPath(root)]);
    check('[B-훅③] 통과 기록 파일은 git 이 무시함(.gitignore)', ign.status === 0, `check-ignore 종료 ${ign.status}`);
  }
} finally {
  fs.rmSync(work, { recursive: true, force: true });
  const parent = path.dirname(work);
  if (fs.existsSync(parent) && fs.readdirSync(parent).length === 0) fs.rmdirSync(parent);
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
    const cfg = JSON.parse(fs.readFileSync(settings, 'utf8')) as { permissions?: { deny?: string[] }; hooks?: { PreToolUse?: H[]; Stop?: H[] } };
    const deny = ['Read(**/.env)', 'Read(**/.env.*)', 'Read(**/.dev.vars)', 'Read(**/secrets/**)'];
    check('[B-훅①] permissions.deny — 비밀값 읽기 금지 4줄', deny.every((d) => cfg.permissions?.deny?.includes(d)), JSON.stringify(cfg.permissions ?? null));
    const pre = cfg.hooks?.PreToolUse ?? [];
    check('[B-훅②] PreToolUse(Bash) 가 bashGuard.sh 하나를 부름(Bash 훅을 늘리지 않음)', pre.length === 1 && pre[0].matcher === 'Bash' && pre[0].hooks?.length === 1 && pre[0].hooks[0].command.includes('scripts/hooks/bashGuard.sh'), JSON.stringify(pre));
    const st = cfg.hooks?.Stop ?? [];
    check('[B-훅③] Stop 훅이 stopCheck.ts 를 부름(제한 900초)', st.length === 1 && st[0].hooks?.length === 1 && st[0].hooks[0].command.includes('scripts/hooks/stopCheck.ts') && st[0].hooks[0].timeout === 900, JSON.stringify(st));
    check('[B-훅] 훅 종류 두 개(Bash 실행 전 · Stop)', Object.keys(cfg.hooks ?? {}).sort().join(',') === 'PreToolUse,Stop', Object.keys(cfg.hooks ?? {}).join(','));
  }
}
if (userHashBefore === null) console.log('SKIP  [B-훅] ~/.claude/settings.json 없음');
else check('[B-훅] ~/.claude/settings.json 해시 그대로(시험 앞뒤)', hashOf(userSettings) === userHashBefore);

console.log(`\n훅 시험 — 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
