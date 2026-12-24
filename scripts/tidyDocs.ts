/**
 * `npm run tidy:docs` — 관리 루트의 요지 · 원본 · 보고를 최근 3개 버전만 남기고 나머지를 맥 휴지통으로(규칙 · 하는 일 한 곳 `scripts/lib/tidyDocs.ts`).
 * 미리 보기: `npm run tidy:docs -- --dry-run`. 캡처 폴더(`docs/design-check`)는 규칙이 달라 `npm run design:prune` 이 따로 한다.
 * `TIDY_DOCS_ROOT` 는 시험에서만(가짜 관리 루트). DB 를 쓰지 않는다. 종료 코드: 옮기지 못한 파일이 있거나 폴더를 읽지 못하면 1.
 */
import path from 'node:path';
import { tidyDocs } from './lib/tidyDocs';

const DOCS_ROOT = path.resolve(import.meta.dirname, '..', process.env.TIDY_DOCS_ROOT ?? '../..');
const dryRun = process.argv.includes('--dry-run');
try {
  const r = tidyDocs(DOCS_ROOT, { dryRun });
  for (const [dir, versions] of Object.entries(r.kept)) console.log(`남김 ${dir} — ${versions.join(' · ') || '없음'}`);
  for (const f of r.moved) console.log(`${dryRun ? '옮길 것(미리 보기)' : '휴지통으로'} ${f}`);
  console.log(r.moved.length || r.failed.length ? `tidy:docs — ${dryRun ? '옮길 것' : '휴지통으로 옮김'} ${r.moved.length}개` : 'tidy:docs — 정리할 것 없음');
  for (const f of r.failed) console.error(`tidy:docs — 실패(그대로 둠): ${f.file} — ${f.why}`);
  if (r.failed.length) process.exitCode = 1;
} catch (e) {
  console.error(`tidy:docs — 실패: ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
}
