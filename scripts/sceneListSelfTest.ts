/**
 * 기획서 그림 시험(v2.92.1 — `npm run scenelist:test`) — `scripts/lib/sceneList.ts`. 브라우저 · DB 를 쓰지 않는다(첫 import 는 모든 `:test` 와 같은 안전 줄).
 * 가짜 `docs/design-check`(`os.tmpdir()` 아래 `mkdtemp` · 끝나면 지움)로 · 휴지통은 가짜 폴더로 바꿔치기(진짜 휴지통은 건드리지 않음):
 * - 기본 장면 = 메뉴 화면 id 16개(기획요약 3절 장면 이름과 같음)
 * - `recordScenes`: 1440 그림을 버전 폴더 바로 아래 `scene-<id>.png` 로 복사 · 목록 값에 `/` 없음(AgentOffice 가 버리는 꼴이 아님)
 * - `mergeOlder`: 새 폴더에 없는 장면만 옛 폴더에서 · 옛 폴더 그대로 · 새 폴더에 있는 장면은 덮지 않음
 * - `pruneDesignChecks`: 복사해 합친 뒤 옛 버전 폴더만 통째로 휴지통으로(버전 꼴이 아닌 폴더 · 남길 폴더 그대로) · 남길 폴더가 없으면 아무것도 안 함
 * - 버전 차례는 숫자(v2.92.10 > v2.92.9)
 * - `npm run design:prune` 종료 코드: 지금 폴더가 없으면 가장 새 폴더를 남기고 옛것을 고름 · 0 / 버전 폴더가 없거나 하나 = 0 · 아무것도 안 바뀜 / 둘 다 있음 = 합치고 옛 폴더를 휴지통으로 · 0 / 옮기기 실패(읽기 전용) = 0 아님
 * - `shotDir` — `--shot` 에 폴더를 안 적으면 `docs/design-check/<지금 버전>`
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { CHANGELOG } from '../src/data/changelog';
import { mergeOlder, planScenes, pruneDesignChecks, readSceneList, recordScenes, SCENE_LIST_FILE, sceneFile, shotDir, versionDirs } from './lib/sceneList';

let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = '') {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? ` — ${detail}` : ''}`);
}

const PLAN = ['home', 'heatmap', 'ranking', 'market-brief', 'chart', 'compare', 'calendar', 'rules', 'swing', 'backtest', 'records', 'portfolio', 'settings-account', 'settings-app', 'settings-changelog'];
check('기본 장면 = 메뉴 화면 id 15개(기획요약 3절 장면 이름 · v2.93.0 asset 지움)', JSON.stringify([...planScenes()].sort()) === JSON.stringify([...PLAN].sort()), planScenes().join(','));

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'as-scenes-'));
const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'as-bin-'));
const toBin = (file: string) => fs.renameSync(file, path.join(bin, path.basename(file)));
try {
  const png = (dir: string, name: string, body: string) => {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, name), body);
    return path.join(dir, name);
  };
  // 옛 폴더 v2.92.9 — 장면 셋(home · chart · surge) · 그림 하나(surge)는 목록에만 있고 파일 없음
  const oldDir = path.join(root, 'v2.92.9');
  png(oldDir, sceneFile('home'), '옛 home');
  png(oldDir, sceneFile('chart'), '옛 chart');
  fs.writeFileSync(path.join(oldDir, SCENE_LIST_FILE), JSON.stringify({ home: sceneFile('home'), chart: sceneFile('chart'), surge: sceneFile('surge') }));
  // 새 폴더 v2.92.10 — 이번에 home 만 찍음
  const newDir = path.join(root, 'v2.92.10');
  const shot = png(path.join(newDir, '1440'), 'home.png', '새 home');
  const list = recordScenes(newDir, { home: shot });
  check('recordScenes — 1440 그림을 버전 폴더 바로 아래 scene-home.png 로 복사 · 목록 값에 / 없음', JSON.stringify(list) === JSON.stringify({ home: 'scene-home.png' }) && fs.readFileSync(path.join(newDir, 'scene-home.png'), 'utf8') === '새 home', JSON.stringify(list));
  check('버전 차례는 숫자(v2.92.10 > v2.92.9) · 버전 꼴 아닌 폴더 빼고', (fs.mkdirSync(path.join(root, '기타'), { recursive: true }), JSON.stringify(versionDirs(root)) === JSON.stringify(['v2.92.10', 'v2.92.9'])), versionDirs(root).join(','));
  const got = mergeOlder(root, 'v2.92.10', { trash: toBin });
  const merged = readSceneList(newDir);
  check('mergeOlder — 새 폴더에 없는 chart 만 가져옴(home 은 새 그림 그대로 · 파일 없는 surge 는 건너뜀) · 옛 폴더 그대로', got.join(',') === 'chart' && JSON.stringify(merged) === JSON.stringify({ chart: 'scene-chart.png', home: 'scene-home.png' }) && fs.readFileSync(path.join(newDir, 'scene-home.png'), 'utf8') === '새 home' && fs.existsSync(path.join(oldDir, sceneFile('chart'))), `${got} · ${JSON.stringify(merged)}`);
  // [v2.93.0] 메뉴에 없는 장면(지운 화면 asset) — 옛 폴더에 그림이 있어도 가져오지 않고 · 새 폴더 목록에 있으면 줄과 그림을 뺌
  png(oldDir, sceneFile('asset'), '옛 asset');
  png(newDir, sceneFile('asset'), '합쳐진 asset');
  fs.writeFileSync(path.join(oldDir, SCENE_LIST_FILE), JSON.stringify({ home: sceneFile('home'), chart: sceneFile('chart'), asset: sceneFile('asset') }));
  fs.writeFileSync(path.join(newDir, SCENE_LIST_FILE), JSON.stringify({ ...readSceneList(newDir), asset: sceneFile('asset') }));
  const got2 = mergeOlder(root, 'v2.92.10', { trash: toBin });
  check('[v2.93.0] mergeOlder — 메뉴에 없는 asset 은 가져오지 않음 · 새 폴더 목록 줄 · 그림을 뺌 · 옛 폴더 그대로', got2.length === 0 && !('asset' in readSceneList(newDir)) && !fs.existsSync(path.join(newDir, sceneFile('asset'))) && fs.existsSync(path.join(oldDir, sceneFile('asset'))), JSON.stringify({ got2, list: readSceneList(newDir) }));
  // 정리 — 옛 폴더에 새 장면 하나 더(compare) 두고 prune
  png(oldDir, sceneFile('compare'), '옛 compare');
  fs.writeFileSync(path.join(oldDir, SCENE_LIST_FILE), JSON.stringify({ home: sceneFile('home'), chart: sceneFile('chart'), compare: sceneFile('compare') }));
  const r = pruneDesignChecks(root, 'v2.92.10', toBin);
  check('pruneDesignChecks — 없는 장면(compare)을 복사해 합친 뒤 옛 버전 폴더만 휴지통으로 · 휴지통 안 폴더는 온전함(기타 폴더 · 남길 폴더 그대로)', r.merged.join(',') === 'compare' && r.removed.join(',') === 'v2.92.9' && !fs.existsSync(oldDir) && fs.readFileSync(path.join(bin, 'v2.92.9', sceneFile('compare')), 'utf8') === '옛 compare' && fs.existsSync(path.join(root, '기타')) && Object.keys(readSceneList(newDir)).sort().join(',') === 'chart,compare,home' && fs.existsSync(path.join(newDir, sceneFile('compare'))), JSON.stringify(r));
  const none = pruneDesignChecks(root, 'v9.9.9', toBin);
  check('남길 폴더가 없으면 아무것도 지우지 않음', none.removed.length === 0 && fs.existsSync(newDir));
  // 목록이 깨졌거나 경로 글자가 든 줄은 버림
  fs.writeFileSync(path.join(newDir, SCENE_LIST_FILE), '{깨짐');
  check('깨진 목록은 빈 목록', JSON.stringify(readSceneList(newDir)) === '{}');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
  fs.rmSync(bin, { recursive: true, force: true });
}
check('가짜 폴더 남지 않음', !fs.existsSync(root) && !fs.existsSync(bin));

// design:prune 종료 코드 — 가짜 폴더 넷(진짜 docs/design-check 는 건드리지 않는다 · DESIGN_ROOT · KEEP 로 가리킴)
const ROOT = path.resolve(import.meta.dirname, '..');
const tsx = path.join(ROOT, 'node_modules/.bin/tsx');
const prune = (designRoot: string, trashTo: string, ...args: string[]) =>
  spawnSync(tsx, [path.join(ROOT, 'scripts/designPrune.ts'), ...args], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, DESIGN_ROOT: designRoot, TRASH_TO: trashTo, KEEP: 'v2.92.10' } });
const tree = (dir: string): string[] =>
  fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true, encoding: 'utf8' }).map((f) => `${f}:${fs.statSync(path.join(dir, f)).isFile() ? fs.readFileSync(path.join(dir, f), 'utf8') : 'dir'}`).sort() : [];
const fake = fs.mkdtempSync(path.join(os.tmpdir(), 'as-prune-'));
try {
  const mk = (dir: string, scenes: string[]) => {
    fs.mkdirSync(dir, { recursive: true });
    for (const s of scenes) fs.writeFileSync(path.join(dir, sceneFile(s)), `${path.basename(dir)} ${s}`);
    fs.writeFileSync(path.join(dir, SCENE_LIST_FILE), JSON.stringify(Object.fromEntries(scenes.map((s) => [s, sceneFile(s)]))));
  };
  const mkBin = (n: string) => {
    const dir = path.join(fake, `bin-${n}`);
    fs.mkdirSync(dir);
    return dir;
  };
  // ① 지금 폴더(v2.92.10) 없음 · 옛 폴더 셋 → 가장 새 것(v2.92.9) 하나를 남기고 나머지를 고름 · 그림은 새것부터 합침
  const a = path.join(fake, 'a');
  mk(path.join(a, 'v2.91.10'), ['home', 'chart', 'compare']);
  mk(path.join(a, 'v2.92.2'), ['home', 'chart']);
  mk(path.join(a, 'v2.92.9'), ['home']);
  const binA = mkBin('a');
  const aBefore = tree(a);
  const dry = prune(a, binA, '--dry-run');
  check('design:prune ① --dry-run — 지금 폴더 없음 · 옛 폴더만 → 옛것 둘을 고름 · 아무것도 옮기지 않음', dry.status === 0 && dry.stdout.includes('휴지통으로 옮길 폴더 v2.92.2, v2.91.10') && JSON.stringify(tree(a)) === JSON.stringify(aBefore) && tree(binA).length === 0, `${dry.status} ${dry.stdout}${dry.stderr}`);
  const ra = prune(a, binA);
  check('design:prune ① 지금 폴더 없음 · 옛 폴더만 → 가장 새 것 하나만 남음 · 없는 장면은 새것부터 합침 · 종료 0', ra.status === 0 && versionDirs(a).join() === 'v2.92.9' && ['home:v2.92.9 home', 'chart:v2.92.2 chart', 'compare:v2.91.10 compare'].every((x) => fs.readFileSync(path.join(a, 'v2.92.9', sceneFile(x.split(':')[0])), 'utf8') === x.split(':')[1]) && Object.keys(readSceneList(path.join(a, 'v2.92.9'))).length === 3, `${ra.status} ${ra.stdout}${ra.stderr}`);
  check('design:prune ① 지우지 않음 — 옛 폴더 둘이 휴지통 자리에 내용 그대로', aBefore.filter((x) => !x.startsWith('v2.92.9')).every((x) => tree(binA).includes(x)), tree(binA).join(' '));
  const again = prune(a, binA);
  check('design:prune ① 한 번 더 → 「정리할 것 없음」 · 종료 0', again.status === 0 && again.stdout.includes('정리할 것 없음') && versionDirs(a).join() === 'v2.92.9', `${again.status} ${again.stdout}${again.stderr}`);
  // ② 둘 다 없음(빈 폴더 · 폴더 자체 없음) → 종료 0
  const b = path.join(fake, 'b');
  fs.mkdirSync(b);
  const rb = prune(b, fake);
  const rb2 = prune(path.join(fake, 'nope'), fake);
  check('design:prune ② 둘 다 없음 → 종료 0 · 「정리할 것 없음」 · 아무것도 만들지 않음', rb.status === 0 && rb.stdout.includes('정리할 것 없음') && tree(b).length === 0 && rb2.status === 0 && !fs.existsSync(path.join(fake, 'nope')), `${rb.status} ${rb.stdout}${rb.stderr} / ${rb2.status} ${rb2.stderr}`);
  // ③ 둘 다 있음 → 합치고 옛 폴더를 휴지통으로 · 종료 0
  const c = path.join(fake, 'c');
  mk(path.join(c, 'v2.92.9'), ['home', 'chart']);
  mk(path.join(c, 'v2.92.10'), ['home']);
  const rc = prune(c, mkBin('c'));
  check('design:prune ③ 둘 다 있음 → 없는 장면(chart) 합치고 옛 폴더 휴지통으로 · 종료 0', rc.status === 0 && fs.existsSync(path.join(fake, 'bin-c', 'v2.92.9', sceneFile('chart'))) && !fs.existsSync(path.join(c, 'v2.92.9')) && Object.keys(readSceneList(path.join(c, 'v2.92.10'))).sort().join(',') === 'chart,home' && fs.readFileSync(path.join(c, 'v2.92.10', sceneFile('home')), 'utf8') === 'v2.92.10 home', `${rc.status} ${rc.stdout}${rc.stderr}`);
  // ④ 옮기기 실패(읽기 전용 가짜 폴더) → 0 이 아닌 종료
  const d = path.join(fake, 'd');
  mk(path.join(d, 'v2.92.9'), ['home']);
  mk(path.join(d, 'v2.92.10'), ['home']);
  fs.chmodSync(d, 0o555);
  let rd;
  try {
    rd = prune(d, mkBin('d'));
  } finally {
    fs.chmodSync(d, 0o755);
  }
  check('design:prune ④ 옮기기 실패(읽기 전용 폴더) → 0 이 아닌 종료 · 「실패」 한 줄', rd.status !== 0 && rd.status !== null && rd.stderr.includes('실패') && fs.existsSync(path.join(d, 'v2.92.9')), `${rd.status} ${rd.stdout}${rd.stderr}`);
} finally {
  fs.rmSync(fake, { recursive: true, force: true });
}
check('가짜 폴더(design:prune) 남지 않음', !fs.existsSync(fake));

// 화면 시험 `--shot` 사진 자리
const shotDefault = path.resolve(ROOT, '../../docs/design-check', CHANGELOG[0].version);
check('--shot — 폴더를 안 적으면 docs/design-check/<지금 버전> · 적으면 그 폴더 · 없으면 찍지 않음', shotDir(['--shot']) === shotDefault && shotDir(['--shot', '--only', 'x']) === shotDefault && shotDir(['--shot', '/x']) === '/x' && shotDir([]) === null, String(shotDir(['--shot'])));

console.log(`\n장면목록 시험 — 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
