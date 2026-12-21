/**
 * 코드 정리 시험(137차 · v2.70.3) — `npm run tidy:test` · ⚠️ `DB_PATH=<사본>` 으로만 돈다(맨 첫 import · DB 는 쓰지 않는다).
 *
 * 1. [137-2] 서버 · 화면(`src/**`) · 스크립트(`scripts/**` — 정답 파일 폴더 빼고) 파일의 export 가운데 **밖에서 쓰지 않는 것 0**
 *    (밖에서 쓰지 않으면 `export` 를 떼고, 아무 데서도 안 쓰면 지운다). 「씀」 = knip 과 같은 기준(v2.92.5 — 이름 찾기가 아니라 import 를 따라감):
 *    ① 다른 파일이 **그 파일을 가리키는 import** 로 가져감(`import { X }` · `import type` · `export { X } from` 다시 내보내기 ·
 *       `const { X } = await import(…)` · `import(…).X`) ② `import * as M`(또는 `const M = await import(…)` · `.then((m) => …)`) 뒤 `M.X`
 *    ③ 같은 파일의 **다른 export 선언 안**에 이름이 있음(예: `export type ClockCorner = (typeof CLOCK_CORNERS)[number]`).
 *    경로 풀이는 `serverSharedSrc` 의 `resolveImport` 하나 · 패키지 이름 import 는 셈하지 않는다 · `scripts/**` · `tossToken/**` 가 가져가는 것도 「씀」.
 *    일부러 남기는 것은 아래 `KEEP_EXPORTS` 한 곳(까닭과 함께 · 이제 쓰이거나 없어진 줄이 남아 있으면 실패).
 *    판단 함수가 「글자로만 있고 import 는 없는」 export 를 잡는지 가짜 파일 묶음(메모리 안 · 저장소 파일 안 바꿈)으로 함께 본다.
 *    · 지운 4개(FOMC_CHECKED_AT · NYSE_CHECKED_AT · BRIEF_AUTO_TIME · AssetDailyNoteRequest)를 쓰는 곳 0
 * 2. [137-3] `UNGROUPED_ID` 쓰는 곳 0(관심 목록 기본 폴더는 `DEFAULT_FOLDER_ID` 하나 · 값 'default')
 * 3. [137-4] 지운 파일(배포 스크립트 4 · `server/dataReset/v2_44_0.ts` · 저장소 옛 조사 문서)이 없고, 이름으로 찾는 곳 0
 *    (`src` · `server` · `scripts` · `deploy` · `python` · `package.json` — 옛 정답 파일 `scripts/fixtures` 와
 *    `deploy/README.md` 의 「git 기록」 줄은 지난 일 기록이라 뺌) · 저장소 `docs/` 를 훑는 `deploy:test` 는 폴더가 없어도 건너뜀
 * 4. [137-6] `swing` 폴더(매수 판단 화면) · `scripts/designCheck.ts` 바뀐 줄 0(57b989f → v2.70.3 끝 — `chasuRange` 그 차수 범위만)
 * 5. [v2.92.4 테스트 끝 정리 ②] knip 으로 찾은 것 — 지운 `ASSET_CASH_REASON_LABEL` 쓰는 곳 0 · 파일 안에서만 쓰는 4개(v2.93.0 20 → 4)는 export 없이 그 파일에
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import fs from 'node:fs';
import path from 'node:path';
import { resolveImport } from './lib/serverSharedSrc';
import { chasuDiff } from './lib/chasuRange';

const root = path.resolve(import.meta.dirname, '..');
const SELF = path.relative(root, import.meta.filename);
let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (ok) pass++;
  else fail++;
  console.log(`  ${ok ? '✅' : '❌'} ${name}${detail ? ` — ${detail}` : ''}`);
}

function walk(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.venv' || e.name === '__pycache__') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(path.relative(root, p));
  }
  return out;
}
const read = (f: string) => fs.readFileSync(path.join(root, f), 'utf8');
const CODE = /\.(ts|tsx|mts|cjs|js|py|sh|json|conf)$/;
/** 이름 찾기 대상 — src · server · scripts · deploy · python · package.json (옛 정답 파일 · 이 시험 자신은 뺌) */
const searchFiles = [...['src', 'server', 'scripts', 'deploy', 'python'].flatMap((d) => walk(path.join(root, d))), 'package.json']
  .filter((f) => f !== SELF && !f.startsWith('scripts/fixtures/') && (CODE.test(f) || f === 'deploy/README.md'));
const texts = new Map(searchFiles.map((f) => [f, read(f)]));
/** 이름이 나오는 파일들(`deploy/README.md` 의 「git 기록」 줄은 지난 일 기록이라 뺌) */
function whereUsed(name: string, re = new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`)): string[] {
  return [...texts].filter(([f, t]) => {
    const lines = f === 'deploy/README.md' ? t.split('\n').filter((l) => !l.includes('git 기록')) : t.split('\n');
    return lines.some((l) => re.test(l));
  }).map(([f]) => f);
}

/** 이름 하나를 정규식 글로 */
const esc = (n: string) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ID = '[A-Za-z_$][\\w$]*';
const STATIC = new RegExp(`\\b(import|export)\\s+(?:type\\s+)?((?:${ID}\\s*,\\s*)?(?:\\{[^}]*\\}|\\*(?:\\s+as\\s+${ID})?|${ID}))\\s*from\\s*['"]([^'"]+)['"]`, 'g');
const DYN_DESTRUCT = /\{([^}]*)\}\s*=\s*await\s+import\(\s*['"]([^'"]+)['"]\s*\)/g;
const DYN_NS = new RegExp(`\\b(?:const|let)\\s+(${ID})\\s*=\\s*await\\s+import\\(\\s*['"]([^'"]+)['"]\\s*\\)`, 'g');
const DYN_MEMBER = new RegExp(`import\\(\\s*['"]([^'"]+)['"]\\s*\\)\\)?\\.(${ID})`, 'g');
const DYN_THEN = new RegExp(`import\\(\\s*['"]([^'"]+)['"]\\s*\\)\\.then\\(\\s*\\(?\\s*(${ID})\\s*\\)?\\s*=>([^\\n]*)`, 'g');

/**
 * knip 과 같은 「씀」 — 파일(`base` 기준 경로) → 다른 파일이 그 파일을 가리키는 import 로 가져간 이름(`*` = 통째로 다시 내보냄).
 * 상대 경로만 푼다(패키지 이름은 셈하지 않음) · 파일 기준으로 풀리지 않으면 저장소 맨 위 기준(`tsx -e "import('./server/…')"`)으로 한 번 더.
 */
function importedNames(texts: Map<string, string>, base: string, isFile?: (c: string) => boolean): Map<string, Set<string>> {
  const used = new Map<string, Set<string>>();
  const add = (target: string | null, names: Iterable<string>) => {
    if (!target) return;
    const k = path.relative(base, target);
    const s = used.get(k) ?? new Set<string>();
    used.set(k, s);
    for (const n of names) s.add(n);
  };
  const to = (f: string, spec: string) => (spec.startsWith('.') ? (resolveImport(path.join(base, f), spec, isFile) ?? resolveImport(path.join(base, '_'), spec, isFile)) : null);
  const braceNames = (inner: string) => inner.split(',').map((x) => x.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0].trim()).filter(Boolean);
  const destructNames = (inner: string) => inner.split(',').map((x) => x.trim().split(':')[0].trim()).filter(Boolean);
  const nsNames = (t: string, ns: string) => [...t.matchAll(new RegExp(`\\b${esc(ns)}\\.(${ID})`, 'g'))].map((m) => m[1]);
  for (const [f, t] of texts) {
    for (const m of t.matchAll(STATIC)) {
      const target = to(f, m[3]);
      const brace = /\{([^}]*)\}/.exec(m[2]);
      if (brace) add(target, braceNames(brace[1]));
      const ns = new RegExp(`\\*\\s+as\\s+(${ID})`).exec(m[2]);
      if (ns) add(target, m[1] === 'import' ? nsNames(t, ns[1]) : ['*']);
      else if (m[1] === 'export' && m[2].trim() === '*') add(target, ['*']);
    }
    for (const m of t.matchAll(DYN_DESTRUCT)) add(to(f, m[2]), destructNames(m[1]));
    for (const m of t.matchAll(DYN_NS)) add(to(f, m[2]), nsNames(t, m[1]));
    for (const m of t.matchAll(DYN_MEMBER)) if (m[2] !== 'then') add(to(f, m[1]), [m[2]]);
    for (const m of t.matchAll(DYN_THEN)) add(to(f, m[1]), nsNames(m[3], m[2]));
  }
  return used;
}

const DECL = /^export\s+(?:declare\s+)?(?:async\s+)?(?:function\*?|const|let|var|interface|type|class|abstract\s+class|enum)\s+([A-Za-z_$][\w$]*)/gm;
const LIST = /^export\s+(?:type\s+)?\{([^}]*)\}\s*;?\s*$/gm;
/** 맨 바깥 선언 덩어리(줄 첫 글자부터 시작하는 선언 · 주석 · import 에서 끊음) 가운데 export 로 시작하는 것 */
function exportChunks(t: string): string[] {
  const out: string[] = [];
  let cur: string[] | null = null;
  for (const l of t.split('\n')) {
    if (/^(export\s|const\s|let\s|var\s|function\s|async\s|interface\s|type\s|class\s|enum\s|import\s|\/\*\*|\/\/|declare\s)/.test(l)) {
      if (cur) out.push(cur.join('\n'));
      cur = l.startsWith('export') ? [l] : null;
    } else if (cur) cur.push(l);
  }
  if (cur) out.push(cur.join('\n'));
  return out;
}
/** [137-2] 판단 — `files` 의 export 가운데 「씀」(위 ① ② ③)이 아닌 것(`파일:이름`) */
function lonelyExports(files: string[], texts: Map<string, string>, used: Map<string, Set<string>>): { total: number; lonely: string[] } {
  const lonely: string[] = [];
  let total = 0;
  for (const f of files) {
    const t = texts.get(f) ?? read(f);
    const chunks = exportChunks(t);
    const names = [...t.matchAll(DECL)].map((m) => m[1]).concat([...t.matchAll(LIST)].flatMap((m) => m[1].split(',').map((x) => x.trim().split(/\s+as\s+/).pop()!.replace(/^type\s+/, '')).filter(Boolean)));
    const got = used.get(f);
    for (const n of names) {
      total++;
      const re = new RegExp(`\\b${esc(n)}\\b`);
      const ownDecl = new RegExp(`^export\\s+(?:declare\\s+)?(?:async\\s+)?(?:function\\*?|const|let|var|interface|type|class|abstract\\s+class|enum)\\s+${esc(n)}\\b`);
      const inOtherExport = chunks.some((c) => !ownDecl.test(c) && re.test(c));
      if (!got?.has(n) && !got?.has('*') && !inOtherExport) lonely.push(`${f}:${n}`);
    }
  }
  return { total, lonely };
}

/** [137-2] 볼 파일인지 — 서버 · 화면 · 스크립트의 TS(정답 파일 폴더 빼고) */
const isTarget = (f: string) => /^(server|src|scripts)\//.test(f) && !f.startsWith('scripts/fixtures/') && /\.(ts|tsx|mts)$/.test(f);
/**
 * 밖에서 import 하지 않아도 `export` 를 남기는 것 — 한 곳(근거 `docs/rules/quant.md` 「안 쓰는 코드 청소」).
 * 여기 적지 않아도 되는 것: `ui/index.ts` 다시 내보내기(그 줄은 선언이 아니라 세지 않고, 원본은 그 줄이 가져가 「씀」) ·
 * 다른 export 선언 모양 안에 쓰이는 것(위 ③) · 시험에서만 쓰는 것(시험이 import 하므로 「씀」).
 */
const TOKENS = 'src/components/ui/tokens.ts';
const KEEP_EXPORTS: Record<string, string> = {
  [`${TOKENS}:ButtonSize`]: '디자인 정의 값',
  [`${TOKENS}:SizeKind`]: '디자인 정의 값',
  [`${TOKENS}:TOUCH_MIN`]: '디자인 정의 값(손가락 화면 44 — index.css 가 같은 값을 글로 가리킴)',
  [`${TOKENS}:TABLE_HEAD_ROW`]: '디자인 정의 값',
  'scripts/hooks/readOnlyBash.ts:nonReadStages': '훅 bashGuard.sh 가 require 로 가져감(.sh 라 import 로 안 보임)',
  'scripts/hooks/userGuards.ts:appKill': '훅 bashGuard.sh 가 require 로 가져감',
  'scripts/hooks/userGuards.ts:homeSettingsWrite': '훅 bashGuard.sh 가 require 로 가져감',
};

console.log('━━━ [137-2] 서버 · 화면 · 스크립트 export — 밖에서 안 쓰는 것 0(knip 기준 · import 를 따라감) · 지운 4개 쓰는 곳 0');
{
  // 「씀」 을 찾는 글 — 위 이름 찾기 대상 + 토스 토큰 프로세스 · 이 시험 자신 · vite 설정(가져가기만 봄)
  const importers = [...walk(path.join(root, 'tossToken')), SELF, 'vite.config.ts'];
  const tsTexts = new Map([...texts, ...importers.map((f) => [f, read(f)] as const)].filter(([f]) => /\.(ts|tsx|mts)$/.test(f)));
  const files = [...tsTexts.keys()].filter(isTarget);
  const { total, lonely } = lonelyExports(files, tsTexts, importedNames(tsTexts, root));
  const extra = lonely.filter((n) => !KEEP_EXPORTS[n]);
  const stale = Object.keys(KEEP_EXPORTS).filter((n) => !lonely.includes(n));
  const count = (d: string) => files.filter((f) => f.startsWith(`${d}/`)).length;
  check(`서버 ${count('server')} · 화면 ${count('src')} · 스크립트 ${count('scripts')}개 파일의 export ${total}개 가운데 밖에서 쓰지 않는 것 0(그 파일을 가리키는 import · 이름공간 · 같은 파일의 다른 export 선언 안 어디에도 없음 · 예외 ${Object.keys(KEEP_EXPORTS).length}개 빼고)`, count('server') > 60 && count('src') > 200 && count('scripts') > 60 && total > 1000 && extra.length === 0, `${files.length}개 파일 · ${extra.slice(0, 20).join(', ')}`);
  check('예외 목록(KEEP_EXPORTS)에 이제 쓰이거나 없어진 줄 0', stale.length === 0, stale.join(', '));
  {
    // 가짜 파일 묶음(메모리 안) — 「같은 이름이 다른 파일에 글자로만 있고 import 는 없는」 export 를 잡아내는지
    const fake = new Map<string, string>([
      ['server/fake/F.ts', ['export const usedName = 1;', 'export const lonelyName = 2;', 'export function nsUsed(): void {}', 'export const dynUsed = 3;', 'export const reexported = 4;', 'const inner = 5;', 'export const insideOther = 6;', 'export type Box = { v: typeof insideOther; w: typeof inner };', ''].join('\n')],
      ['server/fake/G.ts', ["import { usedName, type Box } from './F';", "import * as M from './F';", "export { reexported } from './F';", 'M.nsUsed();', "const { dynUsed } = await import('./F');", '// lonelyName 은 글자로만 있다', "const s: Box | string = 'lonelyName' + usedName + dynUsed;", 'void s;', ''].join('\n')],
    ]);
    const abs = new Set([...fake.keys()].map((k) => path.join(root, k)));
    const r = lonelyExports(['server/fake/F.ts'], fake, importedNames(fake, root, (c) => abs.has(c)));
    const textOnly = /\blonelyName\b/.test(fake.get('server/fake/G.ts')!);
    check('판단 함수가 「글자로만 있고 import 없는」 export(lonelyName)만 잡음 — import · type import · 이름공간 · 동적 import · 다시 내보내기 · 다른 export 선언 안은 「씀」', textOnly && r.total === 7 && r.lonely.join(',') === 'server/fake/F.ts:lonelyName', `${r.total}개 · ${r.lonely.join(', ')}`);
  }
  {
    // 가짜 화면 · 스크립트 묶음 — 고르기(isTarget)부터 같은 길로: 화면 · 스크립트의 「글자로만 있는」 export 를 잡고, 정답 파일 폴더는 보지 않는지
    const fake = new Map<string, string>([
      ['src/components/fake/Card.tsx', ['export default function Card() { return null; }', "export const cardTone = 'up';", 'export const cardGap = 8;', ''].join('\n')],
      ['src/components/fake/Page.tsx', ["import Card, { cardGap } from './Card';", '// cardTone 은 글자로만 있다', "const label = 'cardTone' + cardGap;", 'void [Card, label];', ''].join('\n')],
      ['scripts/lib/fakeTool.ts', ['export const toolUsed = 1;', 'export const toolLonely = 2;', ''].join('\n')],
      ['scripts/fakeSelfTest.ts', ["import { toolUsed } from './lib/fakeTool';", "console.log('toolLonely', toolUsed);", ''].join('\n')],
      ['scripts/fixtures/fakeSample.ts', ['export const sample = 1;', ''].join('\n')],
    ]);
    const abs = new Set([...fake.keys()].map((k) => path.join(root, k)));
    const r = lonelyExports([...fake.keys()].filter(isTarget), fake, importedNames(fake, root, (c) => abs.has(c)));
    check('화면 · 스크립트의 「글자로만 있고 import 없는」 export(cardTone · toolLonely)만 잡음 — 가져간 것 · 정답 파일 폴더는 빼고', r.lonely.join(',') === 'src/components/fake/Card.tsx:cardTone,scripts/lib/fakeTool.ts:toolLonely', `${r.total}개 · ${r.lonely.join(', ')}`);
  }
  for (const n of ['FOMC_CHECKED_AT', 'NYSE_CHECKED_AT', 'BRIEF_AUTO_TIME', 'AssetDailyNoteRequest']) {
    const w = whereUsed(n);
    check(`지운 ${n} 을 쓰는 곳 0`, w.length === 0, w.join(', '));
  }
  check('확인일은 파일 머리 주석에 그대로(fomc.ts 2026-09-29 · nyseHolidays.ts 2026-09-30)', read('src/data/fomc.ts').includes('확인일: 2026-09-29') && read('src/data/nyseHolidays.ts').includes('확인일: 2026-09-30'));
}

console.log('━━━ [137-3] UNGROUPED_ID → DEFAULT_FOLDER_ID 하나');
{
  const w = whereUsed('UNGROUPED_ID');
  check('UNGROUPED_ID 쓰는 곳 0', w.length === 0, w.join(', '));
  check("DEFAULT_FOLDER_ID 값 'default' 그대로 · 관심 패널이 같은 이름으로 기본 폴더를 가름", /export const DEFAULT_FOLDER_ID = 'default';/.test(read('src/types/watchlist.ts')) && read('src/components/layout/WatchPanel.tsx').includes('bare={folder.id === DEFAULT_FOLDER_ID}'));
}

console.log('━━━ [137-4] 지운 파일 — 없음 · 이름으로 찾는 곳 0 · 폴더 훑기');
{
  const GONE = ['deploy/move-to-projects.sh', 'deploy/rollback-to-vite.sh', 'deploy/switch-to-static.sh', 'deploy/upgrade-node24.sh', 'server/dataReset/v2_44_0.ts', 'docs/조사_2026-10-23_업무시간_종목지도.md'];
  const still = GONE.filter((f) => fs.existsSync(path.join(root, f)));
  check(`지운 파일 ${GONE.length}개 없음`, still.length === 0, still.join(', '));
  for (const f of GONE) {
    const base = path.basename(f);
    const stem = base.replace(/\.[^.]+$/, '');
    const w = whereUsed(stem, new RegExp(stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    check(`「${base}」 이름(${stem})으로 찾는 곳 0`, w.length === 0, w.join(', '));
  }
  check('서버가 데이터 정리 폴더를 부르지 않음(dataReset · runDataReset 0)', whereUsed('dataReset', /dataReset|runDataReset/).length === 0, whereUsed('dataReset', /dataReset|runDataReset/).join(', '));
  check('저장소 docs/ 를 훑는 deploy:test 는 폴더가 없으면 건너뜀(있을 때만 walk)', /const docsThere = fs\.existsSync\(DOCS_DIR\);\s*\n\s*if \(docsThere\) walk\(DOCS_DIR\);/.test(read('scripts/deploySelfTest.ts')));
  const deployList = [...read('scripts/deploySelfTest.ts').matchAll(/for \(const f of \[([^\]]*)\]\)/g)].flatMap((m) => [...m[1].matchAll(/'([^']+\.sh)'/g)].map((x) => x[1]));
  const missing = [...new Set(deployList)].filter((f) => !fs.existsSync(path.join(root, 'deploy', f)));
  check(`deploy:test 가 이름으로 읽는 배포 스크립트(${new Set(deployList).size}개)가 모두 있음`, deployList.length > 5 && missing.length === 0, missing.join(', '));
}

console.log('━━━ [137-6] swing 폴더 · designCheck.ts 바뀐 줄 0');
{
  check('swing 폴더 그대로 있음(매수 판단 화면 — 이름 바꾸지 않음)', fs.existsSync(path.join(root, 'src/components/swing')) && walk(path.join(root, 'src/components/swing')).length > 0);
  const d = chasuDiff(root, { base: '57b989f', version: 'v2.70.3' }, ['-U0'], ['src/components/swing', 'scripts/designCheck.ts']);
  check('src/components/swing · scripts/designCheck.ts 바뀐 줄 0(57b989f → v2.70.3 끝)', d.status === 0 && d.stdout.trim() === '', d.stdout.slice(0, 300) || d.stderr.trim());
}

console.log('━━━ [v2.92.4 테스트 끝 정리 ②] 지운 이름 쓰는 곳 0 · export 뗀 이름이 다시 export 되지 않음');
{
  const w = whereUsed('ASSET_CASH_REASON_LABEL');
  check('지운 ASSET_CASH_REASON_LABEL(옛 까닭 문구 — 화면은 ASSET_CASH_REASON_TEXT 하나) 쓰는 곳 0', w.length === 0, w.join(', '));
  /** 파일 안에서만 쓰는 이름 — knip 「쓰지 않는 export」 에서 export 를 뗀 것(파일 → 이름) */
  const LOCAL: Record<string, string[]> = {
    'server/db.ts': ['dbFilePath'],
    'src/services/toss/httpClient.ts': ['TossApiError'],
    'server/buyJudge/recheck.ts': ['RECHECK_AT_MINUTES'],
    'src/services/toss/market.ts': ['fetchCandlePage'],
  };
  const exported = Object.entries(LOCAL).flatMap(([f, names]) => names.filter((n) => new RegExp(`^export\\s+(?:async\\s+)?(?:function|const|class|interface|type)\\s+${n}\\b`, 'm').test(read(f))).map((n) => `${f}:${n}`));
  const missing = Object.entries(LOCAL).flatMap(([f, names]) => names.filter((n) => !new RegExp(`\\b${n}\\b`).test(read(f))).map((n) => `${f}:${n}`));
  const count = Object.values(LOCAL).flat().length;
  // v2.93.0 — 지운 화면의 파일 9개(이름 16개)를 빼 20 → 4
  check(`파일 안에서만 쓰는 ${count}개는 export 없이 그 파일에 있음`, count === 4 && exported.length === 0 && missing.length === 0, [...exported, ...missing].join(', '));
}

console.log(`\n결과: ${pass}개 통과 / ${fail}개 실패`);
process.exit(fail === 0 ? 0 : 1);
