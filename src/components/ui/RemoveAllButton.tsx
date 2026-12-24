import { DANGER_TEXT_COLOR, TOUCH_HIT } from './tokens';

/**
 * 「모두 삭제」 글자 버튼 (공통 동작 규칙) — 위험 동작 주황 글자(공통 12절 · `tokens.DANGER_TEXT_COLOR`), 어디서나 같은 모양.
 * 0개면 쓰는 쪽에서 감춘다. 확인 창은 쓰는 쪽이 정한다: 저장한 것이면 `modal.confirm`, 목록에서만 빼는 것이면 확인 창 없음
 * (있던 확인 창을 없애거나 없던 확인 창을 새로 만들지 않는다 — 확인 창 규칙).
 */
export default function RemoveAllButton({
  onClick,
  label = '모두 삭제',
  className = '',
  disabled = false,
}: {
  onClick: () => void;
  label?: string;
  className?: string;
  /** 작업 중 — 감추지 않고 잠근다(감추면 옆 글자가 밀린다) */
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-tone="danger"
      className={`shrink-0 whitespace-nowrap rounded-md px-2 py-1 text-caption ${DANGER_TEXT_COLOR} transition-colors disabled:opacity-blocked disabled:hover:bg-transparent ${TOUCH_HIT} ${className}`}
    >
      {label}
    </button>
  );
}
