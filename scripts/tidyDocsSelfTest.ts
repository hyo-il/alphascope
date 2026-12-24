/**
 * 문서 정리 시험(`npm run tidydocs:test`) — `scripts/lib/tidyDocs.ts` · `scripts/tidyDocs.ts`. 브라우저 · DB 를 쓰지 않는다.
 * 가짜 관리 루트(`os.tmpdir()` 아래 `mkdtemp` · 끝나면 지움)에 NFC · NFD 이름을 섞어 두고, 휴지통은 가짜 폴더로 바꿔치기한다(진짜 휴지통 · 진짜 문서는 건드리지 않음).
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { tidyDocs } from './lib/tidyDocs';

let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = '') {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? ` — ${detail}` : ''}`);
}

const base = fs.mkdtempSync(path.join(os.tmpdir(), 'as-tidydocs-'));
try {
  const root = path.join(base, 'root');
  const bin = path.join(base, 'trash');
  fs.mkdirSync(bin);
  const has = (rel: string) => fs.existsSync(path.join(root, rel));
  const put = (rel: string, form: 'NFC' | 'NFD' = 'NFC') => {
    const file = path.join(root, path.dirname(rel), path.basename(rel).normalize(form));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, rel);
  };
  const toBin = (file: string) => fs.renameSync(file, path.join(bin, path.basename(file).normalize('NFC')));

  // 버전 다섯(v2.94.8 ~ v2.95.1) — 옛것은 iCloud 가 되살린 모양(NFD) · 남을 v2.94.10 도 NFD
  const old = ['v2.94.8', 'v2.94.9'];
  const recent = ['v2.94.10', 'v2.95.0', 'v2.95.1'];
  const names = (v: string) => [`prompts/${v}_claude_code_prompt.md`, `prompts/raw/${v}_원본.md`, `docs/보고/${v}_보고.md`];
  for (const v of old) for (const n of names(v)) put(n, 'NFD');
  for (const v of recent) for (const n of names(v)) put(n, v === 'v2.94.10' ? 'NFD' : 'NFC');
  // 딸린 것 — 그 버전과 함께 셈(버전 수를 늘리지 않음)
  const oldExtra = ['prompts/v2.94.9-2차_claude_code_prompt.md', 'prompts/raw/v2.94.9-2차_원본.md', 'docs/보고/v2.94.9_보고_2.md', 'docs/보고/v2.94.9_배포확인_보고.md'];
  const newExtra = ['docs/보고/v2.95.1_보고_2.md', 'docs/보고/v2.95.1_배포확인_보고.md'];
  for (const n of oldExtra) put(n, 'NFD');
  for (const n of newExtra) put(n);
  // 이름 꼴이 다른 것 · 다른 폴더 · 폴더 · 링크 — 늘 그대로
  const others = ['prompts/메모.md', 'prompts/v1.0.0_메모.md', 'prompts/raw/v1.0.0_원본.txt', 'docs/보고/v1.0.0_보고.md.bak', 'docs/일지/v1.0.0_보고.md', 'v1.0.0_보고.md'];
  for (const n of others) put(n);
  fs.mkdirSync(path.join(root, 'docs/보고/v1.0.1_보고.md'));
  fs.symlinkSync(path.join(root, 'prompts/메모.md'), path.join(root, 'docs/보고/v1.0.2_보고.md'));
  const untouched = [...others, 'docs/보고/v1.0.1_보고.md', 'docs/보고/v1.0.2_보고.md'];

  const goes = [...old.flatMap(names), ...oldExtra].sort();
  const stays = [...recent.flatMap(names), ...newExtra, ...untouched];
  const same = (a: string[], b: string[]) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

  // 미리 보기
  let called = 0;
  const dry = tidyDocs(root, { dryRun: true, trash: () => void called++ });
  check('--dry-run — 옮길 목록 10개만 내고 아무것도 옮기지 않음(휴지통 부르기 0)', same(dry.moved, goes) && called === 0 && [...goes, ...stays].every(has), JSON.stringify(dry));
  const cli = spawnSync('npx', ['tsx', 'scripts/tidyDocs.ts', '--dry-run'], { encoding: 'utf8', env: { ...process.env, TIDY_DOCS_ROOT: root } });
  check('명령 `tidy:docs -- --dry-run` — 종료 0 · 「옮길 것 10개」 · 파일 그대로', cli.status === 0 && cli.stdout.includes('옮길 것 10개') && [...goes, ...stays].every(has), `${cli.status} ${cli.stdout}${cli.stderr}`);

  // 휴지통 실패 — 지우지 않고 알림
  const bad = tidyDocs(root, { trash: () => { throw new Error('휴지통 없음'); } });
  check('휴지통 이동 실패 — 파일은 그 자리에 · failed 10개 · moved 0', bad.moved.length === 0 && bad.failed.length === 10 && bad.failed[0].why === '휴지통 없음' && goes.every(has), JSON.stringify(bad));

  // 진짜 정리(가짜 휴지통)
  const r = tidyDocs(root, { trash: toBin });
  check('NFD 이름도 같은 꼴로 셈 — 옛 두 버전 10개(딸린 요지 · 보고 포함)가 옮겨짐 · 실패 0', same(r.moved, goes) && r.failed.length === 0 && !goes.some(has), JSON.stringify(r));
  check('지우지 않음 — 옮긴 10개가 모두 휴지통 자리에 내용 그대로', goes.every((g) => fs.existsSync(path.join(bin, path.basename(g))) && fs.readFileSync(path.join(bin, path.basename(g)), 'utf8') === g));
  check('최근 3개 버전만 남음 · 버전 순은 숫자(v2.94.10 > v2.94.9) — 세 폴더 모두', Object.keys(r.kept).length === 3 && Object.values(r.kept).every((k) => k.join() === 'v2.95.1,v2.95.0,v2.94.10'), JSON.stringify(r.kept));
  check('남길 버전의 파일 · 다른 이름 · 다른 폴더 · 폴더 · 링크는 그대로', stays.every(has), stays.filter((s) => !has(s)).join(', '));
  const again = tidyDocs(root, { trash: toBin });
  check('한 번 더 — 정리할 것 없음', again.moved.length === 0 && again.failed.length === 0, JSON.stringify(again));

  const nope = spawnSync('npx', ['tsx', 'scripts/tidyDocs.ts', '--dry-run'], { encoding: 'utf8', env: { ...process.env, TIDY_DOCS_ROOT: path.join(base, 'nope') } });
  check('관리 루트를 못 찾으면 종료 1 · 「실패」', nope.status === 1 && nope.stderr.includes('실패'), `${nope.status} ${nope.stdout}${nope.stderr}`);
} finally {
  fs.rmSync(base, { recursive: true, force: true });
}
check('가짜 폴더 남지 않음', !fs.existsSync(base));

console.log(`\n문서 정리 시험 — 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
