/**
 * 맥에서 토스 토큰을 실수로 발급하지 않게 막는 시험 — `npm run tossguard:test`(v2.93.2 · 맥 토스 발급 끄기) · ⚠️ `DB_PATH=<사본>` 으로만(맨 첫 import).
 *
 * 까닭: 토스는 같은 키로 새 토큰을 발급하면 앞 토큰을 끊는다. 2026-12-15 맥에서 돈 AlphaScope 가 같은 키로 발급해 오라클 공용 토큰이 끊겼다(운영 시세 0).
 * 진짜 토스 0 — 「토스」 자리는 모두 이 시험이 띄운 셈 서버(127.0.0.1 · 받은 요청을 모두 센다)다. `.env` 를 읽지 않는다. 키 · 토큰은 가짜 값.
 *
 * 1. 발급 주소 글자(`oauth2/token`)가 `src` · `server` · `scripts` · `python` · `tossToken` 에서 `tossToken/issue.ts` · 그 시험 · 이 시험 말고 0
 * 2. `TOSS_TOKEN_SOURCE` 가 `file` 이 아닌 모든 값(없음 · 빈 값 · `issue` · 틀린 값)에서 키가 있어도 모의 모드 · 토큰 찾기 · 토스 GET 이 요청 없이 실패(가짜 fetch 로 셈 0)
 *    + 맥 모양으로 서버를 실제로 켜면 모의 · 로그 「발급하지 않습니다」 한 줄 · 셈 서버 요청 0(꼭 지킬 동작 2)
 *    + 오라클 모양(`file` + 가짜 토큰 파일 + 셈 서버)으로 켜면 파일 토큰으로 시세를 받고 · 401 이면 `refresh.request` 만 · 발급 POST 0(꼭 지킬 동작 4)
 * 3. `tossToken/main.ts` 를 맥(`darwin`)이나 표시 환경 변수(`TOSS_TOKEN_MANAGER=on`) 없이 켜면 발급 0 · 바로 끝남(종료 1) · pm2 설정에만 표시
 * 4. 시험 서버 환경(`scripts/lib/testServerEnv.ts`)이 진짜 토스 주소 · 진짜 공용 토큰 자리를 가리키지 않음 · 서버를 띄우는 시험은 모두 그 스위치를 펼침
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import { TEST_SERVER_SWITCHES, testTossEnv, testPort } from './lib/testServerEnv';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { MANAGER_FLAG, MANAGER_FLAG_ON, managerBlock } from '../tossToken/guard';
import { TOKEN_FILE, REQUEST_FILE, writeJsonAtomic } from '../tossToken/files';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const tsx = path.join(root, 'node_modules/.bin/tsx');
const REAL_COMMON = path.join(os.homedir(), 'projects', '_common', 'toss');

let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = '') {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? ` — ${detail}` : ''}`);
}

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'as-tossguard-'));
const FAKE_ID = `fake-id-${process.pid}`;
const FAKE_SECRET = `fake-secret-${Math.random().toString(36).slice(2)}`;

// ───────── 셈 서버(토스 자리) ─────────
interface Counter { all: string[]; posts: number; valid: string | null; prices: number }
const counter: Counter = { all: [], posts: 0, valid: null, prices: 0 };
const tossStandIn = http.createServer((req, res) => {
  const p = new URL(req.url ?? '/', 'http://x').pathname;
  counter.all.push(`${req.method} ${p}`);
  const json = (status: number, body: unknown) => res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
  if (req.method === 'POST') {
    counter.posts++;
    return json(200, { access_token: `ISSUED-${counter.posts}`, token_type: 'Bearer', expires_in: 3600 });
  }
  if ((req.headers.authorization ?? '') !== `Bearer ${counter.valid}`) return json(401, { error: 'unauthorized' });
  if (p === '/api/v1/prices') {
    counter.prices++;
    return json(200, { result: [{ symbol: 'AAPL', lastPrice: '123.45', timestamp: new Date().toISOString() }] });
  }
  return json(200, { result: {} });
});
await new Promise<void>((r) => tossStandIn.listen(0, '127.0.0.1', r));
const STAND_IN = `http://127.0.0.1:${(tossStandIn.address() as { port: number }).port}`;
const resetCounter = (valid: string | null = null) => Object.assign(counter, { all: [], posts: 0, valid, prices: 0 });

// ───────── 1. 발급 주소 글자 ─────────
console.log('━━━ 1. 발급 주소 글자 — tossToken/issue.ts · 그 시험 · 이 시험 말고 0');
{
  const NEEDLE = ['oauth2', 'token'].join('/');
  const ALLOWED = new Set(['tossToken/issue.ts', 'scripts/tossTokenSelfTest.ts', 'scripts/tossGuardSelfTest.ts']);
  const SKIP = new Set(['node_modules', '.venv', 'venv', '__pycache__', 'dist', '.git']);
  const found: string[] = [];
  let scanned = 0;
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (SKIP.has(e.name)) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (/\.(ts|tsx|mts|cts|js|mjs|cjs|py|sh|json)$/.test(e.name)) {
        scanned++;
        if (fs.readFileSync(full, 'utf8').includes(NEEDLE)) found.push(path.relative(root, full));
      }
    }
  };
  for (const d of ['src', 'server', 'scripts', 'python', 'tossToken']) if (fs.existsSync(path.join(root, d))) walk(path.join(root, d));
  const extra = found.filter((f) => !ALLOWED.has(f));
  check(`발급 주소 글자 — 허용 세 곳 말고 0(훑은 파일 ${scanned}개)`, extra.length === 0 && scanned > 100, extra.join(', '));
  check('발급 코드는 tossToken/issue.ts 에 있음(한 곳)', found.includes('tossToken/issue.ts'));
  check('앱 인증(src/services/toss/auth.ts)에 POST · 키 읽기 없음', !/method:\s*'POST'|TOSS_CLIENT_ID|TOSS_CLIENT_SECRET|client_credentials/.test(fs.readFileSync(path.join(root, 'src/services/toss/auth.ts'), 'utf8')));
}

// ───────── 2. file 이 아니면 모의 · 요청 0 ─────────
console.log('━━━ 2. file 이 아니면 모의 모드 · 토스 요청 0(가짜 fetch 로 셈)');
{
  const realFetch = globalThis.fetch;
  let fetches = 0;
  globalThis.fetch = (async (...a: Parameters<typeof fetch>) => {
    fetches++;
    return realFetch(...a);
  }) as typeof fetch;
  const logs: string[] = [];
  const origLog = console.log;
  console.log = (...a: unknown[]) => {
    const line = a.map(String).join(' ');
    logs.push(line);
    if (!line.startsWith('[toss]')) origLog(...a);
  };
  process.env.TOSS_CLIENT_ID = FAKE_ID;
  process.env.TOSS_CLIENT_SECRET = FAKE_SECRET;
  process.env.TOSS_BASE_URL = STAND_IN;
  process.env.TOSS_COMMON_DIR = path.join(tmpRoot, 'no-common');
  const { tossTokenSource } = await import('../src/services/toss/tokenSource');
  const { getAccessToken, TossAuthError } = await import('../src/services/toss/auth');
  const { tossGet } = await import('../src/services/toss/httpClient');
  const { fetchPrice } = await import('../src/services/toss/market');
  const { isMockMode } = await import('../server/mockData');
  const values: (string | undefined)[] = [undefined, '', 'issue', ' issue ', 'flie', 'File', 'FILE', 'file2'];
  for (const v of values) {
    if (v === undefined) delete process.env.TOSS_TOKEN_SOURCE;
    else process.env.TOSS_TOKEN_SOURCE = v;
    const errs = await Promise.all([getAccessToken(), tossGet('/api/v1/prices', { symbols: 'AAPL' }, 'MARKET_DATA'), fetchPrice('AAPL')].map((p) => p.then(() => null, (e: unknown) => e)));
    check(`TOSS_TOKEN_SOURCE=${v === undefined ? '(없음)' : JSON.stringify(v)} · 키 있음 — 모의 모드 · 토큰 · GET · 시세 모두 요청 없이 TossAuthError(0)`,
      tossTokenSource() === 'mock' && isMockMode() && errs.every((e) => e instanceof TossAuthError && (e as InstanceType<typeof TossAuthError>).status === 0) && fetches === 0,
      `fetch ${fetches} · ${errs.map(String).join(' / ')}`);
  }
  check('그동안 셈 서버 요청 0 · 공용 자리 만들지 않음', counter.all.length === 0 && !fs.existsSync(path.join(tmpRoot, 'no-common')), counter.all.join(', '));
  const lines = logs.filter((l) => l.includes('토스 발급을 하지 않습니다'));
  check('로그 「맥 · 시험은 토스 발급을 하지 않습니다 — 가짜 시세」 한 줄(여러 번 판단해도) · 키 · 값 없음', lines.length === 1 && lines[0].includes('가짜 시세') && !lines[0].includes(FAKE_ID) && !lines[0].includes(FAKE_SECRET), lines.join(' | '));
  console.log = origLog;
  globalThis.fetch = realFetch;
  delete process.env.TOSS_TOKEN_SOURCE;
}

// ───────── 2-2 · 2-3. 서버를 실제로 켜기(맥 모양 · 오라클 모양) ─────────
const { setPassword } = await import('../server/auth');
const { getDb } = await import('../server/db');
const TEST_PW = 'selftest-tossguard-0001';
await setPassword(TEST_PW);
getDb().prepare(`DELETE FROM auth_sessions`).run();

/** 시험 서버 env — 스위치는 그대로 · 토스 칸만 이 시험이 정한다(셈 서버) */
function serverEnv(port: number, toss: Record<string, string | undefined>): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, API_PORT: String(port), INDICATORS_PORT: process.env.INDICATORS_PORT ?? '5002', ...TEST_SERVER_SWITCHES };
  for (const k of Object.keys(testTossEnv({}))) delete env[k];
  for (const [k, v] of Object.entries(toss)) if (v !== undefined) env[k] = v;
  return env;
}
async function withServer(port: number, env: NodeJS.ProcessEnv, body: (base: string, cookie: string, log: () => string) => Promise<void>): Promise<void> {
  const base = `http://127.0.0.1:${port}`;
  let log = '';
  // npx 를 거치지 않고 tsx 를 바로 띄우고 프로세스 그룹째 끈다
  const server: ChildProcess = spawn(tsx, ['server/index.ts'], { cwd: root, detached: true, env, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout!.on('data', (d) => (log += d));
  server.stderr!.on('data', (d) => (log += d));
  try {
    let up = false;
    for (let i = 0; i < 120 && !up; i++) {
      up = await fetch(`${base}/api/version`).then((r) => r.ok, () => false);
      if (!up) await new Promise((r) => setTimeout(r, 500));
    }
    if (!up) throw new Error(`시험 서버가 뜨지 않았습니다\n${log.slice(-2000)}`);
    const login = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: TEST_PW }) });
    if (!login.ok) throw new Error(`로그인 실패 ${login.status}`);
    await body(base, (login.headers.get('set-cookie') ?? '').split(';')[0], () => log);
  } finally {
    try {
      process.kill(-server.pid!, 'SIGTERM');
    } catch {
      server.kill('SIGTERM');
    }
    for (let i = 0; i < 40; i++) {
      if (!(await fetch(`${base}/api/version`).then(() => true, () => false))) break;
      await new Promise((r) => setTimeout(r, 250));
    }
  }
}

console.log('━━━ 2-2. 맥 모양(스위치 없음 · 키 있음)으로 서버를 켬 — 모의 · 로그 한 줄 · 토스 자리 요청 0');
{
  resetCounter();
  await withServer(testPort(4121), serverEnv(testPort(4121), { TOSS_CLIENT_ID: FAKE_ID, TOSS_CLIENT_SECRET: FAKE_SECRET, TOSS_BASE_URL: STAND_IN, TOSS_COMMON_DIR: path.join(tmpRoot, 'mac-common') }), async (base, cookie, log) => {
    const health = (await (await fetch(`${base}/api/health`, { headers: { cookie } })).json()) as { mock?: boolean; toss?: boolean };
    const price = (await (await fetch(`${base}/api/prices?symbol=AAPL`, { headers: { cookie } })).json()) as { mock?: boolean };
    await new Promise((r) => setTimeout(r, 1500));
    check('/api/health · /api/prices — 모의(mock: true)', health.mock === true && health.toss === false && price.mock === true, JSON.stringify({ health, price }));
    const lines = log().split('\n').filter((l) => l.includes('토스 발급을 하지 않습니다'));
    check('서버 로그 「맥 · 시험은 토스 발급을 하지 않습니다 — 가짜 시세(스위치 없음)」 한 줄', lines.length === 1 && lines[0].includes('(스위치 없음)'), lines.join(' | '));
    check('서버 로그에 키 값 0', !log().includes(FAKE_ID) && !log().includes(FAKE_SECRET));
  });
  check('토스 자리(셈 서버)로 나간 요청 0 · 발급 POST 0 · 공용 자리 만들지 않음', counter.all.length === 0 && counter.posts === 0 && !fs.existsSync(path.join(tmpRoot, 'mac-common')), counter.all.join(', '));
}

console.log('━━━ 2-3. 오라클 모양(file + 가짜 토큰 파일 + 셈 서버)으로 서버를 켬 — 파일 토큰으로 시세 · 401 이면 refresh.request 만 · 발급 0');
{
  const dir = path.join(tmpRoot, 'oracle-common');
  fs.mkdirSync(dir, { mode: 0o700 });
  const now = Date.now();
  writeJsonAtomic(path.join(dir, TOKEN_FILE), { accessToken: 'FILE-TOKEN-1', expiresAt: now + 3_600_000, issuedAt: now, seq: 1 });
  resetCounter('FILE-TOKEN-1'); // 처음에는 파일의 seq 1 을 토스가 받는다
  await withServer(testPort(4122), serverEnv(testPort(4122), { TOSS_TOKEN_SOURCE: 'file', TOSS_COMMON_DIR: dir, TOSS_BASE_URL: STAND_IN, TOSS_CLIENT_ID: '', TOSS_CLIENT_SECRET: '' }), async (base, cookie, log) => {
    const health = (await (await fetch(`${base}/api/health`, { headers: { cookie } })).json()) as { mock?: boolean; toss?: boolean };
    check('/api/health — 모의 아님 · 공용 토큰 읽음(toss: true)', health.mock === false && health.toss === true, JSON.stringify(health));
    // 이제 토스가 seq 1 을 끊는다(401) — 가짜 관리 프로세스는 refresh.request 가 생기면 seq 2 를 쓴다
    counter.valid = 'FILE-TOKEN-2';
    let requested = false;
    const watcher = (async () => {
      for (let i = 0; i < 200 && !requested; i++) {
        if (fs.existsSync(path.join(dir, REQUEST_FILE))) {
          requested = true;
          writeJsonAtomic(path.join(dir, TOKEN_FILE), { accessToken: 'FILE-TOKEN-2', expiresAt: Date.now() + 3_600_000, issuedAt: Date.now(), seq: 2 });
        } else await new Promise((r) => setTimeout(r, 100));
      }
    })();
    const res = await fetch(`${base}/api/prices?symbol=AAPL`, { headers: { cookie } });
    const body = (await res.json()) as { price?: { close?: number }; mock?: boolean };
    await watcher;
    check('시세 — 401 뒤 refresh.request → 새 seq 토큰으로 다시 받아 123.45 · 모의 아님', res.status === 200 && body.price?.close === 123.45 && body.mock === false && requested, `${res.status} ${JSON.stringify(body).slice(0, 200)}`);
    check('토스 자리 요청 — 첫 토큰 401 뒤 새 토큰으로 시세(발급 POST 0)', counter.posts === 0 && counter.prices >= 1 && counter.all.every((l) => l.startsWith('GET ')), counter.all.join(', '));
    check('서버 로그에 토큰 값 0', !log().includes('FILE-TOKEN-1') && !log().includes('FILE-TOKEN-2'));
  });
  check('공용 자리 — token.json · refresh.request 말고 서버가 만든 파일 0(지우기 0)', fs.readdirSync(dir).filter((f) => !f.endsWith('.tmp')).sort().join(',') === [REQUEST_FILE, TOKEN_FILE].sort().join(','), fs.readdirSync(dir).join(','));
}

// ───────── 3. 토큰 관리 프로세스 막기 ─────────
console.log('━━━ 3. tossToken/main.ts — 맥 · 표시 없음이면 발급 0 · 바로 끝남');
{
  check('판단 — 맥은 표시가 있어도 막음 · 리눅스는 표시 on 일 때만',
    managerBlock('darwin', { [MANAGER_FLAG]: MANAGER_FLAG_ON }) !== null && managerBlock('linux', {}) !== null && managerBlock('linux', { [MANAGER_FLAG]: 'ON' }) !== null && managerBlock('linux', { [MANAGER_FLAG]: MANAGER_FLAG_ON }) === null);
  const keyFile = path.join(tmpRoot, 'key.env');
  fs.writeFileSync(keyFile, `TOSS_CLIENT_ID=${FAKE_ID}\nTOSS_CLIENT_SECRET=${FAKE_SECRET}\nTOSS_BASE_URL=${STAND_IN}\n`, { mode: 0o600 });
  const pretend = (platform: string) => {
    const f = path.join(tmpRoot, `pretend-${platform}.mjs`);
    fs.writeFileSync(f, `Object.defineProperty(process, 'platform', { value: '${platform}' });\n`);
    return ['--import', pathToFileURL(f).href];
  };
  const runMain = (pre: string[], flag: string | undefined, common: string) =>
    new Promise<{ code: number | null; out: string; ms: number }>((resolve) => {
      const env: NodeJS.ProcessEnv = { PATH: process.env.PATH, HOME: tmpRoot, TOSS_COMMON_DIR: common, TOSS_KEY_FILE: keyFile, TOSS_TOKEN_POLL_MS: '200', ...(flag === undefined ? {} : { [MANAGER_FLAG]: flag }) };
      const t0 = Date.now();
      const p = spawn(tsx, [...pre, path.join(root, 'tossToken/main.ts')], { cwd: tmpRoot, env, stdio: ['ignore', 'pipe', 'pipe'] });
      let out = '';
      p.stdout.on('data', (c) => (out += c));
      p.stderr.on('data', (c) => (out += c));
      const kill = setTimeout(() => p.kill('SIGTERM'), 20_000);
      p.on('close', (code) => {
        clearTimeout(kill);
        resolve({ code, out, ms: Date.now() - t0 });
      });
    });
  const cases: { name: string; pre: string[]; flag: string | undefined; want: RegExp }[] = [
    { name: '맥(darwin) · 표시 on', pre: pretend('darwin'), flag: MANAGER_FLAG_ON, want: /맥\(darwin\)/ },
    { name: '리눅스 · 표시 없음', pre: pretend('linux'), flag: undefined, want: /TOSS_TOKEN_MANAGER=on 이 없습니다/ },
    { name: '리눅스 · 표시 틀림(ON)', pre: pretend('linux'), flag: 'ON', want: /TOSS_TOKEN_MANAGER=on 이 없습니다/ },
  ];
  if (process.platform === 'darwin') cases.push({ name: '이 맥 그대로(흉내 없음) · 표시 on', pre: [], flag: MANAGER_FLAG_ON, want: /맥\(darwin\)/ });
  for (const c of cases) {
    resetCounter();
    const common = fs.mkdtempSync(path.join(tmpRoot, 'mgr-'));
    const r = await runMain(c.pre, c.flag, common);
    check(`${c.name} — 종료 1 · 까닭 한 줄 · 발급 POST 0 · token.json 없음 · 바로 끝남(${(r.ms / 1000).toFixed(1)}초)`,
      r.code === 1 && c.want.test(r.out) && counter.posts === 0 && counter.all.length === 0 && !fs.existsSync(path.join(common, TOKEN_FILE)) && r.ms < 15_000 && !r.out.includes(FAKE_ID),
      `${r.code} ${counter.all.join(',')} ${r.out.slice(0, 200)}`);
  }
  // 대조 — 리눅스 · 표시 on 이면 이 시험의 셈 서버로 발급한다(막기 시험이 발급을 셀 수 있음을 보임)
  resetCounter();
  const common = fs.mkdtempSync(path.join(tmpRoot, 'mgr-'));
  const ctl = spawn(tsx, [...pretend('linux'), path.join(root, 'tossToken/main.ts')], {
    cwd: tmpRoot, stdio: 'ignore',
    env: { PATH: process.env.PATH, HOME: tmpRoot, TOSS_COMMON_DIR: common, TOSS_KEY_FILE: keyFile, TOSS_TOKEN_POLL_MS: '200', [MANAGER_FLAG]: MANAGER_FLAG_ON },
  });
  for (let i = 0; i < 300 && !fs.existsSync(path.join(common, TOKEN_FILE)); i++) await new Promise((r) => setTimeout(r, 100));
  await new Promise<void>((r) => { ctl.once('close', () => r()); ctl.kill('SIGTERM'); });
  check('대조 — 리눅스 · 표시 on 이면 발급 POST 1 · token.json 생김(셈 서버)', counter.posts === 1 && fs.existsSync(path.join(common, TOKEN_FILE)), `${counter.posts}`);

  const req = (await import('node:module')).createRequire(import.meta.url);
  const eco = req(path.join(root, 'deploy/ecosystem.config.cjs')) as { apps: { name: string; env?: Record<string, string> }[] };
  const tok = eco.apps.find((a) => a.name === 'toss-token');
  check(`pm2 설정 — toss-token 에만 표시 ${MANAGER_FLAG}=${MANAGER_FLAG_ON}`, tok?.env?.[MANAGER_FLAG] === MANAGER_FLAG_ON && eco.apps.filter((a) => a.name !== 'toss-token').every((a) => a.env?.[MANAGER_FLAG] === undefined));
  const deploy = fs.readFileSync(path.join(root, 'deploy/deploy.sh'), 'utf8');
  check('배포 — toss-token 은 pm2 설정 파일 + --update-env 로 다시 켬(이름만 restart 하면 옛 env 라 표시가 빠짐)', /pm2 restart "\$ECO" --only "\$TOKEN_APP" --update-env/.test(deploy) && !/pm2 restart "\$TOKEN_APP"/.test(deploy));
}

// ───────── 4. 시험 서버 환경 ─────────
console.log('━━━ 4. 시험 서버 환경 — 진짜 토스 주소 · 진짜 공용 토큰 자리를 가리키지 않음');
{
  const realHost = /(^|\.)tossinvest\.com$/i;
  const host = (u: string) => {
    try {
      return new URL(u).hostname;
    } catch {
      return '';
    }
  };
  const s = { ...TEST_SERVER_SWITCHES } as Record<string, string>;
  check('가짜 토스 없이 — 모의(TOSS_TOKEN_SOURCE 빈 값) · 주소 127.0.0.1 · 진짜 공용 자리 아님 · 없는 자리 · 키 빈 값',
    s.TOSS_TOKEN_SOURCE === '' && host(s.TOSS_BASE_URL) === '127.0.0.1' && !realHost.test(host(s.TOSS_BASE_URL)) && path.resolve(s.TOSS_COMMON_DIR) !== REAL_COMMON && !fs.existsSync(s.TOSS_COMMON_DIR) && s.TOSS_CLIENT_ID === '' && s.TOSS_CLIENT_SECRET === '',
    JSON.stringify({ src: s.TOSS_TOKEN_SOURCE, base: s.TOSS_BASE_URL, dir: s.TOSS_COMMON_DIR }));
  // 가짜 토스를 먼저 import 한 시험(cashflow:test 꼴) — 그 가짜 값을 그대로
  const probe = path.join(tmpRoot, 'probe.mts');
  fs.writeFileSync(probe, `await import(${JSON.stringify(pathToFileURL(path.join(here, 'lib/fakeToss.ts')).href)});
const { TEST_SERVER_SWITCHES } = await import(${JSON.stringify(pathToFileURL(path.join(here, 'lib/testServerEnv.ts')).href)});
const { TOSS_TOKEN_SOURCE, TOSS_BASE_URL, TOSS_COMMON_DIR } = TEST_SERVER_SWITCHES;
console.log('PROBE ' + JSON.stringify({ TOSS_TOKEN_SOURCE, TOSS_BASE_URL, TOSS_COMMON_DIR }));
process.exit(0);
`);
  const r = spawnSync(tsx, [probe], { cwd: tmpRoot, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: tmpRoot, DB_PATH: process.env.DB_PATH }, timeout: 120_000 });
  const got = JSON.parse((r.stdout.split('\n').find((l) => l.startsWith('PROBE ')) ?? 'PROBE {}').slice(6)) as Record<string, string>;
  check('가짜 토스 뒤 — file · 가짜 주소(127.0.0.1) · 가짜 자리(임시 폴더) 그대로 · 진짜 자리 아님',
    got.TOSS_TOKEN_SOURCE === 'file' && host(got.TOSS_BASE_URL ?? '') === '127.0.0.1' && !!got.TOSS_COMMON_DIR && got.TOSS_COMMON_DIR.includes('as-faketoss-') && path.resolve(got.TOSS_COMMON_DIR) !== REAL_COMMON,
    `${r.status} ${r.stdout.slice(0, 300)} ${r.stderr.slice(0, 300)}`);
  // 서버를 띄우는 시험은 모두 스위치를 펼친다(이 시험은 토스 칸을 스스로 정함)
  const spawners = fs.readdirSync(here).filter((f) => /SelfTest\.ts$/.test(f) && f !== 'tossGuardSelfTest.ts')
    .filter((f) => /spawn\([^)]*['"]server\/index\.ts['"]/.test(fs.readFileSync(path.join(here, f), 'utf8')));
  const missing = spawners.filter((f) => !fs.readFileSync(path.join(here, f), 'utf8').includes('...TEST_SERVER_SWITCHES'));
  check(`서버를 띄우는 시험 ${spawners.length}개 — 모두 TEST_SERVER_SWITCHES 를 펼침`, spawners.length >= 5 && missing.length === 0, missing.join(', '));
}

tossStandIn.close();
fs.rmSync(tmpRoot, { recursive: true, force: true });
console.log(`\n결과: 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
