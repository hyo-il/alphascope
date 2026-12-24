import { Search, X } from 'lucide-react';
import { useRef, type InputHTMLAttributes, type KeyboardEvent } from 'react';
import { InlineSpinner } from '../common/LoadingOverlay';
import { ICON, ICON_SM } from './icon';
import { FIELD_H, SEARCH_CLEAR, TOUCH_FIELD_TEXT, TOUCH_HIT } from './tokens';

/**
 * 검색 칸(공통 13절 · 테마 「공통 13절」) — 앱에 하나. 왼쪽 돋보기 16 · 글 시작 32 · 글이 있으면 오른쪽 지우기 ×(툴팁 「지우기」 · 누르는 칸 44) · 찾는 중이면 회전 아이콘.
 * Esc = 글 지우기(지울 글이 없으면 바깥으로 넘겨 창이 닫힌다). 0.3초 기다림은 `hooks/useSearchWait`(찾는 일은 쓰는 쪽).
 * 높이 · 글 크기는 입력 칸과 같다(32 · 손가락 44 · 폰 글 16).
 */
export default function SearchField({
  value,
  onChange,
  onClear,
  escKeeps = false,
  searching = false,
  label,
  className = '',
  onKeyDown,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'value' | 'onChange' | 'type'> & {
  value: string;
  onChange: (value: string) => void;
  /** × · Esc 로 지운 뒤 할 일(목록 닫기 등) */
  onClear?: () => void;
  /** 처음부터 들어 있던 글(지금 종목) — Esc 로 지우지 않고 바깥으로 넘긴다 */
  escKeeps?: boolean;
  searching?: boolean;
  /** 화면 읽기용 이름 — 없으면 placeholder */
  label?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const clear = () => {
    onChange('');
    onClear?.();
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    // 한글 조합 중 Esc 는 조합을 끝내는 키다
    if (e.key === 'Escape' && value && !escKeeps && !e.nativeEvent.isComposing) {
      // 창 안에서는 창의 Esc(닫기)까지 가지 않게
      e.stopPropagation();
      clear();
      return;
    }
    onKeyDown?.(e);
  };
  return (
    <span data-search-field className={`relative flex min-w-0 items-center ${className}`}>
      <Search {...ICON} className="pointer-events-none absolute left-2 text-text-secondary" />
      <input
        ref={ref}
        {...rest}
        data-size="field"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKey}
        aria-label={label ?? rest.placeholder}
        className={`w-full min-w-0 rounded-md border border-transparent bg-bg-tertiary pl-8 text-ellipsis text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none ${searching ? 'pr-14' : value !== '' ? 'pr-8' : 'pr-2'} ${FIELD_H} ${TOUCH_FIELD_TEXT}`}
      />
      {searching && <InlineSpinner className="pointer-events-none absolute right-8" />}
      {value !== '' && (
        <button
          type="button"
          aria-label="지우기"
          data-tip="지우기"
          // 누르는 동안 글칸의 초점을 잃지 않게(폰 키보드가 내려갔다 올라오지 않게)
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            clear();
            ref.current?.focus();
          }}
          className={`absolute right-1 inline-flex items-center justify-center rounded-md text-text-secondary transition-colors hover:text-text-primary focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-accent ${SEARCH_CLEAR} ${TOUCH_HIT}`}
        >
          <X {...ICON_SM} />
        </button>
      )}
    </span>
  );
}
