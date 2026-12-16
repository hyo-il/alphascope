import { Search } from 'lucide-react';
import { FIELD_H } from '../ui/tokens';
import { ICON } from '../ui/icon';

/** 맥이면 ⌘K, 아니면 Ctrl K — 칸 오른쪽 끝 작은 글(단축키는 둘 다 받는다 · `App` 의 keydown) */
const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
export const SEARCH_SHORTCUT_LABEL = IS_MAC ? '⌘K' : 'Ctrl K';

/**
 * 1280 이상 제목 줄 52(v2.89.0 · 테마 9-3 P2 · P3) — 모든 화면 맨 위(시황 띠 아래).
 * - 왼쪽 제목 18 · 600(`text-base` — 메뉴 이름 `pageHeading` 한 곳). 화면 안 제목(`ui/PageTitle`)은 1280 이상에서 화면 읽기용으로만 남는다.
 * - 오른쪽: 그 화면의 주 단추 하나(`PageHeader primary` 가 `slotRef` 자리로 보냄 · 없으면 빈 자리) → 「종목 찾기」 칸(폭 260 · ⌘K 표시).
 * - 「종목 찾기」 = 폰 위쪽 막대 · 패드 접힌 메뉴와 같은 창(`common/SymbolSearchDialog`) · 같은 함수(`App.searchSymbol`).
 */
export default function DeskTitleBar({ heading, onSearch, slotRef }: { heading: string; onSearch: () => void; slotRef: (el: HTMLElement | null) => void }) {
  return (
    <div data-testid="title-bar" className="flex h-[52px] shrink-0 items-center gap-3 border-b border-border px-4">
      <h1 className="min-w-0 flex-1 truncate text-base font-semibold text-text-primary">{heading}</h1>
      <div ref={slotRef} data-title-primary className="flex shrink-0 items-center gap-2 empty:hidden" />
      <button
        type="button"
        onClick={onSearch}
        aria-label="종목 찾기"
        aria-keyshortcuts="Meta+K Control+K"
        aria-haspopup="dialog"
        data-testid="title-search"
        data-size="field"
        className={`flex ${FIELD_H} w-[260px] shrink-0 items-center gap-2 rounded-md border border-border bg-bg-tertiary px-3 text-xs text-text-muted transition-colors hover:border-text-muted hover:text-text-secondary`}
      >
        <Search {...ICON} />
        <span className="min-w-0 flex-1 truncate text-left">종목 찾기</span>
        <kbd className="shrink-0 rounded border border-border px-1.5 font-sans text-caption text-text-muted">{SEARCH_SHORTCUT_LABEL}</kbd>
      </button>
    </div>
  );
}
