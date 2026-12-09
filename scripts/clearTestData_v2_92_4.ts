/**
 * 실제 테스트 데이터 지우기 — **한 번 쓰는 정리 명령**(v2.92.4 · 사용자 결정 2026-12-09 「나중에 쓰지 않을 데이터는 모두 지움」).
 * 다음 코드 정리 차수에서 이 파일과 `package.json` 의 `testdata:clear` 줄을 지운다.
 *
 *   보기만:  DB_PATH=<DB 파일> npm run -s testdata:clear          — 지울 줄 수를 표로(읽기 전용으로 연다 · 바꾸지 않음)
 *   지우기:  DB_PATH=<DB 파일> npm run -s testdata:clear -- --yes  — 한 트랜잭션으로 지우고 표마다 남은 줄 수
 *   (오라클: `deploy/README.md` 「테스트 데이터 지우기(한 번)」 — 백업 → `pm2 stop alphascope-api` → 보기만 → --yes → 시작)
 *
 * - 지우는 것(줄만 · DROP 0): 모의 계좌 주문 · 체결 · 보유 · 입출금 · 날마다 기록 / 매수 판단 · 다시 계산 기록 / AI 검증 · 사용 기록 /
 *   자동매매 「최근 판단」 · 판단 날짜 · 손절 날짜 · 트레일링 최고가 · 하루 손실 기록(`gemini_settings` 의 `autoTrading.*` 키 다섯).
 * - 계좌는 앱 [초기화]와 같은 함수(`resetAccount` + `clearDailyLoss` — 현금 = 초기 자금 · 보유 0)로, 자동매매는 앱 [끄기]와 같은 함수
 *   (`saveStrategy(id, { enabled: false })` — 규칙 · 종목 · 비중 등 설정은 그대로)로 바꾼다.
 * - 남기는 것: 계좌 · 매매 규칙 · 관심 목록 · 자산 관리 · 앱 설정 · 로그인 · 시세 · 캐시 · 오늘 시황 · Gemini 분석 · 백테스트 · 매수 판단 「매일 기록」 설정.
 * - `DB_PATH` 는 **명령 앞에 직접** 준다(`.env` 에서 읽지 않는다). 파일이 없으면 만들지 않고 멈춘다.
 *   맥에서 사용자 DB 원본(`.env` 의 `DB_PATH` 또는 기본 `./db/alphascope.db`)이면 멈춘다 — 오라클 운영 DB 는 사용자가 경로를 적어 실행한다.
 * - 출력은 표 이름 · 줄 수 · 계좌 수만(금액 · 종목 · 가격 0). 토스 · Gemini 를 부르지 않고 주문을 내지 않는다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'dotenv';
import Database from 'better-sqlite3';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** 줄을 모두 지우는 표 — 지우는 차례(사용 기록 → 검증, 체결 → 주문) */
export const CLEAR_TABLES = [
  'paper_trades',
  'paper_orders',
  'paper_positions',
  'paper_cash_flows',
  'paper_snapshots',
  'buy_judgments',
  'buy_judgment_rechecks',
  'buy_judgment_recheck_days',
  'ai_check_uses',
  'ai_checks',
] as const;

/** `gemini_settings` 에서 지우는 자동매매 기록 키 — 설정(`autoTrading.strategies`)은 남기고 켬만 끈다 */
export const CLEAR_SETTING_KEYS = [
  'autoTrading.lastNotes',
  'autoTrading.lastJudged',
  'autoTrading.lastStops',
  'autoTrading.trailingPeaks',
  'autoTrading.dailyLoss',
] as const;

const STRATEGY_MAP_KEY = 'autoTrading.strategies';

function real(p: string): string {
  const abs = path.resolve(root, p);
  try {
    return fs.realpathSync(abs);
  } catch {
    return abs;
  }
}

/** 멈춰야 하면 이유, 괜찮으면 null — 맥(darwin)에서 사용자 DB 원본이면 멈춘다(오라클 = linux 는 사용자가 적은 경로 그대로) */
export function dbPathProblem(given: string | undefined, platform: NodeJS.Platform = process.platform): string | null {
  if (!given?.trim()) return 'DB_PATH=<DB 파일> 을 명령 앞에 붙여 실행하세요(.env 에서 읽지 않습니다).';
  if (platform === 'darwin') {
    let fromEnv: string | undefined;
    try {
      fromEnv = parse(fs.readFileSync(path.join(root, '.env')))['DB_PATH'];
    } catch {
      fromEnv = undefined;
    }
    if (real(given.trim()) === real(fromEnv?.trim() || './db/alphascope.db')) {
      return '맥의 사용자 DB 원본입니다 — 지우지 않습니다. 시험은 사본으로(DB_PATH=<사본>), 운영 DB 는 오라클에서 실행합니다.';
    }
  }
  if (!fs.existsSync(real(given.trim()))) return `DB 파일이 없습니다: ${real(given.trim())}`;
  return null;
}

type Db = Database.Database;

const tableExists = (db: Db, name: string) => !!db.prepare(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?`).get(name);
const count = (db: Db, table: string): number | null =>
  tableExists(db, table) ? (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n : null;

function readJson(db: Db, key: string): Record<string, unknown> | null {
  if (!tableExists(db, 'gemini_settings')) return null;
  const row = db.prepare(`SELECT value FROM gemini_settings WHERE key = ?`).get(key) as { value: string } | undefined;
  if (!row) return null;
  try {
    const v = JSON.parse(row.value) as unknown;
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** 지금 상태 — 표마다 줄 수 · 기록 키마다 계좌 수 · 계좌 요약(개수만) */
function snapshot(db: Db) {
  const tables = CLEAR_TABLES.map((t) => ({ name: t, rows: count(db, t) }));
  const keys = CLEAR_SETTING_KEYS.map((k) => {
    const v = readJson(db, k);
    return { name: k, rows: v ? Object.keys(v).length : 0 };
  });
  const accounts = (tableExists(db, 'paper_accounts')
    ? (db.prepare(`SELECT id, initial_balance, current_cash FROM paper_accounts`).all() as { id: number; initial_balance: number; current_cash: number }[])
    : []);
  const strategies = readJson(db, STRATEGY_MAP_KEY) ?? {};
  const ids = new Set(accounts.map((a) => String(a.id)));
  const enabled = Object.entries(strategies).filter(([id, s]) => ids.has(id) && (s as { enabled?: unknown })?.enabled === true).length;
  const cashReset = accounts.filter((a) => a.current_cash === a.initial_balance).length;
  return { tables, keys, accounts: accounts.length, enabled, cashReset };
}

function printTable(title: string, s: ReturnType<typeof snapshot>, col: string): void {
  console.log(title);
  console.log(`| 표 | ${col} |`);
  console.log('|---|---|');
  for (const t of s.tables) console.log(`| ${t.name} | ${t.rows ?? '표 없음'} |`);
  for (const k of s.keys) console.log(`| gemini_settings › ${k.name} | 계좌 ${k.rows}개 |`);
  console.log('');
  console.log(`계좌 ${s.accounts}개 · 자동매매 켬 ${s.enabled}개 · 현금 = 초기 자금 ${s.cashReset}개`);
}

/** 보기만 — 읽기 전용으로 연다 */
function preview(file: string): void {
  const db = new Database(file, { readonly: true, fileMustExist: true });
  try {
    printTable('지울 줄 수(바꾸지 않았습니다 — 지우려면 끝에 -- --yes)', snapshot(db), '지울 줄');
    console.log('남기는 것: 계좌(초기화 · 자동매매 끔) · 매매 규칙 · 관심 목록 · 자산 관리 · 앱 설정 · 로그인 · 시세 · 캐시 · 오늘 시황 · Gemini 분석 · 백테스트');
  } finally {
    db.close();
  }
}

/** 지우기 — 앱 [초기화] · [끄기] 와 같은 함수 + 기록 표 비우기를 한 트랜잭션으로 */
async function clear(): Promise<void> {
  const { getDb } = await import('../server/db');
  const { resetAccount, listAccounts } = await import('../server/paperTradingService');
  const { clearDailyLoss } = await import('../server/autoTrading/guards');
  const { listStrategies, saveStrategy } = await import('../server/autoTrading/store');
  const db = getDb();
  // 규칙이 있나는 표를 직접 본다 — 앱의 `getRule` 은 기본 규칙 넣기(`ensureSeeded`)를 함께 해서 남기는 표(trading_rules · app_settings)를 바꿀 수 있다
  const ruleExists = (ruleId: number) => !!db.prepare(`SELECT 1 FROM trading_rules WHERE id = ?`).get(ruleId);
  db.transaction(() => {
    for (const a of listAccounts()) {
      resetAccount(a.id);
      clearDailyLoss(a.id);
    }
    for (const s of listStrategies()) {
      if (s.enabled) saveStrategy(s.accountId, { enabled: false }, ruleExists);
    }
    for (const t of CLEAR_TABLES) if (tableExists(db, t)) db.prepare(`DELETE FROM ${t}`).run();
    for (const k of CLEAR_SETTING_KEYS) db.prepare(`DELETE FROM gemini_settings WHERE key = ?`).run(k);
  })();
  printTable('지웠습니다 — 남은 줄 수', snapshot(db), '남은 줄');
  db.close();
}

async function main(): Promise<number> {
  const given = process.env.DB_PATH;
  const problem = dbPathProblem(given);
  if (problem) {
    console.error(problem);
    return 1;
  }
  const file = real(given!.trim());
  console.log(`DB: ${file}`);
  if (process.argv.includes('--yes')) await clear();
  else preview(file);
  return 0;
}

if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) {
  main().then(
    (code) => process.exit(code),
    (e: unknown) => {
      console.error(`실패 — 바뀐 것 없음(한 트랜잭션): ${e instanceof Error ? e.message : String(e)}`);
      process.exit(1);
    },
  );
}
