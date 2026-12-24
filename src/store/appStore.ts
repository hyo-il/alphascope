import { create } from 'zustand';
import type { Timeframe } from '../types/toss';
import { MAX_COMPARE_SYMBOLS } from '../types/compare';
import { guardLeave } from './leaveGuard';
import { readLayoutMode } from '../hooks/useLayoutMode';
import { readLastTab, writeLastTab } from '../hooks/useLastTab';
import { groupOf, NAV_GROUPS, normalizeTab, pageTabIds, type HomePageId, type NavGroupId, type NavPageId } from '../types/nav';

/** 관심 목록 클릭 한 번의 결과 — 호출부가 안내 문구를 고른다 */
type CompareToggleResult = 'added' | 'removed' | 'full';

const COMPARE_LAYOUT_KEY = 'alphascope.compareLayout';
/**
 * 기업 비교 칸 수 처음 값 — 이 기기에 기억된 값이 있으면 그것 · 없으면 폰 · 패드 2칸(v2.82.0 · 사용자 결정 2026-11-27) · 1280 이상 4칸(지금 그대로).
 */
function readCompareLayout(): 2 | 4 {
  // ⚠️ 스토어가 만들어질 때는 화면 모양 CSS 가 아직 없을 수 있다 — 화면을 열 때(`settleCompareLayout`) 다시 읽는다
  const fallback = readLayoutMode() === 'desk' ? 4 : 2;
  try {
    const saved = localStorage.getItem(COMPARE_LAYOUT_KEY);
    return saved === '2' ? 2 : saved === '4' ? 4 : fallback;
  } catch {
    return fallback;
  }
}

/** 비교 화면은 항상 2×2 = 4칸이다 */
const COMPARE_SLOT_COUNT = MAX_COMPARE_SYMBOLS;

const emptySlots = (): (string | null)[] => Array(COMPARE_SLOT_COUNT).fill(null);

/** 지금 보고 있는 화면 (대메뉴 → 소메뉴) */
export interface NavState {
  group: NavGroupId;
  page: NavPageId;
  /**
   * 화면 안 탭. 값은 `types/nav.ts` 의 `PAGE_TABS` 의 `id` 이고
   * 탭이 있는 화면은 **언제나 값이 있다**(`setPage` 가 첫 탭으로 채운다). 탭 상태의 출처는 여기 한 곳 —
   * 화면은 이 값을 읽고 `setPage(page, tab)` 으로 바꾼다(화면마다 useState 로 두면 주소와 어긋난다).
   */
  sub?: NavSub | null;
  /**
   * 대메뉴 클릭으로 그 첫 화면에 온 것인지 — 주소 기록용.
   * 대메뉴를 누르면 첫 소메뉴로 가는데, 곧이어 같은 대메뉴의 다른 소메뉴를 누르면 그 첫 화면은 지나가는 자리라
   * 브라우저 기록에서 **덮어쓴다**(뒤로 가기가 한 번 더 걸리지 않게) — `hooks/useHashRoute.ts`.
   */
  viaGroup?: boolean;
  /** 주소 기록을 쌓지 않는 이동 — 처음 열기 · 모르는 주소에서 홈으로 갈 때(`goHome({ replace: true })`, `hooks/useHashRoute.ts`) */
  replace?: boolean;
}

export type NavSub = string;

interface AppState {
  /** 선택된 종목. null 이면 아직 고르지 않은 상태(종목 탐색 화면) */
  symbol: string | null;
  timeframe: Timeframe;
  /** 서버가 모의 데이터를 반환 중인지 (토스 API 키 미설정) */
  isMock: boolean;
  /**
   * 기업 비교 화면의 **4칸 슬롯**. 빈 칸은 null 이다.
   *
   * 길이를 4로 고정하는 이유: 화면이 항상 2×2 이고, 사용자가 "② 번 칸에 이 종목" 처럼
   * 자리를 직접 고르기 때문이다. 종목 목록만 들고 있으면 빈 칸의 위치를 표현할 수 없다.
   *
   * 컴포넌트 state 가 아니라 여기 있는 이유: 관심 목록 패널(`WatchPanel`)은 App 이
   * 비교 화면 **바깥**에 그리는데, 거기서 클릭·드래그로 비교 대상을 넣고 빼기 때문이다.
   * 비교 화면을 나가면 비운다 (`CompareView` 언마운트).
   */
  compareSlots: (string | null)[];
  /**
   * 기업 비교 보기 — 2개(①② 한 줄) / 4개(2×2). 이 기기에 기억(`alphascope.compareLayout`).
   * 2개 보기에서는 담기도 ①② 안에서만 — ③④ 에 담으면 보이지 않는 칸에 들어간다.
   */
  compareLayout: 2 | 4;
  setCompareLayout: (layout: 2 | 4) => void;
  /** 기업 비교 화면을 열 때 — 기억된 값이 없으면 지금 화면 모양으로 처음 값을 다시 정한다(저장하지 않음) */
  settleCompareLayout: () => void;
  /**
   * 화면 위치. 대메뉴를 함께 들고 있는 이유는 **소메뉴 없이 대메뉴만 펼친 상태**가
   * 있기 때문이다 — 다른 대메뉴를 눌러 목록만 열어 보는 동안에도 보던 화면은 그대로다.
   */
  nav: NavState;
  /** 소메뉴 이동 — 속한 대메뉴도 함께 펼친다. `sub` 는 화면 안 하위 위치(없으면 지운다) */
  setPage: (page: NavPageId, sub?: NavSub | null) => void;
  /** 대메뉴 클릭 — 목록을 펼치고 그 대메뉴의 첫 소메뉴로 간다(모든 대메뉴 같음). 「홈」 은 `goHome` */
  setGroup: (group: NavGroupId) => void;
  /** 설정에서 고른 홈 화면(`GET /api/settings/home-page`). null = 서버에서 받는 중 */
  homePage: HomePageId | null;
  /**
   * 홈으로 가려 했는데 설정을 받는 중 — 받으면 그 화면으로 간다(그동안 App 이 로딩 표시를 덮는다).
   * 그 사이 다른 화면으로 옮기면(`setPage` · `setGroup`) 지운다.
   */
  homePending: { replace: boolean } | null;
  /** 받았거나 저장한 홈 화면을 넣는다 — 기다리던 홈 이동이 있으면 이어서 간다 */
  setHomePage: (page: HomePageId) => void;
  /**
   * 홈으로 — **홈 메뉴 · 로고 · 처음 열기(주소 없음 · 모르는 주소) 세 길이 이 함수 하나**를 부른다.
   * 고른 화면의 주소 · 메뉴 강조로 간다. ⚠️ 보던 종목은 지우지 않는다(차트 언마운트 금지 원칙).
   */
  goHome: (opts?: { replace?: boolean }) => void;
  /**
   * 차트 아래 「AI 분석」 탭을 열어 달라는 요청 번호 — 「AI 분석」 화면을 없애면서 옛 주소 `#/analysis` 가
   * 차트로 가며 그 탭을 연다. `ChartBottomTabs` 가 번호가 바뀌는 것을 보고 탭을 바꾼다(탭 상태는 그 컴포넌트 안에 있다).
   */
  chartAiRequest: number;
  /** 차트 화면으로 가서 아래 「AI 분석」 탭을 연다 */
  openChartAi: () => void;
  setSymbol: (symbol: string | null) => void;
  /** 종목 선택을 해제하고 탐색 화면으로 돌아간다 */
  clearSymbol: () => void;
  setTimeframe: (timeframe: Timeframe) => void;
  setMock: (isMock: boolean) => void;
  /** 관심 목록 클릭 = 담기/빼기 토글. 가득 찼으면 'full' 을 돌려준다 */
  toggleCompareSymbol: (symbol: string) => CompareToggleResult;
  /** 빈 슬롯 중 **번호가 작은 곳**에 담는다 */
  addCompareSymbol: (symbol: string) => CompareToggleResult;
  /** 슬롯을 지정해 담는다 (드래그 드롭·슬롯 안 검색). 차 있으면 교체한다 */
  setCompareSlot: (index: number, symbol: string) => void;
  removeCompareSlot: (index: number) => void;
  clearCompareSymbols: () => void;
}

/** 화면 안 탭(`PAGE_TABS`) 중 그 화면에서 마지막에 본 탭 — 탭이 없거나 기록이 없으면 null(첫 탭) */
const lastTabOf = (page: NavPageId) => readLastTab(`page.${page}`, pageTabIds(page));

const normalize = (symbol: string) => symbol.trim().toUpperCase();

/**
 * 화면 바꾸기는 모두 여기를 거친다 — 화면(또는 화면 안 탭)이 실제로 바뀔 때만 「저장하지 않고 나갈 때 묻기」(`leaveGuard` 한 곳 · 공통 3-3).
 * 같은 화면 · 같은 탭이면 묻지 않고 그대로 넣는다(메뉴 다시 누름 · 주소 정리).
 */
function leave(now: Pick<NavState, 'page' | 'sub'>, next: Pick<NavState, 'page' | 'sub'>, go: () => void): void {
  if (now.page === next.page && (now.sub ?? null) === (next.sub ?? null)) return go();
  guardLeave(go);
}

export const useAppStore = create<AppState>((set, get) => ({
  symbol: null,
  timeframe: '1d',
  isMock: false,
  compareSlots: emptySlots(),
  compareLayout: readCompareLayout(),
  settleCompareLayout: () => set({ compareLayout: readCompareLayout() }),
  setCompareLayout: (compareLayout) => {
    try {
      localStorage.setItem(COMPARE_LAYOUT_KEY, String(compareLayout));
    } catch {
      /* 기억하지 못해도 이번 화면에서는 동작한다 */
    }
    set({ compareLayout });
  },
  nav: { group: groupOf('home'), page: 'home', sub: null },
  setPage: (page, sub) => {
    // 탭을 말하지 않고 같은 화면을 다시 부르면(사이드 메뉴 재클릭) 보던 탭을 지킨다 
    // 다른 화면에서 오면 그 화면에서 마지막에 본 탭(공통 13절 · 이 기기 — 주소에 탭이 있으면 주소가 먼저)
    const keep = sub === undefined ? (get().nav.page === page ? get().nav.sub : lastTabOf(page)) : sub;
    const next = { group: groupOf(page), page, sub: normalizeTab(page, keep) };
    leave(get().nav, next, () => {
      set({ nav: next, homePending: null });
      if (next.sub) writeLastTab(`page.${page}`, next.sub);
    });
  },
  setGroup: (group) => {
    const item = NAV_GROUPS.find((g) => g.id === group);
    if (item?.home) return get().goHome();
    // 모든 대메뉴는 늘 첫 소메뉴로 간다(사용자 결정 2026-10-29)
    const landing = item?.pages[0]?.id;
    if (!landing) return;
    const next = { group, page: landing, sub: normalizeTab(landing, lastTabOf(landing)), viaGroup: true };
    leave(get().nav, next, () => set({ nav: next, homePending: null }));
  },
  homePage: null,
  homePending: null,
  setHomePage: (homePage) => {
    const pending = get().homePending;
    set({ homePage });
    if (pending) get().goHome(pending);
  },
  goHome: (opts) => {
    const replace = opts?.replace ?? false;
    const page = get().homePage;
    if (!page) return set({ homePending: { replace } });
    const keep = get().nav.page === page ? get().nav.sub : null;
    const next = { group: groupOf(page), page, sub: normalizeTab(page, keep), ...(replace ? { replace: true } : {}) };
    leave(get().nav, next, () => set({ nav: next, homePending: null }));
  },
  chartAiRequest: 0,
  openChartAi: () => {
    const next = { group: groupOf('chart'), page: 'chart' as const, sub: normalizeTab('chart', get().nav.page === 'chart' ? get().nav.sub : null) };
    leave(get().nav, next, () => {
      get().setPage('chart');
      set({ chartAiRequest: get().chartAiRequest + 1 });
    });
  },
  setSymbol: (symbol) => set({ symbol: symbol ? normalize(symbol) : null }),
  clearSymbol: () => set({ symbol: null }),
  setTimeframe: (timeframe) => set({ timeframe }),
  setMock: (isMock) => set({ isMock }),

  addCompareSymbol: (raw) => {
    const symbol = normalize(raw);
    if (!symbol) return 'full';
    const slots = get().compareSlots;
    if (slots.includes(symbol)) return 'added';

    const empty = slots.indexOf(null);
    // 2개 보기에서는 ①② 안에서만 — 보이지 않는 ③④ 에 담지 않는다
    if (empty === -1 || empty >= get().compareLayout) return 'full';

    const next = [...slots];
    next[empty] = symbol;
    set({ compareSlots: next });
    return 'added';
  },

  toggleCompareSymbol: (raw) => {
    const symbol = normalize(raw);
    if (!symbol) return 'full';
    const slots = get().compareSlots;
    const at = slots.indexOf(symbol);

    const visible = get().compareLayout;
    // 2개 보기에서 숨긴 ③④ 의 종목을 누르면 → ①② 의 빈 칸으로 **옮긴다**. 빈 칸이 없으면 바꾸지 않고 'full'
    // (토글이면 보이지 않는 칸에서 조용히 빠진다 — 화면에는 아무 변화가 없다)
    if (at >= visible) {
      const empty = slots.slice(0, visible).indexOf(null);
      if (empty === -1) return 'full';
      const next = [...slots];
      next[at] = null;
      next[empty] = symbol;
      set({ compareSlots: next });
      return 'added';
    }
    if (at !== -1) {
      const next = [...slots];
      next[at] = null;
      set({ compareSlots: next });
      return 'removed';
    }
    return get().addCompareSymbol(symbol);
  },

  setCompareSlot: (index, raw) => {
    const symbol = normalize(raw);
    if (!symbol) return;
    const next = [...get().compareSlots];
    // 같은 종목이 두 칸에 들어가지 않게, 원래 있던 칸은 비운다.
    const previous = next.indexOf(symbol);
    if (previous !== -1) next[previous] = null;
    next[index] = symbol;
    set({ compareSlots: next });
  },

  removeCompareSlot: (index) =>
    set((state) => {
      const next = [...state.compareSlots];
      next[index] = null;
      return { compareSlots: next };
    }),

  clearCompareSymbols: () => set({ compareSlots: emptySlots() }),
}));
