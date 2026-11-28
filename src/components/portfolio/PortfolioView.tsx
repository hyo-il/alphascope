import { usePageTab } from '../../hooks/usePageTab';
import PageHeader from '../ui/PageHeader';
import InfoTip from '../ui/InfoTip';
import type { PageTab } from '../../types/nav';
import Holdings from './Holdings';
import { useLayoutMode } from '../../hooks/useLayoutMode';
import PaperTradingDashboard from '../paper-trading/PaperTradingDashboard';

/**
 * 계좌 > 포트폴리오 — **실제 계좌와 모의투자 계좌를 한 화면에서 전환**한다.
 *
 * 사용자가 묻는 것은 "내 계좌가 지금 어떤가" 하나이고,
 * 실제냐 모의냐는 그 안의 선택지다. 메뉴를 나눠 두면 같은 질문을 두 곳에서 하게 된다.
 *
 * ⚠️ 모의투자는 앱 내부 SQLite 에서만 움직인다 — 실제 주문은 어디에서도 나가지 않는다.
 */
/** 탭 목록은 `types/nav.ts` 의 `PAGE_TABS.portfolio` 한 곳 — 주소 `#/portfolio/{paper|real}` (첫 탭 = 모의투자) */
type AccountKind = PageTab<'portfolio'>;

/*
 * 계좌 '유형' 은 둘뿐이라 드롭다운이 아니라 **탭**이다.
 *
 * 여기도 `<select>` 면 그 아래 AccountManager 에도 개별 계좌를 고르는
 * 드롭다운이 있어 같은 모양이 두 줄로 겹친다. 그러면 상단의 "모의투자 계좌" 가
 * 계좌 **이름**처럼 읽혀, 새로 만든 계좌가 거기 안 보인다고 헷갈린다.
 * 모양을 갈라 두면 역할도 갈라진다 — 위는 유형(탭), 아래는 계좌(드롭다운).
 *
 * 라벨에서 '계좌'·'(토스증권)' 을 뺀 것도 같은 이유다. 탭은 유형만 가리켜야 한다.
 */
/** 모의 안내 글 한 곳 — 1280 딱지와 폰 · 패드 [?] 가 같이 쓴다(뜻을 빼지 않음) */
const PAPER_NO_ORDER = '실제 주문은 나가지 않습니다';
const PAPER_BADGE = `모의 — ${PAPER_NO_ORDER}`;

const ACCOUNTS: { id: AccountKind; label: string }[] = [
  { id: 'paper', label: '모의투자' },
  { id: 'real', label: '실제 계좌' },
];

interface Props {
  onSelectSymbol: (symbol: string) => void;
}

/*
 * 유형 탭은 주소와 짝인 `nav.sub` 다 —
 * 빠른주문의 [모의투자로 가기] 같은 곳은 `setPage('portfolio', 'paper')` 로 탭을 정해 연다.
 */
export default function PortfolioView({ onSelectSymbol }: Props) {
  const [account, setAccount] = usePageTab('portfolio');
  /** 폰 · 패드는 딱지 「모의」 한 낱말 + [?] 안에 「실제 주문은 나가지 않습니다」(v2.88.0 · 테마 9-2 22 · 30 · 38 — 줄바꿈되던 딱지). 1280 이상은 그대로 */
  const touch = useLayoutMode() !== 'desk';

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* 제목 줄 / 탭 줄을 나눈다 (한 줄이면 구분이 어렵다) */}
      <PageHeader
        title="계좌 관리"
        tabs={ACCOUNTS}
        value={account}
        onChange={setAccount}
        tabsLabel="계좌 유형"
        tabsRight={
          account === 'paper' ? (
            // 계좌 화면의 모의 안내는 여기 하나 — 긴 설명은 정보 아이콘에
            // 폰에서도 배지와 [ⓘ] 은 한 덩어리(배지 글은 넘치면 줄바꿈 · [ⓘ] 은 옆 — 시험 mobileaccount:test 8줄)
            <span className="flex items-center gap-1" data-testid="paper-badge">
              <span className="rounded bg-warning/15 px-2 py-0.5 text-caption text-warning">{touch ? '모의' : PAPER_BADGE}</span>
              <InfoTip label="모의투자 안내">
                {touch && `${PAPER_NO_ORDER}. `}
                모의투자 — 실제 거래가 아닙니다. 시세는 실시간이지만 주문·체결·잔고는 앱 안의 가상 자금으로만 처리되며, 증권사에 주문이 전송되지 않습니다.
              </InfoTip>
            </span>
          ) : null
        }
      />

      <div className="min-h-0 flex-1">
        {account === 'real' ? (
          <Holdings onSelectSymbol={onSelectSymbol} />
        ) : (
          <PaperTradingDashboard onSelectSymbol={onSelectSymbol} />
        )}
      </div>
    </div>
  );
}
