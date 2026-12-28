/**
 * 기획서 그림 — 캡처 버전 폴더의 `장면목록.json` · 옛 버전 폴더 합치기 정리 한 곳(v2.92.1 · 공통관리 알림 2026-12-06).
 *
 * - AgentOffice 「기획서 보기」(AgentOffice `docs/rules/기획서.md` 2절)는 프로젝트 `docs/design-check/` 의 버전 폴더(숫자 차례) 가운데
 *   `장면목록.json` 이 있는 **가장 새 폴더 하나**에서 `{ "<장면>": "<그림 파일 이름>" }` 으로 그림을 찾는다.
 *   값에 `/` · `\` 가 있거나 `.` 으로 시작하면 그 줄을 버리므로, 그림은 버전 폴더 바로 아래 `scene-<장면>.png` 로 둔다
 *   (`design:check` 가 찍은 `1440/<장면>.png` 를 복사).
 * - 장면 = 화면 id(메뉴 `src/types/nav.ts` `NAV_GROUPS` 의 page id — 기획요약 3절의 장면 이름과 같다) · 그림 = 그 화면을 처음 연 모양(1440×900).
 * - 「최근 버전 폴더 하나만」(design.md) 규칙 때문에 그림이 사라지지 않게: 새 폴더에 없는 장면은 옛 폴더에서 가져와 합친다 —
 *   `design:check` 끝 = 복사(옛 폴더는 그대로) · `npm run design:prune` = 복사한 뒤 옛 버전 폴더를 통째로 맥 휴지통으로(지우지 않음 · 이 파일 `pruneDesignChecks` 한 곳).
 */
import fs from 'node:fs';
import path from 'node:path';
import { CHANGELOG } from '../../src/data/changelog';
import { NAV_GROUPS } from '../../src/types/nav';
import { macTrash } from './tidyDocs';

export const SCENE_LIST_FILE = '장면목록.json';
export const SCENE_SIZE = 1440;
/** 캡처 기본 자리 = 관리 루트 `docs/design-check/<지금 버전>` */
const captureDir = () => path.resolve(import.meta.dirname, '../../../../docs/design-check', CHANGELOG[0].version);
/** 화면 시험의 `--shot [폴더]` — 없으면 null · 폴더를 안 적으면(끝이거나 다음이 `--…`) `captureDir()` */
export function shotDir(argv: readonly string[] = process.argv): string | null {
  const i = argv.indexOf('--shot');
  if (i < 0) return null;
  const next = argv[i + 1];
  return next && !next.startsWith('--') ? next : captureDir();
}
/** 버전 폴더 안 그림 파일 이름 */
export const sceneFile = (scene: string) => `scene-${scene}.png`;

/** 기본 장면 = 메뉴의 화면 id(중복 없이 · 메뉴 차례) */
export function planScenes(): string[] {
  return [...new Set(NAV_GROUPS.flatMap((g) => g.pages.map((p) => p.id as string)))];
}

/** 버전 폴더 이름 → 숫자 열쇠(`v2.92.1` → [2,92,1]) · 버전 꼴이 아니면 null */
export function versionKey(name: string): number[] | null {
  const m = /^v?(\d+(?:\.\d+)+)$/.exec(name);
  return m ? m[1].split('.').map(Number) : null;
}
/** `docs/design-check` 안의 버전 폴더 이름 — 새것부터(숫자 차례) */
export function versionDirs(designRoot: string): string[] {
  if (!fs.existsSync(designRoot)) return [];
  const cmp = (a: number[], b: number[]) => {
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const d = (b[i] ?? 0) - (a[i] ?? 0);
      if (d) return d;
    }
    return 0;
  };
  return fs
    .readdirSync(designRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.isSymbolicLink())
    .map((d) => ({ n: d.name, k: versionKey(d.name) }))
    .filter((x): x is { n: string; k: number[] } => !!x.k)
    .sort((a, b) => cmp(a.k, b.k))
    .map((x) => x.n);
}

/** 장면 목록 읽기 — 없거나 깨졌으면 {} */
export function readSceneList(dir: string): Record<string, string> {
  try {
    const v = JSON.parse(fs.readFileSync(path.join(dir, SCENE_LIST_FILE), 'utf8')) as unknown;
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === 'string'));
  } catch {
    return {};
  }
}
/** 장면 목록 쓰기 — 폴더에 실제로 있는 그림 줄만 · 열쇠 차례 · 임시 파일 → 이름 바꾸기 */
function writeSceneList(dir: string, list: Record<string, string>): Record<string, string> {
  const kept = Object.fromEntries(
    Object.entries(list)
      .filter(([, f]) => !/[/\\]/.test(f) && !f.startsWith('.') && fs.existsSync(path.join(dir, f)))
      .sort(([a], [b]) => a.localeCompare(b)),
  );
  const file = path.join(dir, SCENE_LIST_FILE);
  fs.writeFileSync(`${file}.tmp`, `${JSON.stringify(kept, null, 2)}\n`);
  fs.renameSync(`${file}.tmp`, file);
  return kept;
}

/** 이번에 찍은 기본 장면 그림(`{장면: 1440 그림 경로}`)을 버전 폴더 바로 아래로 복사하고 목록에 더함 */
export function recordScenes(outDir: string, shots: Record<string, string>): Record<string, string> {
  const list = readSceneList(outDir);
  for (const [scene, png] of Object.entries(shots)) {
    if (!fs.existsSync(png)) continue;
    fs.copyFileSync(png, path.join(outDir, sceneFile(scene)));
    list[scene] = sceneFile(scene);
  }
  return writeSceneList(outDir, list);
}

/**
 * 새 폴더(`keep`)에 없는 장면을 옛 버전 폴더(새것부터)에서 복사해 합친다(옛 폴더는 그대로). 가져온 장면 이름을 돌려준다.
 * 옛 폴더의 목록 줄이 가리키는 그림이 없으면 건너뛴다.
 * 메뉴에 없는 장면(지운 화면 — v2.93.0 자산 관리)은 가져오지 않고, 새 폴더 목록에 있으면 그 줄을 빼고 그림은 휴지통으로(`scenes` 기본 = `planScenes()`).
 */
export function mergeOlder(designRoot: string, keep: string, { scenes = new Set(planScenes()), trash = macTrash }: { scenes?: ReadonlySet<string>; trash?: (file: string) => void } = {}): string[] {
  const keepDir = path.join(designRoot, keep);
  const list = readSceneList(keepDir);
  const got: string[] = [];
  const dropped = Object.keys(list).filter((scene) => !scenes.has(scene));
  for (const scene of dropped) {
    const f = list[scene];
    if (!/[/\\]/.test(f) && !f.startsWith('.') && fs.existsSync(path.join(keepDir, f))) trash(path.join(keepDir, f));
    delete list[scene];
  }
  for (const name of versionDirs(designRoot)) {
    if (name === keep) continue;
    const dir = path.join(designRoot, name);
    for (const [scene, f] of Object.entries(readSceneList(dir))) {
      if (!scenes.has(scene)) continue;
      if (list[scene] && fs.existsSync(path.join(keepDir, list[scene]))) continue;
      if (/[/\\]/.test(f) || f.startsWith('.')) continue;
      const src = path.join(dir, f);
      if (!fs.existsSync(src)) continue;
      fs.mkdirSync(keepDir, { recursive: true });
      fs.copyFileSync(src, path.join(keepDir, f));
      list[scene] = f;
      got.push(scene);
    }
  }
  if (got.length || dropped.length) writeSceneList(keepDir, list);
  return got.sort();
}

/** 남길 폴더 — 지금 버전 폴더가 있으면 그것 · 없으면(캡처를 찍지 않은 차수) 가장 새 버전 폴더 · 버전 폴더가 없으면 null */
export function keepDirOf(designRoot: string, current: string): string | null {
  const dirs = versionDirs(designRoot);
  return dirs.includes(current) ? current : (dirs[0] ?? null);
}

/**
 * 「최근 버전 폴더 하나만」 정리 — 옛 폴더의 장면 그림 · 목록 줄을 `keep` 에 복사해 합친 뒤 `keep` 밖의 버전 폴더를 통째로 휴지통으로 옮긴다(지우지 않음).
 * 옮기는 것은 `designRoot` 바로 아래 버전 꼴 이름(`v2.92.1`)의 폴더만(링크 · 다른 이름은 그대로). `keep` 폴더가 없으면 아무것도 하지 않는다. 못 옮기면 던진다.
 */
export function pruneDesignChecks(designRoot: string, keep: string, trash: (file: string) => void = macTrash): { merged: string[]; removed: string[] } {
  if (!versionKey(keep) || !fs.existsSync(path.join(designRoot, keep))) return { merged: [], removed: [] };
  const merged = mergeOlder(designRoot, keep, { trash });
  const removed: string[] = [];
  for (const name of versionDirs(designRoot)) {
    if (name === keep) continue;
    const dir = path.join(designRoot, name);
    trash(dir);
    if (fs.existsSync(dir)) throw new Error(`${name} — 옮긴 뒤에도 그 자리에 있음`);
    removed.push(name);
  }
  return { merged, removed };
}
