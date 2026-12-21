/**
 * Playwright 시험의 시간 제한 — 브라우저 단계(페이지 열기 · 기다리기 · 버튼 찾기 · 띄우기 · 닫기)가 멈추면 9분(`check:all` 시험 제한)을 기다리지 않고 바로 실패로 끝낸다.
 *
 * Playwright 의 `page.evaluate` · `isDisabled` · `browser.close` 는 자기 시간 제한이 없어 그대로 멈출 수 있다 — 호출마다 값을 주는 대신, 진행이 없는 시간을 재는 감시 하나를 둔다.
 * - `step(이름, 일)`: 단계 이름을 적고 시계를 다시 잰다. `mark(이름)`: 시험 한 줄이 끝났을 때 — 시계만 다시 잰다.
 * - 멈추면 「FAIL  실패: 시간 초과(<단계 이름>)」 + 종료 코드 1. 브라우저는 `process.exit` 때 Playwright 가 끈다(닫기 요청은 멈춘 단계와 얽혀 쓰지 않는다 · 남은 프로세스 0).
 * - 60초 안에 끝나도록 감시는 조금 일찍(55초) 울린다.
 * - 단계마다 걸린 시간은 `lib/stepTimes` 에 함께 적는다(`step` = 그 단계 · `mark` 뒤 = 「<검사 줄> 다음」 — `check:all` 결과표의 「가장 오래 걸린 단계 셋」).
 */
import './chromeLaunch'; // 크롬이 멈추면 끄고 다시 띄움 — 아래 재기보다 먼저 감는다
import { addKind, addSite, enterStep } from './stepTimes';

/**
 * 잴 때만(`STEP_TIMES_FILE` — `check:all` 이 줌) 페이지의 기다림 · 열기 · 페이지 안 실행 시간을 종류별로 더한다(`addKind`).
 * 시험 파일은 그대로 — `chromium.launch` 가 돌려준 브라우저의 첫 페이지에서 Page 원형(prototype)에 한 번만 감는다. 동작 · 결과는 바꾸지 않는다.
 */
const KIND_OF: Record<string, string> = { waitForTimeout: '고정 기다림(waitForTimeout)', goto: '페이지 열기(goto · reload)', reload: '페이지 열기(goto · reload)', evaluate: '페이지 안 실행(evaluate)', waitForFunction: '될 때까지 기다림(waitFor…)', waitForSelector: '될 때까지 기다림(waitFor…)', waitForLoadState: '될 때까지 기다림(waitFor…)', screenshot: '사진(screenshot)' };
if (process.env.STEP_TIMES_FILE) {
  const pw = await import('playwright');
  let wrapped = false;
  const wrapPage = (page: object) => {
    if (wrapped) return;
    wrapped = true;
    const proto = Object.getPrototypeOf(page) as Record<string, unknown>;
    for (const [method, kind] of Object.entries(KIND_OF)) {
      const orig = proto[method];
      if (typeof orig !== 'function') continue;
      proto[method] = async function (this: unknown, ...args: unknown[]) {
        const t = Date.now();
        // 고정 기다림은 부른 자리(시험 파일:줄)도 — 스택에서 scripts/ 아래 첫 줄(이 파일 빼고)
        const site = method === 'waitForTimeout' ? (new Error().stack ?? '').split('\n').map((l) => l.match(/scripts\/([\w/.-]+\.ts):(\d+)/)).find((m) => m && !m[1].endsWith('browserStepGuard.ts')) : null;
        try {
          return await (orig as (...a: unknown[]) => Promise<unknown>).apply(this, args);
        } finally {
          addKind(kind, Date.now() - t);
          if (site) addSite(`${site[1]}:${site[2]}`, Date.now() - t);
        }
      };
    }
  };
  const wrapNewPage = <T extends { newPage: (...a: never[]) => Promise<object> }>(owner: T) => {
    const orig = owner.newPage.bind(owner);
    owner.newPage = (async (...a: never[]) => {
      const page = await orig(...a);
      wrapPage(page);
      return page;
    }) as T['newPage'];
  };
  const launch = pw.chromium.launch.bind(pw.chromium);
  pw.chromium.launch = (async (...a: Parameters<typeof launch>) => {
    const browser = await launch(...a);
    wrapNewPage(browser);
    const newContext = browser.newContext.bind(browser);
    browser.newContext = (async (...c: Parameters<typeof newContext>) => {
      const ctx = await newContext(...c);
      wrapNewPage(ctx);
      return ctx;
    }) as typeof browser.newContext;
    return browser;
  }) as typeof pw.chromium.launch;
}

const STEP_LIMIT_MS = 55_000;

export function createBrowserStepGuard() {
  let name = '준비';
  let timer: ReturnType<typeof setTimeout> | undefined;

  const rearm = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      console.log(`FAIL  실패: 시간 초과(${name})`);
      process.exit(1);
    }, STEP_LIMIT_MS);
  };
  rearm();

  return {
    async step<T>(stepName: string, run: () => Promise<T>): Promise<T> {
      name = stepName;
      enterStep(stepName);
      rearm();
      const result = await run();
      enterStep(`「${stepName}」 뒤`);
      rearm();
      return result;
    },
    /** 시험 한 줄이 끝남 — 다음 단계가 멈추면 이 줄 다음이라고 알린다 */
    mark(lastCheck: string) {
      name = `「${lastCheck}」 다음 단계`;
      enterStep(`「${lastCheck}」 다음`);
      rearm();
    },
    stop() {
      clearTimeout(timer);
    },
  };
}
