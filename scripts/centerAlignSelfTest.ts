/// <reference lib="dom" />
/**
 * 가운데 맞춤 재는 칸 시험(v2.93.1 · 공통 화면부품 0절 「가운데 맞춤」 · 「한 줄 세로 가운데」) — `npm run centeralign:test` · ⚠️ `DB_PATH=<사본>` 으로만 돈다(맨 첫 import).
 *
 * `design:check` 의 측정 함수(`measure` — 20 「글 가운데」 · 21 「한 줄 세로 가운데」)를 **일부러 틀린 곳을 심은 페이지**에 돌려
 * 틀린 곳은 잡고(1px 넘음) · 맞는 곳은 잡지 않는지(1px 이하 · 왼쪽 정렬 목록 단추 · 글만 있는 밑선 맞춤 줄) 본다.
 * 서버 · DB · 바깥 호출 0(`page.setContent` 만).
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import { chromium } from 'playwright';
import './lib/chromeLaunch'; // 크롬이 멈추면 끄고 다시 띄움
import { measure } from './designCheck';

let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = '') {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? ` — ${detail}` : ''}`);
}

const BTN = 'display:inline-flex;align-items:center;justify-content:center;height:32px;padding:0 12px;border-radius:6px;background:#2a2a2a;color:#fff;font-size:13px;border:0';
const PAGE = `<!doctype html><html><body style="margin:0;background:#141414;color:#eee;font:14px/1.5 sans-serif">
<section id="good" style="padding:16px">
  <button style="${BTN}">맞는 단추</button>
  <button style="${BTN};gap:6px"><svg width="14" height="14"></svg>아이콘 단추</button>
  <span data-badge style="display:inline-flex;align-items:center;padding:1px 6px;border-radius:4px;background:#333;font-size:13px">맞는 딱지</span>
  <button style="display:block;width:300px;height:40px;text-align:left;padding:0 12px;background:#222;color:#fff;border:0;font-size:14px">왼쪽 목록 줄</button>
  <div style="display:flex;align-items:center;gap:8px"><span>왼쪽이름</span><button style="${BTN}">가운데줄단추</button><input style="height:32px;box-sizing:border-box;background:#222;border:1px solid #444;color:#fff"></div>
  <div style="display:flex;align-items:baseline;gap:8px"><span style="font-size:18px">큰 글</span><span style="font-size:13px">작은 글</span></div>
  <div style="display:flex;align-items:center;gap:8px;width:260px"><p style="margin:0;font-size:13px">줄바꿈안내 저장할 때 서버가 다시 한 번 값을 확인합니다 그래서 길게 씁니다</p><button style="${BTN}">저장단추</button></div>
</section>
<section id="bad" style="padding:16px">
  <button id="bad-btn" style="${BTN};align-items:flex-start;padding-top:2px">위로 붙은 단추</button>
  <button id="bad-left" style="${BTN};justify-content:flex-start;width:160px;padding-left:4px">왼쪽 붙은 단추</button>
  <span id="bad-badge" data-badge style="display:inline-flex;align-items:center;padding:4px 6px 0;border-radius:4px;background:#333;font-size:13px">밀린 딱지</span>
  <div style="display:flex;align-items:flex-start;gap:8px;width:300px"><input type="checkbox" style="margin:0;width:14px;height:14px"><div><span style="font-size:13px;line-height:20px">첫줄어긋남 이름</span><p style="margin:0;font-size:12px">설명 첫 줄 아래에 붙는 두 번째 줄 설명</p></div></div>
  <div id="bad-row" style="display:flex;align-items:baseline;gap:8px"><span style="font-size:18px">섞인 줄</span><button style="${BTN};height:24px">단추</button></div>
</section>
</body></html>`;

async function main() {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const ctx = await browser.newContext({ viewport: { width: 900, height: 700 } });
    await ctx.addInitScript('window.__name = (f) => f');
    const page = await ctx.newPage();
    await page.setContent(PAGE);
    const issues = (await page.evaluate(measure)).filter((i) => i.kind === '글 가운데' || i.kind === '한 줄 세로 가운데');
    const has = (kind: string, text: string) => issues.some((i) => i.kind === kind && i.detail.includes(text));
    check('[1] 위로 붙은 단추 → 「글 가운데」', has('글 가운데', '위로 붙은 단추'), JSON.stringify(issues));
    check('[1] 왼쪽 붙은 가운데 단추가 아닌 줄 단추는 좌우를 재지 않음(flex-start)', !has('글 가운데', '왼쪽 붙은 단추'), JSON.stringify(issues));
    check('[1] 밀린 딱지 → 「글 가운데」', has('글 가운데', '밀린 딱지'), JSON.stringify(issues));
    check('[1] 체크 상자 + 이름 · 설명 — 첫 줄과 어긋남 → 「한 줄 세로 가운데」', has('한 줄 세로 가운데', '첫줄어긋남'), JSON.stringify(issues));
    check('[1] 밑선 맞춤 + 단추 섞인 줄 → 「한 줄 세로 가운데」', has('한 줄 세로 가운데', '섞인 줄'), JSON.stringify(issues));
    const goodTexts = ['맞는 단추', '아이콘 단추', '맞는 딱지', '왼쪽 목록 줄', '가운데줄단추', '왼쪽이름', '큰 글', '줄바꿈안내', '저장단추'];
    const wrong = issues.filter((i) => goodTexts.some((t) => i.detail.includes(t)));
    check('[1] 맞는 곳(가운데 단추 · 아이콘 + 글 · 딱지 · 왼쪽 목록 줄 · 가운데 줄 · 글만 밑선 줄 · 단추 옆 줄바꿈 안내) 0건', wrong.length === 0, JSON.stringify(wrong));
  } finally {
    await browser.close();
  }
  console.log(`\n가운데 맞춤 재는 칸 시험 — 통과 ${pass} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
