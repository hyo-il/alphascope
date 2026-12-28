/// <reference lib="dom" />
/**
 * 화면 1px 정렬 시험(`npm run screenalign:test` · v2.95.9 · `공통_화면부품.md` 0절) — 모든 화면 · 팝업 대표 × PC 1440 · 패드 834 · 폰 402(크롬).
 *
 * 크기마다 셋을 잰다(허용 차이 1px — 재는 함수는 이미 있는 것 그대로):
 *   [줄] 한 줄에 놓인 글자 · 단추 · 아이콘의 세로 가운데 — `designCheck.ts` `measure` 21
 *   [글] 단추 · 딱지 · 탭 칸 안 글의 위아래 · 좌우 가운데 — `designCheck.ts` `measure` 20
 *   [끝] 위아래로 쌓인 칸의 왼쪽 끝 · 오른쪽 끝 — `lib/edgeAlignProbe.ts`
 * [가짜] 일부러 2px 어긋낸 칸을 진짜 화면 안에 넣으면 셋 모두 잡고, 0px 이면 잡지 않는다.
 * 고치지 못한 곳은 `EXEMPT`(자리 · 차이 · 까닭) — 더 어긋나거나 다른 자리면 실패 · 쓰이지 않는 줄이 남아도 실패(고쳤으면 지운다).
 *
 * `/api` 는 모두 가짜 응답(`lib/phoneScenes` — 사용자 서버 · 토스 · Gemini 0). 화면은 이 시험이 띄운 Vite.
 * 손으로 볼 때: `--only <장면 정규식>` · `--size pc|pad|phone` · `--shot [폴더]`(안 적으면 `docs/design-check/<지금 버전>` · 장면마다 사진).
 */
import './lib/requireCopyDb'; // ⚠️ 맨 첫 import — 사본 DB 가 아니면 여기서 멈춘다
import { testPort } from './lib/testServerEnv';
import path from 'node:path';
import { chromium, type Browser, type Page } from 'playwright';
import './lib/chromeLaunch'; // 크롬이 멈추면 끄고 다시 띄움
import { createBrowserStepGuard } from './lib/browserStepGuard';
import { shotDir } from './lib/sceneList';
import { settle } from './lib/settle';
import { edgeGaps } from './lib/edgeAlignProbe';
import { measure } from './designCheck';
import { PAGES, POPUPS, reply, type Scene } from './lib/phoneScenes';

const root = path.resolve(import.meta.dirname, '..');
const PORT = testPort(5182); // 함께 돌리기 자리마다 다른 포트(lib/testServerEnv)
const WEB = `http://127.0.0.1:${PORT}`;
const SIZES = [
  { id: 'pc', width: 1440, height: 1000 },
  { id: 'pad', width: 834, height: 1112 },
  { id: 'phone', width: 402, height: 874 },
] as const;
type Size = (typeof SIZES)[number];
/** 함께 여는 장면 수 */
const LANES = 8;
/** 폰 · 패드 틀에만 있는 것 — PC 는 메뉴 · 관심 패널 · 호가 · 빠른 주문이 늘 떠 있어 「종목 탐색」 · 「차트」 장면에서 함께 잰다 */
const NOT_ON_PC = new Set(['메뉴 서랍', '관심 목록 판', '차트 · 호가', '차트 · 빠른 주문']);
/** 패드에서 바로 여는 창 — 폰에서 열고 넓히면 닫힌다(폰 창과 다른 부품) */
const PAD_DIRECT = new Set(['지도 보기 설정 창', '차트 캡처 창']);
/** 패드에는 없는 것 — 폰 메뉴 서랍(패드 메뉴는 접힌 띠 + 덮개) */
const NOT_ON_PAD = new Set(['메뉴 서랍']);

type Kind = '줄' | '글' | '끝';
/** 아직 1px 을 넘는 곳 — 자리(잰 글에 맞는 정규식) · 가장 큰 차이(px) · 까닭 */
const EXEMPT: { kind: Kind; size: Size['id']; at: RegExp; max: number; why: string }[] = [];

const argOf = (name: string) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const ONLY = argOf('--only') ? new RegExp(argOf('--only')!) : null;
const ONE_SIZE = argOf('--size');
const SHOT = shotDir();

const guard = createBrowserStepGuard();
let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = '') {
  guard.mark(name);
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? ` — ${detail}` : ''}`);
}

interface Gap { kind: Kind; text: string; px: number }
/** 잰 글 속 가장 큰 차이(「위아래 +1.5px · 좌우 …」 · 「왼쪽 -4.0」) */
const biggest = (text: string) => Math.max(0, ...[...text.matchAll(/(?:위아래|좌우|왼쪽|오른쪽|」) ([+-]?\d+(?:\.\d+)?)(?:px|$)/g)].map((m) => Math.abs(Number(m[1]))));
async function gaps(page: Page): Promise<{ list: Gap[]; counted: number }> {
  const center = (await page.evaluate(measure)).filter((i) => i.kind === '글 가운데' || i.kind === '한 줄 세로 가운데');
  const edge = await edgeGaps(page);
  const list = [
    ...center.map((i): Gap => ({ kind: i.kind === '글 가운데' ? '글' : '줄', text: i.detail, px: biggest(i.detail) })),
    ...[...edge.left, ...edge.right].map((text): Gap => ({ kind: '끝', text, px: biggest(text) })),
  ];
  return { list, counted: edge.counted };
}

async function open(browser: Browser, scene: Scene, size: Size) {
  const touch = size.id !== 'pc';
  const widen = size.id === 'pad' && !PAD_DIRECT.has(scene.name);
  const ctx = await browser.newContext({ viewport: widen ? { width: 402, height: 874 } : { width: size.width, height: size.height }, ...(touch ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.addInitScript('window.__name = (f) => f'); // tsx 가 함수에 넣는 도우미 — 브라우저에는 없다
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(scene.fixed ?? '2026-11-28T08:00:00.000Z'));
  await page.route(/\/api\//, (r) => {
    const x = reply(r.request().url().replace(WEB, ''), r.request().method(), scene);
    return r.fulfill(x ? { status: x.status ?? 200, json: x.json ?? {} } : { status: 503, json: { error: '시험 — 없음' } }).catch(() => {});
  });
  await guard.step(`페이지 열기(${size.id} ${scene.name})`, () => page.goto(`${WEB}/${scene.hash}`));
  await settle(page, 3000);
  if (scene.act) await guard.step(`장면 열기(${size.id} ${scene.name})`, () => scene.act!(page));
  if (widen) {
    // 패드 — 폰에서 연 장면 · 창을 그대로 넓힌다(`phonewidth:test` [줄] 과 같은 길). 창 모양(아래 판 → 가운데 창)이 바뀐 뒤 잰다
    await page.setViewportSize({ width: size.width, height: size.height });
    await guard.step(`패드로 넓히기(${scene.name})`, () => page.waitForFunction(() => !document.querySelector('[data-dialog-sheet]'), undefined, { timeout: 5000 }));
  }
  await page.mouse.move(0, 0); // 마우스가 얹힌 모양이 아니라 처음 모양을 잰다
  await settle(page, 1200);
  return { page, ctx };
}

const used = new Set<number>();
const counted = { scenes: 0, edges: 0 };
async function runScene(browser: Browser, scene: Scene, size: Size) {
  const label = `${size.id} ${size.width} ${scene.name}`;
  try {
    const { page, ctx } = await open(browser, scene, size);
    if (scene.popup) check(`[창] ${label} — 창이 열려 있음`, (await page.locator(scene.popup).count()) > 0);
    const g = await guard.step(`재기 ${label}`, () => gaps(page));
    if (scene.name === '증시 일정') {
      // 그날 일정 줄 — 긴 종목 이름이 줄 칸을 넘거나 「미국 날짜」 와 겹치지 않음(v2.95.9)
      const over = await page.evaluate(() =>
        [...document.querySelectorAll('li')].flatMap((li) => {
          const name = li.querySelector('button [data-tip-clip]')?.getBoundingClientRect();
          if (!name) return [];
          const limit = li.querySelector('[data-us-date]')?.getBoundingClientRect().left ?? li.getBoundingClientRect().right;
          return [{ right: Math.round(name.right), limit: Math.round(limit) }];
        }),
      );
      check(`[이름] ${label} — 긴 종목 이름이 칸 안 · 「미국 날짜」 와 안 겹침`, over.length > 0 && over.every((o) => o.right <= o.limit), JSON.stringify(over));
    }
    if (SHOT) await page.screenshot({ path: path.join(SHOT, `${label.replace(/[^\w가-힣]+/g, '_')}.png`) });
    counted.scenes++;
    counted.edges += g.counted;
    for (const [kind, what] of [['줄', '한 줄 세로 가운데'], ['글', '단추 · 딱지 · 탭 안 글 가운데'], ['끝', '쌓인 칸 왼쪽 · 오른쪽 끝']] as const) {
      const bad = g.list.filter((x) => x.kind === kind).filter((x) => {
        const i = EXEMPT.findIndex((e) => e.kind === kind && e.size === size.id && e.at.test(x.text) && x.px <= e.max);
        if (i >= 0) used.add(i);
        return i < 0;
      });
      check(`[${kind}] ${label} — ${what} 차이 1px 안`, !bad.length, bad.map((x) => x.text).join(' | '));
    }
    await ctx.close();
  } catch (e) {
    check(`[창] ${label} — 장면 열기`, false, String(e).replace(/\u001b\[\d+m/g, '').replace(/\s+/g, ' ').slice(0, 400));
  }
}

/** 가짜 화면 — 진짜 화면 본문 자리에 줄 · 단추 · 쌓인 칸을 넣고 `px` 만큼 어긋낸다 */
async function fake(browser: Browser) {
  for (const size of SIZES) {
    const { page, ctx } = await open(browser, PAGES.find((s) => s.name === '매매 규칙')!, size);
    const at = async (px: number) => {
      await page.evaluate((d) => {
        document.querySelector('#fake-align')?.remove();
        const box = document.createElement('div');
        box.id = 'fake-align';
        box.setAttribute('role', 'dialog');
        box.style.cssText = 'position:fixed;left:0;top:0;width:300px;z-index:9999;background:#222;color:#fff;font-size:13px';
        const btn = 'display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;height:32px;width:80px;border:0;background:#444;color:#fff';
        const card = 'height:30px;background:#555;border-radius:6px';
        box.innerHTML = `<div style="display:flex;align-items:center;gap:8px"><span style="position:relative;top:${d}px">가짜줄</span><button style="${btn}">가</button></div>
          <div><button style="${btn};padding-top:${d * 2}px">가짜글</button></div>
          <div><button style="${btn};padding-left:${d * 2}px">가짜옆</button></div>
          <div><div style="${card}">1</div><div style="${card};margin-left:${d}px" data-testid="fake-left">2</div><div style="${card}">3</div></div>
          <div><div style="${card}">1</div><div style="${card};margin-right:${d}px" data-testid="fake-right">2</div><div style="${card}">3</div></div>`;
        document.body.append(box);
      }, px);
      return (await gaps(page)).list.filter((x) => /가짜|fake-/.test(x.text));
    };
    const zero = await at(0);
    const two = await at(2);
    const has = (kind: Kind, re: RegExp) => two.some((x) => x.kind === kind && re.test(x.text) && Math.abs(x.px - 2) < 0.6);
    check(`[가짜] ${size.id} — 어긋남 0px 이면 잡지 않음`, zero.length === 0, JSON.stringify(zero));
    check(`[가짜] ${size.id} — 한 줄 세로 가운데 2px 어긋남을 잡음`, has('줄', /가짜줄/), JSON.stringify(two));
    check(`[가짜] ${size.id} — 단추 안 글 위아래 · 좌우 2px 어긋남을 잡음`, has('글', /가짜글/) && has('글', /가짜옆/), JSON.stringify(two));
    check(`[가짜] ${size.id} — 쌓인 칸 왼쪽 · 오른쪽 끝 2px 어긋남을 잡음`, has('끝', /fake-left.*왼쪽/) && has('끝', /fake-right.*오른쪽/), JSON.stringify(two));
    await ctx.close();
  }
}

const { createServer } = await import('vite');
const vite = await guard.step('Vite 띄우기', async () => {
  const v = await createServer({ root, configFile: path.join(root, 'vite.config.ts'), logLevel: 'error', server: { host: '127.0.0.1', port: PORT, strictPort: true, hmr: false } });
  await v.listen();
  return v;
});
const started = Date.now();
const browser = await guard.step('브라우저 띄우기', () => chromium.launch({ channel: 'chrome' }));
if (!ONLY) await fake(browser).catch((e) => check('[가짜] 예외', false, String(e).slice(0, 400)));
const queue = SIZES.filter((s) => !ONE_SIZE || s.id === ONE_SIZE).flatMap((size) =>
  [...PAGES, ...POPUPS].filter((s) => (!ONLY || ONLY.test(s.name)) && !(size.id === 'pc' && NOT_ON_PC.has(s.name)) && !(size.id === 'pad' && NOT_ON_PAD.has(s.name))).map((scene) => ({ scene, size })),
);
await Promise.all(Array.from({ length: LANES }, async () => {
  for (let q = queue.shift(); q; q = queue.shift()) await runScene(browser, q.scene, q.size);
}));
if (!ONLY && !ONE_SIZE) {
  check(`[끝] 쌓인 칸을 실제로 쟀음(${counted.edges}곳)`, counted.edges >= 500);
  const idle = EXEMPT.filter((_, i) => !used.has(i));
  check(`[예외] 예외 목록 ${EXEMPT.length}줄이 모두 쓰임(고친 곳은 목록에서 지움)`, !idle.length, idle.map((e) => `${e.size} ${e.kind} ${e.at}`).join(' | '));
}
await guard.step('브라우저 닫기', () => browser.close());
await guard.step('Vite 닫기', () => vite.close());
console.log(`\n화면 1px 정렬 — 장면 ${counted.scenes}개(${SIZES.map((s) => s.width).join(' · ')}) · 예외 ${EXEMPT.length} · ${Math.round((Date.now() - started) / 1000)}초 · 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
