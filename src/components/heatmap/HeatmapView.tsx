import { formatTime } from '../../utils/dateFormat';
import { PANEL_PAD } from '../ui/tokens';
import { HEATMAP_PAD_MAP_H, HEATMAP_PHONE_MAP_H, HEATMAP_SECTOR_LINE, HEATMAP_SECTOR_PAD_Y } from '../ui/tokens';
import { useLayoutMode, useTouchScreen } from '../../hooks/useLayoutMode';
import { X } from 'lucide-react';
import { Button, IconButton, InfoTip, PageTitle, ScrollRow, Segmented, Tabs } from '../ui';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { squarify, type Rect } from '../../utils/treemap';
import { changeColor, formatCompactMoney, formatPrice, formatSigned, MINUS } from '../../utils/formatters';
import {
  HEATMAP_LIVE_MS,
  HEATMAP_PERIODS,
  type HeatmapCell,
  type HeatmapMarket,
  type HeatmapPeriod,
  type HeatmapResponse,
  type HeatmapView as HeatmapViewId,
} from '../../types/heatmap';
import SectorRanking from './SectorRanking';
import { marketByKstTime } from '../../utils/marketDate';
import HeatmapViewMenu, { TOP_CHOICES, type TopChoice } from './HeatmapViewMenu';
import LoadError from '../ui/LoadError';

/**
 * 🗺 종목 지도 — 시장 온도를 한눈에. 네모 크기 = 시가총액, 색 = 기간 수익률, 섹터로 묶는다.
 *
 * - 데이터는 `GET /api/heatmap?market=&period=` 한 곳. 1일은 화면 주기·서버 캐시가 같은 값 `HEATMAP_LIVE_MS`(10초) —
 *   화면이 보일 때만, 그 시장에 거래가 열려 있을 때만(프리 · 정규 · 애프터 · 주간거래 · NXT — 서버 `heatmapSession.ts`) 다시 받는다.
 *   닫혀 있으면 「장 마감」 — 다음 세션 시작 5초 뒤 한 번 + 1분마다 다시 열렸는지 묻는다(서버 캐시 10분이라 토스는 거의 부르지 않는다). 숨은 탭 정지.
 *   1주 이상은 종가 기준이라 주기 새로고침을 하지 않는다(탭이 다시 보일 때만).
 * - 배치는 직접 구현한 squarified treemap(`utils/treemap.ts`) — 섹터를 먼저 나누고, 섹터 안에서 종목을 나눈다.
 * - 색은 `index.css` 의 heat-* 불투명 단계색(bullish/bearish 를 회색에 섞은 4단계 + 회색) + 진하기 구간 —
 *   기간이 길수록 구간을 넓힌다(`BINS`). 0% 근처는 회색.
 * - 탭: 「시장 상위」(상위 30·50·100 — 서버가 100 캐시에서 자른다) / 「내 관심 종목」(그 시장의 관심 종목, 크기 = 시총).
 *   [보기 ▾] 의 분야 거르기는 화면에서만 한다. 마지막 보기(시장 빼고)는 localStorage `alphascope.heatmapView`.
 * - 시장(미국 · 국내)은 열 때마다 한국 시간으로 고른다(`utils/marketDate.marketByKstTime` — 08:00 ~ 미국 프리장 시작(서머타임 17:00 · 아니면 18:00) 국내, 그 밖 미국).
 * - 오른쪽 「섹터 강세 순위」는 **설명용**이다 — 지난 기간의 결과이고 판정·자동매매에 쓰지 않는다.
 * - ⚠️ 다른 사이트의 데이터·디자인을 가져오지 않았다 — 앱 다크 테마로 새로 그렸다.
 */

/** 닫힌 1일 지도가 다시 열렸는지 묻는 간격 */
const CLOSED_CHECK_MS = 60_000;

/** 「N초 전 갱신」 — 1분이 넘으면 「N분 전 갱신」 */
function updatedAgo(now: number, asOf: string): string {
  const sec = Math.max(0, Math.floor((now - Date.parse(asOf)) / 1000));
  return sec < 60 ? `${sec}초 전 갱신` : `${Math.floor(sec / 60)}분 전 갱신`;
}

/** 분야 이름 줄 높이 = 글자 줄 + 위아래 여백(기준표 변수) */
const SECTOR_HEADER = HEATMAP_SECTOR_LINE + HEATMAP_SECTOR_PAD_Y * 2;

// ── 마지막 보기 기억 ──────────────────────────────────────────────
// 이 기기·화면 크기에 딸린 설정이라 localStorage 다(서버 user_data 가 아니다).
// 분야는 **끈 것**을 적는다 — 켠 것을 적으면 나중에 새 분야(섹터를 새로 채운 종목 등)가 생겼을 때 조용히 빠진다.

const VIEW_KEY = 'alphascope.heatmapView';

/**
 * ⚠️ 시장은 기억하지 않는다 — 화면을 열 때마다 한국 시간으로 고른다(`marketByKstTime`, 사용자 결정 2026-10-21).
 * 예전 저장값에 남은 `market` 칸은 읽지 않고, 다음 저장 때 빠진다.
 */
interface SavedView {
  view: HeatmapViewId;
  period: HeatmapPeriod;
  top: TopChoice;
  /** 끈 분야 — 탭마다 따로(관심 종목 지도에서 끈 분야가 시장 지도에서도 꺼지면 헷갈린다) */
  off: Record<HeatmapViewId, string[]>;
  /** 관심 종목 탭의 칸 크기 — cap = 시가총액 그대로(기본), sqrt = 시가총액의 제곱근(크기 차이 줄이기) */
  watchSize: WatchSize;
}

export type WatchSize = 'cap' | 'sqrt';

const DEFAULT_VIEW: SavedView = { view: 'market', period: '1d', top: 50, off: { market: [], watch: [] }, watchSize: 'cap' };

const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

function readView(): SavedView {
  try {
    const raw = JSON.parse(localStorage.getItem(VIEW_KEY) ?? 'null') as Partial<SavedView> | null;
    if (!raw || typeof raw !== 'object') return DEFAULT_VIEW;
    const off = (raw.off ?? {}) as Partial<Record<HeatmapViewId, unknown>>;
    return {
      view: raw.view === 'watch' ? 'watch' : 'market',
      period: HEATMAP_PERIODS.some((p) => p.id === raw.period) ? (raw.period as HeatmapPeriod) : '1d',
      top: TOP_CHOICES.find((n) => n === raw.top) ?? 50,
      off: { market: strings(off.market), watch: strings(off.watch) },
      watchSize: raw.watchSize === 'sqrt' ? 'sqrt' : 'cap',
    };
  } catch {
    return DEFAULT_VIEW;
  }
}

function writeView(v: SavedView) {
  try {
    localStorage.setItem(VIEW_KEY, JSON.stringify(v));
  } catch {
    /* 저장이 막힌 브라우저 — 이번 화면에서만 유지 */
  }
}

// ── 칸 글자 맞추기 ────────────────────────────────────────────────
// 최소 13px(앱 글자 규칙) · 최대 20px. 13px 로도 칸에 안 들어가면 글자를 **그리지 않는다** — 「AA…」 처럼 잘린 글자는
// 다른 종목으로 읽힌다. 마우스를 올리면 툴팁이 이름을 보여 준다. 폭은 실제 글꼴로 잰다(canvas measureText).

const LABEL_MIN = 13;
const LABEL_MAX = 20;
const RATE_SIZE = 13;
/** 칸 테두리(1px×2) + 좌우 여백(2px×2) */
const TILE_PAD_X = 6;
const LINE = 1.2;

let measureCtx: CanvasRenderingContext2D | null = null;
let measureFamily = '';
const widthCache = new Map<string, number>();
function textWidth(text: string, size: number, weight = 600): number {
  const key = `${weight}|${size}|${text}`;
  const hit = widthCache.get(key);
  if (hit !== undefined) return hit;
  const width = measure(text, size, weight);
  if (widthCache.size > 20000) widthCache.clear();
  widthCache.set(key, width);
  return width;
}
// 글꼴 조각(본고딕)이 도착하면 그 전에 대체 글꼴로 잰 폭을 버린다 — 남겨 두면 칸 글자 크기가 계속 대체 글꼴 폭으로 정해진다.
// 다음 그리기(새로고침·보기 변경)부터 새 폭을 쓴다.
if (typeof document !== 'undefined' && document.fonts) {
  document.fonts.addEventListener('loadingdone', () => widthCache.clear());
}
function measure(text: string, size: number, weight: number): number {
  if (!measureCtx) {
    measureCtx = document.createElement('canvas').getContext('2d');
    measureFamily = getComputedStyle(document.body).fontFamily || 'sans-serif';
  }
  if (!measureCtx) return text.length * size * 0.65;
  measureCtx.font = `${weight} ${size}px ${measureFamily}`;
  return measureCtx.measureText(text).width;
}

interface LabelFit {
  size: number;
  /** 한 줄 또는 두 줄(국내 종목명) */
  lines: string[];
  rate: boolean;
}

const HANGUL = /[가-힣ㄱ-ㅎㅏ-ㅣ]/;

/**
 * 두 줄로 나눌 자리 — 띄어쓰기 자리 + **한글 글자 사이**만.
 * 영문·숫자·`&`·`.` 가 이어진 덩어리(POSCO·SK·LG·HD·KB) 안에서는 끊지 않는다 — 글자 사이 아무 데서나 끊으면
 * "POSC / O홀딩스" 처럼 다른 이름으로 읽힌다. 덩어리가 칸보다 길면 그 칸은 이름을 그리지 않는다(말줄임·넘침 금지).
 * (화면은 나눈 두 줄을 따로 그린다 — `<wbr>`·`keep-all` 대신 자리를 직접 정해 폭 계산과 실제 줄이 어긋나지 않게)
 * `wordOnly`(폰 · 패드 — v2.86.0 · 점검 82): **띄어쓰기 자리만** 나눈다(`word-break: keep-all` 과 같은 뜻) — 「삼/성SDI」 · 「셀트/리온」 처럼
 * 한 단어 안에서 꺾이지 않는다. 한 줄에 안 들어가는 칸은 이름을 그리지 않고, 누르면 이름 · 값 판이 뜬다. 1280 이상은 지금 그대로(한글 글자 사이도 나눔).
 */
function splitCandidates(label: string, wordOnly = false): [string, string][] {
  const out: [string, string][] = [];
  for (let i = 1; i < label.length; i++) {
    if (label[i] === ' ') out.push([label.slice(0, i), label.slice(i + 1)]);
    else if (!wordOnly && label[i - 1] !== ' ' && HANGUL.test(label[i - 1]) && HANGUL.test(label[i])) out.push([label.slice(0, i), label.slice(i)]);
  }
  return out;
}

/**
 * 칸에 맞는 이름 글자 크기·줄과 등락률 줄을 그릴지 — 이름이 안 들어가면 null.
 * 국내(`twoLines`)는 한 줄에 안 들어가면 **두 줄**까지 나눠 본다(1280 폭 국내 상위 50 에서 이름 보이는 칸이 21/50 이었다).
 * 12px 최소·말줄임 없음·칸 밖으로 나가지 않음은 그대로 — 두 줄로도 안 들어가면 그리지 않는다(툴팁).
 */
function fitLabel(label: string, rate: string, w: number, h: number, twoLines = false, wordOnly = false): LabelFit | null {
  // 이름 + 등락률이 함께 들어가는 가장 큰 글자를 먼저 고른다 — 이름만 들어가는 가장 큰 글자를 고르면 그 높이 때문에 등락률 줄이 빠진다.
  // 함께 들어가는 크기가 없으면 이름만이라도
  const both = fitLabelOnce(label, rate, w, h, twoLines, true, wordOnly);
  return both ?? fitLabelOnce(label, rate, w, h, twoLines, false, wordOnly);
}

function fitLabelOnce(label: string, rate: string, w: number, h: number, twoLines: boolean, needRate: boolean, wordOnly: boolean): LabelFit | null {
  const room = w - TILE_PAD_X;
  const rateW = textWidth(rate, RATE_SIZE, 400);
  const ok = (f: LabelFit) => (needRate ? f.rate : true);
  for (let size = Math.max(LABEL_MIN, Math.min(LABEL_MAX, Math.floor(Math.sqrt(w * h) / 6))); size >= LABEL_MIN; size--) {
    if (textWidth(label, size) <= room && size * LINE <= h - 2) {
      const f = { size, lines: [label], rate: size * LINE + RATE_SIZE * LINE <= h - 4 && rateW <= room };
      if (ok(f)) return f;
    }
    if (twoLines && size * LINE * 2 <= h - 2) {
      // 두 줄 중 긴 줄이 가장 짧아지는 자리
      let best: [string, string] | null = null;
      let bestW = Infinity;
      for (const pair of splitCandidates(label, wordOnly)) {
        const width = Math.max(textWidth(pair[0], size), textWidth(pair[1], size));
        if (width < bestW) {
          bestW = width;
          best = pair;
        }
      }
      if (best && bestW <= room) {
        const f = { size, lines: best, rate: size * LINE * 2 + RATE_SIZE * LINE <= h - 4 && rateW <= room };
        if (ok(f)) return f;
      }
    }
  }
  return null;
}

/** 기간별 색 구간(%) — 네 단계. 1일 ±0.5·1·2·3 / 1주 ±1·2·4·6 / 1·3개월 ±2·5·10·15 */
const BINS: Record<HeatmapPeriod, [number, number, number, number]> = {
  '1d': [0.5, 1, 2, 3],
  '1w': [1, 2, 4, 6],
  '1m': [2, 5, 10, 15],
  '3m': [2, 5, 10, 15],
};
/** 불투명 단계색 — `index.css` 의 heat-* 토큰(앱 bullish/bearish 에서 섞은 값) */
const SHADES = {
  up: ['bg-heat-up-0', 'bg-heat-up-1', 'bg-heat-up-2', 'bg-heat-up-3', 'bg-heat-up-4'],
  down: ['bg-heat-down-0', 'bg-heat-down-1', 'bg-heat-down-2', 'bg-heat-down-3', 'bg-heat-down-4'],
};

/**
 * 칸 글자 그림자 — text-primary(#e0e0e0) 대 단계색 대비가 2·3·4단계에서 4.5:1 에 못 미친다
 * (상승 3.97·2.97·2.27 / 하락 4.34·3.35·2.64 — 회색·1단계는 8.14·5.52·5.80). 글자 둘레를 어둡게 둘러 바탕과 떼어 놓는다.
 */
const TILE_TEXT_SHADOW = '0 0 2px rgb(0 0 0 / 0.9), 0 1px 1px rgb(0 0 0 / 0.7)';

/**
 * 칸 색 — 회색은 **화면에 보이는 값이 0.00%(소수 둘째 자리 반올림 결과 0)일 때와 값이 없을 때만**.
 * 0 초과 ~ 첫 구간 미만은 옅은 0단계 색 — 첫 구간 미만을 모두 회색으로 두면 조금 오른 종목이 "변화 없음" 으로 보인다.
 */
function colorOf(change: number | null, period: HeatmapPeriod): string {
  if (change == null || Math.round(Math.abs(change) * 100) === 0) return 'bg-heat-flat';
  const [b0, b1, b2, b3] = BINS[period];
  const a = Math.abs(change);
  const shades = change > 0 ? SHADES.up : SHADES.down;
  if (a < b0) return shades[0];
  if (a < b1) return shades[1];
  if (a < b2) return shades[2];
  if (a < b3) return shades[3];
  return shades[4];
}

/** 칸 글자 — 미국은 티커, 국내는 이름(6자리 코드로는 알아볼 수 없다. 이름을 못 받았으면 코드) */
const tileLabel = (c: HeatmapCell) => (c.currency === 'KRW' && c.name ? c.name : c.symbol);

const pct = (v: number | null) => (v == null ? '—' : `${formatSigned(v, 2)}%`);

interface Tile {
  rect: Rect;
  cell: HeatmapCell;
  fit: LabelFit | null;
}
interface SectorBox {
  rect: Rect;
  name: string;
}

// ── 작은 칸 최소 크기 (사용자 결정 E) ──────────────────────────────
// 시가총액 그대로 나누면 작은 종목 칸에 이름(최소 13px)이 들어가지 않아 「무엇인지 모르는 칸」 이 됐다(국내 관심 종목의 두산에너빌리티 등).
// squarify 하기 **전에** 칸 크기 값을 키운다 — 큰 칸이 그만큼 조금 줄어든다. 보기일 뿐이다(등락률·섹터 순위는 서버가 실제 시총으로 낸다).
//  1) 바닥 — 모든 칸 = 이름이 **가장 긴** 종목이 13px 이름 + 등락률 줄로 들어가는 넓이 × 1.3 (국내는 두 줄로 나눈 쪽이 작으면 그쪽)
//  2) 섹터 — 칸 값의 합 + 분야 이름 줄 넓이(섹터 폭 ≈ √넓이 로 어림) → 칸이 많은 섹터일수록 바닥도 그만큼 크다
//  3) 나눈 뒤 이름이 빠진 칸은 모자란 만큼(필요 폭 ÷ 폭, 필요 높이 ÷ 높이 중 큰 쪽) 값을 키워 다시 나눈다 — 최대 `LAYOUT_PASSES`(6)번.
//     넓이 바닥만으로는 안 된다: 칸 하나뿐인 섹터는 지도 한 변 전체를 차지하는 **얇은 띠**가 되기 때문(실측 — 국내 관심 「산업재」 띠 6px)
//  - 칸 하나가 키울 수 있는 넓이는 지도의 절반 ÷ 칸 수까지 — 나머지는 시가총액 비율 그대로(전부 같은 크기가 되면 지도가 시총을 말하지 못한다)
//  - 이름이 가장 많이 들어간 배치(같으면 먼저 — 시총 비율에 더 가까운 것)를 쓴다

const LAYOUT_PASSES = 6;
const FLOOR_MARGIN = 1.3;
const FLOOR_SHARE_MAX = 0.5;
const NEED_H_ONE = LABEL_MIN * LINE + RATE_SIZE * LINE + 4;
const NEED_H_TWO = LABEL_MIN * LINE * 2 + RATE_SIZE * LINE + 4;

/** 이름 + 등락률이 13px 로 들어가는 최소 칸(px) — 국내는 두 줄로 나눈 쪽이 넓이가 작으면 그쪽 */
function labelNeed(c: HeatmapCell, wordOnly: boolean): { w: number; h: number } {
  const label = tileLabel(c);
  const rateW = textWidth('−00.00%', RATE_SIZE, 400);
  const one = { w: Math.max(textWidth(label, LABEL_MIN), rateW) + TILE_PAD_X, h: NEED_H_ONE };
  if (!(c.currency === 'KRW' && c.name)) return one;
  let best = Infinity;
  for (const pair of splitCandidates(label, wordOnly)) best = Math.min(best, Math.max(textWidth(pair[0], LABEL_MIN), textWidth(pair[1], LABEL_MIN)));
  if (best === Infinity) return one;
  const two = { w: Math.max(best, rateW) + TILE_PAD_X, h: NEED_H_TWO };
  return two.w * two.h < one.w * one.h ? two : one;
}

function layoutOnce(
  groups: [string, HeatmapCell[]][],
  W: number,
  H: number,
  valueOf: (c: HeatmapCell) => number,
  wordOnly: boolean,
): { tiles: Tile[]; sectors: SectorBox[] } {
  // 섹터 값 = 칸 값의 합 + 분야 이름 줄 넓이(값으로 바꿔서) — 값 ↔ 넓이 비율 k 를 몇 번 맞춘다
  const cellSum = new Map(groups.map(([name, cells]) => [name, cells.reduce((a, c) => a + valueOf(c), 0)] as const));
  let k = (W * H) / Math.max(1e-9, [...cellSum.values()].reduce((a, v) => a + v, 0));
  let sectorVal = new Map<string, number>();
  for (let it = 0; it < 4; it++) {
    sectorVal = new Map(
      groups.map(([name]) => {
        const cellsArea = cellSum.get(name)! * k;
        return [name, (cellsArea + (SECTOR_HEADER + 4) * Math.sqrt(cellsArea)) / k] as const; // 분야 이름 줄 + 테두리
      }),
    );
    k = (W * H) / Math.max(1e-9, [...sectorVal.values()].reduce((a, v) => a + v, 0));
  }
  const tiles: Tile[] = [];
  const sectors: SectorBox[] = [];
  const sectorLayout = squarify(
    groups.map(([name, cells]) => ({ value: sectorVal.get(name)!, data: { name, cells } })),
    { x: 0, y: 0, w: W, h: H },
  );
  for (const s of sectorLayout) {
    sectors.push({ rect: s.rect, name: s.data.name });
    const inner = {
      x: s.rect.x + 1,
      y: s.rect.y + SECTOR_HEADER,
      w: Math.max(0, s.rect.w - 2),
      h: Math.max(0, s.rect.h - SECTOR_HEADER - 1),
    };
    for (const t of squarify(s.data.cells.map((c) => ({ value: valueOf(c), data: c })), inner)) {
      const twoLines = t.data.currency === 'KRW' && Boolean(t.data.name); // 국내 종목명만 두 줄 — 미국 티커는 한 줄
      tiles.push({ rect: t.rect, cell: t.data, fit: fitLabel(tileLabel(t.data), pct(t.data.changeRate), t.rect.w, t.rect.h, twoLines, wordOnly) });
    }
  }
  return { tiles, sectors };
}

/** `wordOnly` — 폰 · 패드는 이름을 띄어쓰기 자리에서만 나눈다(`splitCandidates`) */
function layoutTiles(groups: [string, HeatmapCell[]][], W: number, H: number, sizeOf: (c: HeatmapCell) => number, wordOnly = false) {
  const all = groups.flatMap(([, cells]) => cells);
  if (!all.length) return { tiles: [] as Tile[], sectors: [] as SectorBox[], passes: 0 };
  const raw = new Map(all.map((c) => [c, sizeOf(c)] as const));
  const need = new Map(all.map((c) => [c, labelNeed(c, wordOnly)] as const));
  const capArea = (W * H * FLOOR_SHARE_MAX) / all.length;
  const floorArea = Math.min(Math.max(...[...need.values()].map((n) => n.w * n.h)) * FLOOR_MARGIN, capArea);
  // 값 → 넓이 비율 k0 — 바닥에 걸린 칸은 바닥 넓이를 **실제로** 차지하고 나머지 넓이를 시총 비율로 나누도록 맞춘다(고정점).
  // 그냥 「지도 넓이 ÷ 시총 합」 으로 바꾸면 바닥이 합을 키워 실제 바닥이 1/3 쯤으로 줄었다(실측 — 1280 국내 상위 100 이름 79 → 51)
  const rawTotal = Math.max(1e-9, [...raw.values()].reduce((a, v) => a + v, 0));
  // 분야 이름 줄이 가져갈 넓이(어림 — 섹터 폭 ≈ √넓이)를 먼저 뺀다. 안 빼면 그만큼 바닥이 줄어든다
  const headerArea = groups.reduce((a, [, cells]) => {
    const share = cells.reduce((x, c) => x + raw.get(c)!, 0) / rawTotal;
    return a + (SECTOR_HEADER + 4) * Math.sqrt(Math.max(share * W * H, floorArea * cells.length));
  }, 0);
  const usable = Math.max(W * H * 0.5, W * H - headerArea);
  let k0 = usable / rawTotal;
  for (let it = 0; it < 30; it++) {
    let floored = 0;
    let rest = 0;
    for (const v of raw.values()) {
      if (v * k0 < floorArea) floored++;
      else rest += v;
    }
    const next = rest > 0 ? Math.max(0, usable - floored * floorArea) / rest : k0;
    if (Math.abs(next - k0) <= k0 * 1e-6) break;
    k0 = next;
  }
  // 칸 값(넓이 단위로 들고 다닌다) — 1) 바닥
  const area = new Map(all.map((c) => [c, Math.max(raw.get(c)! * k0, floorArea)] as const));
  let best: { tiles: Tile[]; sectors: SectorBox[] } | null = null;
  let bestLabeled = -1;
  let passes = 0;
  for (let pass = 0; pass < LAYOUT_PASSES; pass++) {
    passes = pass + 1;
    const r = layoutOnce(groups, W, H, (c) => area.get(c)!, wordOnly);
    // 고르는 기준: 이름이 보이는 칸 수, 같으면 등락률까지 보이는 칸 수
    const labeled = r.tiles.filter((t) => t.fit).length * 1000 + r.tiles.filter((t) => t.fit?.rate).length;
    if (labeled > bestLabeled) {
      best = r;
      bestLabeled = labeled;
    }
    // 이름이 안 들어간 칸 + **칸이 아예 생기지 않은 종목**(섹터 띠가 분야 이름 줄보다 얇으면 안쪽 높이가 0 이라 칸이 없다 — 실측)
    const placed = new Map(r.tiles.map((t) => [t.cell, t] as const));
    // 이름과 등락률 둘 다 — 이름만 들어간 칸도 모자란 칸으로 본다
    const missing = all.filter((c) => !placed.get(c)?.fit?.rate);
    if (!missing.length) break;
    // 3) 모자란 만큼 키운다 — 칸이 띠 모양이면 높이(또는 폭) 부족분만큼 넓이를 늘려야 두께가 그만큼 는다
    let grew = false;
    for (const c of missing) {
      const n = need.get(c)!;
      const t = placed.get(c);
      const short = t ? Math.max(n.w / Math.max(1, t.rect.w), n.h / Math.max(1, t.rect.h)) : Infinity;
      const f = Math.min(8, Math.max(1.25, 1.1 * short));
      const before = area.get(c)!;
      const after = Math.max(before, Math.min(before * f, Math.max(capArea, raw.get(c)! * k0)));
      if (after > before) grew = true;
      area.set(c, after);
    }
    if (!grew) break; // 더 키울 수 없다(상한) — 칸이 너무 많은 화면 크기
  }
  return { ...(best ?? { tiles: [], sectors: [] }), passes };
}

export default function HeatmapView({ onSelectSymbol }: { onSelectSymbol: (symbol: string) => void }) {
  const [saved] = useState(readView);
  const [view, setView] = useState<HeatmapViewId>(saved.view);
  // 열 때마다 한국 시간으로 고른다 — 직접 바꾸면 이 화면에 있는 동안만 유지(다른 화면에 다녀오면 다시 시간 기준)
  const [market, setMarket] = useState<HeatmapMarket>(() => marketByKstTime());
  const [period, setPeriod] = useState<HeatmapPeriod>(saved.period);
  const [top, setTop] = useState<TopChoice>(saved.top);
  const [watchSize, setWatchSize] = useState<WatchSize>(saved.watchSize);
  const [offByView, setOffByView] = useState<Record<HeatmapViewId, Set<string>>>(() => ({
    market: new Set(saved.off.market),
    watch: new Set(saved.off.watch),
  }));
  const off = offByView[view];
  const setOff = useCallback((next: Set<string>) => setOffByView((prev) => ({ ...prev, [view]: next })), [view]);
  const [data, setData] = useState<HeatmapResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hover, setHover] = useState<{ cell: HeatmapCell; x: number; y: number } | null>(null);
  const [focusSector, setFocusSector] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  // 화면 모양 — 1280 이상(desk)은 지금 그대로. 폰(v2.74.0 · 사용자 결정 4 · 5) · 패드(v2.86.0 · 점검 97)는 지도 본문 폭 전체 · 업종 칸은 지도 아래
  // 폭 전체(화면 전체가 함께 밀림) · 칸 이름은 단어 단위로만 꺾음(점검 82). 폰은 위 도구 줄 두 줄 · 색 구간 줄은 지도 바로 위(점검 83)
  const mode = useLayoutMode();
  const phone = mode === 'phone';
  const stack = mode !== 'desk';
  // 손가락 화면(폰 · 패드)은 칸을 누르면 이름 · 값 판(마우스 올림 상자 대신) — 판의 [차트 보기] 로 차트(1280 이상은 지금처럼 누르면 바로 차트)
  const tapInfo = useTouchScreen() && stack;
  const [pickedSymbol, setPickedSymbol] = useState<string | null>(null);
  /** 업종을 고르면 강조 — 폰 · 패드에서 지도가 화면 위로 지나갔으면 지도가 보이게 올린다(부드럽게 · 움직임 줄이기면 바로) */
  const selectSector = (sector: string | null) => {
    setFocusSector(sector);
    const map = box.current;
    const scroller = map?.closest<HTMLElement>('[data-heatmap-root]');
    if (!stack || !sector || !map || !scroller) return;
    if (map.getBoundingClientRect().top < scroller.getBoundingClientRect().top) {
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      map.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    }
  };
  const sequence = useRef(0);

  /** `poll` = 주기 재조회 — 「새로고침 중…」 을 붙이지 않는다(폴링에는 표시를 더하지 않는다) */
  const load = useCallback(async (poll = false) => {
    const mine = ++sequence.current;
    if (!poll) setLoading(true);
    try {
      const q = view === 'watch' ? 'view=watch' : `view=market&top=${top}`;
      const r = await fetch(`/api/heatmap?market=${market}&period=${period}&${q}`);
      const payload = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(payload.error ?? `요청 실패 (${r.status})`);
      if (mine === sequence.current) {
        setData(payload as HeatmapResponse);
        setError(null);
      }
    } catch (e) {
      if (mine === sequence.current) setError((e as Error).message);
    } finally {
      if (mine === sequence.current) setLoading(false);
    }
  }, [market, period, top, view]);

  useEffect(() => {
    writeView({ view, period, top, off: { market: [...offByView.market], watch: [...offByView.watch] }, watchSize });
  }, [view, period, top, offByView, watchSize]);

  // 시장·기간·보기가 바뀌면 지도를 비운다
  // 상위 N 만 바꿀 때는 보던 지도를 남긴 채 다시 받는다(서버가 같은 100 캐시에서 자른다 — 금방 온다)
  useEffect(() => {
    setData(null);
    // 이전 오류도 지운다 — 남아 있으면 새 지도를 받는 동안 「그리는 중…」 대신 옛 오류만 보인다
    setError(null);
    setFocusSector(null);
    setPickedSymbol(null);
  }, [market, period, view]);

  // 처음 한 번 + 탭이 다시 보일 때 — 단 1일 지도의 시장이 닫혀 있으면 다시 받지 않는다(값이 바뀌지 않는다)
  const closedRef = useRef(false);
  closedRef.current = period === '1d' && data != null && !data.marketOpen;
  useEffect(() => {
    void load();
    const onVisible = () => document.visibilityState === 'visible' && !closedRef.current && void load();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [load]);

  // 1일만: 거래가 열려 있으면(어느 세션이든) `HEATMAP_LIVE_MS` 마다(서버 캐시와 같은 값),
  // 닫혀 있으면 다음 세션 시작(휴장일 반영, 서버 계산) 5초 뒤 한 번 + 1분마다(시간표 밖 체결 — 서버 보조 판단 — 을 잡으려고)
  const liveOpen = period === '1d' && data != null ? data.marketOpen : null;
  const nextOpen = data?.nextOpen ?? null;
  useEffect(() => {
    if (liveOpen == null) return;
    if (liveOpen) {
      const t = setInterval(() => document.visibilityState === 'visible' && void load(true), HEATMAP_LIVE_MS);
      return () => clearInterval(t);
    }
    const check = setInterval(() => document.visibilityState === 'visible' && void load(true), CLOSED_CHECK_MS);
    const wait = nextOpen ? Date.parse(nextOpen) - Date.now() + 5_000 : NaN;
    const t = wait > 0 && wait < 2 ** 31 - 1 ? setTimeout(() => void load(true), wait) : undefined;
    return () => {
      clearInterval(check);
      clearTimeout(t);
    };
  }, [liveOpen, nextOpen, load]);

  // 「N초 전 갱신」 — 장이 열려 있을 때만 1초마다 다시 그린다
  const [tick, setTick] = useState(() => Date.now());
  useEffect(() => {
    if (!liveOpen) return;
    const t = setInterval(() => setTick(Date.now()), 1_000);
    return () => clearInterval(t);
  }, [liveOpen]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  // 지금 데이터의 분야(종목 수 많은 순)와, 실제로 끈 분야 — 끈 분야가 지금 데이터의 분야 전부를 덮으면 거르지 않는다(빈 지도 방지)
  const sectorCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of data?.cells ?? []) m.set(c.sector, (m.get(c.sector) ?? 0) + 1);
    return [...m.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [data]);
  const activeOff = useMemo(
    () => (sectorCounts.length && sectorCounts.every((s) => off.has(s.name)) ? new Set<string>() : off),
    [sectorCounts, off],
  );

  useEffect(() => {
    if (focusSector && activeOff.has(focusSector)) setFocusSector(null);
  }, [focusSector, activeOff]);

  const { tiles, sectors, passes } = useMemo(() => {
    const tiles: Tile[] = [];
    const sectors: SectorBox[] = [];
    if (!data || size.w <= 0 || size.h <= 0) return { tiles, sectors, passes: 0 };
    const groups = new Map<string, HeatmapCell[]>();
    for (const c of data.cells) {
      if (activeOff.has(c.sector)) continue;
      (groups.get(c.sector) ?? groups.set(c.sector, []).get(c.sector)!).push(c);
    }
    // 칸 크기 — 관심 종목 탭의 「크기 차이 줄이기」 면 시가총액의 제곱근(보기일 뿐 — 섹터 강세 순위는 서버가 실제 시총으로 낸다)
    const sizeOf = (c: HeatmapCell) => (view === 'watch' && watchSize === 'sqrt' ? Math.sqrt(c.marketCap) : c.marketCap);
    // 작은 칸에도 이름이 들어가게 최소 크기를 둔다 (`layoutTiles`)
    return layoutTiles([...groups.entries()], size.w, size.h, sizeOf, stack);
  }, [data, size, activeOff, view, watchSize, stack]);
  const labeled = tiles.filter((t) => t.fit).length;
  // 누른 칸 — 다시 받은 데이터의 같은 종목(값이 바뀌면 판도 새 값) · 지도에서 빠졌으면(분야 끔) 판을 닫는다
  const picked = tapInfo && pickedSymbol ? tiles.find((t) => t.cell.symbol === pickedSymbol)?.cell ?? null : null;

  const periodInfo = HEATMAP_PERIODS.find((p) => p.id === period)!;
  const marketLabel = market === 'us' ? '미국' : '국내';
  const watchView = view === 'watch';
  const empty = watchView && data !== null && data.cells.length === 0 && data.missingCap.length === 0;
  const best = data?.sectors[0];
  const worst = data && data.sectors.length > 1 ? data.sectors[data.sectors.length - 1] : undefined;
  const bins = BINS[period];
  /** 범례 — 회색 「0」 양옆에 0단계(0~±첫 구간)를 한 칸씩 */
  const legend: { key: string; text: string; cls: string; title: string }[] = [
    ...[...bins].reverse().map((b) => ({ key: `-${b}`, text: `${MINUS}${b}`, cls: colorOf(-b - 0.01, period), title: `−${b}% 이하 구간` })),
    { key: '-0', text: '−0~', cls: colorOf(-0.01, period), title: `0 ~ −${bins[0]}%` },
    { key: '0', text: '0', cls: colorOf(0, period), title: '0.00%(변화 없음)' },
    { key: '+0', text: '+0~', cls: colorOf(0.01, period), title: `0 ~ +${bins[0]}%` },
    ...bins.map((b) => ({ key: `+${b}`, text: `+${b}`, cls: colorOf(b + 0.01, period), title: `+${b}% 이상 구간` })),
  ];

  /** 지도 읽는 법 — 넓으면 지도 아래 줄 오른쪽에 글자로, 좁으면 ⓘ 툴팁. 고정 문구는 섹터 순위 아래에 늘 글자로 있다 */
  const guide = `색은 ${period === '1d' ? (market === 'us' ? '기준 종가 대비 등락(미국 애프터마켓은 오늘 정규장 종가, 그 밖은 전 거래일 정규장 종가)' : '전 거래일 종가(기준가) 대비 등락') : `최근 종가 ÷ ${periodInfo.bars}거래일 전 종가`}입니다.${
    watchView ? (watchSize === 'sqrt' ? ' 크기 = 시가총액의 제곱근(크기 차이 줄인 보기).' : ' 크기 = 시가총액.') : ' 파란 테두리는 관심 종목.'
  } 작은 종목도 이름이 보이도록 칸에 최소 크기를 두었습니다 — 작은 칸은 실제 시가총액 비율보다 조금 큽니다.${period === '1d' ? ` 거래가 열려 있는 동안(${market === 'us' ? '주간거래 · 프리마켓 · 정규장 · 애프터마켓' : 'NXT 프리마켓 · 정규장 · NXT 애프터마켓'}) ${HEATMAP_LIVE_MS / 1000}초마다 새로고침(화면을 보고 있을 때만). ${market === 'us' ? ' 애프터마켓 처음 10분은 오늘 종가가 확정되기 전이라 전일 종가 대비입니다.' : ''} 시간표 밖이라도 방금 체결이 있으면 「장외 거래」 로 이어 받습니다. 거래가 모두 닫히면 「장 마감」 으로 보이고 1분마다 다시 열렸는지만 확인합니다.` : ''}`;

  const tabs = (
    <Tabs
      label="지도 대상"
      size="sm"
      line={false}
      value={view}
      onChange={setView}
      items={[
        { id: 'market', label: '시장 상위' },
        { id: 'watch', label: '내 관심 종목' },
      ]}
    />
  );
  // 폰 · 패드는 입력 칸 줄 높이(손가락 화면 44 — `fieldRow`) · [보기 ▾] 도 같은 높이
  const marketSeg = (
    <Segmented
      label="시장" kind={stack ? 'field' : 'view'}
      value={market}
      onChange={setMarket}
      options={[
        { value: 'us', label: '미국' },
        { value: 'kr', label: '국내' },
      ]}
    />
  );
  const periodSeg = <Segmented label="기간" kind={stack ? 'field' : 'view'} value={period} onChange={setPeriod} options={HEATMAP_PERIODS.map((p) => ({ value: p.id, label: p.label }))} />;
  const viewMenu = (
    <HeatmapViewMenu
      mode={mode}
      top={watchView ? null : top}
      onTopChange={setTop}
      sectors={sectorCounts}
      off={activeOff}
      onOffChange={setOff}
      watchSize={watchView ? watchSize : null}
      onWatchSizeChange={setWatchSize}
    />
  );
  /* 색 범례 — 기간마다 구간이 다르다. 머리줄이 아니라 지도 아래(1280 폭에서 머리줄이 두 줄이 되지 않게) · 폰은 지도 바로 위 한 줄(폭 전체 · 점검 83) */
  const legendEl = (
    <span
      data-heatmap-legend={stack || undefined}
      className={phone ? 'flex w-full shrink-0 items-center gap-0.5 text-caption text-text-muted' : 'flex items-center gap-0.5 text-caption text-text-muted'}
      aria-label={`색 구간: 0% 회색, 0~±${bins[0]}% 옅은 색, ±${bins.join('·')}%`}
    >
      {legend.map((v) => (
        <span
          key={v.key}
          data-tip={v.title}
          style={{ textShadow: TILE_TEXT_SHADOW }}
          className={`flex h-4 ${phone ? 'min-w-0 flex-1' : 'w-8'} items-center justify-center text-text-primary ${v.cls}`}
        >
          {v.text}
        </span>
      ))}
      <span className="ml-0.5">%</span>
    </span>
  );
  /* 지도 아래 한 줄: 범례 · 대상·기준 시각 · (제곱근 안내) · 읽는 법 — 폰 · 패드는 지도 바로 아래(업종 칸 위) · 줄 높이 44(읽는 법 [ⓘ] 누르는 칸이 줄 안) */
  const infoLine = (
    <div className={stack ? 'flex min-h-11 shrink-0 flex-wrap items-center gap-x-3 gap-y-1' : 'mt-1 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1'}>
      {!phone && legendEl}
      {/* 대상·기준 시각 — 머리줄이 아니라 이 줄(1280 폭에서 머리줄이 두 줄이 되지 않게) */}
      {data && (
        <span className="text-caption text-text-muted">
          {/* 거른 것이 없으면 「시총 상위 50종목」 · 「국내 관심 2종목」 한 번만(1280 에서 세션 문구와 읽는 법이 한 줄에 들어가게) */}
          {watchView && tiles.length === data.cells.length
            ? `${marketLabel} 관심 ${data.cells.length}종목 · `
            : !watchView && tiles.length === data.cells.length && data.cells.length === (data.top ?? top)
            ? `시총 상위 ${data.cells.length}종목 · `
            : `${watchView ? `${marketLabel} 관심 종목` : `시총 상위 ${data.top ?? top}`} · ${tiles.length < data.cells.length ? `${tiles.length}/${data.cells.length}` : data.cells.length}종목 · `}
          {period === '1d'
            ? data.marketOpen
              ? data.session && data.session !== 'regular'
                ? `${data.sessionLabel} · ${updatedAgo(tick, data.asOf)} · ${data.basisLabel}`
                : `${updatedAgo(tick, data.asOf)} · ${formatTime(data.asOf)} 기준`
              : `장 마감 · ${formatTime(data.asOf)} 기준`
            : `최근 종가 기준 ${periodInfo.bars}거래일`}
          {loading && ' · 새로고침 중…'}
        </span>
      )}
      {watchView && watchSize === 'sqrt' && (
        <span className="text-caption text-warning">칸 크기는 시가총액의 제곱근에 비례합니다(크기 차이를 줄인 보기)</span>
      )}
      {/* 읽는 법 — 화면 폭과 상관없이 정보 아이콘(문구는 그대로, 키보드 포커스로도 열린다) */}
      <span data-indent="[ⓘ] 누르는 칸 44 가 상자 밖으로 나가지 않게" className="ml-auto flex items-center gap-1 text-caption text-text-muted phone:pr-4">
        읽는 법
        <InfoTip label="지도 읽는 법">{guide}</InfoTip>
      </span>
    </div>
  );
  /** 폰 · 패드: 요약 줄의 「업종 + 등락」 은 한 덩어리로 줄을 바꿈(이름과 숫자가 다른 줄로 떨어지지 않게 · 1280 이상은 지금 그대로) */
  const keepTogether = (node: ReactNode) => (stack ? <span className="whitespace-nowrap">{node}</span> : node);
  /** 칸 정보 줄 — 마우스 올림 상자(1280 이상)와 누름 판(손가락 화면 폰 · 패드)이 같은 글 */
  const cellLines = (cell: HeatmapCell) => (
    <>
      <p className="truncate font-medium text-text-primary">
        {cell.name ?? cell.symbol} <span className="text-text-muted">{cell.symbol}</span>
      </p>
      <p className="text-text-secondary">
        {cell.price != null ? formatPrice(cell.price, cell.currency) : '—'}
        {period !== '1d' && <span className="text-text-muted"> (종가)</span>}{' '}
        <span className={changeColor(cell.changeRate ?? 0)}>
          {periodInfo.label} {cell.changeRate == null ? '— (기간 데이터 없음)' : pct(cell.changeRate)}
        </span>
      </p>
      <p className="text-text-muted">
        {cell.sector} · 시총 {formatCompactMoney(cell.marketCap, cell.currency)}
        {cell.watch && ' · 관심 종목'}
      </p>
    </>
  );

  return (
    <div
      className={phone ? '@container flex h-full flex-col overflow-y-auto pb-3' : stack ? `@container flex h-full flex-col overflow-y-auto ${PANEL_PAD}` : `@container flex h-full flex-col ${PANEL_PAD}`}
      data-heatmap-root={stack || undefined}
    >
      {/* 제목 줄 / 탭 줄을 나눈다 (디자인 규칙 7) */}
      <PageTitle className="shrink-0 pb-2 text-base font-semibold text-text-primary">종목 지도</PageTitle>
      {phone ? (
        // 폰(점검 83 · 89): 한 줄 = 탭(넘치면 가로 밀기 + 끝 흐림 R7) + 오른쪽 [보기 ▾] · 다음 줄 = [시장] [기간] — 모두 44 · 겹침 0
        // ([시장] [기간] [보기] 를 한 줄에 두면 402 에서 본문보다 12px 넓어 [보기] 를 탭 줄 끝으로 — v2.86.0 보고 「다르게 한 것」)
        <header data-heatmap-tools className="mb-2 flex shrink-0 flex-col gap-3">
          <div className="flex items-end gap-3 border-b border-border/60">
            <ScrollRow className="min-w-0 flex-1" innerClassName="flex items-end">
              {tabs}
            </ScrollRow>
            <div className="pb-1.5">{viewMenu}</div>
          </div>
          <div className="flex items-center gap-3">
            {marketSeg}
            {periodSeg}
          </div>
        </header>
      ) : stack ? (
        // 패드(점검 95 · 96): 한 줄 그대로 · 칸 높이 44 · 사이 12
        <header data-heatmap-tools className="mb-2 flex shrink-0 flex-wrap items-end gap-x-3 gap-y-2 border-b border-border/60">
          {tabs}
          <div className="flex flex-wrap items-center gap-3 pb-1.5">
            {marketSeg}
            {periodSeg}
            {viewMenu}
          </div>
        </header>
      ) : (
        <header className="mb-2 flex shrink-0 flex-wrap items-center gap-2 border-b border-border/60">
          {/* 탭 — 시장·기간은 두 탭이 함께 쓴다. 탭은 글자 + 밑줄, 시장·기간은 회색 묶음 버튼 */}
          {tabs}
          {marketSeg}
          {periodSeg}
          {viewMenu}
        </header>
      )}

      {/* 한 줄 요약 — 지난 기간의 결과 */}
      {data && best && (
        <p className="mb-1 shrink-0 text-xs text-text-primary">
          {marketLabel} {watchView ? '관심 종목' : '대형주'} {periodInfo.label}: 강세 1위 {keepTogether(<><b>{best.sector}</b>{' '}
          <span className={changeColor(best.capReturn)}>{pct(best.capReturn)}</span></>)}
          {worst && (
            <>
              , 약세 1위 {keepTogether(<><b>{worst.sector}</b>{' '}
              <span className={changeColor(worst.capReturn)}>{pct(worst.capReturn)}</span></>)}
            </>
          )}{' '}
          {/* 폰 · 패드: 「(시장 평균 …)」 은 한 덩어리로 줄을 바꿈(괄호 안에서 꺾이지 않게) */}
          <span className={stack ? 'whitespace-nowrap text-text-muted' : 'text-text-muted'}>(시장 평균 {pct(data.marketReturn)})</span>
        </p>
      )}

      {error && (
        <LoadError className="mb-2" busy={loading} onRetry={() => void load()}>
          {error}
        </LoadError>
      )}
      {data && data.missingSectors > 0 && (
        // 폰: ⓘ 누르는 칸 44 가 줄 위로 15px 나와, 한 줄 요약이 없는 날(업종 값 없음) 바로 위 [시장] [기간] 단추와 겹쳤다(v2.94.1 점검 5px) — 위 간격 한 단계
        <p data-heatmap-missing className={`${phone ? 'mt-2 ' : ''}mb-1 flex items-center gap-1 text-caption text-text-muted`}>
          섹터 정보 없음 {data.missingSectors}종목 → 「기타」
          <InfoTip>섹터 정보가 없는 종목은 「기타」 로 묶었습니다. 새로 들어온 종목은 하루 한 번 뒤에서 채웁니다.</InfoTip>
        </p>
      )}

      {phone && <div className="mb-1.5 mt-1">{legendEl}</div>}
      <div className={stack ? 'flex shrink-0 flex-col gap-2' : 'flex min-h-0 flex-1 gap-2'}>
        <div
          ref={box}
          data-tiles={tiles.length}
          data-labeled={labeled}
          data-passes={passes}
          data-rated={tiles.filter((t) => t.fit?.rate).length}
          className={
            stack
              ? `relative w-full shrink-0 overflow-hidden rounded-card bg-bg-secondary ${phone ? HEATMAP_PHONE_MAP_H : HEATMAP_PAD_MAP_H}`
              : 'relative min-h-0 min-w-0 flex-1 overflow-hidden rounded-card bg-bg-secondary'
          }
        >
          {empty && (
            <p className="p-4 text-xs text-text-secondary">
              관심 목록에 {marketLabel} 종목이 없습니다. 오른쪽 관심 목록에 추가해 보세요.
            </p>
          )}
          {!data && !error && (
            <p className="p-4 text-xs text-text-muted">
              지도를 그리는 중… {period === '1d' ? '(처음은 전 거래일 종가를 모으느라 조금 걸립니다)' : '(처음은 일봉을 모으느라 조금 걸립니다)'}
            </p>
          )}
          {sectors.map((s) => (
            <div
              key={s.name}
              className={`pointer-events-none absolute border ${
                focusSector === s.name ? 'z-[1] border-accent ring-2 ring-inset ring-accent' : 'border-bg-primary'
              }`}
              style={{ left: s.rect.x, top: s.rect.y, width: s.rect.w, height: s.rect.h }}
            >
              {s.rect.w > 40 && (
                <span
                  data-tip-clip={s.name}
                  data-sector-name={stack ? s.name : undefined}
                  style={{ paddingTop: HEATMAP_SECTOR_PAD_Y, paddingBottom: HEATMAP_SECTOR_PAD_Y }}
                  // 폰 · 패드(점검 87): 칸 폭이 되면 다 보이고, 모자라면 말줄임 + 누르면 전체(이름 글만 누름을 받는다 — 분야 틀은 칸 누름을 막지 않게 그대로)
                  className={`block truncate px-1 text-caption font-medium leading-4 ${
                    focusSector === s.name ? 'text-accent' : 'text-text-secondary'
                  }${stack ? ' pointer-events-auto' : ''}`}
                >
                  {s.name}
                </span>
              )}
            </div>
          ))}
          {tiles.map(({ rect, cell, fit }) => {
            const dimmed = focusSector !== null && focusSector !== cell.sector;
            return (
              <button
                key={cell.symbol}
                type="button"
                data-heatmap-tile={stack || undefined}
                data-tile-label={stack ? tileLabel(cell) : undefined}
                aria-pressed={tapInfo ? picked?.symbol === cell.symbol : undefined}
                onClick={() => (tapInfo ? setPickedSymbol(cell.symbol) : onSelectSymbol(cell.symbol))}
                onMouseMove={
                  tapInfo
                    ? undefined
                    : (e) => {
                        const r = box.current!.getBoundingClientRect();
                        setHover({ cell, x: e.clientX - r.left, y: e.clientY - r.top });
                      }
                }
                onMouseLeave={tapInfo ? undefined : () => setHover(null)}
                className={`absolute flex flex-col items-center justify-center overflow-hidden border border-bg-primary/70 text-center transition-[filter,opacity] hover:brightness-125 ${colorOf(cell.changeRate, period)} ${
                  cell.watch && !watchView ? 'ring-1 ring-inset ring-accent/70' : ''
                } ${dimmed ? 'opacity-25' : ''}${stack ? ' keep-all' : ''}${picked?.symbol === cell.symbol ? ' z-[2] ring-2 ring-inset ring-text-primary' : ''}`}
                // design-lint-ignore: 종목 지도 칸 — 자리 · 크기는 칸 배치 계산(squarified)이 정한다(단추 종류 높이 아님)
                style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h, textShadow: TILE_TEXT_SHADOW }}
                aria-label={`${cell.name ?? cell.symbol} ${pct(cell.changeRate)}`}
              >
                {fit?.lines.map((line, i) => (
                  <span
                    key={i}
                    data-tile-line={stack || undefined}
                    className="max-w-full whitespace-nowrap px-0.5 font-semibold leading-[1.2] text-text-primary"
                    style={{ fontSize: fit.size }}
                  >
                    {line}
                  </span>
                ))}
                {fit?.rate && <span className="text-caption leading-[1.2] tabular-nums text-text-primary">{pct(cell.changeRate)}</span>}
              </button>
            );
          })}
          {hover && (
            <div
              className="pointer-events-none absolute z-10 w-52 rounded-lg bg-bg-elevated px-2.5 py-2 text-caption shadow-lg"
              style={{
                left: Math.min(hover.x + 12, Math.max(0, size.w - 212)),
                top: Math.min(hover.y + 12, Math.max(0, size.h - 90)),
              }}
            >
              {cellLines(hover.cell)}
              <p className="text-text-muted">누르면 차트로</p>
            </div>
          )}
          {/* 손가락 화면(폰 · 패드) — 누른 칸의 이름 · 값 판(지도 아래쪽) · [차트 보기] · [닫기] 는 누르는 칸 44 */}
          {picked && (
            <div
              data-heatmap-pick
              role="group"
              aria-label={`${picked.name ?? picked.symbol} 정보`}
              className="absolute inset-x-2 bottom-2 z-10 flex items-center gap-3 rounded-lg bg-bg-elevated py-2 pl-3 pr-2 text-caption shadow-lg"
            >
              <div className="min-w-0 flex-1">{cellLines(picked)}</div>
              <Button onClick={() => onSelectSymbol(picked.symbol)}>차트 보기</Button>
              <IconButton icon={X} label="닫기" onClick={() => setPickedSymbol(null)} />
            </div>
          )}
        </div>

        {stack && infoLine}

        {/* 섹터 강세 순위 — 설명용 */}
        <aside className={stack ? 'flex w-full shrink-0 flex-col rounded-card bg-bg-secondary' : 'flex w-72 shrink-0 flex-col overflow-hidden rounded-card bg-bg-secondary'}>
          <div className={stack ? 'flex min-h-11 shrink-0 items-center gap-1.5 px-3 pb-2 pt-3' : 'flex shrink-0 items-center gap-1.5 px-3 pb-2 pt-3'}>
            <p className="text-xs font-semibold text-text-primary">
              섹터 강세 순위 · {periodInfo.label}
              {watchView && <span className="ml-1.5 font-normal text-text-secondary">관심 종목 기준</span>}
            </p>
            {/* 읽는 법은 정보 아이콘으로 (디자인 규칙 6) */}
            <InfoTip>
              시총 가중(현재 시총) 수익률 높은 순입니다. 줄을 누르면 지도에서 그 섹터를 강조합니다.
              {activeOff.size > 0 && ' 흐린 줄은 지도에서 끈 분야입니다.'}
            </InfoTip>
          </div>
          <div className={stack ? '' : 'min-h-0 flex-1 overflow-y-auto'}>
            {data ? (
              <SectorRanking sectors={data.sectors} selected={focusSector} onSelect={selectSector} dimmed={activeOff} />
            ) : (
              <p className="p-3 text-caption text-text-muted">불러오는 중…</p>
            )}
          </div>
          {/* ⚠️ 고정 문구 — 지우지 않는다(docs/rules/architecture.md 「종목 지도」) — 지도 아래를 한 줄로 두려고 이 자리에 둔다 */}
          <p className="shrink-0 border-t border-border/50 px-3 py-2 text-caption text-text-secondary">
            지난 기간의 결과입니다. 앞으로도 강할 것이라는 뜻이 아닙니다.
          </p>
          {data && data.excluded > 0 && (
            <p className="shrink-0 px-3 pb-2 text-caption text-text-muted">
              {periodInfo.label} 전 종가가 없어 제외한 종목 {data.excluded}개 (상장 직후·거래 정지 등)
            </p>
          )}
        </aside>
      </div>
      {!stack && infoLine}
      {watchView && data && data.missingCap.length > 0 && (
        <p className="mt-1 shrink-0 text-caption text-text-muted">
          크기 정보가 없어 빠진 종목 {data.missingCap.length}개: {data.missingCap.map((m) => m.name ?? m.symbol).join(', ')} (하루 한 번
          뒤에서 채웁니다)
        </p>
      )}
    </div>
  );
}
