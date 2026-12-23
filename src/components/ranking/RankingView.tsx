import { formatTime } from '../../utils/dateFormat';
import { PANEL_PAD, TABLE_NAME_COL, TABLE_NUM_COL, TABLE_NUM_GAP } from '../ui/tokens';
import { InfoTip, Segmented, Button, IconButton, PageTitle } from '../ui';
import { starIconOf } from '../ui/StarIcon';
import { useCallback, useEffect, useRef, useState } from 'react';
import StockName from '../common/StockName';
import { useWatchlist } from '../../hooks/useWatchlist';
import { useAppStore } from '../../store/appStore';
import {
  LIVE_RANKING_KINDS,
  type LiveRankingKind,
  type LiveRankingMarket,
  type LiveRankingResponse,
  type LiveRankingRow,
} from '../../types/ranking';
import { changeColor, formatCompact, formatCompactMoney, formatPercent, formatPrice } from '../../utils/formatters';
import RankingPreview, { isPreviewTimeframe, type PreviewTimeframe } from './RankingPreview';
import { marketByKstTime } from '../../utils/marketDate';
import ScrollTable from '../ui/ScrollTable';
import { useLayoutMode, useTouchScreen } from '../../hooks/useLayoutMode';
import { panVerb } from '../chart/panVerb';
import LoadError from '../ui/LoadError';

/**
 * 📶 실시간 순위 — 토스 거래대금·거래량·상승률·하락률 상위 100(`/api/rankings/live`, 서버 30초 캐시).
 *
 * - 화면이 보일 때만 30초마다 다시 받는다(숨은 탭 정지, 돌아오면 즉시 한 번).
 * - 위 = 미리보기(본문 칸 높이의 `PREVIEW_HEIGHT` 40% — 낮은 화면에서는 차트 칸 최소 200px `PREVIEW_CHART_MIN_H` 까지 커짐) · 아래 = 목록(나머지, 자기 칸 안에서 스크롤 — 차트는 위에 그대로).
 * - **폰**(사용자 결정 2026-12-23): 화면 전체를 위아래로 한 번에 민다 — 위 미리보기(차트 최소 높이 고정) → 목록 전부(안쪽 세로 스크롤 없음) → 고정 문구.
 *   한 화면 높이에 셋을 나누면 사파리(주소창 · 도구 막대)에서 목록이 0 에 가까워지고 미리보기가 고정 문구 위로 넘쳤다. 패드 · 1280 이상은 위 줄 그대로.
 * - 행에 마우스를 **150ms** 올리면 위 고정 패널에 미리보기. 마우스가 목록을 떠나도 마지막 종목을 둔다(깜빡임 방지).
 *   키보드 ↑↓ 로 옮겨도 바뀌고, Enter·행 클릭·[차트로 열기]는 **미리보기에서 고른 봉 그대로** 메인 차트를 연다.
 * - ⚠️ 보기 전용이다. 순위는 매수 신호가 아니다 — 급등 다음 날 추격은 이 앱의 진단에서 불리했다(하단 고정 문구).
 */

const REFRESH_MS = 30_000;
const HOVER_MS = 150;
const FIRST_PAGE = 50;
/** 위 미리보기 높이 = 본문 칸(목록 + 미리보기) 높이의 40% — 목록은 나머지(flex-1). 비율은 여기 한 곳 */
const PREVIEW_HEIGHT = 'basis-[40%]';

export default function RankingView({ onOpen }: { onOpen: (symbol: string, timeframe: PreviewTimeframe) => void }) {
  // 열 때마다 한국 시간으로 고른다(08:00 ~ 미국 프리장 시작(서머타임 17:00 · 아니면 18:00) 국내, 그 밖 미국) — 직접 바꾸면 이 화면에 있는 동안만 유지
  /** 폰 · 패드(v2.85.0 · 점검 90 · 98): 고르기 줄이 꺾일 때 줄 사이 24 · 표 줄 44 — 누르는 칸(44)이 위아래로 겹치지 않게. 1280 은 그대로 */
  const mode = useLayoutMode();
  const touch = mode !== 'desk';
  const phone = mode === 'phone';
  const touchScreen = useTouchScreen();
  const [market, setMarket] = useState<LiveRankingMarket>(() => marketByKstTime());
  const [kind, setKind] = useState<LiveRankingKind>('amount');
  const [data, setData] = useState<LiveRankingResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [preview, setPreview] = useState<LiveRankingRow | null>(null);
  const [active, setActive] = useState(-1);
  const chartTf = useAppStore((s) => s.timeframe);
  const [previewTf, setPreviewTf] = useState<PreviewTimeframe>(() => (isPreviewTimeframe(chartTf) ? chartTf : '1d'));
  const { watchlist, add } = useWatchlist();
  const sequence = useRef(0);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const mine = ++sequence.current;
    try {
      const r = await fetch(`/api/rankings/live?market=${market}&kind=${kind}`);
      const payload = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(payload.error ?? `요청 실패 (${r.status})`);
      if (mine === sequence.current) {
        setData(payload as LiveRankingResponse);
        setError(null);
      }
    } catch (e) {
      if (mine === sequence.current) setError((e as Error).message);
    }
  }, [market, kind]);

  // 처음 + 30초마다 — 숨은 탭에서는 쉬고, 다시 보이면 곧바로 한 번
  useEffect(() => {
    setData(null);
    // 이전 오류도 지운다 — 남아 있으면 새 순위를 받는 동안 「불러오는 중…」 대신 옛 오류만 보인다
    setError(null);
    setActive(-1);
    setPreview(null);
    void load();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, REFRESH_MS);
    const onVisible = () => document.visibilityState === 'visible' && void load();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load]);

  useEffect(() => () => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
  }, []);

  const rows = data ? (showAll ? data.rows : data.rows.slice(0, FIRST_PAGE)) : [];

  /*
    첫 미리보기 — 순위가 처음 오면·종류·시장을 바꾸면 1위를 바로 미리 본다(빈 미리보기로 두지 않는다).
    30초 새로고침에는 보던 종목을 지킨다 — 순위가 바뀌어도 그 종목 줄을 다시 강조하고 값만 새것으로,
    목록(보이는 줄)에서 사라졌으면 1위로. 위 effect 가 종류·시장 변경 때 preview 를 비우므로 「비어 있음」 = 첫 도착이다.
  */
  useEffect(() => {
    if (!data || !rows.length) return;
    const index = preview ? rows.findIndex((r) => r.symbol === preview.symbol) : -1;
    const next = index >= 0 ? index : 0;
    setActive(next);
    setPreview(rows[next]);
    // preview 는 여기서 바꾸므로 의존성에 넣지 않는다(넣으면 자기 자신을 다시 부른다). rows 는 data·showAll 에서 나온다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, showAll]);
  const open = (symbol: string) => onOpen(symbol, previewTf);

  const hover = (row: LiveRankingRow, index: number) => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => {
      setPreview(row);
      setActive(index);
    }, HOVER_MS);
  };
  // 목록을 떠나도 미리보기는 그대로 — 대기 중인 타이머만 끊는다
  const leave = () => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
  };

  // Enter(차트 열기)는 목록 자신에 초점이 있을 때만 — 안의 버튼(관심 별 · 더 보기)에서 누른 Enter 는 그 버튼의 몫이다(막지 않으면 차트까지 열린다)
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!rows.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = Math.max(0, Math.min(rows.length - 1, active + (e.key === 'ArrowDown' ? 1 : -1)));
      setActive(next);
      setPreview(rows[next]);
      listRef.current?.querySelector(`[data-index="${next}"]`)?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter' && e.target === e.currentTarget && active >= 0 && rows[active]) {
      open(rows[active].symbol);
    }
  };

  const valueLabel = kind === 'volume' ? '거래량' : '거래대금';

  return (
    <div className={`flex h-full flex-col ${phone ? 'overflow-y-auto ' : ''}${PANEL_PAD}`}>
      {/* 제목 줄 / 고르기 줄을 나눈다 (디자인 규칙 7) */}
      <PageTitle className="shrink-0 pb-2 text-base font-semibold text-text-primary">실시간 순위</PageTitle>
      <header className={`mb-2 flex shrink-0 flex-wrap items-center ${touch ? 'gap-x-2 gap-y-6' : 'gap-2'}`}>
        <Segmented
          label="시장"
          value={market}
          onChange={setMarket}
          options={[
            { value: 'us', label: '미국' },
            { value: 'kr', label: '국내' },
          ]}
        />
        <Segmented label="순위 종류" value={kind} onChange={setKind} options={LIVE_RANKING_KINDS.map((k) => ({ value: k.id, label: k.label }))} />
        {data && (
          <span className="flex items-center gap-1 text-caption text-text-muted">
            {data.rankedAt
              ? `${formatTime(data.rankedAt)} 기준`
              : '기준 시각 없음'}
            {/* 긴 설명은 정보 아이콘으로 (디자인 규칙 6) */}
            <InfoTip>
              {data.duration === 'realtime' ? '실시간 순위입니다.' : '오늘 등락 기준입니다(토스가 실시간 상승·하락률을 주지 않습니다).'} 30초마다 새로고침합니다(화면을 볼 때만).
              {data.rankedAt && ` 기준 시각 ${formatTime(data.rankedAt)}.`}
            </InfoTip>
          </span>
        )}
      </header>

      {error && (
        <LoadError className="mb-2" onRetry={() => void load()}>
          {error}
        </LoadError>
      )}

      <div className={phone ? 'flex shrink-0 flex-col gap-2' : 'flex min-h-0 flex-1 flex-col gap-2'}>
        {/*
          위 = 미리보기(머리 · 범례 · 차트 · 아래 안내 통째로) — 목록을 스크롤해도 그대로.
          높이 = 40% 와 「차트 칸 최소 높이(PREVIEW_CHART_MIN_H) + 머리 · 범례 · 안내」 중 큰 쪽 — min-h-0 을 두지 않아야 안쪽 최소 높이가 올라온다
        */}
        <div className={phone ? 'flex min-w-0 shrink-0' : `flex min-w-0 shrink-0 grow-0 ${PREVIEW_HEIGHT}`}>
          <div className="flex w-full flex-col">
            <RankingPreview row={preview} pending={!data && !error} timeframe={previewTf} onTimeframeChange={setPreviewTf} />
          </div>
        </div>

        {/* 아래 = 목록(나머지 높이 · 폰은 줄 수만큼) */}
        <ScrollTable pin={3}
          ref={listRef}
          tabIndex={0}
          onKeyDown={onKeyDown}
          onMouseLeave={leave}
          className={`${phone ? 'min-w-0 shrink-0' : 'min-h-0 min-w-0 flex-1 basis-0 overflow-y-auto'} rounded-xl bg-bg-secondary outline-none focus-visible:ring-1 focus-visible:ring-accent`}
          aria-label="순위 목록 — ↑↓ 로 옮기고 Enter 로 차트 열기"
        >
          <table className="w-full text-xs">
            <thead className="sticky top-0 z-[1] bg-bg-secondary text-caption text-text-muted">
              <tr className="border-b border-border/50">
                <th className="w-10 min-w-10 py-2.5 pl-2 pr-1 text-right font-normal">순위</th>
                <th className="w-8 min-w-8" />
                <th className={`${TABLE_NAME_COL} px-2 text-left font-normal`}>종목</th>
                {/*
                  숫자 열 = 내용 폭 + 고정 여백, 남는 폭은 종목 칸(기준표 「표」). 고정 폭은 내용보다 넓어
                  1280 에서 종목명이 더 많이 말줄임된다(종목 칸이 w-full 이라 이름 칸이 0 에 가깝게 줄지 않는다).
                */}
                <th className={`${TABLE_NUM_COL} ${TABLE_NUM_GAP} text-right font-normal`}>현재가</th>
                <th className={`${TABLE_NUM_COL} ${TABLE_NUM_GAP} text-right font-normal`}>등락률</th>
                <th className={`${TABLE_NUM_COL} ${TABLE_NUM_GAP} pr-3 text-right font-normal`}>{valueLabel}</th>
              </tr>
            </thead>
            <tbody>
              {!data && !error && (
                <tr>
                  <td colSpan={6} className="p-4 text-center text-caption text-text-muted">
                    불러오는 중…
                  </td>
                </tr>
              )}
              {data && !data.rows.length && (
                <tr>
                  <td colSpan={6} className="p-4 text-center text-caption text-text-muted">
                    {data.mock ? '모의 데이터 모드에서는 순위가 없습니다.' : '순위가 비어 있습니다.'}
                  </td>
                </tr>
              )}
              {rows.map((row, index) => {
                const watched = watchlist.includes(row.symbol);
                return (
                  <tr
                    key={row.symbol}
                    data-index={index}
                    onMouseEnter={() => hover(row, index)}
                    onClick={() => open(row.symbol)}
                    className={`cursor-pointer border-b border-border/30 transition-colors hover:bg-bg-tertiary/60 ${
                      active === index ? 'bg-bg-tertiary' : ''
                    }${touch ? ' h-11' : ''}`}
                  >
                    <td className="py-2.5 pl-2 pr-1 text-right tabular-nums text-text-muted">{row.rank}</td>
                    <td className="text-center">
                      {/* 담긴 별은 누를 것이 없다 — disabled(흐리게) 대신 aria-disabled 로 둔다(채운 노랑 별을 흐리지 않게) */}
                      <IconButton
                        icon={starIconOf(watched)}
                        label={watched ? '관심 종목' : '관심 목록에 추가'}
                        aria-label={watched ? `${row.symbol} 관심 종목` : `${row.symbol} 관심 목록에 추가`}
                        aria-disabled={watched || undefined}
                        data-tip-side="right"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!watched) add(row.symbol);
                        }}
                        className="align-middle aria-disabled:cursor-default"
                      />
                    </td>
                    <td className="max-w-0 overflow-hidden whitespace-nowrap px-2">
                      {/* flex 상자로 폭을 묶어야 이름 쪽 truncate(…)가 먹는다 */}
                      <div className="flex min-w-0">
                        <StockName symbol={row.symbol} name={row.name ?? undefined} size="sm" className="text-text-primary" />
                      </div>
                    </td>
                    <td className="px-2 text-right tabular-nums text-text-primary">
                      {row.price != null ? formatPrice(row.price, row.currency) : '—'}
                    </td>
                    <td className={`px-2 text-right tabular-nums ${row.changeRate != null ? changeColor(row.changeRate) : ''}`}>
                      {formatPercent(row.changeRate)}
                    </td>
                    <td className="pr-3 text-right tabular-nums text-text-secondary">
                      {kind === 'volume' ? formatCompact(row.tradingVolume) : formatCompactMoney(row.tradingAmount, row.currency)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {data && data.rows.length > FIRST_PAGE && (
            <Button variant="secondary" size="sm"
              onClick={() => setShowAll((v) => !v)}
              // 폰 아래 8: 누르는 칸 44 가 목록 상자 밖으로 나가면 상자가 안에서 8px 밀려, 목록 위에서 민 손짓이 화면으로 가지 않는다
              className={phone ? 'my-2 w-full' : touch ? 'mt-2 w-full' : 'w-full'}>
              {showAll ? '50위까지만 보기' : `더 보기 (+${data.rows.length - FIRST_PAGE})`}
            </Button>
          )}
        </ScrollTable>
      </div>

      {/* ⚠️ 고정 문구 — 지우지 않는다. 조작법만 정보 아이콘으로 */}
      <p className="mt-2 flex shrink-0 items-center gap-1 text-caption text-text-secondary">
        순위는 둘러보기용입니다. 급등 다음 날 추격 매수는 이 앱의 과거 진단에서 불리했습니다.
        {/* 손가락 화면은 키 안내를 빼고 「밀면」(테마 9-1 R9 · 손짓 이름은 `chart/panVerb` 한 곳) */}
        <InfoTip label="조작법">
          {touchScreen
            ? `행을 누르면 미리보기에서 고른 봉으로 차트를 엽니다. 미리보기 차트를 왼쪽 끝까지 ${panVerb(true)} 옛날 봉을 이어 받습니다.`
            : `행을 누르거나 Enter 를 누르면 미리보기에서 고른 봉으로 차트를 엽니다. ↑↓ 로 행을 옮깁니다. 미리보기 차트를 왼쪽 끝까지 ${panVerb(false)} 옛날 봉을 이어 받습니다.`}
        </InfoTip>
      </p>
    </div>
  );
}
