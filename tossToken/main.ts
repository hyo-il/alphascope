/**
 * 토스 토큰 관리 프로세스 시작 — `npx tsx tossToken/main.ts`(pm2 이름 `toss-token` · ecosystem 설정은 지시서 ② 에서).
 *
 * ⚠️ 맥(`darwin`)이거나 표시 환경 변수 `TOSS_TOKEN_MANAGER=on`(pm2 설정에만 있음)이 없으면 키 파일을 읽지 않고 바로 끝난다(종료 1 · `guard.ts` · v2.93.2).
 *
 * 환경 변수(표시 말고는 모두 선택):
 * - `TOSS_TOKEN_MANAGER` 표시 — `on` 이어야 켠다(`deploy/ecosystem.config.cjs` 의 `toss-token` 에만 넣음)
 * - `TOSS_COMMON_DIR`   공용 자리(기본 `~/projects/_common/toss`)
 * - `TOSS_KEY_FILE`     키 파일(기본 `<공용 자리>/key.env` · 권한 600)
 * - `TOSS_TOKEN_POLL_MS` 살펴보는 간격(기본 5000 — 시험만 줄인다)
 *
 * AlphaScope `.env` 는 읽지 않는다(dotenv/config 없음).
 */
import path from 'node:path';
import { KEY_FILE, commonDir } from './files';
import { managerBlock } from './guard';
import { KeyFileError, readKeyFile, type TossKey } from './issue';
import { TokenManager } from './manager';

const blocked = managerBlock(process.platform, process.env);
if (blocked) {
  console.error(`[toss-token] 시작하지 않습니다 — ${blocked}`);
  process.exit(1);
}

const dir = commonDir();
const keyFile = path.resolve(process.env.TOSS_KEY_FILE || path.join(dir, KEY_FILE));
const pollMs = Math.max(200, Number(process.env.TOSS_TOKEN_POLL_MS) || 5000);

let key: TossKey;
try {
  key = readKeyFile(keyFile);
} catch (e) {
  console.error(`[toss-token] 시작하지 못했습니다 — ${e instanceof KeyFileError ? e.message : '키 파일을 읽지 못했습니다'}`);
  process.exit(1);
}

const manager = new TokenManager({ dir, key });
console.log(`[toss-token] 시작 — 공용 자리 ${dir} · ${pollMs / 1000}초마다 살핌`);

let stopped = false;
let timer: NodeJS.Timeout | null = null;
async function loop() {
  try {
    await manager.tick(Date.now());
  } catch (e) {
    // 파일 쓰기 실패 등 — 종류만(값 없음) 남기고 계속 돈다
    console.error(`[toss-token] 살피기 실패 — ${e instanceof Error ? e.name : 'Error'}${(e as NodeJS.ErrnoException)?.code ? ` ${(e as NodeJS.ErrnoException).code}` : ''}`);
  }
  if (!stopped) timer = setTimeout(loop, pollMs);
}
void loop();

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    console.log(`[toss-token] 멈춤(${sig}) — 토큰 파일은 그대로 둡니다`);
    process.exit(0);
  });
}
