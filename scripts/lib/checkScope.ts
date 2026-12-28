/**
 * 기계 검사 범위 한 곳 — `scripts/machineCheck.ts`(`check:quick` · `check:all`)와 `machinecheck:test` 가 함께 쓴다.
 *
 * 1. **브라우저 시험 가르기**(`splitTests`): 시험 파일이 Playwright(`playwright` · `@playwright/test` · `playwright-core`)를 import 하거나,
 *    import 하는 저장소 안 파일(`scripts/lib/` 등 — 몇 단계 건너도)이 그러면 「브라우저 시험」. 목록을 손으로 적지 않는다(새 시험이 저절로 들어간다).
 * 2. **묶음 짜기**(`planBatches`): 이름 순으로 차례대로 담아 묶음마다 `limit` 초 안 · `LONG_SEC`(5분)을 넘는 시험은 혼자 묶음 · 시간 기록이 없는 시험은 부르는 쪽이 `estimateSec` 기본 예상 시간을 준다.
 *    묶음 차례는 늘 이름 순이다(혼자 묶음도 제자리) — `--plan` 이 짠 묶음은 그날 `plan.json` 에 얼려 두고 `--batch <n>` 이 그것을 그대로 부른다
 *    (묶음을 돌리면 시간 기록이 바뀌어도 n 번 묶음은 같다). Bash 한 번에 묶음 하나(`CLAUDE.md` 2-4).
 * 3. **바뀐 부품을 쓰는 화면 시험 고르기**(`selectChanged`): 바뀐 파일 → 그 파일을 (정적 · 동적) import 하는 `src` 파일을 거꾸로 따라 올라가
 *    `src/components/<폴더>` 에 닿으면, `src/App.tsx` 의 `case '<page>'` 가 그리는 부품이 import 된 폴더로 page id 를 정하고,
 *    시험 파일 안에 그 화면 주소 해시 `#/<page>` 나 바뀐 파일 이름(컴포넌트 이름)이 있는 브라우저 시험을 고른다(까닭 줄 = 따라간 길).
 *    - 공용 부품(`ui/` 등)도 같다 — 그 부품을 쓰는 화면의 시험만 고른다. 고른 것이 브라우저 시험의 2/3 를 넘으면 「전체에 가까움」 한 줄.
 *    - **전부**(`FULL_RULES`): 앱 틀(어느 화면에도 닿지 않는 화면 파일 · `App.tsx` · 전역 CSS) · 매매 · 서버 공통 · 빌드 설정을 건드렸을 때
 *      「전부」 안내(`CLAUDE.md` 2-4 ② — 「배포 전」 은 지시서 머리가 정한다).
 *    - `ALWAYS`(`desktop:test` — 1280 그대로)는 늘 넣는다 · 화면 파일이 하나라도 바뀌면 `SCREEN_TEST`(`screenalign:test` — 1px 정렬)도 넣는다.
 */
import fs from 'node:fs';
import path from 'node:path';

// ───────── 1. 브라우저 시험 가르기 ─────────
const BROWSER_MODULES = /^(playwright|playwright-core|@playwright\/test)(\/|$)/;
// 정적 import · export … from · 맨 import 는 줄 맨 앞만(글 안에 적은 import 글자를 세지 않는다) · 동적 import() · require() 는 어디서나
const IMPORT_RE = /^\s*(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|^\s*import\s+['"]([^'"]+)['"]|require\(\s*['"]([^'"]+)['"]\s*\)/gm;
const EXTS = ['', '.ts', '.tsx', '.mts', '.js', '.mjs', '/index.ts', '/index.tsx'];

/** 파일 글에서 import 하는 이름 전부 */
function importsOf(text: string): string[] {
  return [...text.matchAll(IMPORT_RE)].map((m) => m[1] ?? m[2] ?? m[3] ?? m[4]).filter((s): s is string => !!s);
}
/** 저장소 안 상대 · `@/` 경로를 실제 파일로(없으면 null) */
function resolveLocal(root: string, from: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith('.')) base = path.resolve(path.dirname(from), spec);
  else if (spec.startsWith('@/')) base = path.join(root, 'src', spec.slice(2));
  else return null;
  // `.js` 로 적은 TS 파일(ESM 모양)도 찾는다
  const bases = /\.(m?js)$/.test(base) ? [base, base.replace(/\.m?js$/, '')] : [base];
  for (const b of bases) for (const e of EXTS) {
    const p = b + e;
    if (fs.existsSync(p) && fs.statSync(p).isFile()) return p;
  }
  return null;
}

/** 이 파일(또는 이 파일이 import 하는 저장소 안 파일)이 Playwright 를 쓰는가 */
export function usesBrowser(root: string, file: string, read: (f: string) => string = (f) => fs.readFileSync(f, 'utf8'), seen = new Set<string>()): boolean {
  if (seen.has(file)) return false;
  seen.add(file);
  // `import type` · `export type … from` 은 실행 때 사라진다 — 브라우저를 띄우지 않음(v2.93.3 `settle.ts` 의 Page 타입)
  for (const spec of importsOf(read(file).replace(/^\s*(?:import|export)\s+type\s[^'"]*?from\s*['"][^'"]+['"];?/gm, ''))) {
    if (BROWSER_MODULES.test(spec)) return true;
    const local = resolveLocal(root, file, spec);
    if (local && !local.includes(`${path.sep}node_modules${path.sep}`) && usesBrowser(root, local, read, seen)) return true;
  }
  return false;
}

/** `package.json` 의 `:test` 이름 → 시험 파일(절대 경로 · `tsx <파일>` 모양) */
export function testFiles(root: string): Record<string, string> {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
  const out: Record<string, string> = {};
  for (const [name, cmd] of Object.entries(pkg.scripts)) {
    if (!name.endsWith(':test')) continue;
    const m = cmd.match(/(?:^|\s)(scripts\/\S+\.(?:ts|mts|js|mjs))/);
    if (m) out[name] = path.join(root, m[1]);
  }
  return out;
}

export interface Split { browser: string[]; plain: string[]; files: Record<string, string> }
/** `:test` 전부를 브라우저 / 아님으로(이름 순) — 파일을 못 찾은 시험은 브라우저 아님(빌드 도구 명령 등) */
export function splitTests(root: string, names: string[]): Split {
  const files = testFiles(root);
  const browser: string[] = [];
  const plain: string[] = [];
  for (const n of [...names].sort()) {
    const f = files[n];
    (f && fs.existsSync(f) && usesBrowser(root, f) ? browser : plain).push(n);
  }
  return { browser, plain, files };
}

// ───────── 2. 묶음 짜기 ─────────
/** 혼자 묶음으로 낼 시험 — 지난 시간이 이 초를 넘으면 */
export const LONG_SEC = 300;
/**
 * 시간 기록이 없는 시험의 기본 예상 시간(초) — 새 worktree 의 첫 실행에서 `--plan` 이 시험마다 혼자 묶음으로 잘게 쪼개지 않게.
 * 브라우저 시험은 300(v2.84.0 — 120 으로 잡으면 기록 없는 브라우저 시험 셋이 한 묶음에 들어가 Bash 한 번이 10분을 넘었다 · 「배포 검사」 보고).
 */
export const DEFAULT_BROWSER_SEC = 300;
export const DEFAULT_PLAIN_SEC = 10;
/** 시험 하나의 예상 시간 — 기록이 있으면 그 값, 없으면 기본 예상 시간(브라우저 `DEFAULT_BROWSER_SEC` · 아님 `DEFAULT_PLAIN_SEC`) */
export function estimateSec(recorded: number | undefined, browser: boolean): { seconds: number; guessed: boolean } {
  if (recorded !== undefined) return { seconds: recorded, guessed: false };
  return { seconds: browser ? DEFAULT_BROWSER_SEC : DEFAULT_PLAIN_SEC, guessed: true };
}

export interface Batch { tests: string[]; seconds: number; known: boolean; head: boolean; alone: boolean }

/**
 * 시험을 묶음으로(받은 차례 그대로 — 부르는 쪽이 이름 순으로 준다). `head` 초(타입 · 린트 · 빌드)가 있으면 첫 묶음에 함께 돈다.
 * 시간 기록이 없는 시험 · `LONG_SEC` 를 넘는 시험은 혼자 묶음 — 그 자리에서 열려 있던 묶음을 닫고 혼자 묶음을 넣는다(차례가 바뀌지 않게).
 */
export function planBatches(tests: string[], secOf: (n: string) => number | undefined, limitSec: number, head: number | undefined | null): Batch[] {
  const batches: Batch[] = [];
  let cur: Batch | null = head !== null ? { tests: [], seconds: head ?? 0, known: head !== undefined, head: true, alone: false } : null;
  const close = () => {
    if (cur && (cur.tests.length || cur.head)) batches.push(cur);
    cur = null;
  };
  for (const t of tests) {
    const s = secOf(t);
    if (s === undefined || s > LONG_SEC) {
      // 머리(타입 · 린트 · 빌드)만 있는 첫 묶음은 혼자 시험을 기다리지 않고 그대로 닫는다
      close();
      batches.push({ tests: [t], seconds: s ?? 0, known: s !== undefined, head: false, alone: true });
      continue;
    }
    if (cur && cur.known && cur.seconds + s <= limitSec) {
      cur.tests.push(t);
      cur.seconds += s;
      continue;
    }
    close();
    cur = { tests: [t], seconds: s, known: true, head: false, alone: false };
  }
  close();
  return batches;
}

// ───────── 2-1. 함께 돌리기(v2.93.3) ─────────
/**
 * 함께 도는 수 기본 — 브라우저 시험 3 · 브라우저 없는 시험 4(두 줄이 같이 돈다 · 합이 맥 코어 수를 넘으면 줄인다 — `jobsFor`).
 * 자리마다 포트가 다르다(`lib/testServerEnv` `testPort` · `TEST_SLOT`) · 사본 DB 는 시험마다 다른 파일.
 */
export const DEFAULT_JOBS = { browser: 3, plain: 4 } as const;
export interface Jobs { browser: number; plain: number }
/** 함께 도는 수 — 바라는 수(`--jobs`)를 코어 수 안으로(브라우저 없는 줄부터 줄임 · 둘 다 1 이상) */
export function jobsFor(want: Jobs, cores: number): Jobs {
  let { browser, plain } = { browser: Math.max(1, Math.floor(want.browser)), plain: Math.max(1, Math.floor(want.plain)) };
  const cap = Math.max(2, Math.floor(cores));
  while (browser + plain > cap && plain > 1) plain--;
  while (browser + plain > cap && browser > 1) browser--;
  return { browser, plain };
}
/**
 * 함께 돌리면 섞여서 흔들리는 시험 — 다른 시험이 모두 끝난 뒤 혼자 돈다(까닭을 한 줄씩 · 보고 「뺀 시험」 표).
 * 비어 있으면 모두 함께 돈다.
 */
export const ALONE: Record<string, string> = {};
/** 시험 여럿을 자리 n 개에 긴 것부터 나눠 담았을 때 끝나는 시간(초) — 묶음 짜기 · 예상 시간 */
export function makespan(secs: number[], slots: number): number {
  const lanes = new Array<number>(Math.max(1, slots)).fill(0);
  for (const s of [...secs].sort((a, b) => b - a)) {
    let i = 0;
    for (let k = 1; k < lanes.length; k++) if (lanes[k] < lanes[i]) i = k;
    lanes[i] += s;
  }
  return Math.max(0, ...lanes);
}
/** 묶음 하나의 예상 벽시계 시간 — 머리(타입 · 린트 · 빌드 — 함께 돌아 가장 긴 것) + 브라우저 줄 · 아닌 줄 중 늦은 것 + 혼자 시험 합 */
export function parallelSeconds(tests: string[], secOf: (n: string) => number, isBrowser: (n: string) => boolean, jobs: Jobs, headSec = 0): number {
  const alone = tests.filter((t) => ALONE[t]);
  const pool = tests.filter((t) => !ALONE[t]);
  const b = makespan(pool.filter(isBrowser).map(secOf), jobs.browser);
  const p = makespan(pool.filter((t) => !isBrowser(t)).map(secOf), jobs.plain);
  return headSec + Math.max(b, p) + alone.reduce((a, t) => a + secOf(t), 0);
}
/**
 * 함께 돌릴 때의 묶음 — 이름 순으로 담아 묶음마다 예상 벽시계(`parallelSeconds`)가 `limit` 초 안.
 * 시험 하나가 이미 `limit` 을 넘으면 혼자 묶음. `head` = 머리 단계 초(첫 묶음 · 함께 돌아 가장 긴 것) · 시간은 부르는 쪽이 `estimateSec` 로 준다.
 */
export function planParallel(tests: string[], secOf: (n: string) => number, isBrowser: (n: string) => boolean, jobs: Jobs, limitSec: number, head: number | null): Batch[] {
  const batches: Batch[] = [];
  let cur: Batch | null = head !== null ? { tests: [], seconds: head, known: true, head: true, alone: false } : null;
  const wall = (b: Batch, extra: string[]) => parallelSeconds([...b.tests, ...extra], secOf, isBrowser, jobs, b.head ? (head ?? 0) : 0);
  const close = () => {
    if (cur && (cur.tests.length || cur.head)) batches.push(cur);
    cur = null;
  };
  for (const t of tests) {
    if (secOf(t) > limitSec) {
      close();
      batches.push({ tests: [t], seconds: secOf(t), known: true, head: false, alone: true });
      continue;
    }
    if (cur && wall(cur, [t]) <= limitSec) {
      cur.tests.push(t);
      cur.seconds = wall(cur, []);
      continue;
    }
    close();
    cur = { tests: [t], seconds: secOf(t), known: true, head: false, alone: false };
  }
  close();
  return batches;
}

// ───────── 3. 그 영역 브라우저 시험 고르기 ─────────
/**
 * 「전부」 를 돌릴 파일 — 앱 틀(모든 화면을 감싸는 파일) · 빌드 · 의존성 설정 · 검사 도구(v2.93.3 · 사용자 결정 2 — 서버 · 토스 · 매매 · 데이터 파일은
 * 그 파일까지 의존이 닿는 시험만 · `selectChanged` 아래). 공용 부품(`ui/` 등)은 여기 없다(쓰는 화면만).
 */
const FULL_RULES: { re: RegExp; why: string }[] = [
  { re: /^src\/(index\.css|fonts\.css|App\.tsx|main\.tsx)$/, why: '앱 틀 · 전역 스타일' },
  // package.json 은 `scripts` 밖이 바뀐 때만(새 시험 한 줄은 전부가 아니다 — `packageJsonScriptsOnly`)
  { re: /^(package\.json|package-lock\.json|vite\.config\.ts|tsconfig[^/]*\.json)$/, why: '빌드 · 의존성 설정' },
  { re: /^scripts\/(machineCheck\.ts|lib\/(checkScope|checkPass|requireCopyDb|testServerEnv|fakeToss|fixedClock|stepTimes|browserStepGuard|chromeLaunch|retryHang|settle)\.ts)$/, why: '검사 도구(고르기 · 사본 DB · 시험 서버 · 가짜 토스 · 시험 시계 · 단계 감시 · 기다림)' },
];
/** `--changed` 가 늘 넣는 시험 — 1280 그대로(차수마다) */
export const ALWAYS = ['desktop:test'];
/** 화면을 바꾼 차수(화면 부품 · 스타일 파일)마다 넣는 시험 — 1px 정렬(한 줄 세로 가운데 · 단추 안 글 가운데 · 칸 가장자리 · v2.95.9 사용자 결정) */
export const SCREEN_TEST = 'screenalign:test';
const SCREEN_FILE = /^src\/(components\/.+\.tsx?|.+\.(tsx|css))$/;
/** 고른 것이 브라우저 시험의 이만큼을 넘으면 「전체에 가까움」 */
const NEAR_FULL = 2 / 3;

/** 두 package.json 글이 `scripts` 밖에서는 같은가(새 시험 이름만 더한 차수 — 전부가 아님) */
export function packageJsonScriptsOnly(before: string, after: string): boolean {
  try {
    const strip = (t: string) => {
      const o = JSON.parse(t) as Record<string, unknown>;
      delete o.scripts;
      return JSON.stringify(o);
    };
    return strip(before) === strip(after);
  } catch {
    return false;
  }
}

export interface ChangedPick { test: string; why: string }
export interface ChangedResult { full: { file: string; why: string }[]; picks: ChangedPick[]; notes: string[]; nearFull: boolean }

interface SrcGraph { importers: Map<string, Set<string>>; folderPages: Map<string, string[]> }

function walk(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(e.name)) out.push(p);
  }
  return out;
}

/** `src` import 거꾸로 표 + `App.tsx` 의 `case` → 부품 폴더 → page id */
function buildSrcGraph(root: string): SrcGraph {
  const importers = new Map<string, Set<string>>();
  for (const f of walk(path.join(root, 'src'))) {
    for (const spec of importsOf(fs.readFileSync(f, 'utf8'))) {
      const to = resolveLocal(root, f, spec);
      if (!to) continue;
      const rel = path.relative(root, to);
      if (!importers.has(rel)) importers.set(rel, new Set());
      importers.get(rel)!.add(path.relative(root, f));
    }
  }
  const app = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
  const compFolder = new Map<string, string>();
  for (const m of app.matchAll(/import\s+(?:(\w+)|\{[^}]*\})[^'"]*from\s+['"]\.\/components\/([^/'"]+)\/[^'"]+['"]/g)) if (m[1]) compFolder.set(m[1], m[2]);
  const folderPages = new Map<string, string[]>();
  const add = (folder: string, page: string) => {
    const list = folderPages.get(folder) ?? [];
    if (!list.includes(page)) list.push(page);
    folderPages.set(folder, list);
  };
  // switch 의 case 하나씩 — 다음 case 까지 처음 그리는 부품
  const parts = app.split(/\n\s*case '/).slice(1);
  for (const part of parts) {
    const id = part.slice(0, part.indexOf("'"));
    const comp = part.match(/<([A-Z]\w+)/)?.[1];
    const folder = comp ? compFolder.get(comp) : undefined;
    if (folder && !/^(ui|layout|common)$/.test(folder)) add(folder, id);
  }
  // 차트는 `case 'chart'` 가 아무것도 그리지 않는다(늘 마운트) — chart 폴더 = chart 화면
  add('chart', 'chart');
  return { importers, folderPages };
}

/**
 * 이 src 파일이 닿는 화면(page id) → 따라간 길(바뀐 파일부터 그 화면 폴더의 첫 파일까지) — import 를 거꾸로 너비 우선으로(가장 짧은 길).
 * 자기 폴더가 화면 폴더면 그 자리에서 닿는다.
 */
function reachOf(graph: SrcGraph, file: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const prev = new Map<string, string | null>([[file, null]]);
  const queue = [file];
  while (queue.length) {
    const f = queue.shift()!;
    const m = f.match(/^src\/components\/([^/]+)\//);
    if (m) {
      for (const p of graph.folderPages.get(m[1]) ?? []) {
        if (out.has(p)) continue;
        const chain: string[] = [];
        for (let x: string | null = f; x; x = prev.get(x) ?? null) chain.unshift(x);
        out.set(p, chain);
      }
    }
    for (const by of [...(graph.importers.get(f) ?? [])].sort()) {
      if (prev.has(by)) continue;
      prev.set(by, f);
      queue.push(by);
    }
  }
  return new Map([...out.entries()].sort(([a], [b]) => a.localeCompare(b)));
}
function hashRe(page: string) {
  return new RegExp(`#/${page.replace(/[-]/g, '\\-')}(?![\\w-])`);
}

/**
 * 바뀐 파일(저장소 기준 상대 경로) → 「전부」 까닭 또는 고른 브라우저 시험.
 * `browserTests` = 브라우저 시험 이름 → 파일(절대 경로).
 */
export function selectChanged(root: string, changed: string[], browserTests: Record<string, string>, graph: SrcGraph = buildSrcGraph(root)): ChangedResult {
  const full: { file: string; why: string }[] = [];
  const notes: string[] = [];
  const reasons = new Map<string, string[]>();
  const pick = (t: string, why: string) => {
    const list = reasons.get(t) ?? [];
    if (!list.includes(why)) list.push(why);
    reasons.set(t, list);
  };
  const texts = Object.fromEntries(Object.entries(browserTests).map(([n, f]) => [n, fs.readFileSync(f, 'utf8')]));
  const memo = new Map<string, DepNode>();
  const testRel = Object.fromEntries(Object.entries(browserTests).map(([n, f]) => [path.relative(root, f), n]));

  for (const file of changed) {
    const rule = FULL_RULES.find((r) => r.re.test(file));
    if (rule) {
      full.push({ file, why: rule.why });
      continue;
    }
    // 브라우저 시험 파일 자체 · 그 시험이 쓰는 scripts 파일
    if (file.startsWith('scripts/')) {
      if (testRel[file]) pick(testRel[file], `바뀐 시험 파일 \`${file}\` → ${testRel[file]}`);
      const abs = path.join(root, file);
      for (const [n, f] of Object.entries(browserTests)) {
        if (f === abs) continue;
        const deps = new Set<string>();
        usesBrowserDeps(root, f, deps);
        if (deps.has(abs)) pick(n, `바뀐 \`${file}\` → 시험이 import → ${n}`);
      }
      continue;
    }
    const base = path.basename(file).replace(/\.[^.]+$/, '');
    const nameRe = base.length >= 4 ? new RegExp(`\\b${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`) : null;
    const reach = file.startsWith('src/') ? reachOf(graph, file) : file.startsWith('python/') ? new Map([['chart', [file]]]) : new Map<string, string[]>();
    if (file.startsWith('src/components/') && reach.size === 0) {
      full.push({ file, why: '어느 화면에도 닿지 않는 화면 파일(앱 틀로 봄)' });
      continue;
    }
    const short = (f: string) => `\`${f.replace(/^src\/components\//, '').replace(/^src\//, '')}\``;
    if (SCREEN_FILE.test(file) && browserTests[SCREEN_TEST]) pick(SCREEN_TEST, `바뀐 ${short(file)} → 화면을 바꾼 차수(1px 정렬) → ${SCREEN_TEST}`);
    for (const [n, text] of Object.entries(texts)) {
      for (const [p, chain] of reach) {
        if (hashRe(p).test(text)) pick(n, `바뀐 ${chain.map(short).join(' → ')} → \`#/${p}\` → ${n}`);
      }
      if (nameRe?.test(text)) pick(n, `바뀐 ${short(file)} → 시험 글에 이름 ${base} → ${n}`);
    }
    // 서버 · 지표 엔진 · DB 표 등 화면 밖 파일 — 그 파일까지 의존(import · 글 경로 — 서버를 띄우는 시험은 `server/index.ts`)이 닿는 브라우저 시험(v2.93.3)
    let byDeps = 0;
    if (!file.startsWith('src/')) {
      for (const [n, f] of Object.entries(browserTests)) {
        const chain = depsOf(root, path.relative(root, f), memo).files.get(file);
        if (chain) {
          byDeps++;
          pick(n, `바뀐 \`${file}\` ← ${chain.slice(0, -1).reverse().map((x) => `\`${x}\``).join(' → ')}(import · 글 경로) → ${n}`);
        }
      }
    }
    if (file.startsWith('server/')) notes.push(`${file}: 서버 파일 — 브라우저 없는 시험은 check:quick 이 고름 · 브라우저 시험은 서버를 띄우거나 이름이 적힌 것만(${byDeps}개 닿음)`);
    else if (!reach.size && !file.startsWith('src/') && !byDeps) notes.push(`${file}: 앱 화면과 이어지지 않음`);
  }
  const picks = [...reasons.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([test, why]) => ({ test, why: why[0] + (why.length > 1 ? ` (외 ${why.length - 1}길)` : '') }));
  const nearFull = Object.keys(browserTests).length > 0 && picks.length > Object.keys(browserTests).length * NEAR_FULL;
  return { full, picks, notes, nearFull };
}

/** 이 시험 파일이 import 하는 저장소 안 파일 전부(몇 단계 건너도) */
function usesBrowserDeps(root: string, file: string, out: Set<string>) {
  for (const spec of importsOf(fs.readFileSync(file, 'utf8'))) {
    const local = resolveLocal(root, file, spec);
    if (!local || out.has(local) || local.includes(`${path.sep}node_modules${path.sep}`)) continue;
    out.add(local);
    usesBrowserDeps(root, local, out);
  }
}

// ───────── 4. 빠른 검사 고르기(v2.93.3 · 사용자 결정 2026-12-15) ─────────
/**
 * `check:quick` 은 **늘 도는 것**(머리 — 타입 · 린트 · 빌드 + 아래 `QUICK_ALWAYS`)과 **바뀐 파일이 닿는 브라우저 없는 시험**만 돈다.
 * - 닿음 = 시험 파일에서 거꾸로가 아니라 앞으로 따라간 의존(`depsOf`): import(정적 · 동적) + 글로 적은 저장소 경로(`'server/index.ts'` · `'db/schema.sql'` ·
 *   `'scripts/fixtures/x.json'` 같은 — 서버를 띄우는 시험은 `server/index.ts` 를 글로 적어 실행한다) — 따라간 파일 안의 글 경로도 다시 따라간다.
 * - 소스 폴더를 훑는 시험(`SCAN_DIRS`)은 그 폴더 아래 파일이 바뀌면 · 고정 범위만 보는 시험(`SCAN_FIXED`)은 의존만.
 *   훑는 시험(readdirSync · walk · chasuDiff)이 셋 중 어디에도 없으면 `machinecheck:test` 가 실패한다(새 시험이 저절로 빠지지 않게).
 * - 「전부」(`QUICK_FULL_RULES`)는 앱 틀 · 빌드 설정 · 검사 도구를 바꿨을 때만. 서버 · 토스 · 매매 · 데이터 파일은 그 영역(의존이 닿는) 시험만.
 */
const QUICK_ALWAYS: Record<string, string> = {
  'machinecheck:test': '검사 도구 자체(고르기 · 함께 돌리기 · 통과 기록)',
  'hooks:test': '훅(막는 명령 · Stop 검사)',
  'tidy:test': '코드 정리(서버 · 화면 · 스크립트 export · 소스 전체)',
  'testguard:test': 'DB 안전장치 · 가짜 토스(진짜 토스 요청 0)',
  'imagesize:test': '그림 크기 · 출처 · 홈 화면 아이콘(src · public 의 그림 파일)',
};
/** 소스 폴더를 훑는 시험 — 그 폴더(앞 글자) 아래 파일이 바뀌면 고른다 */
const SCAN_DIRS: Record<string, { dirs: string[]; why: string }> = {
  'zerotone:test': { dirs: ['src/'], why: '화면 소스 전체(보합 색)' },
  'parts13:test': { dirs: ['src/components/'], why: '화면 부품 전체(공통 13절 뺀 곳 목록)' },
  'tooltip:test': { dirs: ['src/'], why: '화면 소스 전체(툴팁 규칙)' },
  'buttonsize:test': { dirs: ['src/'], why: '화면 소스 전체(옛 단추 높이 이름 0)' },
  'fieldreveal:test': { dirs: ['src/components/'], why: '화면 부품 전체(빨간 표시 규칙)' },
  'removal:test': { dirs: ['src/', 'server/', 'scripts/', 'python/', 'deploy/'], why: '지운 화면 낱말이 다시 생기지 않음(소스 전체)' },
  'deploy:test': { dirs: ['deploy/', 'tossToken/'], why: '배포 영역(pm2 「모두」 명령 글은 src · server · scripts 도 훑지만 배포 영역 시험 — 사용자 결정 2)' },
  'tossguard:test': { dirs: ['server/', 'tossToken/', 'src/services/', 'python/'], why: '토스 발급 주소 글자(화면 부품 밖 — 사용자 결정 2)' },
};
/** 훑지만 고정 범위(지난 차수 커밋 · 임시 폴더)만 보는 시험 — 의존으로만 고른다 */
const SCAN_FIXED: Record<string, string> = {
  'tossauthfile:test': '지난 차수(v2.92.4) 범위만 git diff',
  'tosstoken:test': '지난 차수(v2.92.4) 범위만 git diff',
  'scenelist:test': '임시 폴더만 훑음',
};
/** 빠른 검사에서 브라우저 없는 시험 전부를 돌리는 파일 — 앱 틀 · 빌드 설정 · 검사 도구 */
const QUICK_FULL_RULES: { re: RegExp; why: string }[] = [
  { re: /^src\/(index\.css|fonts\.css|App\.tsx|main\.tsx)$/, why: '앱 틀 · 전역 스타일' },
  { re: /^(package\.json|package-lock\.json|vite\.config\.ts|tsconfig[^/]*\.json)$/, why: '빌드 · 의존성 설정' },
  { re: /^scripts\/(machineCheck\.ts|lib\/(checkScope|checkPass|requireCopyDb|testServerEnv|fakeToss|fixedClock|stepTimes)\.ts)$/, why: '검사 도구(고르기 · 사본 DB · 시험 서버 · 가짜 토스 · 시험 시계)' },
];
/** 훑는 시험인가 — 폴더 읽기 · 걷기 · 차수 diff */
const SCAN_RE = /readdirSync\(|\bwalk\(|chasuDiff\(|serverSharedSrc\(/;

/** 글로 적은 저장소 경로(앞 폴더가 이 목록인 것) */
const PATH_LIT = /['"`]((?:src|server|scripts|python|db|deploy|docs|tossToken)\/[^'"`\s$*{}()<>|]+)['"`]/g;
interface DepNode { files: string[]; dirs: string[] }
/**
 * 한 파일이 직접 닿는 저장소 파일(상대 경로) · 폴더(앞 글자) — import + 글 경로. node_modules 는 뺀다.
 * `read` 는 시험에서 바꿔 끼운다.
 */
function directDeps(root: string, rel: string, read: (f: string) => string = (f) => fs.readFileSync(f, 'utf8')): DepNode {
  const abs = path.join(root, rel);
  let text = '';
  try {
    text = read(abs);
  } catch {
    return { files: [], dirs: [] };
  }
  const files = new Set<string>();
  const dirs = new Set<string>();
  // 코드 파일만 더 따라간다 — 문서(.md) · 값(.json · .sql · .py)은 끝(그 안에 적힌 경로는 실행되지 않음)
  if (!/\.(ts|tsx|mts|js|mjs|cjs)$/.test(rel)) return { files: [], dirs: [] };
  for (const spec of importsOf(text)) {
    const to = resolveLocal(root, abs, spec);
    if (to && !to.includes(`${path.sep}node_modules${path.sep}`)) files.add(path.relative(root, to));
  }
  // 글 경로는 주석을 뺀 코드에서만(주석 · 설명에 적은 경로는 실행되지 않음 — `http://` 는 주석으로 보지 않음)
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\w\\])\/\/.*$/gm, '$1');
  for (const m of code.matchAll(PATH_LIT)) {
    const p = m[1].replace(/\/+$/, '');
    const full = path.join(root, p);
    if (!fs.existsSync(full)) continue;
    if (fs.statSync(full).isDirectory()) dirs.add(`${p}/`);
    else files.add(p);
  }
  files.delete(rel);
  return { files: [...files].sort(), dirs: [...dirs].sort() };
}

/** 시험 파일에서 따라간 의존 전부 — 파일마다 그 파일까지 온 길(시험 파일부터) · 닿는 폴더 */
export function depsOf(root: string, testRel: string, memo = new Map<string, DepNode>()): { files: Map<string, string[]>; dirs: Map<string, string[]> } {
  const node = (f: string) => {
    let n = memo.get(f);
    if (!n) {
      n = directDeps(root, f);
      memo.set(f, n);
    }
    return n;
  };
  const files = new Map<string, string[]>([[testRel, [testRel]]]);
  const dirs = new Map<string, string[]>();
  const queue = [testRel];
  while (queue.length) {
    const f = queue.shift()!;
    const chain = files.get(f)!;
    const n = node(f);
    for (const d of n.dirs) if (!dirs.has(d)) dirs.set(d, chain);
    for (const g of n.files) {
      if (files.has(g)) continue;
      files.set(g, [...chain, g]);
      queue.push(g);
    }
  }
  return { files, dirs };
}

export interface QuickPick { test: string; why: string }
export interface QuickResult { full: { file: string; why: string }[]; always: QuickPick[]; picks: QuickPick[]; unlisted: string[] }
/**
 * 바뀐 파일(저장소 기준 상대 경로) → 빠른 검사가 돌 브라우저 없는 시험. `plainTests` = 이름 → 파일(절대 경로).
 * `full` 이 있으면 부르는 쪽이 전부 돌린다. `unlisted` = 훑는데 표(QUICK_ALWAYS · SCAN_DIRS · SCAN_FIXED)에 없는 시험(machinecheck:test 가 0 인지 본다).
 */
export function selectQuick(root: string, changed: string[], plainTests: Record<string, string>): QuickResult {
  const full = changed.flatMap((file) => {
    const rule = QUICK_FULL_RULES.find((r) => r.re.test(file));
    return rule ? [{ file, why: rule.why }] : [];
  });
  const always = Object.keys(plainTests).filter((t) => QUICK_ALWAYS[t]).sort().map((t) => ({ test: t, why: QUICK_ALWAYS[t] }));
  const memo = new Map<string, DepNode>();
  const picks: QuickPick[] = [];
  const unlisted: string[] = [];
  const short = (chain: string[]) => chain.map((f) => `\`${f}\``).join(' → ');
  for (const [test, abs] of Object.entries(plainTests).sort(([a], [b]) => a.localeCompare(b))) {
    const rel = path.relative(root, abs);
    let text = '';
    try {
      text = fs.readFileSync(abs, 'utf8');
    } catch {
      text = '';
    }
    if (SCAN_RE.test(text) && !QUICK_ALWAYS[test] && !SCAN_DIRS[test] && !SCAN_FIXED[test]) unlisted.push(test);
    if (QUICK_ALWAYS[test]) continue;
    const deps = depsOf(root, rel, memo);
    let why: string | null = null;
    for (const f of changed) {
      const chain = deps.files.get(f);
      if (chain) {
        why = chain.length === 1 ? `바뀐 시험 파일 \`${f}\`` : `바뀐 \`${f}\` ← ${short(chain.slice(0, -1).reverse())}(import · 글 경로)`;
        break;
      }
      const dir = [...deps.dirs.keys()].find((d) => f.startsWith(d));
      if (dir) {
        why = `바뀐 \`${f}\` ← 폴더 \`${dir}\` 를 글로 적음(${short(deps.dirs.get(dir)!.slice().reverse())})`;
        break;
      }
      const scan = SCAN_DIRS[test]?.dirs.find((d) => f.startsWith(d));
      if (scan) {
        why = `바뀐 \`${f}\` ← \`${scan}\` 를 훑는 시험(${SCAN_DIRS[test].why})`;
        break;
      }
    }
    if (why) picks.push({ test, why: `${why} → ${test}` });
  }
  return { full, always, picks, unlisted };
}
