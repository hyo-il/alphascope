/**
 * 화면 하나 지우기 시험(v2.93.0 · 자산 관리를 AssetNote 앱으로 옮겨 지움) — `npm run removal:test` · ⚠️ `DB_PATH=<사본>` 으로만 돈다.
 *
 * [v2.93.0-1] `src` · `server` · `scripts` · `python` · `deploy` 에서 「asset · 자산」 이 든 파일 = 아래 남긴 목록(파일마다 까닭) — 더도 덜도 아님
 * [v2.93.0-3] 설정 줄 정리 — 임시 DB(사본 폴더 안 새 파일)에 `asset.*` 와 다른 키를 넣고 서버 DB 열기(`getDb` → `migrate`)를
 *            자식 프로세스로 두 번: `asset.*` 0 · 다른 키 그대로 · 첫 번째 로그는 개수 한 줄만 · 두 번째는 로그 없음 · 오류 0
 * [v2.93.0-4] `git diff 4518536..HEAD -- db server` 에 `DROP` 0
 * [v2.93.0-7] `git diff 4518536.. -- server/rules server/autoTrading server/buyJudge` 0줄(작업 트리 포함)
 * 그 밖 — 기기 기억 정리(`clearRemovedStorage`)는 있는 7개만 지우고 다른 키는 그대로 · 옛 주소 `asset` 은 홈으로(`LEGACY_ROUTES`)
 * 옛 주소 화면(`#/asset` · `#/asset/rebalance` → 홈)은 `desktop:test` 장면 「frame/옛 주소 → 홈 3 · 4」 가 본다.
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { clearRemovedStorage, REMOVED_STORAGE_KEYS } from '../src/services/removedStorage';

const root = path.resolve(import.meta.dirname, '..');
const BASE = '4518536';
let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = '') {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? ` — ${detail}` : ''}`);
}
const git = (args: string[]) => execFileSync('git', ['-c', 'core.quotepath=false', ...args], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

// ── [v2.93.0-1] 남은 파일 = 남긴 목록 ──
{
  /** 남긴 파일 → 까닭. 지운 화면을 가리키는 것은 옛 주소 처리 · 설정 줄 정리 · 기기 기억 정리 · 업데이트 내역 문구 · 지난 기록뿐 */
  const KEEP: Record<string, string> = {
    // 지운 기능의 뒷정리(지시서가 남기라고 한 것)
    'src/hooks/useHashRoute.ts': '옛 주소 #/asset → 홈',
    'src/types/nav.ts': '메뉴 묶음 주석(지운 메뉴 기록)',
    'src/services/removedStorage.ts': '기기 기억 alphascope.asset.* 정리',
    'server/db.ts': '설정 줄 asset.* 정리 · 표 정의 주석',
    'src/data/changelog.ts': '업데이트 내역 문구(지난 버전 기록)',
    'scripts/lib/desktopScenes.ts': '옛 주소 → 홈 장면',
    'scripts/lib/sceneList.ts': '기획서 그림 합치기에서 지운 화면(asset) 장면을 빼는 까닭 주석',
    'scripts/sceneListSelfTest.ts': '지운 화면(asset) 장면을 가져오지 않는지 확인',
    'scripts/removalSelfTest.ts': '이 시험',
    'scripts/designRulesSelfTest.ts': '지난 차수 범위 기록(그 커밋 속 파일 — git show 로 읽음)',
    'scripts/tidySelfTest.ts': '지운 이름이 다시 쓰이지 않는지 보는 확인',
    // 같은 낱말 · 다른 뜻(지운 기능과 관계없음)
    'src/types/marketBrief.ts': '오늘 시황 지수 · 매크로 값(BriefAsset)',
    'src/utils/marketBrief.ts': '오늘 시황 지수 이름',
    'src/components/marketBrief/BriefBody.tsx': '오늘 시황 지수 값',
    'src/components/marketBrief/MarketDataCard.tsx': '오늘 시황 지수 값',
    'src/components/marketBrief/RegimeCard.tsx': '오늘 시황 「위험 자산」 문구',
    'server/marketBrief/collect.ts': '오늘 시황 지수 받기',
    'server/marketBrief/directionCheck.ts': '오늘 시황 지수 방향',
    'server/marketBrief/prompt.ts': '오늘 시황 프롬프트(지수 · 패시브 자산)',
    'server/marketBrief/service.ts': '오늘 시황 지수 값',
    'python/market_brief.py': '오늘 시황 지수 목록',
    'scripts/marketBriefSelfTest.ts': '오늘 시황 시험',
    'scripts/marketBriefPyTest.py': '오늘 시황 시험',
    'scripts/fixtures/marketBrief/screenSample.ts': '오늘 시황 견본',
    'python/fundamentals.py': '재무제표 Total Assets · ROA',
    'src/components/company/FinancialStatements.tsx': '재무제표 총자산 · 현금성자산',
    'scripts/fixtures/mobileChart/api.json': '재무제표 견본 Total Assets',
    'scripts/fixtures/mobileTable/api.json': '재무제표 견본 Total Assets',
    'server/autoTrading/sizing.ts': '모의 계좌 총자산 비중',
    'server/autoTrading/ruleBacktest.ts': '백테스트 자산 곡선',
    'server/autoTrading/ruleResearch.ts': '백테스트 자산 곡선',
    'src/types/autoTrading.ts': '모의 계좌 총자산 비중',
    'src/types/backtest.ts': '백테스트 자산 곡선',
    'src/utils/drawdown.ts': '자산 곡선 낙폭',
    'src/data/indicatorHelp.ts': '낙폭 설명',
    'src/components/paper-trading/AutoTradeSettings.tsx': '총자산 비중 문구',
    'src/services/analysis/prompts.ts': '분석 프롬프트 총자산 비중',
    'server/gemini/agents.ts': '분석 응답 총자산 비중',
    'src/components/rules/RuleDialog.tsx': '논문 이름(Tactical Asset Allocation)',
    'scripts/autoTradingSelfTest.ts': '총자산 비중 주석',
    'scripts/cashFlowSelfTest.ts': '총자산 비중 주석',
    'src/services/toss/account.ts': '토스 호출 묶음 이름 ASSET(보유 종목 조회)',
    'src/utils/constants.ts': '토스 호출 한도 ASSET',
    'server/data/universe.json': '종목 이름(Mirae Asset)',
    'deploy/nginx-alphascope.conf': '화면 파일 폴더 /assets/',
    'deploy/README.md': '화면 파일 폴더 /assets/',
    'scripts/deploySelfTest.ts': '화면 파일 폴더 /assets/',
    'scripts/fixtures/nginx-alphascope-443.conf': '화면 파일 폴더 /assets/',
    'scripts/fixtures/nginx-alphascope-8080.conf': '화면 파일 폴더 /assets/',
  };
  // git 이 아는 파일(새로 더한 파일 포함 · 무시하는 파일 제외) — `git grep -il` = `rg -il` 과 같은 범위
  const r = spawnSync('git', ['-c', 'core.quotepath=false', 'grep', '--untracked', '-ilE', 'asset|자산', '--', 'src', 'server', 'scripts', 'python', 'deploy'], { cwd: root, encoding: 'utf8' });
  const found = (r.stdout ?? '').split('\n').filter(Boolean).sort();
  const extra = found.filter((f) => !(f in KEEP));
  const gone = Object.keys(KEEP).filter((f) => !found.includes(f));
  check(`[v2.93.0-1] 「asset · 자산」 이 든 파일 ${found.length}개 = 남긴 목록 ${Object.keys(KEEP).length}개(파일마다 까닭)`, r.status === 0 && extra.length === 0 && gone.length === 0, `더 있음: ${extra.join(', ')} · 목록에만: ${gone.join(', ')}`);
  const assetFiles = git(['ls-files', '--', 'src/components/asset', 'server/asset', 'scripts/fixtures/asset', 'src/types/asset.ts', 'src/hooks/useAssetIdleLock.ts']).trim();
  check('[v2.93.0-1] 지운 폴더 · 파일 없음(화면 · 서버 · 견본 · 타입 · 잠금 훅)', assetFiles === '', assetFiles);
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
  const scripts = Object.keys(pkg.scripts).filter((k) => /asset/i.test(k) || /asset/i.test(pkg.scripts[k]));
  check('[v2.93.0-1] package.json 명령에 asset 0', scripts.length === 0, scripts.join(', '));
}

// ── 기기 기억 정리 · 옛 주소 ──
{
  const m = new Map<string, string>([...REMOVED_STORAGE_KEYS.slice(0, 3).map((k) => [k, '1'] as [string, string]), ['alphascope.theme', 'dark'], ['other', 'x']]);
  const store = { getItem: (k: string) => m.get(k) ?? null, removeItem: (k: string) => void m.delete(k) } as unknown as Storage;
  const n1 = clearRemovedStorage(store);
  const n2 = clearRemovedStorage(store);
  check(`기기 기억 정리 — 7개 이름 모두 alphascope.asset. · 있는 3개만 지움(${n1}) · 두 번째 0(${n2}) · 다른 키 그대로`, REMOVED_STORAGE_KEYS.length === 7 && REMOVED_STORAGE_KEYS.every((k) => k.startsWith('alphascope.asset.')) && n1 === 3 && n2 === 0 && m.get('alphascope.theme') === 'dark' && m.get('other') === 'x' && m.size === 2, JSON.stringify([...m]));
  const route = fs.readFileSync(path.join(root, 'src/hooks/useHashRoute.ts'), 'utf8');
  const nav = fs.readFileSync(path.join(root, 'src/types/nav.ts'), 'utf8');
  check("옛 주소 asset → 홈(LEGACY_ROUTES 'asset': { goHome: true }) · 메뉴 page id 에 asset 없음", /'asset': \{ goHome: true \}/.test(route) && !/'asset'/.test(nav), '');
}

// ── [v2.93.0-3] 설정 줄 정리 — 자식 프로세스 두 번 ──
{
  const dir = path.dirname(path.resolve(root, process.env.DB_PATH!));
  const tmp = path.join(dir, `removal-${process.pid}.db`);
  for (const f of [tmp, `${tmp}-wal`, `${tmp}-shm`]) fs.rmSync(f, { force: true });
  const seed = new Database(tmp);
  seed.exec('CREATE TABLE app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
  const put = seed.prepare('INSERT INTO app_settings (key, value) VALUES (?, ?)');
  for (const [k, v] of [['asset.passwordHash', 'h'], ['asset.lockMinutes', '30'], ['asset.targetRatio', '{}'], ['home.page', 'explore'], ['Asset.upper', 'u'], ['assetx', 'y']]) put.run(k, v);
  seed.close();
  const child = `import { getDb } from './server/db.ts'; const db = getDb(); console.log('KEYS=' + JSON.stringify(db.prepare('SELECT key FROM app_settings ORDER BY key').all().map((r) => r.key)));`;
  const run = () => spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', child], { cwd: root, encoding: 'utf8', env: { ...process.env, DB_PATH: tmp } });
  const a = run();
  const b = run();
  const keysOf = (out: string) => JSON.parse(/KEYS=(.*)/.exec(out)?.[1] ?? '[]') as string[];
  const logA = a.stdout.split('\n').filter((l) => l.includes('자산'));
  const logB = b.stdout.split('\n').filter((l) => l.includes('자산'));
  const want = ['Asset.upper', 'assetx', 'home.page'];
  check(`[v2.93.0-3] 첫 번째 — asset.* 3줄 지움 · 다른 키 그대로(${keysOf(a.stdout).filter((k) => want.includes(k)).length}/${want.length}) · 오류 0`, a.status === 0 && keysOf(a.stdout).filter((k) => k.startsWith('asset.')).length === 0 && want.every((k) => keysOf(a.stdout).includes(k)) && a.stderr.trim() === '', `${a.status} · ${a.stdout.slice(0, 300)} · ${a.stderr.slice(0, 300)}`);
  check('[v2.93.0-3] 첫 번째 로그는 개수 한 줄만(「[db] 지운 자산 설정 줄 3」 — 키 · 값 없음)', logA.length === 1 && logA[0].trim() === '[db] 지운 자산 설정 줄 3', JSON.stringify(logA));
  check('[v2.93.0-3] 두 번째 — 오류 0 · 지울 것 없어 로그 없음 · 키 그대로', b.status === 0 && b.stderr.trim() === '' && logB.length === 0 && JSON.stringify(keysOf(b.stdout)) === JSON.stringify(keysOf(a.stdout)), `${b.status} · ${b.stderr.slice(0, 300)} · ${JSON.stringify(logB)}`);
  for (const f of [tmp, `${tmp}-wal`, `${tmp}-shm`]) fs.rmSync(f, { force: true });
}

// ── [v2.93.0-4] DROP 0 · [v2.93.0-7] 매매 경로 0줄 ──
{
  const added = git(['diff', '-U0', `${BASE}..HEAD`, '--', 'db', 'server']).split('\n').filter((l) => l.startsWith('+') && /\bDROP\b/i.test(l));
  const work = git(['diff', '-U0', BASE, '--', 'db', 'server']).split('\n').filter((l) => l.startsWith('+') && /\bDROP\b/i.test(l));
  check(`[v2.93.0-4] ${BASE}.. 의 db · server 에 더한 DROP 0(커밋 · 작업 트리)`, added.length === 0 && work.length === 0, [...added, ...work].join(' | '));
  const trade = git(['diff', '--stat', BASE, '--', 'server/rules', 'server/autoTrading', 'server/buyJudge']).trim();
  check(`[v2.93.0-7] ${BASE}.. server/rules · server/autoTrading · server/buyJudge 바뀐 줄 0(작업 트리 포함)`, trade === '', trade);
}

console.log(`\n결과: 통과 ${pass} · 실패 ${fail}`);
process.exit(fail === 0 ? 0 : 1);
