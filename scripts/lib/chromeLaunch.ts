/**
 * 크롬 띄우기 · 닫기가 멈출 때(v2.94.6) — import 만 하면 `chromium.launch` 가 바뀐다(시험 파일은 그대로 · `browserStepGuard` 가 가져온다 · 감시를 쓰지 않는 시험은 직접).
 *
 * 까닭: 맥이 바쁠 때(함께 돌리기 첫머리) 크롬이 macOS 앱 낮잠 방지 등록(`RunningBoardServices` `rbs_acquire_appnap_assertion`)에서 응답을 기다린 채 멈춘다
 * (2026-12-21 `sample` 로 봄 · 크롬 159 · macOS 15.8.4). 크롬 · macOS 안의 일이라 여기서 고칠 수 없어, 멈춘 크롬만 끄고 다시 띄운다.
 * - 띄우기: 12초 안에 안 뜨면 Playwright 가 그 크롬을 끄고(`timeout`) 다시 — 세 번까지. 시간 초과가 아닌 오류는 다시 하지 않는다.
 * - 닫기: 10초 안에 안 닫히면 넘어간다 — 검사는 이미 끝났고, 남은 크롬은 시험이 끝날 때 Playwright 가 끈다.
 */
import { chromium } from 'playwright';
import { CLOSE_LIMIT_MS, giveUpAfter, LAUNCH_LIMIT_MS, LAUNCH_TRIES, retryOnTimeout } from './retryHang';

const launch = chromium.launch.bind(chromium);
chromium.launch = async (options) => {
  const browser = await retryOnTimeout(
    () => launch({ ...options, timeout: LAUNCH_LIMIT_MS }),
    LAUNCH_TRIES,
    (n) => console.log(`(크롬이 ${LAUNCH_LIMIT_MS / 1000}초 안에 뜨지 않아 끄고 다시 띄움 — ${n}번째 멈춤 · lib/chromeLaunch)`),
  );
  const close = browser.close.bind(browser);
  browser.close = (o) => giveUpAfter(close(o), CLOSE_LIMIT_MS, () => console.log(`(크롬이 ${CLOSE_LIMIT_MS / 1000}초 안에 닫히지 않아 넘어감 — 끝날 때 꺼짐 · lib/chromeLaunch)`));
  return browser;
};
