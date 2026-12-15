/**
 * 기획서 그림 시험(v2.92.1 — `npm run scenelist:test`) — `scripts/lib/sceneList.ts`. 브라우저 · DB 를 쓰지 않는다(첫 import 는 모든 `:test` 와 같은 안전 줄).
 * 가짜 `docs/design-check`(`os.tmpdir()` 아래 `mkdtemp` · 끝나면 지움)로:
 * - 기본 장면 = 메뉴 화면 id 16개(기획요약 3절 장면 이름과 같음)
 * - `recordScenes`: 1440 그림을 버전 폴더 바로 아래 `scene-<id>.png` 로 복사 · 목록 값에 `/` 없음(AgentOffice 가 버리는 꼴이 아님)
 * - `mergeOlder(copy)`: 새 폴더에 없는 장면만 옛 폴더에서 · 옛 폴더 그대로 · 새 폴더에 있는 장면은 덮지 않음
 * - `pruneDesignChecks`: 옮겨 합친 뒤 옛 버전 폴더만 지움(버전 꼴이 아닌 폴더 · 남길 폴더 그대로) · 남길 폴더가 없으면 아무것도 안 함
 * - 버전 차례는 숫자(v2.92.10 > v2.92.9)
 * - `npm run design:prune` 종료 코드(v2.92.4): 지금 폴더 없음 · 둘 다 없음 = 0 · 아무것도 안 바뀜 / 둘 다 있음 = 합치고 옛 폴더 지움 · 0 / 지우기 실패(읽기 전용) = 0 아님
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { mergeOlder, planScenes, pruneDesignChecks, readSceneList, recordScenes, SCENE_LIST_FILE, sceneFile, versionDirs } from './lib/sceneList';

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
  const got = mergeOlder(root, 'v2.92.10', 'copy');
  const merged = readSceneList(newDir);
  check('mergeOlder(copy) — 새 폴더에 없는 chart 만 가져옴(home 은 새 그림 그대로 · 파일 없는 surge 는 건너뜀) · 옛 폴더 그대로', got.join(',') === 'chart' && JSON.stringify(merged) === JSON.stringify({ chart: 'scene-chart.png', home: 'scene-home.png' }) && fs.readFileSync(path.join(newDir, 'scene-home.png'), 'utf8') === '새 home' && fs.existsSync(path.join(oldDir, sceneFile('chart'))), `${got} · ${JSON.stringify(merged)}`);
  // [v2.93.0] 메뉴에 없는 장면(지운 화면 asset) — 옛 폴더에 그림이 있어도 가져오지 않고 · 새 폴더 목록에 있으면 줄과 그림을 뺌
  png(oldDir, sceneFile('asset'), '옛 asset');
  png(newDir, sceneFile('asset'), '합쳐진 asset');
  fs.writeFileSync(path.join(oldDir, SCENE_LIST_FILE), JSON.stringify({ home: sceneFile('home'), chart: sceneFile('chart'), asset: sceneFile('asset') }));
  fs.writeFileSync(path.join(newDir, SCENE_LIST_FILE), JSON.stringify({ ...readSceneList(newDir), asset: sceneFile('asset') }));
  const got2 = mergeOlder(root, 'v2.92.10', 'copy');
  check('[v2.93.0] mergeOlder — 메뉴에 없는 asset 은 가져오지 않음 · 새 폴더 목록 줄 · 그림을 뺌 · 옛 폴더 그대로', got2.length === 0 && !('asset' in readSceneList(newDir)) && !fs.existsSync(path.join(newDir, sceneFile('asset'))) && fs.existsSync(path.join(oldDir, sceneFile('asset'))), JSON.stringify({ got2, list: readSceneList(newDir) }));
  // 정리 — 옛 폴더에 새 장면 하나 더(compare) 두고 prune
  png(oldDir, sceneFile('compare'), '옛 compare');
  fs.writeFileSync(path.join(oldDir, SCENE_LIST_FILE), JSON.stringify({ home: sceneFile('home'), chart: sceneFile('chart'), compare: sceneFile('compare') }));
  const r = pruneDesignChecks(root, 'v2.92.10');
  check('pruneDesignChecks — 없는 장면(compare)을 옮겨 합친 뒤 옛 버전 폴더만 지움(기타 폴더 · 남길 폴더 그대로)', r.merged.join(',') === 'compare' && r.removed.join(',') === 'v2.92.9' && !fs.existsSync(oldDir) && fs.existsSync(path.join(root, '기타')) && Object.keys(readSceneList(newDir)).sort().join(',') === 'chart,compare,home' && fs.existsSync(path.join(newDir, sceneFile('compare'))), JSON.stringify(r));
  const none = pruneDesignChecks(root, 'v9.9.9');
  check('남길 폴더가 없으면 아무것도 지우지 않음', none.removed.length === 0 && fs.existsSync(newDir));
  // 목록이 깨졌거나 경로 글자가 든 줄은 버림
  fs.writeFileSync(path.join(newDir, SCENE_LIST_FILE), '{깨짐');
  check('깨진 목록은 빈 목록', JSON.stringify(readSceneList(newDir)) === '{}');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
check('가짜 폴더 남지 않음', !fs.existsSync(root));

// design:prune 종료 코드 — 가짜 폴더 넷(진짜 docs/design-check 는 건드리지 않는다 · DESIGN_ROOT · KEEP 로 가리킴)
const ROOT = path.resolve(import.meta.dirname, '..');
const tsx = path.join(ROOT, 'node_modules/.bin/tsx');
const prune = (designRoot: string) =>
  spawnSync(tsx, [path.join(ROOT, 'scripts/designPrune.ts')], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, DESIGN_ROOT: designRoot, KEEP: 'v2.92.10' } });
const tree = (dir: string): string[] =>
  fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true, encoding: 'utf8' }).map((f) => `${f}:${fs.statSync(path.join(dir, f)).isFile() ? fs.readFileSync(path.join(dir, f), 'utf8') : 'dir'}`).sort() : [];
const fake = fs.mkdtempSync(path.join(os.tmpdir(), 'as-prune-'));
try {
  const mk = (dir: string, scenes: string[]) => {
    fs.mkdirSync(dir, { recursive: true });
    for (const s of scenes) fs.writeFileSync(path.join(dir, sceneFile(s)), `${path.basename(dir)} ${s}`);
    fs.writeFileSync(path.join(dir, SCENE_LIST_FILE), JSON.stringify(Object.fromEntries(scenes.map((s) => [s, sceneFile(s)]))));
  };
  // ① 지금 폴더 없음 · 옛 폴더 있음 → 종료 0 · 옛 폴더 그대로
  const a = path.join(fake, 'a');
  mk(path.join(a, 'v2.92.9'), ['home', 'chart']);
  const aBefore = tree(a);
  const ra = prune(a);
  check('design:prune ① 지금 폴더 없음 · 옛 폴더 있음 → 종료 0 · 「정리할 것 없음」 · 옛 폴더 그대로', ra.status === 0 && ra.stdout.includes('정리할 것 없음') && JSON.stringify(tree(a)) === JSON.stringify(aBefore), `${ra.status} ${ra.stdout}${ra.stderr}`);
  // ② 둘 다 없음(빈 폴더 · 폴더 자체 없음) → 종료 0
  const b = path.join(fake, 'b');
  fs.mkdirSync(b);
  const rb = prune(b);
  const rb2 = prune(path.join(fake, 'nope'));
  check('design:prune ② 둘 다 없음 → 종료 0 · 「정리할 것 없음」 · 아무것도 만들지 않음', rb.status === 0 && rb.stdout.includes('정리할 것 없음') && tree(b).length === 0 && rb2.status === 0 && !fs.existsSync(path.join(fake, 'nope')), `${rb.status} ${rb.stdout}${rb.stderr} / ${rb2.status} ${rb2.stderr}`);
  // ③ 둘 다 있음 → 합치고 옛 폴더 지움 · 종료 0
  const c = path.join(fake, 'c');
  mk(path.join(c, 'v2.92.9'), ['home', 'chart']);
  mk(path.join(c, 'v2.92.10'), ['home']);
  const rc = prune(c);
  check('design:prune ③ 둘 다 있음 → 없는 장면(chart) 합치고 옛 폴더 지움 · 종료 0', rc.status === 0 && !fs.existsSync(path.join(c, 'v2.92.9')) && Object.keys(readSceneList(path.join(c, 'v2.92.10'))).sort().join(',') === 'chart,home' && fs.readFileSync(path.join(c, 'v2.92.10', sceneFile('home')), 'utf8') === 'v2.92.10 home', `${rc.status} ${rc.stdout}${rc.stderr}`);
  // ④ 지우기 실패(읽기 전용 가짜 폴더) → 0 이 아닌 종료
  const d = path.join(fake, 'd');
  mk(path.join(d, 'v2.92.9'), ['home']);
  mk(path.join(d, 'v2.92.10'), ['home']);
  fs.chmodSync(d, 0o555);
  let rd;
  try {
    rd = prune(d);
  } finally {
    fs.chmodSync(d, 0o755);
  }
  check('design:prune ④ 지우기 실패(읽기 전용 폴더) → 0 이 아닌 종료 · 「실패」 한 줄', rd.status !== 0 && rd.status !== null && rd.stderr.includes('실패') && fs.existsSync(path.join(d, 'v2.92.9')), `${rd.status} ${rd.stdout}${rd.stderr}`);
} finally {
  fs.rmSync(fake, { recursive: true, force: true });
}
check('가짜 폴더(design:prune) 남지 않음', !fs.existsSync(fake));

console.log(`\n장면목록 시험 — 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
