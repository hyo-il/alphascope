/// <reference lib="dom" />
/**
 * 디자인 점검 「예외로 뺀 수」 시험(v2.94.2) — `npm run designexempt:test` · ⚠️ `DB_PATH=<사본>` 으로만 돈다(맨 첫 import).
 *
 * `design:check` 의 측정 함수(`measure`)를 **예외 목록(`EXEMPT`)에 일부러 맞춘 요소를 심은 페이지**에 손가락 화면(402 · `hasTouch`)으로 돌려
 *   1. 예외에 맞는 작은 칸 하나(지도 안 종목 칸 30 × 30) → 고칠 곳 0 · 뺀 것 1(「누르는 칸 44 미만」)
 *   2. 같은 크기라도 예외 밖(지도 밖 단추) → 고칠 곳 1(뺀 것으로 세지 않음)
 *   3. 결과표(`reportLines`)의 장면 줄 · 맨 아래 합 줄에 「예외로 뺀 수」 칸이 보이고, 뺀 것이 없는 장면은 0
 * 서버 · DB · 바깥 호출 0(`page.setContent` 만).
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import { chromium } from 'playwright';
import { measure, reportLines, type SceneResult } from './designCheck';

let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = '') {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? ` — ${detail}` : ''}`);
}

const TILE = 'width:30px;height:30px;border:0;background:#333;color:#fff;font-size:13px;padding:0';
const page1 = (outside: boolean) => `<!doctype html><html><body style="margin:0;background:#141414;color:#eee;font:14px/1.5 sans-serif">
<main style="padding:16px">
  <div data-tiles="1" style="position:relative;width:200px;height:120px;background:#222">
    <button data-heatmap-tile style="position:absolute;left:10px;top:10px;${TILE}">가</button>
  </div>
  ${outside ? `<div style="margin-top:80px"><button id="out" style="${TILE}">밖</button></div>` : ''}
</main>
</body></html>`;

async function main() {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const ctx = await browser.newContext({ viewport: { width: 402, height: 874 }, isMobile: true, hasTouch: true });
    await ctx.addInitScript('window.__name = (f) => f');
    const page = await ctx.newPage();

    await page.setContent(page1(false));
    const a = await page.evaluate(measure);
    const fix = a.filter((i) => !i.exempt);
    const ex = a.filter((i) => i.exempt);
    check('[3] 예외에 맞춘 지도 칸 하나 → 뺀 것 1(누르는 칸 44 미만)', ex.length === 1 && ex[0].kind === '누르는 칸 44 미만', JSON.stringify(ex));
    check('[3] 예외에 맞춘 지도 칸은 고칠 곳에 세지 않음(누르는 칸 44 미만 0)', !fix.some((i) => i.kind === '누르는 칸 44 미만'), JSON.stringify(fix));

    await page.setContent(page1(true));
    const b = await page.evaluate(measure);
    const bFix = b.filter((i) => !i.exempt && i.kind === '누르는 칸 44 미만');
    const bEx = b.filter((i) => i.exempt);
    check('[3] 같은 크기라도 예외 밖 단추 → 고칠 곳 1 · 뺀 것은 지도 칸 하나뿐', bFix.length === 1 && bFix[0].detail.includes('밖') && bEx.length === 1, JSON.stringify(b));

    const all: SceneResult[] = [
      { size: '402', name: 'heatmap', issues: fix, exempted: ex, console: [] },
      { size: '402', name: 'home', issues: [], exempted: [], console: [] },
    ];
    const md = reportLines(all, [{ w: 402, h: 874 }], 'http://localhost:5180');
    const head = md.find((l) => l.startsWith('| 크기 | 화면 |')) ?? '';
    const row = (name: string) => md.find((l) => l.startsWith(`| 402 | ${name} |`)) ?? '';
    const sumRow = md.find((l) => l.startsWith('| 합 |')) ?? '';
    const last = (l: string) => l.split('|').map((x) => x.trim()).filter(Boolean).pop();
    check('[3] 결과표 머리 맨 끝 칸 「예외로 뺀 수」', last(head) === '예외로 뺀 수', head);
    check('[3] 결과표 heatmap 줄 「예외로 뺀 수」 = 1(누르는 칸 44 미만 1)', last(row('heatmap')) === '1(누르는 칸 44 미만 1)', row('heatmap'));
    check('[3] 결과표 뺀 것이 없는 장면 = 0', last(row('home')) === '0', row('home'));
    check('[3] 결과표 맨 아래 합 줄 「예외로 뺀 수」 = 1', last(sumRow) === '1(누르는 칸 44 미만 1)', sumRow);
  } finally {
    await browser.close();
  }
  console.log(`\n예외로 뺀 수 시험 — 통과 ${pass} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
