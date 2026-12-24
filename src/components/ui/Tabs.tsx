import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { TAB_GAP, TAB_H, TOUCH_HIT } from './tokens';

export interface TabItem<T extends string> {
  id: T;
  label: ReactNode;
  /** 라벨 옆 작은 글자(개수·「테스트」 등) */
  badge?: ReactNode;
  title?: string;
}

/**
 * 탭(공통 13절 · 테마 「공통 13절」) — **보는 칸을 바꿀 때만** 쓰는 부품 하나. 높이 40 · 사이 20 · 고른 탭 = 흰 글자 600 + 강조색 밑줄 2 · 나머지 회색 400.
 * 바닥의 옅은 선 하나만 둔다(`line` 을 끄면 그것도 없다 — 패널 머리처럼 이미 선이 있는 자리).
 * 키보드: Tab 으로 고른 탭에 들어와 ← → · Home · End 로 옮긴다(옮기면 바로 그 칸을 보인다). 마지막에 본 탭 기억은 쓰는 쪽이 `hooks/useLastTab`(주소가 있는 화면 탭은 `appStore`).
 * 넘치는 줄은 쓰는 쪽이 `ui/ScrollRow` 로 감싼다. `size="sm"` 은 칸 안의 소탭(글 14) · `fill` 은 좁은 판에서 탭이 폭을 나눠 가짐.
 */
export default function Tabs<T extends string>({
  items,
  value,
  onChange,
  size = 'md',
  line = true,
  fill = false,
  label,
}: {
  items: TabItem<T>[];
  /** 고른 탭 — 빈 값이면 아무것도 고르지 않음(접힌 판) */
  value: T;
  onChange: (id: T) => void;
  size?: 'sm' | 'md';
  line?: boolean;
  fill?: boolean;
  label: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const text = size === 'sm' ? 'text-xs' : 'text-sm';
  const picked = items.findIndex((t) => t.id === value);
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const n = items.length;
    const to = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null;
    if (to == null) return;
    e.preventDefault();
    // 순위 목록 · 차트 단축키처럼 바깥이 듣는 화살표로 번지지 않게
    e.stopPropagation();
    onChange(items[to].id);
    refs.current[to]?.focus();
  };
  return (
    <div role="tablist" aria-label={label} className={`flex items-end ${fill ? 'min-w-0 flex-1' : `shrink-0 ${TAB_GAP}`} ${line ? 'border-b border-border/60' : ''}`}>
      {items.map((t, i) => {
        const on = i === picked;
        return (
          <button
            key={t.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            aria-selected={on}
            tabIndex={on || (picked < 0 && i === 0) ? 0 : -1}
            data-tip={t.title}
            onClick={() => onChange(t.id)}
            onKeyDown={(e) => onKey(e, i)}
            /*
              음수 여백(design:lint 허용 목록): 고른 탭 밑줄을 탭 줄 아래 테두리(1px) 위에 겹침.
              위 여백 2 = 밑줄 2 — 글이 탭 칸 가운데에 오게(공통 0절 가운데 맞춤)
            */
            className={`relative -mb-px inline-flex items-center justify-center gap-1 whitespace-nowrap border-b-2 pt-0.5 transition-colors focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-accent ${TAB_H} ${text} ${TOUCH_HIT} ${fill ? 'flex-1' : ''} ${
              on ? 'border-accent font-semibold text-text-primary' : 'border-transparent text-text-secondary hover:text-text-primary'
            }`}
          >
            {t.label}
            {t.badge != null && <span className="text-caption font-normal text-text-muted">{t.badge}</span>}
          </button>
        );
      })}
    </div>
  );
}
