/**
 * 관리 문서 「최근 3개 버전만」 정리 한 곳 — `npm run tidy:docs`(`scripts/tidyDocs.ts`)와 `tidydocs:test` 가 함께 쓴다(공통 구조 문서 10절).
 * - 보는 곳은 관리 루트의 세 폴더(`PLACES`)와 그 이름 꼴뿐 — 다른 이름 · 폴더 · 링크는 세지도 옮기지도 않는다.
 * - 이름은 **NFC 로 맞춰** 본다: iCloud 가 되살린 파일은 한글 이름이 NFD 라 그냥 견주면 셈에서 빠진다. 옮길 때는 디스크의 원래 이름.
 * - 폴더마다 버전으로 묶어(차수 요지 `-2차` · 두 번째 보고 `_보고_2` · 딸린 보고 `_배포확인_보고` 는 그 버전과 함께) 숫자로 비교한다(v2.94.10 > v2.94.9).
 * - 지우지 않는다 — 휴지통으로 옮기고, 옮기지 못한 파일은 그 자리에 두고 `failed` 로 알린다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const KEEP_VERSIONS = 3;
const PLACES = [
  { dir: 'prompts', name: /^v(\d+)\.(\d+)\.(\d+)(?:-\d+차)?_claude_code_prompt\.md$/ },
  { dir: 'prompts/raw', name: /^v(\d+)\.(\d+)\.(\d+)(?:-\d+차)?_원본\.md$/ },
  { dir: 'docs/보고', name: /^v(\d+)\.(\d+)\.(\d+)(?:-\d+차)?(?:_[^_]+)*_보고(?:_\d+)?\.md$/ },
];

/** 맥 휴지통으로(`/usr/bin/trash` — 휴지통에 같은 이름이 있어도 덮지 않음). 실패하면 던진다 */
export function macTrash(file: string) {
  const r = spawnSync('/usr/bin/trash', [file], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error((r.stderr || r.error?.message || `종료 코드 ${r.status}`).trim());
}

interface TidyResult {
  /** 폴더마다 남긴 버전(새것부터) */
  kept: Record<string, string[]>;
  /** 옮긴(미리 보기면 옮길) 파일 — 관리 루트 기준 · NFC */
  moved: string[];
  failed: { file: string; why: string }[];
}

export function tidyDocs(root: string, { dryRun = false, trash = macTrash }: { dryRun?: boolean; trash?: (file: string) => void } = {}): TidyResult {
  const out: TidyResult = { kept: {}, moved: [], failed: [] };
  for (const place of PLACES) {
    const dir = path.join(root, place.dir);
    // 폴더가 없으면 관리 루트를 잘못 찾은 것 — 조용히 넘기지 않고 readdirSync 가 던지게 둔다
    const files = fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const nfc = e.name.normalize('NFC');
      const m = e.isFile() ? nfc.match(place.name) : null;
      return m ? [{ disk: e.name, nfc, version: m.slice(1, 4).map(Number) }] : [];
    });
    const id = (v: number[]) => `v${v.join('.')}`;
    const versions = [...new Map(files.map((f) => [id(f.version), f.version])).values()].sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2]);
    const keep = versions.slice(0, KEEP_VERSIONS).map(id);
    out.kept[place.dir] = keep;
    for (const f of files.filter((x) => !keep.includes(id(x.version))).sort((a, b) => a.nfc.localeCompare(b.nfc, 'en', { numeric: true }))) {
      const shown = `${place.dir}/${f.nfc}`;
      const full = path.join(dir, f.disk);
      try {
        if (!dryRun) {
          trash(full);
          if (fs.existsSync(full)) throw new Error('옮긴 뒤에도 그 자리에 있음');
        }
        out.moved.push(shown);
      } catch (e) {
        out.failed.push({ file: shown, why: e instanceof Error ? e.message : String(e) });
      }
    }
  }
  return out;
}
