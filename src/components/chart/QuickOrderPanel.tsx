import Button from '../ui/Button';
import { convertAmount } from '../../utils/fx';
import Segmented from '../ui/Segmented';
import { ORDER_BUY_COLOR, ORDER_INDENT, ORDER_LABEL_W, ORDER_SELL_COLOR, ORDER_TRAIL_W, TOUCH_FIELD_H, PANEL_X } from '../ui/tokens';
import { useLayoutMode } from '../../hooks/useLayoutMode';
import Select from '../ui/Select';
import NumberField from '../ui/NumberField';
import { useEffect, useMemo, useState } from 'react';
import type { OrderSide, OrderType, PaperOrder, PaperPositionValued } from '../../types/paper';
import { cancelPaperOrder, submitOrder, usePaperAccounts } from '../../hooks/usePaperTrading';
import { modal, toast } from '../../store/uiStore';
import { formatPrice, formatSignedMoney, formatSigned } from '../../utils/formatters';
import StockName from '../common/StockName';
import { Skeleton } from '../common/SkeletonLoader';
import { useStockNames } from '../../hooks/useStockNames';
import { stockNameOf } from '../../utils/stockNames';
import { maxBuyableAt as maxBuyableFor, quickOrderHint, quickOrderQuantity } from '../../utils/quickOrderQuantity';

interface Props {
  symbol: string;
  price: number | null;
  currency: 'KRW' | 'USD';
  /**
   * 차트 화면이 실제로 보이는 중인지.
   * 차트는 캡처 대상이라 다른 화면에서도 언마운트하지 않으므로, 이 가드가 없으면
   * 보이지도 않는 패널이 2초마다 계좌·주문을 계속 조회한다.
   */
  active?: boolean;
  /** 계좌를 만들러 보내기 */
  onGoToPaperTrading: () => void;
  /** 호가 가격 칸을 누른 값 — 가격 칸을 그 가격으로 채운다(nonce 가 바뀔 때만) */
  pickedPrice?: { price: number; nonce: number } | null;
}

/** 가격 칸 표시 — 국내 원 정수 / 미국 소수 둘째 자리 */
function priceText(value: number, currency: 'KRW' | 'USD'): string {
  return currency === 'KRW' ? String(Math.round(value)) : value.toFixed(2);
}

/** 가격 칸 값 읽기 — 국내 원 정수 / 미국 소수 둘째 자리로 맞춘다(호가 단위 검사는 하지 않는다) */
function parsePrice(text: string, currency: 'KRW' | 'USD'): number | null {
  const n = Number(text.replace(/,/g, '').trim());
  if (!Number.isFinite(n) || n <= 0) return null;
  return currency === 'KRW' ? Math.round(n) : Math.round(n * 100) / 100;
}

const REFRESH_MS = 2000;
/** 1280 이상 — 계좌 받기 전 · 계좌 없음 칸도 같은 카드(호가 카드 아래) */
const EMPTY_CARD_DESK = 'mx-2 mb-2 shrink-0 overflow-hidden rounded-xl bg-bg-secondary';
const SHARE_PRESETS = [1, 10, 100];
const PERCENT_PRESETS = [10, 30, 50, 100];

/**
 * 차트 옆 빠른주문 (토스 WTS 의 빠른주문 위치).
 *
 * ⚠️ 모의투자 전용이다. 계좌 목록·선택은 `usePaperAccounts()` 의 **앱 공유 상태**를 쓴다 —
 * 여기서 따로 조회하면 다른 화면에서 만들거나 지운 계좌가 이 패널에 반영되지 않는다.
 */
export default function QuickOrderPanel({
  symbol,
  price,
  currency,
  active = true,
  onGoToPaperTrading,
  pickedPrice = null,
}: Props) {
  const { accounts, selectedId: accountId, select: selectAccount, loading: accountsLoading, error: accountsError, reload: reloadAccounts } = usePaperAccounts();
  const [positions, setPositions] = useState<PaperPositionValued[]>([]);
  /** 보유 목록을 받은 계좌 — 지금 계좌와 다르면(받기 전 · 계좌 바꾼 직후) 「보유하지 않은 종목」 대신 「확인 중…」 */
  const [positionsFor, setPositionsFor] = useState<number | null>(null);
  const [orders, setOrders] = useState<PaperOrder[]>([]);
  /** 주문 가능 금액(계좌 통화) — 현금에서 걸려 있는 지정가 매수에 묶인 돈을 뺀 것(서버 `orderable`). 받기 전에는 null */
  const [cash, setCash] = useState<number | null>(null);
  /** 1달러 = N원 (서버가 계좌 상세와 함께 준다 — 「USD → 계좌 통화」 값은 달러 계좌에서 1 이라 국내 종목을 환산하지 못한다) */
  /** undefined = 아직 받기 전 · null = 끝내 못 받았다. 1 로 때우면 원화 계좌 수량이 1,000배가 된다. */
  const [usdKrw, setUsdKrw] = useState<number | null | undefined>(undefined);
  const [quantity, setQuantity] = useState(10);
  const [unit, setUnit] = useState<'shares' | 'percent'>('shares');
  const [percent, setPercent] = useState(30);
  /**
   * 「주」 단위의 「최대」 상태 — 수량 칸에 「최대」 · 매수는 그 주문 가격 기준 최대 · 매도는 보유 전부.
   * 숫자 입력 · 1/10/100주 · 단위 바꿈 · 종목 바뀜에 풀린다(종목이 바뀌어도 숫자 수량은 지금처럼 그대로 둔다).
   */
  const [maxMode, setMaxMode] = useState(false);
  useEffect(() => setMaxMode(false), [symbol]);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  /**
   * 지정가 가격 칸. 처음 값 = 현재가, 종목이 바뀌면 현재가로. 사용자가 고친 뒤에는(`touched`)
   * 시세가 바뀌어도 덮지 않는다. 호가 가격 칸을 누르면 그 가격으로 채운다.
   */
  const [limitText, setLimitText] = useState('');
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    setTouched(false);
    setLimitText(price != null ? priceText(price, currency) : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol]);
  useEffect(() => {
    if (!touched && price != null) setLimitText(priceText(price, currency));
  }, [price, touched, currency]);
  useEffect(() => {
    if (!pickedPrice) return;
    setLimitText(priceText(pickedPrice.price, currency));
    setTouched(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickedPrice?.nonce]);
  const limitPrice = parsePrice(limitText, currency);

  const account = accounts.find((a) => a.id === accountId) ?? null;
  useStockNames([symbol, ...positions.map((p) => p.symbol)]);

  /*
   * 잔고·보유·미체결만 이 주기로 읽는다.
   * **계좌 목록은 더 이상 여기서 받지 않는다** — 공유 상태가 들고 있고, 다른 화면의
   * 생성·삭제가 그쪽에서 방송돼 이 패널에도 바로 반영된다.
   */
  // 계좌가 바뀌면 새 값을 받기 전까지 「확인 중…」 — 옛 계좌의 주문 가능 금액을 새 계좌 통화로 보이지 않게(주문 뒤 다시 읽기에는 비우지 않는다)
  useEffect(() => setCash(null), [accountId]);
  useEffect(() => {
    if (!active) return;
    if (!accountId) {
      setPositions([]);
      setOrders([]);
      setCash(null);
      return;
    }
    let cancelled = false;

    const load = async (force = false) => {
      if (document.hidden && !force) return;
      try {
        const [detail, orderList] = await Promise.all([
          fetch(`/api/paper/accounts/${accountId}`).then((r) => r.json()),
          fetch(`/api/paper/orders?accountId=${accountId}`).then((r) => r.json()),
        ]);
        if (cancelled) return;
        setPositions(detail.positions ?? []);
        if (Array.isArray(detail.positions)) setPositionsFor(accountId);
        setCash(typeof detail.orderable === 'number' ? detail.orderable : (detail.account?.currentCash ?? null));
        setUsdKrw(typeof detail.usdKrw === 'number' && detail.usdKrw > 0 ? detail.usdKrw : null);
        setOrders(orderList.orders ?? []);
      } catch {
        // 다음 주기에 자연스럽게 재시도된다.
      }
    };

    void load(true);
    const timer = setInterval(() => void load(), REFRESH_MS);
    const onVisible = () => {
      if (!document.hidden) void load();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [accountId, version, active]);

  const position = positions.find((p) => p.symbol === symbol) ?? null;
  /*
   * ⚠️ 이 패널은 **한 종목 전용**이다 (헤더·수량·예상금액이 전부 그 종목 기준).
   * 계좌 전체의 미체결을 세면 건수가 엉뚱하고, [전체 취소] 가 다른 종목의
   * 지정가 주문까지 지운다. 계좌 전체 취소가 필요하면 모의투자 대시보드에서 한다.
   */
  const pending = orders.filter((o) => o.status === 'PENDING' && o.symbol === symbol);
  /*
   * 종목 통화로 환산한 현금.
   * 보유 종목에서 환율을 역산하면 첫 매수 전에는 값이 없어 "구매가능 0주" 가 된다 —
   * 서버가 계좌 상세와 함께 주는 환율을 쓴다.
   */
  const cashInSymbolCurrency = useMemo(() => {
    if (!account || cash == null) return 0;
    if (account.currency === currency) return Math.max(0, cash);
    // 환산은 convertAmount 하나(src/utils/fx.ts). 환율이 없으면 환산할 방법이 없다 — 0 으로 두어 수량이 부풀지 않게 한다.
    if (usdKrw == null) return 0;
    return convertAmount(Math.max(0, cash), account.currency, currency, usdKrw);
  }, [account, cash, currency, usdKrw]);

  /** 통화가 달라 환산이 필요한데 환율이 없는 상태 — 매수 수량을 낼 수 없다. */
  const fxMissing = Boolean(account) && account!.currency !== currency && usdKrw === null;
  /** 통화가 다른데 환율을 아직 받기 전 — 「실패」 를 그리지 않는다(로딩 규칙) */
  const fxPending = Boolean(account) && account!.currency !== currency && usdKrw === undefined;

  const commissionRate = account?.commissionRate ?? 0.001;
  const slippageRate = account?.slippageRate ?? 0.0005;
  /** 한 주를 살 때 실제로 드는 배수 — 서버가 묶고 빼는 식(가격 × (1 + 슬리피지) × (1 + 수수료))과 같다. 슬리피지를 빼면 「최대」 지정가가 서버 검사에 걸렸다 */
  const buyCostFactor = (1 + slippageRate) * (1 + commissionRate);
  const held = position?.quantity ?? 0;
  /** 가능 수량·예상 금액은 지정가 칸 값으로 낸다(시장가 주문은 확인 창에서 현재가로 다시 낸다) */
  const basis = limitPrice;
  const maxBuyable = maxBuyableFor(cashInSymbolCurrency, basis, buyCostFactor);

  /** 주문 수량 — 계산은 `utils/quickOrderQuantity` 한 곳(매도는 보유 수량까지 · 「최대」 · % 기준) */
  const quantityFor = (side: OrderSide, at: number | null = basis) =>
    quickOrderQuantity({ unit, quantity, percent, max: maxMode, side, price: at, cash: cashInSymbolCurrency, buyCostFactor, held });
  const estimateFor = (side: OrderSide, qty: number, at: number | null) =>
    at ? qty * at * (side === 'BUY' ? buyCostFactor : 1 - commissionRate) : 0;

  const buy = quantityFor('BUY');
  const sell = quantityFor('SELL');
  const buyQuantity = buy.quantity;
  const sellQuantity = sell.quantity;
  const marketBuyQuantity = quantityFor('BUY', price).quantity;
  const marketSellQuantity = quantityFor('SELL', price).quantity;

  const buyEstimate = estimateFor('BUY', buyQuantity, basis);
  const sellEstimate = estimateFor('SELL', sellQuantity, basis);

  /** 입력이 매수·매도에서 몇 주가 되는지 — 다르면 둘 다. 「주」 단위는 보유 목록을 받기 전에는 그리지 않는다(「보유 없음」 을 미리 그리지 않게) */
  const quantityHint =
    unit === 'shares' && positionsFor !== accountId ? null : quickOrderHint(unit, percent, held, buy, sell);

  const refresh = () => setVersion((n) => n + 1);

  /** 주문 단추를 누를 수 없는 때 — 폰 · 1280 이상 단추 하나용 · 패드 네 단추의 `disabled` 식과 같은 판단(그쪽 글은 바꾸지 않음 — `ordercolor:test` 바이트 비교) */
  const orderDisabled = (side: OrderSide, orderType: OrderType) =>
    orderType === 'LIMIT'
      ? busy || !price || !limitPrice || (side === 'BUY' ? buyQuantity : sellQuantity) <= 0
      : busy || !price || (side === 'BUY' ? marketBuyQuantity : marketSellQuantity) <= 0;

  /**
   * 화면 모양 — 폰(v2.82.0 · 테마 5-2 · 시안 「차트 · 빠른 주문」)과 1280 이상(v2.90.0 · 테마 9-3 P5 · 시안 「차트」)은
   * [매수 | 매도] · [지정가 | 시장가] 를 고르고 **주문 단추 하나**(글 = 고른 것 「지정가 매수」 · 처음 = 매수 · 지정가).
   * 주문을 보내는 함수(`order`) · 요청 몸 · 확인 창은 패드 네 단추와 같다(고른 둘 → 같은 `order(side, orderType)` — `quickorderui:test` 바이트 비교).
   * 1280 이상은 폰과 같은 차례를 작은 크기(sm)로 · 호가 카드 아래 카드 한 장. 폰 쪽 클래스 글은 v2.88.0 그대로.
   * 패드는 네 단추 배치 그대로 · 손가락 크기(44)만, 주문 단추 줄은 판 아래에 붙는다(점검 74 — 화면 밖에 남지 않게).
   */
  const layout = useLayoutMode();
  const phone = layout === 'phone';
  const desk = layout === 'desk';
  const [pickSide, setPickSide] = useState<OrderSide>('BUY');
  const [pickType, setPickType] = useState<OrderType>('LIMIT');

  const order = (side: OrderSide, orderType: OrderType) => {
    // 지정가 = 가격 칸 값, 시장가 = 지금 현재가
    const at = orderType === 'LIMIT' ? limitPrice : price;
    const { quantity: orderQuantity, allHeld } = quantityFor(side, at);
    if (!account || !price || !at || orderQuantity <= 0) return;

    const label = side === 'BUY' ? '매수' : '매도';
    const typeLabel = orderType === 'MARKET' ? '시장가' : '지정가';

    modal.confirm({
      title: `${symbol}${stockNameOf(symbol) ? ` ${stockNameOf(symbol)}` : ''} ${orderQuantity}주 ${typeLabel} ${label}${side === 'SELL' && allHeld ? ' (보유 전부)' : ''}`,
      message:
        orderType === 'LIMIT'
          ? `모의투자 주문입니다. 증권사로 주문이 전송되지 않습니다.\n지정가 — ${side === 'BUY' ? '현재가가 이 가격 이하' : '현재가가 이 가격 이상'}이면 체결되고, 아니면 대기합니다.`
          : '모의투자 주문입니다. 증권사로 주문이 전송되지 않습니다.',
      rows: [
        { label: '계좌', value: account.name },
        { label: '현재가', value: formatPrice(price, currency) },
        ...(orderType === 'LIMIT' ? [{ label: '지정가', value: formatPrice(at, currency) }] : []),
        {
          label: orderType === 'LIMIT' ? '예상 금액 (지정가 기준)' : '예상 금액 (현재가 기준)',
          value: formatPrice(estimateFor(side, orderQuantity, at), currency),
        },
      ],
      confirmText: `${label} 주문`,
      onConfirm: async () => {
        setBusy(true);
        try {
          const result = await submitOrder({
            accountId: account.id,
            symbol,
            side,
            orderType,
            quantity: orderQuantity,
            requestedPrice: orderType === 'LIMIT' ? at : null,
            reason: `차트 빠른주문 (${typeLabel})`,
          });

          if (result.pending) {
            toast.info('지정가 주문을 접수했습니다.', '조건에 닿으면 자동으로 체결됩니다.');
          } else {
            const t = result.trade!;
            const pnl =
              t.pnl != null
                ? ` · 실현손익 ${formatSignedMoney(t.pnl, currency)} (${formatSigned(t.pnlPercent, 2, '%')})`
                : '';
            toast.success(
              `${label} 체결`,
              `${t.symbol} ${t.quantity}주 @ ${formatPrice(t.price, currency)}${pnl}`,
            );
          }
          refresh();
        } catch (e) {
          toast.error('주문에 실패했습니다.', e instanceof Error ? e.message : String(e));
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const cancelAll = () => {
    if (!pending.length) return;
    modal.confirm({
      title: `${symbol} 미체결 주문 취소`,
      message: `${symbol} 의 대기 중인 지정가 주문 ${pending.length}건을 취소합니다. 다른 종목의 주문은 그대로 남습니다.`,
      confirmText: `${symbol} 주문 취소`,
      danger: true,
      onConfirm: async () => {
        await Promise.allSettled(pending.map((o) => cancelPaperOrder(o.id)));
        toast.success(`${symbol} 주문 ${pending.length}건을 취소했습니다.`);
        refresh();
      },
    });
  };

  const header = (
    <div className={`flex items-center gap-1.5 border-b border-border ${phone ? PANEL_X : 'px-2.5'} py-1.5`}>
      <span className="text-xs font-medium text-text-secondary">빠른주문</span>
      <span className="rounded bg-warning/15 px-1.5 py-0.5 text-caption font-medium text-warning">
        모의
      </span>
      {/* 어떤 종목을 주문하는지 패널 안에서 바로 보이게 한다 */}
      <StockName
        symbol={symbol}
        className="ml-auto min-w-0 text-caption text-text-primary"
        tickerClassName="text-text-muted"
      />
    </div>
  );

  if (!accounts.length && (accountsLoading || accountsError)) {
    // 계좌 목록을 받기 전에는 「계좌를 먼저 만드세요」 를 그리지 않는다 · 실패는 오류 + 다시 시도
    return (
      <div className={desk ? EMPTY_CARD_DESK : 'shrink-0 border-t border-border'}>
        {header}
        {accountsError ? (
          <div className="space-y-2 px-2.5 py-3">
            <p data-tone="error" className="text-caption leading-relaxed text-danger">계좌를 불러오지 못했습니다: {accountsError}</p>
            <Button size="sm" className="w-full" onClick={() => void reloadAccounts()}>
              다시 시도
            </Button>
          </div>
        ) : (
          <div className="space-y-2 px-2.5 py-3" aria-hidden>
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-7 w-full" />
          </div>
        )}
      </div>
    );
  }

  if (!accounts.length) {
    return (
      <div className={desk ? EMPTY_CARD_DESK : 'shrink-0 border-t border-border'}>
        {header}
        <div className="space-y-2 px-2.5 py-3">
          <p className="text-caption leading-relaxed text-text-muted">
            모의투자 계좌를 먼저 만드세요.
          </p>
          <Button variant="primary" size="sm" onClick={onGoToPaperTrading} className="w-full">
            계좌 생성
          </Button>
        </div>
      </div>
    );
  }

  const info = (label: string, value: string, tone = 'text-text-secondary') => (
    <div className="flex justify-between text-caption">
      <span className="text-text-muted">{label}</span>
      <span className={`tabular-nums ${tone}`}>{value}</span>
    </div>
  );

  /** 내 평균 · 현재 수익 줄 — 큰 화면과 같은 글 */
  const myInfo = (
    <div className="space-y-0.5 border-t border-border pt-1.5">
      {position ? (
        <>
          {info('내 주식 평균', formatPrice(position.avgPrice, currency))}
          {info(
            '현재 수익',
            position.unrealizedPnl != null
              ? formatSignedMoney(position.unrealizedPnl, currency)
              : '—',
            position.unrealizedPnl == null
              ? 'text-text-muted'
              : position.unrealizedPnl > 0
                ? 'text-bullish'
                : 'text-bearish',
          )}
        </>
      ) : positionsFor !== accountId ? (
        <p className="text-caption text-text-muted">확인 중…</p>
      ) : (
        <p className="text-caption text-text-muted">보유하지 않은 종목입니다</p>
      )}
    </div>
  );

  if (phone || desk) {
    // 폰 · 1280 이상 — 위 → 아래: 계좌 → [매수 | 매도] → [지정가 | 시장가] → 가격(지정가만) → 수량 → 가능 · 예상 줄 → 주문 단추 하나(색 = 고른 쪽)
    const sm = desk ? ('sm' as const) : undefined;
    const sideLabel = pickSide === 'BUY' ? '매수' : '매도';
    const typeLabel = pickType === 'MARKET' ? '시장가' : '지정가';
    const pickedQuantity = pickType === 'LIMIT' ? (pickSide === 'BUY' ? buyQuantity : sellQuantity) : pickSide === 'BUY' ? marketBuyQuantity : marketSellQuantity;
    const pickedAt = pickType === 'LIMIT' ? limitPrice : price;
    const presetButton = (key: string | number, text: string, onClick: () => void, pressed?: boolean) => (
      <Button key={key} variant="secondary" size={sm} aria-pressed={pressed} onClick={onClick} className={`w-full ${TOUCH_FIELD_H} ${pressed ? '!bg-bg-elevated' : ''}`}>
        {text}
      </Button>
    );
    const unitPicker = (
      <Segmented
        label="수량 단위"
        fieldRow
        size={sm}
        value={unit}
        onChange={(v) => {
          setUnit(v);
          setMaxMode(false);
        }}
        options={[
          { value: 'shares', label: '주' },
          { value: 'percent', label: '%' },
        ]}
      />
    );
    return (
      // 1280 이상 — 호가 카드 아래 카드 한 장(바탕 bg-secondary · 둥근 12 · 옆 8)
      <div data-testid="quick-order" className={desk ? 'mx-2 mb-2 flex shrink-0 flex-col rounded-xl bg-bg-secondary' : 'flex flex-col'}>
        {header}
        {/* 폰 탭 내용 왼쪽 끝 = 탭 줄 글자(PANEL_X) */}
        <div className={desk ? 'space-y-2 px-2.5 py-2' : `space-y-3 py-3 ${PANEL_X}`}>
          <Select size={sm} value={accountId ?? ''} onChange={(e) => selectAccount(Number(e.target.value))} className="w-full" aria-label="계좌">
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>

          <Segmented
            label="매수 · 매도"
            size={sm}
            full
            fieldRow
            value={pickSide}
            onChange={setPickSide}
            options={[
              { value: 'BUY', label: '매수', activeTone: 'buy' },
              { value: 'SELL', label: '매도', activeTone: 'sell' },
            ]}
          />
          <Segmented
            label="주문 종류"
            size={sm}
            full
            fieldRow
            value={pickType}
            onChange={setPickType}
            options={[
              { value: 'LIMIT', label: '지정가' },
              { value: 'MARKET', label: '시장가' },
            ]}
          />

          {pickType === 'LIMIT' && (
            <div className={desk ? 'flex items-center gap-1.5' : 'flex items-center gap-2'}>
              <span className={`shrink-0 text-caption text-text-muted ${ORDER_LABEL_W}`}>가격</span>
              {/* 금액 칸 — 입력하는 동안에도 천 단위 쉼표(thousands). limitText 는 쉼표 없는 숫자 문자열 그대로(주문 가격에 쉼표 없음) */}
              <NumberField
                size={sm}
                thousands
                decimals={currency === 'KRW' ? 0 : 2}
                value={limitText}
                onValue={(raw) => {
                  setLimitText(raw);
                  setTouched(true);
                }}
                aria-label="지정가 가격"
                invalid={Boolean(limitText) && limitPrice == null}
                boxClassName="min-w-0 flex-1"
              />
              <Button
                variant="secondary"
                size={sm}
                onClick={() => {
                  if (price != null) setLimitText(priceText(price, currency));
                  setTouched(false);
                }}
                disabled={price == null}
                className={desk ? `shrink-0 ${ORDER_TRAIL_W} ${TOUCH_FIELD_H}` : TOUCH_FIELD_H}
              >
                현재가
              </Button>
            </div>
          )}

          <div className={desk ? 'space-y-1' : 'space-y-2'}>
            <div className={desk ? 'flex items-center gap-1.5' : 'flex items-center gap-2'}>
              <span className={`shrink-0 text-caption text-text-muted ${ORDER_LABEL_W}`}>수량</span>
              <NumberField
                size={sm}
                min={0}
                max={unit === 'percent' ? 100 : undefined}
                value={unit === 'shares' ? quantity : percent}
                text={unit === 'shares' && maxMode ? '최대' : undefined}
                onValue={(raw) => {
                  setMaxMode(false);
                  setQuantity(Math.max(0, Number(raw || 0)));
                }}
                onChange={(e) => {
                  if (unit === 'shares') {
                    setMaxMode(false);
                    setQuantity(Math.max(0, Number(e.target.value)));
                  } else setPercent(Math.min(100, Math.max(0, Number(e.target.value))));
                }}
                aria-label={unit === 'shares' ? '수량(주)' : '수량(현금의 %)'}
                className="min-w-0 flex-1"
              />
              {desk ? (
                // 1280 이상 — 「주 · %」 칸 폭 = 가격 줄 [현재가] 폭(입력칸 양쪽 끝이 맞는다)
                <div className={`shrink-0 ${ORDER_TRAIL_W} [&>div]:w-full [&_button]:flex-1`}>{unitPicker}</div>
              ) : (
                unitPicker
              )}
            </div>
            <div className={desk ? `grid grid-cols-4 gap-1 ${ORDER_INDENT}` : 'grid grid-cols-4 gap-2'}>
              {unit === 'shares' ? (
                <>
                  {SHARE_PRESETS.map((n) =>
                    presetButton(n, `${n}주`, () => {
                      setQuantity(n);
                      setMaxMode(false);
                    }),
                  )}
                  {presetButton('max', '최대', () => {
                    setQuantity(maxBuyable);
                    setMaxMode(true);
                  }, maxMode)}
                </>
              ) : (
                PERCENT_PRESETS.map((n) => presetButton(n, `${n}%`, () => setPercent(n), percent === n))
              )}
            </div>
            {quantityHint && <p className="text-right text-caption text-text-muted">{quantityHint}</p>}
          </div>

          <div className="space-y-0.5">
            {pickSide === 'BUY'
              ? info('매수 가능', fxMissing ? '환율 조회 실패' : fxPending || cash == null ? '확인 중…' : `${maxBuyable}주`)
              : info('매도 가능', `${held}주`)}
            {account && info('주문 가능', cash == null ? '확인 중…' : formatPrice(Math.max(0, cash), account.currency))}
            {info(
              `${sideLabel} 예상 (${unit === 'percent' ? `${percent}%, ` : ''}${pickType === 'LIMIT' ? '지정가' : '현재가'})`,
              formatPrice(estimateFor(pickSide, pickedQuantity, pickedAt), currency),
            )}
          </div>

          <Button
            variant={pickSide === 'BUY' ? 'buy' : 'sell'}
            onClick={() => order(pickSide, pickType)}
            disabled={orderDisabled(pickSide, pickType)}
            className={`w-full ${TOUCH_FIELD_H}`}
          >
            {typeLabel} {sideLabel}
          </Button>

          {pending.length > 0 && (
            <Button variant="secondary" onClick={cancelAll} className={`w-full ${TOUCH_FIELD_H}`}>
              {symbol} 대기 주문 취소 ({pending.length})
            </Button>
          )}

          {myInfo}
        </div>
      </div>
    );
  }

  // 패드 — 네 단추 배치(v2.88.0 그대로 · 1280 이상과 폰은 위 단추 하나)
  return (
    <div className="flex shrink-0 flex-col border-t border-border">
      {header}

      <div className="space-y-1.5 px-2.5 py-1.5">
        <Select size="sm"
          value={accountId ?? ''}
          onChange={(e) => selectAccount(Number(e.target.value))}
          className="w-full">
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </Select>

        {/* 수량 — 「이름 | 입력칸 | 주·%」 (가격 줄과 같은 세 칸 폭이라 입력칸 양쪽 끝이 맞는다) */}
        <div className="space-y-1">
          <div className="flex items-center gap-1.5">
            <span className={`shrink-0 text-caption text-text-muted ${ORDER_LABEL_W}`}>수량</span>
            <NumberField size="sm"
              min={0}
              max={unit === 'percent' ? 100 : undefined}
              value={unit === 'shares' ? quantity : percent}
              text={unit === 'shares' && maxMode ? '최대' : undefined}
              onValue={(raw) => {
                // 「최대」 상태에서 숫자를 치면 그 숫자만 남기고 숫자 입력으로 돌아온다
                setMaxMode(false);
                setQuantity(Math.max(0, Number(raw || 0)));
              }}
              onChange={(e) => {
                if (unit === 'shares') {
                  setMaxMode(false);
                  setQuantity(Math.max(0, Number(e.target.value)));
                } else setPercent(Math.min(100, Math.max(0, Number(e.target.value))));
              }}
              aria-label={unit === 'shares' ? '수량(주)' : '수량(현금의 %)'}
              className="min-w-0 flex-1" />
            <div className={`shrink-0 ${ORDER_TRAIL_W} [&>div]:w-full [&_button]:flex-1`}>
              <Segmented
                label="수량 단위"
                fieldRow
                size="sm"
                value={unit}
                onChange={(v) => {
                  setUnit(v);
                  setMaxMode(false);
                }}
                options={[
                  { value: 'shares', label: '주' },
                  { value: 'percent', label: '%' },
                ]}
              />
            </div>
          </div>

          {/* 프리셋은 단위에 따라 통째로 바뀐다 — 입력칸 왼쪽 끝부터 오른쪽 버튼 칸 끝까지 */}
          <div className={`flex gap-1 ${ORDER_INDENT}`}>
            {unit === 'shares' ? (
              <>
                {SHARE_PRESETS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => {
                      setQuantity(n);
                      setMaxMode(false);
                    }}
                    className={`flex-1 rounded-md bg-bg-tertiary py-0.5 text-caption text-text-secondary transition-colors hover:bg-bg-tertiary hover:text-text-primary ${TOUCH_FIELD_H}`}
                  >
                    {n}주
                  </button>
                ))}
                {/* 「최대」 — 매수는 그 주문 가격 기준 최대 · 매도는 보유 전부(숫자 수량은 풀릴 때를 위해 지금 매수 최대로 둔다) */}
                <button
                  type="button"
                  aria-pressed={maxMode}
                  onClick={() => {
                    setQuantity(maxBuyable);
                    setMaxMode(true);
                  }}
                  className={`flex-1 rounded-md py-0.5 text-caption transition-colors ${TOUCH_FIELD_H} ${
                    maxMode
                      ? 'bg-bg-elevated text-text-primary'
                      : 'bg-bg-tertiary text-text-secondary hover:bg-bg-tertiary hover:text-accent'
                  }`}
                >
                  최대
                </button>
              </>
            ) : (
              PERCENT_PRESETS.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setPercent(n)}
                  className={`flex-1 rounded-md py-0.5 text-caption transition-colors ${TOUCH_FIELD_H} ${
                    percent === n
                      ? 'bg-bg-elevated text-text-primary'
                      : 'bg-bg-tertiary text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {n}%
                </button>
              ))
            )}
          </div>

          {quantityHint && (
            <p className="text-right text-caption text-text-muted">{quantityHint}</p>
          )}
        </div>

        {/* 가격 칸 (지정가) — 호가 가격을 누르면 그 가격으로 채워진다 */}
        <div className="flex items-center gap-1.5">
          <span className={`shrink-0 text-caption text-text-muted ${ORDER_LABEL_W}`}>가격</span>
          {/*
            금액 칸 — 입력하는 동안에도 천 단위 쉼표(thousands · 263,500 · 1,234.56). 화면 글자만 쉼표이고
            limitText 는 쉼표 없는 숫자 문자열 그대로라 주문 가격(parsePrice)에 쉼표가 들어가지 않는다. 원화 정수 · 달러 소수 둘째 자리.
          */}
          <NumberField
            size="sm"
            thousands
            decimals={currency === 'KRW' ? 0 : 2}
            value={limitText}
            onValue={(raw) => {
              setLimitText(raw);
              setTouched(true);
            }}
            aria-label="지정가 가격"
            title="지정가 — 매수는 현재가가 이 가격 이하, 매도는 이 가격 이상이면 체결됩니다"
            invalid={Boolean(limitText) && limitPrice == null}
            boxClassName="min-w-0 flex-1"
          />
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              if (price != null) setLimitText(priceText(price, currency));
              setTouched(false);
            }}
            disabled={price == null}
            className={`shrink-0 ${ORDER_TRAIL_W} ${TOUCH_FIELD_H}`}
          >
            현재가
          </Button>
        </div>

        {/* 가능 수량 · 예상 금액 — 가격 칸(지정가) 기준. 시장가 주문은 확인 창에서 현재가로 다시 낸다 */}
        <div className="space-y-0.5">
          {info('매도 가능', `${held}주`)}
          {/* 환율을 못 받았으면 0 주라고 단언하지 않는다 — 잔고가 없다는 뜻으로 읽힌다. */}
          {info('매수 가능', fxMissing ? '환율 조회 실패' : fxPending || cash == null ? '확인 중…' : `${maxBuyable}주`)}
          {/* 주문 가능 = 현금 − 걸려 있는 지정가 매수에 묶인 돈(걸린 것이 없으면 현금과 같다) */}
          {account && info('주문 가능', cash == null ? '확인 중…' : formatPrice(Math.max(0, cash), account.currency))}
          {/* 예상 금액은 가격 칸(지정가) 기준 — 시장가는 확인 창에서 현재가로 다시 낸다 */}
          {info(unit === 'percent' ? `매도 예상 (${percent}%, 지정가)` : '매도 예상 (지정가)', formatPrice(sellEstimate, currency))}
          {info(unit === 'percent' ? `매수 예상 (${percent}%, 지정가)` : '매수 예상 (지정가)', formatPrice(buyEstimate, currency))}
        </div>

        {/* 주문 버튼 — 매수 초록 / 매도 빨강 (미국 증권 기준 · 색 정의는 `tokens` 한 곳) */}
        <div className={`grid grid-cols-2 gap-1${layout === 'pad' ? ' sticky bottom-0 z-10 border-t border-border bg-bg-primary py-1' : ''}`}>
          <button
            type="button"
            onClick={() => order('SELL', 'LIMIT')}
            disabled={busy || !price || !limitPrice || sellQuantity <= 0}
            data-tone="sell"
            className={`rounded-md py-1 text-caption font-medium transition-colors disabled:opacity-40 ${ORDER_SELL_COLOR} ${TOUCH_FIELD_H}`}
          >
            지정가 매도
          </button>
          <button
            type="button"
            onClick={() => order('BUY', 'LIMIT')}
            disabled={busy || !price || !limitPrice || buyQuantity <= 0}
            className={`rounded-md py-1 text-caption font-medium transition-colors disabled:opacity-40 ${ORDER_BUY_COLOR} ${TOUCH_FIELD_H}`}
          >
            지정가 매수
          </button>
          <button
            type="button"
            onClick={() => order('SELL', 'MARKET')}
            disabled={busy || !price || marketSellQuantity <= 0}
            data-tone="sell"
            className={`rounded-md py-1 text-caption font-medium transition-colors disabled:opacity-40 ${ORDER_SELL_COLOR} ${TOUCH_FIELD_H}`}
          >
            시장가 매도
          </button>
          <button
            type="button"
            onClick={() => order('BUY', 'MARKET')}
            disabled={busy || !price || marketBuyQuantity <= 0}
            className={`rounded-md py-1 text-caption font-medium transition-colors disabled:opacity-40 ${ORDER_BUY_COLOR} ${TOUCH_FIELD_H}`}
          >
            시장가 매수
          </button>
        </div>

        {/* 대기 주문이 있을 때만 — 없을 때 꺼진 버튼으로 자리를 차지하지 않는다(1280×1080 에서 빠른주문이 다 보이게) */}
        {pending.length > 0 && (
        <button
          type="button"
          onClick={cancelAll}
          disabled={!pending.length}
          className={`w-full rounded-md bg-bg-tertiary py-1 text-caption text-text-secondary transition-colors hover:bg-bg-tertiary hover:text-text-primary disabled:opacity-40 ${TOUCH_FIELD_H}`}
        >
          {symbol} 대기 주문 취소 ({pending.length})
        </button>
        )}

        {/* 내 정보 */}
        {myInfo}
      </div>
    </div>
  );
}
