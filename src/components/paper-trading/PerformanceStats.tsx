import type { Currency, PaperPerformance } from '../../types/paper';
import type { ReactNode } from 'react';
import { changeColor, formatPrice, formatSignedMoney, formatSigned } from '../../utils/formatters';
import { PF_HELP_ACCOUNT } from '../../data/indicatorHelp';
import InfoTip from '../ui/InfoTip';

interface Props {
  performance: PaperPerformance;
  currency: Currency;
}

const pct = (value: number | null | undefined, digits = 2) =>
  value == null || !Number.isFinite(value) ? '—' : formatSigned(value, digits, '%');

/** 등락 색 — 판단은 `changeColor` 한 곳. 카드 값은 보합 · 값 없음을 본문 색으로(그대로) */
const tone = (value: number | null | undefined) => changeColor(value, 2, { flat: 'text-text-primary', none: 'text-text-primary' });

/** 성과 지표 카드 그리드 */
export default function PerformanceStats({ performance: p, currency }: Props) {
  const card = (label: ReactNode, value: string, valueTone = 'text-text-primary', hint?: string) => (
    <div key={typeof label === 'string' ? label : value + String(hint)} className="rounded-xl bg-bg-secondary px-3 py-2">
      <p className="text-caption text-text-muted">{label}</p>
      <p className={`text-sm font-semibold tabular-nums ${valueTone}`}>{value}</p>
      {hint && <p className="text-caption text-text-muted">{hint}</p>}
    </div>
  );

  return (
    <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
      {card('총 수익률', pct(p.totalReturn), tone(p.totalReturn), formatSignedMoney(p.totalPnl, currency))}
      {card(
        'MDD',
        p.mdd == null ? '—' : formatSigned(p.mdd, 2, '%', { plus: false }),
        p.mdd == null ? 'text-text-muted' : 'text-bearish',
        p.mdd == null ? '스냅샷 2일 이상 필요' : '고점 대비 최대 낙폭',
      )}
      {card(
        '승률',
        p.winRate == null ? '—' : `${p.winRate.toFixed(1)}%`,
        'text-text-primary',
        `${p.winCount}승 ${p.lossCount}패`,
      )}
      {card(
        '손익비 (평균 수익 ÷ 평균 손실)',
        p.payoffRatio == null ? '—' : p.payoffRatio.toFixed(2),
        'text-text-primary',
      )}
      {card(
        <span className="inline-flex items-center gap-1">
          Profit Factor (번 돈 ÷ 잃은 돈) <InfoTip label="Profit Factor 정의">{PF_HELP_ACCOUNT}</InfoTip>
        </span>,
        p.profitFactor == null ? '—' : p.profitFactor.toFixed(2),
        'text-text-primary',
        p.profitFactor == null && p.profitFactorNote ? p.profitFactorNote : undefined,
      )}
      {card('총 거래', `${p.tradeCount}회`, 'text-text-primary', `청산 ${p.closedCount}회`)}
      {card(
        '평균 수익',
        p.avgWin == null ? '—' : formatPrice(p.avgWin, currency),
        p.avgWin == null ? 'text-text-muted' : 'text-bullish',
      )}
      {card(
        '평균 손실',
        p.avgLoss == null ? '—' : formatSignedMoney(p.avgLoss, currency),
        p.avgLoss == null ? 'text-text-muted' : 'text-bearish',
      )}
      {card(
        '최대 연승 / 연패',
        `${p.maxWinStreak} / ${p.maxLossStreak}`,
        'text-text-primary',
        p.volatility != null ? `변동성 ${p.volatility.toFixed(1)}%` : undefined,
      )}
    </div>
  );
}
