/**
 * 시험 안 단계마다 걸린 시간 재기(v2.93.3) — 어느 단계(서버 · Vite 켜기 · 화면 불러오기 · 기다림 · 검사 줄 사이)가 시간을 쓰는지 본다.
 *
 * - `enterStep(이름)`: 지금 단계를 끝내고(걸린 ms 를 그 이름에 더함) 새 단계를 연다. 같은 이름은 합친다.
 * - 시험 프로세스가 끝날 때(`exit`) `STEP_TIMES_FILE` 이 있으면 그 자리에 JSON(`StepTimes`)을 쓴다 — `scripts/machineCheck.ts` 가
 *   시험마다 자리를 주고 결과표 아래 「안에서 가장 오래 걸린 단계 셋」 을 낸다. 손으로 돌릴 때(자리 없음)는 아무것도 쓰지 않는다.
 * - Playwright 시험은 `browserStepGuard`(step · mark)가 저절로 부른다 — 시험 파일마다 따로 적지 않는다.
 */
import fs from 'node:fs';

/** `kinds` = 단계와 겹쳐 재는 종류 합(고정 기다림 · 페이지 열기 등 — `addKind`) */
/** `sites` = 고정 기다림을 부른 자리(`파일:줄`)마다 합 ms · 부른 수(`addSite`) */
export interface StepTimes { totalMs: number; steps: { name: string; ms: number }[]; kinds?: Record<string, number>; sites?: Record<string, { ms: number; n: number }> }

const started = Date.now();
let current = '준비(불러오기 · 첫 단계 전)';
let since = started;
const spent = new Map<string, number>();
const kinds: Record<string, number> = {};
const sites: Record<string, { ms: number; n: number }> = {};

function close(now: number) {
  spent.set(current, (spent.get(current) ?? 0) + (now - since));
  since = now;
}

export function enterStep(name: string) {
  close(Date.now());
  current = name;
}

/** 단계와 따로 종류별 시간을 더한다(예: 「고정 기다림」 — 여러 단계에 흩어진 같은 일의 합) */
export function addKind(kind: string, ms: number) {
  kinds[kind] = (kinds[kind] ?? 0) + ms;
}

/** 부른 자리마다 시간을 더한다(고정 기다림 줄마다 — 줄일 곳 고르기) */
export function addSite(site: string, ms: number) {
  const x = (sites[site] ??= { ms: 0, n: 0 });
  x.ms += ms;
  x.n++;
}

/** 지금까지 쌓인 단계(긴 것부터) */
export function stepTimes(now = Date.now()): StepTimes {
  close(now);
  return { totalMs: now - started, steps: [...spent.entries()].map(([name, ms]) => ({ name, ms })).sort((a, b) => b.ms - a.ms), ...(Object.keys(kinds).length ? { kinds: { ...kinds } } : {}), ...(Object.keys(sites).length ? { sites: { ...sites } } : {}) };
}

/** 긴 단계 n 개 — 결과표 한 칸 글(`이름 초 · …`) */
export function topSteps(t: StepTimes, n = 3): string {
  const short = (x: string) => (x.length > 48 ? `${x.slice(0, 47)}…` : x).replace(/\|/g, '/');
  return t.steps.slice(0, n).map((s) => `${short(s.name)} ${(s.ms / 1000).toFixed(1)}초`).join(' · ');
}

const out = process.env.STEP_TIMES_FILE;
if (out) {
  process.on('exit', () => {
    try {
      fs.writeFileSync(out, JSON.stringify(stepTimes(), null, 2));
    } catch {
      /* 결과 자리가 없어도 시험 결과는 그대로 */
    }
  });
}
