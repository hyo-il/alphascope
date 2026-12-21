/// <reference lib="dom" />
/**
 * 디자인 점검 「예외로 뺀 수」 시험(v2.94.2) — `npm run designexempt:test` · ⚠️ `DB_PATH=<사본>` 으로만 돈다(맨 첫 import).
 *
 * `design:check` 의 측정 함수(`measure`)를 **예외 목록(`EXEMPT`)에 일부러 맞춘 요소를 심은 페이지**에 손가락 화면(402 · `hasTouch`)으로 돌려
 *   1. 예외에 맞는 작은 칸 하나(지도 안 종목 칸 30 × 30) → 고칠 곳 0 · 뺀 것 1(「누르는 칸 44 미만」)
 *   2. 같은 크기라도 예외 밖(지도 밖 단추) → 고칠 곳 1(뺀 것으로 세지 않음)
 *   3. 결과표(`reportLines`)의 장면 줄 · 맨 아래 합 줄에 「예외로 뺀 수」 칸이 보이고, 뺀 것이 없는 장면은 0
 *   4. 결과표 크기별(v2.94.3 · `writeReports`) — 402 한 번 · 1440 한 번 따로 써도 `report-402.md` · `report-1440.md` 가 둘 다 남고 서로 덮어쓰지 않음 ·
 *      두 크기를 한 번에 써도 크기마다 하나씩(그 크기 장면만) · 옛 이름 `report.md` · `result.json` 0 (scratch 는 `mkdtemp`)
 *   5. 결과표 머리 범위(v2.94.4) — `ONLY` 값이 있으면 「범위: ONLY=<값> · 장면 N개」 · 없거나 빈 값이면 「범위: 전체 장면 N개」(크기마다 그 크기 장면 수)
 * 서버 · DB · 바깥 호출 0(`page.setContent` 만).
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import './lib/chromeLaunch'; // 크롬이 멈추면 끄고 다시 띄움
import { measure, reportLines, writeReports, type SceneResult } from './designCheck';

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

    checkSizeFiles(all);
  } finally {
    await browser.close();
  }
  console.log(`\n예외로 뺀 수 시험 — 통과 ${pass} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
}

/** [4] 결과표 크기별 — 따로 두 번 · 한 번에 둘 */
function checkSizeFiles(rows402: SceneResult[]) {
  const S402 = { w: 402, h: 874 };
  const S1440 = { w: 1440, h: 900 };
  const rows1440: SceneResult[] = [{ size: '1440', name: 'home', issues: [], exempted: [], console: [] }];
  const base = 'http://localhost:5180';
  const has = (dir: string, f: string) => fs.existsSync(path.join(dir, f));
  const read = (dir: string, f: string) => fs.readFileSync(path.join(dir, f), 'utf8');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'as-designexempt-'));
  try {
    // 따로 두 번(402 → 1440) — 같은 폴더
    const sep = path.join(tmp, 'sep');
    fs.mkdirSync(sep);
    const f1 = writeReports(sep, rows402, [S402], base);
    const before402 = read(sep, 'report-402.md');
    const f2 = writeReports(sep, rows1440, [S1440], base);
    check('[4] 402 한 번 · 1440 한 번 → report-402.md · report-1440.md 둘 다 남음', has(sep, 'report-402.md') && has(sep, 'report-1440.md'), fs.readdirSync(sep).join(','));
    check('[4] 1440 을 써도 report-402.md 를 덮어쓰지 않음(402 장면 줄 그대로)', read(sep, 'report-402.md') === before402 && before402.includes('| 402 | heatmap |') && !read(sep, 'report-1440.md').includes('| 402 |'));
    check('[4] result-402.json · result-1440.json 도 크기마다', has(sep, 'result-402.json') && has(sep, 'result-1440.json') && JSON.parse(read(sep, 'result-1440.json')).length === 1);
    check('[4] 쓴 결과표 경로를 크기마다 하나씩 돌려줌', f1.length === 1 && f1[0].endsWith('report-402.md') && f2.length === 1 && f2[0].endsWith('report-1440.md'), JSON.stringify([f1, f2]));
    // 한 번에 둘
    const both = path.join(tmp, 'both');
    fs.mkdirSync(both);
    const f3 = writeReports(both, [...rows402, ...rows1440], [S402, S1440], base);
    const r402 = read(both, 'report-402.md');
    const r1440 = read(both, 'report-1440.md');
    check('[4] 두 크기를 한 번에 → 크기마다 결과표 하나씩(그 크기 장면만)', f3.length === 2 && r402.includes('| 402 | heatmap |') && !r402.includes('| 1440 |') && r1440.includes('| 1440 | home |') && !r1440.includes('| 402 |'));
    check('[4] 한 번에 둘 — 결과표 머리 측정 크기도 그 크기 하나', r402.includes('402×874') && !r402.includes('1440×900') && r1440.includes('1440×900') && !r1440.includes('402×874'));
    // [5] 머리 범위
    const scope = (dir: string, f: string) => read(dir, f).split('\n').filter((l) => l.startsWith('- 범위: '));
    check('[5] ONLY 없음 → 「범위: 전체 장면 N개」 한 줄(크기마다 그 크기 장면 수)', scope(both, 'report-402.md').join() === '- 범위: 전체 장면 2개' && scope(both, 'report-1440.md').join() === '- 범위: 전체 장면 1개', r402.slice(0, 400));
    const only = path.join(tmp, 'only');
    fs.mkdirSync(only);
    writeReports(only, [...rows402, ...rows1440], [S402, S1440], base, '^(heatmap|home)$');
    check('[5] ONLY 있음 → 「범위: ONLY=<값> · 장면 N개」 한 줄 · 표보다 앞(머리)', scope(only, 'report-402.md').join() === '- 범위: ONLY=^(heatmap|home)$ · 장면 2개' && scope(only, 'report-1440.md').join() === '- 범위: ONLY=^(heatmap|home)$ · 장면 1개' && read(only, 'report-402.md').indexOf('- 범위: ') < read(only, 'report-402.md').indexOf('| 크기 |'), read(only, 'report-402.md').slice(0, 400));
    writeReports(only, rows402, [S402], base, '');
    check('[5] ONLY 빈 값 → 전체', scope(only, 'report-402.md').join() === '- 범위: 전체 장면 2개');
    check('[4] 옛 이름 report.md · result.json 은 쓰지 않음', ![sep, both].some((d) => has(d, 'report.md') || has(d, 'result.json')));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
