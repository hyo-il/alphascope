import InfoTip from './components/ui/InfoTip';
import WarnIcon from './components/ui/WarnIcon';
import { starIconOf } from './components/ui/StarIcon';
import IconButton from './components/ui/IconButton';
import { X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import CompareView from './components/compare/CompareView';
import PortfolioView from './components/portfolio/PortfolioView';
import SurgeDashboard from './components/surge/SurgeDashboard';
import UsHaltsView from './components/usHalts/UsHaltsView';
import BuyJudgeView from './components/swing/BuyJudgeView';
import RecordsView from './components/records/RecordsView';
import BacktestView from './components/backtest/BacktestView';
import RulesView from './components/rules/RulesView';
import CalendarView from './components/calendar/CalendarView';
import HeatmapView from './components/heatmap/HeatmapView';
import RankingView from './components/ranking/RankingView';
import MarketBriefView from './components/marketBrief/MarketBriefView';
import QuickOrderPanel from './components/chart/QuickOrderPanel';
import StockExplorer from './components/common/StockExplorer';
import { confirmClearRecent } from './components/common/confirmClearRecent';
import CandleChart, { type CandleChartHandle } from './components/chart/CandleChart';
import ChartToolbar from './components/chart/ChartToolbar';
import ChartBottomTabs from './components/chart/ChartBottomTabs';
import { guideFor, type DrawingToolType } from './components/chart/DrawingTools';
import OrderbookPanel from './components/chart/OrderbookPanel';
import LoadingSpinner from './components/common/LoadingSpinner';
import Button from './components/ui/Button';
import ModalHost from './components/common/Modal';
import ToastHost from './components/common/Toast';
import SymbolSearch from './components/common/SymbolSearch';
import VersionMismatchBanner from './components/common/VersionMismatchBanner';
import WatchlistSyncModal from './components/common/WatchlistSyncModal';
import SyncIndicator from './components/common/SyncIndicator';
import SideNav from './components/layout/SideNav';
import WatchPanel from './components/layout/WatchPanel';
import Settings from './components/layout/Settings';
import Changelog from './components/settings/Changelog';
import AssetView from './components/asset/AssetView';
import { useCandleData } from './hooks/useCandleData';
import { useOrderbook } from './hooks/useOrderbook';
import { useIndicators } from './hooks/useIndicators';
import { useRangeStats } from './hooks/useRangeStats';
import { useRealtimePrice } from './hooks/useRealtimePrice';
import { useRecentSymbols, useWatchlist } from './hooks/useWatchlist';
import { useStockInfo } from './hooks/useStockInfo';
import { DEFAULT_TOGGLES, type IndicatorToggles } from './types/chart';
import { useAppStore } from './store/appStore';
import { useDocumentTitle } from './hooks/useDocumentTitle';
import { pageHeading, pageMeta } from './types/nav';
import { toast } from './store/uiStore';
import { changeColor, formatPrice } from './utils/formatters';
import { currencyOfSymbol } from './utils/market';
import LoginScreen from './components/auth/LoginScreen';
import { useAuth } from './hooks/useAuth';
import { useHashRoute } from './hooks/useHashRoute';
import { useLoadHomePage } from './hooks/useHomePage';
import { useLayoutMode, usePhoneLandscape, useTouchScreen } from './hooks/useLayoutMode';
import { PhoneChipRow, PhonePriceRow } from './components/chart/PhoneChartBar';
import { usePhoneChartHeight } from './components/chart/phoneChartLayout';
import { priceChangeText } from './components/chart/priceChange';
import { PAD_CHART_MIN_H } from './components/ui/tokens';
import MobileTopBar from './components/layout/MobileTopBar';
import NavDrawer from './components/layout/NavDrawer';
import MarketStrip from './components/market/MarketStrip';
import SymbolSearchDialog from './components/common/SymbolSearchDialog';
import DeskTitleBar from './components/layout/DeskTitleBar';
import { TitleBarSlotContext } from './components/ui/titleBarSlot';
import Sheet from './components/ui/Sheet';

/*
 * 폰 · 패드 모양의 본문 상자(v2.73.0 · 테마 5-1 · 5-3) — 화면 안의 모양(표 · 카드 · 차트 오른쪽 열)은 다음 차수들.
 * 여기서는 본문이 0px 이 되지 않고 화면 전체가 옆으로 밀리지 않게만 한다(넘치는 내용은 이 상자 안에서 밀어 봄).
 * 폰: 좌우 16 · 위 12 · 최대 폭 600 가운데(아이패드 미니 세로 744 도 폰 모양) · 아래 안전 여백. 패드: 좌우 24.
 */
// design-lint-ignore: 폰 본문 최대 폭 600 가운데(테마 5-1 — 아이패드 미니 세로 744 에서 카드 한 줄이 너무 넓지 않게)
const PHONE_BODY = 'mx-auto flex min-h-0 w-full max-w-[600px] flex-1 flex-col overflow-x-auto px-4 pb-[env(safe-area-inset-bottom)] pt-3';
const PAD_BODY = 'flex min-h-0 w-full flex-1 flex-col overflow-x-auto px-6';

/**
 * 앱 본체. **로그인한 뒤에만 마운트된다** (아래 `App` 참고).
 */
function AppBody({ onLogout }: { onLogout: () => void }) {
  // 화면 주소(#/pageId) ↔ appStore.nav — 뒤로·앞으로 가기·새로고침. 로그인한 상태에서만
  // 홈 화면 설정을 먼저 받기 시작한다 — 주소 없이 열면 useHashRoute 가 그 화면으로 간다(받는 중이면 받은 뒤에)
  useLoadHomePage();
  useHashRoute();
  /*
   * ⚠️ `useAppStore()` 를 인자 없이 부르면 **스토어의 모든 변화**를 구독한다.
   * App 은 차트를 들고 있는 최상위라, 비교 화면에서 슬롯을 하나 바꿀 때마다
   * 화면 전체가 다시 렌더됐다. 쓰는 값만 골라 구독한다.
   */
  const symbol = useAppStore((s) => s.symbol);
  const timeframe = useAppStore((s) => s.timeframe);
  const isMock = useAppStore((s) => s.isMock);
  const setSymbol = useAppStore((s) => s.setSymbol);
  const setTimeframe = useAppStore((s) => s.setTimeframe);
  const clearSymbol = useAppStore((s) => s.clearSymbol);
  const openChartAi = useAppStore((s) => s.openChartAi);
  /** 상단 종목 검색 — 종목 탐색(page id home)에서 고르면 차트로 간다. 다른 화면에서는 그 화면에 머문다(오른쪽 패널은 `openChart`) */
  const searchSymbol = (next: string) => {
    setSymbol(next);
    if (useAppStore.getState().nav.page === 'home') useAppStore.getState().setPage('chart');
  };

  // 탭 제목에 종목 이름을 적어 여러 탭을 구분한다(「AlphaScope · 애플」 — 이름을 모르면 앱 이름만, 가격은 넣지 않는다)
  useDocumentTitle(symbol);
  /** 비교 화면의 4칸 — 관심 목록 패널이 여기에 담고 뺀다 (빈 칸은 null) */
  const compareSlots = useAppStore((s) => s.compareSlots);
  const compareLayout = useAppStore((s) => s.compareLayout);
  const toggleCompareSymbol = useAppStore((s) => s.toggleCompareSymbol);
  /*
   * 종목을 아직 고르지 않았으면(symbol === null) 홈은 탐색 화면을 보여 준다.
   * 심볼에 기대는 훅들은 전부 enabled 가드로 아무것도 부르지 않게 둔다 —
   * 빈 심볼로 API 를 때리면 서버 로그가 오류로 뒤덮인다.
   */
  const hasSymbol = Boolean(symbol);
  const { candles, loading, error, loadingMore, reachedEnd, loadMore, reload: reloadCandles } = useCandleData(
    symbol ?? '',
    timeframe,
    hasSymbol,
  );
  const chartRef = useRef<CandleChartHandle>(null);
  /*
   * 지금 차트에 들어 있는 캔들이 어느 종목·봉의 것인지. 로딩 중에는 이전 키를 유지한다 —
   * useCandleData 는 새 데이터가 올 때까지 이전 캔들을 그대로 들고 있으므로, 키도 그때 함께 바뀌어야 차트가 초기화 시점을 안다.
   */
  const loadedKeyRef = useRef<string | undefined>(undefined);
  if (!loading && !error && candles.length) loadedKeyRef.current = `${symbol}|${timeframe}`;
  /** 화면 위치는 스토어에 있다 — 사이드 메뉴가 대메뉴/소메뉴 두 값을 함께 쓴다 */
  const nav = useAppStore((s) => s.nav);
  const goHome = useAppStore((s) => s.goHome);
  const homePending = useAppStore((s) => s.homePending != null);
  const setPage = useAppStore((s) => s.setPage);
  /** 종목을 바꾸고 차트 화면으로 — 다른 화면에서 종목을 누르면 모두 이것(종목만 바꾸고 화면이 그대로면 「눌러도 안 된다」 로 읽힌다) */
  const openChart = (next: string) => {
    setSymbol(next);
    setPage('chart');
  };
  const setGroup = useAppStore((s) => s.setGroup);
  const view = nav.page;
  /** 화면 모양 — desk(1280 이상)는 지금 모양 그대로, phone · pad 만 새 틀(v2.73.0) */
  const layout = useLayoutMode();
  const desk = layout === 'desk';
  const phone = layout === 'phone';
  /** 폰 메뉴 서랍 · 종목 찾기 창 */
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  /** 폰 · 패드 관심 목록 옆 판(오른쪽 250 패널 대신) */
  const [watchOpen, setWatchOpen] = useState(false);
  // 큰 화면으로 바뀌면 폰 · 패드에서 연 판을 닫는다
  useEffect(() => {
    if (!desk) return;
    setMenuOpen(false);
    setSearchOpen(false);
    setWatchOpen(false);
  }, [desk]);
  /** 1280 이상 제목 줄의 주 단추 자리(`PageHeader primary` 가 포털로 보냄 · v2.89.0) */
  const [titleSlot, setTitleSlot] = useState<HTMLElement | null>(null);
  /*
   * 1280 이상 ⌘K(맥) · Ctrl+K — 제목 줄 「종목 찾기」 창(v2.89.0 · 테마 9-3 P2). 앱 안에 같은 단축키는 없다.
   * 다른 창이 열려 있으면 받지 않는다(창 위에 창을 겹치지 않게 · 그 창의 입력을 가로채지 않게). 폰 · 패드는 지금처럼 단추만.
   */
  useEffect(() => {
    if (!desk) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'k') return;
      if (document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      setSearchOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [desk]);
  /** 포트폴리오를 모의투자 계좌로 열지 (빠른주문의 '모의투자로 가기') */
  /*
   * 차트는 캡처 대상이라 다른 화면에서도 언마운트하지 않고 화면 밖으로 보낸다.
   * 하지만 보이지 않는 호가·주문 패널까지 계속 폴링할 이유는 없다.
   * 현재가는 헤더에 늘 표시되므로 화면과 무관하게 계속 받는다.
   * ⚠️ 실시간 순위만 예외 — 그 화면은 종목 헤더를 감추고 미리보기 종목의 현재가를 따로 1초마다 받는다.
   *    여기까지 돌면 보이지 않는 종목 하나를 더 받는다(토스 요청 수). 돌아오면 곧바로 다시 받는다.
   */
  const chartVisible = view === 'chart';
  /** 비교 화면에서는 관심 목록이 종목을 고르는 자리다 — 접혀 있으면 아무것도 고를 수 없다 */
  const compareMode = view === 'compare';

  const livePrice = useRealtimePrice(symbol, view !== 'ranking');
  /** 52주 고저 — 차트 정보 바의 "고점 대비" 에 쓴다 */
  const week52 = useRangeStats(symbol);
  const orderbook = useOrderbook(symbol, chartVisible);
  const [activeTool, setActiveTool] = useState<DrawingToolType>(null);
  /** 호가 가격 칸을 누른 값 — 빠른주문 가격 칸으로 보낸다 */
  const [pickedPrice, setPickedPrice] = useState<{ price: number; nonce: number } | null>(null);
  const [drawingCount, setDrawingCount] = useState(0);
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [toggles, setToggles] = useState<IndicatorToggles>(DEFAULT_TOGGLES);

  useEffect(() => {
    if (compareMode) setPanelCollapsed(false);
  }, [compareMode]);

  const watch = useWatchlist();
  const { watchlist, add, toggle } = watch;
  const { recent, remove: removeRecent, clear: clearRecent } = useRecentSymbols(symbol ?? '');
  const stockInfo = useStockInfo(symbol);
  // 종목 정보(시장)가 오기 전 · 못 받았을 때도 국내 종목 코드면 원화 — 차트 가격 · 최고 / 최저 · 자 정보가 「$」 로 나오지 않게(133차)
  const currency = currencyOfSymbol(symbol ?? '', stockInfo?.market);

  // 거래량은 캔들만으로 그리므로 지표 엔진 호출 대상에서 제외한다.
  const needsEngine =
    Object.values(toggles.overlays).some(Boolean) ||
    (Object.entries(toggles.panels) as [string, boolean][]).some(
      ([key, on]) => on && key !== 'volume',
    );

  const {
    indicators,
    loading: indicatorsLoading,
    engineDown,
    error: indicatorError,
  } = useIndicators(symbol ?? '', timeframe, hasSymbol && needsEngine);

  const displayPrice = livePrice?.close ?? candles.at(-1)?.close ?? null;
  // 호가의 등락률 기준 — 서버가 계산해 준 변동액에서 역산한다.
  const previousClose =
    livePrice && Number.isFinite(livePrice.change) && livePrice.change !== 0
      ? livePrice.close - livePrice.change
      : (candles.at(-2)?.close ?? null);
  /** 캡처 팝업이 메인 차트와 같은 구간·같은 드로잉으로 열리도록 현재 상태를 떠 준다 (수정 3). */
  const getChartSnapshot = useCallback(
    () => ({
      range: chartRef.current?.getVisibleRange() ?? null,
      drawings: chartRef.current?.getDrawings() ?? [],
    }),
    [],
  );
  const isWatched = symbol ? watchlist.includes(symbol) : false;

  /** 폰 차트(v2.82.0 · 테마 5-2) — 가로 · 손가락 화면 · 차트 높이 · OHLC 묶음 자리([차트 지표] 탭 맨 위) */
  const phoneLandscape = usePhoneLandscape();
  const touchScreen = useTouchScreen();
  const phoneChartRef = useRef<HTMLElement>(null);
  const phoneChartH = usePhoneChartHeight(phoneChartRef, phone && chartVisible, phoneLandscape);
  const [ohlcTarget, setOhlcTarget] = useState<HTMLElement | null>(null);
  // 폰에는 그리기 도구가 없다 — 그리는 중에 폰 모양으로 바뀌면 커서로 돌린다(그린 선은 그대로)
  useEffect(() => {
    if (phone) setActiveTool(null);
  }, [phone]);
  const phoneChips = (inline: boolean) => (
    <PhoneChipRow
      timeframe={timeframe}
      onTimeframeChange={setTimeframe}
      toggles={toggles}
      onTogglesChange={setToggles}
      indicatorsLoading={indicatorsLoading}
      onResetView={() => chartRef.current?.resetView()}
      inline={inline}
    />
  );

  /*
   * 차트 화면 조각 — 1280 이상 · 패드는 지금 배치 그대로(아래 `chartView`), 폰은 테마 5-2 차례(`phoneChartView` · v2.82.0).
   * 조각(차트 · 아래 탭 · 호가 · 빠른 주문)은 같은 부품 하나를 두 배치가 같이 쓴다(복사 · 새 주문 코드 없음).
   */
  const chartLoadingCover = error ? (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-bg-primary px-8">
      <div className="max-w-lg rounded-lg border border-danger/40 bg-bg-secondary p-5">
        <p data-tone="error" className="font-medium text-danger">데이터를 불러오지 못했습니다</p>
        <p className="mt-2 text-sm text-text-secondary">{error}</p>
        <Button size="sm" className="mt-3" onClick={reloadCandles}>
          다시 시도
        </Button>
      </div>
    </div>
  ) : loading ? (
    // 읽기만이라 막는 로딩이 아니다 — 불투명 판(옛 종목 차트가 비쳐 새 종목 값으로 읽히지 않게) + 로딩 표시
    <div className="absolute inset-0 z-30 bg-bg-primary" aria-busy="true">
      <LoadingSpinner label={`${symbol} 캔들 불러오는 중…`} />
    </div>
  ) : null;
  const candleChart = (
    <CandleChart
      ref={chartRef}
      candles={candles}
      datasetKey={loadedKeyRef.current}
      livePrice={livePrice}
      activeTool={activeTool}
      onDrawingCountChange={setDrawingCount}
      onToolConsumed={() => setActiveTool(null)}
      onReachPast={loadMore}
      indicators={indicators}
      toggles={toggles}
      week52={week52}
      currency={currency}
      infoBarSlot={phone ? { target: ohlcTarget } : undefined}
    />
  );
  const orderbookPanel = (
    <OrderbookPanel
      orderbook={orderbook}
      currentPrice={displayPrice}
      previousClose={previousClose}
      currency={currency}
      symbol={symbol}
      onPickPrice={(price) => setPickedPrice({ price, nonce: Date.now() })}
      full={phone}
    />
  );
  const quickOrderPanel = symbol ? (
    <QuickOrderPanel
      symbol={symbol}
      price={displayPrice}
      currency={currency}
      active={chartVisible}
      pickedPrice={pickedPrice}
      onGoToPaperTrading={() => {
        setPage('portfolio', 'paper');
      }}
    />
  ) : null;
  const bottomTabs = symbol ? (
    <ChartBottomTabs
      symbol={symbol}
      timeframe={timeframe}
      candles={candles}
      candlesLoading={loading}
      currentPrice={displayPrice}
      indicators={indicators}
      toggles={toggles}
      getChartSnapshot={getChartSnapshot}
      active={chartVisible}
      phone={phone ? { orderbook: orderbookPanel, quickOrder: quickOrderPanel, onOhlcTarget: setOhlcTarget } : undefined}
    />
  ) : null;

  /*
   * 차트 화면 배치 — 1280 이상 · 패드는 지금 배치 그대로, 폰은 테마 5-2 차례(v2.82.0).
   * ⚠️ 두 배치가 **같은 요소 길**을 쓴다(폰에서 쓰지 않는 감싸기는 `contents` — 상자 없음). 길이 갈리면 폰 ↔ 패드로 크기가 바뀔 때
   * 차트가 다시 만들어져 그린 선 · 확대가 사라진다(「차트는 언마운트하지 않는다」).
   * 폰: 가격 줄 56 → 주기 칩 줄 44 → 차트(높이 = `phoneChartHeight` 한 곳) → 아래 탭(위에 붙음 · [호가] [빠른 주문] + 지금 다섯).
   *   본문 상자가 세로로 밀린다(탭 내용은 차트 아래로 이어짐). 그리기 도구 줄은 그리지 않는다 — 그린 선은 차트에 그대로 보인다.
   *   폰 가로(높이 < 500): 칩 줄은 가격 줄 오른쪽 · 차트 = 남는 높이.
   */
  const chartView = (
    <div data-phone-chart={phone || undefined} className={phone ? 'flex shrink-0 flex-col' : 'contents'}>
      {phone ? (
        <PhonePriceRow price={displayPrice} livePrice={livePrice} currency={currency}>
          {phoneLandscape && phoneChips(true)}
        </PhonePriceRow>
      ) : (
        <ChartToolbar
          timeframe={timeframe}
          onTimeframeChange={setTimeframe}
          toggles={toggles}
          onTogglesChange={setToggles}
          indicatorsLoading={indicatorsLoading}
          activeTool={activeTool}
          onToolSelect={setActiveTool}
          onClearDrawings={() => chartRef.current?.clearDrawings()}
          onDeleteSelected={() => chartRef.current?.deleteSelectedDrawing()}
          hasDrawings={drawingCount > 0}
          onResetView={() => chartRef.current?.resetView()}
        />
      )}
      {phone && !phoneLandscape && phoneChips(false)}

      {indicatorError && (
        <div className="border-b border-warning/30 bg-warning/10 px-3 py-1.5 text-caption text-warning">
          {engineDown ? '지표 엔진이 꺼져 있습니다. ' : '지표 계산 실패: '}
          {indicatorError}
        </div>
      )}

      {/*
        본문 = [차트 + 아래 탭 + 바닥줄] | [오른쪽 열: 호가 + 빠른주문].
        오른쪽 열은 **아래 탭 옆까지 세로로 쭉** 내려간다 — 차트 높이만 쓰면 아래 탭 기본 높이(창의 35%)에서
        1280×1080 이면 열이 425px(시황 카드 펼침)·550px(접힘)뿐이라 호가 최소 241 + 빠른주문 379 = 620px 이 들어가지 않는다.
        아래 탭은 그만큼 좁아진다(1280 에서 626px). 탭 높이 규칙은 그대로.
      */}
      <div className={phone ? 'contents' : 'flex min-h-0 flex-1'}>
        <div className={phone ? 'contents' : 'flex min-w-0 flex-1 flex-col'}>
          <div className={phone ? 'contents' : `flex ${layout === 'pad' ? `${PAD_CHART_MIN_H} shrink-0` : 'min-h-0'} flex-1`}>
            {/*
              ⚠️ 차트는 종목·봉을 바꿀 때도 언마운트하지 않는다. 로딩·오류 때 스피너·오류 카드가 차트 자리를
              대신하면 매번 차트를 새로 만든다(깜빡임, "Object is disposed"). 그래서 로딩·오류는 차트 **위에 덮는 층**이다.
              덮개는 이전 종목 캔들이 새 종목으로 보이지 않게 충분히 어둡고, 덮여 있는 동안 차트 조작(드로잉)을 받지 않는다.
            */}
            <main
              ref={phoneChartRef}
              data-phone-chart-box={phone || undefined}
              className={phone ? 'relative min-w-0 shrink-0' : 'relative min-w-0 flex-1'}
              style={phone ? { height: phoneChartH } : undefined}
            >
              {candleChart}
              {chartLoadingCover}
            </main>
          </div>

          {/*
            차트 하단 탭 — 차트를 보면서 기업정보·AI 분석을 함께 본다.
            사이드 메뉴의 전체 화면은 그대로 두고(옵션 B), 여기는 요약 자리다.
            `active` 로 차트 화면일 때만 내용을 렌더한다 — 차트는 캡처 때문에
            화면 밖에서도 마운트를 유지하므로, 그때 탭까지 살아 있으면 보이지 않는
            기업정보·분석 결과를 계속 불러온다.
          */}
          {bottomTabs}

          {phone ? (
            (loadingMore || (reachedEnd && candles.length > 0)) && (
              <p className="py-1.5 text-caption text-text-muted">
                {loadingMore ? <span className="text-text-secondary">과거 데이터 불러오는 중…</span> : '가장 오래된 데이터까지 표시 중'}
              </p>
            )
          ) : (
          <footer className="flex shrink-0 items-center gap-1 border-t border-border/60 px-3 py-1.5 text-caption text-text-muted">
              {activeTool ? (
                <>
                  <span className="text-text-primary">{guideFor(activeTool, touchScreen)}</span>
                  {/* 손가락 화면은 키 안내를 숨긴다(테마 9-1 R9) */}
                  {!touchScreen && <span className="ml-2">· 하나 그리면 커서로 돌아옵니다 · Esc: 해제</span>}
                </>
              ) : touchScreen ? null /* 손가락 화면은 휠 · 드래그 · 우클릭 조작법(단축키 목록)을 숨긴다(테마 9-1 R9) */ : (
                <>
                  {/* 조작법은 정보 아이콘으로 (디자인 규칙 6) — 도구를 쥐었을 때의 안내는 지금 하는 일이라 글자로 둔다 */}
                  차트 조작
                  <InfoTip label="차트 조작법">휠: 커서 기준 확대/축소 · 드래그: 좌우 이동 · 드로잉 클릭 또는 우클릭: 삭제</InfoTip>
                </>
              )}
              {loadingMore && <span className="ml-2 text-text-secondary">과거 데이터 불러오는 중…</span>}
              {reachedEnd && candles.length > 0 && (
                <span className="ml-2">· 가장 오래된 데이터까지 표시 중</span>
              )}
            </footer>
          )}
        </div>

        {/*
          하단 탭이 생기면서 이 열이 세로로 짧아졌다. min-h-0 + overflow-y-auto 가 없으면
          호가·빠른주문이 아래 탭 위로 흘러넘쳐 겹친다.
        */}
        {/*
          오른쪽 열 — 평소에는 호가 목록만 스크롤되고(OrderbookPanel 안), 빠른주문은 아래에 늘 보인다(shrink-0).
          호가는 최소 3칸 아래로 줄지 않는다 — 그보다 낮은 창에서만 열 전체가 스크롤된다(겹쳐 그리지 않게, 마지막 수단).
          열 전체와 호가 목록이 늘 두 겹으로 스크롤되면 Windows 에서 칸이 밀린다.
          폰은 이 열이 없다 — 호가 · 빠른 주문은 아래 탭 안(같은 부품).
        */}
        {!phone && (
          <div className="flex min-h-0 w-[248px] shrink-0 flex-col overflow-y-auto overflow-x-hidden">
            {orderbookPanel}
            {/* 토스 WTS 처럼 호가창 바로 아래에 둔다 — 시세를 보다 그대로 주문으로 이어진다 */}
            {quickOrderPanel}
          </div>
        )}
      </div>
    </div>
  );

  /**
   * 종목이 있어야 의미가 있는 화면들 — 미선택 상태에서 빈 화면을 보여 주지 않는다.
   *
   * ⚠️ **차트로 보내지 않는다.** 차트에 들렀다
   * 오게 하면 바로 위에 같은 검색창이 떠 있는데도 다른 화면으로 가라고 하는 셈이다.
   * 분석은 차트를 거치지 않고 바로 시작할 수 있다 — 종목만 정해지면 된다.
   */
  const needSymbol = (
    <div className="flex h-full items-center justify-center px-6">
      <div className="max-w-sm space-y-2 text-center">
        <p className="text-sm font-medium text-text-secondary">분석할 종목을 먼저 고르세요.</p>
        <p className="text-xs leading-relaxed text-text-muted">
          화면 <span className="text-text-secondary">{phone ? '위쪽 [종목 찾기]' : desk ? '오른쪽 위 [종목 찾기]' : '왼쪽 위 검색창'}</span>에 종목명이나 티커를
          입력하면 바로 분석할 수 있습니다. 한글로도 찾습니다 — 예: 애플, 엔비디아, AAPL
        </p>
      </div>
    </div>
  );

  const mainContent = () => {
    /*
     * 종목을 골라야 의미가 있는 화면인지는 메뉴 정의(`types/nav.ts`)가 안다 —
     * 여기에 화면 이름을 하나씩 나열하면 새 화면이 생길 때마다 빠뜨린다.
     * (급등 탐지·비교는 오히려 여기서 종목을 고른다.)
     */
    if (!symbol && pageMeta(view)?.needsSymbol) return needSymbol;

    switch (view) {
      case 'surge':
        return (
          <SurgeDashboard
            watchlist={watchlist}
            onSelectSymbol={openChart}
            onWatch={add}
            onAnalyze={(next) => {
              // 「AI 분석」 화면은 따로 없다 — 차트로 가서 아래 「AI 분석」 탭을 연다
              setSymbol(next);
              openChartAi();
            }}
          />
        );
      case 'ushalts':
        return <UsHaltsView onSelectSymbol={openChart} />;
      case 'swing':
        return (
          <BuyJudgeView />
        );
      case 'records':
        return <RecordsView currentPrice={displayPrice} />;
      case 'backtest':
        return <BacktestView />;
      case 'rules':
        return <RulesView />;
      case 'ranking':
        return (
          <RankingView
            onOpen={(next, tf) => {
              // 미리보기에서 고른 봉 그대로 메인 차트를 연다 (5분·15분·일·주·월)
              setTimeframe(tf);
              openChart(next);
            }}
          />
        );
      case 'market-brief':
        return <MarketBriefView onSelectSymbol={openChart} />;
      case 'heatmap':
        return (
          <HeatmapView
            onSelectSymbol={openChart}
          />
        );
      case 'calendar':
        return (
          <CalendarView
            onSelectSymbol={openChart}
          />
        );
      /*
       * 비교 화면은 차트를 직접 들고 언마운트한다 (메인 차트와 규칙이 다르다 —
       * 캡처 대상이 아니라 화면 밖에 살려 둘 이유가 없다).
       */
      case 'compare':
        return <CompareView currentSymbol={symbol} />;
      case 'portfolio':
        return (
          <PortfolioView onSelectSymbol={openChart} />
        );
      case 'asset':
        return <AssetView />;
      case 'settings-account':
        return <Settings isMock={isMock} engineDown={engineDown} section="account" />;
      case 'settings-app':
        return <Settings isMock={isMock} engineDown={engineDown} section="app" />;
      case 'settings-changelog':
        return <Changelog />;
      case 'chart':
      default:
        return null; // 차트는 항상 마운트해 두고 아래에서 따로 배치한다.
    }
  };

  /** 관심 목록 패널 — 큰 화면 오른쪽 250 패널과 폰 · 패드 옆 판이 같은 부품 · 같은 함수를 쓴다 */
  const watchPanelProps = {
    currentSymbol: symbol ?? '',
    watch,
    recent,
    compareMode,
    // ✓ 는 **보이는 칸**의 종목만(2개 보기면 ①②). 클릭 동작(toggleCompareSymbol)도 같은 compareLayout 을 본다
    compareSymbols: compareSlots.slice(0, compareLayout).filter((s): s is string => Boolean(s)),
    /*
      어느 화면에서든 종목을 누르면 차트 화면으로 간다(`openChart` · 사용자 결정 2026-10-29) — 모든 탭(관심 · 최근 · 계좌)이 이 하나.
      예외: 비교 화면에서는 클릭이 '비교에 담기/빼기' 다.
      팝업으로 한 번 더 묻지 않는다 — 원클릭으로 담기는 것이 이 화면의 기본 동작이다.
    */
    onSelect: compareMode
      ? (next: string) => {
          const result = toggleCompareSymbol(next);
          if (result === 'full') {
            const n = useAppStore.getState().compareLayout;
            toast.warning(`최대 ${n}개까지 비교 가능합니다`, n === 2 ? '하나를 삭제하거나 4개 보기로 바꾸세요' : '하나를 삭제하고 추가하세요');
          }
        }
      : openChart,
    onRemoveRecent: removeRecent,
    onClearRecent: clearRecent,
    /* 계좌 탭에서 계좌가 없을 때 — 계좌 관리 화면으로 보낸다 */
    onGoToAccounts: () => setPage('portfolio', 'paper'),
  };

  /** 본문(차트 · 종목 탐색 · 그 밖의 화면) — 큰 화면은 그대로, 폰 · 패드는 본문 상자 안에 */
  const layoutBody = (
    <>
        {/*
          차트는 어느 화면에서도 언마운트하지 않는다.
          차트 아래 AI 탭의 '차트 이미지 복사'가 캡처할 대상이 필요하고,
          화면을 오갈 때마다 차트를 다시 만드는 비용도 사라진다.
          숨길 때는 display:none 대신 화면 밖으로 보낸다 — html2canvas 는
          display:none 요소를 캡처하지 못한다.
        */}
        {/*
          종목을 고르기 전에는 차트 자체를 만들지 않는다. 캡처 대상이 필요해서 유지하는
          것이므로, 볼 종목이 없으면 유지할 이유도 없다.
        */}
        {symbol && (
          <div
            className={
              view === 'chart'
                ? 'flex min-h-0 flex-1 flex-col'
                : desk
                  ? 'pointer-events-none fixed left-[-200vw] top-0 flex h-[640px] w-[960px] flex-col'
                  : // 폰 · 패드는 −200vw 가 960 보다 짧아(402 폭이면 −804px) 차트 끝이 화면 왼쪽에 비쳤다 — 고정 거리로 화면 밖에
                    'pointer-events-none fixed left-[-4000px] top-0 flex h-[640px] w-[960px] flex-col'
            }
            aria-hidden={view !== 'chart'}
          >
            {chartView}
          </div>
        )}

        {/* 종목 탐색 — 홈, 그리고 종목 없이 연 차트. 둘 중 보이는 곳 하나만 그린다(시세 폴링이 두 벌이 되지 않게) */}
        {(view === 'home' || (view === 'chart' && !symbol)) && (
          <div className="flex min-h-0 flex-1 flex-col">
            <StockExplorer
              onSelect={openChart}
              watchlist={watchlist}
              watchlistPending={watch.pending}
              recent={recent}
              /* 패널과 **같은 함수**를 넘긴다 — 삭제 로직을 화면마다 만들면 갈라진다 */
              onRemoveWatch={watch.remove}
              onRemoveRecent={removeRecent}
              onClearRecent={() => confirmClearRecent(recent.length, clearRecent)}
            />
          </div>
        )}

        {view !== 'chart' && view !== 'home' && (
          <div className="flex min-h-0 flex-1 flex-col" data-main-content>{mainContent()}</div>
        )}
    </>
  );

  return (
    <TitleBarSlotContext.Provider value={desk ? titleSlot : null}>
    <div className="flex h-full flex-col bg-bg-primary">
      {/* 공통 팝업은 앱 루트에 한 번만 둔다 — 어디서든 스토어로 호출한다 */}
      <ModalHost />
      <ToastHost />
      {/* 관심 목록 서버 동기화 — 첫 확인 팝업과 저장 대기 표시 */}
      <WatchlistSyncModal />
      <SyncIndicator />

      {/* 서버가 옛 코드로 떠 있으면 무엇보다 먼저 알린다 — 그 아래 화면들이 전부 거짓말을 한다 */}
      <VersionMismatchBanner />

      {/* 1280 이상 시황 띠 — 화면 맨 위 한 줄 40 · 오른쪽 한국 시각(v2.89.0 · 테마 9-3 P1). 폰 · 패드는 본문 칸 위(아래) */}
      {desk && <MarketStrip />}

      <div className="flex min-h-0 flex-1">
      {!phone && (
      <SideNav
        page={nav.page}
        group={nav.group}
        onSelectPage={setPage}
        onSelectGroup={setGroup}
        /*
          로고 = 홈 메뉴 = 고른 홈 화면(`goHome` 한 함수). ⚠️ 보던 종목은 지우지 않는다 — 차트는 화면 밖에 그대로 있고(언마운트 금지 원칙),
          「차트」 메뉴를 누르면 보던 종목 차트로 돌아간다.
        */
        onGoHome={() => goHome()}
        onLogout={onLogout}
        pad={layout === 'pad'}
        onOpenWatch={layout === 'pad' ? () => setWatchOpen(true) : undefined}
        onOpenSearch={layout === 'pad' ? () => setSearchOpen(true) : undefined}
      />
      )}

      <div className="relative flex min-w-0 flex-1 flex-col">
        {phone && (
          <MobileTopBar
            heading={pageMeta(view)?.label ?? ''}
            code={view === 'chart' ? symbol : null}
            onMenu={() => setMenuOpen(true)}
            onSearch={() => setSearchOpen(true)}
            onWatch={() => setWatchOpen(true)}
          />
        )}
        {!desk && <MarketStrip />}
        {desk && <DeskTitleBar heading={pageHeading(view)} onSearch={() => setSearchOpen(true)} slotRef={setTitleSlot} />}
        {/* 홈으로 가려는데 홈 화면 설정을 받는 중 — 받으면 그 화면으로 간다 */}
        {/* 읽기만이라 막는 로딩이 아니다 — 불투명 판에 로딩 표시(지나가는 화면을 비치지 않게 · 7절) */}
        {homePending && (
          <div className="absolute inset-0 z-40 bg-bg-primary">
            <LoadingSpinner label="홈 화면을 불러오는 중…" />
          </div>
        )}
        {/*
          종목 헤더 — 차트·AI 분석·비교에서는 늘 떠 있다.
          ⚠️ 계좌·설정·진단·급등·스윙·일정에서는 감춘다 — 계좌는 자체 헤더가 있어 겹치고,
          설정은 종목을 쓰지 않는다. **어느 화면인지는 `types/nav.ts` 가 안다** —
          여기에 화면 이름을 나열하면 새 화면이 생길 때마다 빠뜨린다 (needsSymbol 과 같은 이유).
        */}
        {/* 1280 이상은 종목을 고른 뒤(또는 모의 데이터 안내)만 — 검색칸은 제목 줄로 옮겨 종목이 없으면 이 줄에 남는 것이 없다(v2.89.0) */}
        {!phone && !pageMeta(view)?.hidesSymbolHeader && (!desk || symbol || isMock) && (
        <header className="flex h-12 shrink-0 items-center gap-3 border-b border-border px-3">
          {/*
            검색 입력은 주어진 폭을 채운다 — 헤더에서는 이 래퍼가 폭을 잡는다.
            ⚠️ 키울 때는 **가로로** 키운다. 헤더 높이는 h-12(48px) 고정이라 세로에는 자리가 없고,
            정작 읽기 어려운 것은 긴 종목명이다. 안쪽 입력이 `min-w-0 flex-1` 이라
            래퍼 폭만 바꾸면 입력·버튼이 함께 늘어난다.
            ⚠️ 글씨 +2px 뒤 1280 에서 긴 종목명이 두 줄(「삼성전 / 자」)로 꺾였다 — 높이를 늘리지 않고
            종목명·가격·등락은 줄바꿈 금지, **검색칸이 대신 줄어든다**(최소 14rem). 넓은 화면에서는 w-96.
          */}
          {/* 1280 이상은 이 검색칸 대신 제목 줄 「종목 찾기」(v2.89.0 · P2) — 패드는 그대로 */}
          {!desk && (
          <div className="w-96 min-w-56 shrink">
            <SymbolSearch symbol={symbol ?? ''} onSubmit={searchSymbol} />
          </div>
          )}

          {symbol ? (
            <>
              {/* 종목 해제 — 홈의 탐색 화면으로 돌아간다 */}
              <IconButton
                size="sm"
                icon={X}
                label="종목 선택 해제"
                onClick={() => {
                  clearSymbol();
                  setPage('home');
                }}
              />

              <IconButton size="sm" icon={starIconOf(isWatched)} label={isWatched ? '관심 목록에서 삭제' : '관심 목록에 추가'} aria-pressed={isWatched} onClick={() => toggle(symbol)} />

              {/* 종목명이 먼저다 — 헤더에서 가장 먼저 읽히는 값이어야 한다 */}
              <span className="shrink-0 whitespace-nowrap text-base font-semibold">{stockInfo?.name || symbol}</span>
              {stockInfo?.name && <span className="shrink-0 whitespace-nowrap text-xs text-text-secondary">{symbol}</span>}

              <span className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums">
                {formatPrice(displayPrice, currency)}
              </span>
              {livePrice && (
                <span className={`shrink-0 whitespace-nowrap text-xs tabular-nums ${changeColor(livePrice.change)}`}>
                  {/* 폰 가격 줄과 같은 함수(v2.82.0) */}
                  {priceChangeText(livePrice, currency)}
                </span>
              )}
            </>
          ) : (
            <span className="text-xs text-text-muted">종목을 검색해 선택하세요</span>
          )}

          {isMock && (
            <span className="ml-auto rounded bg-warning/15 px-2 py-1 text-caption text-warning">
              <WarnIcon />모의 데이터 — 서버 설정에서 토스 연결 정보를 넣으면 실시간으로 바뀝니다
            </span>
          )}
        </header>
        )}

        {desk ? layoutBody : <div className={phone ? PHONE_BODY : PAD_BODY} data-layout-body>{layoutBody}</div>}
      </div>

      {desk && <WatchPanel {...watchPanelProps} collapsed={panelCollapsed} onToggleCollapse={() => setPanelCollapsed((v) => !v)} />}
      </div>

      {/* 폰 메뉴 서랍 — SideNav 와 같은 메뉴 데이터 · 같은 이동 함수 */}
      {phone && (
        <NavDrawer
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
          page={nav.page}
          group={nav.group}
          onSelectPage={setPage}
          onSelectGroup={setGroup}
          onLogout={onLogout}
        />
      )}
      {/* 폰 · 패드 관심 목록 옆 판 — 종목을 고르면 닫히고 차트로(비교 화면은 담기 · 빼기만 하고 열어 둠) */}
      {!desk && (
        <Sheet
          open={watchOpen}
          onClose={() => setWatchOpen(false)}
          side="right"
          label="관심 목록"
          heading="관심 목록"
          testId="watch-sheet"
          widthClass="phone:w-[min(85vw,360px)] pad:w-[320px]"
        >
          <WatchPanel
            {...watchPanelProps}
            inSheet
            onSelect={(next) => {
              watchPanelProps.onSelect(next);
              if (!compareMode) setWatchOpen(false);
            }}
            collapsed={!watchOpen}
            onToggleCollapse={() => setWatchOpen(false)}
          />
        </Sheet>
      )}
      {/* [종목 찾기] 창 — 폰 위쪽 막대 · 패드 접힌 메뉴 · 1280 이상 제목 줄(⌘K)이 같은 창 · 같은 함수 */}
      {searchOpen && <SymbolSearchDialog symbol={symbol ?? ''} onSubmit={searchSymbol} onClose={() => setSearchOpen(false)} />}
    </div>
    </TitleBarSlotContext.Provider>
  );
}

/**
 * 로그인 문지기.
 *
 * ⚠️ **로그인 전에는 앱 본체를 마운트하지 않는다.** 마운트해 두면 시세·계좌·관심 목록
 * 폴링이 돌면서 401 만 쏟아진다.
 * ⚠️ 그래서 **"차트는 언마운트하지 않는다" 원칙의 유일한 예외**가 여기다 —
 * 그 원칙은 *로그인한 상태 안에서* 화면을 옮길 때의 이야기다.
 * 보던 종목·메뉴는 `appStore` 에 남아 있으므로 다시 로그인하면 그대로 돌아온다.
 */
export default function App() {
  const { state, notConfigured, onLoggedIn, logout } = useAuth();

  if (state === 'checking') {
    // 잠깐이지만 빈 화면보다 낫다 — 로그인 화면이 번쩍이는 것도 막는다.
    return (
      <div className="flex h-full items-center justify-center bg-bg-primary">
        <p className="text-xs text-text-muted">확인 중…</p>
      </div>
    );
  }

  if (state === 'out') {
    return (
      <div className="h-full bg-bg-primary">
        {notConfigured && (
          <div className="border-b border-warning/40 bg-warning/10 px-4 py-2 text-center text-xs text-warning">
            비밀번호가 아직 정해지지 않았습니다 — 서버 설정에서 정합니다
          </div>
        )}
        <LoginScreen onSuccess={onLoggedIn} />
      </div>
    );
  }

  return <AppBody onLogout={logout} />;
}
