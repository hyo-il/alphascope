/**
 * 토스 토큰 관리 프로세스 시험 — `npm run tosstoken:test`(v2.92.4 · `tossToken/` · 규칙 `docs/토스토큰공유.md`).
 *
 * 진짜 토스 0 — 가짜 토스 서버(127.0.0.1 빈 포트) · 가짜 시계(`tick(now)`) · 가짜 공용 자리(임시 폴더)로만 돈다. `.env` 를 읽지 않는다.
 * 토큰 · 키 값은 찍지 않는다(가짜 값도 「(가림)」).
 *
 * 1. 한 곳 발급   2. 갱신 시각 · 권한 600 · 반쪽 파일 0   3. 다시 받기 요청   4. 실패 · 재시작   5. AlphaScope 그대로   6. 값 0
 *
 * 첫 import `requireCopyDb`: 이 시험은 DB 를 열지 않지만 모든 `:test` 와 같은 안전 줄이라 둔다(`CLAUDE.md` 2-2).
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { REFRESH_MARGIN_MS, REQUEST_FILE, STATUS_FILE, TOKEN_FILE, readStatus, readToken, writeJsonAtomic } from '../tossToken/files';
import { MANAGER_FLAG, MANAGER_FLAG_ON } from '../tossToken/guard';
import { readKeyFile, type TossKey } from '../tossToken/issue';
import { BACKOFF_BASE_MS, REQUEST_MIN_GAP_MS, TokenManager } from '../tossToken/manager';
import { createTokenReader } from '../tossToken/reader';
import { chasuDiff } from './lib/chasuRange';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const tsx = path.join(root, 'node_modules/.bin/tsx');
const BASE_COMMIT = '2d01a19';
/** 그 차수(토큰 관리 ①) 마지막 커밋 — 버전을 올리지 않은 차수라 changelog 로 끝을 못 찾아 직접 적는다(`chasuRange` 머리) */
const END_COMMIT = 'c91862e';

let pass = 0;
let fail = 0;
/** 찍은 글 전부 — 6. 에서 값이 없는지 본다 */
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
const issuedValues: string[] = [];
/** 찍을 글에서 가짜 값을 가린다 */
const mask = (s: string) => [FAKE_ID, FAKE_SECRET, ...issuedValues].reduce((acc, v) => acc.split(v).join('(가림)'), s);

type Mode = 'ok' | 401 | 429 | 500 | 'drop';
let mode: Mode = 'ok';
let calls = 0;
let badForm = 0;
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    if (req.method !== 'POST' || req.url !== '/oauth2/token') {
      res.writeHead(404).end();
      return;
    }
    calls++;
    const f = new URLSearchParams(body);
    if (req.headers['content-type'] !== 'application/x-www-form-urlencoded' || f.get('grant_type') !== 'client_credentials' || f.get('client_id') !== FAKE_ID || f.get('client_secret') !== FAKE_SECRET) badForm++;
    if (mode === 'drop') {
      req.socket.destroy();
      return;
    }
    if (mode !== 'ok') {
      res.writeHead(mode, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'fake', echo: FAKE_SECRET }));
      return;
    }
    const v = `FAKE-TOKEN-${calls}-${Math.random().toString(36).slice(2)}`;
    issuedValues.push(v);
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ access_token: v, token_type: 'Bearer', expires_in: 3600 }));
  });
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const port = (server.address() as { port: number }).port;
const KEY: TossKey = { clientId: FAKE_ID, clientSecret: FAKE_SECRET, baseUrl: `http://127.0.0.1:${port}` };

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'as-tosstoken-'));
let dirN = 0;
const freshDir = () => path.join(tmpRoot, `common-${++dirN}`);
const logs: string[] = [];
const newManager = (dir: string) => new TokenManager({ dir, key: KEY, log: (l) => logs.push(l) });
const modeOf = (f: string) => fs.statSync(f).mode & 0o777;
const T0 = Date.UTC(2026, 11, 9, 3, 0, 0);
const SEC = 1000;

// ───────── 1. 한 곳 발급 ─────────
out('━━━ 1. 한 곳 발급 — 관리 프로세스만 가짜 토스에 발급 요청 · 읽는 쪽은 0');
const dir1 = freshDir();
{
  const m = newManager(dir1);
  await m.tick(T0);
  const t = readToken(dir1);
  check('처음 tick — 토큰 없음 → 발급 1번 · seq 1 · 만료 = 발급 + 3600초', calls === 1 && t?.seq === 1 && t.issuedAt === T0 && t.expiresAt === T0 + 3600 * SEC, `calls=${calls} seq=${t?.seq}`);
  check('발급 요청 꼴 = 토스 명세(POST /oauth2/token · form-urlencoded · client_credentials · 키 두 칸)', badForm === 0);
  const before = calls;
  const reader = createTokenReader(dir1);
  const got = [reader.get(T0 + 1 * SEC), reader.get(T0 + 50 * 60 * SEC), reader.get(T0 + 59 * 60 * SEC)];
  check('읽는 쪽 get — 파일의 토큰을 돌려줌(만료 5분 안이면 다시 읽음)', got.every((g) => g?.seq === 1));
  check('읽는 쪽 get — 만료가 지나면 null(발급하지 않음)', reader.get(T0 + 3601 * SEC) === null);
  const r401 = reader.onUnauthorized(1, T0 + 2 * SEC);
  check('읽는 쪽 401 · 같은 seq → refresh.request {seq:1} 만 남기고 null', r401 === null && JSON.parse(fs.readFileSync(path.join(dir1, REQUEST_FILE), 'utf8')).seq === 1);
  check('읽는 쪽 refresh.request 권한 600', modeOf(path.join(dir1, REQUEST_FILE)) === 0o600, modeOf(path.join(dir1, REQUEST_FILE)).toString(8));
  check('읽는 쪽이 한 동안 가짜 토스 발급 요청 0', calls === before, `${calls - before}`);
  fs.rmSync(path.join(dir1, REQUEST_FILE));
  const readerSrc = fs.readFileSync(path.join(root, 'tossToken/reader.ts'), 'utf8');
  check('reader.ts — 발급 함수 · 키 파일 · 토스 주소를 쓰지 않음(소스 검사)', !/from '\.\/issue'|oauth2|key\.env|KEY_FILE|fetch\(/.test(readerSrc.replace(/\/\*\*[\s\S]*?\*\//g, '')));
  check('tossToken/ — AlphaScope 서버 코드(server · src)를 import 하지 않음', fs.readdirSync(path.join(root, 'tossToken')).every((f) => !/from '\.\.\/(server|src)\//.test(fs.readFileSync(path.join(root, 'tossToken', f), 'utf8'))));
}

// ───────── 2. 갱신 시각 · 권한 · 반쪽 파일 ─────────
out('━━━ 2. 갱신 시각(만료 10분 전) · token.json 600 · 쓰는 중 읽어도 반쪽 파일 0');
{
  const dir = freshDir();
  const m = newManager(dir);
  await m.tick(T0);
  const c0 = calls;
  const refreshAt = T0 + 3600 * SEC - REFRESH_MARGIN_MS;
  await m.tick(refreshAt - 1);
  check('만료 10분 전 1ms 앞 — 발급 0', calls === c0);
  check('status.json 다음 갱신 시각 = 만료 − 10분', readStatus(dir)?.nextRefreshAt === refreshAt);
  await m.tick(refreshAt);
  const t = readToken(dir);
  check('만료 10분 전 — 갱신 1번 · seq 2', calls === c0 + 1 && t?.seq === 2 && t.issuedAt === refreshAt, `calls=${calls - c0} seq=${t?.seq}`);
  await m.tick(refreshAt + 5 * SEC);
  check('갱신 바로 뒤 tick — 다시 발급 0', calls === c0 + 1);
  check('token.json 권한 600', modeOf(path.join(dir, TOKEN_FILE)) === 0o600, modeOf(path.join(dir, TOKEN_FILE)).toString(8));
  check('status.json 권한 600', modeOf(path.join(dir, STATUS_FILE)) === 0o600);
  check('공용 자리 권한 700(새로 만들 때)', modeOf(dir) === 0o700, modeOf(dir).toString(8));

  // 다른 프로세스가 계속 읽는 동안 같은 파일을 여러 번 바꿔 쓴다 — 읽는 쪽 JSON 실패 · 없음 0
  const file = path.join(dir, TOKEN_FILE);
  const pad = 'x'.repeat(200_000);
  let writes = 0;
  // 읽기 시작 전에 큰 파일을 한 번 써 둔다(처음 읽는 파일도 같은 모양)
  writeJsonAtomic(file, { accessToken: 'pad', expiresAt: 0, issuedAt: 0, seq: writes++, pad });
  const child = spawn(process.execPath, ['-e', `
    const fs = require('node:fs'); let reads = 0, bad = 0; const end = Date.now() + 1500;
    process.stdout.write('ready\\n');
    while (Date.now() < end) { try { const t = JSON.parse(fs.readFileSync(${JSON.stringify(file)}, 'utf8')); if (typeof t.seq !== 'number' || t.pad.length !== 200000) bad++; } catch { bad++; } reads++; }
    process.stdout.write(JSON.stringify({ reads, bad }));`], { stdio: ['ignore', 'pipe', 'pipe'] });
  let childOut = '';
  child.stdout.on('data', (c) => (childOut += c));
  await new Promise<void>((r) => child.stdout.once('data', () => r()));
  const end = Date.now() + 1200;
  while (Date.now() < end) writeJsonAtomic(file, { accessToken: 'pad', expiresAt: 0, issuedAt: 0, seq: writes++, pad });
  await new Promise<void>((r) => child.on('close', () => r()));
  const res = JSON.parse(childOut.replace(/^ready\n/, '')) as { reads: number; bad: number };
  check(`쓰는 중 읽기 — 반쪽 파일 0(쓰기 ${writes}번 · 읽기 ${res.reads}번)`, res.bad === 0 && res.reads > 100 && writes > 20, JSON.stringify(res));
  check('임시 파일이 남지 않음', fs.readdirSync(dir).every((f) => !f.endsWith('.tmp')), fs.readdirSync(dir).join(','));
}

// ───────── 3. 다시 받기 요청 ─────────
out('━━━ 3. 다시 받기 요청 — 같은 seq → 다시 발급(1분에 한 번 이하) · 다른 seq → 무시하고 지움');
{
  const dir = freshDir();
  const m = newManager(dir);
  await m.tick(T0);
  const req = path.join(dir, REQUEST_FILE);
  const reader = createTokenReader(dir);
  const c0 = calls;
  reader.onUnauthorized(1, T0 + 10 * SEC);
  await m.tick(T0 + 10 * SEC);
  check('같은 seq 요청 · 마지막 발급 1분 안 — 아직 발급 0 · 요청은 남김', calls === c0 && fs.existsSync(req));
  await m.tick(T0 + REQUEST_MIN_GAP_MS);
  check('마지막 발급 1분 뒤 — 다시 발급 1번 · seq 2 · 요청 파일 지움', calls === c0 + 1 && readToken(dir)?.seq === 2 && !fs.existsSync(req));
  check('읽는 쪽 — 401 뒤 다시 읽으면 새 seq 토큰을 받음(요청 없음)', reader.onUnauthorized(1, T0 + 61 * SEC)?.seq === 2 && !fs.existsSync(req));

  const t1 = T0 + REQUEST_MIN_GAP_MS;
  reader.onUnauthorized(2, t1 + 2 * SEC);
  await m.tick(t1 + 2 * SEC);
  reader.onUnauthorized(2, t1 + 30 * SEC);
  await m.tick(t1 + 30 * SEC);
  await m.tick(t1 + 59 * SEC);
  check('1분 안에 같은 seq 요청 두 번 — 그 1분 안 발급 0', calls === c0 + 1);
  await m.tick(t1 + 60 * SEC);
  await m.tick(t1 + 61 * SEC);
  check('1분이 지나면 한 번만 발급(seq 3) · 요청 지움', calls === c0 + 2 && readToken(dir)?.seq === 3 && !fs.existsSync(req), `calls=${calls - c0}`);

  writeJsonAtomic(req, { seq: 2 });
  await m.tick(t1 + 200 * SEC);
  check('다른(지난) seq 요청 — 발급 0 · 지움', calls === c0 + 2 && !fs.existsSync(req));
  fs.writeFileSync(req, 'not json', { mode: 0o600 });
  await m.tick(t1 + 201 * SEC);
  check('모양이 틀린 요청 — 발급 0 · 지움', calls === c0 + 2 && !fs.existsSync(req));
}

// ───────── 4. 실패 · 재시작 ─────────
out('━━━ 4. 실패 — 남은 토큰 그대로 · 종류만 로그 · 물러났다 다시 / 재시작 — 10분 넘게 남으면 발급 0');
{
  const dir = freshDir();
  const m = newManager(dir);
  await m.tick(T0);
  const file = path.join(dir, TOKEN_FILE);
  const kept = fs.readFileSync(file, 'utf8');
  const due = T0 + 3600 * SEC - REFRESH_MARGIN_MS;
  const c0 = calls;
  const logAt = logs.length;
  mode = 429;
  await m.tick(due);
  check('429 — 발급 시도 1 · token.json 바이트 그대로', calls === c0 + 1 && fs.readFileSync(file, 'utf8') === kept);
  check('429 — 로그에 「종류=429」 · status.json 마지막 실패 종류 429 · 실패 1', logs.slice(logAt).some((l) => l.includes('종류=429')) && readStatus(dir)?.lastFailure?.kind === '429' && readStatus(dir)?.failures === 1);
  await m.tick(due + BACKOFF_BASE_MS - 1);
  check('물러나는 동안(30초 안) — 다시 시도 0', calls === c0 + 1);
  mode = 'drop';
  await m.tick(due + BACKOFF_BASE_MS);
  check('30초 뒤 다시 시도 — 연결 끊김은 종류=network · 다음은 60초 뒤', calls === c0 + 2 && readStatus(dir)?.lastFailure?.kind === 'network' && logs.some((l) => l.includes('종류=network') && l.includes('60초 뒤')));
  mode = 401;
  await m.tick(due + BACKOFF_BASE_MS + 60 * SEC);
  mode = 500;
  await m.tick(due + BACKOFF_BASE_MS + 180 * SEC);
  check('401 → 종류=401 · 500 → 종류=other', logs.some((l) => l.includes('종류=401')) && readStatus(dir)?.lastFailure?.kind === 'other' && calls === c0 + 4);
  check('실패 내내 token.json 그대로', fs.readFileSync(file, 'utf8') === kept);
  mode = 'ok';
  await m.tick(due + BACKOFF_BASE_MS + 180 * SEC + 240 * SEC);
  const st = readStatus(dir);
  check('다시 되면 발급(seq 2) · 실패 수 0 · 마지막 실패 종류는 남김', readToken(dir)?.seq === 2 && st?.failures === 0 && st.lastFailure?.kind === 'other');
  check('실패 로그 — 응답 본문(가짜 비밀값 echo)이 없음', logs.every((l) => !l.includes(FAKE_SECRET) && !l.includes('echo')));

  // 재시작 — 같은 자리에서 새 관리 프로세스
  const t = readToken(dir)!;
  const c1 = calls;
  const again = newManager(dir);
  await again.tick(t.expiresAt - REFRESH_MARGIN_MS - 1);
  check('재시작 · 만료 10분 넘게 남음 — 발급 0 · seq 그대로', calls === c1 && readToken(dir)?.seq === t.seq);
  await again.tick(t.expiresAt - REFRESH_MARGIN_MS);
  check('재시작 뒤 만료 10분 전 — 발급 · seq 는 이어서 +1', calls === c1 + 1 && readToken(dir)?.seq === t.seq + 1);
  const dirShort = freshDir();
  fs.mkdirSync(dirShort, { mode: 0o700 });
  writeJsonAtomic(path.join(dirShort, TOKEN_FILE), { accessToken: 'old', expiresAt: T0 + 5 * 60 * SEC, issuedAt: T0 - 55 * 60 * SEC, seq: 7 });
  const c2 = calls;
  await newManager(dirShort).tick(T0);
  check('재시작 · 남은 토큰 10분 안 — 바로 발급 · seq 8', calls === c2 + 1 && readToken(dirShort)?.seq === 8);
}

out('━━━ 4-2. 실제 프로세스(tossToken/main.ts) — 키 파일 · 시작 · 다시 켜기 · 멈춤');
const procOut: string[] = [];
{
  const dir = freshDir();
  const keyFile = path.join(tmpRoot, 'key.env');
  fs.writeFileSync(keyFile, `TOSS_CLIENT_ID=${FAKE_ID}\nTOSS_CLIENT_SECRET=${FAKE_SECRET}\nTOSS_BASE_URL=${KEY.baseUrl}\n`, { mode: 0o600 });
  check('readKeyFile — 600 키 파일 읽음(값은 찍지 않음)', readKeyFile(keyFile).clientId === FAKE_ID);
  // 맥에서는 main.ts 가 켜지지 않는다(tossToken/guard.ts · v2.93.2) — 이 절만 「리눅스인 척」 하는 앞 import(시험 임시 폴더) + pm2 표시로 띄운다.
  // 가짜 토스(127.0.0.1)로만 발급한다 — 맥 · 표시 없음 막기는 `tossguard:test` 가 본다.
  const pretendLinux = path.join(tmpRoot, 'pretend-linux.mjs');
  fs.writeFileSync(pretendLinux, "Object.defineProperty(process, 'platform', { value: 'linux' });\n");
  const mainArgs = ['--import', pathToFileURL(pretendLinux).href, path.join(root, 'tossToken/main.ts')];
  const env = { PATH: process.env.PATH ?? '', HOME: tmpRoot, TOSS_COMMON_DIR: dir, TOSS_KEY_FILE: keyFile, TOSS_TOKEN_POLL_MS: '200', [MANAGER_FLAG]: MANAGER_FLAG_ON };
  const startProc = () => {
    const p = spawn(tsx, mainArgs, { cwd: tmpRoot, env, stdio: ['ignore', 'pipe', 'pipe'] });
    p.stdout.on('data', (c) => procOut.push(String(c)));
    p.stderr.on('data', (c) => procOut.push(String(c)));
    return p;
  };
  const stop = (p: ReturnType<typeof spawn>) => new Promise<number | null>((r) => { p.once('close', (code) => r(code)); p.kill('SIGTERM'); });
  const waitFor = async (ok: () => boolean, ms: number) => {
    const end = Date.now() + ms;
    while (Date.now() < end && !ok()) await new Promise((r) => setTimeout(r, 100));
    return ok();
  };
  const c0 = calls;
  const p1 = startProc();
  const started = await waitFor(() => readToken(dir) !== null && readStatus(dir) !== null, 30_000);
  check('켜면 — 토큰 없음 → 발급 1번 · token.json · status.json 생김', started && calls === c0 + 1, `calls=${calls - c0}`);
  await new Promise((r) => setTimeout(r, 800));
  check('켜진 동안(200ms 마다 살핌) 더 발급 0', calls === c0 + 1);
  const code1 = await stop(p1);
  check('SIGTERM — 종료 코드 0 · 토큰 파일 그대로', code1 === 0 && readToken(dir)?.seq === 1);
  const p2 = startProc();
  await waitFor(() => procOut.join('').split('시작 —').length > 2, 30_000);
  await new Promise((r) => setTimeout(r, 1000));
  check('다시 켜기 · 남은 토큰 10분 넘게 — 발급 0', calls === c0 + 1, `calls=${calls - c0}`);
  await stop(p2);

  fs.chmodSync(keyFile, 0o644);
  const bad = spawnSync(tsx, mainArgs, { cwd: tmpRoot, env, encoding: 'utf8', timeout: 60_000 });
  procOut.push(bad.stdout, bad.stderr);
  check('키 파일 권한 644 — 시작하지 않음(종료 1 · 안내) · 발급 0', bad.status === 1 && bad.stderr.includes('권한이 600 이 아닙니다') && calls === c0 + 1, `${bad.status}`);
}

// ───────── 5. AlphaScope 그대로 ─────────
out(`━━━ 5. AlphaScope 그대로 — 그 차수(${BASE_COMMIT}..${END_COMMIT}) server · src · python · db 0줄`);
{
  // 그 차수 범위만(`CLAUDE.md` 2-3) — 뒤 차수(토큰 관리 ② 읽기 전용 모드)가 src 를 바꾼 것은 `tossauthfile:test` 가 본다
  const d = chasuDiff(root, { base: BASE_COMMIT, version: 'v2.92.4', end: END_COMMIT }, [], ['server', 'src', 'python', 'db']);
  check(`git diff ${BASE_COMMIT} ${END_COMMIT} -- server src python db 0줄`, d.status === 0 && d.stdout === '', `${d.status} ${d.stdout.split('\n').length}줄`);
}

// ───────── 6. 값 0 ─────────
out('━━━ 6. 값 0 — 시험 출력 · 관리 프로세스 로그 · 실제 프로세스 출력에 토큰 · 키 값 0');
{
  const values = [FAKE_ID, FAKE_SECRET, ...issuedValues];
  const hay = [...printed, ...logs, ...procOut].join('\n');
  check(`가짜 값 ${values.length}개(키 2 · 토큰 ${issuedValues.length} — 모두 (가림)) 가 어디에도 없음`, values.every((v) => !hay.includes(v)) && issuedValues.length > 5);
  check('관리 프로세스 로그는 seq · 시각 · 종류만(토큰 머리글 · 응답 칸 이름 없음)', !/Bearer|access_token|client_secret/i.test(hay));
}

server.close();
fs.rmSync(tmpRoot, { recursive: true, force: true });
console.log(`\n결과: 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
