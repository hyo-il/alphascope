import { CARD_GRID, LIST_TABLE_ROW, TABLE_NAME_COL, TABLE_NUM_COL, TABLE_NUM_GAP } from '../ui/tokens';
import Button from '../ui/Button';
import AutoTradeIcon from '../ui/AutoTradeIcon';
import { useEffect, useMemo, useState, type DragEvent, type KeyboardEvent } from 'react';
import { ArrowDown, ArrowUp, GripVertical, LoaderCircle } from 'lucide-react';
import IconButton from '../ui/IconButton';
import { ICON_SM } from '../ui/icon';
import { useFlipReorder } from '../../hooks/useFlipReorder';
import { Skeleton, SkeletonCards } from '../common/SkeletonLoader';
import type { AccountsView } from '../../types/paper';
import type { AccountOverviewItem, StrategyOverviewItem } from '../../hooks/usePaperOverview';
import { formatPrice, formatSignedMoney, formatSigned } from '../../utils/formatters';
import { toast } from '../../store/uiStore';
import { AUTO_TRADING_OFF_WHAT, autoTradeView } from '../../utils/autoTradeStatus';
import FeatureOff from '../ui/FeatureOff';
import { useTradingRules } from '../../hooks/useTradingRules';
import { ruleSafetyText } from '../../utils/ruleText';
import ScrollTable from '../ui/ScrollTable';
import DataCard, { DataCardList, DataCardRow } from '../ui/DataCard';
import { useLayoutMode } from '../../hooks/useLayoutMode';

/**
 * 계좌 **모아보기** — 계좌 관리에 들어가면 먼저 보이는 화면.
 *
 * 마스터-디테일이다: 여기는 "어느 계좌가 어떤가" 를 한눈에 보는 자리이고,
 * 카드를 누르면 지금까지의 상세 화면(잔고·보유·거래·자동매매 설정)으로 들어간다.
 * 계좌가 하나뿐이어도 카드 한 장을 그린다 — 계좌가 늘어날 때 화면이 달라지면
 * "내 계좌가 어디 갔나" 가 된다.
 *
 * ⚠️ 카드의 [켜기] 는 `AutoTradeBar` 와 **같은 가드**를 쓴다. 종목이 없거나 매매 규칙이 없으면
 * 켜 봐야 서버가 매 틱 `blockedReason` 만 돌려준다 — 그래서 켜지 말고 상세로 보낸다.
 */
/**
 * 상태별 테두리. **색만으로 구분하지 않는다** — 배지의 기호(●◐⚠○)와 글자가 함께 간다.
 *
 * ⚠️ **두께는 `ring`(box-shadow)으로 낸다. `border` 폭은 네 상태 모두 1px 고정이다.**
 * border 폭을 상태마다 다르게 두면 자리를 차지해서, 5초 폴링으로 상태가 바뀌는 순간
 * 카드 안쪽 내용이 1~2px 밀린다(대기 → 꺼짐에서 글자가 움찔거린다). ring 은 자리를 차지하지 않는다.
 *
 * 세기는 **대기 < 가동 중 ≤ 멈춤** 이다. 멈춤은 사람이 고쳐야 하는 유일한 상태라
 * 가동 중보다 약해 보이면 안 된다.
 * ⚠️ 대기를 옅게만 두지 말 것 — 이 앱은 한국 시간 **낮**에 주로 쓰는데 그때 미국 장은 닫혀 있어
 * **켜 둔 계좌가 대부분 대기**다(1px · 30% 는 사실상 보이지 않는다).
 */
const BORDER: Record<string, string> = {
  running: 'border border-bullish ring-[3px] ring-bullish shadow-lg shadow-bullish/30',
  waiting: 'border border-bullish/50 ring-2 ring-bullish/35',
  blocked: 'border border-warning ring-[3px] ring-warning shadow-lg shadow-warning/30',
  off: 'border border-border',
};

const BADGE: Record<string, string> = {
  running: 'bg-bullish/15 text-bullish',
  // 대기 배지는 중립색이다 — 청록을 여기까지 쓰면 가동 중과 구분이 흐려진다.
  waiting: 'bg-bg-tertiary text-text-secondary',
  blocked: 'bg-warning/15 text-warning',
  off: 'bg-bg-tertiary text-text-muted',
};

export default function AccountsOverview({
  accounts,
  strategies,
  error,
  hasAccounts,
  view: shownView,
  selectedId,
  onOpen,
  onToggleAuto,
  onReorder,
}: {
  accounts: AccountOverviewItem[] | null;
  strategies: StrategyOverviewItem[] | null;
  error: string | null;
  /**
   * 계좌 목록(`/api/paper/accounts`) 조회는 성공했는가.
   * 그쪽은 되는데 모아보기 묶음 라우트만 실패했다면 **서버가 옛 버전**일 가능성이 가장 높다
   * (옛 서버에는 `/accounts/overview` 가 없어 `/:id` 에 걸리고 'accountId 가 필요합니다' 가 난다).
   */
  hasAccounts: boolean;
  /** 보기 — 카드 · 목록(서버 저장, `useAccountsView`). `null` = 아직 받는 중(로딩을 보인다) */
  view: AccountsView | null;
  /** 지금 다른 화면들이 보고 있는 계좌 — **테두리가 아니라 태그**로 표시한다 */
  selectedId: number | null;
  onOpen: (accountId: number) => void;
  /** 켜기/끄기 — 실패는 이 컴포넌트가 토스트로 알린다 */
  onToggleAuto: (accountId: number, enabled: boolean) => Promise<void>;
  /** 계좌 순서 저장 — 새 순서(계좌 id 전부). 실패하면 던진다 → 이 컴포넌트가 원래 순서로 되돌리고 알린다 */
  onReorder: (ids: number[]) => Promise<void>;
}) {
  const [busyId, setBusyId] = useState<number | null>(null);
  /** 폰 — 목록 보기를 표 대신 4-1 카드로(v2.88.0 · 테마 9-2 31 — 줄 글이 겹쳤다). 패드 · 1280 이상은 표 그대로 */
  const layout = useLayoutMode();
  const phone = layout === 'phone';
  /** 1280 이상 카드 보기 — 3칸 격자 · 카드에 현금 · 주식 두 줄(v2.90.0 · 테마 9-3 P6 · 값은 같은 응답 그대로) */
  const desk = layout === 'desk';
  /*
   * 계좌 순서 바꾸기 (사용자 결정: 카드 보기 = 끌어 옮기기 · 목록 보기 = 끌어 옮기기 + ↑↓). 두 보기가 같은 함수(`moveAccount`)를 쓴다. 관심 목록 편집 창과 같은 끌기 방식·피드백
   * (끄는 원래 자리 = 점선 · 놓을 자리 = 파란 줄 · FLIP 미끄러짐). 바꾸는 즉시 서버에 저장하고, 저장하는 동안은 화면에 새 순서를 먼저 보인다.
   * 실패하면 원래 순서로 되돌리고 알린다. 순서의 출처는 서버(`listAccounts()` — sort_order) 하나다.
   */
  const [pendingOrder, setPendingOrder] = useState<number[] | null>(null);
  const [savingOrder, setSavingOrder] = useState(false);
  const [dragId, setDragId] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const shown = useMemo(() => {
    if (!accounts || !pendingOrder) return accounts;
    const byId = new Map(accounts.map((a) => [a.account.id, a]));
    const ordered = pendingOrder.map((id) => byId.get(id)).filter((a): a is AccountOverviewItem => Boolean(a));
    // 저장하는 사이 계좌가 늘거나 줄었으면 서버 목록을 그대로 쓴다
    return ordered.length === accounts.length ? ordered : accounts;
  }, [accounts, pendingOrder]);
  // 서버가 준 순서가 새 순서와 같아지면 화면 쪽 순서를 버린다(출처는 서버 하나)
  useEffect(() => {
    if (pendingOrder && !savingOrder && accounts && accounts.map((a) => a.account.id).join(',') === pendingOrder.join(',')) setPendingOrder(null);
  }, [accounts, pendingOrder, savingOrder]);
  const flip = useFlipReorder((shown ?? []).map((a) => a.account.id).join(','));

  const moveAccount = async (id: number, to: number) => {
    if (!shown || savingOrder) return;
    const ids = shown.map((a) => a.account.id);
    const from = ids.indexOf(id);
    const target = Math.max(0, Math.min(ids.length - 1, from < to ? to - 1 : to));
    if (from < 0 || from === target) return;
    ids.splice(from, 1);
    ids.splice(target, 0, id);
    const before = pendingOrder;
    setPendingOrder(ids);
    setSavingOrder(true);
    try {
      await onReorder(ids);
    } catch (e) {
      setPendingOrder(before);
      toast.error('순서를 바꾸지 못했습니다', (e as Error).message);
    } finally {
      setSavingOrder(false);
    }
  };
  const { rules } = useTradingRules();
  const ruleOf = (id: number | null) => (id != null ? (rules?.find((r) => r.id === id) ?? null) : null);
  const ruleName = (id: number | null) => (id == null ? '없음' : (ruleOf(id)?.name ?? '—'));

  const strategyOf = (accountId: number) =>
    strategies?.find((s) => s.strategy.accountId === accountId) ?? null;

  /**
   * 끌기 — 두 보기가 같이 쓴다. 짧은 클릭은 브라우저가 끌기와 갈라 주므로 열기는 그대로다.
   * 놓을 자리(새 순서의 끼울 위치 0…N):
   * - 카드 · 목록 같은 규칙 = **끄는 것보다 뒤(아래) 칸에 올리면 그 칸 뒤 · 앞(위) 칸이면 그 칸 앞**(칸 어디에 놓아도 — 한 줄 2장 카드의 다음 줄 카드도 같다).
   *   반쪽(왼쪽/오른쪽 · 위/아래)으로 가르면, 바로 다음 칸의 앞 반에 놓으면 「그 칸 앞」 = 원래 자리라 순서가 바뀌지 않았다(목록 v2.52.0 · 카드 v2.52.3).
   * - 목록은 마지막 줄 아래 빈 곳 = 맨 끝(`listEndDrop`).
   * 놓는 순간의 자리는 drop 이 난 그 칸으로 다시 낸다(`slotOf`) — 마지막 dragover 의 상태(dropIndex)는 아직 그려지기 전이면 한 칸 앞 값일 수 있다.
   */
  const slotOf = (index: number): number | null => {
    const from = (shown ?? []).findIndex((a) => a.account.id === dragId);
    if (from < 0 || index === from) return null;
    return index > from ? index + 1 : index;
  };
  const dragProps = (item: AccountOverviewItem, index: number, count: number) => ({
    draggable: count > 1 && !savingOrder,
    onDragStart: (e: DragEvent) => {
      e.dataTransfer.effectAllowed = 'move';
      setDragId(item.account.id);
    },
    onDragEnd: () => {
      setDragId(null);
      setDropIndex(null);
    },
    onDragOver: (e: DragEvent) => {
      if (dragId == null) return;
      e.preventDefault();
      setDropIndex(slotOf(index));
    },
    onDrop: (e: DragEvent) => {
      if (dragId == null) return;
      e.preventDefault();
      e.stopPropagation();
      const id = dragId;
      const slot = slotOf(index);
      setDragId(null);
      setDropIndex(null);
      if (slot != null) void moveAccount(id, slot);
    },
  });
  /** 목록 보기 — 마지막 줄 **아래** 빈 곳에 놓으면 맨 끝(목록 위쪽 띠 · 여백은 아무 일 없음). 줄 위(`tr`)는 줄이 맡는다 */
  const listEndDrop = (count: number) => {
    const onEmpty = (e: DragEvent) => {
      if (dragId == null || (e.target as Element).closest('tr')) return false;
      const rows = (e.currentTarget as HTMLElement).querySelectorAll('tr[draggable]');
      const last = rows[rows.length - 1];
      return Boolean(last) && e.clientY > last.getBoundingClientRect().bottom;
    };
    const lastIsDragged = () => (shown ?? []).at(-1)?.account.id === dragId;
    return {
      onDragOver: (e: DragEvent) => {
        if (!onEmpty(e)) return;
        e.preventDefault();
        setDropIndex(lastIsDragged() ? null : count);
      },
      onDrop: (e: DragEvent) => {
        if (!onEmpty(e)) return;
        e.preventDefault();
        const id = dragId!;
        const skip = lastIsDragged();
        setDragId(null);
        setDropIndex(null);
        if (!skip) void moveAccount(id, count);
      },
    };
  };

  /**
   * 카드 · 목록 줄을 키로 열기 — 두 보기가 같이 쓴다. **카드·줄 자신에 초점이 있을 때만** 연다.
   * 안의 버튼([켜기/끄기] · [설정 열기] · ↑↓)에서 누른 Enter · Space 는 위로 올라와도 그 버튼의 몫이다 —
   * 막지 않으면 버튼 동작과 함께 상세까지 열린다.
   */
  const openOnKey = (e: KeyboardEvent, accountId: number) => {
    if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    onOpen(accountId);
  };

  const toggle = async (item: AccountOverviewItem, on: boolean) => {
    const found = strategyOf(item.account.id);
    if (on && found) {
      // 켤 수 없는 이유가 있으면 켜지 말고 그 계좌를 열어 준다 (AutoTradeBar 와 같은 판단).
      if (found.strategy.symbols.length === 0) {
        toast.warning('대상 종목이 없습니다', '계좌를 열어 [자동매매 설정] 에서 추가해 주세요');
        onOpen(item.account.id);
        return;
      }
      if (found.strategy.ruleId == null) {
        toast.warning('매매 규칙을 고르세요.', '계좌를 열어 [자동매매 설정] 의 「① 매매 규칙」 에서 고릅니다');
        onOpen(item.account.id);
        return;
      }
    }
    setBusyId(item.account.id);
    try {
      await onToggleAuto(item.account.id, on);
      toast.success(on ? '자동매매를 켰습니다' : '자동매매를 껐습니다', item.account.name);
    } catch (e) {
      toast.error('바꾸지 못했습니다', (e as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  /**
   * 목록 보기 — 계좌 하나에 한 줄, **핵심만**(사용자 결정). 동작은 카드와 같은 함수(`onOpen` · `toggle` · `moveAccount`)다.
   * 표라서 계좌마다 숫자 칸이 같은 x 에 선다. 순서는 끌기(세로 위치로 위/아래) + ↑↓.
   * 좁을 때는 규칙 이름 칸을 숨긴다(목록 폭 56rem 미만 — 1280 창에서 두 패널을 편 폭 842px 이 여기 든다. 큰 금액 + 긴 규칙 이름이면 이름 칸이 말줄임 「…」 만 남았다).
   * 컨테이너 기준이라 왼쪽 메뉴·오른쪽 패널을 접으면 보인다. 이름은 넘치면 말줄임 + title(최소 4rem 은 보인다).
   */
  /**
   * 폰 목록 보기 — 계좌 하나에 카드 한 장(4-1). 값 · 동작은 표 줄과 같은 함수(`onOpen` · `toggle` · `moveAccount`)다.
   * 줄 1 계좌 이름 + 「현재 계좌」 | 평가금액 · 줄 2 통화 · 자동매매 딱지 | 손익(수익률) · 카드 아래(누르는 곳 밖) 규칙 이름 | [켜기/끄기] ↑↓.
   * 끌어 옮기기는 없다(손가락 화면 — ↑↓ 로).
   */
  const renderPhoneList = (list: AccountOverviewItem[]) => {
    const many = list.length > 1;
    const serverOff = (strategies ?? []).some((s) => s.status?.serverEnabled === false);
    return (
      <>
        {serverOff && (
          <p className="mb-2 px-2 py-1 text-caption">
            <FeatureOff what={AUTO_TRADING_OFF_WHAT} />
          </p>
        )}
        <DataCardList>
          {list.map((item, index) => {
            const found = strategyOf(item.account.id);
            const strategy = found?.strategy;
            const on = Boolean(strategy?.enabled);
            const view = autoTradeView(strategy, found?.status);
            const currency = item.account.currency;
            const pnl = item.totalPnl ?? 0;
            const busy = busyId === item.account.id;
            const rule = strategy ? ruleName(strategy.ruleId) : null;
            return (
              <DataCard
                key={item.account.id}
                label={`${item.account.name} 계좌 열기`}
                onOpen={() => onOpen(item.account.id)}
                after={
                  <div className="mt-2 flex items-center justify-between gap-3">
                    <span className="min-w-0 break-keep text-caption text-text-secondary">{rule != null ? `규칙 「${rule}」` : ''}</span>
                    <span className="flex shrink-0 items-center gap-3">
                      <Button variant="secondary" size="sm" busy={busy} disabled={busy || !strategy} onClick={() => void toggle(item, !on)}>
                        {busy ? (on ? '끄는 중…' : '켜는 중…') : on ? '끄기' : '켜기'}
                      </Button>
                      {many && (
                        <>
                          <IconButton icon={ArrowUp} size="sm" label="위로" disabled={index === 0 || savingOrder} onClick={() => void moveAccount(item.account.id, index - 1)} />
                          <IconButton icon={ArrowDown} size="sm" label="아래로" disabled={index === list.length - 1 || savingOrder} onClick={() => void moveAccount(item.account.id, index + 2)} />
                        </>
                      )}
                    </span>
                  </div>
                }
              >
                <DataCardRow
                  left={
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="min-w-0 break-keep text-sm font-semibold text-text-primary">{item.account.name}</span>
                      {item.account.id === selectedId && (
                        <span className="shrink-0 rounded bg-bg-tertiary px-1.5 py-0.5 text-caption font-medium text-text-secondary">현재 계좌</span>
                      )}
                    </span>
                  }
                  right={
                    item.error ? (
                      <span data-tone="error" className="text-caption text-danger">
                        평가 실패
                      </span>
                    ) : (
                      <span className="text-sm font-semibold tabular-nums text-text-primary">{formatPrice(item.totalValue ?? 0, currency)}</span>
                    )
                  }
                />
                <DataCardRow
                  left={
                    <span className="flex items-center gap-2">
                      <span className="text-caption text-text-secondary">{currency}</span>
                      {strategies === null ? (
                        <Skeleton className="h-5 w-14" />
                      ) : (
                        <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-caption font-medium ${BADGE[view.state]}`}>
                          <AutoTradeIcon view={view} />
                          <span>{view.label}</span>
                        </span>
                      )}
                    </span>
                  }
                  right={
                    item.error ? null : (
                      <span className={`text-xs tabular-nums ${pnl > 0 ? 'text-bullish' : pnl < 0 ? 'text-bearish' : 'text-text-secondary'}`}>
                        {formatSignedMoney(pnl, currency)} ({formatSigned(item.totalReturn ?? 0, 2, '%')})
                      </span>
                    )
                  }
                />
                {item.error && <p className="text-caption text-text-secondary">{item.error}</p>}
                {view.reason && <p className="text-caption text-text-secondary">{view.reason}</p>}
              </DataCard>
            );
          })}
        </DataCardList>
      </>
    );
  };

  const renderList = (list: AccountOverviewItem[]) => {
    const many = list.length > 1;
    // 서버 스위치(AUTO_TRADING_ENABLED=false) 안내는 줄마다가 아니라 목록 위에 한 번만
    const serverOff = (strategies ?? []).some((s) => s.status?.serverEnabled === false);
    // 놓을 자리 — 파란 가로 줄(줄 위 · 맨 아래 줄은 아래도). 표 줄에는 위치를 줄 수 없어 칸마다 안쪽 그림자로 긋는다
    const dropLine = (index: number) =>
      dragId == null
        ? ''
        : dropIndex === index
          ? '[&>td]:shadow-[inset_0_2px_0_0_var(--color-accent)]'
          : dropIndex === index + 1 && index === list.length - 1
            ? '[&>td]:shadow-[inset_0_-2px_0_0_var(--color-accent)]'
            : '';
    return (
      <>
        {serverOff && (
          <p className="mb-2 px-2 py-1 text-caption">
            <FeatureOff what={AUTO_TRADING_OFF_WHAT} />
          </p>
        )}
        <ScrollTable pin={many ? 2 : 1} className="@container rounded-lg bg-bg-secondary">
          <table className="w-full table-auto border-collapse text-xs">
            <tbody>
              {list.map((item, index) => {
                const found = strategyOf(item.account.id);
                const strategy = found?.strategy;
                const on = Boolean(strategy?.enabled);
                const view = autoTradeView(strategy, found?.status);
                const currency = item.account.currency;
                const pnl = item.totalPnl ?? 0;
                const busy = busyId === item.account.id;
                const rule = strategy ? ruleName(strategy.ruleId) : null;
                return (
                  <tr
                    key={item.account.id}
                    ref={flip(String(item.account.id))}
                    role="button"
                    tabIndex={0}
                    aria-label={`${item.account.name} 계좌 열기`}
                    {...dragProps(item, index, list.length)}
                    onClick={() => onOpen(item.account.id)}
                    onKeyDown={(e) => openOnKey(e, item.account.id)}
                    className={`border-b border-border/30 last:border-b-0 transition-colors hover:bg-bg-tertiary/40 ${LIST_TABLE_ROW} ${
                      many ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                    } ${dragId === item.account.id ? 'opacity-40' : ''} ${dropLine(index)}`}
                  >
                    {many && (
                      <td className={`${TABLE_NUM_COL} pl-2 text-text-muted`}>
                        <span aria-hidden data-tip="끌어서 순서 바꾸기 (↑↓ 버튼으로도)" className="flex">
                          <GripVertical {...ICON_SM} />
                        </span>
                      </td>
                    )}
                    <td className={`${TABLE_NAME_COL} max-w-0 ${many ? 'pl-1' : 'pl-3'}`}>
                      <div className="flex min-w-0 items-center gap-2">
                        <span data-tip-clip={item.account.name} className="min-w-16 truncate text-sm font-medium text-text-primary">
                          {item.account.name}
                        </span>
                        <span className="shrink-0 text-caption text-text-muted">{currency}</span>
                        {item.account.id === selectedId && (
                          <span className="shrink-0 rounded bg-bg-tertiary px-1.5 py-0.5 text-caption font-medium text-text-secondary">
                            현재 계좌
                          </span>
                        )}
                      </div>
                    </td>
                    {item.error ? (
                      <td data-tone="error" colSpan={2} data-tip={item.error} className={`whitespace-nowrap ${TABLE_NUM_GAP} text-right text-caption text-danger`}>
                        평가 실패
                      </td>
                    ) : (
                      <>
                        <td className={`${TABLE_NUM_COL} ${TABLE_NUM_GAP} text-right font-medium tabular-nums text-text-primary`}>
                          {formatPrice(item.totalValue ?? 0, currency)}
                        </td>
                        <td
                          className={`${TABLE_NUM_COL} ${TABLE_NUM_GAP} text-right tabular-nums ${
                            pnl > 0 ? 'text-bullish' : pnl < 0 ? 'text-bearish' : 'text-text-secondary'
                          }`}
                        >
                          {formatSignedMoney(pnl, currency)} ({formatSigned(item.totalReturn ?? 0, 2, '%')})
                        </td>
                      </>
                    )}
                    <td className={`${TABLE_NUM_COL} ${TABLE_NUM_GAP}`}>
                      {/* 카드와 같은 배지 — 멈춤 이유는 줄이 길어지지 않게 title 로 · 자동매매 현황을 받기 전에는 「꺼짐」 으로 그리지 않는다 */}
                      {strategies === null ? (
                        <Skeleton className="h-5 w-14" />
                      ) : (
                        <span
                          data-tip={view.reason ?? undefined}
                          className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-caption font-medium ${BADGE[view.state]}`}
                        >
                          <AutoTradeIcon view={view} />
                          <span>{view.label}</span>
                        </span>
                      )}
                    </td>
                    {/* 카드와 같은 「규칙 「…」」 — 이름표가 없으면 「없음」 이 무엇이 없다는 말인지 읽히지 않는다 */}
                    <td className={`hidden max-w-40 ${TABLE_NUM_GAP} @4xl:table-cell`}>
                      {rule != null && (
                        <span data-tip-clip={`규칙 「${rule}」`} className="block truncate text-caption text-text-muted">
                          규칙 「{rule}」
                        </span>
                      )}
                    </td>
                    {/* 버튼 칸 — 누른 것이 줄 열기로 번지지 않게 막는다 */}
                    <td className={`${TABLE_NUM_COL} ${TABLE_NUM_GAP} ${many ? '' : 'pr-3'}`} onClick={(e) => e.stopPropagation()}>
                      <Button
                        variant="secondary"
                        size="sm"
                        busy={busy}
                        disabled={busy || !strategy}
                        onClick={() => void toggle(item, !on)}
                      >
                        {busy ? (on ? '끄는 중…' : '켜는 중…') : on ? '끄기' : '켜기'}
                      </Button>
                    </td>
                    {many && (
                      // ↑↓ — 끌기를 모르는 사람도 바꿀 수 있게(사용자 결정). 맨 위의 ↑ · 맨 아래의 ↓ 는 잠근다
                      <td className={`${TABLE_NUM_COL} pl-2 pr-2`} onClick={(e) => e.stopPropagation()}>
                        <span className="flex items-center">
                          <IconButton icon={ArrowUp} size="sm" label="위로" data-tip-side="right" disabled={index === 0 || savingOrder} onClick={() => void moveAccount(item.account.id, index - 1)} />
                          <IconButton icon={ArrowDown} size="sm" label="아래로" data-tip-side="right" disabled={index === list.length - 1 || savingOrder} onClick={() => void moveAccount(item.account.id, index + 2)} />
                        </span>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </ScrollTable>
      </>
    );
  };

  /*
    ⚠️ "불러오지 못했다" 와 "계좌가 없다" 를 같은 화면으로 그리지 않는다 —
    API 가 늦게 뜬 것뿐인데 계좌가 지워진 것처럼 보인다 (대시보드와 같은 규칙).
  */
  if (accounts === null) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <p className="text-center text-xs leading-relaxed text-text-muted">
          {error ? (
            <>
              계좌 목록을 불러오지 못했습니다.
              <br />
              <span className="text-text-muted">{error}</span>
              <br />
              저장된 계좌·보유 종목·거래 내역은 그대로 있습니다.
              {hasAccounts && (
                <>
                  <br />
                  <span className="text-warning">
                    서버가 옛 버전일 수 있습니다 — 서버를 다시 시작해 보세요.
                  </span>
                </>
              )}
            </>
          ) : (
            '계좌를 불러오는 중…'
          )}
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-4" {...(shownView === 'list' ? listEndDrop(shown?.length ?? 0) : {})}>
      {error && (
        <p className="mb-2 rounded-lg bg-warning/10 px-3 py-1.5 text-caption text-warning">
          최신 값을 받지 못했습니다 ({error}) — 아래는 마지막으로 받은 값입니다.
        </p>
      )}

      {savingOrder && (
        <p className="mb-2 flex items-center gap-1.5 text-caption text-text-muted" role="status">
          <LoaderCircle {...ICON_SM} className="animate-spin" />
          순서를 저장하는 중…
        </p>
      )}
      {shownView === null && accounts.length > 0 ? (
        // 보기를 받는 동안 — 카드로 그렸다가 목록으로 바뀌는 깜빡임을 막는다
        <SkeletonCards count={accounts.length} className={desk ? 'grid-cols-3' : CARD_GRID} />
      ) : shownView === 'list' && accounts.length > 0 ? (
        phone ? renderPhoneList(shown ?? []) : renderList(shown ?? [])
      ) : (
      <div data-testid="accounts-grid" className={`grid gap-3 ${desk ? 'grid-cols-3' : CARD_GRID}`}>
        {(shown ?? []).map((item, index, list) => {
          const dragFrom = list.findIndex((a) => a.account.id === dragId);
          const found = strategyOf(item.account.id);
          const strategy = found?.strategy;
          const status = found?.status;
          const on = Boolean(strategy?.enabled);
          const view = autoTradeView(strategy, status);
          const currency = item.account.currency;
          const pnl = item.totalPnl;

          return (
            <article
              key={item.account.id}
              ref={flip(String(item.account.id))}
              role="button"
              tabIndex={0}
              aria-label={desk ? `${item.account.name} 계좌 열기` : undefined}
              // 카드 전체를 잡아 끈다(관심 목록 편집과 같은 방식). 놓을 자리 규칙은 목록과 같다(`slotOf`)
              {...dragProps(item, index, list.length)}
              onClick={() => onOpen(item.account.id)}
              onKeyDown={(e) => openOnKey(e, item.account.id)}
              /*
                ⚠️ **테두리는 자동매매 상태 전용**이다. hover 가 테두리를 파랗게
                덮어쓰면 카드를 보려고 마우스를 올리는 순간 상태 표시가 사라진다.
                hover 는 배경으로만 알린다.
              */
              className={`relative rounded-lg bg-bg-secondary p-3 text-left transition-colors hover:bg-bg-tertiary/40 ${BORDER[view.state]} ${
                list.length > 1 ? 'cursor-grab active:cursor-grabbing' : ''
              } ${dragId === item.account.id ? 'border-dashed !border-accent/60 opacity-40' : ''}`}
            >
              {/* 놓을 자리 — 놓는 카드에 긋는다: 끄는 카드보다 앞 카드면 그 앞(왼쪽) · 뒤 카드면 그 뒤(오른쪽) 파란 세로 줄 */}
              {dragId != null && dropIndex === index && index < dragFrom && <span aria-hidden className="absolute inset-y-1 -left-1.5 w-1 -translate-x-1/2 rounded bg-accent" />}
              {dragId != null && dropIndex === index + 1 && index > dragFrom && (
                <span aria-hidden className="absolute inset-y-1 -right-1.5 w-1 translate-x-1/2 rounded bg-accent" />
              )}
              <header className="flex items-center gap-2">
                {list.length > 1 && (
                  <span /* 음수 여백(design:lint 허용 목록): 끌기 손잡이 아이콘의 빈 가장자리만큼 당겨 줄 왼쪽 끝에 맞춤 */ aria-hidden data-tip="끌어서 순서 바꾸기" className="-ml-1 shrink-0 text-text-muted">
                    <GripVertical {...ICON_SM} />
                  </span>
                )}
                <h3 className="min-w-0 truncate text-sm font-medium text-text-primary">
                  {item.account.name}
                </h3>
                <span className="shrink-0 text-caption text-text-muted">{currency}</span>
                {item.account.id === selectedId && (
                  <span className="ml-auto shrink-0 rounded bg-bg-tertiary px-1.5 py-0.5 text-caption font-medium text-text-secondary">
                    현재 계좌
                  </span>
                )}
              </header>

              {item.error ? (
                <p data-tone="error" className="mt-2 text-caption text-danger">평가 실패: {item.error}</p>
              ) : (
                <>
                  <p className="mt-2 text-sm font-semibold tabular-nums text-text-primary">
                    {formatPrice(item.totalValue ?? 0, currency)}
                  </p>
                  <p
                    className={`text-xs tabular-nums ${
                      (pnl ?? 0) > 0 ? 'text-bullish' : (pnl ?? 0) < 0 ? 'text-bearish' : 'text-text-secondary'
                    }`}
                  >
                    {formatSignedMoney(pnl ?? 0, currency)} ({formatSigned(item.totalReturn ?? 0, 2, '%')})
                  </p>
                  {desk ? (
                    // 이름(왼쪽) · 값(오른쪽 맞춤) 두 줄 — 값은 계좌 상세의 「현금」 · 「주식 평가액」 과 같은 식(quickorderui:test)
                    <dl className="mt-2 space-y-0.5 text-caption">
                      <div className="flex justify-between gap-2">
                        <dt className="text-text-secondary">현금</dt>
                        <dd data-testid="card-cash" className="tabular-nums text-text-primary">{formatPrice(item.account.currentCash, currency)}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-text-secondary">주식</dt>
                        <dd data-testid="card-stock" className="tabular-nums text-text-primary">{formatPrice(item.stockValue ?? 0, currency)}</dd>
                      </div>
                      {item.pendingOrders > 0 && <p className="text-right text-text-secondary">대기 주문 {item.pendingOrders}건</p>}
                    </dl>
                  ) : (
                  <p className="mt-1 text-caption text-text-muted">
                    현금 {formatPrice(item.account.currentCash, currency)} · 주식{' '}
                    {formatPrice(item.stockValue ?? 0, currency)}
                    {item.pendingOrders > 0 && ` · 대기 주문 ${item.pendingOrders}건`}
                  </p>
                  )}
                </>
              )}

              {/*
                서버 스위치로 자동매매가 꺼진 서버에서는 계좌 설정과 무관하게 알린다 —
                "켜기" 를 눌러도 돌지 않는다는 것을 모르면 고장으로 읽는다.
              */}
              {status && status.serverEnabled === false && !on && (
                <p className="mt-2 px-2 py-1 text-caption">
                  <FeatureOff what={AUTO_TRADING_OFF_WHAT} />
                </p>
              )}

              {/* 자동매매는 네 가지 상태다 — 가동 중 / 대기 / 멈춤 / 꺼짐 (utils/autoTradeStatus) */}
              <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-border pt-2">
                {/* 자동매매 현황을 받기 전에는 「꺼짐」 으로 그리지 않는다 */}
                {strategies === null ? (
                  <Skeleton className="h-5 w-24" />
                ) : (
                <span
                  data-tip={view.reason ?? undefined}
                  className={`flex items-center gap-1 rounded px-1.5 py-0.5 text-caption font-medium ${BADGE[view.state]}`}
                >
                  {/*
                    깜빡이는 것은 **가동 중의 점 하나뿐**이다. 동작 줄이기를 켠 사용자에게는
                    motion-safe 가 이걸 멈춘다.
                  */}
                  <AutoTradeIcon view={view} />
                  <span>
                    {view.state === 'blocked' ? `멈춤: ${view.reason}` : view.label}
                  </span>
                </span>
                )}

                {view.hint && <span className="text-caption text-text-muted">{view.hint}</span>}

                {view.state === 'running' && status && !view.busy && strategy && (
                  <span className="text-caption text-text-muted">
                    오늘 판단 {status.judgedToday}/{strategy.symbols.length}종목
                  </span>
                )}

                {/* 사람이 고쳐야 하는 상태에서만 길을 열어 준다 (서버 스위치로 꺼진 것은 설정으로 못 푼다) */}
                {view.state === 'blocked' && view.fixable !== false && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpen(item.account.id);
                    }}
                    className="rounded border border-warning/50 px-1.5 py-0.5 text-caption font-medium text-warning transition-colors hover:bg-warning/15"
                  >
                    설정 열기
                  </button>
                )}

                {strategy && (
                  <span className="text-caption text-text-muted">
                    규칙 「{ruleName(strategy.ruleId)}」 · 대상 {strategy.symbols.length}종목 ·
                    비중 {strategy.positionSizePercent}%
                  </span>
                )}

                {/* 카드마다 파란 버튼이 생기지 않게 켜기 · 끄기 모두 보조 버튼 — 파랑은 화면의 주요 실행 하나만 · 빨강은 하락 · 매도 · 틀린 칸에만 */}
                <Button
                  variant="secondary"
                  size="sm"
                  className="ml-auto"
                  busy={busyId === item.account.id}
                  disabled={busyId === item.account.id || !strategy}
                  onClick={(e) => {
                    // 카드 클릭(상세 열기)과 겹치면 켜려다 화면이 바뀐다.
                    e.stopPropagation();
                    void toggle(item, !on);
                  }}
                >
                  {busyId === item.account.id ? (on ? '끄는 중…' : '켜는 중…') : on ? '끄기' : '켜기'}
                </Button>
              </div>
              {/* 손절·익절·트레일링 한 줄 — 안전장치를 모아보기에서도 한눈에. 이 계좌 규칙의 값(utils/ruleText) */}
              {strategy && ruleOf(strategy.ruleId) && (
                <p className="mt-1.5 text-caption font-medium text-text-secondary">{ruleSafetyText(ruleOf(strategy.ruleId)!)}</p>
              )}
            </article>
          );
        })}
      </div>
      )}
    </div>
  );
}
