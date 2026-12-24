import Badge from '../../ui/Badge';
import { formatDate, formatTime } from '../../../utils/dateFormat';
import { changeColor, formatSigned } from '../../../utils/formatters';
import { PANEL_PAD, TABLE_HEAD, LIST_TABLE_ROW } from '../../ui/tokens';
import { useInvestorFlow } from '../../../hooks/useInvestorFlow';
import {
  FLOW_SIDE_LABEL,
  holdingSummary,
  type FlowSide,
  type FlowSideKey,
} from '../../../utils/investorFlow';
import ScrollTable from '../../ui/ScrollTable';
import LoadError from '../../ui/LoadError';

/**
 * 차트 하단 「투자자 동향」 탭 — 국내 종목만, 최근 20 확정 거래일.
 *
 * 요약(5일·20일 순매수) → 표(최신이 위) 순서다(날짜별 막대 차트는 두지 않는다 — 사용자 요청).
 * - ⚠️ **미국 종목은 요청하지 않는다**(토스 API 가 국내만 준다) — 안내만 보인다.
 * - ⚠️ 당일 행은 장중 **잠정치**다(개인·기타법인 없음). 표에 「잠정」 을 붙이고 합계에는 넣지 않는다.
 * - 단위는 **주(거래량)** — 금액이 아니다. 해석(오른다/내린다)은 붙이지 않는다.
 * - 탭이 보일 때만 그려진다(`ChartBottomTabs` 의 active) — 이 컴포넌트가 마운트될 때만 부른다.
 */

/** 앱 공통색(상승 청록·하락 빨강·주의 주황·액센트 파랑)과 겹치지 않는 세 색 */
const SIDE_COLOR: Record<FlowSideKey, string> = {
  foreigner: '#9575cd',
  institution: '#c0ca33',
  individual: '#90a4ae',
};
const SIDES: FlowSideKey[] = ['foreigner', 'institution', 'individual'];

/** 순매수 주식 수(정수) — 부호 · 색은 보이는 숫자 기준(`formatSigned` · `changeColor` 한 곳) */
const signed = (n: number) => formatSigned(n, 0);
const tone = (n: number, digits = 0) => changeColor(n, digits);
const mmdd = (date: string) => date.slice(5);
/** `14:30` — 오늘(브라우저 날짜)이 아니면 `11-04 14:30`. 값이 없으면 '—' */
const tossStamp = (at: string | null) => {
  if (!at) return '—';
  const day = formatDate(at);
  return day === formatDate(Date.now()) ? formatTime(at) : `${mmdd(day)} ${formatTime(at)}`;
};

function Net({ side }: { side: FlowSide | null }) {
  if (!side) return <span className="text-text-muted">—</span>;
  return <span className={tone(side.net)}>{signed(side.net)}</span>;
}


export default function InvestorFlowPanel({ symbol }: { symbol: string }) {
  const { supported, flow, error } = useInvestorFlow(symbol);

  if (!supported) {
    return (
      <p className={`${PANEL_PAD} text-caption text-text-muted`}>
        투자자 동향은 국내 종목만 제공됩니다(토스 API 제공 범위).
      </p>
    );
  }
  // 처음 받기 실패만 오류 화면 — 다시 받기 실패는 보던 값을 두고 위쪽 줄에 작게(1분 뒤 다시 받는다)
  if (error && !flow) return <LoadError className={`${PANEL_PAD}`}>투자자 동향을 불러오지 못했습니다: {error}</LoadError>;
  if (!flow) return <p className={`${PANEL_PAD} text-caption text-text-muted`}>불러오는 중…</p>;

  const period = flow.period;
  const holding = holdingSummary(flow.records);

  return (
    <div className={`space-y-3 ${PANEL_PAD} text-caption`}>
      {/* 토스가 값을 만든 시각(`updatedAt`) — 1분마다 다시 받는다. 오늘이 아니면 날짜도 붙인다 */}
      <p className="text-text-muted tabular-nums">
        토스 기준 {tossStamp(flow.updatedAt)} 갱신
        {error && <span data-tone="error" className="text-text-primary"> · 다시 받지 못했습니다(1분 뒤 다시): {error}</span>}
      </p>
      <div>
        <p className="mb-1 text-text-secondary">
          {period
            ? `확정 ${period.days}거래일: ${mmdd(period.from)} ~ ${mmdd(period.to)} · 순매수(주)`
            : '확정된 데이터가 아직 없습니다.'}
          {flow.records[0]?.provisional && <span className="text-text-muted"> · 오늘 잠정치는 합계에서 제외했습니다</span>}
        </p>
        {/* 외국인 보유 비율 — 사실만. 막대(주 단위 순매수)와 섞지 않는다 */}
        {holding && (
          <p className="mb-1 text-text-secondary">
            외국인 보유 비율 <b className="text-text-primary">{holding.latest.toFixed(2)}%</b>
            <span className="text-text-muted"> ({mmdd(holding.latestDate)})</span>
            {holding.diffPp != null && (
              <>
                {' · '}
                {holding.baseDate ? `${mmdd(holding.baseDate)} 대비 ` : ''}
                <span className={tone(holding.diffPp, 2)}>
                  {formatSigned(holding.diffPp, 2, '%p')}
                </span>
              </>
            )}
          </p>
        )}
        <ScrollTable>
        <table className="tabular-nums">
          <thead className={TABLE_HEAD}>
            <tr className="border-b border-bg-tertiary">
              <th className="pr-4 text-left font-normal" />
              <th className="pr-4 text-right font-normal">5일 합계</th>
              <th className="pr-4 text-right font-normal">{period?.days ?? 20}일 합계</th>
              <th className="text-right font-normal">순매수 일수</th>
            </tr>
          </thead>
          <tbody>
            {SIDES.map((side) => {
              const s = flow.sums[side];
              return (
                <tr key={side} className={`border-b border-bg-tertiary ${LIST_TABLE_ROW}`}>
                  <td className="pr-4">
                    <span className="mr-1 inline-block h-2 w-2 rounded-sm" style={{ background: SIDE_COLOR[side] }} />
                    {FLOW_SIDE_LABEL[side]}
                  </td>
                  <td className={`pr-4 text-right ${tone(s.d5)}`}>{signed(s.d5)}</td>
                  <td className={`pr-4 text-right ${tone(s.d20)}`}>{signed(s.d20)}</td>
                  <td className="text-right text-text-secondary">
                    {s.buyDays}/{s.days}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        </ScrollTable>
      </div>

      {/* 막대 차트·범례는 두지 않는다(사용자 요청) — 표·합계·외국인 보유 비율만 */}

      <ScrollTable>
      <table className="w-full tabular-nums">
        <thead className={TABLE_HEAD}>
          <tr className="border-b border-bg-tertiary">
            <th className="w-px whitespace-nowrap py-1 text-right font-normal">날짜</th>
            <th className="text-right font-normal">외국인</th>
            <th className="text-right font-normal">기관</th>
            <th className="text-right font-normal">개인</th>
            <th className="text-right font-normal">기타법인</th>
            <th className="text-right font-normal">외국인 보유</th>
          </tr>
        </thead>
        <tbody>
          {flow.records.map((r) => (
            <tr key={r.date} className={`border-b border-bg-tertiary ${LIST_TABLE_ROW}`}>
              <td className="py-1 text-right text-text-secondary">
                {r.date}
                {r.provisional && (
                  <Badge tone="warning" data-tip="장중 잠정치 — 개인·기타법인은 그날 저녁 확정치 때 채워집니다" className="ml-1">잠정</Badge>
                )}
              </td>
              <td className="text-right"><Net side={r.foreigner} /></td>
              <td className="text-right"><Net side={r.institution} /></td>
              <td className="text-right"><Net side={r.individual} /></td>
              <td className="text-right"><Net side={r.otherCorporation} /></td>
              <td className="text-right text-text-secondary">
                {/* 잠정 행은 '—' — 확정치만 보인다 */}
                {r.provisional || !r.foreignerHolding ? '—' : `${(Math.round(r.foreignerHolding.rate * 10000) / 100).toFixed(2)}%`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </ScrollTable>

      <p className="text-text-muted">
        출처: 토스증권 Open API · 단위: 주(금액 아님) · 외국인 = 등록외국인 · 외국인 보유 비율 = 토스 투자자 동향의 외국인 보유 수량 ÷ 외국인 한도 수량
      </p>
    </div>
  );
}
