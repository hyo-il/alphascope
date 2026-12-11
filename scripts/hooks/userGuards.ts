/**
 * 훅 ② 의 ⓔ · ⓕ(v2.92.8 지침 점검 · 공통관리 알림 2026-12-11-2) — 사용자 것을 지키는 Bash 막기 두 가지. `bashGuard.sh` 가 부른다 · 시험 `hooks:test`.
 *
 * ⓔ `appKill` — `killall` · `pkill` 의 낱말에 `AgentOffice` · `Electron` · `agent-office`(대소문자 무시)가 들면 막음(`Work/CLAUDE.md` 0-5 — 사용자가 켜 둔 앱).
 *    번호로 끄는 `kill <pid>` 는 보지 않는다(자기가 띄운 프로세스 끄기 — 공통 6-2).
 * ⓕ `homeSettingsWrite` — `~/.claude/settings.json` · `~/.cursor/hooks.json` 에 쓰는 Bash(`Work/CLAUDE.md` 0-6): 보내기(`>` · `>>`) 받는 곳 · `tee` ·
 *    `cp` · `mv` · `install` · `ln` · `rsync` · `ditto` 받는 곳(`mv` 는 옮기는 쪽도) · `sed -i` · `perl -i` · `rm` · `unlink` · `truncate` · `touch` · `chmod` 의 파일 ·
 *    `-o` · `--output` · `dd of=`. 읽기(`cat` · `grep` · `jq` · `cp 그파일 다른곳`)는 통과. 파일 도구(Edit)는 금지 규칙 `Edit(~/…)` 이 막는다.
 *    못 막는 꼴: 스크립트(`node` · `python3` 파일) 안 쓰기 · 변수로 만든 경로 — 공식 문서 「보안 경계가 아님」.
 * 참고 구현: AgentOffice `scripts/hooks/no-rm-glob.cjs` `appKill` · `homeSettingsWrite`(읽기만 · 이 앱 낱말 나누기 `readOnlyBash.ts` 에 맞춤).
 */
import os from 'node:os';
import path from 'node:path';
import { dropHeredocs, split, words } from './readOnlyBash.ts';

const APP_NAME = /agentoffice|agent-office|electron/i;
const HOME_FILES = ['.claude/settings.json', '.cursor/hooks.json'];
const REDIRECT = /^(\d*|&)(>>?)\|?(.*)$/;

/** `sh -c '…'` · `bash -c "…"` 안 명령 — heredoc 본문(커밋 메시지 · 파일 내용)은 명령이 아니라 먼저 뺀다 */
const inner = (cmd: string) => [...dropHeredocs(cmd).matchAll(/-c\s+(['"])([\s\S]*?)\1/g)].map((m) => m[2]);

/** 단계의 명령 이름 자리(앞 환경 값 · `sudo` · `exec` · 여는 괄호를 건너뜀) */
function head(argv: string[]): number {
  return argv.findIndex((x) => !/^[A-Za-z_][A-Za-z0-9_]*=/.test(x) && !/^[({!]+$/.test(x) && x !== 'sudo' && x !== 'exec' && x !== 'command');
}
const base = (w: string) => w.replace(/^[({!]+/, '').replace(/^.*\//, '');

export function appKill(cmd: string): boolean {
  if (typeof cmd !== 'string' || !/\b(killall|pkill)\b/.test(cmd)) return false;
  if (inner(cmd).some(appKill)) return true;
  for (const stages of split(dropHeredocs(cmd))) {
    for (const st of stages) {
      const argv = words(st).map((x) => x.w);
      const at = head(argv);
      if (at < 0) continue;
      const name = base(argv[at]);
      if ((name === 'killall' || name === 'pkill') && argv.slice(at + 1).some((w) => APP_NAME.test(w))) return true;
    }
  }
  return false;
}

/** 낱말이 지키는 두 파일 중 하나인가(`~` · `$HOME` · `${HOME}` · 상대 경로는 cwd 기준) */
function isHomeFile(word: string | undefined, cwd: string, home: string): boolean {
  if (typeof word !== 'string' || !/(settings|hooks)\.json/.test(word)) return false;
  const p = word.replace(/^(~|\$HOME|\$\{HOME\})(?=\/|$)/, home);
  const abs = path.resolve(cwd, p);
  return HOME_FILES.some((f) => abs === path.join(home, f));
}

export function homeSettingsWrite(cmd: string, cwd = process.cwd(), home = os.homedir()): boolean {
  if (typeof cmd !== 'string' || !/(settings|hooks)\.json/.test(cmd)) return false;
  if (inner(cmd).some((c) => homeSettingsWrite(c, cwd, home))) return true;
  const hit = (w: string | undefined) => isHomeFile(w, cwd, home);
  for (const stages of split(dropHeredocs(cmd))) {
    for (const st of stages) {
      const ws = words(st);
      const argv: string[] = [];
      for (let i = 0; i < ws.length; i++) {
        const m = ws[i].q ? null : ws[i].w.match(REDIRECT);
        if (!m) {
          argv.push(ws[i].w);
          continue;
        }
        let to = m[3];
        if (!to && i + 1 < ws.length) to = ws[++i].w;
        if (hit(to)) return true; // 보내기 받는 곳
      }
      const at = head(argv);
      if (at < 0) continue;
      const name = base(argv[at]);
      const args = argv.slice(at + 1);
      const files = args.filter((a) => !a.startsWith('-'));
      if (name === 'tee' && files.some(hit)) return true;
      if (['cp', 'mv', 'install', 'ln', 'rsync', 'ditto'].includes(name)) {
        if (files.length >= 2 && hit(files[files.length - 1])) return true;
        if (args.some((a, i) => (a === '-t' || a === '--target-directory') && hit(args[i + 1]))) return true;
        if (name === 'mv' && files.some(hit)) return true; // 옮기면 그 자리에서 없어짐
      }
      if ((name === 'sed' || name === 'perl') && args.some((a) => /^-[a-zA-Z]*i/.test(a) || a.startsWith('--in-place')) && args.some(hit)) return true;
      if (['rm', 'unlink', 'truncate', 'touch', 'chmod', 'chflags', 'xattr'].includes(name) && args.some(hit)) return true;
      if (args.some((a, i) => ((a === '-o' || a === '--output') && hit(args[i + 1])) || (/^--output=/.test(a) && hit(a.replace(/^[^=]*=/, ''))) || (/^of=/.test(a) && hit(a.slice(3))))) return true;
    }
  }
  return false;
}
