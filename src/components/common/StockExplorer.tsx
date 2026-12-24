import { CARD, CARD_PAD, CARD_PRESS } from '../ui/tokens';
import { useEffect, useMemo, useState } from 'react';
import { ListRemoveButton, RemoveAllButton, Button } from '../ui';
import { usePaperAccounts } from '../../hooks/usePaperTrading';
import type { PaperPositionValued } from '../../types/paper';
import type { Quote } from '../../types/toss';
import { useQuotes } from '../../hooks/useQuotes';
import { SkeletonCards } from './SkeletonLoader';
import SymbolSearch from './SymbolSearch';
import { useLayoutMode } from '../../hooks/useLayoutMode';
import { useStockNames } from '../../hooks/useStockNames';
import { changeColor, formatPercent, formatPrice } from '../../utils/formatters';
import { STALE_QUOTE_TIP } from './quoteText';

interface Props {
  onSelect: (symbol: string) => void;
  watchlist: string[];
  /** 관심 목록을 서버에서 받기 전(이 기기 목록이 빔) — 「비어 있습니다」 대신 카드 뼈대 */
  watchlistPending?: boolean;
  recent: string[];
  /*
    ⚠️ 삭제 로직을 여기서 만들지 않는다 — `useWatchlist().remove` ·
    `useRecentSymbols().remove` 를 그대로 받는다. 두 벌로 만들면 패널과 갈라진다.
  */
  onRemoveWatch?: (symbol: string) => void;
  onRemoveRecent?: (symbol: string) => void;
  onClearRecent?: () => void;
}

/** 처음 열었을 때 고를 만한 미국 대표 종목 */
const POPULAR = ['AAPL', 'NVDA', 'TSLA', 'MSFT', 'AMZN', 'META', 'GOOGL', 'AMD', 'NFLX'];

/**
 * 한 번에 보여 줄 카드 수 — **3열 기준 2줄**이다.
 *
 * 관심 종목은 상한이 없어 담은 만큼 전부 홈에 나왔고(최근도 20개면 7줄이다),
 * 화면을 한참 내려야 아래 섹션이 보였다. 나머지는 `더 보기` 로 펼친다.
 * ⚠️ 인기 종목(9개 고정)은 제한하지 않는다 — 원래 두 줄 조금 넘는 고정 목록이다.
 */
const PREVIEW_COUNT = 6;

const EXPANDED_KEY = 'alphascope.explorerExpanded';

/** 펼친 섹션 이름 집합 — localStorage 접근은 막힐 수 있어 전부 try/catch 로 감싼다 */
function readExpanded(): string[] {
  try {
    const raw = localStorage.getItem(EXPANDED_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * 종목 탐색 홈.
 *
 * 앱을 열면 임의의 종목이 아니라 이 화면에서 시작한다 — 무엇을 보고 있는지가
 * 내 선택이어야 한다. 인기·관심·보유·최근을 한 화면에 모아 바로 진입하게 한다.
 */
export default function StockExplorer({
  onSelect,
  watchlist,
  watchlistPending = false,
  recent,
  onRemoveWatch,
  onRemoveRecent,
  onClearRecent,
}: Props) {
  const [holdings, setHoldings] = useState<PaperPositionValued[]>([]);
  const [expanded, setExpanded] = useState<string[]>(readExpanded);
  /** 1280 이상은 가운데 검색칸 대신 제목 줄 「종목 찾기」(v2.89.0 · 테마 9-3 P2) — 폰 · 패드는 그대로 */
  const desk = useLayoutMode() === 'desk';

  const toggleSection = (title: string) =>
    setExpanded((prev) => {
      const next = prev.includes(title) ? prev.filter((t) => t !== title) : [...prev, title];
      try {
        localStorage.setItem(EXPANDED_KEY, JSON.stringify(next));
      } catch {
        /* 저장이 막혀도 이번 화면에서는 펼쳐진다 */
      }
      return next;
    });

  /** 그 섹션이 실제로 그리는 종목 — 접혀 있으면 앞 6개까지다 */
  const shownOf = (title: string, symbols: string[], limited: boolean) =>
    limited && !expanded.includes(title) ? symbols.slice(0, PREVIEW_COUNT) : symbols;
  /*
   * 어느 계좌의 보유인지는 **공유 상태**가 정한다 — 여기서 목록을 따로 받아 고르면
   * 다른 화면에서 계좌를 바꿨을 때 이 화면만 옛 계좌를 본다.
   */
  const { selectedId: accountId } = usePaperAccounts();

  // 모의투자 보유 종목 — 계좌가 없으면 그냥 비워 둔다.
  /** 보유 종목을 받는 중 — 받기 전에는 섹션을 카드 뼈대로 둔다 */
  const [holdingsLoading, setHoldingsLoading] = useState(false);
  useEffect(() => {
    if (!accountId) {
      setHoldings([]);
      return;
    }
    let cancelled = false;
    setHoldingsLoading(true);
    const load = async () => {
      try {
        const data = await fetch(`/api/paper/positions?accountId=${accountId}`).then((r) =>
          r.json(),
        );
        if (!cancelled) setHoldings(data.positions ?? []);
      } catch {
        // 모의투자를 안 쓰는 사용자도 있다 — 조용히 넘어간다.
      } finally {
        if (!cancelled) setHoldingsLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [accountId]);

  const held = holdings.map((h) => h.symbol);
  /*
   * ⚠️ 시세·이름은 **여기서 한 번만** 받는다.
   * 섹션마다 폴러를 두면 인기·관심·보유·최근이 각자 1초 간격으로 돌아, 섹션에 겹쳐 있는
   * 종목(AAPL 은 보통 셋에 동시에 있다)을 초당 여러 번 받는다 —
   * 「같은 데이터를 두 번 받지 않는다」 원칙(docs/rules/architecture.md)에 어긋난다.
   */
  /*
   * ⚠️ **접혀서 보이지 않는 카드의 시세는 받지 않는다.**
   * 관심 목록이 30개여도 화면에 6장만 보이면 6장치만 받는다 —
   * 「접힌 폴더는 폴링하지 않는다」(관심 목록 패널)와 같은 원칙이다.
   */
  const allSymbols = useMemo(
    () =>
      [
        ...new Set([
          ...POPULAR,
          ...shownOf('관심 종목', watchlist, true),
          ...shownOf('보유 종목 (모의투자)', held, true),
          ...shownOf('최근 조회', recent, true),
        ]),
      ],
    // held 는 매 렌더 새 배열이라 내용으로 의존성을 만든다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [watchlist.join(','), held.join(','), recent.join(','), expanded.join(',')],
  );
  const quotes = useQuotes(allSymbols);
  const names = useStockNames(allSymbols);

  const section = (
    title: string,
    symbols: string[],
    options: {
      empty?: string;
      /** 처음 받는 중 — 카드 모양 뼈대(공통 13절) */
      loading?: boolean;
      /** 삭제 가능한 섹션만 넘긴다 — 인기(고정 목록)·보유(실제 포지션)에는 주지 않는다 */
      onRemove?: (symbol: string) => void;
      removeLabel?: string;
      /** 최근 조회처럼 통째로 비울 수 있는 섹션만 */
      onClear?: () => void;
      /** 2줄까지만 보여 주고 나머지는 `더 보기` 로 — 인기 종목(고정 9개)에는 주지 않는다 */
      limited?: boolean;
    } = {},
  ) => {
    const limited = options.limited ?? false;
    const shown = shownOf(title, symbols, limited);
    const hidden = symbols.length - shown.length;
    const isOpen = expanded.includes(title);
    if (!symbols.length && options.loading) {
      return (
        <section key={title} className="space-y-2" role="status" aria-label={`${title} 불러오는 중`}>
          <h3 className="text-xs font-medium text-text-secondary">{title}</h3>
          <SkeletonCards count={3} className="grid-cols-2 sm:grid-cols-3" />
        </section>
      );
    }
    if (!symbols.length) {
      return options.empty ? (
        <section key={title} className="space-y-2">
          <h3 className="text-xs font-medium text-text-secondary">{title}</h3>
          <p className="text-caption text-text-muted">{options.empty}</p>
        </section>
      ) : null;
    }
    return (
      <section key={title} className="space-y-2">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-medium text-text-secondary">{title}</h3>
          {options.onClear && (
            <RemoveAllButton onClick={options.onClear} className="ml-auto" />
          )}
        </div>
        <SymbolGrid
          symbols={shown}
          quotes={quotes}
          nameOf={names}
          onSelect={onSelect}
          onRemove={options.onRemove}
          removeLabel={options.removeLabel}
        />
        {limited && (hidden > 0 || isOpen) && (
          <Button variant="secondary" size="sm"
            onClick={() => toggleSection(title)}
            className="w-full">
            {isOpen ? '접기' : `더 보기 (+${hidden})`}
          </Button>
        )}
      </section>
    );
  };

  return (
    // 화면 폭을 꽉 채운다. 가운데 검색칸 하나만 읽기 폭 상한(max-w-md)
    <div className="flex h-full min-h-0 flex-col overflow-y-auto p-4">
      <div className="w-full space-y-6">
        {!desk && (
        <div className="space-y-3 text-center">
          <h2 className="text-base font-semibold text-text-primary">종목을 검색하세요</h2>
          <p className="text-xs text-text-muted">
            한글 종목명으로도 찾을 수 있습니다 (예: 삼성전자, 애플)
          </p>
          {/* design-lint-ignore: 화면 가운데 검색칸 하나 — 읽기 폭 상한(화면 자체는 폭을 꽉 채운다) */}
          <div className="mx-auto max-w-md">
            <SymbolSearch symbol="" onSubmit={onSelect} />
          </div>
        </div>
        )}

        {section('인기 종목', POPULAR)}
        {section('관심 종목', watchlist, {
          loading: watchlistPending,
          empty: '관심 목록이 비어 있습니다. 종목 화면의 별 아이콘으로 추가해 보세요.',
          onRemove: onRemoveWatch,
          removeLabel: '관심 목록에서 삭제 (모든 폴더)',
          limited: true,
        })}
        {/* 보유는 실제 모의투자 포지션이다 — 여기 삭제를 두면 매도로 오해한다 */}
        {section('보유 종목 (모의투자)', held, { limited: true, loading: holdingsLoading })}
        {section('최근 조회', recent, {
          onRemove: onRemoveRecent,
          removeLabel: '최근 조회에서 삭제',
          // 다시 보면 저절로 쌓이는 기록이라 확인창 없이 지운다 (패널의 삭제와 같은 규칙).
          onClear: onClearRecent,
          limited: true,
        })}
      </div>
    </div>
  );
}

/**
 * 종목 카드 묶음 — **순수 표시 컴포넌트다.**
 * 시세·이름 조회는 부모가 전 섹션을 합쳐 한 번만 한다 (여기서 받으면 섹션 수만큼 폴러가 는다).
 */
function SymbolGrid({
  symbols,
  quotes,
  nameOf,
  onSelect,
  onRemove,
  removeLabel,
}: {
  symbols: string[];
  quotes: Record<string, Quote | undefined>;
  nameOf: (symbol: string) => string | null | undefined;
  onSelect: (s: string) => void;
  /** 없으면 삭제 버튼 없이 그린다 */
  onRemove?: (symbol: string) => void;
  removeLabel?: string;
}) {
  /**
   * 폰 · 패드(v2.85.0 · 점검 92 · 100): 카드 오른쪽 위에 겹쳐 둔 [×] 의 누르는 칸(44)이 카드 단추와 겹쳤다 —
   * 손가락 화면은 [×] 를 카드 오른쪽 따로 칸(44)에 둔다(같은 바탕 · 카드를 누르면 차트 · [×] 는 삭제만). 1280 은 그대로.
   */
  const touch = useLayoutMode() !== 'desk';
  return (
    <div className="grid grid-cols-2 gap-(--space-card-gap) sm:grid-cols-3">
      {symbols.map((symbol) => {
        const quote = quotes[symbol];
        const rate = quote?.changeRate ?? null;
        const tone = changeColor(rate, 2, { none: 'text-text-muted' });

        return (
          /*
            ⚠️ 카드 안에 삭제 버튼을 넣지 않는다 — 버튼 중첩은 HTML 규칙 위반이고, 클릭이
            겹쳐 지우려다 차트로 넘어간다. 관심 목록 패널과 같은 구조다
            (wrapper + 카드 버튼 + 삭제 버튼).
          */
          <div key={symbol} className={touch ? 'flex rounded-card bg-bg-secondary' : 'relative'} data-explore-card={touch ? symbol : undefined}>
          <button
            type="button"
            onClick={() => onSelect(symbol)}
            className={
              touch
                ? `flex min-w-0 flex-1 flex-col items-start gap-(--space-card-line) rounded-card ${CARD_PAD} text-left phone:pr-0 ${CARD_PRESS}`
                : `flex h-full w-full flex-col items-start gap-(--space-card-line) text-left ${CARD} ${CARD_PRESS} ${
                    // 긴 이름이 휴지통 밑으로 들어가지 않게 자리를 비운다.
                    onRemove ? 'pr-10' : ''
                  }`
            }
          >
            {/* 폰: 이름 옆에 티커가 안 들어가면 티커를 다음 줄로 — 짧은 이름이 말줄임되지 않게 · 이름만으로 넘치면 말줄임 */}
            <span className="flex min-w-0 max-w-full items-baseline gap-1.5 phone:flex-wrap phone:gap-y-0">
              <span className="truncate text-sm font-semibold text-text-primary">
                {nameOf(symbol) || symbol}
              </span>
              {nameOf(symbol) && (
                <span className="shrink-0 text-caption text-text-secondary">{symbol}</span>
              )}
            </span>
            {/* 포맷은 formatters 한 곳을 쓴다 — 여기서 따로 만들면 관심 목록은
                "$319.70", 탐색 화면은 "319.7" 처럼 같은 값이 다르게 보인다. */}
            <span
              className="text-sm tabular-nums text-text-secondary"
              data-tip={quote?.stale ? STALE_QUOTE_TIP : undefined}
            >
              {quote?.price != null
                ? `${quote.stale ? '· ' : ''}${formatPrice(quote.price, quote.currency)}`
                : '—'}
            </span>
            <span className={`text-caption tabular-nums ${tone}`}>{formatPercent(rate)}</span>
          </button>

          {onRemove && touch && (
            <span className="flex w-11 shrink-0 items-center justify-center">
              <ListRemoveButton onClick={() => onRemove(symbol)} name={nameOf(symbol) || symbol} label={removeLabel ?? '목록에서 삭제'} />
            </span>
          )}
          {onRemove && !touch && (
            /* ⚠️ 항상 보인다 — 목록에서 삭제(×, 확인 창 없음 — 공통 동작 규칙) */
            <ListRemoveButton
              onClick={() => onRemove(symbol)}
              name={nameOf(symbol) || symbol}
              label={removeLabel ?? '목록에서 삭제'}
              className="absolute right-1.5 top-1.5"
            />
          )}
          </div>
        );
      })}
    </div>
  );
}
