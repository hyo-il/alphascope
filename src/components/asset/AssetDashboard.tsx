import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { LoaderCircle, Lock, PiggyBank, RefreshCw, Settings } from 'lucide-react';
import { Button, Checkbox, ICON_SM, IconButton, InfoTip, PageHeader, Panel, ScrollTopShade, Segmented, SectionTitle } from '../ui';
import { LIST_TABLE_ROW, PANEL_PAD, PHONE_DONUT_PX, PHONE_SUMMARY_VALUE, TABLE_HEAD_ROW, TABLE_NAME_COL, TABLE_NUM_COL, TABLE_NUM_GAP } from '../ui/tokens';
import { useLayoutMode, useTouchScreen } from '../../hooks/useLayoutMode';
import { Skeleton, SkeletonTable } from '../common/SkeletonLoader';
import LoadingOverlay from '../common/LoadingOverlay';
import { usePolling } from '../../hooks/usePolling';
import { useAssetIdleLock } from '../../hooks/useAssetIdleLock';
import { changeColor, formatNumber, formatPrice, formatSigned, formatSignedMoney } from '../../utils/formatters';
import { formatDate, formatDateTime, formatTime } from '../../utils/dateFormat';
import type { AssetCashManualRequest, AssetCashManualResult, AssetCashTradeExtra, AssetCashTradeOutcome, AssetDailyChange, AssetHistoryPoint, AssetHistoryRange, AssetHistoryResponse, AssetHolding, AssetSection, AssetSettings, AssetSheetData, AssetSheetFailure, AssetSummary, AssetTargetRatio, AssetNewHoldingPlan, AssetNewHoldingRequest, AssetNewHoldingResult, AssetNewHoldingTarget, AssetTradeRequest, AssetTradeSide, PurchaseActionResult } from '../../types/asset';
import { RATIO_TAB_NOTICE } from '../../types/asset';
import { modal } from '../../store/uiStore';
import AssetDonut from './AssetDonut';
import { groupDot } from './assetColors';
import AssetHistoryChart from './AssetHistoryChart';
import AssetDailyTable, { type NoteSave } from './AssetDailyTable';
import AssetSheetValues from './AssetSheetValues';
import AssetSettingsDialog from './AssetSettingsDialog';
import AssetClassDialog from './AssetClassDialog';
import AssetTradeDialog, { type AssetTradeInitial } from './AssetTradeDialog';
import AssetAverageCalculator from './AssetAverageCalculator';
import AssetNewBuyDialog from './AssetNewBuyDialog';
import AssetTradeHistoryDialog from './AssetTradeHistoryDialog';
import { codeOfTickerRow, type ClassSendResult, type ClassValue } from '../../utils/assetClassPlan';
import AssetRebalanceView from './AssetRebalanceView';
import { MonthlyBuySection, PurchaseDayDialog, dayText, pressKey, sheetDateText, type PurchasePress } from './AssetMonthlyBuy';
import type { PlanBuy } from './AssetMonthlyPlan';
import { PLAN_BUY_TIP, planBuyInitial, planBuyTarget } from './assetPlanBuy';
import ScrollTable from '../ui/ScrollTable';

/**
 * 계좌 > 자산 관리 — 풀린 화면(v2.62.0 · 자산 관리 3단계 · v2.62.2 탭 · v2.63.0 비율 조정).
 * 머리: 제목 줄 오른쪽 「연금 포함」(이 기기에 기억) · 읽은 시각 · 「설정」 · 「다시 읽기」 · 「잠그기」 — 세 탭 공통.
 *    「설정」 = 「자산 관리 설정」 창 하나(왼쪽 메뉴 — 목표 비율(+ 비율 조정 범위) · 코어 · 위성 · 연금 · 자산 분류 색 · 시트 가격 · 현금 자동 반영(v2.71.0) · 잠금 — `AssetSettingsDialog` · v2.65.2)
 * 제목 아래 탭 「총 자산 | 자산 현황 | 비율 조정」 — 처음 = 총 자산 · 마지막 탭을 이 기기에 기억(`alphascope.asset.tab` · 읽기 실패 · 모르는 값이면 총 자산).
 * 주소에는 넣지 않는다(소메뉴 안 탭).
 * - 비율 조정: 보기만(`AssetRebalanceView` — summary 의 `rebalance` 그대로) · [목표 비율 바꾸기] = 설정 창을 목표 비율 칸으로 연다.
 *   그 아래 「이번 달 구매」(v2.64.0 — `MonthlyBuySection` · summary 의 `monthlyBuy` 그대로).
 * - 구매일 팝업(v2.64.0): 이 화면이 열릴 때마다(잠금을 푼 뒤 자산 관리에 들어올 때) 처음 받은 summary 에서 이번 차례가 미완료면 한 번 뜬다
 *   (10초 갱신으로 다시 뜨지 않음 · [나중에] = 닫기 → 다음에 들어올 때 다시). [구매 완료] → 확인 창 → 서버(시트 계좌 이름 날짜 · 기록) →
 *   성공하면 팝업 닫힘 + 다시 받아 구역이 「완료 ○」 · 실패하면 이유 한 줄(팝업 · 구역 그대로).
 * - 총 자산: 숫자 카드 셋(총 자산 · 어제보다 · 평가 손익) · 총 자산 선 차트(하루 기록 · 1개월 · 3개월 · 1년 · 전체) ·
 *   구성 원형 차트 / 분류별 표(주식 아래 코어 · 위성 · 미지정은 흐리게) — 분류 색은 설정의 「자산 분류 색」
 * - 자산 현황: 요약 + 계좌 카드(자산 분류 고르기 — 시트에 바로 씀). 이 탭을 처음 열 때 시트를 읽는다.
 * 받기: 처음 = 스켈레톤 · 다시 읽기(쓰기 뒤 포함) = 내용 칸을 막는 로딩(`LoadingOverlay` — 0.3초 뒤 표시 · 10초 넘으면 [취소]) · 연금 포함 바꾸기 = 내용을 두고 작은 스피너 · 10초 가격 갱신(`usePolling` — 숨은 탭에서 쉼)은 표시 없음.
 * 잠금 시간(v2.65.4): 이 화면(창 포함)의 클릭 · 키 · 스크롤 · 터치를 `useAssetIdleLock` 에 알린다(touch 1분에 한 번 이하 · 화면 타이머 → `onIdle`).
 *   시간은 설정(`summary.settings.lockMinutes` — 받기 전에는 잠금 상태가 준 값).
 * 매수 · 매도 입력(v2.66.0): 자산 현황 계좌별 줄의 [매수] [매도] → `AssetTradeDialog` · 성공하면 닫고 다시 읽기 · [매수 · 매도 기록] → `AssetTradeHistoryDialog`.
 * 평단 계산기(v2.68.0): 같은 줄의 계산기 아이콘(v2.68.2) → `AssetAverageCalculator`(계산만 — 서버 요청 없음 · 지금 가격은 summary 의 `prices`).
 * ⚠️ 자산 값은 콘솔 · 로컬 저장소에 남기지 않는다(로컬 저장소에는 「연금 포함」 켬/끔만).
 * 폰(v2.83.0 · 테마 9-2 「계좌-자산관리 · 자산-총자산」): 머리 = 본문 맨 위 한 줄(왼쪽 읽은 시각 · 오른쪽 아이콘 단추 [연금 포함(누름 상태 —
 * 체크박스와 같은 값 · 같은 기억)] [다시 읽기] [잠그기] [설정]) · 숫자 카드 한 줄에 하나씩(값 18 · 변화 등락 색 · 잘리지 않음) ·
 * 원형 차트 160 위 가운데 · 분류별 표는 그 아래 폭 전체(분류 · 비율 · 금액). 패드 · 1280 이상은 지금 모양 그대로.
 */

const PENSION_KEY = 'alphascope.asset.includePension';
const TAB_KEY = 'alphascope.asset.tab';
type AssetTab = 'total' | 'status' | 'rebalance';
const TABS: { id: AssetTab; label: string }[] = [
  { id: 'total', label: '총 자산' },
  { id: 'status', label: '자산 현황' },
  { id: 'rebalance', label: '비율 조정' },
];

/** 마지막에 본 탭 — 읽지 못하거나 모르는 값이면 총 자산 */
function readTab(): AssetTab {
  try {
    const v = localStorage.getItem(TAB_KEY);
    return v === 'status' || v === 'rebalance' ? v : 'total';
  } catch {
    return 'total';
  }
}
function saveTab(tab: AssetTab) {
  try {
    localStorage.setItem(TAB_KEY, tab);
  } catch {
    /* 기억하지 못해도 화면은 그대로 */
  }
}
const POLL_MS = 10_000;

function readPension(): boolean {
  try {
    return localStorage.getItem(PENSION_KEY) === '1';
  } catch {
    return false;
  }
}
function savePension(on: boolean) {
  try {
    localStorage.setItem(PENSION_KEY, on ? '1' : '0');
  } catch {
    /* 기억하지 못해도 화면은 그대로 */
  }
}

type Fail = { error: string; locked?: boolean };
type SummaryResult = { ok: true; summary: AssetSummary } | { ok: false; fail: Fail };

/** 응답 → 결과(잠김 · 실패 · 성공) */
function toResult(payload: Record<string, unknown>): SummaryResult {
  if (typeof payload.pollError === 'string') return { ok: false, fail: { error: '서버에 연결하지 못했습니다.' } };
  if (payload.code === 'asset-locked') return { ok: false, fail: { error: '자산 관리가 잠겨 있습니다.', locked: true } };
  if (typeof payload.error === 'string') return { ok: false, fail: { error: payload.error } };
  return { ok: true, summary: payload as unknown as AssetSummary };
}

async function readJson(res: Response): Promise<Record<string, unknown>> {
  return (await res.json().catch(() => ({ error: `요청 실패 (${res.status})` }))) as Record<string, unknown>;
}

/** 실패 한 줄 + [다시 시도] — 빈 화면으로 바꾸지 않는다 */
export function ErrorLine({ message, onRetry, busy = false }: { message: string; onRetry?: () => void; busy?: boolean }) {
  return (
    <p data-tone="error" role="alert" className="flex items-center gap-3 rounded-lg bg-danger/10 px-3 py-1.5 text-xs text-danger">
      <span className="min-w-0 keep-all">{message}</span>
      {onRetry && (
        <Button size="sm" busy={busy} onClick={onRetry} className="ml-auto">
          다시 시도
        </Button>
      )}
    </p>
  );
}

const ratioText = (r: number | null | undefined, digits = 1) => (r == null ? '—' : formatNumber(r * 100, digits, '%'));

export default function AssetDashboard({
  onLock,
  onLocked,
  onIdle,
  lockMinutes,
  remainingMs,
}: {
  onLock: () => void;
  onLocked: () => void;
  /** 잠금 시간이 지남(화면 타이머 · 그 시간 분) — 서버 응답을 기다리지 않고 잠금 화면 */
  onIdle: (minutes: number) => void;
  /** 잠금 상태가 준 잠금 시간 · 남은 ms(서버 시각 기준) */
  lockMinutes: number;
  remainingMs: number | null;
}) {
  const [pension, setPension] = useState(readPension);
  const url = `/api/asset/summary?pension=${pension ? 1 : 0}`;
  const polled = usePolling<SummaryResult>(url, toResult, POLL_MS);
  /** 마지막으로 그린 결과(연금 포함을 바꿔 다시 받는 동안에도 내용을 둔다) */
  const [latest, setLatest] = useState<{ pension: boolean; result: SummaryResult } | null>(null);
  const [reloading, setReloading] = useState(false);
  const [tab, setTab] = useState<AssetTab>(readTab);
  const open = tab === 'status';
  /** 시트 응답(`/api/asset/sheet`)을 받을까 — 자산 현황 탭 · 비율 조정 탭에 [매수 입력] 이 있는 이은 살 종목 줄이 있을 때(보유 줄을 찾는다 · v2.80.0) */
  const latestSummary = latest && latest.result.ok ? latest.result.summary : null;
  const planNeedsSheet = latestSummary != null && latestSummary.monthlyBuy.accounts.some((a) => a.buysMonthly && (a.plan?.rows ?? []).some((r) => r.symbol != null));
  const wantSheet = open || (tab === 'rebalance' && planNeedsSheet);
  /** 설정 창 — null 이면 닫힘 · 'targetRatio' 면 목표 비율 칸으로 연다 */
  /** 설정 창 — 위 단추 · 「목표 비율 바꾸기」 · 「종목을 이어 주세요」(그 계좌 잇기 표 · v2.79.0) */
  const [settingsOpen, setSettingsOpen] = useState<null | 'top' | 'targetRatio' | { purchase: string }>(null);
  const [sheet, setSheet] = useState<{ data: AssetSheetData } | { error: string } | null>(null);
  /** 「자산 분류 정하기」 창(v2.65.3) — 자산 현황 버튼 · 총 자산 「미지정」 줄 링크 */
  const [classOpen, setClassOpen] = useState(false);
  /** 매수 · 매도 입력 창(v2.66.0) */
  const [trade, setTrade] = useState<{ section: AssetSection; holding: AssetHolding; side: AssetTradeSide; initial?: AssetTradeInitial } | null>(null);
  /** 매수 · 매도 창 열기 — **여는 곳 한 곳**(v2.80.0 · 자산 현황 [매수] [매도] · 이번 달 구매 살 종목 [매수 입력]) */
  const openTrade = (section: AssetSection, holding: AssetHolding, side: AssetTradeSide, initial?: AssetTradeInitial) => setTrade({ section, holding, side, ...(initial ? { initial } : {}) });
  const [newBuyOpen, setNewBuyOpen] = useState(false);
  /** 새 종목을 줄로 넣은 뒤 버튼 줄 아래에 남기는 안내(다음에 새 종목 창을 열면 지운다) */
  const [newBuyNotes, setNewBuyNotes] = useState<string[]>([]);
  const [tradeHistoryOpen, setTradeHistoryOpen] = useState(false);
  /** 평단 계산기(v2.68.0 — 계산만) — 연 줄 */
  const [calc, setCalc] = useState<{ section: AssetSection; holding: AssetHolding; opened: number } | null>(null);
  /** 구매일 팝업 — 이 화면이 열린 뒤 처음 받은 summary 로 한 번만 정한다 */
  const [purchasePopup, setPurchasePopup] = useState(false);
  const popupDecided = useRef(false);
  /** 이번 달 구매 실패 이유(팝업 · 구역에 한 줄) · 저장 중인 단추 · 계좌마다 안내 한 줄(「시트 날짜는 이미 ○ — 그대로 둠」) */
  const [purchaseError, setPurchaseError] = useState<string | null>(null);
  const [purchaseBusy, setPurchaseBusy] = useState<string | null>(null);
  const [purchaseNotes, setPurchaseNotes] = useState<Record<string, string>>({});
  /** 팝업 「계좌별 살 종목 보기」(v2.79.0) — 비율 조정 탭으로 바꾼 뒤 「이번 달 구매」 구역으로 */
  const [scrollToPlans, setScrollToPlans] = useState(false);

  useEffect(() => {
    if (!polled) return;
    // 10초 갱신 실패(네트워크 등)는 그린 값을 지우지 않는다(표시 없음 — 다음 갱신에 다시) · 잠김 · 처음 · 연금 바꿈은 그대로 담는다
    setLatest((prev) => (polled.ok || polled.fail.locked || !prev || !prev.result.ok || prev.pension !== pension ? { pension, result: polled } : prev));
    // pension 은 url 과 함께 바뀐다 — polled 가 새로 올 때만 담는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [polled]);

  useEffect(() => {
    if (latest && !latest.result.ok && latest.result.fail.locked) onLocked();
  }, [latest, onLocked]);

  useEffect(() => {
    if (popupDecided.current || !latest?.result.ok) return;
    popupDecided.current = true;
    if (latest.result.summary.monthlyBuy.needsPopup) setPurchasePopup(true);
  }, [latest]);

  const loadSheet = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await fetch('/api/asset/sheet', { signal });
      const body = await readJson(res);
      if (signal?.aborted) return;
      if (body.code === 'asset-locked') return onLocked();
      setSheet(res.ok ? { data: body as unknown as AssetSheetData } : { error: (body as unknown as AssetSheetFailure).error ?? '시트를 읽지 못했습니다.' });
    } catch {
      if (signal?.aborted) return;
      setSheet({ error: '서버에 연결하지 못했습니다.' });
    }
  }, [onLocked]);

  /**
   * 「다시 읽기」 · 쓰기 뒤 — 전체 다시 읽기라 내용 칸을 막는다(공통 7-2 — 0.3초 뒤 표시 · 10초 넘으면 [취소]).
   * [취소] = 받기를 멈추고 그린 값 그대로(읽기만이라 되돌릴 것이 없다).
   */
  const reloadAbort = useRef<AbortController | null>(null);
  const reload = useCallback(async () => {
    const ac = new AbortController();
    reloadAbort.current?.abort();
    reloadAbort.current = ac;
    setReloading(true);
    try {
      const res = await fetch(url, { signal: ac.signal });
      const next = toResult(await readJson(res));
      if (!ac.signal.aborted) setLatest({ pension, result: next });
    } catch {
      if (!ac.signal.aborted) setLatest((prev) => prev ?? { pension, result: { ok: false, fail: { error: '서버에 연결하지 못했습니다.' } } });
    }
    if (wantSheet && !ac.signal.aborted) await loadSheet(ac.signal);
    if (reloadAbort.current === ac) {
      reloadAbort.current = null;
      setReloading(false);
    }
  }, [url, pension, wantSheet, loadSheet]);
  const cancelReload = () => {
    reloadAbort.current?.abort();
    reloadAbort.current = null;
    setReloading(false);
  };

  useEffect(() => {
    if (!scrollToPlans || tab !== 'rebalance' || !latest?.result.ok) return;
    setScrollToPlans(false);
    document.getElementById('as-asset-monthly-buy')?.scrollIntoView({ block: 'start' });
  }, [scrollToPlans, tab, latest]);

  useEffect(() => {
    if ((wantSheet || classOpen) && sheet == null) void loadSheet();
  }, [wantSheet, classOpen, sheet, loadSheet]);

  const togglePension = (on: boolean) => {
    setPension(on);
    savePension(on);
  };

  /** 자산 분류 한 묶음 쓰기(「자산 분류 정하기」 창 [저장] — 값마다 한 번 · `rows` 는 「티커」 줄 번호들 · 서버가 한 요청으로 씀) */
  const sendClass = async (rows: number[], value: ClassValue): Promise<ClassSendResult> => {
    try {
      const res = await fetch('/api/asset/class', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ rows, assetClass: value, codes: rows.map((r) => (sheet && 'data' in sheet ? codeOfTickerRow(sheet.data, r) : '')) }) });
      const body = await readJson(res);
      if (body.code === 'asset-locked') {
        onLocked();
        return { ok: false, error: '자산 관리가 잠겼습니다.' };
      }
      if (!res.ok) return { ok: false, error: typeof body.error === 'string' ? body.error : `요청 실패 (${res.status})` };
      return { ok: true, data: body as unknown as AssetSheetData };
    } catch {
      return { ok: false, error: '서버에 연결하지 못했습니다.' };
    }
  };

  const saveSettings = async (patch: Partial<AssetSettings>): Promise<string | null> => {
    try {
      const res = await fetch('/api/asset/settings', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(patch) });
      const body = await readJson(res);
      if (!res.ok) return typeof body.error === 'string' ? body.error : `요청 실패 (${res.status})`;
      await reload();
      return null;
    } catch {
      return '서버에 연결하지 못했습니다.';
    }
  };

  /** 매달 사는 계좌 켬 · 끔(v2.78.0 — 앱 DB) — 성공이면 다시 받아 목록 · 팝업에 반영 · 실패면 이유 */
  const saveMonthly = async (section: string, monthly: boolean): Promise<string | null> => {
    try {
      const res = await fetch('/api/asset/purchase/monthly-accounts', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ section, monthly }) });
      const body = await readJson(res);
      if (body.code === 'asset-locked') {
        onLocked();
        return '자산 관리가 잠겼습니다.';
      }
      if (!res.ok) return typeof body.error === 'string' ? body.error : `요청 실패 (${res.status})`;
      await reload();
      return null;
    } catch {
      return '서버에 연결하지 못했습니다.';
    }
  };

  /** 줄 이름 → 종목 잇기(v2.79.0 — 앱 DB) — 성공이면 다시 받아 이번 달 구매 목록에 반영 · 실패면 이유 */
  const savePlanLink = async (section: string, name: string, symbol: string | null): Promise<string | null> => {
    try {
      const res = await fetch('/api/asset/purchase/plan-link', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ section, name, symbol }) });
      const body = await readJson(res);
      if (body.code === 'asset-locked') {
        onLocked();
        return '자산 관리가 잠겼습니다.';
      }
      if (!res.ok) return typeof body.error === 'string' ? body.error : `요청 실패 (${res.status})`;
      await reload();
      return null;
    } catch {
      return '서버에 연결하지 못했습니다.';
    }
  };

  /** 목표 비율 저장(시트에 씀) — 성공이면 시트에서 다시 읽은 값, 그 뒤 비율 조정을 다시 받는다 */
  const saveTarget = async (ratio: Record<keyof AssetTargetRatio, number>): Promise<{ ok: true; ratio: AssetTargetRatio } | { ok: false; error: string }> => {
    try {
      const res = await fetch('/api/asset/target-ratio', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(ratio) });
      const body = await readJson(res);
      if (body.code === 'asset-locked') {
        onLocked();
        return { ok: false, error: '자산 관리가 잠겼습니다.' };
      }
      if (!res.ok) return { ok: false, error: typeof body.error === 'string' ? body.error : `요청 실패 (${res.status})` };
      const data = body as unknown as AssetSheetData;
      if (sheet && 'data' in sheet) setSheet({ data });
      await reload();
      return { ok: true, ratio: data.targetRatio };
    } catch {
      return { ok: false, error: '서버에 연결하지 못했습니다.' };
    }
  };

  /** 매수 · 매도 요청 — `error` 있으면 실패 이유. 시트가 바뀌었으면 뒤에서 다시 읽어 표를 새로 한다(창은 이유를 보인 채) */
  const postTrade = async (url: string, req: unknown): Promise<{ error: string | null; body: Record<string, unknown> }> => {
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(req) });
      const body = await readJson(res);
      if (body.code === 'asset-locked') {
        onLocked();
        return { error: '자산 관리가 잠겼습니다.', body };
      }
      if (res.ok) return { error: null, body };
      if (body.kind === 'sheet-changed') void reload();
      return { error: typeof body.error === 'string' ? body.error : `요청 실패 (${res.status})`, body };
    } catch {
      return { error: '서버에 연결하지 못했습니다.', body: {} };
    }
  };
  /** 예수금 결과(v2.71.0) — 보유는 저장했지만 예수금 줄은 못 바꿨으면 그 안내(창이 보이고 [닫기]) */
  const cashMessageOf = (body: Record<string, unknown>): string | null => {
    const c = (body as Partial<AssetCashTradeOutcome>).cash;
    return c?.status === 'skipped' ? (c.message ?? '예수금 줄은 바꾸지 못했어요 — 시트에서 고쳐 주세요.') : null;
  };
  const sendTrade = async (req: AssetTradeRequest & AssetCashTradeExtra): Promise<{ error: string | null; cashMessage: string | null }> => {
    const { error, body } = await postTrade('/api/asset/trade', req);
    return { error, cashMessage: error ? null : cashMessageOf(body) };
  };
  /** 직접 입출금(v2.72.0) — 기록 + 쓴 뒤 금액 · 실패면 까닭(잠김은 잠금 화면) */
  const sendCashMove = async (req: AssetCashManualRequest): Promise<{ error: string } | { result: AssetCashManualResult }> => {
    const { error, body } = await postTrade('/api/asset/cash/manual', req);
    return error ? { error } : { result: body as unknown as AssetCashManualResult };
  };
  const sendNewPlan = async (target: AssetNewHoldingTarget): Promise<AssetNewHoldingPlan | string> => {
    const { error, body } = await postTrade('/api/asset/trade/new/plan', target);
    return error ?? (body as unknown as AssetNewHoldingPlan);
  };
  const sendNewBuy = async (req: AssetNewHoldingRequest & AssetCashTradeExtra): Promise<{ error: string | null; cashMessage: string | null }> => {
    const { error, body } = await postTrade('/api/asset/trade/new', req);
    if (!error) {
      const saved = body as unknown as AssetNewHoldingResult;
      setNewBuyNotes(saved.mode === 'new' ? [...(saved.notice ? [saved.notice] : []), RATIO_TAB_NOTICE] : []);
    }
    return { error, cashMessage: error ? null : cashMessageOf(body) };
  };

  /** 시트 가격 바꾸기 · 되돌리기(v2.65.0) — 성공이면 다시 받아 설정 창 상태를 새로 · 실패면 이유 한 줄 */
  const priceSheetAction = async (kind: 'convert' | 'restore'): Promise<string | null> => {
    try {
      const res = await fetch(`/api/asset/price-source/${kind}`, { method: 'POST', headers: { 'content-type': 'application/json' } });
      const body = await readJson(res);
      if (body.code === 'asset-locked') {
        onLocked();
        return '자산 관리가 잠겼습니다.';
      }
      await reload();
      return res.ok ? null : typeof body.error === 'string' ? body.error : `요청 실패 (${res.status})`;
    } catch {
      return '서버에 연결하지 못했습니다.';
    }
  };

  /** 이번 달 구매 요청 하나 — 성공이면 다시 받기(팝업은 남은 「아직」 이 없으면 저절로 닫힘) · 실패면 이유 한 줄 */
  const sendPurchase = async (p: PurchasePress): Promise<void> => {
    setPurchaseError(null);
    setPurchaseNotes((n) => {
      const { [p.account.section]: _drop, ...rest } = n;
      return rest;
    });
    setPurchaseBusy(pressKey({ action: p.action, cycleDay: p.cycleDay, section: p.account.section }));
    try {
      const res = await fetch(`/api/asset/purchase/${p.action}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cycleDay: p.cycleDay, section: p.account.section }) });
      const body = await readJson(res);
      if (body.code === 'asset-locked') return onLocked();
      if (!res.ok) {
        setPurchaseError(typeof body.error === 'string' ? body.error : `요청 실패 (${res.status})`);
        return;
      }
      const done = body as unknown as PurchaseActionResult;
      if (done.written === false) setPurchaseNotes((n) => ({ ...n, [p.account.section]: `시트 날짜는 이미 ${done.sheetDate} — 그대로 둠` }));
      await reload();
    } catch {
      setPurchaseError('서버에 연결하지 못했습니다.');
    } finally {
      setPurchaseBusy(null);
    }
  };

  /**
   * 계좌 단추 — [구매 완료] · [되돌리기] 는 확인 창(저장 중 「처리 중…」) · [건너뛰기] 는 바로(되돌리기가 있으므로).
   * 확인 창 날짜 글자는 서버가 실제로 쓸 값(계좌의 `sheetDateText` — 누를 차례 기준) · 시트 날짜가 이미 그 차례 이후면 그대로 둔다고 말한다.
   */
  const pressPurchase = (p: PurchasePress) => {
    if (purchaseBusy != null) return;
    const a = p.account;
    if (p.action === 'skip') return void sendPurchase(p);
    if (p.action === 'undo') {
      modal.confirm({
        title: '되돌리기',
        message: `「${a.section}」 ${p.next ? '다음 구매 차례' : '이번 구매 차례'}(${dayText(p.cycleDay)}) 기록만 되돌립니다 — 시트 날짜는 그대로입니다.`,
        confirmText: '되돌리기',
        onConfirm: () => sendPurchase(p),
      });
      return;
    }
    const lead = p.next ? `다음 구매 차례(${dayText(p.cycleDay)})를 미리 완료로 기록합니다. ` : '';
    modal.confirm({
      title: p.next ? '미리 구매 완료' : '구매 완료',
      message: a.sheetAlready
        ? `${lead}「${a.section}」 시트 날짜는 이미 ${a.sheetDateNow ?? ''} — 그대로 두고 완료로 기록합니다.`
        : `${lead}「${a.section}」 계좌 이름 날짜를 ${sheetDateText(a.sheetDateText, p.next ? '다음' : '이번')} 씁니다.`,
      confirmText: p.next ? '미리 구매 완료' : '구매 완료',
      onConfirm: () => sendPurchase(p),
    });
  };

  const result = latest?.result ?? null;
  const summary = result?.ok ? result.summary : null;
  /** 살 종목 [매수 입력](v2.80.0) — 막을지 · 채운 매수 창 열기(`openTrade` 한 곳 · 보유 줄 찾기는 `planBuyTarget` 한 곳) */
  const planBuy: PlanBuy = {
    stateOf: (key, r) => {
      if (summary?.writeEnabled === false) return { ok: false, tip: PLAN_BUY_TIP.writeOff };
      if (sheet == null) return { ok: false, tip: null };
      if ('error' in sheet) return { ok: false, tip: sheet.error };
      const t = planBuyTarget(sheet.data, key, r);
      return 'tip' in t ? { ok: false, tip: t.tip } : { ok: true };
    },
    onBuy: (key, r) => {
      if (!summary || !sheet || !('data' in sheet)) return;
      const t = planBuyTarget(sheet.data, key, r);
      if ('tip' in t) return;
      openTrade(t.section, t.holding, 'buy', planBuyInitial(r, t.holding.currency, dayText(summary.monthlyBuy.cycleDay)));
    },
  };
  const onInput = useAssetIdleLock({ lockMinutes: summary?.settings.lockMinutes ?? lockMinutes, remainingMs, onIdle, onLocked });
  /** 지금 고른 「연금 포함」 과 그린 값이 다르면(다시 받는 중) 작은 스피너 */
  const switching = latest != null && latest.pension !== pension;
  const phone = useLayoutMode() === 'phone';

  return (
    <div
      className="flex h-full min-h-0 flex-col"
      onPointerDownCapture={onInput}
      onKeyDownCapture={onInput}
      onWheelCapture={onInput}
      onScrollCapture={onInput}
      onTouchStartCapture={onInput}
      data-asset-dashboard
    >
      <PageHeader
        title="자산 관리"
        right={
          phone ? (
            // 폰 — 본문 맨 위 한 줄: 왼쪽 읽은 시각 · 오른쪽 아이콘 단추 넷(툴팁 = 1280 의 글 · 누르는 칸 44 는 IconButton)
            <div className="flex min-w-0 flex-1 items-center gap-2" data-testid="asset-phone-head">
              {/* 한 줄 — 「읽은 시각 00:13」 + [?] 안에 날짜까지(v2.88.0 — 날짜 · 시각이 두 줄로 꺾였다) */}
              <span className="flex min-w-0 items-center gap-1 text-caption text-text-secondary tabular-nums">
                {summary && (
                  <>
                    <span className="whitespace-nowrap">읽은 시각 {formatTime(summary.readAt)}</span>
                    <InfoTip label="읽은 날짜">시트를 {formatDateTime(summary.readAt)} 에 읽었습니다.</InfoTip>
                  </>
                )}
              </span>
              <span className="ml-auto flex shrink-0 items-center">
                <IconButton size="md" icon={PiggyBank} label="연금 포함" active={pension} aria-pressed={pension} busy={switching} onClick={() => togglePension(!pension)} data-asset-pension-toggle />
                <IconButton size="md" icon={RefreshCw} label="다시 읽기" busy={reloading} disabled={latest == null} onClick={() => void reload()} data-asset-reload />
                <IconButton size="md" icon={Lock} label="잠그기" onClick={onLock} data-asset-lock />
                <IconButton size="md" icon={Settings} label="설정" disabled={summary == null} onClick={() => setSettingsOpen('top')} data-asset-settings />
              </span>
            </div>
          ) : (
          <>
            <label className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-text-primary">
              <Checkbox checked={pension} onChange={(e) => togglePension(e.target.checked)} data-asset-pension />
              연금 포함
              <span className="inline-flex w-4 justify-center">{switching && <LoaderCircle {...ICON_SM} className="animate-spin text-text-muted" aria-label="다시 계산하는 중" />}</span>
            </label>
            {summary && <span className="whitespace-nowrap text-caption text-text-muted tabular-nums">읽은 시각 {formatDateTime(summary.readAt)}</span>}
            {/* 도구 버튼은 아이콘만(v2.69.0 · 툴팁 = 예전 글자) */}
            <IconButton size="md" icon={Settings} label="설정" disabled={summary == null} onClick={() => setSettingsOpen('top')} data-asset-settings />
            <IconButton size="md" icon={RefreshCw} label="다시 읽기" busy={reloading} disabled={latest == null} onClick={() => void reload()} data-asset-reload />
            <IconButton size="md" icon={Lock} label="잠그기" onClick={onLock} data-asset-lock />
          </>
          )
        }
        tabs={TABS}
        value={tab}
        onChange={(t) => {
          setTab(t);
          saveTab(t);
        }}
        tabsLabel="자산 관리 보기"
      />
      <LoadingOverlay busy={reloading} label="다시 읽는 중…" onCancel={cancelReload} className="flex min-h-0 flex-1 flex-col">
      <div className={`min-h-0 flex-1 space-y-3 overflow-y-auto [scrollbar-gutter:stable] ${PANEL_PAD}`} data-asset-scroll>
        <ScrollTopShade />
        {/* 총 자산 탭 — 처음 받기는 스켈레톤(받기 전에 0 · 빈 값을 그리지 않는다) */}
        {tab === 'total' && latest == null && <DashboardSkeleton />}
        {(tab === 'total' || tab === 'rebalance') && result && !result.ok && !result.fail.locked && <ErrorLine message={result.fail.error} busy={reloading} onRetry={() => void reload()} />}
        {tab === 'total' && summary && (
          <>
            <Cards summary={summary} phone={phone} />
            <HistoryPanel pension={pension} noteDisabled={!!(result && !result.ok && result.fail.locked)} onLocked={onLocked} />
            <div className="grid grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-3 phone:grid-cols-1" data-testid="asset-donut-row">
              <Panel className="flex items-center justify-center">
                <AssetDonut groups={summary.totals.groups} total={summary.totals.total} colors={summary.settings.classColors} size={phone ? PHONE_DONUT_PX : undefined} />
              </Panel>
              <GroupTable summary={summary} onOpenClassDialog={() => setClassOpen(true)} />
            </div>
          </>
        )}
        {/* 비율 조정 탭 — 보기만(처음 받기는 스켈레톤) */}
        {tab === 'rebalance' && latest == null && <RebalanceSkeleton />}
        {tab === 'rebalance' && summary && (
          <>
            <AssetRebalanceView summary={summary} onEditTarget={() => setSettingsOpen('targetRatio')} />
            <MonthlyBuySection
              mb={summary.monthlyBuy}
              writeEnabled={summary.writeEnabled}
              error={purchaseError}
              busyKey={purchaseBusy}
              notes={purchaseNotes}
              onPress={pressPurchase}
              onLinkPlan={(section) => setSettingsOpen({ purchase: section })}
              planBuy={planBuy}
              onRetryPlan={() => void reload()}
              retrying={reloading}
            />
          </>
        )}
        {/* 자산 현황 탭 — 요약 · 계좌 카드 · 자산 분류 고르기 */}
        {tab === 'status' && (
          <div id="as-asset-status" className="space-y-3">
            {sheet == null && <SkeletonTable rows={6} columns={6} />}
            {sheet && 'error' in sheet && <ErrorLine message={sheet.error} onRetry={() => void loadSheet()} />}
            {sheet && 'data' in sheet && <AssetSheetValues data={sheet.data} includePension={pension} accounts={summary?.accounts ?? []} bySymbol={summary?.bySymbol ?? null} onOpenClassDialog={() => setClassOpen(true)} onTrade={(section, holding, side) => openTrade(section, holding, side)} onCalc={(section, holding) => setCalc({ section, holding, opened: Date.now() })} onNewBuy={() => { setNewBuyNotes([]); setNewBuyOpen(true); }} onOpenTradeHistory={() => setTradeHistoryOpen(true)} newBuyNotes={newBuyNotes} cashGate={{ locked: !!(result && !result.ok && result.fail.locked), writeEnabled: summary ? summary.writeEnabled : null }} onCashMove={sendCashMove} onCashMoved={() => void reload()} />}
          </div>
        )}
      </div>
      </LoadingOverlay>
      {purchasePopup && summary && summary.monthlyBuy.needsPopup && (
        <PurchaseDayDialog
          mb={summary.monthlyBuy}
          writeEnabled={summary.writeEnabled}
          error={purchaseError}
          busyKey={purchaseBusy}
          notes={purchaseNotes}
          onPress={pressPurchase}
          onLater={() => setPurchasePopup(false)}
          onShowPlans={() => {
            setPurchasePopup(false);
            setTab('rebalance');
            saveTab('rebalance');
            setScrollToPlans(true);
          }}
        />
      )}
      {classOpen && (
        <AssetClassDialog
          data={sheet && 'data' in sheet ? sheet.data : null}
          loadError={sheet && 'error' in sheet ? sheet.error : null}
          onRetryLoad={() => void loadSheet()}
          writeEnabled={summary ? summary.writeEnabled : null}
          onSend={sendClass}
          onPartial={(data) => setSheet({ data })}
          onSaved={(data) => {
            if (data) setSheet({ data });
            setClassOpen(false);
            void reload();
          }}
          onClose={() => setClassOpen(false)}
        />
      )}
      {trade && sheet && 'data' in sheet && (
        <AssetTradeDialog
          key={`${trade.section.key}-${trade.holding.row}-${trade.side}`}
          section={trade.section}
          holding={trade.holding}
          side={trade.side}
          writeEnabled={summary ? summary.writeEnabled : null}
          initial={trade.initial}
          onSend={sendTrade}
          onSaved={() => {
            setTrade(null);
            void reload();
          }}
          onClose={() => setTrade(null)}
        />
      )}
      {calc && (
        <AssetAverageCalculator
          key={`${calc.section.key}-${calc.holding.row}-${calc.opened}`}
          section={calc.section}
          holding={calc.holding}
          // 지금 가격 — 「자산 현황」 이 쓴 summary 의 가격 그대로(받는 중 undefined · 요약 실패 · 가격 못 받음 null)
          price={result == null ? undefined : summary && calc.holding.symbol ? (summary.prices[calc.holding.symbol] ?? null) : null}
          onClose={() => setCalc(null)}
        />
      )}
      {newBuyOpen && sheet && 'data' in sheet && (
        <AssetNewBuyDialog
          sections={sheet.data.sections}
          writeEnabled={summary ? summary.writeEnabled : null}
          onPlan={sendNewPlan}
          onSend={sendNewBuy}
          onSaved={() => {
            setNewBuyOpen(false);
            void reload();
          }}
          onClose={() => setNewBuyOpen(false)}
        />
      )}
      {tradeHistoryOpen && <AssetTradeHistoryDialog onLocked={onLocked} onClose={() => setTradeHistoryOpen(false)} />}
      {settingsOpen && summary && (
        <AssetSettingsDialog
          summary={summary}
          onSave={saveSettings}
          onSaveTarget={saveTarget}
          onPriceSheet={priceSheetAction}
          onSaveMonthly={saveMonthly}
          onSavePlanLink={savePlanLink}
          onLocked={onLocked}
          focus={settingsOpen === 'targetRatio' ? 'targetRatio' : typeof settingsOpen === 'object' ? 'purchase' : undefined}
          focusSection={typeof settingsOpen === 'object' && settingsOpen ? settingsOpen.purchase : undefined}
          onClose={() => setSettingsOpen(null)}
        />
      )}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true">
      <div className="grid grid-cols-3 gap-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-[5.5rem] rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-64 rounded-xl" />
      <div className="grid grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-3">
        <Skeleton className="h-56 rounded-xl" />
        <Skeleton className="h-56 rounded-xl" />
      </div>
    </div>
  );
}

function RebalanceSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true">
      <Skeleton className="h-16 rounded-xl" />
      <SkeletonTable rows={4} columns={8} />
      <SkeletonTable rows={2} columns={8} />
      <SkeletonTable rows={7} columns={3} />
    </div>
  );
}

/** 숫자 카드 — 이름(13px) · 핵심 숫자(16px 600 · 폰 18) · 보조 한 줄(폰은 잘리지 않게 줄바꿈) */
function Card({ label, value, valueClass = 'text-text-primary', sub }: { label: string; value: string; valueClass?: string; sub: React.ReactNode }) {
  return (
    <Panel className="min-w-0" data-asset-card>
      <div className="text-caption text-text-muted">{label}</div>
      <div className={`mt-1 whitespace-nowrap text-sm font-semibold tabular-nums ${PHONE_SUMMARY_VALUE} ${valueClass}`} data-asset-card-value>{value}</div>
      <div className="mt-1 truncate text-caption text-text-muted phone:overflow-visible phone:whitespace-normal" data-asset-card-sub>{sub}</div>
    </Panel>
  );
}

/** 폰 — 변화 줄의 등락(%) 은 등락 색(테마 9-2 「변화 13 등락 색」) */
function SubChange({ phone, ratio, rest }: { phone: boolean; ratio: number | null; rest: string }) {
  const pct = formatSigned(ratio == null ? null : ratio * 100, 2, '%');
  if (!phone) return <>{`${pct} · ${rest}`}</>;
  return (
    <>
      <span className={changeColor(ratio == null ? null : ratio * 100, 2)}>{pct}</span> · {rest}
    </>
  );
}

function Cards({ summary, phone }: { summary: AssetSummary; phone: boolean }) {
  const { totals, vsLast, profit } = summary;
  return (
    <div className="grid grid-cols-3 gap-3 phone:grid-cols-1 phone:gap-2" data-testid="asset-cards">
      <Card
        label="총 자산"
        value={formatPrice(totals.total, 'KRW')}
        sub={
          totals.missing > 0 ? (
            <span className="text-warning" data-tip={summary.missingNames.join(', ')}>
              가격 못 받음 {totals.missing}줄 — 총 자산에서 빠짐
            </span>
          ) : (
            summary.includePension ? '연금 포함' : '연금 뺌'
          )
        }
      />
      <Card
        label="어제보다"
        value={vsLast ? formatSignedMoney(vsLast.amount, 'KRW') : '기록 없음'}
        valueClass={vsLast ? changeColor(vsLast.amount, 0) : 'text-text-muted'}
        sub={vsLast ? <SubChange phone={phone} ratio={vsLast.ratio} rest={`${vsLast.day} 하루 기록 대비`} /> : '하루 기록이 쌓이면 보입니다'}
      />
      <Card
        label="평가 손익"
        value={profit ? formatSignedMoney(profit.amount, 'KRW') : '—'}
        valueClass={profit ? changeColor(profit.amount, 0) : 'text-text-muted'}
        sub={profit ? <SubChange phone={phone} ratio={profit.ratio} rest="평균 매입가 대비(현금 제외)" /> : '매입가를 아는 종목이 없습니다'}
      />
    </div>
  );
}

const RANGES: { value: AssetHistoryRange; label: string }[] = [
  { value: '1m', label: '1개월' },
  { value: '3m', label: '3개월' },
  { value: '1y', label: '1년' },
  { value: 'all', label: '전체' },
];

/**
 * 총 자산 선 차트 + 일별 변화 표(v2.70.0 — 같은 응답 · 같은 기간 · 연금 포함) — 기간 · 연금 포함이 바뀔 때만 받는다(하루 한 번 쌓이는 값이라 폴링하지 않는다).
 * 메모를 저장하면 그 줄만 바꾼다(다시 받지 않는다) · 잠김(403)이면 잠금 화면으로.
 */
function HistoryPanel({ pension, noteDisabled, onLocked }: { pension: boolean; noteDisabled: boolean; onLocked: () => void }) {
  const [range, setRange] = useState<AssetHistoryRange>('1m');
  /** 손가락 화면 — 안내 글 「누르면」(R9) */
  const touch = useTouchScreen();
  /** 폰 — 기간 고르기를 제목 아래 한 줄(폭 전체)로(v2.88.0 — 제목 옆에서는 카드 오른쪽 끝 밖으로 잘렸다) · 카드 높이 288 */
  const phone = useLayoutMode() === 'phone';
  const [state, setState] = useState<{ points: AssetHistoryPoint[]; rows: AssetDailyChange[]; since: string | null } | { error: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/asset/history?range=${range}&pension=${pension ? 1 : 0}`);
      const body = (await readJson(res)) as Partial<AssetHistoryResponse> & { error?: string; code?: string };
      if (body.code === 'asset-locked') return onLocked();
      setState(res.ok && body.points ? { points: body.points, rows: body.rows ?? [], since: body.since ?? null } : { error: body.error ?? '하루 기록을 받지 못했습니다.' });
    } catch {
      setState({ error: '서버에 연결하지 못했습니다.' });
    } finally {
      setBusy(false);
    }
  }, [range, pension, onLocked]);

  useEffect(() => {
    void load();
  }, [load]);

  const saveNote: NoteSave = useCallback(
    async (day, note) => {
      try {
        const res = await fetch('/api/asset/daily-note', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ day, note }) });
        const body = (await readJson(res)) as { note?: string | null; error?: string; code?: string };
        if (body.code === 'asset-locked') {
          onLocked();
          return { ok: false, error: '자산 관리가 잠겨 있습니다.' };
        }
        if (!res.ok) return { ok: false, error: body.error ?? '메모를 저장하지 못했습니다.' };
        const saved = body.note ?? null;
        setState((prev) => (prev && 'rows' in prev ? { ...prev, rows: prev.rows.map((r) => (r.day === day ? { ...r, note: saved } : r)) } : prev));
        return { ok: true, note: saved };
      } catch {
        return { ok: false, error: '서버에 연결하지 못했습니다.' };
      }
    },
    [onLocked],
  );

  const points = state && 'points' in state ? state.points : null;
  const rows = state && 'rows' in state ? state.rows : null;
  const since = state && 'points' in state ? state.since : null;
  return (
    <>
      <Panel className={`flex ${phone ? 'h-72' : 'h-64'} flex-col gap-2`}>
        <SectionTitle
          aside={busy && state != null ? <LoaderCircle {...ICON_SM} className="animate-spin" aria-label="받는 중" /> : undefined}
          info={`미국 애프터마켓이 끝난 뒤(두 시장이 모두 닫힌 때) 하루 한 번 총 자산을 기록합니다. 서버가 꺼져 있던 날은 비어 있습니다. ${touch ? '점을 누르면' : '점에 마우스를 올리면'} 그날 정확한 금액과 전날 기록 대비가 보입니다.`}
          right={phone ? undefined : <Segmented size="sm" label="기간" options={RANGES} value={range} onChange={setRange} />}
        >
          총 자산 추이
        </SectionTitle>
        {/* 제목 [ⓘ] 과 사이 12 더(누르는 칸 44 겹침 0) */}
        {phone && (
          <div className="mt-3">
            <Segmented size="sm" full label="기간" options={RANGES} value={range} onChange={setRange} />
          </div>
        )}
        <div className="relative min-h-0 flex-1">
          {state == null && <Skeleton className="h-full rounded-lg" />}
          {state && 'error' in state && <ErrorLine message={state.error} busy={busy} onRetry={() => void load()} />}
          {points && points.length === 0 && (
            <p className="flex h-full items-center justify-center text-xs text-text-muted keep-all" data-history-empty>
              아직 하루 기록이 없습니다 — {since ? `원본 시트 연결 뒤 ${formatDate(since)}부터 ` : ''}미국 애프터마켓이 끝난 뒤 하루 한 번 쌓입니다.
            </p>
          )}
          {points && points.length > 0 && (
            <>
              <AssetHistoryChart points={points} rows={rows ?? []} />
              {points.length === 1 && (
                <p className="pointer-events-none absolute left-2 top-1 z-10 text-caption text-text-muted">하루 기록이 쌓이면 선이 그려집니다</p>
              )}
            </>
          )}
        </div>
      </Panel>
      {state == null ? (
        <Panel data-testid="asset-daily-skeleton">
          <SkeletonTable rows={4} />
        </Panel>
      ) : (
        !('error' in state) && <AssetDailyTable rows={rows ?? []} busy={busy} noteDisabled={noteDisabled} onSaveNote={saveNote} />
      )}
    </>
  );
}

const NUM = `${TABLE_NUM_COL} ${TABLE_NUM_GAP} text-right tabular-nums`;

/**
 * 분류별 표 — 분류 · 금액 · 비율(총 자산 대비) · 주식 아래 들여 쓴 코어 · 위성(비율은 주식 금액 대비).
 * 폰(v2.83.0)은 원형 차트 아래 범례 — 칸 차례 분류 · 비율 · 금액(테마 9-2 「이름 · % · 금액」 · 값은 같은 함수).
 */
function GroupTable({ summary, onOpenClassDialog }: { summary: AssetSummary; onOpenClassDialog: () => void }) {
  const phone = useLayoutMode() === 'phone';
  const { totals } = summary;
  const stock = totals.groups.find((g) => g.key === 'stock')?.amount ?? 0;
  const inStock = (v: number) => (stock > 0 ? v / stock : null);
  /** 금액 · 비율 두 칸 — 1280 = 금액 → 비율 · 폰 = 비율 → 금액(끝 칸에 오른쪽 여백) */
  const cells = (amount: React.ReactNode, ratio: React.ReactNode) =>
    phone ? (
      <>
        <td className={NUM}>{ratio}</td>
        <td className={`${NUM} pr-4`}>{amount}</td>
      </>
    ) : (
      <>
        <td className={NUM}>{amount}</td>
        <td className={`${NUM} pr-4`}>{ratio}</td>
      </>
    );
  return (
    <Panel pad="none" className="pb-1" data-testid="asset-group-table">
      <ScrollTable>
      <table className="w-full text-left text-xs">
        <thead className="text-caption text-text-muted">
          <tr className={`border-b border-border/50 ${TABLE_HEAD_ROW}`}>
            <th className={`${TABLE_NAME_COL} pl-4 font-normal`}>분류</th>
            {phone ? (
              <>
                <th className={`${NUM} font-normal`}>비율</th>
                <th className={`${NUM} pr-4 font-normal`}>금액</th>
              </>
            ) : (
              <>
                <th className={`${NUM} font-normal`}>금액</th>
                <th className={`${NUM} pr-4 font-normal`}>비율</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {totals.groups.map((g) => {
            const none = g.key === 'none';
            return (
              <Fragment key={g.key}>
                <tr className={`border-t border-border/30 ${LIST_TABLE_ROW} ${none ? 'text-text-muted' : 'text-text-primary'}`} data-group={g.key}>
                  <td className="pl-4">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${groupDot(g.key, summary.settings.classColors)}`} aria-hidden />
                      <span className="shrink-0">{g.label}</span>
                      {/* v2.65.3 — 「자산 분류 정하기」 창을 여는 링크 */}
                      {none && g.amount > 0 && (
                        <button type="button" onClick={onOpenClassDialog} className="truncate text-caption text-accent hover:underline touch:min-h-11" data-open-class-dialog>
                          자산 분류를 골라 주세요
                        </button>
                      )}
                    </span>
                  </td>
                  {cells(formatPrice(g.amount, 'KRW'), ratioText(g.ratio))}
                </tr>
                {g.key === 'stock' &&
                  ([
                    ['코어', totals.core],
                    ['위성', totals.satellite],
                  ] as const).map(([label, v]) => (
                    <tr key={label} className={`${LIST_TABLE_ROW} text-text-secondary`} data-group={`stock-${label}`}>
                      <td className="pl-10">{label}</td>
                      {cells(formatPrice(v, 'KRW'), ratioText(inStock(v)))}
                    </tr>
                  ))}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      </ScrollTable>
    </Panel>
  );
}
