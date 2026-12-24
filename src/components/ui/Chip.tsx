import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { ICON_SM } from './icon';
import { CHIP_REMOVE, CHIP_SHAPE, TOUCH_HIT } from './tokens';

/**
 * 누르는 칩(공통 13절 「딱지」 · 테마 「공통 13절」) — 줄 안에서 고르는 작은 글자 단추. 보기만 하는 표시는 `ui/Badge`.
 * 크기는 하나(높이 32 · 좌우 12 · 글 14 · 모서리 16) · 바탕 bg-tertiary · 고른 칩 = 한 단계 밝은 바탕(bg-elevated) + 흰 글자 600. 테두리 · 파란색 없음.
 * 손가락 화면 누르는 칸 44 는 이 부품이 맡는다(`TOUCH_HIT` — 화면 파일에 따로 쓰지 않는다). 초점 테두리는 키보드로 왔을 때 안쪽 1px 강조색.
 */
export default function Chip({
  selected,
  onClick,
  'data-tip': tip,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  /** 툴팁 — 글자만으로 뜻이 모자랄 때 */
  'data-tip'?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      data-chip
      aria-pressed={selected}
      data-tip={tip}
      onClick={onClick}
      className={`inline-flex items-center justify-center px-3 transition-colors focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-accent ${CHIP_SHAPE} ${TOUCH_HIT} ${
        selected ? 'bg-bg-elevated font-semibold text-text-primary' : 'bg-bg-tertiary text-text-secondary hover:text-text-primary'
      }`}
    >
      {children}
    </button>
  );
}

/** 지우기 칩 — 글 + ×(툴팁 「지우기」). 칩 글은 누르는 곳이 아니고 × 만 누른다. 다시 넣을 수 있는 것에만 쓴다 */
export function RemoveChip({ name, onRemove, children }: { /** 화면 읽기용 — 무엇을 지우는지 */ name: string; onRemove: () => void; children: ReactNode }) {
  return (
    <span data-chip="remove" className={`inline-flex max-w-full items-center gap-1 bg-bg-tertiary pl-3 pr-1 text-text-primary ${CHIP_SHAPE}`}>
      {children}
      <button
        type="button"
        aria-label={`${name} 지우기`}
        data-tip="지우기"
        onClick={onRemove}
        className={`inline-flex shrink-0 items-center justify-center rounded-chip text-text-secondary transition-colors hover:bg-bg-elevated hover:text-text-primary focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-accent ${CHIP_REMOVE} ${TOUCH_HIT}`}
      >
        <X {...ICON_SM} />
      </button>
    </span>
  );
}
