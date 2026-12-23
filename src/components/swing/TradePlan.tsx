import { formatSigned, formatPrice } from '../../utils/formatters';
import type { JudgeReference } from '../../types/buyJudge';

/**
 * 매수 · 목표 · 손절을 **표로** 적고, 왼쪽에 손익 막대를 함께 둔다 — 매수 판단 펼친 줄의 「가격 계획」(참고 — 엔진의 참고 계획).
 *
 * 가격 축 위에 라벨을 절대 위치로 얹으면 1·2차 목표가 0.1% 차이일 때
 * 라벨이 그대로 포개진다. 표는 값이 아무리 가까워도 겹치지 않는다 —
 * 대신 "리워드가 리스크보다 넓다" 는 감각은 왼쪽 막대가 맡는다.
 */
export default function TradePlan({ plan, currency = 'USD' }: { plan: JudgeReference; currency?: 'KRW' | 'USD' }) {
  const entry = plan.entryPrice;
  if (!entry || !plan.stop || !plan.target1) {
    return <p className="text-caption text-text-muted">매매 계획을 계산하지 못했습니다.</p>;
  }
  const pct = (v: number) => ((v / entry - 1) * 100);
  const rows: { price: number; label: string; percent: number | null; tone: string }[] = [
    { price: plan.target2, label: '2차 목표', percent: pct(plan.target2), tone: 'text-bullish' },
    { price: plan.target1, label: '1차 목표', percent: pct(plan.target1), tone: 'text-bullish' },
    { price: entry, label: '매수가', percent: null, tone: 'text-text-primary' },
    { price: plan.stop, label: '손절가', percent: pct(plan.stop), tone: 'text-bearish' },
  ];

  // 막대 비율 — 매수가를 기준으로 위(리워드)와 아래(리스크)의 크기를 비교한다.
  const reward = Math.max(0, plan.target2 - entry);
  const risk = Math.max(0, entry - plan.stop);
  const total = reward + risk || 1;

  return (
    <div data-indent="가격 사다리 — 세로 막대 옆 표" className="flex gap-3">
      <div className="flex w-1.5 shrink-0 flex-col overflow-hidden rounded">
        <span className="bg-bullish/50" style={{ flexGrow: reward / total }} />
        <span className="h-px shrink-0 bg-text-primary" />
        <span className="bg-bearish/50" data-tone="down" style={{ flexGrow: risk / total }} />
      </div>
      {/* 열 너비를 고정해 값이 길어져도 라벨과 겹치지 않게 한다 */}
      {/* design-lint-ignore: 배치용 가격 사다리(세로 막대 옆 세 칸 · 고정 폭 224px · 넘치지 않음) — 옆으로 미는 표가 아니다 */}
      <table className="min-w-0 text-caption tabular-nums">
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <td className="w-[92px] whitespace-nowrap py-0.5 pr-2 text-right font-medium text-text-primary">{formatPrice(row.price, currency)}</td>
              <td className={`w-[68px] whitespace-nowrap py-0.5 pr-2 ${row.tone}`} data-tone={row.tone === 'text-bearish' ? 'down' : undefined}>{row.label}</td>
              <td className={`w-[64px] whitespace-nowrap py-0.5 pr-1 text-right ${row.tone}`} data-tone={row.tone === 'text-bearish' ? 'down' : undefined}>{row.percent != null ? `${formatSigned(row.percent, 1)}%` : '기준'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
