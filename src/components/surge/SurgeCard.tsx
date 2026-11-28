import Badge from '../ui/Badge';
import type { ReactNode } from 'react';
import type { SurgeDetection } from '../../types/surge';
import StockName from '../common/StockName';
import SurgeMiniChart from './SurgeMiniChart';
import { GRADE_STYLE } from './gradeStyle';
import { ORDER_BUY_COLOR } from '../ui/tokens';
import NextSurgeDate from './NextSurgeDate';
import Button from '../ui/Button';
import { useLayoutMode } from '../../hooks/useLayoutMode';

const SIGNAL_LABEL: Record<string, string> = {
  rsiOversold: 'RSI 과매도',
  volumeIncreasing: '거래량↑',
  nearSupport: '지지선 근처',
  bollingerLower: '볼린저 하단',
  macdCrossing: 'MACD 양전환',
  priceCompressed: '변동성 축소',
  nearCycleDate: '예상일 근접',
};

/** 탐지 결과 한 종목 — 목록의 기본 단위 */
export default function SurgeCard({
  detection,
  watched,
  onSelectSymbol,
  onWatch,
  onPaperBuy,
  onAnalyze,
}: {
  detection: SurgeDetection;
  watched: boolean;
  onSelectSymbol: (symbol: string) => void;
  onWatch: (symbol: string) => void;
  onPaperBuy: (symbol: string, price: number | null) => void;
  onAnalyze: (symbol: string) => void;
}) {
  const grade = GRADE_STYLE[detection.grade];
  const mode = useLayoutMode();
  const actions: { key: string; label: string; onClick: () => void; disabled?: boolean; buy?: boolean }[] = [
    { key: 'chart', label: '차트 보기', onClick: () => onSelectSymbol(detection.symbol) },
    { key: 'watch', label: watched ? '관심 등록됨' : '관심 등록', onClick: () => onWatch(detection.symbol), disabled: watched },
    { key: 'buy', label: '모의 매수', onClick: () => onPaperBuy(detection.symbol, detection.priceAtDetection), buy: true },
    { key: 'ai', label: 'AI 분석', onClick: () => onAnalyze(detection.symbol) },
  ];
  // 버튼 옆에 한 번 더 적는다 — 카드만 보고 매수를 누르는 자리라서
  const testNote = <span className="ml-auto self-center text-caption text-warning">테스트 기능</span>;
  const hits = Object.entries(detection.signals ?? {}).filter(([, on]) => on);

  return (
    /*
     * 한 줄에 정보를 몰아넣지 않는다. 좁아지면 값이 겹쳐 읽을 수 없어지고,
     * 줄임표로 자르면 정작 필요한 숫자가 사라진다 — 줄바꿈을 허용한다.
     * 최소 높이를 두어 내용이 적은 카드도 찌그러지지 않게 한다.
     */
    <article
      className="flex min-h-[260px] min-w-[320px] flex-col gap-3 rounded-xl bg-bg-secondary p-4 break-keep phone:min-w-0 pad:min-w-0"
    >
      <header className="flex items-start justify-between gap-3">
        <span className="flex min-w-0 items-start gap-2">
          <Badge tone={grade.tone}>{grade.label}</Badge>
          <StockName symbol={detection.symbol} name={detection.name} wrap className="text-sm font-semibold" />
        </span>
        {/* 점수는 카드 우상단 고정 — 카드를 훑을 때 가장 먼저 보는 값이다 */}
        <span className="shrink-0 text-right">
          <span className="block text-sm font-semibold tabular-nums">
            {detection.surgeScore}/100
          </span>
          <span className="block text-caption text-text-muted">급등 점수</span>
        </span>
      </header>

      {/* 각 정보를 한 줄씩 — 좁아지면 값이 아래로 내려간다 */}
      <dl className="space-y-1.5 text-caption text-text-secondary">
        <Row
          label="급등 패턴"
          value={`평균 ${detection.avgInterval ?? '—'}일마다 · 최근 ${detection.surgeCount}회`}
        />
        <Row label="마지막 급등" value={detection.lastSurgeDate ?? '—'} />
        <Row
          label="다음 예상"
          value={
            <NextSurgeDate
              date={detection.nextEstimatedDate}
              daysUntil={detection.daysUntilNext}
              overdueDays={detection.overdueDays}
            />
          }
        />
        <Row label="규칙성" value={`${detection.regularity ?? '—'}%`} />
      </dl>

      {/* 신호 뱃지는 별도 영역으로 — 위 숫자들과 섞이면 둘 다 안 읽힌다 */}
      <div className="space-y-1">
        <p className="text-caption text-text-secondary">현재 신호</p>
        <div className="flex flex-wrap gap-1.5">
          {hits.length ? (
            hits.map(([key]) => (
              <span
                key={key}
                className="rounded bg-bullish/15 px-1.5 py-0.5 text-caption text-bullish"
              >
                {SIGNAL_LABEL[key] ?? key}
              </span>
            ))
          ) : (
            <span className="text-caption text-text-muted">없음</span>
          )}
        </div>
      </div>

      <SurgeMiniChart history={detection.surgeHistory} />

      {detection.reason && (
        <p className="text-caption leading-relaxed text-text-muted">{detection.reason}</p>
      )}

      {/*
        단추 넷 — 1280 이상은 지금 작은 단추 그대로 · 폰 · 패드는 공용 `Button`(md · 손가락 누르는 칸 44 — v2.87.0 · 테마 6절).
        누르면 하는 일은 같은 함수 하나(`actions`) — 크기만 다르다.
      */}
      {mode === 'desk' ? (
        <div className="mt-auto flex flex-wrap gap-2 pt-1">
          {actions.map((a) => (
            <button key={a.key} type="button" onClick={a.onClick} disabled={a.disabled} className={a.buy ? BUY_BUTTON : BUTTON}>
              {a.label}
            </button>
          ))}
          {testNote}
        </div>
      ) : (
        // 넘치면 줄바꿈 · 줄 사이 12(누르는 칸 44 가 위아래로 겹치지 않게 — 테마 6절 「12 이상」)
        <div className="mt-auto flex flex-wrap items-center gap-3 pt-1" data-surge-card-actions>
          {actions.map((a) => (
            <Button key={a.key} variant={a.buy ? 'buy' : 'secondary'} onClick={a.onClick} disabled={a.disabled}>
              {a.label}
            </Button>
          ))}
          {testNote}
        </div>
      )}
    </article>
  );
}

/** 라벨과 값을 한 줄에 — 좁아지면 값이 아래로 줄바꿈된다 */
function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex flex-wrap gap-x-2">
      <dt className="shrink-0">{label}</dt>
      <dd className="min-w-0 text-text-primary">{value}</dd>
    </div>
  );
}

/** 「모의 매수」(1280 이상) — 다른 버튼과 같은 크기 · 색만 매수 색(`tokens.ts`) */
const BUY_BUTTON = `rounded px-2.5 py-1 text-caption transition-colors ${ORDER_BUY_COLOR}`;

/** 1280 이상 카드 단추 */
const BUTTON =
  'rounded bg-bg-tertiary px-2.5 py-1 text-caption text-text-secondary transition-colors hover:bg-bg-elevated hover:text-text-primary disabled:opacity-50 disabled:hover:bg-bg-tertiary disabled:hover:text-text-secondary';
