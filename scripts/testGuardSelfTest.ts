/**
 * 시험 도구 점검 — `npm run testguard:test` · ⚠️ `DB_PATH=<사본>` 으로만 돈다(맨 첫 import · DB 는 읽기만).
 *
 * `lib/fakeToss`(토스 실제 모드 길이 필요한 시험을 가짜 토스로 · v2.93.2 — 예전 「토스 키가 없으면 멈춤」 도구를 대신함)를 확인한다:
 * 1. import 하면 환경이 가짜 토스를 가리킨다 — `TOSS_TOKEN_SOURCE=file` · 기준 주소 `127.0.0.1` · 공용 자리 = 임시 폴더(토큰 파일 600) · 토스 키 두 칸 빈 값
 * 2. 가짜 토스가 시세에 답하고(토큰 맞을 때만) · API 밖 주소(발급 등)는 없고(404 · 셈) · 진짜 토스 주소로 나가는 fetch 는 막고 센다
 * 3. 넣은 시험 6개는 `requireCopyDb` 바로 다음 줄에 이 import 가 있고, 뺀 시험에는 없다(목록 = 결정 기록 · 이유는 `docs/rules/workflow.md`)
 * 4. 옛 도구(키 없으면 멈춤) 이름이 `scripts` 에 0
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = '') {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? ` — ${detail}` : ''}`);
}

// 1. 환경 — 키가 들어 있어도(가짜 값) 빈 값으로 덮인다
process.env.TOSS_CLIENT_ID = 'test-id-not-real';
process.env.TOSS_CLIENT_SECRET = 'test-secret-not-real';
delete process.env.TOSS_TOKEN_SOURCE;
const fake = await import('./lib/fakeToss');
const env = process.env;
check('TOSS_TOKEN_SOURCE=file(공용 토큰 읽기만 길)', env.TOSS_TOKEN_SOURCE === 'file');
check('기준 주소 = 가짜 토스(127.0.0.1)', env.TOSS_BASE_URL === fake.FAKE_TOSS_BASE_URL && /^http:\/\/127\.0\.0\.1:\d+$/.test(env.TOSS_BASE_URL ?? ''), env.TOSS_BASE_URL);
check('공용 자리 = 가짜 임시 폴더 · 진짜 자리(~/projects/_common/toss) 아님', env.TOSS_COMMON_DIR === fake.FAKE_TOSS_DIR && !/projects\/_common\/toss/.test(env.TOSS_COMMON_DIR ?? ''));
const tokenFile = path.join(fake.FAKE_TOSS_DIR, 'token.json');
check('가짜 토큰 파일 있음 · 권한 600', fs.existsSync(tokenFile) && (fs.statSync(tokenFile).mode & 0o777) === 0o600);
check('토스 키 두 칸 빈 값(dotenv 가 .env 값을 덮지 못함)', env.TOSS_CLIENT_ID === '' && env.TOSS_CLIENT_SECRET === '');

// 2. 가짜 토스 · 발급 주소 · 진짜 토스 막기
const auth = { Authorization: `Bearer ${fake.FAKE_ACCESS_TOKEN}` };
const prices = await fetch(`${fake.FAKE_TOSS_BASE_URL}/api/v1/prices?symbols=AAPL,005930`, { headers: auth });
const body = (await prices.json()) as { result?: { symbol: string; lastPrice: string }[] };
check('시세 — 두 종목 · 값 있음', prices.status === 200 && body.result?.length === 2 && body.result.every((r) => Number(r.lastPrice) > 0), JSON.stringify(body).slice(0, 200));
const candles = await fetch(`${fake.FAKE_TOSS_BASE_URL}/api/v1/candles?symbol=AAPL&interval=1d&count=50`, { headers: auth });
const cBody = (await candles.json()) as { result?: { candles?: unknown[] } };
check('일봉 — 50개', candles.status === 200 && cBody.result?.candles?.length === 50);
const noAuth = await fetch(`${fake.FAKE_TOSS_BASE_URL}/api/v1/prices?symbols=AAPL`);
check('토큰 없이 → 401', noAuth.status === 401);
const issue = await fetch(`${fake.FAKE_TOSS_BASE_URL}/token`, { method: 'POST' });
check('API 밖 주소(발급 시도) → 404 · 따로 셈(1)', issue.status === 404 && fake.fakeTossStats.issueRequests === 1);
fake.fakeTossStats.issueRequests = 0;
let blocked = false;
try {
  await fetch('https://openapi.tossinvest.com/api/v1/prices?symbols=AAPL');
} catch {
  blocked = true;
}
check('진짜 토스 주소 → 나가지 않고 막힘 · 셈(1)', blocked && fake.fakeTossStats.realBlocked === 1);
fake.fakeTossStats.realBlocked = 0;
check('토스 주소 판단 — 가짜 · 진짜는 토스 · 지표 엔진은 아님', fake.isTossUrl(`${fake.FAKE_TOSS_BASE_URL}/api/v1/candles`) && fake.isTossUrl('https://openapi.tossinvest.com/x') && !fake.isTossUrl('http://127.0.0.1:5002/health'));

// 3. 넣은 곳 / 뺀 곳
const WITH = ['autoTradingSelfTest', 'buyJudgeSelfTest', 'cashFlowSelfTest', 'recheckSelfTest', 'heatmapSessionSelfTest', 'prevCloseSelfTest'];
const isFakeImport = (l: string | undefined) => !!l && /^import\s.*['"]\.\/lib\/fakeToss['"]/.test(l);
const all = fs.readdirSync(here).filter((f) => /SelfTest\.ts$/.test(f)).map((f) => f.replace(/\.ts$/, ''));
for (const name of all) {
  if (name === 'testGuardSelfTest') continue;
  const lines = fs.readFileSync(path.join(here, `${name}.ts`), 'utf8').split('\n');
  const copyAt = lines.findIndex((l) => l.startsWith("import './lib/requireCopyDb'"));
  if (WITH.includes(name)) check(`넣음 — ${name}: requireCopyDb 바로 다음 줄`, copyAt >= 0 && isFakeImport(lines[copyAt + 1]));
  else check(`뺌 — ${name}: 가짜 토스 없음`, !lines.some(isFakeImport));
}
check('넣은 시험이 모두 있음', WITH.every((n) => all.includes(n)), WITH.filter((n) => !all.includes(n)).join(', '));

// 4. 옛 도구 이름 0(이 파일 빼고 — 이름을 나눠 적는다)
const OLD = ['require', 'TossKeys'].join('');
const left = fs.readdirSync(here, { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.(ts|mts|js|mjs)$/.test(f) && !f.includes('node_modules') && path.basename(f) !== 'testGuardSelfTest.ts')
  .filter((f) => fs.readFileSync(path.join(here, f), 'utf8').includes(OLD));
check(`옛 도구 이름(${OLD}) — scripts 에 0`, left.length === 0 && !fs.existsSync(path.join(here, 'lib', `${OLD}.ts`)), left.join(', '));

console.log(`\n결과: 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
