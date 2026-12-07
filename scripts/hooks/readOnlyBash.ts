/**
 * Bash 명령 나누기 · 읽기 명령 판단 한 곳(v2.92.1 캡처 중 읽기만 · 공통 일하는 법 7-1 ② · 관리 루트 `docs/rules/훅.md` 「4. 캡처 · 측정 중 Bash」).
 * - `bashGuard.sh` 의 node 가 바로 `require` 한다(node 24 의 타입 지우기 — 그래서 import 없이 · 지울 수 있는 타입만 쓴다). 시험 · `captureProcs.ts` 도 같은 파일을 쓴다.
 * - 읽기 명령 목록(`READ_CMDS` · `GIT_READ` · `GIT_OPTS`)은 `docs/rules/훅.md` 표와 같아야 한다 — `hooks:test` 가 견준다.
 * - 판단은 따옴표 안 글을 글로 본다(`grep ">" f` 의 `>` 는 보내기가 아님) · heredoc 본문은 명령이 아니다.
 */

/** 읽기 명령 — 값 = 그 명령에서 있으면 읽기가 아닌 낱말(파일 쓰기 · 다른 명령 실행 · 지우기 꼴 · `--x=…` 꼴도) */
export const READ_CMDS: Record<string, string[]> = {
  ls: [],
  cat: [],
  head: [],
  tail: [],
  grep: [],
  rg: ['--pre'],
  wc: [],
  find: ['-delete', '-exec', '-execdir', '-ok', '-okdir', '-fprint', '-fprint0', '-fprintf', '-fls'],
  pgrep: [],
  ps: [],
  sleep: [],
  date: [],
  pwd: [],
  echo: [],
  stat: [],
  file: [],
  du: [],
  df: [],
  lsof: [],
};
/** git 은 이 하위 명령만 읽기 — 값 = 막는 낱말 */
export const GIT_READ: Record<string, string[]> = {
  status: [],
  log: ['--output'],
  diff: ['--output'],
  show: ['--output'],
  'rev-parse': [],
  'ls-files': [],
};
/** git 하위 명령 앞에 둘 수 있는 옵션(그 밖 — `-c` 설정 바꾸기 등 — 은 읽기가 아님) */
export const GIT_OPTS = ['-C', '--no-pager'];

/** 따옴표 안의 글은 나누지 않는다(작은 · 큰따옴표) — 조각(; && || 줄바꿈) → 파이프 단계(| · |&) */
export function split(s: string): string[][] {
  const segs: string[][] = [['']];
  let q: string | null = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    const seg = segs[segs.length - 1];
    if (q) {
      if (c === q) q = null;
      seg[seg.length - 1] += c;
      continue;
    }
    if (c === "'" || c === '"') {
      q = c;
      seg[seg.length - 1] += c;
      continue;
    }
    if (c === '\\' && i + 1 < s.length) {
      seg[seg.length - 1] += c + s[++i];
      continue;
    }
    const two = s.slice(i, i + 2);
    if (two === '&&' || two === '||') {
      segs.push(['']);
      i++;
      continue;
    }
    if (c === ';' || c === '\n') {
      segs.push(['']);
      continue;
    }
    if (c === '|') {
      if (s[i + 1] === '&') i++;
      seg.push('');
      continue;
    }
    seg[seg.length - 1] += c;
  }
  return segs;
}

/** heredoc 본문(커밋 메시지 · 파일 내용)은 명령이 아니다 — `<<[-]["]끝["]` 다음 줄부터 「끝」 한 줄까지 뺀다 */
export function dropHeredocs(s: string): string {
  const out: string[] = [];
  let end: string | null = null;
  for (const line of s.split('\n')) {
    if (end !== null) {
      if (line.replace(/^\t+/, '') === end) end = null;
      continue;
    }
    out.push(line);
    const m = line.match(/<<-?\s*(["']?)([A-Za-z_][A-Za-z0-9_]*)\1/);
    if (m) end = m[2];
  }
  return out.join('\n');
}

/** 따옴표 안 글을 빈 따옴표로 */
export function unquoted(c: string): string {
  return c.replace(/'[^']*'/g, "''").replace(/"(?:\\.|[^"\\])*"/g, '""');
}

/** 단계를 낱말로(따옴표는 벗기고 · `q` = 따옴표가 있던 낱말) */
export function words(s: string): { w: string; q: boolean }[] {
  const out: { w: string; q: boolean }[] = [];
  let cur = '';
  let has = false;
  let quoted = false;
  let q: string | null = null;
  const push = () => {
    if (has) out.push({ w: cur, q: quoted });
    cur = '';
    has = false;
    quoted = false;
  };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === q) q = null;
      else if (q === '"' && c === '\\' && i + 1 < s.length) cur += s[++i];
      else cur += c;
      continue;
    }
    if (c === "'" || c === '"') {
      q = c;
      has = true;
      quoted = true;
      continue;
    }
    if (c === '\\' && i + 1 < s.length) {
      cur += s[++i];
      has = true;
      quoted = true;
      continue;
    }
    if (/\s/.test(c)) {
      push();
      continue;
    }
    cur += c;
    has = true;
  }
  push();
  return out;
}

const REDIRECT = /^(\d*|&)(>>?|<<?<?)\|?(.*)$/;

/** 보내기를 뺀 명령 낱말 · 파일로 보내기가 있는지(`/dev/null` · `>&2` · `2>&1` 은 아님) */
export function command(stage: string): { argv: string[]; writes: boolean } {
  const ws = words(stage);
  const argv: string[] = [];
  let writes = false;
  for (let i = 0; i < ws.length; i++) {
    const m = ws[i].q ? null : ws[i].w.match(REDIRECT);
    if (!m) {
      argv.push(ws[i].w);
      continue;
    }
    let to = m[3];
    if (!to && i + 1 < ws.length) to = ws[++i].w;
    if (m[2].startsWith('>') && !to.startsWith('&') && to !== '/dev/null') writes = true;
  }
  return { argv, writes };
}

/** 낱말 하나가 쓰기 · 실행 꼴(막는 낱말 그대로이거나 `막는낱말=…`)인가 */
const hits = (args: string[], bad: string[]) => args.some((w) => bad.some((b) => w === b || w.startsWith(b + '=')));

/** 단계 하나가 읽기 명령인가(파일로 보내기 없음 · 목록 안 · 막는 낱말 없음) */
export function readStage(stage: string): boolean {
  const { argv, writes } = command(stage);
  if (writes) return false;
  if (!argv.length) return true;
  const [cmd, ...rest] = argv;
  if (cmd === 'git') {
    let i = 0;
    while (i < rest.length && GIT_OPTS.includes(rest[i])) i += rest[i] === '-C' ? 2 : 1;
    const sub = rest[i];
    if (sub === undefined || !Object.hasOwn(GIT_READ, sub)) return false;
    return !hits(rest.slice(i + 1), GIT_READ[sub]);
  }
  if (!Object.hasOwn(READ_CMDS, cmd)) return false;
  return !hits(rest, READ_CMDS[cmd]);
}

/**
 * 읽기가 아닌 단계들(원문 · 따옴표 그대로). 모두 읽기면 [] · 명령 바꿔 넣기(`$(…)` · 백틱 · `<(…)` · `>(…)`) ·
 * 홀로 쓴 `&`(뒤에서 돌리기)가 있으면 null(안에서 무엇이든 돌 수 있어 캡처 명령 · kill 로도 보지 않음).
 */
export function nonReadStages(cmd: string): string[] | null {
  if (typeof cmd !== 'string' || !cmd.trim()) return [];
  const body = dropHeredocs(cmd);
  // 큰따옴표 안에서도 도는 바꿔 넣기는 막음(작은따옴표 안 글은 글자 그대로라 뺌)
  if (/\$\(|`|[<>]\(/.test(body.replace(/'[^']*'/g, "''"))) return null;
  const out: string[] = [];
  for (const stages of split(body)) {
    for (const st of stages) {
      if (/(^|[^>&])&(?![>&])/.test(unquoted(st))) return null;
      if (!readStage(st)) out.push(st.trim());
    }
  }
  return out;
}
