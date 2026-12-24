import { LoaderCircle, type LucideIcon, type LucideProps } from 'lucide-react';
import { forwardRef, type ButtonHTMLAttributes, type ComponentType } from 'react';
import { ICON } from './icon';
import { DANGER_ICON_COLOR, ICON_BUTTON_SIZE, TOUCH_HIT, TOUCH_HIT_GAP } from './tokens';

/** lucide 아이콘, 또는 같은 크기 · 선 굵기를 받는 아이콘(채운 관심 별 `starIconOf`) */
type IconType = LucideIcon | ComponentType<LucideProps>;

/**
 * 아이콘만 있는 버튼 — **`label` 이 필수**다(`aria-label` 과 앱 툴팁 `data-tip` 에 함께 쓴다 · 브라우저 기본 `title` 은 쓰지 않는다).
 * 글자 없는 버튼은 뜻을 아이콘에만 맡기므로, 이름이 없으면 화면 읽기·마우스 모두에서 무엇인지 모른다.
 * **크기는 하나**(공통 9-1 아이콘 단추 — `tokens.ICON_BUTTON_SIZE` 32 × 32 · 폰 모양 44 × 44 · 아이콘 16 · 도구 줄 · 표 안 모두 같음 · v2.94.0) —
 *   `className` 에 높이 · 폭을 덧칠하지 않는다(`design:lint`).
 * 색: 기본 회색 → hover 흰색 / `danger`(되돌릴 수 없는 삭제 — 휴지통)는 주황 아이콘 + 올리면 옅은 주황 바탕(공통 12절) / active 는 켜진 상태(흰색 + 옅은 바탕).
 * busy: 작업 중 — 아이콘 자리에 회전 아이콘 · 누를 수 없음(`Button` 의 busy 와 같다).
 */
const IconButton = forwardRef<
  HTMLButtonElement,
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-label' | 'title'> & {
    icon: IconType;
    label: string;
    /** 툴팁 글 — 없으면 `label`(`aria-label` 을 따로 줄 때 툴팁은 짧은 이름 그대로) */
    'aria-label'?: string;
    active?: boolean;
    /** 위험 동작(되돌릴 수 없는 삭제) — 주황. 목록에서만 빼는 × 는 `ListRemoveButton`(회색) */
    danger?: boolean;
    busy?: boolean;
  }
>(function IconButton({ icon: Icon, label, active = false, danger = false, busy = false, disabled, className = '', type = 'button', ...rest }, ref) {
  const color = danger
    ? DANGER_ICON_COLOR
    : active
    ? 'bg-bg-tertiary text-text-primary'
    : 'text-text-muted hover:bg-bg-tertiary hover:text-text-primary';
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      data-tip={label}
      {...rest}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      data-tone={danger ? 'danger' : undefined}
      data-size="icon-button"
      className={`inline-flex shrink-0 items-center justify-center rounded-md transition-colors disabled:opacity-blocked ${ICON_BUTTON_SIZE} ${color} ${TOUCH_HIT} ${TOUCH_HIT_GAP} ${className}`}
    >
      {busy ? <LoaderCircle {...ICON} className="animate-spin" /> : <Icon {...ICON} />}
    </button>
  );
});
export default IconButton;
