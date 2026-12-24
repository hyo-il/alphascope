/**
 * 오라클 배포 부르기 — `npm run deploy`(맥에서 · 구조 문서 1-1 「배포」 · 156차).
 *
 * 손으로 치던 `ssh -i <열쇠> <사용자@주소> '~/projects/alphascope/scripts/deploy.sh'` 한 줄과 같은 일을 한다.
 * 오라클 쪽 일(받기 · 설치 · 빌드 · 화면 복사 · pm2 두 이름만 다시 켜기)은 오라클 `scripts/deploy.sh`(저장소 `deploy/deploy.sh` 의 사본)가 한다.
 *
 * - 접속 정보는 **셸 환경 변수로만** 받는다: `ORACLE_SSH_KEY`(열쇠 파일 경로) · `ORACLE_HOST`(사용자@주소) — 모든 프로젝트 같은 이름(공통 구조 문서 12절).
 *   없으면 「환경 변수 ○ 가 없습니다」 로 멈춘다. 옛 이름만 있으면 이어 쓰지 않고 새 이름을 더하라는 한 줄로 멈춘다. 열쇠 파일은 열지 않고, 그 경로도 화면에 적지 않는다(ssh 에만 넘김).
 * - 시간 상관없이 바로 부른다(시간대로 멈추지 않음 — 사용자 결정 2026-12-24).
 * - `--dry-run`: 접속하지 않고 부를 명령 한 줄만 보여 준다(열쇠 파일 확인 없음).
 * - 그 밖의 인자는 오라클 `deploy.sh` 에 그대로 넘긴다(셸 따옴표로 감쌈).
 * 맨 위 `Alphascope/deploy.sh`(맥 바로가기)가 검사(`npm run check:quick`) 뒤에 이 명령을 부른다. 시험: `npm run deployremote:test`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const KEY_ENV = 'ORACLE_SSH_KEY';
export const HOST_ENV = 'ORACLE_HOST';
/** 더 쓰지 않는 옛 이름의 앞부분 — 이 이름만 있으면 배포하지 않고 새 이름을 더하라고 알린다(값은 읽지 않음) */
export const OLD_PREFIX = 'ALPHASCOPE_DEPLOY_';
export const OLD_NAMES_STOP = `셸 설정에 ${HOST_ENV} · ${KEY_ENV} 를 더하세요(옛 이름 ${OLD_PREFIX}* 은 더 쓰지 않음)`;
/** 오라클 배포 스크립트 자리 — `deploy/paths.sh` 의 `SCRIPTS_DIR`(~/projects/alphascope/scripts) + deploy.sh(원격 셸이 ~ 를 푼다) */
export const REMOTE_SCRIPT = '~/projects/alphascope/scripts/deploy.sh';

/** 원격 셸에 넘길 낱말 — 작은따옴표로 감싼다(안의 ' 는 '\'' ) */
export const shellQuote = (s: string) => (/^[A-Za-z0-9_./=:@%+-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`);

export type Plan =
  | { stop: string }
  | { dryRun: boolean; key: string; host: string; remote: string; display: string };

/** 인자 · 환경 변수를 풀어 부를 명령을 정한다(접속 · 파일 읽기 없음) */
export function planDeploy(argv: string[], env: NodeJS.ProcessEnv): Plan {
  let dryRun = false;
  const pass: string[] = [];
  for (const a of argv) {
    if (a === '--dry-run') dryRun = true;
    else pass.push(a);
  }
  const missing = [KEY_ENV, HOST_ENV].filter((name) => !env[name]?.trim());
  if (missing.length > 0 && Object.keys(env).some((k) => k.startsWith(OLD_PREFIX) && env[k]?.trim())) return { stop: OLD_NAMES_STOP };
  if (missing.length > 0) return { stop: `환경 변수 ${missing[0]} 가 없습니다 — 셸에서 export ${missing[0]}=… 로 넣은 뒤 다시 실행하세요` };
  const key = env[KEY_ENV]!.trim();
  const host = env[HOST_ENV]!.trim();
  const remote = [REMOTE_SCRIPT, ...pass.map(shellQuote)].join(' ');
  // 열쇠 경로는 적지 않는다 — 환경 변수 이름만
  const display = `ssh -i $${KEY_ENV} ${host} ${shellQuote(remote)}`;
  return { dryRun, key, host, remote, display };
}

export type Runner = (cmd: string, args: string[]) => number;

/** 실제로 부르기 — 종료 코드를 돌려준다. `run` · `log` 는 시험이 바꿔 끼운다 */
export function runDeploy(
  argv: string[],
  env: NodeJS.ProcessEnv,
  run: Runner,
  log: (line: string) => void = (l) => console.log(l),
  fail: (line: string) => void = (l) => console.error(l),
): number {
  const plan = planDeploy(argv, env);
  if ('stop' in plan) {
    fail(`❌ ${plan.stop}`);
    return 1;
  }
  if (plan.dryRun) {
    log(`(접속 안 함 — --dry-run) ${plan.display}`);
    return 0;
  }
  if (!fs.existsSync(plan.key)) {
    fail(`❌ 환경 변수 ${KEY_ENV} 가 가리키는 열쇠 파일이 없습니다(경로는 적지 않습니다)`);
    return 1;
  }
  log(`▶ 오라클 배포: ${plan.display}`);
  return run('ssh', ['-i', plan.key, plan.host, plan.remote]);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const code = runDeploy(process.argv.slice(2), process.env, (cmd, args) => {
    const r = spawnSync(cmd, args, { stdio: 'inherit' });
    if (r.error) {
      console.error(`❌ ${cmd} 를 부르지 못했습니다: ${r.error.message}`);
      return 1;
    }
    return r.status ?? 1;
  });
  process.exit(code);
}
