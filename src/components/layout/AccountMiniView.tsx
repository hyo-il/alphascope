import Select from '../ui/Select';
import Button from '../ui/Button';
import AutoTradeIcon from '../ui/AutoTradeIcon';
import type { PaperAccount, PaperAccountDetail } from '../../types/paper';
import StockName from '../common/StockName';
import { useStockNames } from '../../hooks/useStockNames';
import { changeColor, formatPrice, formatSignedMoney, formatSigned, moneyDigits } from '../../utils/formatters';
import { AUTO_TRADE_TONE, autoTradeView } from '../../utils/autoTradeStatus';
import type { StrategyOverviewItem } from '../../hooks/usePaperOverview';
import { toast } from '../../store/uiStore';
import LoadError from '../ui/LoadError';

/**
 * 관심 목록 패널의 **계좌 탭** — 모의투자 계좌 요약.
 *
 * 차트를 보면서 "이 종목을 들고 있나 · 계좌가 지금 얼마인가" 를 탭 한 번으로 확인하는 자리다(총 평가 · 총 손익은 맨 아래 고정).
 * 매매는 하지 않는다 — 주문은 차트 옆 빠른주문, 계좌 관리는 계좌 화면이다.
 *
 * ⚠️ 폭이 250px 이라 카드가 아니라 **리스트**로 짠다. 열을 늘리는 대신 한 행을
 * 2줄(이름/수량 · 현재가/수익률)로 쌓는다 — 관심 목록 행과 같은 규칙이다.
 */
export default function AccountMiniView({
  accounts,
  selectedId,
  onSelectAccount,
  detail,
  loading,
  error,
  currentSymbol,
  onSelectSymbol,
  onGoToAccounts,
  strategies,
}: {
  accounts: PaperAccount[];
  selectedId: number | null;
  onSelectAccount: (id: number) => void;
  detail: PaperAccountDetail | null;
  loading: boolean;
  error: string | null;
  /** 지금 차트에서 보고 있는 종목 — 보유 목록에서 강조한다 */
  currentSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  /** 계좌 관리 화면으로 이동 */
  onGoToAccounts: () => void;
  /**
   * **전 계좌**의 자동매매 (`/api/auto-trading/overview` 한 번 — 계좌마다 부르지 않는다).
   * ⚠️ `null` = **아직 모른다**. 이때는 기호를 그리지 않는다 — 모르는 것을 `○`(꺼짐)로
   * 그리면 켜져 있는 계좌를 꺼진 것으로 읽는다.
   */
  strategies: StrategyOverviewItem[] | null;
}) {
  const positions = detail?.positions ?? [];

  /** 카드와 **같은 분류**를 쓴다 — 여기만 따로 판단하면 두 화면이 다른 말을 한다. */
  const viewOf = (accountId: number) => {
    if (!strategies) return null;
    const found = strategies.find((s) => s.strategy.accountId === accountId);
    return autoTradeView(found?.strategy, found?.status);
  };
  const auto = selectedId ? viewOf(selectedId) : null;

  /*
   * ⚠️ 여기서 고른 계좌는 **앱 전체의 현재 계좌**다 (공유 상태).
   * 빠른주문·계좌 관리가 같은 계좌를 보게 되므로, 드롭다운이 실수로 바뀐 것을
   * 모르고 지나치지 않도록 바뀐 사실을 눈에 보이게 알린다.
   */
  const changeAccount = (id: number) => {
    onSelectAccount(id);
    const name = accounts.find((a) => a.id === id)?.name;
    if (name) toast.success('현재 계좌', name);
  };
  // 티커만 있으면 어떤 종목인지 떠오르지 않는다 — 이름을 함께 적는다.
  useStockNames(positions.map((p) => p.symbol));

  if (loading && !detail) {
    return <p className="px-3 py-6 text-center text-xs text-text-muted">불러오는 중…</p>;
  }

  if (!accounts.length) {
    return (
      <div className="space-y-2.5 px-3 py-6 text-center">
        <p className="text-xs text-text-muted">모의투자 계좌가 없습니다.</p>
        <Button variant="primary" size="sm"
          onClick={onGoToAccounts}>
          계좌 관리로 이동
        </Button>
      </div>
    );
  }

  const account = detail?.account;
  const currency = account?.currency ?? 'USD';
  /** 손익 색 — 0 은 중립으로 둔다 (빨강도 초록도 아니다) */
  const pnlTone = (value: number | null | undefined, digits = 2) => changeColor(value, digits, { none: 'text-text-muted' });

  const signed = (value: number, currencyCode: typeof currency) => formatSignedMoney(value, currencyCode);

  return (
    <div className="flex min-h-full flex-col">
      {/*
        계좌가 여럿이면 고르게 하고, 하나뿐이면 이름만 적는다.
        어느 쪽이든 **계좌명은 항상 보인다** — 어느 계좌를 보고 있는지 모르면 잔고도 의미가 없다.
      */}
      {accounts.length > 1 ? (
        <div className="border-b border-border px-3 py-2">
          <div className="flex items-center gap-1.5">
            <AutoDot auto={auto} />
            {/*
              ⚠️ `<option>` 은 브라우저가 그려서 색·아이콘이 먹지 않는다 (docs/rules/design.md 「폼 요소」).
              그래서 상태를 **글자 기호**로 앞에 붙인다 — 드롭다운을 펼치면 어느 계좌가
              돌고 있는지 한눈에 보인다. 모르는 계좌(조회 전)는 기호 없이 이름만 나온다.
            */}
            <Select
              value={selectedId ?? ''}
              onChange={(e) => changeAccount(Number(e.target.value))}
              aria-label="모의투자 계좌 선택"
              title={auto ? (auto.reason ? `${auto.label} — ${auto.reason}` : auto.label) : undefined}
              className="min-w-0 flex-1">
              {accounts.map((a) => {
                const v = viewOf(a.id);
                return (
                  <option key={a.id} value={a.id}>
                    {v ? `${a.name} · ${v.short}` : a.name}
                  </option>
                );
              })}
            </Select>
          </div>
        </div>
      ) : (
        <p className="flex items-center gap-1.5 border-b border-border px-3 py-2 text-xs font-medium text-text-primary">
          <AutoDot auto={auto} />
          <span className="min-w-0 truncate">{accounts[0]?.name}</span>
        </p>
      )}

      {error && !detail && (
        <LoadError className="px-3 py-3">계좌를 불러오지 못했습니다. {error}</LoadError>
      )}

      {/* 상세를 받는 중(처음 · 계좌를 바꾼 직후) — 계좌 이름 아래를 빈칸으로 두지 않는다 */}
      {!error && !detail && <p className="px-3 py-6 text-center text-xs text-text-muted">불러오는 중…</p>}

      {detail && account && (
        <>
          {/* 미체결이 있으면 알린다 — 빠른주문으로 건 지정가가 어디 갔는지 보여야 한다 */}
          {detail.pendingOrders > 0 && (
            <p className="px-3 py-2 text-caption text-warning">
              미체결 주문 {detail.pendingOrders}건
            </p>
          )}

          <div className="border-t border-border">
            <p className="px-3 py-1.5 text-caption font-medium text-text-muted">
              보유 종목 ({positions.length})
            </p>

            {positions.length === 0 ? (
              <p className="px-3 pb-3 text-caption text-text-muted">보유 종목이 없습니다.</p>
            ) : (
              positions.map((p) => {
                const held = p.symbol === currentSymbol;
                return (
                  <button
                    key={p.symbol}
                    type="button"
                    onClick={() => onSelectSymbol(p.symbol)}
                    data-tip={`${p.name ?? p.symbol} 차트로 이동`}
                    className={`flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left transition-colors hover:bg-bg-tertiary/60 ${
                      held ? 'bg-bg-tertiary' : ''
                    }`}
                  >
                    <span className="flex min-w-0 flex-col">
                      <StockName
                        symbol={p.symbol}
                        name={p.name}
                        size="sm"
                        className="truncate text-xs font-medium text-text-primary"
                        tickerClassName="text-text-muted"
                      />
                      <span className="text-caption text-text-muted">{p.quantity}주</span>
                    </span>

                    <span className="shrink-0 text-right">
                      <span className="block text-xs tabular-nums text-text-secondary">
                        {formatPrice(p.currentPrice, p.currency)}
                      </span>
                      <span
                        className={`block text-caption tabular-nums ${pnlTone(p.unrealizedPnlPercent)}`}
                      >
                        {p.unrealizedPnlPercent == null
                          ? '—'
                          : `${formatSigned(p.unrealizedPnlPercent, 2)}%`}
                      </span>
                    </span>
                  </button>
                );
              })
            )}
            {/* 탭 안내 한 줄 — 보유 종목 끝(탭 맨 아래는 고정 두 줄 자리) */}
            <p className="px-3 py-2 text-caption text-text-muted">모의투자 계좌의 현재 상태입니다. 거래는 차트의 빠른주문에서 진행하세요.</p>
          </div>

          {/*
            총 평가 · 총 손익 — 탭 **맨 아래에 고정**(사용자 결정). 보유 종목이 많아 스크롤해도 늘 보인다(sticky — 스크롤 상자는 WatchPanel 의 탭 내용).
            내용이 짧으면 mt-auto 가 맨 아래로 민다(바깥 min-h-full). 이름 왼쪽 · 금액 오른쪽, 한 줄씩.
          */}
          <div className="sticky bottom-0 mt-auto space-y-1 border-t border-border bg-bg-secondary px-3 py-2">
            <p className="flex items-center justify-between gap-2 text-xs">
              <span className="shrink-0 text-text-muted">총 평가</span>
              <span className="whitespace-nowrap font-semibold tabular-nums text-text-primary">{formatPrice(detail.totalValue, currency)}</span>
            </p>
            <p className="flex items-center justify-between gap-2 text-xs">
              <span className="shrink-0 text-text-muted">총 손익</span>
              <span className={`whitespace-nowrap font-semibold tabular-nums ${pnlTone(detail.totalPnl, moneyDigits(currency))}`}>
                {signed(detail.totalPnl, currency)} ({formatSigned(detail.totalReturn, 2, '%')})
              </span>
            </p>
          </div>
        </>
      )}
    </div>
  );
}

/**
 * 계좌명 옆 자동매매 점. 250px 폭이라 배지 전체는 들어가지 않는다 —
 * 기호 하나 + 툴팁이다. **색만으로 구분하지 않는 규칙**은 여기서도 기호가 지킨다.
 */
function AutoDot({ auto }: { auto: ReturnType<typeof autoTradeView> | null }) {
  // 모를 때는 아무것도 그리지 않는다 — `○`(꺼짐)로 때우면 켜진 계좌를 꺼진 것으로 읽는다.
  if (!auto) return null;
  return (
    <span
      data-tip={auto.reason ? `${auto.label} — ${auto.reason}` : auto.label}
      aria-label={auto.label}
      className={`inline-flex shrink-0 ${AUTO_TRADE_TONE[auto.state]}`}
    >
      <AutoTradeIcon view={auto} />
    </span>
  );
}
