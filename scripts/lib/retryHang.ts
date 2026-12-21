/**
 * 멈춘 일 다시 하기(v2.94.6) — 순수 함수만(Playwright 를 가져오지 않음 · 시험 `machinecheck:test` R1). 쓰는 곳: `lib/chromeLaunch.ts`.
 */
export const LAUNCH_LIMIT_MS = 12_000; // 보통 0.3 ~ 0.8초 — 세 번 다 멈춰도 36초라 단계 감시(55초) 안
export const LAUNCH_TRIES = 3;
export const CLOSE_LIMIT_MS = 10_000;

/** `run` 이 시간 초과(`TimeoutError`)로 끝나면 `tries` 번까지 다시 — 다른 오류는 바로 던진다(진짜 실패를 숨기지 않음) · 다시 할 때마다 `note` */
export async function retryOnTimeout<T>(run: (attempt: number) => Promise<T>, tries: number, note: (attempt: number) => void): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await run(attempt);
    } catch (e) {
      if (!(e instanceof Error) || e.name !== 'TimeoutError' || attempt >= tries) throw e;
      note(attempt);
    }
  }
}

/** `job` 이 `ms` 안에 끝나지 않으면 `onLate` 를 부르고 기다리기를 그만둔다(그 전에 난 오류는 그대로 던짐) */
export async function giveUpAfter(job: Promise<unknown>, ms: number, onLate: () => void): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<'late'>((resolve) => {
    timer = setTimeout(() => resolve('late'), ms);
  });
  try {
    if ((await Promise.race([job.then(() => 'done' as const), late])) === 'late') {
      job.catch(() => undefined); // 늦게 난 오류가 「처리 안 한 오류」 로 시험을 떨어뜨리지 않게
      onLate();
    }
  } finally {
    clearTimeout(timer);
  }
}
