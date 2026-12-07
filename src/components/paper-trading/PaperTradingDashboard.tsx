import Button from '../ui/Button';
import InfoTip from '../ui/InfoTip';
import EmptyState from '../ui/EmptyState';
import { Wallet } from 'lucide-react';
import Segmented from '../ui/Segmented';
import Chip from '../ui/Chip';
import { DataCardSkeleton } from '../ui/DataCard';
import { TOUCH_BAR_PAD, TOUCH_WRAP_GAP } from '../ui/tokens';
import { useLayoutMode } from '../../hooks/useLayoutMode';
import { useAccountsView } from '../../hooks/useAccountsView';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTitleBarSlot } from '../ui/titleBarSlot';
import { Skeleton, SkeletonCards, SkeletonTable } from '../common/SkeletonLoader';
import {
  usePaperAccountDetail,
  usePaperAccounts,
  usePaperOrders,
  usePaperPerformance,
  usePaperTrades,
  reorderPaperAccounts,
} from '../../hooks/usePaperTrading';
import AccountManager from './AccountManager';
import AccountsOverview from './AccountsOverview';
import CreateAccountForm from './CreateAccountForm';
import AutoTradeWizard from './AutoTradeWizard';
import { usePaperAccountsOverview, useAutoTradingOverview } from '../../hooks/usePaperOverview';
import AutoTradeBar from './AutoTradeBar';
import PerformanceChart from './PerformanceChart';
import PerformanceStats from './PerformanceStats';
import PositionList from './PositionList';
import TradeHistory from './TradeHistory';
import AiCheckHistoryPanel from './AiCheckHistoryPanel';
import { useAiCheckHistory } from '../../hooks/useAiCheckHistory';
import { toast } from '../../store/uiStore';
import { changeColor, formatPrice, formatSignedMoney, formatSigned, moneyDigits } from '../../utils/formatters';
import { autoTradeView } from '../../utils/autoTradeStatus';

interface Props {
  onSelectSymbol: (symbol: string) => void;
}

type Tab = 'positions' | 'trades' | 'performance' | 'aiCheck';
/**
 * 계좌 관리는 **모아보기 → 상세** 두 화면이다 (2026-09-22).
 * 들어오면 전 계좌를 카드로 먼저 보여 준다 — 계좌가 여럿이면 "어느 계좌가 어떤가" 가 먼저 궁금하고,
 * 하나뿐이어도 카드 한 장이라 화면 구조가 달라지지 않는다.
 */
type View = 'overview' | 'detail';

const TABS: { id: Tab; label: string }[] = [
  { id: 'positions', label: '보유 종목' },
  { id: 'trades', label: '거래내역' },
  { id: 'performance', label: '성과분석' },
];
/**
 * 이 브라우저 탭이 열려 있는 동안 계좌 화면이 보던 자리(모아보기/상세 · 그 계좌 · 아래 탭) — 종목 이름으로 차트에 다녀와도 그대로 연다.
 * 화면을 바꾸면 이 컴포넌트가 사라졌다 다시 만들어져 `useState` 가 처음으로 돌아가므로 모듈에 둔다(`useAccountsView` 와 같은 방식).
 * 서버에는 두지 않는다 — 새로고침하면 처음(모아보기)이다. 기억한 계좌가 없어졌거나 현재 계좌가 바뀌었으면 모아보기로 연다.
 */
const remembered: { view: View; tab: Tab; accountId: number | null } = { view: 'overview', tab: 'positions', accountId: null };

/** AI 검증 기록 탭 — 그 계좌에 기록이 있거나 AI 검증이 켜져 있을 때만 */
const AI_TAB: { id: Tab; label: string } = { id: 'aiCheck', label: 'AI 검증 기록' };

/**
 * 모의투자 대시보드.
 *
 * ⚠️ 실제 주문은 어디에서도 나가지 않는다. 시세만 토스 실 API 를 읽고,
 * 주문·체결·잔고·손익은 전부 앱 내부 SQLite 에서만 움직인다.
 */
export default function PaperTradingDashboard({ onSelectSymbol }: Props) {
  const {
    accounts,
    selectedId,
    select,
    loading,
    error: accountsError,
    reload: reloadAccounts,
    create,
    remove,
    reset,
  } = usePaperAccounts();
  const { detail, error, refresh } = usePaperAccountDetail(selectedId);
  const [tab, setTab] = useState<Tab>(remembered.tab);
  const [view, setView] = useState<View>(() =>
    remembered.view === 'detail' && remembered.accountId != null && remembered.accountId === selectedId ? 'detail' : 'overview',
  );
  /*
   * 되살린 상세의 계좌가 그 사이 지워졌으면 모아보기로 — 들고 있던 목록은 옛 목록일 수 있어 서버 목록을 새로 받아 그 안에서 찾는다.
   * (목록 복구가 현재 계좌를 첫 계좌로 바꾸는 것을 기다려 비교하면, 확인이 다시 그려지기 전에 끝나 놓친다)
   */
  useEffect(() => {
    const id = view === 'detail' ? remembered.accountId : null;
    if (id == null) return;
    let alive = true;
    fetch('/api/paper/accounts')
      .then((res) => (res.ok ? (res.json() as Promise<{ accounts?: { id: number }[] }>) : null))
      .then((body) => {
        if (!alive) return;
        // 확인하지 못했으면(받기 실패) 모아보기 — 지워진 계좌 상세에 남지 않게
        if (!body?.accounts || !body.accounts.some((a) => a.id === id)) setView('overview');
        void reloadAccounts();
      })
      .catch(() => alive && setView('overview'));
    return () => {
      alive = false;
    };
    // 처음 그릴 때 한 번만(되살린 경우)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    remembered.view = view;
    remembered.tab = tab;
    remembered.accountId = selectedId;
  }, [view, tab, selectedId]);
  /** 모아보기 헤더의 생성 폼 펼침 여부 */
  const [creatingInOverview, setCreatingInOverview] = useState(false);
  /** 자동매매 처음 켜기 안내 */
  const [wizardOpen, setWizardOpen] = useState(false);
  // 모아보기가 보일 때만 폴링한다 — 상세로 들어가면 그쪽이 1초로 본다.
  const overview = usePaperAccountsOverview(view === 'overview');
  const autoOverview = useAutoTradingOverview(view === 'overview');
  /** 모아보기의 보기(카드 · 목록) — 서버 저장이라 모든 기기에서 같다 */
  const accountsView = useAccountsView();
  /** 주문·취소 후 목록을 다시 읽기 위한 카운터 */
  const [version, setVersion] = useState(0);
  /** 폰은 보유 종목을 카드로(테마 4-1) — 받기 전 모양도 카드 */
  const phone = useLayoutMode() === 'phone';
  /** 1280 이상 제목 줄의 주 단추 자리(폰 · 패드 · 그리기 전은 null — 그때는 지금 자리에 그린다) */
  const titleSlot = useTitleBarSlot();

  const { trades, cashFlows, loaded: tradesLoaded } = usePaperTrades(selectedId, version);
  const orders = usePaperOrders(selectedId, version);
  const perf = usePaperPerformance(selectedId, version);
  const aiHistory = useAiCheckHistory(view === 'detail' ? selectedId : null, version + (tab === 'aiCheck' ? 1 : 0));
  const tabs = aiHistory.visible ? [...TABS, AI_TAB] : TABS;
  // AI 검증 기록 탭을 보던 중 그 탭이 없는 계좌로 바꾸면(받은 뒤에) 보유 종목으로
  useEffect(() => {
    if (tab === 'aiCheck' && aiHistory.data && !aiHistory.visible) setTab('positions');
  }, [tab, aiHistory.data, aiHistory.visible]);

  const openAccount = (id: number) => {
    select(id);
    setView('detail');
  };

  /** 카드에서 바로 켜고 끈다 — 저장은 계좌별 설정 API 하나뿐이다 */
  const toggleAuto = async (accountId: number, enabled: boolean) => {
    const res = await fetch(`/api/auto-trading/strategies/${accountId}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ enabled }),
    });
    const body = (await res.json()) as { error?: string };
    if (!res.ok || body.error) throw new Error(body.error ?? '저장에 실패했습니다.');
    await autoOverview.refresh();
  };

  const bump = () => {
    setVersion((n) => n + 1);
    refresh();
  };

  const currency = detail?.account.currency ?? 'KRW';

  /** 모아보기 헤더의 자동매매 요약 — 카드와 **같은 분류**를 센다 */
  const autoCounts = (autoOverview.items ?? []).reduce(
    (acc, s) => {
      acc[autoTradeView(s.strategy, s.status).state] += 1;
      return acc;
    },
    { running: 0, waiting: 0, blocked: 0, off: 0 },
  );

  /** 처음 켜기 버튼 강조 — 켜진 계좌가 없을 때 (모아보기 조회 전에는 강조하지 않는다) */
  const wizardHighlight = autoOverview.items ? !autoOverview.items.some((s) => s.strategy.enabled) : false;

  // 모의투자 안내는 계좌 화면 탭 줄의 배지 하나 + 정보 아이콘이다 (여러 곳에 두면 소음이 된다)

  if (loading) {
    // 계좌 목록이 오기 전에도 **실제와 같은 배치**를 그려 둔다.
    // 빈 화면을 잠깐 보여 주면 계좌가 없는 것으로 오해하게 된다.
    return (
      <div className="flex h-full flex-col">
        <div className="flex items-center gap-2 border-b border-border px-4 py-2">
          <Skeleton className="h-4 w-10" />
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-3 w-32" />
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-3 p-3">
          <SkeletonCards count={4} className="grid-cols-2 md:grid-cols-4" />
          <SkeletonTable rows={6} columns={5} />
        </div>
      </div>
    );
  }

  /*
   * ⚠️ **"불러오지 못했다" 와 "계좌가 없다" 를 절대 같은 화면으로 그리지 않는다.**
   * 앱 재실행 직후에는 API(4000)가 vite(5173)보다 늦게 떠서 첫 조회가 실패하는데,
   * 그때 '계좌 없음' 화면을 보여 주면 저장된 계좌가 지워진 것처럼 보인다.
   * (실제로 그 화면을 보고 계좌를 새로 만든 흔적이 DB 에 남아 있었다.)
   */
  if (accountsError && !accounts.length) {
    return (
      <div className="flex h-full flex-col">
        <div className="flex flex-1 flex-col items-center justify-center gap-3">
          <p className="text-center text-xs leading-relaxed text-text-secondary">
            계좌 목록을 불러오지 못했습니다.
            <br />
            <span className="text-text-muted">{accountsError}</span>
            <br />
            <span className="text-text-muted">
              저장된 계좌·보유 종목·거래 내역은 그대로 있습니다 (지워지지 않습니다).
            </span>
          </p>
          <Button variant="secondary" size="md"
            onClick={() => void reloadAccounts()}>
            다시 시도
          </Button>
        </div>
      </div>
    );
  }

  if (!accounts.length) {
    return (
      <div className="flex h-full flex-col">
        <AccountManager
          accounts={accounts}
          selectedId={selectedId}
          onSelect={select}
          onCreate={create}
          onReset={reset}
          onDelete={remove}
        />
        <EmptyState icon={Wallet} title="아직 모의투자 계좌가 없습니다" description="위의 [+ 새 계좌] 로 초기 자금을 정해 시작하세요." className="flex-1" />
      </div>
    );
  }

  // 계좌가 있으면 **모아보기가 먼저**다 (계좌가 하나여도 카드 한 장).
  if (view === 'overview') {
    return (
      <div className="flex h-full min-h-0 flex-col">
        {/* 손가락 화면은 줄바꿈된 단추 줄 사이를 넓힘 · 폰은 [ⓘ] 을 제목 바로 옆으로(혼자 떨어지지 않게 — 1280 이상 순서 그대로) */}
        <div className={`flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-4 py-2 ${TOUCH_WRAP_GAP} ${TOUCH_BAR_PAD}`}>
          <h2 className="text-sm font-semibold text-text-primary phone:order-first">계좌 모아보기</h2>
          {/*
            카드를 다 훑지 않아도 전체 자동매매 상태를 알 수 있게 한 줄로 센다.
            분류는 `utils/autoTradeStatus` 한 곳이라 카드와 숫자가 갈라지지 않는다.
          */}
          <span className="flex items-center gap-1 text-caption text-text-muted">
            자동매매
            {/* 현황을 받기 전에는 0 으로 그리지 않는다 */}
            {!autoOverview.items ? (
              <Skeleton className="h-3.5 w-40" />
            ) : (
            <>
            <span className="text-bullish">가동 {autoCounts.running}</span>
            <span className="text-border">·</span>
            <span className="text-text-secondary">대기 {autoCounts.waiting}</span>
            <span className="text-border">·</span>
            <span className="text-warning">멈춤 {autoCounts.blocked}</span>
            <span className="text-border">·</span>
            <span className="text-text-muted">꺼짐 {autoCounts.off}</span>
            </>
            )}
          </span>
          <InfoTip label="모아보기 쓰는 법" className="phone:order-first">
            계좌(카드 · 목록 줄)를 누르면 그 계좌의 잔고·거래·자동매매 설정으로 들어갑니다. 순서는 카드 보기에서는 끌어서, 목록 보기에서는 끌거나 ↑↓ 로 바꿉니다.
          </InfoTip>
          {/*
            계좌를 만드는 자리는 **전 계좌를 보는 화면**에도 있어야 한다 — 전략별로 계좌를
            나눠 비교하는 앱이라, 새 계좌를 만들고 싶어지는 순간이 바로 이 화면이다.
            ⚠️ 모아보기 조회가 실패해도 이 버튼은 그대로 보인다 (헤더는 대시보드에 있다).
          */}
          {/*
            자동매매 처음 켜기 — 켜진 계좌가 하나도 없으면 눈에 띄게, 그 밖에는 보통 버튼.
          */}
          {/* 1280 이상(v2.90.0 · 테마 9-3 P6) — 주 단추는 제목 줄의 [+ 새 계좌] 하나(포털) · [자동매매 처음 켜기] 는 늘 보조 단추 · 폰 · 패드는 그대로 */}
          <Button size="sm" variant={wizardHighlight && !titleSlot ? 'primary' : 'secondary'} onClick={() => setWizardOpen(true)} className="ml-auto">
            자동매매 처음 켜기
          </Button>
          {titleSlot ? (
            createPortal(
              // 새 계좌 줄을 펼친 동안은 그 줄의 [만들기] 가 주 단추 — 제목 줄 단추는 보조로(한 화면에 주 단추 하나)
              <Button variant={creatingInOverview ? 'secondary' : 'primary'} size="md" onClick={() => setCreatingInOverview((v) => !v)}>
                + 새 계좌
              </Button>,
              titleSlot,
            )
          ) : (
          <Button variant="secondary" size="sm"
            onClick={() => setCreatingInOverview((v) => !v)}>
            + 새 계좌
          </Button>
          )}
          {/* 보기 고르기 — 맨 위 오른쪽(사용자 결정). 계좌가 없거나 목록을 불러오지 못한 화면에서는 숨긴다 */}
          {accountsView.view && (overview.items?.length ?? 0) > 0 && (
            <Segmented
              size="sm"
              label="계좌 보기"
              value={accountsView.view}
              onChange={(v) => void accountsView.change(v)}
              options={[
                { value: 'card', label: '카드' },
                { value: 'list', label: '목록' },
              ]}
            />
          )}
          {creatingInOverview && (
            <CreateAccountForm
              onCreate={create}
              onDone={(account) => {
                setCreatingInOverview(false);
                /*
                  ⚠️ 5초 폴링을 기다리지 않는다 — "만들었는데 안 보인다" 가 된다.
                  `create` 가 이미 계좌 목록을 다시 읽고 선택까지 하지만,
                  모아보기 카드는 별도 묶음 라우트라 여기서 따로 받아야 한다.
                */
                void overview.refresh();
                void autoOverview.refresh();
                toast.success('계좌를 만들었습니다', account?.name);
                // 상세로 넘기지 않는다 — 새 카드가 목록에 보이는 것이 곧 확인이다.
              }}
              onCancel={() => setCreatingInOverview(false)}
            />
          )}
        </div>
        <AccountsOverview
          accounts={overview.items}
          strategies={autoOverview.items}
          error={overview.error ?? autoOverview.error}
          hasAccounts={accounts.length > 0}
          view={accountsView.view}
          selectedId={selectedId}
          onOpen={openAccount}
          onToggleAuto={toggleAuto}
          onReorder={async (ids) => {
            // 서버에 저장 → 앱 공유 계좌 목록이 그 순서로 바뀐다 → 모아보기 묶음도 다시 받는다(카드 순서 = 서버 순서)
            await reorderPaperAccounts(ids);
            await overview.refresh();
          }}
        />
        {wizardOpen && (
          <AutoTradeWizard
            accounts={overview.items ?? []}
            strategies={autoOverview.items ?? []}
            onCreateAccount={create}
            onDone={(accountId) => {
              setWizardOpen(false);
              void overview.refresh();
              void autoOverview.refresh();
              // 켠 계좌 상세로 — 자동매매 바 맨 위의 "지금 상태" 문장이 보인다
              openAccount(accountId);
            }}
            onClose={() => {
              setWizardOpen(false);
              void overview.refresh();
              void autoOverview.refresh();
            }}
          />
        )}
      </div>
    );
  }

  // 위(계좌 줄·자동매매 바·지금 조건·최근 판단)가 길어져도 아래 보유 종목·거래내역이 최소 320px 는 보이게 —
  // 자리가 모자라면 화면 전체가 스크롤된다 (「최근 판단 보기」 를 펼치면 아래가 0까지 줄었다)
  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto">

      <div className={`flex shrink-0 items-center gap-2 border-b border-border px-3 py-1.5 ${TOUCH_BAR_PAD}`}>
        <Button variant="secondary" size="sm"
          onClick={() => setView('overview')}>
          ← 계좌 모아보기
        </Button>
      </div>

      <AccountManager
        accounts={accounts}
        selectedId={selectedId}
        onSelect={select}
        onCreate={create}
        onReset={reset}
        onDelete={remove}
        onCopied={async (copy) => {
          await reloadAccounts();
          select(copy.id);
        }}
        withdrawable={detail && detail.account.id === selectedId ? detail.withdrawable : null}
        onCashMoved={async () => {
          // 원금(계좌 목록) · 잔고 · 거래 내역 · 성과를 새로 — 오른쪽 계좌 탭은 1초 폴링이 따라온다
          await reloadAccounts();
          bump();
        }}
      />

      {/* 계좌마다 독립된 자동매매 — 설정·상태는 서버가 단일 출처다 */}
      <AutoTradeBar accountId={selectedId} />

      {error && (
        <div data-tone="error" className="border-b border-danger/30 bg-danger/10 px-4 py-1.5 text-caption text-danger">
          {error}
        </div>
      )}

      <div className="flex min-h-[320px] flex-1 flex-col gap-3 overflow-hidden p-3">
        <div className="flex min-w-0 flex-1 flex-col gap-3 overflow-hidden">
          {!detail && <SkeletonCards count={4} className="shrink-0 grid-cols-2 md:grid-cols-4" />}
          {detail && (
            <div className="grid shrink-0 grid-cols-2 gap-2 md:grid-cols-4">
              {[
                { label: '총 평가금액', value: formatPrice(detail.totalValue, currency), tone: 'text-text-primary' },
                {
                  label: '총 손익',
                  value: formatSignedMoney(detail.totalPnl, currency),
                  tone: changeColor(detail.totalPnl, moneyDigits(currency), { flat: 'text-text-primary' }),
                  hint: `${formatSigned(detail.totalReturn, 2)}%`,
                },
                { label: '현금', value: formatPrice(detail.account.currentCash, currency), tone: 'text-text-secondary' },
                {
                  label: '주식 평가액',
                  value: formatPrice(detail.stockValue, currency),
                  tone: 'text-text-secondary',
                  hint: detail.pendingOrders ? `대기 주문 ${detail.pendingOrders}건` : undefined,
                },
              ].map((c) => (
                <div key={c.label} className="rounded-xl bg-bg-secondary px-3 py-2">
                  <p className="text-caption text-text-muted">{c.label}</p>
                  <p data-testid={`detail-${c.label}`} className={`text-sm font-semibold tabular-nums ${c.tone}`}>{c.value}</p>
                  {c.hint && <p className="text-caption text-text-muted">{c.hint}</p>}
                </div>
              ))}
            </div>
          )}

          {/* 폰 보유 종목은 카드(bg-secondary)라 이 판 바탕을 걷는다 — 카드가 판에 묻히지 않게(테마 4-1) */}
          <div className={`flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl bg-bg-secondary ${tab === 'positions' ? 'phone:bg-transparent' : ''}`}>
            <div className="flex shrink-0 items-center gap-1 border-b border-border px-2 py-1.5">
              {tabs.map((t) => (
                <Chip key={t.id} size="tab" selected={tab === t.id} onClick={() => setTab(t.id)}>
                  {t.label}
                </Chip>
              ))}
            </div>

            <div className="min-h-0 flex-1 overflow-auto">
              {/* 받기 전 = 스켈레톤(폰은 카드 모양) · 받기 실패 = 오류 + [다시 시도](「없음」 으로 그리지 않는다 — CLAUDE.md 2-3) */}
              {tab === 'positions' && !detail && error && (
                <div className="flex flex-col items-center gap-2 p-6 text-center">
                  <p data-tone="error" className="text-xs text-danger">보유 종목을 불러오지 못했습니다</p>
                  <Button variant="secondary" size="md" onClick={refresh}>
                    다시 시도
                  </Button>
                </div>
              )}
              {tab === 'positions' && !detail && !error && (
                <div className={phone ? 'pt-2' : 'p-3'}>
                  {phone ? <DataCardSkeleton count={3} /> : <SkeletonTable rows={4} columns={5} />}
                </div>
              )}
              {tab === 'positions' && detail && (
                <PositionList
                  positions={detail.positions}
                  onSelectSymbol={onSelectSymbol}
                />
              )}
              {/* 받기 전에는 스켈레톤 — 「거래 내역이 없습니다」 를 먼저 그리지 않는다(거래내역 탭으로 되살아날 때 바로 보인다) */}
              {tab === 'trades' && !tradesLoaded && (
                <div className="p-3">
                  <SkeletonTable rows={4} columns={6} />
                </div>
              )}
              {tab === 'trades' && tradesLoaded && (
                <TradeHistory trades={trades} cashFlows={cashFlows} currency={currency} orders={orders} onChanged={bump} onSelectSymbol={onSelectSymbol} />
              )}
              {tab === 'aiCheck' && (
                <AiCheckHistoryPanel data={aiHistory.data} loading={aiHistory.loading} error={aiHistory.error} onMore={aiHistory.more} onSelectSymbol={onSelectSymbol} />
              )}
              {tab === 'performance' && (
                <div className="flex h-full min-h-0 flex-col gap-3 p-3">
                  {perf ? (
                    <>
                      <PerformanceStats performance={perf.performance} currency={currency} />
                      <div className="min-h-[220px] flex-1">
                        <PerformanceChart snapshots={perf.snapshots} />
                      </div>
                    </>
                  ) : (
                    <>
                      <SkeletonCards count={4} className="grid-cols-2 md:grid-cols-4" />
                      <Skeleton className="min-h-[220px] flex-1 rounded-lg" />
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
