/**
 * `npm run design:prune` — `docs/design-check` 를 「최근 버전 폴더 하나만」 으로 정리(v2.92.1 · design.md 「디자인 점검 세 겹」).
 * 옛 버전 폴더의 기획서 그림(`scene-<화면 id>.png`)과 `장면목록.json` 줄 가운데 남길 폴더에 없는 것을 옮겨 합친 뒤 옛 버전 폴더를 지운다
 * (지우기 · 옮기기 한 곳 `scripts/lib/sceneList.ts` `pruneDesignChecks`). 남길 폴더 = `KEEP` 또는 `src/data/changelog.ts` 맨 앞 버전.
 * `--dry-run` 이면 지울 폴더 · 옮길 장면만 낸다. DB 를 쓰지 않는다.
 */
import path from 'node:path';
import { CHANGELOG } from '../src/data/changelog';
import { pruneDesignChecks, readSceneList, versionDirs } from './lib/sceneList';

const ROOT = path.resolve(import.meta.dirname, '..');
const DESIGN = path.resolve(ROOT, process.env.DESIGN_ROOT ?? '../../docs/design-check');
const keep = process.env.KEEP ?? CHANGELOG[0].version;
const dirs = versionDirs(DESIGN);
if (!dirs.includes(keep)) {
  console.error(`design:prune — 남길 폴더 ${keep} 가 ${path.relative(ROOT, DESIGN)} 에 없습니다(지우지 않음)`);
  process.exit(2);
}
const old = dirs.filter((d) => d !== keep);
if (process.argv.includes('--dry-run')) {
  const have = readSceneList(path.join(DESIGN, keep));
  const move = [...new Set(old.flatMap((d) => Object.keys(readSceneList(path.join(DESIGN, d)))))].filter((s) => !have[s]).sort();
  console.log(`남길 폴더 ${keep} · 지울 폴더 ${old.length ? old.join(', ') : '없음'} · 옮겨 합칠 장면 ${move.length ? move.join(', ') : '없음'}`);
  process.exit(0);
}
const r = pruneDesignChecks(DESIGN, keep);
console.log(`남길 폴더 ${keep} · 지운 폴더 ${r.removed.length ? r.removed.join(', ') : '없음'} · 옮겨 합친 장면 ${r.merged.length ? r.merged.join(', ') : '없음'} · 장면목록 ${Object.keys(readSceneList(path.join(DESIGN, keep))).length}개`);
