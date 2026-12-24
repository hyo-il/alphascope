/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
/**
 * 위험 동작 색 시험(`npm run dangertone:test` · v2.95.2 · 공통 12절 — AlphaScope 는 주황).
 *
 * [정의] `index.css` 값 · 틀린 칸(`--color-invalid`)은 빨강 그대로 · 막힘 흐림 한 곳.
 * [린트] `design:lint` 「위험 동작 색」 · 「위험 색 직접」 — 지금 코드 0 · 가짜 파일은 잡음 · 빼는 목록(`DANGER_TONE_OK`)이 살아 있음.
 * [화면] 402 × 874(손가락) · 1440 × 900 — 화면 · 창마다 「삭제 · 초기화」 단추가 모양대로 주황(바탕 / 글 / 아이콘) · 로그아웃 · 취소 · 닫기는 주황 아님.
 * [확인 창] 삭제 = 주황 바탕 + 어두운 글 600 · 로그아웃 = 보통(파랑) · [취소] 는 색 없음. [틀린 칸] 빨간 테두리 · 글 그대로.
 *
 * `/api` 는 모두 가짜 응답(사용자 서버 · 토스 · Gemini 0). 화면은 이 시험이 띄운 Vite. `--shot <폴더>` = 확인 창 · 휴지통 · 글 단추 사진.
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import { testPort } from './lib/testServerEnv';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type Page } from 'playwright';
import { createBrowserStepGuard } from './lib/browserStepGuard';
import { settle } from './lib/settle';
import { PAGES, POPUPS, press, reply, seq, type Scene } from './lib/phoneScenes';
import { DANGER_TONE_OK } from './lib/tooltipTitles';

const root = path.resolve(import.meta.dirname, '..');
const PORT = testPort(5216); // 함께 돌리기 자리마다 다른 포트(lib/testServerEnv)
const WEB = `http://127.0.0.1:${PORT}`;
const SHOT = process.argv.includes('--shot') ? process.argv[process.argv.indexOf('--shot') + 1] : null;
const ORANGE = 'rgb(255, 167, 38)';
const DARK = 'rgb(20, 20, 20)';
const RED = 'rgb(255, 91, 91)';
const BLUE = 'rgb(27, 100, 218)';

const guard = createBrowserStepGuard();
let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = '') {
  guard.mark(name);
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? ` — ${detail}` : ''}`);
}
const code = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

// ───────── [정의] ─────────
{
  const css = code('src/index.css');
  const want = { 'color-danger': '#ffa726', 'color-on-danger': '#141414', 'color-danger-soft': '#3e311f', 'color-invalid': 'var(--color-bearish)', 'color-success': 'var(--color-bullish)', 'color-warning': '#ffa726', 'color-bearish': '#ff5b5b', 'opacity-blocked': '0.45' };
  const got = Object.fromEntries(Object.keys(want).map((k) => [k, css.match(new RegExp(`^ {2}--${k}: ([^;]+);`, 'm'))?.[1]]));
  check('[정의] 위험 · 틀린 칸 · 성공 · 막힘 값 = 테마 「공통 12절」', JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got));
  const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(d, e.name)] : []));
  const raw = walk(path.join(root, 'src')).filter((f) => /disabled:opacity-(?!blocked)/.test(fs.readFileSync(f, 'utf8'))).map((f) => path.relative(root, f));
  check('[정의] 막힘 흐림은 disabled:opacity-blocked 하나 — 숫자로 적은 곳 0', raw.length === 0, raw.join(' · '));
}

// ───────── [린트] ─────────
{
  const tsx = path.join(root, 'node_modules/tsx/dist/cli.mjs');
  const lint = (env: Record<string, string>) => spawnSync(process.execPath, [tsx, 'scripts/designLint.ts'], { cwd: root, env: { ...process.env, ...env }, encoding: 'utf8' });
  const now = lint({});
  check('[린트] 지금 코드 0개', now.status === 0, (now.stdout ?? '').slice(-600));
  const dead = DANGER_TONE_OK.filter((o) => !code(o.file).includes(o.has)).map((o) => `${o.file} ${o.has}`);
  check(`[린트] 빼는 목록 ${DANGER_TONE_OK.length}곳이 지금 코드에 있음`, dead.length === 0, dead.join(' · '));
  const dir = fs.mkdtempSync(path.join(root, '.lint-fake-danger-'));
  const file = path.join(dir, 'Danger.tsx');
  try {
    // [줄 글, 잡혀야 하는 칸(없으면 통과)]
    const rows: [string, string?][] = [
      ['<Button onClick={f}>삭제</Button>', '위험 동작 색'],
      ['<Button variant="ghost" icon={Trash2} onClick={f} />', '위험 동작 색'],
      ['<IconButton icon={Trash2} label="이 결과" onClick={f} />', '위험 동작 색'],
      ['<button type="button" onClick={f}>계좌 초기화</button>', '위험 동작 색'],
      ['<button role="menuitem" onClick={f}><TrashIcon />지움</button>', '위험 동작 색'],
      ['<Button variant="danger" onClick={f}>로그아웃</Button>', '위험 동작 색'],
      ['<Button variant="danger-text" onClick={f}>취소</Button>', '위험 동작 색'],
      ["<Button onClick={() => modal.confirm({ title: 'a', confirmText: '삭제' })}>열기</Button>", '위험 동작 색'],
      ["<Button onClick={() => modal.confirm({ title: 'a', confirmText: '로그아웃', danger: true })}>열기</Button>", '위험 동작 색'],
      ['<p className="text-danger">글</p>', '위험 색 직접'],
      ['<p className="hover:bg-danger-soft">글</p>', '위험 색 직접'],
      ['<Button variant="danger" onClick={f}>모두 삭제</Button>'],
      ['<Button variant="danger-text" icon={Trash2} onClick={f}>삭제</Button>'],
      ['<IconButton danger icon={Trash2} label="삭제" onClick={f} />'],
      ['<button type="button" className={`px-2 ${DANGER_TEXT_COLOR}`} onClick={f}>삭제</button>'],
      ['<Button variant="secondary" onClick={f}>로그아웃</Button>'],
      ['<ListRemoveButton onClick={f} />'],
      ["<Button onClick={() => modal.confirm({ title: 'a', confirmText: '삭제', danger: true })}>열기</Button>"],
      ['<p className="text-invalid">틀림</p>'],
    ];
    const head = ["import { Trash2 } from 'lucide-react';", "import { Button, IconButton, ListRemoveButton } from '../src/components/ui';", "import TrashIcon from '../src/components/common/TrashIcon';", "import { DANGER_TEXT_COLOR } from '../src/components/ui/tokens';", "import { modal } from '../src/store/uiStore';", 'const f = () => {};'];
    fs.writeFileSync(file, [...head, ...rows.map(([jsx], i) => `export const R${i} = () => ${jsx};`), ''].join('\n'));
    const out = lint({ DESIGN_LINT_EXTRA: file }).stdout ?? '';
    const wrong = rows.flatMap(([jsx, id], i) => {
      const hit = out.split('\n').filter((l) => l.includes(`Danger.tsx:${head.length + i + 1} `)).map((l) => /\[([^\]]+)\]/.exec(l)?.[1]);
      return (id ? hit.includes(id) : hit.length === 0) ? [] : [`${jsx} → ${hit.join(',') || '통과'}`];
    });
    check(`[린트] 가짜 줄 ${rows.length}개 — 위험 옵션을 안 쓴 삭제 · 초기화 · 휴지통 · 확인 창 · 위험 색 직접 · 로그아웃의 위험 옵션은 실패 · 바른 줄은 통과`, wrong.length === 0, wrong.join(' | '));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// ───────── [화면] ─────────
interface Seen { text: string; kind: string; color: string; bg: string; weight: string; tone: string; off: boolean; opacity: string }
/** 보이는 단추 전부(색 바뀜이 끝난 뒤) */
const buttons = (page: Page, scope = 'body') =>
  page.evaluate((sel): Seen[] => {
    for (const a of document.getAnimations()) if (a instanceof CSSTransition) a.finish();
    const top = [...document.querySelectorAll(sel)].pop();
    return [...(top?.querySelectorAll<HTMLButtonElement>('button') ?? [])].filter((b) => b.getClientRects().length > 0).map((b) => {
      const cs = getComputedStyle(b);
      const svg = b.querySelector('svg');
      return { text: (b.innerText || b.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim(), kind: b.dataset.size ?? '', color: svg ? `${cs.color}${getComputedStyle(svg).color === cs.color ? '' : ' 아이콘 다름'}` : cs.color, bg: cs.backgroundColor, weight: cs.fontWeight, tone: b.dataset.tone ?? '', off: b.disabled, opacity: cs.opacity };
    });
  }, scope);
/** 되돌릴 수 있는 것 — 목록에서만 빼는 ×(「… 삭제」 이름) · 관심 별 · 차트 보기 초기화 · 브라우저 캐시 · 고르는 줄 */
const SAFE = /(?:목록|조회|비교|종목)에서 삭제|^초기화$|캐시 삭제$|^방법 \d+ 삭제$/;
const RISKY = /삭제|초기화/;
const PLAIN = /^(?:취소|닫기|로그아웃|모든 기기에서 로그아웃|자동매매 끄기|끄기)$/;

const page = (name: string) => [...PAGES, ...POPUPS].find((s) => s.name === name)!;
/** 장면 · 거기서 꼭 보여야 하는 위험 단추(이름 → 모양) */
const SCENES: { scene: Scene; want: [RegExp, 'fill' | 'text' | 'icon'][]; only?: 402 | 1440 }[] = [
  { scene: page('매매 규칙'), want: [[/^삭제$/, 'text']] },
  { scene: page('계좌 상세'), want: [[/^초기화$/, 'text'], [/^삭제$/, 'text']] },
  { scene: page('계좌 삭제 확인 창'), want: [[/^삭제$/, 'fill']] },
  { scene: page('검증 기록 · 목표'), want: [] },
  { scene: page('검증 기록 · AI 분석'), want: [] },
  { scene: page('검증 기록 · 진단'), want: [[/^이 리포트 삭제$/, 'icon']] },
  { scene: page('매수 판단 · 히스토리'), want: [[/^기록 삭제$/, 'text']] },
  { scene: page('백테스트'), want: [] },
  { scene: page('앱 기능 설정'), want: [] },
  { scene: page('관심 목록 관리 창 · 종목 추가'), only: 402, want: [[/^삭제$/, 'fill'], [/폴더 삭제$/, 'icon']] },
  { scene: { ...page('관심 목록 관리 창 · 종목 추가'), name: '관심 목록 관리 창(큰 화면)', act: press(/관심 목록 관리/) }, only: 1440, want: [[/^삭제$/, 'fill'], [/폴더 삭제$/, 'icon']] },
];

async function open(browser: Browser, scene: Scene, w: number, h: number) {
  const touch = w < 1280;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, ...(touch ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.addInitScript('window.__name = (f) => f');
  const p = await ctx.newPage();
  await p.clock.setFixedTime(new Date(scene.fixed ?? '2026-11-28T08:00:00.000Z'));
  await p.route(/\/api\//, (r) => {
    const x = reply(r.request().url().replace(WEB, ''), r.request().method(), scene);
    return r.fulfill(x ? { status: x.status ?? 200, json: x.json ?? {} } : { status: 503, json: { error: '시험 — 없음' } }).catch(() => {});
  });
  await guard.step(`페이지 열기(${w} ${scene.name})`, () => p.goto(`${WEB}/${scene.hash}`));
  await settle(p, 3000);
  if (scene.act) await guard.step(`장면 열기(${w} ${scene.name})`, () => scene.act!(p));
  return { ctx, p };
}
const shapeOk = (b: Seen, how: 'fill' | 'text' | 'icon') =>
  b.tone === 'danger' && (how === 'fill' ? b.bg === ORANGE && b.color === DARK && b.weight === '600' : b.color === ORANGE && b.bg !== ORANGE) && (how !== 'icon' || b.kind === 'icon-button') && b.opacity === (b.off ? '0.45' : '1');
const say = (b: Seen) => `${b.text}(${b.color} / ${b.bg} / ${b.weight} / ${b.tone || '-'} / ${b.opacity})`;

async function runSize(browser: Browser, w: number, h: number) {
  const total = { danger: 0 };
  for (const { scene, want, only } of SCENES) {
    if (only && only !== w) continue;
    try {
      const { ctx, p } = await open(browser, scene, w, h);
      const all = await buttons(p);
      const risky = all.filter((b) => RISKY.test(b.text) && !(SAFE.test(b.text) && !want.some(([re]) => re.test(b.text))));
      const wrong = risky.filter((b) => !(['fill', 'text', 'icon'] as const).some((k) => shapeOk(b, k)));
      const missing = want.filter(([re, how]) => !all.some((b) => re.test(b.text) && shapeOk(b, how))).map(([re, how]) => `${re.source} ${how}`);
      const leaked = all.filter((b) => (PLAIN.test(b.text) || !RISKY.test(b.text)) && (b.tone === 'danger' || (PLAIN.test(b.text) && (b.color === ORANGE || b.bg === ORANGE))));
      total.danger += risky.length;
      check(`[화면] ${w} ${scene.name} — 위험 단추 ${risky.length}개 모양대로 주황 · 그 밖은 주황 아님`, !wrong.length && !missing.length && !leaked.length, `틀림 ${wrong.map(say).join(' · ')} | 없음 ${missing.join(' · ')} | 샘 ${leaked.map(say).join(' · ')}`);
      if (scene.name === '관심 목록 관리 창(큰 화면)') check(`[키 안내] ${w} 마우스 화면은 「(Alt + ↑↓ 로도 이동)」 그대로`, (await p.getByText('(Alt + ↑↓ 로도 이동)').count()) === 1);
      if (SHOT) await p.screenshot({ path: path.join(SHOT, `${w}_${scene.name.replace(/[ ·()]+/g, '-')}.png`) });
      await ctx.close();
    } catch (e) {
      check(`[화면] ${w} ${scene.name} — 끝까지 돎`, false, String(e).replace(/\s+/g, ' ').slice(0, 400));
    }
  }
  check(`[화면] ${w} — 잰 위험 단추가 있음(${total.danger}개)`, total.danger >= 7);

  // [확인 창] 로그아웃 — 바깥 · 확인 창 모두 위험 색 아님
  {
    const group = press('로그인');
    const scene: Scene = { ...page('앱 기능 설정'), act: w >= 1280 ? seq(group, press('모든 기기에서 로그아웃')) : press('모든 기기에서 로그아웃') };
    const { ctx, p } = await open(browser, scene, w, h);
    const outer = (await buttons(p)).find((b) => b.text === '모든 기기에서 로그아웃');
    const dlg = await buttons(p, '[role="dialog"]');
    const last = dlg.find((b) => b.text === '로그아웃');
    const cancel = dlg.find((b) => b.text === '취소');
    check(`[확인 창] ${w} 로그아웃 — 바깥 단추 · 확인 단추(파랑) · [취소] 모두 주황 · 빨강 아님`, !!outer && !!last && !!cancel && last.bg === BLUE && [outer, last, cancel].every((b) => ![b.color, b.bg].some((c) => c === ORANGE || c === RED)), JSON.stringify({ outer, last, cancel }));
    await ctx.close();
  }
  // [휴지통] 마우스를 올리면 옅은 주황 바탕 · 툴팁 이름에 「삭제」
  if (w >= 1280) {
    const { ctx, p } = await open(browser, page('검증 기록 · 진단'), w, h);
    const trash = p.getByRole('button', { name: '이 리포트 삭제' });
    await trash.hover();
    await settle(p, 600);
    const look = (await buttons(p)).find((b) => b.text === '이 리포트 삭제');
    check(`[화면] ${w} 휴지통 — 올리면 옅은 주황 바탕(#3e311f) · 아이콘 주황 그대로 · 툴팁에 「삭제」`, look?.bg === 'rgb(62, 49, 31)' && look.color === ORANGE && ((await trash.getAttribute('data-tip')) ?? '').includes('삭제'), JSON.stringify(look));
    await ctx.close();
  }
  // [틀린 칸] 새 규칙 창에서 이름을 비우고 떠나면 빨강 그대로
  {
    const { ctx, p } = await open(browser, page('새 규칙 창'), w, h);
    const dlg = p.getByRole('dialog').last();
    const name = dlg.locator('input[data-size="field"]').first();
    await name.fill('');
    await name.blur();
    await settle(p, 600);
    const red = await dlg.evaluate((d) => {
      for (const a of document.getAnimations()) if (a instanceof CSSTransition) a.finish();
      const field = d.querySelector('.border-invalid');
      const msg = d.querySelector('[data-field-error]');
      return { border: field && getComputedStyle(field).borderTopColor, text: msg && getComputedStyle(msg).color };
    });
    check(`[틀린 칸] ${w} 이름을 비우고 떠나면 테두리 · 글 빨강(#ff5b5b) 그대로`, red.border === RED && red.text === RED, JSON.stringify(red));
    await ctx.close();
  }
}

const { createServer } = await import('vite');
const vite = await guard.step('Vite 띄우기', async () => {
  const v = await createServer({ root, configFile: path.join(root, 'vite.config.ts'), logLevel: 'error', server: { host: '127.0.0.1', port: PORT, strictPort: true, hmr: false } });
  await v.listen();
  return v;
});
const browser = await guard.step('브라우저 띄우기', () => chromium.launch({ channel: 'chrome' }));
await Promise.all(([[402, 874], [1440, 900]] as const).map(([w, h]) => runSize(browser, w, h).catch((e) => check(`${w} — 끝까지 돎`, false, String(e).replace(/\s+/g, ' ').slice(0, 500)))));
await guard.step('브라우저 닫기', () => browser.close());
await guard.step('Vite 닫기', () => vite.close());
console.log(`\n위험 동작 색 — 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
