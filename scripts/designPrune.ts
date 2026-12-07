/**
 * `npm run design:prune` — `docs/design-check` 를 「최근 버전 폴더 하나만」 으로 정리(v2.92.1 · design.md 「디자인 점검 세 겹」).
 * 옛 버전 폴더의 기획서 그림(`scene-<화면 id>.png`)과 `장면목록.json` 줄 가운데 남길 폴더에 없는 것을 옮겨 합친 뒤 옛 버전 폴더를 지운다
 * (지우기 · 옮기기 한 곳 `scripts/lib/sceneList.ts` `pruneDesignChecks`). 남길 폴더 = `KEEP` 또는 `src/data/changelog.ts` 맨 앞 버전.
 * `--dry-run` 이면 지울 폴더 · 옮길 장면만 낸다. DB 를 쓰지 않는다.
 * 종료 코드: 할 일 없음(지금 버전 폴더 없음 · 옛 버전 폴더 없음) = 0 + 「정리할 것 없음」 한 줄(아무것도 옮기거나 지우지 않음) · 읽기 · 옮기기 · 지우기 실패 = 1.
 */
import path from 'node:path';
import { CHANGELOG } from '../src/data/changelog';
import { pruneDesignChecks, readSceneList, versionDirs } from './lib/sceneList';

const ROOT = path.resolve(import.meta.dirname, '..');
const DESIGN = path.resolve(ROOT, process.env.DESIGN_ROOT ?? '../../docs/design-check');
const keep = process.env.KEEP ?? CHANGELOG[0].version;
const shown = path.relative(ROOT, DESIGN) || '.';
try {
  const dirs = versionDirs(DESIGN);
  const old = dirs.filter((d) => d !== keep);
  // 할 일 없음은 실패가 아니다(디자인 점검을 돌리지 않은 차수) — 안내 한 줄 + 종료 0 · 아무것도 옮기거나 지우지 않는다.
  // 지금 폴더가 없고 옛 폴더만 있으면 기획서 그림(장면목록.json)을 지키려고 옛 폴더를 그대로 둔다(다음 design:check 때 합친다).
  if (!dirs.includes(keep)) {
    console.log(`design:prune — 정리할 것 없음 — 지금 버전 폴더 ${keep} 가 ${shown} 에 없습니다(옛 폴더 ${old.length ? old.join(', ') : '없음'} 그대로)`);
    process.exit(0);
  }
  if (!old.length) {
    console.log(`design:prune — 정리할 것 없음 — 옛 버전 폴더가 없습니다(남길 폴더 ${keep} 그대로)`);
    process.exit(0);
  }
  if (process.argv.includes('--dry-run')) {
    const have = readSceneList(path.join(DESIGN, keep));
    const move = [...new Set(old.flatMap((d) => Object.keys(readSceneList(path.join(DESIGN, d)))))].filter((s) => !have[s]).sort();
    console.log(`남길 폴더 ${keep} · 지울 폴더 ${old.join(', ')} · 옮겨 합칠 장면 ${move.length ? move.join(', ') : '없음'}`);
    process.exit(0);
  }
  const r = pruneDesignChecks(DESIGN, keep);
  console.log(`남길 폴더 ${keep} · 지운 폴더 ${r.removed.length ? r.removed.join(', ') : '없음'} · 옮겨 합친 장면 ${r.merged.length ? r.merged.join(', ') : '없음'} · 장면목록 ${Object.keys(readSceneList(path.join(DESIGN, keep))).length}개`);
} catch (e) {
  // 진짜 실패(폴더를 읽을 수 없음 · 옮기기 · 지우기 실패)는 0 이 아닌 종료 코드
  console.error(`design:prune — 실패: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
}
