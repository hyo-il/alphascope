/**
 * 토스 토큰 읽기 전용 모드 시험 — `npm run tossauthfile:test`(v2.92.4 토큰 관리 ② · `src/services/toss/auth.ts` · 규칙 `docs/토스토큰공유.md`).
 *
 * 진짜 토스 0 — 가짜 토스 서버(127.0.0.1 빈 포트 · 키당 토큰 하나만 받음) · 가짜 공용 자리(임시 폴더) · 가짜 시계로만 돈다. `.env` 를 읽지 않는다.
 * 토큰 · 키 값은 찍지 않는다(가짜 값도 「(가림)」).
 *
 * 1. issue 모드 그대로 — 스위치 없음 · `issue` 일 때 가짜 토스가 받은 요청 순서 · 횟수가 c91862e 의 auth · httpClient 와 같음
 * 2. file 모드 발급 0 — token.json 의 토큰으로 요청 · 만료 5분 안쪽이면 다시 읽음 · 그 밖에는 디스크를 다시 읽지 않음
 * 3. 401 흐름 — 같은 seq → refresh.request 1개 → 새 seq 면 다시 시도해 성공 · 안 오면 상한 뒤 실패 · 공용 파일 지우기 0
 * 4. 파일 없음 · 깨짐 · 만료 · 틀린 스위치 값 — 「연결 실패」 길 · 모의 모드로 바뀌지 않음 · 로그에 값 0
 * 5. 함께 켜기 — 가짜 관리 프로세스 + file 모드를 1시간(가짜 시계) 돌려도 발급은 관리 프로세스만 · 401 되풀이 0
 *    (가짜 토스는 마지막 발급 토큰만 받는다 — 관리 프로세스가 만료 10분 전에 갈면 읽는 쪽은 5분 전까지 옛 토큰을 들고 있어 갱신마다 401 한 번 → 파일의 새 seq 로 바로 다시 보내 성공)
 * 6. 앱 코드 범위 — 매매 · 계좌 · 시세 파일 그 차수(c91862e..57d0703) 0줄 · 시험 출력에 토큰 · 키 값 0
 * 7. 확인 줄 deploy/check-toss-token.sh — 정상 · 꺼짐 · 권한 · 값 0(가짜 pm2)
 *
 * 첫 import `requireCopyDb`: 이 시험은 DB 를 열지 않지만 모든 `:test` 와 같은 안전 줄이라 둔다(`CLAUDE.md` 2-2).
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import fs from 'node:fs';
import http from 'node:http';
import { chasuDiff, chasuLabel, chasuUntracked, type Chasu } from './lib/chasuRange';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { REQUEST_FILE, STATUS_FILE, TOKEN_FILE, commonDir, readToken, writeJsonAtomic, type SharedToken } from '../tossToken/files';
import { REREAD_MARGIN_MS } from '../tossToken/reader';
import { TokenManager } from '../tossToken/manager';
import { FILE_POLL_MS, FILE_WAIT_MS, TossAuthError, createFileTokenSource, getAccessToken } from '../src/services/toss/auth';
import { tossTokenSource } from '../src/services/toss/tokenSource';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const tsx = path.join(root, 'node_modules/.bin/tsx');
/** 이 차수의 기준 커밋(토큰 관리 ① 끝) */
const BASE_COMMIT = 'c91862e';
/** 그 차수(토큰 관리 ②) 범위 — 버전을 올리지 않은 차수라 changelog 로 끝을 못 찾아 끝 커밋을 직접 적는다(`chasuRange` 머리 · 뒤 차수 변경은 걸리지 않음) */
const CHASU: Chasu = { base: BASE_COMMIT, version: 'v2.92.4', end: '57d0703' };

let pass = 0;
let fail = 0;
const printed: string[] = [];
function out(line: string) {
  printed.push(line);
  console.log(line);
}
function check(name: string, ok: boolean, detail = '') {
  if (ok) pass++;
  else fail++;
  out(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? ` — ${mask(detail)}` : ''}`);
}

// ───────── 가짜 값 · 가짜 토스 ─────────
const FAKE_ID = `fake-id-${process.pid}`;
const FAKE_SECRET = `fake-secret-${Math.random().toString(36).slice(2)}`;
/** 가짜 토스가 내준 토큰(차례대로) — 마지막 것만 받는다(키당 토큰 하나) */
const issued: string[] = [];
/** 시험이 직접 만든 가짜 토큰(가짜 관리 프로세스 몫) */
const handMade: string[] = [];
const mask = (s: string) => [FAKE_ID, FAKE_SECRET, ...issued, ...handMade].reduce((acc, v) => acc.split(v).join('(가림)'), s);
const fakeToken = () => {
  const v = `HAND-TOKEN-${handMade.length + 1}-${Math.random().toString(36).slice(2)}`;
  handMade.push(v);
  return v;
};

interface ServerCfg {
  /** 발급 응답 — 'ok' 또는 상태 코드 */
  token: 'ok' | number;
  expiresIn: number;
  /** 이 경로의 GET 은 처음 한 번 401 */
  fail401Once: Set<string>;
  /** GET 은 늘 401 */
  always401: boolean;
  /** GET 이 받는 토큰 — null 이면 마지막 발급 토큰 */
  valid: string | null;
}
const freshCfg = (over: Partial<ServerCfg> = {}): ServerCfg => ({ token: 'ok', expiresIn: 3600, fail401Once: new Set(), always401: false, valid: null, ...over });
let cfg: ServerCfg = freshCfg();
const resetCfg = (over: Partial<ServerCfg> = {}) => {
  cfg = freshCfg(over);
};
/** 받은 요청 — 값 대신 `tok#n`(발급 차례) · `hand#n`(손으로 만든 차례) */
let reqLog: string[] = [];
let tokenPosts = 0;
let gets = 0;
const label = (bearer: string | undefined) => {
  const v = (bearer ?? '').replace(/^Bearer /, '');
  const i = issued.indexOf(v);
  if (i >= 0) return `tok#${i + 1}`;
  const j = handMade.indexOf(v);
  return j >= 0 ? `hand#${j + 1}` : 'unknown';
};
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    if (req.method === 'POST' && req.url === '/oauth2/token') {
      tokenPosts++;
      reqLog.push('POST /oauth2/token');
      if (cfg.token !== 'ok') {
        res.writeHead(cfg.token, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'fake' }));
        return;
      }
      const v = `FAKE-TOKEN-${issued.length + 1}-${Math.random().toString(36).slice(2)}`;
      issued.push(v);
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ access_token: v, token_type: 'Bearer', expires_in: cfg.expiresIn }));
      return;
    }
    if (req.method === 'GET') {
      gets++;
      const p = new URL(req.url ?? '/', 'http://x').pathname;
      const who = label(req.headers.authorization);
      reqLog.push(`GET ${p} ${who}`);
      const valid = cfg.valid ?? issued.at(-1) ?? null;
      const bearer = (req.headers.authorization ?? '').replace(/^Bearer /, '');
      let unauthorized = cfg.always401 || bearer !== valid;
      if (!unauthorized && cfg.fail401Once.has(p)) {
        cfg.fail401Once.delete(p);
        unauthorized = true;
      }
      if (unauthorized) {
        res.writeHead(401, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'unauthorized' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ ok: true, path: p }));
      return;
    }
    res.writeHead(404).end();
  });
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const port = (server.address() as { port: number }).port;
const BASE_URL = `http://127.0.0.1:${port}`;

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'as-tossauthfile-'));
let dirN = 0;
const freshDir = () => {
  const d = path.join(tmpRoot, `common-${++dirN}`);
  fs.mkdirSync(d, { recursive: true, mode: 0o700 });
  return d;
};
const T0 = Date.UTC(2026, 11, 9, 3, 0, 0);
const SEC = 1000;
const MIN = 60 * SEC;
/** 가짜 관리 프로세스처럼 token.json 을 쓴다 */
function writeShared(dir: string, seq: number, expiresAt: number, value = fakeToken()): SharedToken {
  const t: SharedToken = { accessToken: value, expiresAt, issuedAt: expiresAt - 60 * MIN, seq };
  writeJsonAtomic(path.join(dir, TOKEN_FILE), t);
  return t;
}
const filesIn = (dir: string) => fs.readdirSync(dir).filter((f) => !f.endsWith('.tmp')).sort();

/** 찍을 로그를 모은다(시험이 끝나면 값이 없는지 본다) */
const authLogs: string[] = [];

// ───────── 1. issue 모드 그대로 ─────────
out(`━━━ 1. issue 모드 그대로 — 가짜 토스가 받은 요청 순서 · 횟수가 ${BASE_COMMIT} 과 같음(스위치 없음 · issue)`);
{
  const files = ['src/services/toss/auth.ts', 'src/services/toss/httpClient.ts', 'src/services/toss/rateLimiter.ts', 'src/utils/constants.ts', 'src/types/toss.ts'];
  const oldRoot = path.join(tmpRoot, 'old');
  for (const f of files) {
    const r = spawnSync('git', ['show', `${BASE_COMMIT}:${f}`], { cwd: root, encoding: 'utf8' });
    fs.mkdirSync(path.dirname(path.join(oldRoot, f)), { recursive: true });
    fs.writeFileSync(path.join(oldRoot, f), r.stdout);
  }
  // 옛 파일들이 이 다섯 안에서만 import 하는지(빠진 파일이 없어야 옛 동작 그대로)
  const closed = files.every((f) => [...fs.readFileSync(path.join(oldRoot, f), 'utf8').matchAll(/from '(\.[^']+)'/g)].every((m) => files.includes(path.relative(oldRoot, path.resolve(path.dirname(path.join(oldRoot, f)), m[1])) + '.ts')));
  check(`${BASE_COMMIT} 의 토스 호출 파일 5개를 그대로 꺼냄(서로만 import)`, closed);

  const scenario = path.join(tmpRoot, 'scenario.mts'); // .mts — 임시 폴더엔 package.json 이 없어 맨 위 await 를 쓰려면 ESM 이름
  fs.writeFileSync(scenario, `
const [root, stepsJson] = process.argv.slice(2);
const { tossGet } = await import(root + '/src/services/toss/httpClient.ts');
for (const p of JSON.parse(stepsJson)) {
  try { await tossGet(p, {}, 'MARKET_DATA'); console.log('ok ' + p); }
  catch (e) { console.log('err ' + p + ' ' + e.name + ' ' + (e.status ?? '')); }
}
process.exit(0);
`);
  const commonForIssue = path.join(tmpRoot, 'issue-common');
  const runScenario = (treeRoot: string, steps: string[], source: string | undefined) =>
    new Promise<{ code: number | null; stdout: string }>((resolve) => {
      const env: NodeJS.ProcessEnv = {
        PATH: process.env.PATH,
        HOME: tmpRoot,
        TOSS_CLIENT_ID: FAKE_ID,
        TOSS_CLIENT_SECRET: FAKE_SECRET,
        TOSS_BASE_URL: BASE_URL,
        TOSS_COMMON_DIR: commonForIssue,
        ...(source === undefined ? {} : { TOSS_TOKEN_SOURCE: source }),
      };
      const p = spawn(tsx, [scenario, treeRoot, JSON.stringify(steps)], { cwd: tmpRoot, env });
      let stdout = '';
      p.stdout.on('data', (c) => (stdout += c));
      p.stderr.on('data', (c) => (stdout += c));
      p.on('close', (code) => resolve({ code, stdout }));
    });

  const cases: { name: string; cfg: Partial<ServerCfg>; steps: string[] }[] = [
    { name: '첫 발급 · 401 한 번 → 다시 발급 · 이어서 같은 토큰', cfg: { fail401Once: new Set(['/b']) }, steps: ['/a', '/b', '/c'] },
    { name: '만료 10분 안(수명 300초) — 부를 때마다 발급', cfg: { expiresIn: 300 }, steps: ['/a', '/b'] },
    { name: '발급 403 — 한 번만 묻고 바로 실패', cfg: { token: 403 }, steps: ['/a'] },
    { name: 'GET 이 늘 401 — 4번 다시 발급 · 다시 보냄 뒤 실패', cfg: { always401: true }, steps: ['/a'] },
  ];
  for (const c of cases) {
    const runs: { tag: string; log: string[]; stdout: string; code: number | null }[] = [];
    for (const [tag, tree, source] of [['옛', oldRoot, undefined], ['지금 · 스위치 없음', root, undefined], ['지금 · issue', root, 'issue']] as const) {
      resetCfg({ ...c.cfg, fail401Once: new Set(c.cfg.fail401Once ?? []) });
      reqLog = [];
      const before = issued.length;
      const r = await runScenario(tree, c.steps, source);
      // 토큰 이름은 이 실행 안의 차례로(tok#1 = 이 실행의 첫 발급)
      const log = reqLog.map((l) => l.replace(/tok#(\d+)/, (_, n) => `tok#${Number(n) - before}`));
      runs.push({ tag, log, stdout: r.stdout, code: r.code });
    }
    const [old, ...now] = runs;
    check(`${c.name} — 옛 = 지금(스위치 없음 · issue) · 요청 ${old.log.length}개`, old.code === 0 && old.log.length > 0 && now.every((n) => n.code === 0 && n.log.join('|') === old.log.join('|') && n.stdout.trim() === old.stdout.trim()),
      runs.map((r) => `${r.tag}: ${r.log.join(' , ')} / ${r.stdout.trim().replace(/\n/g, ' ; ').slice(0, 300)}`).join(' ‖ '));
    printed.push(...runs.map((r) => r.stdout));
  }
  check('issue 모드는 공용 자리를 만들거나 읽지 않음(TOSS_COMMON_DIR 폴더 없음)', !fs.existsSync(commonForIssue));
  check('스위치 판단 — 없음 · 빈 값 · issue = issue · file = file · 그 밖 = invalid',
    tossTokenSource({}) === 'issue' && tossTokenSource({ TOSS_TOKEN_SOURCE: '' }) === 'issue' && tossTokenSource({ TOSS_TOKEN_SOURCE: 'issue' }) === 'issue'
    && tossTokenSource({ TOSS_TOKEN_SOURCE: 'file' }) === 'file' && tossTokenSource({ TOSS_TOKEN_SOURCE: 'File' }) === 'invalid' && tossTokenSource({ TOSS_TOKEN_SOURCE: 'flie' }) === 'invalid');
}

// ───────── 여기부터 이 프로세스는 file 모드 · 키 없음(오라클이 키 세 줄을 지운 뒤와 같게) ─────────
const SHARED_DIR = freshDir();
delete process.env.TOSS_CLIENT_ID;
delete process.env.TOSS_CLIENT_SECRET;
process.env.TOSS_BASE_URL = BASE_URL;
process.env.TOSS_COMMON_DIR = SHARED_DIR;
process.env.TOSS_TOKEN_SOURCE = 'file';
const origError = console.error;
console.error = (...a: unknown[]) => {
  authLogs.push(a.map(String).join(' '));
};
const { tossGet } = await import('../src/services/toss/httpClient');
const { isMockMode } = await import('../server/mockData');

// ───────── 2. file 모드 발급 0 ─────────
out('━━━ 2. file 모드 발급 0 — token.json 의 토큰으로 요청 · 만료 5분 안쪽이면 다시 읽기 · 그 밖에는 디스크를 다시 읽지 않음');
{
  resetCfg();
  const posts0 = tokenPosts;
  const t1 = writeShared(SHARED_DIR, 1, Date.now() + 30 * MIN);
  cfg.valid = t1.accessToken;
  reqLog = [];
  const r = await tossGet<{ ok: boolean }>('/f1', {}, 'MARKET_DATA');
  check('서버 경로(tossGet) — token.json 토큰(hand#)으로 요청해 성공', r.ok === true && reqLog.join('|') === `GET /f1 hand#${handMade.indexOf(t1.accessToken) + 1}`, reqLog.join(' , '));
  check('공용 자리 = TOSS_COMMON_DIR(없으면 ~/projects/_common/toss — tossToken/files.ts commonDir 한 곳)', commonDir({}) === path.join(os.homedir(), 'projects', '_common', 'toss') && commonDir(process.env) === path.resolve(SHARED_DIR));

  // 30분 남은 토큰 — 파일이 바뀌어도 메모리 것을 씀(매 호출 디스크 읽기 0)
  const t2 = writeShared(SHARED_DIR, 2, Date.now() + 30 * MIN);
  reqLog = [];
  await tossGet('/f2', {}, 'MARKET_DATA').catch(() => null);
  check('만료가 5분 넘게 남음 — 파일이 바뀌어도 메모리 토큰 그대로(다시 읽지 않음)', reqLog[0] === `GET /f2 hand#${handMade.indexOf(t1.accessToken) + 1}`, reqLog.join(' , '));

  // 만료 5분 안 — 다시 읽음. 새 원본(메모리 seq1) 을 5분 안으로 만들려고 새 자리 · 가짜 시계 쪽(createFileTokenSource)으로 본다
  const dir = freshDir();
  let now = T0;
  const a = writeShared(dir, 1, T0 + 30 * MIN);
  const src = createFileTokenSource({ dir, now: () => now, log: (l) => authLogs.push(l) });
  const g1 = await src.get();
  const b = writeShared(dir, 2, T0 + 90 * MIN);
  now = T0 + 30 * MIN - REREAD_MARGIN_MS - 1;
  const g2 = await src.get();
  now = T0 + 30 * MIN - REREAD_MARGIN_MS;
  const g3 = await src.get();
  check(`가짜 시계 — 만료 5분+1ms 앞은 메모리 · 정확히 5분 앞부터 다시 읽어 새 seq`, g1 === a.accessToken && g2 === a.accessToken && g3 === b.accessToken);
  check('발급 요청 0(가짜 토스 /oauth2/token)', tokenPosts === posts0, `${tokenPosts - posts0}`);
  check('키가 없어도 모의 모드 아님(isMockMode false)', isMockMode() === false && !process.env.TOSS_CLIENT_ID);
  // 토스가 t2 만 받게 되면(다른 곳이 갈아 끼움) — 401 → 파일이 이미 seq 2 → 다시 받기 요청 없이 그것으로 다시 보내 성공
  cfg.valid = t2.accessToken;
  reqLog = [];
  const r3 = await tossGet<{ ok: boolean }>('/f3', {}, 'MARKET_DATA');
  check('서버 경로 — 401 뒤 파일이 이미 새 seq → refresh.request 0 · 바로 다시 보내 성공', r3.ok === true && reqLog.length === 2 && reqLog[1] === `GET /f3 hand#${handMade.indexOf(t2.accessToken) + 1}` && !fs.existsSync(path.join(SHARED_DIR, REQUEST_FILE)), reqLog.join(' , '));
}

// ───────── 3. 401 흐름 ─────────
out('━━━ 3. 401 흐름 — 같은 seq → refresh.request 1개 → 새 seq 면 다시 시도해 성공 · 안 오면 상한 뒤 같은 실패 · 공용 파일 지우기 0');
{
  // 3-1 가짜 시계 · 새 seq 가 기다리는 중에 옴
  {
    const dir = freshDir();
    let now = T0;
    let sleeps = 0;
    let requestWrites = 0;
    const a = writeShared(dir, 1, T0 + 60 * MIN);
    const src = createFileTokenSource({
      dir,
      now: () => now,
      sleep: async (ms) => {
        sleeps++;
        now += ms;
        if (fs.existsSync(path.join(dir, REQUEST_FILE))) requestWrites = Math.max(requestWrites, 1);
        if (sleeps === 3) writeShared(dir, 2, now + 60 * MIN);
      },
      log: (l) => authLogs.push(l),
    });
    await src.get();
    src.invalidate();
    const [x, y] = await Promise.all([src.get(), src.get()]);
    const req = JSON.parse(fs.readFileSync(path.join(dir, REQUEST_FILE), 'utf8')) as { seq: number };
    check('같은 seq 401 → refresh.request {seq:1} 하나 · 세 번째 살핌에 새 seq 2 → 그 토큰', req.seq === 1 && requestWrites === 1 && x === y && x === readToken(dir)?.accessToken && x !== a.accessToken, `seq=${req.seq} sleeps=${sleeps}`);
    check('동시에 기다린 두 요청은 기다림 하나를 함께 씀(살핌 3번)', sleeps === 3, `${sleeps}`);
    check('공용 파일 지우기 · 고치기 0(token.json 은 관리 프로세스 것 그대로 · refresh.request 는 관리 프로세스가 지움)', filesIn(dir).join(',') === [REQUEST_FILE, TOKEN_FILE].sort().join(','), filesIn(dir).join(','));
  }
  // 3-2 가짜 시계 · 새 seq 가 안 옴 → 상한 뒤 실패 · 그 뒤 같은 seq 는 바로 실패 · 새 seq 가 오면 다시 됨
  {
    const dir = freshDir();
    let now = T0;
    let sleeps = 0;
    writeShared(dir, 5, T0 + 60 * MIN);
    const before = fs.readFileSync(path.join(dir, TOKEN_FILE), 'utf8');
    const src = createFileTokenSource({ dir, now: () => now, sleep: async (ms) => { sleeps++; now += ms; }, log: (l) => authLogs.push(l) });
    await src.get();
    src.invalidate();
    const start = now;
    const e1 = await src.get().then(() => null, (e: unknown) => e);
    check(`새 seq 가 안 오면 ${FILE_WAIT_MS / 1000}초(상한) 뒤 TossAuthError(401) — tossGet 이 다시 시도하지 않는 실패`, e1 instanceof TossAuthError && e1.status === 401 && now - start >= FILE_WAIT_MS && now - start <= FILE_WAIT_MS + FILE_POLL_MS && sleeps === Math.ceil(FILE_WAIT_MS / FILE_POLL_MS), `${now - start}ms sleeps=${sleeps}`);
    const s0 = sleeps;
    const e2 = await src.get().then(() => null, (e: unknown) => e);
    check('그 뒤 같은 seq 를 또 읽으면 기다리지 않고 바로 같은 실패(요청마다 15초 막힘 0)', e2 instanceof TossAuthError && sleeps === s0);
    check('token.json 바이트 그대로 · refresh.request {seq:5}', fs.readFileSync(path.join(dir, TOKEN_FILE), 'utf8') === before && JSON.parse(fs.readFileSync(path.join(dir, REQUEST_FILE), 'utf8')).seq === 5);
    const n = writeShared(dir, 6, now + 60 * MIN);
    check('관리 프로세스가 새 seq 6 을 쓰면 다음 요청은 바로 그 토큰', (await src.get()) === n.accessToken);
  }
  // 3-3 파일이 이미 새 seq — refresh.request 를 만들지 않고 바로 그것
  {
    const dir = freshDir();
    let sleeps = 0;
    writeShared(dir, 1, T0 + 60 * MIN);
    const src = createFileTokenSource({ dir, now: () => T0, sleep: async () => { sleeps++; }, log: (l) => authLogs.push(l) });
    await src.get();
    const b = writeShared(dir, 2, T0 + 60 * MIN);
    src.invalidate();
    check('401 뒤 파일이 이미 새 seq — refresh.request 0 · 기다림 0 · 새 토큰', (await src.get()) === b.accessToken && !fs.existsSync(path.join(dir, REQUEST_FILE)) && sleeps === 0);
  }
  // 3-4 서버 경로(tossGet · 진짜 시계) — 401 → 가짜 관리 프로세스가 refresh.request 를 보고 새 seq → 같은 요청이 성공
  {
    const posts0 = tokenPosts;
    const cur = readToken(SHARED_DIR)!;
    // 토스가 다른 토큰을 받는 상태(다른 곳이 갈아 끼운 것과 같음) — 관리 프로세스가 새로 쓰기 전까지 401
    const next = fakeToken();
    cfg.valid = next;
    const fakeManager = setInterval(() => {
      const f = path.join(SHARED_DIR, REQUEST_FILE);
      if (!fs.existsSync(f)) return;
      const r = JSON.parse(fs.readFileSync(f, 'utf8')) as { seq: number };
      if (r.seq !== cur.seq) return;
      writeShared(SHARED_DIR, cur.seq + 1, Date.now() + 60 * MIN, next);
      fs.rmSync(f);
    }, 100);
    reqLog = [];
    const t0 = Date.now();
    const r = await tossGet<{ ok: boolean }>('/after401', {}, 'MARKET_DATA').then((x) => x, (e: unknown) => e);
    clearInterval(fakeManager);
    check('tossGet — 401 → 다시 받기 요청 → 새 seq 로 다시 보내 성공(요청 2개 · 발급 0)', (r as { ok?: boolean }).ok === true && reqLog.length === 2 && reqLog[1] === `GET /after401 hand#${handMade.indexOf(next) + 1}` && tokenPosts === posts0, `${reqLog.join(' , ')} · ${r instanceof Error ? r.message : ''}`);
    check(`기다림은 상한(${FILE_WAIT_MS / 1000}초) 안`, Date.now() - t0 < FILE_WAIT_MS, `${Date.now() - t0}ms`);
  }
}

// ───────── 4. 파일 없음 · 깨짐 · 만료 · 틀린 스위치 ─────────
out('━━━ 4. 파일 없음 · 깨짐 · 만료 · 틀린 스위치 값 — 「연결 실패」 길 · 모의 모드 아님 · 로그에 값 0');
{
  const posts0 = tokenPosts;
  const dir = freshDir();
  const logs: string[] = [];
  const src = createFileTokenSource({ dir, now: () => T0, log: (l) => logs.push(l) });
  const reasons: string[] = [];
  const tryGet = async () => {
    const e = await src.get().then(() => null, (x: unknown) => x);
    return e instanceof TossAuthError && e.status < 500 ? e.message : `잘못된 실패 ${String(e)}`;
  };
  reasons.push(await tryGet());
  fs.writeFileSync(path.join(dir, TOKEN_FILE), '{"accessToken": "half', { mode: 0o600 });
  reasons.push(await tryGet());
  writeShared(dir, 3, T0 - 1);
  reasons.push(await tryGet());
  check('없음 · 깨짐 · 만료 — 셋 다 TossAuthError(4xx 아님 → tossGet 이 다시 보내지 않음) · 이유 종류가 글에', reasons[0].includes('파일 없음') && reasons[1].includes('파일 모양이 틀림') && reasons[2].includes('토큰 만료'), reasons.join(' | '));
  check('로그 — 이유가 바뀔 때만 한 줄씩(3줄)', logs.length === 3, logs.join(' | '));
  await tryGet();
  check('같은 이유로 또 실패해도 로그 더하지 않음', logs.length === 3);
  authLogs.push(...logs);

  // 서버 경로 — 파일을 치우면 tossGet 이 GET 없이 바로 실패 · 모의 아님 · /api/health 가 쓰는 getAccessToken 도 같은 실패
  fs.rmSync(path.join(SHARED_DIR, TOKEN_FILE));
  const g0 = gets;
  // 서버 원본 메모리에는 아직 30분 넘는 토큰이 있다(파일을 지워도 메모리 것을 씀) — 토스가 그것을 거절하면(401) 파일을 다시 보고 실패한다
  cfg.valid = 'nothing-valid';
  const t0 = Date.now();
  const e = await tossGet('/nofile', {}, 'MARKET_DATA').then(() => null, (x: unknown) => x);
  const waited = Date.now() - t0;
  check(`서버 경로(진짜 시계) — 401 뒤 파일 없음 → 상한(${FILE_WAIT_MS / 1000}초) 기다린 뒤 TossAuthError(401) · 모의 시세로 바꾸지 않음`, e instanceof TossAuthError && e.status === 401 && waited >= FILE_WAIT_MS - 50 && waited < FILE_WAIT_MS + 5 * SEC && isMockMode() === false, `${String(e)} ${waited}ms`);
  const e2 = await getAccessToken().then(() => null, (x: unknown) => x);
  check('그 뒤 getAccessToken(진단 /api/health) 은 기다리지 않고 「파일 없음」 실패 · 가짜 토스 GET 더 없음', e2 instanceof TossAuthError && /파일 없음/.test((e2 as Error).message) && gets - g0 === 1, `${gets - g0} ${String(e2)}`);

  process.env.TOSS_TOKEN_SOURCE = 'flie';
  const e3 = await getAccessToken().then(() => null, (x: unknown) => x);
  check('틀린 스위치 값(flie) — 발급하지 않고 실패 · 모의 아님', e3 instanceof TossAuthError && /TOSS_TOKEN_SOURCE/.test((e3 as Error).message) && isMockMode() === false);
  process.env.TOSS_TOKEN_SOURCE = 'file';
  check('4절 동안 발급 요청 0', tokenPosts === posts0, `${tokenPosts - posts0}`);
}

// ───────── 5. 함께 켜기 1시간 ─────────
out('━━━ 5. 함께 켜기 — 가짜 관리 프로세스(5초마다) + file 모드(10초마다 요청)를 가짜 시계로 1시간 · 발급은 관리 프로세스만 · 401 되풀이 0');
{
  resetCfg(); // 가짜 토스는 마지막 발급 토큰만 받는다
  const dir = freshDir();
  const posts0 = tokenPosts;
  const managerLogs: string[] = [];
  const manager = new TokenManager({ dir, key: { clientId: FAKE_ID, clientSecret: FAKE_SECRET, baseUrl: BASE_URL }, log: (l) => managerLogs.push(l) });
  let now = T0;
  const src = createFileTokenSource({
    dir,
    now: () => now,
    sleep: async (ms) => {
      now += ms;
      await manager.tick(now);
    },
    log: (l) => authLogs.push(l),
  });
  let ok = 0;
  let unauthorized = 0;
  let repeated = 0;
  let failed = 0;
  let lastTick = -Infinity;
  for (now = T0; now <= T0 + 60 * MIN; now += 5 * SEC) {
    if (now - lastTick >= 5 * SEC) {
      await manager.tick(now);
      lastTick = now;
    }
    if ((now - T0) % (10 * SEC) !== 0) continue;
    // httpClient 처럼 — 401 이면 invalidate 하고 한 번 더(되풀이 = 같은 요청에 401 두 번)
    try {
      let done = false;
      for (let attempt = 1; attempt <= 2 && !done; attempt++) {
        const token = await src.get();
        const res = await fetch(`${BASE_URL}/sim`, { headers: { Authorization: `Bearer ${token}` } });
        if (res.status === 401) {
          unauthorized++;
          if (attempt === 2) repeated++;
          src.invalidate();
        } else done = true;
      }
      if (done) ok++;
      else failed++;
    } catch {
      failed++;
    }
  }
  const issuedBy = tokenPosts - posts0;
  check(`1시간 — 발급 ${issuedBy}번 = 관리 프로세스 발급 ${manager.issueCalls}번(처음 1 + 만료 10분 전 갱신 1)`, issuedBy === manager.issueCalls && issuedBy === 2, `${issuedBy} / ${manager.issueCalls}`);
  check(`요청 361번 모두 성공 · 401 되풀이 0 · 401 은 갱신 1번에 1번(${unauthorized}) — 파일의 새 seq 로 바로 다시 보냄`, ok === 361 && repeated === 0 && unauthorized === 1 && failed === 0, `ok=${ok} 401=${unauthorized} 되풀이=${repeated} fail=${failed}`);
  check('관리 프로세스 로그에 값 0(seq · 시각만)', managerLogs.length > 0);
  authLogs.push(...managerLogs);
  check('공용 자리 파일 = token.json · status.json 둘(읽는 쪽이 지운 · 남긴 것 0)', filesIn(dir).join(',') === [STATUS_FILE, TOKEN_FILE].sort().join(','), filesIn(dir).join(','));
}

// ───────── 6. 앱 코드 범위 · 값 0 ─────────
out(`━━━ 6. 앱 코드 범위 — ${chasuLabel(root, CHASU)} 매매 · 계좌 · 시세 파일 0줄 · 시험 출력에 값 0`);
{
  const paths = ['server/autoTrading', 'server/rules', 'src/services/toss/market.ts', 'src/services/toss/account.ts'];
  const globs = fs.readdirSync(path.join(root, 'server')).filter((f) => f.startsWith('buyJudge')).map((f) => `server/${f}`);
  const all = [...paths, ...globs];
  const d = chasuDiff(root, CHASU, [], all);
  const u = chasuUntracked(root, CHASU, all);
  check(`git diff ${chasuLabel(root, CHASU)} -- ${all.join(' ')} 0줄(그 차수 범위만)`, d.status === 0 && d.stdout === '' && u.length === 0 && globs.length > 0, `${d.stdout.split('\n').length}줄 · 새 ${u.join(', ')}`);
  const values = [FAKE_ID, FAKE_SECRET, ...issued, ...handMade];
  const hay = [...printed, ...authLogs].join('\n');
  check(`가짜 값 ${values.length}개(키 2 · 발급 토큰 ${issued.length} · 손 토큰 ${handMade.length})가 시험 출력 · 인증 로그 어디에도 없음`, values.every((v) => !hay.includes(v)) && issued.length >= 5 && handMade.length >= 5);
  check('인증 로그는 이유 종류 · seq 만(토큰 머리글 · 응답 칸 이름 없음)', !/Bearer|access_token|client_secret/i.test(hay) && authLogs.length > 0);
}

// ───────── 7. 확인 줄 ─────────
out('━━━ 7. 확인 줄 deploy/check-toss-token.sh — pm2 상태 · status.json 2분 · token.json 600 · 남은 분 · 값 0');
{
  const bin = path.join(tmpRoot, 'bin');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'pm2'), `#!/bin/bash
[ "$1" = "jlist" ] && echo "[{\\"name\\":\\"other-project\\",\\"pm2_env\\":{\\"status\\":\\"online\\"}},{\\"name\\":\\"toss-token\\",\\"pm2_env\\":{\\"status\\":\\"\${FAKE_STATE:-online}\\"}}]"
exit 0
`, { mode: 0o755 });
  const run = (dir: string, state = 'online') => spawnSync('/bin/bash', [path.join(root, 'deploy', 'check-toss-token.sh')], {
    encoding: 'utf8',
    env: { PATH: `${bin}:${process.env.PATH}`, HOME: tmpRoot, TOSS_COMMON_DIR: dir, FAKE_STATE: state },
  });
  const dir = freshDir();
  const tok = writeShared(dir, 7, Date.now() + 42 * MIN + 30 * SEC);
  writeJsonAtomic(path.join(dir, STATUS_FILE), { checkedAt: Date.now() - 20 * SEC, lastIssuedAt: null, nextRefreshAt: null, seq: 7, lastFailure: null, failures: 0 });
  const good = run(dir);
  printed.push(good.stdout, good.stderr);
  check('정상 — 종료 0 · online · 마지막 살핌 초 · 권한 600 · 만료까지 42분 · seq 7', good.status === 0 && /✓ pm2 toss-token: online/.test(good.stdout) && /✓ token\.json 권한 600 · 만료까지 42분 · seq 7/.test(good.stdout) && /결과: 정상/.test(good.stdout), good.stdout + good.stderr);
  check('출력에 토큰 값 0', !good.stdout.includes(tok.accessToken) && !good.stderr.includes(tok.accessToken));
  writeJsonAtomic(path.join(dir, STATUS_FILE), { checkedAt: Date.now() - 3 * MIN, lastIssuedAt: null, nextRefreshAt: null, seq: 7, lastFailure: null, failures: 0 });
  const stale = run(dir, 'stopped');
  printed.push(stale.stdout);
  check('꺼짐 — pm2 stopped · 마지막 살핌 2분 넘음 → ⚠️ · 종료 1', stale.status === 1 && /⚠️ pm2 toss-token: stopped/.test(stale.stdout) && /2분 넘음/.test(stale.stdout), stale.stdout);
  fs.chmodSync(path.join(dir, TOKEN_FILE), 0o644);
  writeJsonAtomic(path.join(dir, STATUS_FILE), { checkedAt: Date.now(), lastIssuedAt: null, nextRefreshAt: null, seq: 7, lastFailure: { kind: '429', at: Date.now() }, failures: 2 });
  const perm = run(dir);
  printed.push(perm.stdout);
  check('token.json 644 · 발급 실패 중 → ⚠️ 둘 · 종료 1', perm.status === 1 && /token\.json 권한이 600 이 아님/.test(perm.stdout) && /발급이 실패하는 중/.test(perm.stdout) && /마지막 실패 종류 429/.test(perm.stdout), perm.stdout);
  const empty = run(freshDir());
  check('공용 자리 비었음 → status · token 없음 ⚠️ · 종료 1', empty.status === 1 && /status\.json 없음/.test(empty.stdout) && /token\.json 없음/.test(empty.stdout), empty.stdout);
}

console.error = origError;
server.close();
fs.rmSync(tmpRoot, { recursive: true, force: true });
console.log(`\n결과: 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
