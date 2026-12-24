import { forwardRef, type SelectHTMLAttributes } from 'react';
import { FIELD_H, TOUCH_FIELD_TEXT } from './tokens';

/**
 * 드롭박스 — 높이는 공통 입력 칸(`FIELD_H` 32 · 손가락 화면 44 — 공통 9-1), 글자 14px. 화살표·오른쪽 여백 32px 은 `index.css` 의 전역 select 규칙이 그린다.
 * 폭은 부모가 정한다(`FormRow` 값 칸 · `className="w-full"`) — 글자 길이만큼 늘어나게 두지 않는다.
 */
const Select = forwardRef<HTMLSelectElement, Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'>>(
  function Select({ className = '', children, ...rest }, ref) {
    return (
      <select
        ref={ref}
        {...rest}
        data-size="field"
        className={`min-w-0 rounded-md border border-transparent bg-bg-tertiary pl-2 text-xs text-text-primary focus:border-accent focus:outline-none disabled:opacity-blocked ${FIELD_H} ${TOUCH_FIELD_TEXT} ${className}`}
      >
        {children}
      </select>
    );
  },
);
export default Select;
