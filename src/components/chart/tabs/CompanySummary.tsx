import { useLastTab } from '../../../hooks/useLastTab';
import { PANEL_PAD, PANEL_X } from '../../ui/tokens';
import type { Candle } from '../../../types/toss';
import { useFundamentals, usePeers } from '../../../hooks/useCompany';
import { Skeleton, SkeletonCards } from '../../common/SkeletonLoader';
import FinancialStatements from '../../company/FinancialStatements';
import SectorComparison from '../../company/SectorComparison';
import { formatCompactMoney, formatPrice, formatNumber } from '../../../utils/formatters';
import { currencyOfSymbol, isKrSymbol } from '../../../utils/market';
import { industryKo, sectorKo } from '../../../data/sectors';
import { displayPeg, hidesPeg } from '../../../types/company';
import StockName from '../../common/StockName';
import InfoTip from '../../ui/InfoTip';
import Tabs from '../../ui/Tabs';
import LoadError from '../../ui/LoadError';

/**
 * 차트 하단의 기업정보 요약.
 *
 * 지표 24개를 한 화면에 펼치면 좁은 하단 탭에서는
 * 스크롤만 길어진다. 여기서는 **매매 판단에 바로 쓰는 값**만 남기고, 재무제표·동종업계는
 * 같은 컴포넌트를 서브탭으로 재사용한다. 서버 캐시(24시간)를 그대로 타므로
 * 전체 화면을 오가도 다시 부르지 않는다.
 */

type SubTab = 'basic' | 'statements' | 'peers';

const SUB_TABS: { id: SubTab; label: string }[] = [
  { id: 'basic', label: '기본정보' },
  { id: 'statements', label: '재무제표' },
  { id: 'peers', label: '동종업계' },
];

function ratio(value: number | null | undefined): string {
  return value == null || !Number.isFinite(value) ? '—' : formatNumber(value * 100, 2, '%');
}

function fixed(value: number | null | undefined, digits = 2): string {
  return value == null || !Number.isFinite(value) ? '—' : formatNumber(value, digits);
}

/** 업종 중앙값 — 이상치에 덜 흔들리도록 평균 대신 중앙값을 쓴다 (SectorComparison 과 같은 방침) */
function median(values: (number | null)[]): number | null {
  const sorted = values.filter((v): v is number => v != null && Number.isFinite(v)).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

const PEG_INFO = 'PER 을 이익 성장률로 나눈 값입니다. 1보다 낮으면 성장에 비해 싸다고 봅니다. 성장률이 예상값이라 틀릴 수 있습니다.';
const PEG_KR = '국내 종목은 믿을 만한 PEG 값이 없어 보이지 않습니다.';

function Metric({ label, value, note, info }: { label: string; value: string; note?: string; info?: string }) {
  return (
    <div className="rounded-md bg-bg-tertiary/60 p-3">
      <dt className="flex items-center gap-1 whitespace-nowrap text-caption text-text-muted">
        {label}
        {info && <InfoTip label={`${label} 설명`}>{info}</InfoTip>}
      </dt>
      <dd className="mt-1 text-sm font-medium tabular-nums break-keep">{value}</dd>
      {note && <p className="mt-0.5 text-caption text-text-muted">{note}</p>}
    </div>
  );
}

export default function CompanySummary({
  symbol,
  candles,
}: {
  symbol: string;
  candles: Candle[];
}) {
  const [tab, setTab] = useLastTab<SubTab>('company', SUB_TABS.map((t) => t.id), 'basic');
  const { data, loading, error } = useFundamentals(symbol, true);
  // 기업 정보를 받은 뒤에 동종업계를 부른다 (섹터를 알아야 비교 대상이 정해진다).
  const peers = usePeers(symbol, tab === 'peers' && Boolean(data));

  // 52주 고저는 이미 받아 둔 캔들에서 낸다 — 이 값 때문에 따로 조회하지 않는다.
  const window = candles.slice(-252);
  const high52 = window.length ? Math.max(...window.map((c) => c.high)) : null;
  const low52 = window.length ? Math.min(...window.map((c) => c.low)) : null;

  const header = (
    <div className={`shrink-0 ${PANEL_X}`}>
      <Tabs items={SUB_TABS} value={tab} onChange={setTab} size="sm" label="기업정보 하위 탭" />
    </div>
  );

  if (loading) {
    return (
      <div className="flex h-full flex-col">
        {header}
        <div className={`space-y-2 ${PANEL_PAD}`}>
          <Skeleton className="h-4 w-56" />
          <SkeletonCards count={4} className="grid-cols-2 md:grid-cols-4" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full flex-col">
        {header}
        <div className={PANEL_PAD}>
          <LoadError>기업 정보를 불러오지 못했습니다</LoadError>
          <p className="mt-1 text-caption text-text-secondary">{error}</p>
        </div>
      </div>
    );
  }

  if (!data) return <div className="flex h-full flex-col">{header}</div>;

  const { profile, valuation, profitability, dividend } = data;
  const peerPer = median(peers.data?.map((p) => p.per) ?? []);
  const kr = isKrSymbol(symbol);
  const peg = displayPeg(symbol, valuation);
  /**
   * 국내 종목은 yfinance 가 PER·PBR·EPS 를 주지 않는다(2026-10-08 005930.KS·000660.KS 확인 — trailingPE·priceToBook·trailingEps·bookValue 가 모두 null).
   * 그래서 **같은 응답 안의 값으로 계산할 수 있을 때만** 화면에서 계산한다(시가총액 ÷ 최근 연간 순이익 = PER, 시가총액 ÷ 최근 자본총계 = PBR).
   * ⚠️ 화면 표시만이다 — 서버 fundamentals·분석 프롬프트 입력은 그대로(바꾸면 Gemini 버전이 갈라진다). 값을 지어내지 않는다.
   */
  const latestNet = data.incomeStatement.find((r) => typeof r['Net Income'] === 'number' && (r['Net Income'] as number) > 0);
  const latestEquity = data.balanceSheet.find((r) => typeof r['Stockholders Equity'] === 'number' && (r['Stockholders Equity'] as number) > 0);
  const calcPer = valuation.per == null && profile.marketCap && latestNet ? profile.marketCap / (latestNet['Net Income'] as number) : null;
  const calcPbr = valuation.pbr == null && profile.marketCap && latestEquity ? profile.marketCap / (latestEquity['Stockholders Equity'] as number) : null;
  const NO_VALUE = '재무 자료에 이 종목 값이 없습니다(국내 종목은 대개 비어 있다).';
  /** 52주 고/저 — 통화 규칙(원화 소수점 없음) */
  const px = (v: number) => formatPrice(v, currencyOfSymbol(symbol));

  return (
    <div className="flex h-full flex-col">
      {header}

      <div className={`min-h-0 flex-1 overflow-auto ${PANEL_PAD}`}>
        {tab === 'basic' && (
          <div className="space-y-2">
            {kr ? (
              // 국내: 카탈로그 한글 이름 + 한글 업종(세부 업종은 한글 이름이 있을 때만 — 영어로 두지 않는다)
              <p className="flex flex-wrap items-baseline gap-x-2 text-xs">
                <StockName symbol={symbol} />
                <span className="text-text-secondary">
                  {profile.sector ? sectorKo(profile.sector) : '—'}
                  {industryKo(profile.industry) ? ` · ${industryKo(profile.industry)}` : ''}
                </span>
              </p>
            ) : (
              // 폰(v2.82.0)은 이름 · 티커 · 업종이 줄바꿈될 때 글자끼리 겹치지 않게 덩어리로 꺾는다
              <p className="text-xs phone:flex phone:flex-wrap phone:items-baseline">
                <span className="font-medium">{profile.name ?? symbol}</span>
                <span className="ml-1.5 text-caption text-text-secondary">{symbol}</span>
                <span className="ml-2 text-text-secondary">
                  {profile.sector ?? '—'} · {profile.industry ?? '—'}
                </span>
              </p>
            )}

            <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              <Metric
                label="PER"
                value={valuation.per != null ? fixed(valuation.per) : calcPer != null ? fixed(calcPer) : '—'}
                note={peerPer != null ? `업종 ${fixed(peerPer)}` : undefined}
                info={
                  valuation.per != null
                    ? undefined
                    : calcPer != null
                      ? `앱이 계산 — 시가총액 ÷ ${String(latestNet!.period).slice(0, 4)} 연간 순이익. 재무 자료에 이 종목 PER 이 없어서 같은 자료의 값으로 냈습니다(최근 12개월이 아니라 회계연도 기준).`
                      : NO_VALUE
                }
              />
              <Metric
                label="PBR"
                value={valuation.pbr != null ? fixed(valuation.pbr) : calcPbr != null ? fixed(calcPbr) : '—'}
                info={
                  valuation.pbr != null
                    ? undefined
                    : calcPbr != null
                      ? `앱이 계산 — 시가총액 ÷ ${String(latestEquity!.period).slice(0, 4)} 자본총계. 재무 자료에 이 종목 PBR 이 없어서 같은 자료의 값으로 냈습니다.`
                      : NO_VALUE
                }
              />
              {/*
                PEG — 재무 자료의 값 그대로(최근 12개월 기준 · 없으면 예상 기준). 화면에서 계산하지 않는다(성장률 기준이 정해지지 않았다).
                음수(이익 감소)도 숫자 그대로 보인다. 국내 종목은 `displayPeg` 가 숨긴다 — 값을 주는데 숨기는 것이라 NO_VALUE 대신 국내 안내.
              */}
              <Metric
                label="PEG"
                value={fixed(peg)}
                info={hidesPeg(symbol) ? `${PEG_KR} ${PEG_INFO}` : peg == null ? `${NO_VALUE} ${PEG_INFO}` : PEG_INFO}
              />
              <Metric label="EPS" value={fixed(valuation.eps)} info={valuation.eps == null ? `${NO_VALUE} 발행주식 수가 응답에 없어 계산하지 않습니다.` : undefined} />
              {/* 칸이 9개라 4열 격자로 이어 흐른다(PEG 를 넣어 첫 줄이 넘쳤다 — 줄을 나누지 않고 한 격자) */}
              <Metric label="시가총액" value={formatCompactMoney(profile.marketCap, profile.currency)} />
              <Metric
                label="52주 고 / 저"
                value={high52 == null ? '—' : `${px(high52)} / ${px(low52!)}`}
              />
              {/* 정의는 분기 손익계산서로 확인했다(2026-10-08, AAPL·005930.KS): revenueGrowth = 최근 분기 ÷ 1년 전 같은 분기 − 1 (일치), operatingMargins = **최근 분기** 영업이익 ÷ 매출 (일치 — 최근 12개월 합계와는 다르다) */}
              <Metric
                label="영업이익률"
                note="최근 분기"
                value={ratio(profitability.operatingMargin)}
                info="재무 자료의 영업이익률 — 가장 최근 분기의 영업이익 ÷ 매출(분기 손익계산서와 같은 값으로 확인)."
              />
              <Metric
                label="매출 성장률"
                note="최근 분기 · 전년 같은 분기 대비"
                value={ratio(profitability.revenueGrowth)}
                info="재무 자료의 매출 성장률 — 가장 최근 분기 매출을 1년 전 같은 분기와 비교한 값(분기 손익계산서와 같은 값으로 확인)."
              />
              <Metric
                label="배당수익률"
                value={
                  // ⚠️ 배당수익률만 이미 퍼센트 단위다 (0.35 = 0.35%).
                  dividend.yield == null ? '—' : `${dividend.yield.toFixed(2)}%`
                }
              />
            </dl>

            <p className="text-caption text-text-muted">
              데이터: 재무 자료(Yahoo Finance) · 하루 한 번 갱신.
            </p>
          </div>
        )}

        {tab === 'statements' && (
          <FinancialStatements
            incomeStatement={data.incomeStatement}
            balanceSheet={data.balanceSheet}
            currency={profile.currency}
          />
        )}

        {tab === 'peers' && (
          <SectorComparison
            symbol={symbol}
            sector={profile.sector}
            peers={peers.data}
            loading={peers.loading}
            error={peers.error}
          />
        )}
      </div>
    </div>
  );
}
