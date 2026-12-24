import { TABLE_HEAD, LIST_TABLE_ROW } from '../ui/tokens';
import type { StatementRow } from '../../types/company';
import { formatCompact } from '../../utils/formatters';
import ScrollTable from '../ui/ScrollTable';

interface Props {
  incomeStatement: StatementRow[];
  balanceSheet: StatementRow[];
  /** 재무제표 금액의 통화. 국내 종목은 KRW 다 — 원화 재무를 USD 라고 적으면 안 된다. */
  currency?: string | null;
}

const INCOME_LABELS: Record<string, string> = {
  'Total Revenue': '매출',
  'Gross Profit': '매출총이익',
  'Operating Income': '영업이익',
  'Net Income': '순이익',
};

const BALANCE_LABELS: Record<string, string> = {
  'Total Assets': '총자산',
  'Total Debt': '총부채',
  'Stockholders Equity': '자본총계',
  'Cash And Cash Equivalents': '현금성자산',
};

function Table({
  title,
  rows,
  labels,
  currency,
}: {
  title: string;
  rows: StatementRow[];
  labels: Record<string, string>;
  currency: string;
}) {
  if (!rows.length) {
    return (
      <div>
        <h4 className="mb-1 text-caption text-text-muted">{title}</h4>
        <p className="text-xs text-text-muted">데이터 없음</p>
      </div>
    );
  }

  return (
    <ScrollTable deskScroll className="min-w-0 flex-1">
      <h4 className="mb-1 text-caption text-text-muted">{title} (단위: {currency})</h4>
      <table className="w-full min-w-[280px] text-xs tabular-nums">
        <thead className={TABLE_HEAD}>
          <tr className="border-b border-bg-tertiary">
            <th className="py-1 pr-2 text-left font-normal">항목</th>
            {rows.map((row) => (
              <th key={row.period} className="py-1 pl-2 text-right font-normal">
                {row.period.slice(0, 7)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Object.entries(labels).map(([key, label]) => (
            <tr key={key} className={`border-b border-bg-tertiary ${LIST_TABLE_ROW}`}>
              <td className="py-1 pr-2 text-text-secondary">{label}</td>
              {rows.map((row) => {
                const value = row[key];
                return (
                  <td key={row.period} className="py-1 pl-2 text-right">
                    {typeof value === 'number' ? formatCompact(value) : '—'}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollTable>
  );
}

export default function FinancialStatements({
  incomeStatement,
  balanceSheet,
  currency,
}: Props) {
  const unit = currency ?? 'USD';
  return (
    <section>
      <h3 className="mb-1.5 text-xs font-medium text-text-secondary">재무제표 (연간)</h3>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Table title="손익계산서" rows={incomeStatement} labels={INCOME_LABELS} currency={unit} />
        <Table title="재무상태표" rows={balanceSheet} labels={BALANCE_LABELS} currency={unit} />
      </div>
    </section>
  );
}
