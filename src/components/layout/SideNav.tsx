import { useEffect, useState, type ReactNode } from 'react';
import { NAV_GROUPS, type NavGroup, type NavGroupId, type NavPageId } from '../../types/nav';
import { ChevronDown, ChevronLeft, ChevronRight, Search, Star, X } from 'lucide-react';
import Sheet from '../ui/Sheet';
import LogoMark from './LogoMark';
import { LOGOUT_ICON, NAV_ICON } from './navIcons';
import { ICON, ICON_LG, ICON_SM } from '../ui/icon';
import IconButton from '../ui/IconButton';

/**
 * 펼친 메뉴의 아이콘 칸 — **폭 고정**. 대메뉴와 로그아웃이 같은 칸을 쓴다 — 라벨 시작점이 한 줄에 선다.
 */
const ICON_SLOT = 'inline-flex w-5 shrink-0 justify-center';
const LogoutIcon = LOGOUT_ICON;
/** 패드 접힌 메뉴 줄 위아래 — 손가락 누르는 칸 44 이상(아이콘 20 + 이름 한 줄 + 12)이면서 줄이 늘어도(찾기 · 관심) 패드 가로 높이 744 안에 들어가게 */
const PAD_RAIL_PAD = 'py-1.5';

/**
 * 왼쪽 내비게이션 — **대메뉴 → 소메뉴 2단**이다.
 *
 * 평면 메뉴는 항목이 아홉 개까지 늘면서 아이콘만 보고 위치를 외워야 했다. 묶고 나니
 * 한 번에 보이는 것은 네 개고, 새 화면을 넣을 자리도 분명해진다.
 * 메뉴 목록 자체는 `types/nav.ts` 한 곳에 있다.
 *
 * 접으면 대메뉴 아이콘만 남고, 아이콘에 올리면 소메뉴가 옆으로 펼쳐진다(플라이아웃) —
 * 접힌 상태에서도 두 번 클릭으로 어디든 갈 수 있어야 한다.
 *
 * **로고는 홈 버튼이다** — 다른 웹사이트의 관례대로, 누르면 설정에서 고른 홈 화면(`appStore.goHome`)으로 간다.
 * 「홈」 대메뉴와 같은 함수다. 접힌 상태의 도형도 같은 역할을 한다.
 *
 * ⚠️ **설정은 맨 아래에 고정한다.** 차트·분석·계좌는 "지금 무엇을 보는가" 이고 설정은
 * "가끔 손대는 것" 이라 성격이 다르다. 위 목록에 섞어 두면 메뉴가 길어질수록 설정이
 * 스크롤 아래로 밀려 사라진다. `mt-auto` + 구분선으로 떼어 둔다.
 */
interface Props {
  page: NavPageId;
  group: NavGroupId;
  onSelectPage: (page: NavPageId) => void;
  onSelectGroup: (group: NavGroupId) => void;
  /** 로고 클릭 — 설정에서 고른 홈 화면으로(`appStore.goHome`) */
  onGoHome: () => void;
  /** 로그아웃 — 이 브라우저의 세션만 끊는다 (모든 기기는 설정 화면에서) */
  onLogout: () => void;
  /**
   * 패드 모양(v2.73.0 · 테마 5-3) — 접힌 메뉴(52)만 늘 보이고, [메뉴 펼치기] 는 펼친 메뉴(156)를 본문 위에 **덮어** 연다(옆 판 · 본문을 밀지 않음).
   * 접힌 메뉴 아래쪽(설정 위)에 [관심 목록](`onOpenWatch` — 관심 목록 옆 판). 없으면 큰 화면 그대로.
   */
  pad?: boolean;
  onOpenWatch?: () => void;
  /** 패드 [종목 찾기](v2.88.0 · 점검 125) — 패드는 위쪽 막대가 없어 종목 머리줄을 숨기는 화면(계좌 · 설정)에서 찾을 곳이 없었다. 폰 위쪽 막대 [종목 찾기] 와 같은 함수 */
  onOpenSearch?: () => void;
}

/** 위 목록 · 맨 아래 설정 — 폰 메뉴 서랍(`NavDrawer`)도 같은 나눔을 쓴다 */
export const MAIN_GROUPS = NAV_GROUPS.filter((g) => g.id !== 'settings');
export const SETTINGS_GROUP = NAV_GROUPS.find((g) => g.id === 'settings');

export default function SideNav({
  page,
  group,
  onSelectPage,
  onSelectGroup,
  onGoHome,
  onLogout,
  pad = false,
  onOpenWatch,
  onOpenSearch,
}: Props) {
  const [collapsedState, setCollapsed] = useState(false);
  /** 패드는 늘 접힌 메뉴 — 펼친 메뉴는 덮개 판(`overlayOpen`)으로 */
  const collapsed = pad || collapsedState;
  const [overlayOpen, setOverlayOpen] = useState(false);
  // 덮개 판에서 고르면 판을 닫는다(큰 화면은 닫을 판이 없어 그대로)
  const selectPage = (next: NavPageId) => {
    onSelectPage(next);
    setOverlayOpen(false);
  };
  const selectGroup = (next: NavGroupId) => {
    onSelectGroup(next);
    setOverlayOpen(false);
  };
  const goHome = () => {
    onGoHome();
    setOverlayOpen(false);
  };
  /** 접힌 상태에서 아이콘에 올린 대메뉴 — 소메뉴를 옆에 띄운다 */
  const [hovered, setHovered] = useState<NavGroupId | null>(null);
  /**
   * 보고 있는 대메뉴를 접었는지. **이 컴포넌트 안에만** 둔다 — 전역 상태·주소는 바꾸지 않는다(접기는 메뉴 표시일 뿐).
   * 저장하지 않는다(새로고침하면 펼친 채 시작).
   */
  const [foldedGroup, setFoldedGroup] = useState<NavGroupId | null>(null);
  // 대메뉴가 바뀌면(다른 대메뉴 클릭 · 로고 → 홈 · 화면 안 링크 · 주소 이동 · 뒤로 가기) 접힘을 지운다 — 한 곳에서
  useEffect(() => setFoldedGroup(null), [group]);

  /** 접힌 상태의 대메뉴 한 칸 (아이콘 + 호버 플라이아웃) */
  const collapsedGroup = (item: NavGroup) => {
    /** 소메뉴가 하나뿐이면 플라이아웃을 띄우지 않는다 — 대메뉴를 누르면 바로 그 화면이다(`showSinglePage` 인 실험실은 예외) */
    const flyout = hovered === item.id && (item.pages.length > 1 || item.showSinglePage);
    return (
      <div
        key={item.id}
        className="relative"
        onMouseEnter={() => setHovered(item.id)}
        onMouseLeave={() => setHovered(null)}
      >
        <button
          type="button"
          onClick={() => selectGroup(item.id)}
          data-tip={item.badge ? `${item.label} (${item.badge})` : item.label}
          // 펼침 메뉴가 열린 동안 툴팁 숨김 — 툴팁이 펼침 메뉴 글자를 가리지 않게(공용 툴팁이 판단 · 닫히면 0.3초 뒤 다시)
          data-tip-off={flyout || undefined}
          className={`flex w-full flex-col items-center gap-0.5 border-l-2 ${pad ? PAD_RAIL_PAD : 'py-2.5'} transition-colors ${
            group === item.id
              ? 'border-transparent bg-bg-tertiary text-text-primary'
              : 'border-transparent text-text-muted hover:bg-bg-tertiary/60 hover:text-text-primary'
          }`}
        >
          {(() => {
            const Icon = NAV_ICON[item.icon];
            return <Icon {...ICON_LG} />;
          })()}
          {/* 접힌 폭(52px)에는 짧은 이름 — 「차트·비교」「증시 일정」 은 들어가지 않는다 */}
          <span className="text-caption leading-tight">{item.shortLabel}</span>
        </button>

        {flyout && (
          <div className="absolute left-full top-0 z-50 ml-px w-40 rounded-lg bg-bg-elevated py-1 shadow-xl">
            {item.pages.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => selectPage(sub.id)}
                className={`block w-full whitespace-nowrap px-3 py-1.5 text-left text-xs transition-colors ${
                  page === sub.id
                    ? 'bg-bg-tertiary font-medium text-text-primary'
                    : 'text-text-secondary hover:bg-bg-tertiary hover:text-text-primary'
                }`}
              >
                {sub.label}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  /** 펼친 상태의 대메뉴 한 칸 (아코디언) */
  const expandedGroup = (item: NavGroup, touchRows = false) => {
    /*
     * 보고 있는 대메뉴도 **접을 수 있다** (2026-10-14 사용자 결정).
     * 접어도 그 대메뉴가 선택된 소메뉴와 같은 「밝은 바탕 + 흰 글자」 라 지금 어디에 있는지가 보인다.
     * 보고 있는 대메뉴를 누르면 이동하지 않고 접기 ↔ 펴기만 한다. 다른 대메뉴는 이동 + 펼침.
     */
    const current = group === item.id;
    /**
     * 소메뉴가 하나뿐인 대메뉴(증시 일정)와 소메뉴가 없는 「홈」(누르면 고른 홈 화면 — `setGroup` → `goHome`) —
     * 소메뉴 줄·화살표 없이 대메뉴가 곧 그 화면이다. 접기 대상이 아니다.
     * `showSinglePage`(실험실)는 예외 — 소메뉴 하나여도 줄을 보이고 접을 수 있다.
     */
    const single = item.pages.length <= 1 && !item.showSinglePage;
    const folded = current && !single && foldedGroup === item.id;
    const open = current && !folded;

    return (
      <div key={item.id} data-list className="space-y-1">
        <button
          type="button"
          onClick={() => {
            if (current && !single) setFoldedGroup(folded ? null : item.id);
            else selectGroup(item.id);
          }}
          aria-expanded={single ? undefined : open}
          className={`flex w-full items-center gap-1.5 rounded-md border-l-2 px-2.5 ${touchRows ? 'h-11' : 'py-2'} text-left text-xs transition-colors ${
            folded
              ? 'border-transparent bg-bg-tertiary font-medium text-text-primary'
              : open
                ? 'border-transparent font-medium text-text-primary'
                : 'border-transparent text-text-secondary hover:bg-bg-tertiary/60 hover:text-text-primary'
          }`}
        >
          <span className={ICON_SLOT}>
            {(() => {
              const Icon = NAV_ICON[item.icon];
              return <Icon {...ICON} />;
            })()}
          </span>
          {/* 대메뉴 배지 (실험실 「테스트」). 라벨과 한 덩어리(간격 4px)로 두어야 156px 메뉴에 「실험실」 이 잘리지 않는다 */}
          <span className="flex min-w-0 items-center gap-1">
            <span className="min-w-0 truncate">{item.label}</span>
            {item.badge && <span className="shrink-0 rounded bg-warning/15 px-0.5 py-px text-caption text-warning">{item.badge}</span>}
          </span>
          {!single && <span className="ml-auto text-text-muted">{open ? <ChevronDown {...ICON_SM} /> : <ChevronRight {...ICON_SM} />}</span>}
        </button>

        {open &&
          !single &&
          item.pages.map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => selectPage(sub.id)}
              className={`block w-full whitespace-nowrap rounded-md ${touchRows ? 'h-11' : 'py-1.5'} pl-10 pr-2 text-left text-xs transition-colors ${
                page === sub.id
                  ? 'bg-bg-tertiary font-medium text-text-primary'
                  : 'text-text-muted hover:bg-bg-tertiary/60 hover:text-text-primary'
              }`}
            >
              {sub.label}
            </button>
          ))}
      </div>
    );
  };

  if (collapsed) {
    return (
      <nav className="flex w-[52px] shrink-0 flex-col border-r border-border bg-bg-secondary">
        {/*
          접힌 상태에서도 **도형 자체가 홈 버튼**이다. 메뉴를 펼치는 `›` 는 옆에 따로 둔다 —
          로고에 펼치기를 겹쳐 두면 홈으로 갈 방법이 없어진다.
        */}
        {/*
          패드(v2.88.0 · 점검 124) — 손가락 누르는 칸 44 두 개가 52 폭 한 줄에 들어가지 않아(로고 23×22 · [메뉴 펼치기] 와 겹침) 두 줄:
          [메뉴 펼치기](맨 위 — 테마 5-3) · 로고 [홈으로]. 1280 이상 접힌 메뉴는 아래 한 줄 그대로.
        */}
        {pad ? (
          <div className="flex shrink-0 flex-col border-b border-border">
            <div className="flex h-11 items-center justify-center">
              <IconButton icon={ChevronRight} label="메뉴 펼치기" onClick={() => setOverlayOpen(true)} />
            </div>
            <button type="button" onClick={goHome} data-tip="홈으로" aria-label="홈으로" className="flex h-11 w-full items-center justify-center text-accent">
              <LogoMark size={22} />
            </button>
          </div>
        ) : (
        /* 52px 폭 — 로고(22px) + 펼치기 아이콘 버튼(sm 24px)이 들어가게 좌우 2px */
        <div className="flex h-12 shrink-0 items-center border-b border-border px-0.5">
          <button
            type="button"
            onClick={goHome}
            data-tip="홈으로"
            aria-label="홈으로"
            className="flex flex-1 items-center justify-center text-accent transition-opacity hover:opacity-80"
          >
            <LogoMark size={22} />
          </button>
          <IconButton size="sm" icon={ChevronRight} label="메뉴 펼치기" onClick={() => setCollapsed(false)} />
        </div>
        )}

        {/*
          ⚠️ 여기에 `overflow-y-auto` 를 두면 안 된다. 한 축이 visible 이 아니면 다른 축도
          잘리므로(CSS 규격), `left-full` 로 띄우는 플라이아웃이 z-index 와 무관하게 잘린다.
          대메뉴는 넷뿐이라 스크롤이 필요 없다 — 메뉴가 더 늘어 스크롤이 필요해지면
          플라이아웃을 `position: fixed` 로 바꿔야 한다.
        */}
        <div data-list className="flex-1 space-y-1 py-1">{MAIN_GROUPS.map(collapsedGroup)}</div>

        {/* 패드 — [종목 찾기](폰 위쪽 막대와 같은 창) · [관심 목록](설정 위 · 다른 대메뉴와 같은 틀) → 관심 목록 옆 판 */}
        {pad && onOpenSearch && (
          <button
            type="button"
            onClick={onOpenSearch}
            data-tip="종목 찾기"
            aria-label="종목 찾기"
            className={`mt-auto flex w-full flex-col items-center gap-0.5 border-l-2 border-transparent ${PAD_RAIL_PAD} text-text-muted transition-colors hover:bg-bg-tertiary/60 hover:text-text-primary`}
          >
            <Search {...ICON_LG} />
            <span className="text-caption leading-tight">찾기</span>
          </button>
        )}
        {pad && onOpenWatch && (
          <button
            type="button"
            onClick={onOpenWatch}
            data-tip="관심 목록"
            aria-label="관심 목록"
            className={`${onOpenSearch ? '' : 'mt-auto '}flex w-full flex-col items-center gap-0.5 border-l-2 border-transparent ${PAD_RAIL_PAD} text-text-muted transition-colors hover:bg-bg-tertiary/60 hover:text-text-primary`}
          >
            <Star {...ICON_LG} />
            <span className="text-caption leading-tight">관심</span>
          </button>
        )}

        {/* 설정은 스크롤과 무관하게 늘 맨 아래에 보인다 */}
        {SETTINGS_GROUP && (
          <div className={pad && onOpenWatch ? 'border-t border-border' : 'mt-auto border-t border-border'}>
            {collapsedGroup(SETTINGS_GROUP)}
            {/* 다른 대메뉴와 같은 틀 — 아이콘 + 아래 라벨. 패드는 아이콘만(「로그아웃」 네 글자가 52 폭에 꽉 참 — 이름은 화면 읽기 · 누르면 뜨는 툴팁) · 줄 높이 44 */}
            <button
              type="button"
              onClick={onLogout}
              data-tip="로그아웃"
              aria-label="로그아웃"
              className={`flex w-full flex-col items-center gap-0.5 border-l-2 border-transparent ${pad ? 'h-11 justify-center' : 'py-2.5'} text-text-muted transition-colors hover:bg-bg-tertiary hover:text-text-primary`}
            >
              <LogoutIcon {...ICON_LG} />
              {!pad && <span className="text-caption leading-tight">로그아웃</span>}
            </button>
          </div>
        )}
        {/* 패드 — 펼친 메뉴를 본문 위에 덮어 연다(같은 목록 · 같은 이동 함수 · 고르면 닫힘) */}
        {pad && (
          // 폭 200(v2.88.0 — 156 에서는 로고 [홈으로] 와 [닫기] 의 손가락 누르는 칸 44 가 겹쳤다) · 줄 높이 44
          <Sheet open={overlayOpen} onClose={() => setOverlayOpen(false)} side="left" label="메뉴" header={false} widthClass="w-[200px]" testId="pad-nav-overlay">
            {expandedNav('flex h-full w-full flex-col bg-bg-secondary', <IconButton icon={X} label="닫기" onClick={() => setOverlayOpen(false)} data-sheet-close className="mr-2" />, true)}
          </Sheet>
        )}
      </nav>
    );
  }

  return expandedNav('flex w-[156px] shrink-0 flex-col border-r border-border bg-bg-secondary', <IconButton size="sm" icon={ChevronLeft} label="메뉴 접기" onClick={() => setCollapsed(true)} />);

  /** 펼친 메뉴 — 큰 화면 왼쪽 156 메뉴와 패드 덮개 메뉴가 같은 것(머리 오른쪽 단추만 다름: 접기 · 닫기) */
  /** `touchRows` = 패드 덮개 메뉴 — 줄 · 머리 높이 44(테마 6절). 1280 이상 왼쪽 메뉴는 그대로 */
  function expandedNav(navClass: string, headButton: ReactNode, touchRows = false) {
  return (
    <nav className={navClass}>
      {/* 오른쪽 2px — [메뉴 접기](아이콘 버튼 sm 24px) 옆에 「AlphaScope」 가 말줄임 없이 들어가게(아이콘 자리는 전과 같음) */}
      <div className={touchRows ? 'flex h-[52px] shrink-0 items-center justify-between border-b border-border pl-3' : 'flex h-12 shrink-0 items-center justify-between border-b border-border pl-3 pr-0.5'}>
        <button
          type="button"
          onClick={goHome}
          data-tip="홈으로"
          aria-label="홈으로"
          className={`${touchRows ? 'h-11 ' : ''}flex min-w-0 items-center gap-1.5 text-sm font-semibold text-text-primary transition-opacity hover:opacity-80`}
        >
          <span className="text-accent">
            <LogoMark size={18} />
          </span>
          <span className="truncate">AlphaScope</span>
        </button>
        {headButton}
      </div>

      {/* 목록 줄 사이 4px (디자인 기준표 「여백·목록」) */}
      <div data-list className="flex-1 space-y-1 overflow-y-auto py-1">{MAIN_GROUPS.map((g) => expandedGroup(g, touchRows))}</div>

      {SETTINGS_GROUP && (
        <div data-list className="mt-auto space-y-1 border-t border-border py-1">
          {expandedGroup(SETTINGS_GROUP, touchRows)}
          {/* 대메뉴 줄과 같은 틀(투명 border-l-2 · px-2.5 · py-2 · 고정 아이콘 칸) — 라벨 시작점이 한 줄에 선다 */}
          <button
            type="button"
            onClick={onLogout}
            className={`flex w-full items-center gap-1.5 rounded-md border-l-2 border-transparent px-2.5 ${touchRows ? 'h-11' : 'py-2'} text-left text-xs text-text-muted transition-colors hover:bg-bg-tertiary hover:text-text-primary`}
          >
            <span className={ICON_SLOT}>
              <LogoutIcon {...ICON} />
            </span>
            <span className="min-w-0 flex-1 truncate">로그아웃</span>
          </button>
        </div>
      )}
    </nav>
  );
  }
}
