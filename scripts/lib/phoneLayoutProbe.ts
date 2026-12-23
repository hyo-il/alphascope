/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
/**
 * 휴대폰 시험(`phonewidth:test` · v2.94.9)이 페이지 안에서 재는 것 — 겹침 · 옆 밀기.
 * 페이지 안에서 도는 함수는 바깥 값을 쓰지 않는다(`page.evaluate` 로 글자째 넘어감).
 */
import type { CDPSession, Page } from 'playwright';

/** 옆으로 밀어도 되는 상자 — 미는 표 · 미는 줄 · 시황 띠(테마 3-4) */
export const PAN_BOXES = '[data-scroll-table], [data-scroll-row], button[aria-label="시황 펼치기"]';

/**
 * 겹침 — ① 큰 덩어리끼리 ② 보이는 글끼리. 본문 상자와 열린 창 안을 따로 잰다.
 * - 덩어리 = 본문 · 창에서 네 겹 안의 상자 + `data-testid` · 카드 · 표 상자 · 문단 같은 이름 있는 덩어리. 서로 품은 것은 견주지 않는다.
 * - 가려진 부분은 뺀다(둘의 공통 바깥 상자 안쪽에서 자르는 상자까지) — 공통 바깥 상자의 화면 아래쪽은 그대로 재어, 밀어야 보이는 곳의 겹침도 잡는다.
 * - 위에 뜨는 것(공통 바깥 상자 안쪽에서 absolute · fixed · sticky)은 뺀다.
 * - 글은 글자 크기 칸(줄마다 가운데에서 글자 크기만큼의 높이)으로 잰다 — 브라우저가 주는 글 상자는 글꼴 여백까지라 글자보다 45% 높아, 줄 높이가 촘촘하면 글자가 닿지 않아도 겹친다.
 *   한 줄 안에서 이어진 글 조각은 끝이 맞닿으므로 1px 까지, 덩어리는 0.5px 까지 둔다.
 */
export const overlaps = (page: Page) =>
  page.evaluate((): { blocks: string[]; texts: string[]; counted: number } => {
    type Box = { el: Element; l: number; t: number; r: number; b: number; name: string };
    const style = new Map<Element, CSSStyleDeclaration>();
    const cs = (el: Element) => {
      let s = style.get(el);
      if (!s) style.set(el, (s = getComputedStyle(el)));
      return s;
    };
    const nameOf = (el: Element) => {
      const id = el.getAttribute('data-testid') ?? el.getAttribute('aria-label') ?? '';
      const text = ((el as HTMLElement).innerText ?? '').replace(/\s+/g, ' ').trim().slice(0, 16);
      const cls = (el.getAttribute('class') ?? '').split(/\s+/).filter(Boolean).slice(0, 4).join('.');
      return `${el.tagName.toLowerCase()}${id ? `[${id.slice(0, 20)}]` : ''}${cls ? `.${cls}` : ''}${text ? ` 「${text}」` : ''}`;
    };
    /** 공통 바깥 상자까지 올라가며 자른 자리 — 떠 있으면 null */
    const shown = (x: Box, common: Element) => {
      let { l, t, r, b } = x;
      for (let p: Element | null = x.el; p && p !== common; p = p.parentElement) {
        const s = cs(p);
        if (/absolute|fixed|sticky/.test(s.position)) return null;
        if (p === x.el && !x.name.startsWith('글')) continue;
        if (s.overflowX !== 'visible' || s.overflowY !== 'visible') {
          const c = p.getBoundingClientRect();
          l = Math.max(l, c.left);
          t = Math.max(t, c.top);
          r = Math.min(r, c.right);
          b = Math.min(b, c.bottom);
        }
      }
      return r > l && b > t ? { l, t, r, b } : null;
    };
    const commonOf = (a: Element, b: Element) => {
      let p: Element | null = a;
      while (p && !p.contains(b)) p = p.parentElement;
      return p ?? document.body;
    };
    const find = (list: Box[], slack: number, text: boolean) => {
      const out: string[] = [];
      list.sort((a, b) => a.t - b.t);
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        for (let j = i + 1; j < list.length && list[j].t < a.b - slack; j++) {
          const b = list[j];
          if (Math.min(a.r, b.r) - Math.max(a.l, b.l) <= slack || Math.min(a.b, b.b) - a.t <= slack) continue;
          if (text ? a.el === b.el : a.el.contains(b.el) || b.el.contains(a.el)) continue;
          const common = commonOf(a.el, b.el);
          const x = shown(a, common);
          const y = shown(b, common);
          if (!x || !y) continue;
          const w = Math.min(x.r, y.r) - Math.max(x.l, y.l);
          const h = Math.min(x.b, y.b) - Math.max(x.t, y.t);
          if (w > slack && h > slack) out.push(`${a.name} ↔ ${b.name} (${Math.round(w * 10) / 10}×${Math.round(h * 10) / 10})`);
        }
      }
      return out;
    };
    const blocks: string[] = [];
    const texts: string[] = [];
    let counted = 0;
    const NAMED = '[data-testid], [data-card], [data-scroll-table], section, header, footer, article, form, table, p, ul';
    for (const root of document.querySelectorAll('[data-layout-body], [role="dialog"]')) {
      const live = (el: Element) => !el.closest('svg, [aria-hidden="true"], [inert]') && cs(el).visibility !== 'hidden' && (el.closest('[role="dialog"]') ?? null) === (root.matches('[role="dialog"]') ? root : null);
      const list: Box[] = [];
      const add = (el: Element) => {
        const s = cs(el);
        if (s.display === 'contents' || s.display.startsWith('inline') || !live(el)) return;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return;
        list.push({ el, l: r.left, t: r.top, r: r.right, b: r.bottom, name: nameOf(el) });
      };
      const near = new Set<Element>();
      const walk = (el: Element, depth: number) => {
        for (const c of el.children) {
          near.add(c);
          if (depth < 4) walk(c, cs(c).display === 'contents' ? depth : depth + 1);
        }
      };
      walk(root, 1);
      for (const el of root.querySelectorAll(NAMED)) near.add(el);
      near.forEach(add);
      blocks.push(...find(list, 0.5, false));

      const words: Box[] = [];
      const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = tw.nextNode(); n; n = tw.nextNode()) {
        const t = (n.textContent ?? '').replace(/\s+/g, ' ').trim();
        const el = n.parentElement!;
        if (!t || !live(el) || /^(OPTION|SCRIPT|STYLE|TEXTAREA)$/.test(el.tagName)) continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        const size = parseFloat(cs(el).fontSize);
        for (const r of range.getClientRects()) {
          if (r.width < 2 || r.height < 2) continue;
          const mid = (r.top + r.bottom) / 2;
          words.push({ el, l: r.left, t: mid - size / 2, r: r.right, b: mid + size / 2, name: `글 「${t.slice(0, 16)}」` });
        }
      }
      texts.push(...find(words, 1, true));
      counted += list.length + words.length;
    }
    return { blocks: blocks.slice(0, 4), texts: texts.slice(0, 4), counted };
  });

/** 위아래로 미는 상자(미는 표 · 줄 밖) 가운데 가로 손짓을 막지 않은 것 */
export const unlockedBoxes = (page: Page) =>
  page.evaluate((pan) => {
    const bad: string[] = [];
    let n = 0;
    for (const el of document.querySelectorAll('body *')) {
      const s = getComputedStyle(el);
      if (!/auto|scroll/.test(s.overflowY) || el.closest(pan) || /^(TEXTAREA|INPUT|SELECT)$/.test(el.tagName) || !el.clientWidth) continue;
      n++;
      if (!/pan-y/.test(s.touchAction) || /pan-x|auto|manipulation/.test(s.touchAction) || s.overscrollBehaviorX !== 'none') bad.push(`${el.tagName.toLowerCase()}.${(el.getAttribute('class') ?? '').split(/\s+/).slice(0, 5).join('.')} ${s.touchAction} · ${s.overscrollBehaviorX}`);
    }
    return { bad, n };
  }, PAN_BOXES);

/** 옆으로 밀린 자리 — 창 · 미는 표 밖의 모든 상자(0 이어야 함) */
export const slid = (page: Page) =>
  page.evaluate((pan) => {
    const out: string[] = [];
    if (window.scrollX) out.push(`창 ${window.scrollX}`);
    if (window.visualViewport?.offsetLeft) out.push(`보이는 창 ${window.visualViewport.offsetLeft}`);
    for (const el of document.querySelectorAll('html, body, body *'))
      if (el.scrollLeft && !el.closest(pan) && !/^(INPUT|TEXTAREA)$/.test(el.tagName)) out.push(`${el.tagName.toLowerCase()}.${(el.getAttribute('class') ?? '').split(/\s+/).slice(0, 5).join('.')} ${el.scrollLeft}`);
    return out;
  }, PAN_BOXES);

/** 손가락을 댈 자리 — 본문(창이 열려 있으면 창)의 가운데 높이부터 왼쪽 끝 · 오른쪽 끝 한 곳씩, 미는 상자 · 차트 · 지도 · 입력 칸 밖 */
export const swipeSpot = (page: Page) =>
  page.evaluate((pan) => {
    const dialogs = document.querySelectorAll('[role="dialog"]');
    const root = dialogs[dialogs.length - 1] ?? document.querySelector('[data-layout-body]') ?? document.body;
    const r = root.getBoundingClientRect();
    const top = Math.max(0, r.top);
    const bottom = Math.min(innerHeight, r.bottom);
    const l = Math.max(0, r.left) + 24;
    const right = Math.min(innerWidth, r.right) - 24;
    const free = (x: number, y: number) => {
      const el = document.elementFromPoint(x, y);
      // 본문 · 창 안쪽만 본다 — 창이 차트 칸 안에서 열리면 바깥 이름까지 걸린다
      const busy = el?.closest(`${pan}, canvas, svg, input, select, textarea, [data-testid*="chart"], [data-heatmap-tile], [data-dialog-head], [data-dialog-handle]`);
      return !!el && root.contains(el) && !(busy && root.contains(busy));
    };
    const near = (x: number) => {
      for (let i = 0; i < 80; i++) {
        const y = (top + bottom) / 2 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * ((bottom - top) / 82);
        // 둘레 16 도 비어 있어야 한다 — 손가락은 넓어서, 크롬은 차트 바로 옆 여백을 눌러도 차트에 닿은 것으로 본다(화면이 아니라 차트를 밀게 된다)
        if ([-16, 0, 16].every((dx) => [-16, 0, 16].every((dy) => free(x + dx, y + dy)))) return y;
      }
      return null;
    };
    const ly = near(l);
    const ry = near(right);
    return ly === null || ry === null ? null : { l, r: right, ly, ry, side: root.hasAttribute('data-side') };
  }, PAN_BOXES);

/** 크롬 — 진짜 손가락 길(CDP 터치)로 민다. 브라우저의 밀기 판단(`touch-action`)을 그대로 거친다 */
export async function swipe(cdp: CDPSession, from: { x: number; y: number }, to: { x: number; y: number }, steps = 6) {
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', p?: { x: number; y: number }) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
  await send('touchStart', from);
  for (let i = 1; i <= steps; i++) await send('touchMove', { x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps });
  await send('touchEnd');
}

/** WebKit — Playwright 가 손가락 밀기를 보내지 못해(누르기만 있음), 상자마다 옆으로 40 옮겨 보고 실제로 옮겨진 것을 센다(되돌림) */
export const pushAll = (page: Page) =>
  page.evaluate((pan) => {
    const out: string[] = [];
    window.scrollTo(40, window.scrollY);
    if (window.scrollX) out.push(`창 ${window.scrollX}`);
    window.scrollTo(0, window.scrollY);
    for (const el of document.querySelectorAll('body *')) {
      const s = getComputedStyle(el);
      if (!/auto|scroll/.test(s.overflowX + s.overflowY) || el.closest(pan) || /^(TEXTAREA|INPUT|SELECT)$/.test(el.tagName)) continue;
      el.scrollLeft = 40;
      if (el.scrollLeft) out.push(`${el.tagName.toLowerCase()}.${(el.getAttribute('class') ?? '').split(/\s+/).slice(0, 5).join('.')} ${el.scrollLeft}`);
      el.scrollLeft = 0;
    }
    return out;
  }, PAN_BOXES);
