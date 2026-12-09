/**
 * 실제 테스트 데이터 지우기(한 번 쓰는 명령 `testdata:clear` · v2.92.4) 시험 — `npm run testdataclear:test` · ⚠️ `DB_PATH=<사본>` 으로만 돈다(맨 첫 import).
 *
 * 지시서 「꼭 지킬 동작」 6줄:
 * 1. 보기만(인수 없음) — DB 파일 해시 그대로
 * 2. --yes 뒤 — 지운 표 0줄 · 계좌는 남음(현금 = 초기 자금 · 보유 0 · 자동매매 끔 · 규칙 · 종목 설정 그대로)
 * 3. 남기는 표 — 표마다 줄 수 · 내용 해시가 지우기 전과 같음(`gemini_settings` 는 지운 키 · 켬 칸 밖 그대로)
 * 4. 맥 사용자 DB 원본 경로면 멈춤(보기만으로 부른다 — 혹시 뚫려도 읽기 전용)
 * 5. 출력에 금액 · 종목 · 가격 0
 * 6. 앱 코드 0줄 — `git diff 57d0703 -- server src python db` 0줄
 * 사본을 다시 이 시험의 작업 폴더(사본 옆)로 복사하고 만든 값만 넣는다 — 사본 · 사용자 DB 는 건드리지 않는다.
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { parse } from 'dotenv';
import { CLEAR_SETTING_KEYS, CLEAR_TABLES, dbPathProblem } from './clearTestData_v2_92_4';

let pass = 0;
let fail = 0;
const check = (name: string, ok: boolean, detail = '') => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? ` — ${detail}` : ''}`);
};

const root = path.resolve(import.meta.dirname, '..');
const work = fs.mkdtempSync(path.join(path.dirname(path.resolve(process.env.DB_PATH!)), 'as-testdataclear-'));
const file = path.join(work, 'clear.db');
fs.copyFileSync(process.env.DB_PATH!, file);
const sha = () => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
// 맥 사본은 옛 모양일 수 있다 — 운영 DB 처럼 앱이 한 번 연 모양(schema + migrate + Gemini 표)으로 먼저 맞춘다
{
  const r = spawnSync(process.execPath, ['--import', 'tsx', '-e', "const m = await import('./server/gemini/store.ts'); m.readSetting('x', null); process.exit(0);"], {
    cwd: root,
    env: { ...process.env, DB_PATH: file },
    encoding: 'utf8',
  });
  if (r.status !== 0) throw new Error(`사본 모양 맞추기 실패: ${r.stderr}`);
}

// 금액 · 가격 · 종목은 눈에 띄는 값으로 — 출력에 하나라도 나오면 안 된다
const MONEY = ['12345678', '12,345,678', '7654321', '7,654,321', '432.19', '98765'];
const SYM = 'ZQXTEST';
const KEEP_SETTING = { key: 'buyJudge.symbols', value: JSON.stringify([SYM]) };

{
  const w = new Database(file);
  w.pragma('foreign_keys = OFF');
  w.exec(fs.readFileSync(path.join(root, 'db/schema.sql'), 'utf8'));
  w.exec(`CREATE TABLE IF NOT EXISTS gemini_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
  for (const t of [...CLEAR_TABLES, 'paper_accounts']) w.exec(`DELETE FROM ${t}`);
  w.exec(`DELETE FROM gemini_settings WHERE key LIKE 'autoTrading.%'`);
  const now = '2026-12-01T00:00:00Z';
  // 계좌 둘 — 현금이 초기 자금과 다름(거래한 뒤)
  const acc = w.prepare(`INSERT INTO paper_accounts (id, name, initial_balance, current_cash, currency, created_at, sort_order) VALUES (?, ?, ?, ?, 'KRW', ?, ?)`);
  acc.run(901, '시험 계좌 가', 12345678, 7654321, now, 1);
  acc.run(902, '시험 계좌 나', 12345678, 12345678 - 98765, now, 2);
  for (const id of [901, 902]) {
    w.prepare(`INSERT INTO paper_orders (id, account_id, symbol, side, order_type, executed_price, quantity, amount, status, ordered_at, filled_at) VALUES (?, ?, ?, 'BUY', 'MARKET', 432.19, 3, 1296.57, 'FILLED', ?, ?)`).run(id * 10, id, SYM, now, now);
    w.prepare(`INSERT INTO paper_trades (account_id, order_id, symbol, side, price, quantity, commission, slippage, traded_at) VALUES (?, ?, ?, 'BUY', 432.19, 3, 1, 0, ?)`).run(id, id * 10, SYM, now);
    w.prepare(`INSERT INTO paper_positions (account_id, symbol, quantity, avg_price, total_cost, opened_at, updated_at) VALUES (?, ?, 3, 432.19, 1296.57, ?, ?)`).run(id, SYM, now, now);
    w.prepare(`INSERT INTO paper_cash_flows (account_id, type, amount, created_at) VALUES (?, 'deposit', 98765, ?)`).run(id, now);
    w.prepare(`INSERT INTO paper_snapshots (account_id, date, total_value, cash, stock_value) VALUES (?, '2026-12-01', 12345678, 7654321, 98765)`).run(id);
  }
  w.prepare(`INSERT INTO buy_judgments (market_date, symbol, rule_id, rule_name, rule_json, action, code, score, max_score, min_score, breakdown_json, reason, created_at) VALUES ('2026-12-01', ?, 1, 'r', '{}', 'HOLD', 'below_min', 1, 10, 6, '[]', 'x', ?)`).run(SYM, now);
  w.prepare(`INSERT INTO buy_judgment_rechecks (market_date, symbol, rule_id, source, after_action, after_code, after_score, after_max_score, after_breakdown_json, bar_after_json, checked_at) VALUES ('2026-12-01', ?, 1, 'judgment', 'HOLD', 'x', 1, 10, '[]', '{}', ?)`).run(SYM, now);
  w.prepare(`INSERT INTO buy_judgment_recheck_days (market_date, checked, same, changed, accounts, failed, skipped, late, symbols, finished_at) VALUES ('2026-12-01', 1, 1, 0, 0, 0, 0, 0, 1, ?)`).run(now);
  const chk = w.prepare(`INSERT INTO ai_checks (market_date, symbol, verdict, price_at_check, prompt_version, created_at) VALUES ('2026-12-01', ?, 'pass', 432.19, 'x', ?)`).run(SYM, now);
  w.prepare(`INSERT INTO ai_check_uses (check_id, account_id, action, created_at) VALUES (?, 901, 'bought', ?)`).run(chk.lastInsertRowid, now);
  // 자동매매 — 901 켬(규칙 = 있는 규칙) · 902 끔 · 기록 키 다섯
  const ruleId = (w.prepare(`SELECT id FROM trading_rules ORDER BY id LIMIT 1`).get() as { id: number } | undefined)?.id
    ?? Number(w.prepare(`INSERT INTO trading_rules (name, rule_json, created_at, updated_at) VALUES ('시험 규칙', '{}', ?, ?)`).run(now, now).lastInsertRowid);
  const strat = (id: number, enabled: boolean) => ({ accountId: id, enabled, ruleId, symbols: [SYM], positionSizePercent: 20, maxPositions: 5, earningsBlackoutDays: 2, dailyLossLimitPercent: 3, aiCheck: id === 901 });
  const set = w.prepare(`INSERT OR REPLACE INTO gemini_settings (key, value) VALUES (?, ?)`);
  set.run('autoTrading.strategies', JSON.stringify({ 901: strat(901, true), 902: strat(902, false) }));
  set.run('autoTrading.lastNotes', JSON.stringify({ 901: { at: now, day: '2026-12-01', notes: [{ symbol: SYM, action: 'HOLD', reason: '432.19' }] } }));
  set.run('autoTrading.lastJudged', JSON.stringify({ 901: { [SYM]: '2026-12-01' } }));
  set.run('autoTrading.lastStops', JSON.stringify({ 902: { [SYM]: '2026-12-01' } }));
  set.run('autoTrading.trailingPeaks', JSON.stringify({ 901: { [SYM]: 432.19 } }));
  set.run('autoTrading.dailyLoss', JSON.stringify({ 901: { day: '2026-12-01', base: 12345678, current: 7654321, drawdownPercent: -1, hit: false, hitDrawdownPercent: null } }));
  set.run(KEEP_SETTING.key, KEEP_SETTING.value);
  w.pragma('journal_mode = WAL'); // 운영 DB 와 같게
  w.close();
}

const run = (dbPath: string | undefined, ...args: string[]) => {
  const env = { ...process.env };
  if (dbPath == null) delete env.DB_PATH;
  else env.DB_PATH = dbPath;
  const r = spawnSync(process.execPath, ['--import', 'tsx', path.join(root, 'scripts/clearTestData_v2_92_4.ts'), ...args], { cwd: root, env, encoding: 'utf8' });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
};
const noValues = (label: string, out: string) => {
  const leaked = [...MONEY, SYM, '시험 계좌'].filter((v) => out.includes(v));
  check(`[5] ${label} 출력에 금액 · 종목 · 가격 · 계좌 이름 0`, leaked.length === 0, leaked.join(', '));
};

/** 표 이름 → { 줄 수, 내용 해시 } (줄을 글로 만들어 정렬 — 줄 차례와 상관없이) */
function tableHashes(db: Database.Database): Map<string, { rows: number; hash: string }> {
  const out = new Map<string, { rows: number; hash: string }>();
  const names = (db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`).all() as { name: string }[]).map((r) => r.name);
  for (const n of names) {
    const rows = (db.prepare(`SELECT * FROM "${n}"`).raw().all() as unknown[][]).map((r) => JSON.stringify(r, (_k, v) => (typeof v === 'bigint' ? String(v) : Buffer.isBuffer(v) ? v.toString('base64') : v))).sort();
    out.set(n, { rows: rows.length, hash: createHash('sha256').update(rows.join('\n')).digest('hex') });
  }
  return out;
}
const settingsOf = (db: Database.Database) =>
  new Map((db.prepare(`SELECT key, value FROM gemini_settings`).all() as { key: string; value: string }[]).map((r) => [r.key, r.value]));

// ── 1 · 5 보기만 ──
const before = sha();
const preview = run(file);
check('[1] 보기만 — 종료 코드 0', preview.status === 0, preview.out);
check('[1] 보기만 — DB 파일 해시 그대로', sha() === before);
check('[1] 보기만 — -wal 에 쓴 것 0', !fs.existsSync(`${file}-wal`) || fs.statSync(`${file}-wal`).size === 0);
check('[1] 보기만 — 지울 줄 수 표(체결 2 · 판단 1 · AI 검증 1 · 최근 판단 계좌 1)', /\| paper_trades \| 2 \|/.test(preview.out) && /\| buy_judgments \| 1 \|/.test(preview.out) && /\| ai_checks \| 1 \|/.test(preview.out) && /autoTrading\.lastNotes \| 계좌 1개 \|/.test(preview.out), preview.out);
check('[1] 보기만 — 계좌 2 · 자동매매 켬 1 · 「바꾸지 않았습니다」', preview.out.includes('계좌 2개 · 자동매매 켬 1개') && preview.out.includes('바꾸지 않았습니다'), preview.out);
noValues('보기만', preview.out);

// 지우기 전 남기는 표
const db0 = new Database(file, { readonly: true });
const keepBefore = tableHashes(db0);
const settingsBefore = settingsOf(db0);
const accBefore = db0.prepare(`SELECT id, name, initial_balance, currency, commission_rate, slippage_rate, created_at, is_active, sort_order FROM paper_accounts ORDER BY id`).all();
db0.close();

// ── 2 · 5 지우기 ──
const yes = run(file, '--yes');
check('[2] --yes — 종료 코드 0', yes.status === 0, yes.out);
noValues('--yes', yes.out);
const db1 = new Database(file, { readonly: true });
for (const t of CLEAR_TABLES) check(`[2] ${t} 0줄`, (db1.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n === 0);
const settingsAfter = settingsOf(db1);
for (const k of CLEAR_SETTING_KEYS) check(`[2] gemini_settings ${k} 지움`, !settingsAfter.has(k));
const accounts = db1.prepare(`SELECT id, initial_balance, current_cash FROM paper_accounts ORDER BY id`).all() as { id: number; initial_balance: number; current_cash: number }[];
check('[2] 계좌 둘 남음 · 현금 = 초기 자금(원금 그대로)', accounts.length === 2 && accounts.every((a) => a.current_cash === a.initial_balance && a.initial_balance === 12345678));
check('[2] 계좌의 다른 칸(이름 · 통화 · 수수료 · 순서 등) 그대로', JSON.stringify(db1.prepare(`SELECT id, name, initial_balance, currency, commission_rate, slippage_rate, created_at, is_active, sort_order FROM paper_accounts ORDER BY id`).all()) === JSON.stringify(accBefore));
const strategies = JSON.parse(settingsAfter.get('autoTrading.strategies') ?? '{}') as Record<string, Record<string, unknown>>;
check('[2] 자동매매 모두 끔', Object.values(strategies).every((s) => s.enabled === false) && Object.keys(strategies).length === 2, JSON.stringify(strategies));
const s901 = strategies['901'] ?? {};
check('[2] 끈 계좌의 규칙 · 종목 · 비중 · 손실 한도 · AI 검증 설정 그대로', s901.ruleId != null && JSON.stringify(s901.symbols) === JSON.stringify([SYM]) && s901.positionSizePercent === 20 && s901.maxPositions === 5 && s901.dailyLossLimitPercent === 3 && s901.aiCheck === true, JSON.stringify(s901));
check('[2] 결과 표 — 계좌 2 · 켬 0 · 현금 = 초기 자금 2', yes.out.includes('계좌 2개 · 자동매매 켬 0개 · 현금 = 초기 자금 2개'), yes.out);

// ── 3 남기는 표 ──
const keepAfter = tableHashes(db1);
const changedTables = new Set<string>([...CLEAR_TABLES, 'paper_accounts', 'gemini_settings']);
const diffKeep = [...keepBefore].filter(([n, v]) => !changedTables.has(n) && (keepAfter.get(n)?.rows !== v.rows || keepAfter.get(n)?.hash !== v.hash)).map(([n]) => n);
check(`[3] 남기는 표 ${[...keepBefore.keys()].filter((n) => !changedTables.has(n)).length}개 — 줄 수 · 내용 해시 그대로`, diffKeep.length === 0, diffKeep.join(', '));
const settingDiff = [...settingsBefore].filter(([k, v]) => !(CLEAR_SETTING_KEYS as readonly string[]).includes(k) && k !== 'autoTrading.strategies' && settingsAfter.get(k) !== v).map(([k]) => k);
check('[3] gemini_settings — 지운 키 · 자동매매 설정 밖은 그대로', settingDiff.length === 0 && settingsAfter.get(KEEP_SETTING.key) === KEEP_SETTING.value, settingDiff.join(', '));
db1.close();

// ── 4 원본 보호 ──
let userDb: string;
try {
  userDb = parse(fs.readFileSync(path.join(root, '.env')))['DB_PATH']?.trim() || './db/alphascope.db';
} catch {
  userDb = './db/alphascope.db';
}
const guarded = run(path.resolve(root, userDb));
check('[4] 맥 사용자 DB 원본 경로 → 멈춤(종료 코드 1 · 이유 줄)', guarded.status === 1 && guarded.out.includes('사용자 DB 원본') && !guarded.out.includes('지울 줄 수'), guarded.out);
check('[4] 상대 경로로 적어도 멈춤', dbPathProblem(userDb, 'darwin') != null);
check('[4] DB_PATH 없이 → 멈춤', run(undefined).status === 1);
const missing = path.join(work, 'none.db');
check('[4] 없는 파일 → 만들지 않고 멈춤', run(missing, '--yes').status === 1 && !fs.existsSync(missing));
check('[4] 오라클(linux)은 적은 경로 그대로 허용 · 사본은 맥에서도 허용', dbPathProblem(file, 'linux') == null && dbPathProblem(file, 'darwin') == null);

// ── 6 앱 코드 0줄 ──
const diff = spawnSync('git', ['diff', '57d0703', '--', 'server', 'src', 'python', 'db'], { cwd: root, encoding: 'utf8' });
check('[6] git diff 57d0703 -- server src python db = 0줄', diff.status === 0 && diff.stdout.trim() === '', diff.stdout.slice(0, 300));

fs.rmSync(work, { recursive: true, force: true });
console.log(`\n${pass} 통과 · ${fail} 실패`);
process.exit(fail ? 1 : 0);
