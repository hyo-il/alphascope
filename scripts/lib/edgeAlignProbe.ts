/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
/**
 * 칸 가장자리 줄 맞춤 재기(v2.95.0 · `공통_화면부품.md` 0절 「칸 가장자리 줄 맞춤」 — `phonewidth:test` `[줄]`).
 * 위아래로 쌓인 덩어리(제목 · 본문 · 입력 칸 · 카드 · 목록 · 표 상자)끼리 **보이는 왼쪽 끝** · 오른쪽 끝에 붙은 것(숫자 · 단추 · 상자)의 **오른쪽 끝** 차이를 잰다.
 *
 * - 보이는 끝: 바탕 · 옆 테두리가 있는 상자와 부품(단추 · 입력 칸 · 표 · 미는 상자 · 그림)은 그 상자의 끝, 없는 칸은 안에 든 것의 끝(글은 글자 자리).
 * - 견주는 것: 한 칸 안에서 위에서 아래로만 이어지는 형제끼리. 부품 안쪽(단추 · 딱지 · 표 · 그림)은 들어가지 않는다.
 * - 빼는 것: 가운데 맞춘 덩어리 · 오른쪽에 붙인 덩어리(왼쪽 끝) · 일부러 들여 쓴 줄(`data-indent` — 이름은 `docs/rules/design.md` 「칸 가장자리 줄 맞춤」).
 * 페이지 안에서 도는 함수는 바깥 값을 쓰지 않는다(`page.evaluate` 로 글자째 넘어감).
 */
import type { Page } from 'playwright';

export const edgeGaps = (page: Page) =>
  page.evaluate((): { left: string[]; right: string[]; counted: number } => {
    const PART = 'button, a, input, select, textarea, table, svg, canvas, img, label, [role="tablist"], [role="radiogroup"], [role="tab"], [data-scroll-table], [data-scroll-row], [data-heatmap-root] svg, [data-badge]';
    // 일부러 들여 쓴 줄 · 스스로 칸을 맞추는 부품(이름 · 까닭은 `docs/rules/design.md` 「칸 가장자리 줄 맞춤」)
    //  - 호가 줄(`orderbook` 안 `data-no-scroll-top`): 매도 · 가격 · 매수 세 칸짜리 표 — 표 안쪽
    const SKIP = '[data-indent], [data-testid="orderbook"] [data-no-scroll-top], [data-scroll-pin-cover], [data-scroll-pin-shadow], [data-scroll-fade], [data-floating], [data-toast-host], .sr-only, script, style';
    // 옆으로 미는 줄 · 표는 처음 자리에서 잰다
    for (const el of document.querySelectorAll('[data-scroll-row-inner], [data-scroll-row], [data-scroll-table]')) el.scrollLeft = 0;
    /**
     * `L` · `R` = 맞은 것으로 볼 끝들(첫째 = 가장 안쪽). 겉이 보이지 않는 부품(바탕 없는 단추 · 탭 · 목록 줄)은 안의 글과 상자,
     * 꽉 찬 띠는 안에 든 것과 띠의 끝 — 하나라도 줄에 맞으면 맞은 것이다. `l` · `r` = 가장 바깥.
     */
    interface Edge { l: number; r: number; t: number; b: number; L: number[]; R: number[] }
    const styles = new Map<Element, CSSStyleDeclaration>();
    const cs = (el: Element) => {
      let s = styles.get(el);
      if (!s) styles.set(el, (s = getComputedStyle(el)));
      return s;
    };
    const clear = (c: string) => c === 'transparent' || /,\s*0\)$/.test(c) || /\/\s*0\)$/.test(c);
    const isBox = (el: Element) => el.matches(PART) || surface(el);
    /** 끝이 눈에 보이는 상자인가 — 바탕 · 왼쪽 오른쪽 테두리 */
    const surface = (el: Element) => {
      const s = cs(el);
      return !clear(s.backgroundColor) || s.backgroundImage !== 'none' || (parseFloat(s.borderLeftWidth) > 0 && !clear(s.borderLeftColor));
    };
    const flow = (el: Element) => {
      const s = cs(el);
      const r = el.getBoundingClientRect();
      return s.display !== 'none' && s.visibility !== 'hidden' && !/absolute|fixed/.test(s.position) && !el.matches(SKIP) && (s.display === 'contents' || (r.width > 1 && r.height > 1));
    };
    /** `contents` 는 상자가 없다 — 그 자식을 제자리로 */
    const kids = (el: Element): Element[] => [...el.children].filter(flow).flatMap((c) => (cs(c).display === 'contents' ? kids(c) : [c]));
    const cache = new Map<Element, Edge | null>();
    const seen = (el: Element): Edge | null => {
      const had = cache.get(el);
      if (had !== undefined) return had;
      const box = el.getBoundingClientRect();
      let e: Edge | null = null;
      const faint = el.matches('button, a, label, table, [role="tab"], [role="tablist"], [data-scroll-row], [data-scroll-table]') && !surface(el) || el.matches('th, td'); // 표 칸은 바탕이 있어도 안의 글이 줄이다
      if (isBox(el) && !faint && !isBand(el)) e = { l: box.left, r: box.right, t: box.top, b: box.bottom, L: [box.left], R: [box.right] };
      else {
        const add = (x: Edge) => {
          if (!e) e = { ...x };
          else {
            const [a, b] = [x.l < e.l - 0.01 ? x : e, x.r > e.r + 0.01 ? x : e];
            const tie = (p: number, q: number) => Math.abs(p - q) <= 0.5; // 끝이 같은 덩어리끼리는 볼 끝을 모은다
            e = { l: a.l, L: tie(x.l, e.l) ? [...e.L, ...x.L] : a.L, r: b.r, R: tie(x.r, e.r) ? [...e.R, ...x.R] : b.R, t: Math.min(e.t, x.t), b: Math.max(e.b, x.b) };
          }
        };
        for (const n of el.childNodes) {
          if (n.nodeType !== 3 || !n.textContent!.trim()) continue;
          const range = document.createRange();
          range.selectNodeContents(n);
          for (const r of range.getClientRects()) if (r.width > 0.5) add({ l: r.left, r: r.right, t: r.top, b: r.bottom, L: [r.left], R: [r.right] });
        }
        for (const c of kids(el)) {
          const x = seen(c);
          if (x) add(x);
        }
        // 오른쪽 맞춤 숫자 칸 · 가운데 글 탭 — 글이 아니라 칸의 왼쪽 끝이 줄이다
        if (e && !kids(el).length && (/right|end/.test(cs(el).textAlign) || (el.matches('[role="tab"]') && /center/.test(`${cs(el).textAlign} ${cs(el).justifyContent}`)))) {
          const [c, i] = [e as Edge, innerOf(el)];
          e = { ...c, l: i.l, L: [i.l], R: [c.r, i.r] };
        }
        if (e && cs(el).overflowX !== 'visible') {
          const c = e as Edge;
          e = { ...c, l: Math.max(c.l, box.left), r: Math.min(c.r, box.right), L: c.L.map((x) => Math.max(x, box.left)), R: c.R.map((x) => Math.min(x, box.right)) };
        }
        if (e && (faint || isBand(el))) {
          const c = e as Edge;
          e = { l: box.left, r: box.right, t: box.top, b: box.bottom, L: [...c.L, box.left], R: [...c.R, box.right] };
        }
      }
      cache.set(el, e);
      return e;
    };
    const nameOf = (el: Element) => {
      const id = el.getAttribute('data-testid') ?? el.getAttribute('aria-label') ?? '';
      const text = ((el as HTMLElement).innerText ?? '').replace(/\s+/g, ' ').trim().slice(0, 16);
      const cls = (el.getAttribute('class') ?? '').split(/\s+/).filter(Boolean).slice(0, 5).join('.');
      return `${el.tagName.toLowerCase()}${id ? `[${id.slice(0, 20)}]` : ''}${cls ? `.${cls}` : ''}${text ? ` 「${text}」` : ''}`;
    };
    /** 안쪽 끝(안쪽 여백 · 테두리를 뺀 자리) */
    const innerOf = (el: Element): Edge => {
      const b = el.getBoundingClientRect();
      const s = cs(el);
      const px = (v: string) => parseFloat(v) || 0;
      return { l: b.left + px(s.paddingLeft) + px(s.borderLeftWidth), r: b.right - px(s.paddingRight) - px(s.borderRightWidth), t: b.top, b: b.bottom, L: [], R: [] };
    };
    /** 판 끝까지 꽉 찬 바탕 띠(양 끝이 여백 없는 부모와 같음) — 띠의 끝이 아니라 안에 든 것의 끝으로 잰다 */
    const isBand = (el: Element) => {
      const up = el.parentElement;
      if (!up || el.matches('table, svg, canvas, img, input, select, textarea') || parseFloat(cs(el).borderTopLeftRadius) > 0) return false;
      const a = el.getBoundingClientRect();
      const b = up.getBoundingClientRect();
      const s = cs(up);
      if (!surface(el) && !(parseFloat(cs(el).borderTopWidth) > 0 || parseFloat(cs(el).borderBottomWidth) > 0) && !el.matches(PART)) return false;
      // 부모의 옆 테두리 안쪽 끝까지면 꽉 찬 것(오른쪽 관심 패널 — 왼쪽 선 1 · v2.95.9)
      const [bl, br] = [b.left + (parseFloat(s.borderLeftWidth) || 0), b.right - (parseFloat(s.borderRightWidth) || 0)];
      return parseFloat(s.paddingLeft) === 0 && Math.abs(a.left - bl) < 1 && Math.abs(a.right - br) < 1;
    };
    /** 숫자 · 단추 · 상자처럼 끝이 분명한 칸인가(여러 줄로 꺾이는 글은 오른쪽 끝이 줄마다 다르다) */
    const solid = (el: Element): boolean => {
      if (isBox(el)) return true;
      const list = kids(el);
      if (list.length) return solid(list[list.length - 1]);
      return /^[^가-힣]{1,18}[원개주%]?$/.test((el.textContent ?? '').trim()) && /\d/.test(el.textContent ?? '') && el.getBoundingClientRect().height < parseFloat(cs(el).lineHeight || '20') * 1.5;
    };
    /** 오른쪽 끝에 붙은 것의 끝 — 폭을 다 쓰는 상자, 또는 앞이 남은 자리를 다 써서 줄 끝에 붙은 숫자 · 단추 */
    const pinned = (el: Element, inner: Edge): number[] | null => {
      const e = seen(el);
      if (!e) return null;
      if (el.matches('label') && !surface(el)) return null; // 글 길이만큼인 고르기 줄
      if (isBox(el) && !isBand(el)) return e.r - e.l > (inner.r - inner.l) * 0.9 ? e.R : null;
      const s = cs(el);
      const list = kids(el);
      if (s.display !== 'flex' || s.flexDirection !== 'row' || !list.length) return null;
      const last = list[list.length - 1];
      const x = seen(last);
      if (!x || !solid(last) || parseFloat(cs(last).flexGrow) > 0) return null;
      if (Math.abs(last.getBoundingClientRect().right - innerOf(el).r) > 1) return null;
      const before = list.length > 1 ? seen(list[list.length - 2]) : null;
      const pushed = /end|between/.test(s.justifyContent) || (before && x.l - before.r > (parseFloat(s.columnGap) || 0) + 4);
      return pushed ? x.R : null;
    };
    const off = (pair: number[], line: number) => Math.min(...pair.map((x) => Math.abs(x - line)));
    /** 가장 많은 덩어리가 맞는 선 — 같으면 안쪽 끝(띠 안의 글 · 상자)이 먼저 */
    const lineOf = (pairs: number[][]) => {
      let best = pairs[0][0];
      let most = 0;
      for (const x of [...pairs.map((p) => p[0]), ...pairs.flat()]) {
        const n = pairs.filter((p) => off(p, x) <= 1).length;
        if (n > most) [best, most] = [x, n];
      }
      return best;
    };
    const left: string[] = [];
    const right: string[] = [];
    let counted = 0;
    const dialogs = [...document.querySelectorAll('[role="dialog"]')];
    const roots = [dialogs[dialogs.length - 1] ?? document.querySelector('[data-layout-body]') ?? document.querySelector('[data-main-content]') ?? document.querySelector('#root > div')].filter((x): x is Element => !!x);
    const visit = (el: Element) => {
      if (el.matches(PART) || el.matches(SKIP)) return;
      const list = kids(el);
      const s = cs(el);
      const inner = innerOf(el);
      const items = list.map((c) => ({ c, e: seen(c) })).filter((x): x is { c: Element; e: Edge } => !!x.e);
      // 글 속 조각(글 사이에 낀 굵은 글 등)은 덩어리가 아니다
      const prose = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) || items.some(({ c }) => cs(c).display === 'inline');
      const stacked = items.length > 1 && !prose && items.every((x, i) => !i || x.e.t >= items[i - 1].e.b - 2);
      if (stacked) {
        const mids = items.filter(({ c, e }) => {
          const a = e.L[0] - inner.l;
          const end = isBox(c) ? inner.r : Math.min(inner.r, innerOf(c).r);
          const b = Math.min(...e.R.map((x) => Math.abs(end - x)));
          const centered = a > 2 && Math.abs(a - b) <= (a > 32 && !isBox(c) ? 8 : 3) && (/center/.test(`${cs(c).textAlign} ${cs(c).justifyContent} ${cs(c).alignItems} ${s.alignItems}`) || (a > 32 && !isBox(c)));
          const toRight = a > 24 && (e.r >= end - 2 || /end/.test(cs(c).justifyContent));
          return !centered && !toRight;
        });
        if (mids.length > 1) {
          counted++;
          const line = lineOf(mids.map(({ e }) => e.L));
          for (const { c, e } of mids) if (off(e.L, line) > 1) left.push(`${nameOf(el)} › ${nameOf(c)} 왼쪽 ${(e.L[0] - line).toFixed(1)}`);
        }
        const ends = items.map(({ c }) => ({ c, r: pinned(c, inner) })).filter((x): x is { c: Element; r: number[] } => x.r != null);
        if (ends.length > 1) {
          const line = lineOf(ends.map(({ r }) => r));
          for (const { c, r } of ends) if (off(r, line) > 1) right.push(`${nameOf(el)} › ${nameOf(c)} 오른쪽 ${(r[0] - line).toFixed(1)}`);
        }
      }
      for (const c of list) visit(c);
    };
    for (const r of roots) visit(r);
    return { left: [...new Set(left)], right: [...new Set(right)], counted };
  });
