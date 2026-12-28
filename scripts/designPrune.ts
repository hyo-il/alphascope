/**
 * `npm run design:prune` — `docs/design-check` 를 「최근 버전 폴더 하나만」 으로 정리(design.md 「디자인 점검 세 겹」).
 * 남길 폴더 = 지금 버전(`KEEP` 또는 `src/data/changelog.ts` 맨 앞) · 그 폴더가 없으면(캡처를 찍지 않은 차수) 가장 새 버전 폴더.
 * 옛 버전 폴더의 기획서 그림(`scene-<화면 id>.png`)과 `장면목록.json` 줄 가운데 남길 폴더에 없는 것을 복사해 합친 뒤 옛 버전 폴더를 맥 휴지통으로 옮긴다
 * (지우지 않음 · 한 곳 `scripts/lib/sceneList.ts` `pruneDesignChecks`). `--dry-run` 이면 옮길 폴더 · 합칠 장면만 낸다. DB 를 쓰지 않는다.
 * `DESIGN_ROOT` · `TRASH_TO`(휴지통 대신 옮길 폴더)는 시험에서만.
 * 종료 코드: 옛 버전 폴더 없음 = 0 + 「정리할 것 없음」 한 줄 · 읽기 · 복사 · 휴지통으로 옮기기 실패 = 1.
 */
import fs from 'node:fs';
import path from 'node:path';
import { CHANGELOG } from '../src/data/changelog';
import { keepDirOf, planScenes, pruneDesignChecks, readSceneList, versionDirs } from './lib/sceneList';

const ROOT = path.resolve(import.meta.dirname, '..');
const DESIGN = path.resolve(ROOT, process.env.DESIGN_ROOT ?? '../../docs/design-check');
const TRASH_TO = process.env.TRASH_TO;
const trash = TRASH_TO ? (file: string) => fs.renameSync(file, path.join(TRASH_TO, path.basename(file))) : undefined;
const current = process.env.KEEP ?? CHANGELOG[0].version;
try {
  const keep = keepDirOf(DESIGN, current);
  const old = versionDirs(DESIGN).filter((d) => d !== keep);
  const kept = keep === current ? `남길 폴더 ${keep}` : `남길 폴더 ${keep}(지금 버전 ${current} 폴더가 없어 가장 새 것)`;
  if (!keep || !old.length) {
    console.log(`design:prune — 정리할 것 없음 — ${keep ? `옛 버전 폴더가 없습니다(${kept} 그대로)` : '버전 폴더가 없습니다'}`);
  } else if (process.argv.includes('--dry-run')) {
    const have = readSceneList(path.join(DESIGN, keep));
    const menu = new Set(planScenes());
    const add = [...new Set(old.flatMap((d) => Object.keys(readSceneList(path.join(DESIGN, d)))))].filter((s) => menu.has(s) && !have[s]).sort();
    console.log(`${kept} · 휴지통으로 옮길 폴더 ${old.join(', ')} · 합칠 장면 ${add.join(', ') || '없음'}`);
  } else {
    const r = pruneDesignChecks(DESIGN, keep, trash);
    console.log(`${kept} · 휴지통으로 옮긴 폴더 ${r.removed.join(', ')} · 합친 장면 ${r.merged.join(', ') || '없음'} · 장면목록 ${Object.keys(readSceneList(path.join(DESIGN, keep))).length}개`);
  }
} catch (e) {
  // 진짜 실패(폴더를 읽을 수 없음 · 복사 · 옮기기 실패)는 0 이 아닌 종료 코드
  console.error(`design:prune — 실패: ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
}
