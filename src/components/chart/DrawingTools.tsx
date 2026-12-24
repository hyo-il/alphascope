import { Eraser } from 'lucide-react';
import IconButton from '../ui/IconButton';
import { useEffect } from 'react';
import { TOUCH_HIT } from '../ui/tokens';

/** 툴바에 노출할 도구 — 플러그인의 67종 중 스윙 트레이딩에 자주 쓰는 것만 추린다. */
export const DRAWING_TOOLS = [
  { type: null, label: '커서', hint: '드로잉 해제 (Esc)', cursor: 'default', guide: '', touchGuide: '' },
  {
    type: 'horizontal-line',
    label: '수평선',
    hint: '지지/저항선 — 클릭한 가격에 선',
    cursor: 'row-resize',
    guide: '수평선 — 차트를 클릭하세요',
    touchGuide: '수평선 — 차트를 누르세요',
  },
  {
    type: 'trend-line',
    label: '추세선',
    hint: '두 점을 잇는 추세선',
    cursor: 'crosshair',
    guide: '추세선 — 시작점과 끝점을 클릭하세요 (드래그도 가능)',
    touchGuide: '추세선 — 시작점과 끝점을 누르세요 (밀어도 됩니다)',
  },
  {
    type: 'date-price-range',
    label: '자',
    hint: '드래그 구간의 ±% 와 봉 수 측정',
    cursor: 'cell',
    guide: '자 — 구간을 드래그하거나 양 끝을 클릭하세요',
    touchGuide: '자 — 구간을 밀거나 양 끝을 누르세요',
  },
  {
    type: 'fib-retracement',
    label: '피보나치',
    hint: '되돌림 레벨',
    cursor: 'crosshair',
    guide: '피보나치 — 고점과 저점을 차례로 클릭하세요',
    touchGuide: '피보나치 — 고점과 저점을 차례로 누르세요',
  },
  {
    type: 'rectangle',
    label: '박스',
    hint: '박스권 표시',
    cursor: 'crosshair',
    guide: '박스 — 두 모서리를 차례로 클릭하세요',
    touchGuide: '박스 — 두 모서리를 차례로 누르세요',
  },
] as const;

/** 도구별 마우스 커서 — 지금 무엇을 들고 있는지 커서만 봐도 알 수 있게 한다. */
export function cursorFor(tool: DrawingToolType): string {
  return DRAWING_TOOLS.find((t) => t.type === tool)?.cursor ?? 'default';
}

/** 도구 활성 중 화면에 띄우는 안내 문구 — 손가락 화면은 「클릭 · 드래그」 대신 「누르기 · 밀기」(테마 9-1 R9) */
export function guideFor(tool: DrawingToolType, touch = false): string {
  const t = DRAWING_TOOLS.find((x) => x.type === tool);
  return (touch ? t?.touchGuide : t?.guide) ?? '';
}

export type DrawingToolType = (typeof DRAWING_TOOLS)[number]['type'];

interface Props {
  activeTool: DrawingToolType;
  onSelect: (tool: DrawingToolType) => void;
  onClearAll: () => void;
  /** Delete · Backspace 키 — 고른 그림 지우기 */
  onDeleteSelected: () => void;
  hasDrawings: boolean;
}

export default function DrawingTools({
  activeTool,
  onSelect,
  onClearAll,
  onDeleteSelected,
  hasDrawings,
}: Props) {
  // Esc = 드로잉 취소, Delete/Backspace = 선택한 드로잉 삭제
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // 입력 칸에 글자를 쓰는 중이면 키를 가로채지 않는다(Backspace 가 그림을 지우면 안 된다)
      const target = e.target as HTMLElement | null;
      if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)) return;

      if (e.key === 'Escape') onSelect(null);
      if (e.key === 'Delete' || e.key === 'Backspace') onDeleteSelected();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onSelect, onDeleteSelected]);

  return (
    <div className="flex items-center gap-1">
      {/* 도구 = 회색 묶음 안에서 고른 칸만 밝게. Segmented 와 같은 모양 */}
      <div role="radiogroup" aria-label="그리기 도구" className="inline-flex gap-0.5 rounded-lg bg-bg-tertiary p-0.5 touch:h-7 touch:items-center">
        {DRAWING_TOOLS.map((tool) => (
          <button
            key={tool.label}
            type="button"
            role="radio"
            aria-checked={activeTool === tool.type}
            data-tip={tool.hint}
            onClick={() => onSelect(tool.type)}
            className={`whitespace-nowrap rounded-md px-2 py-0.5 text-xs transition-colors ${TOUCH_HIT} ${
              activeTool === tool.type ? 'bg-bg-elevated font-medium text-text-primary' : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            {tool.label}
          </button>
        ))}
      </div>

      <span className="mx-0.5 h-5 w-px bg-border" />

      {/*
        「모두 삭제」 는 아이콘만(도구 버튼 — 디자인 규칙 9 · 툴팁에 할 일). 그림 하나 지우기는 그 모양 위 「삭제」 버튼 ·
        오른쪽 클릭 메뉴 · Delete 키(133차 — 도구줄 「선택 삭제」 는 두지 않는다).
      */}
      <IconButton danger icon={Eraser} label="그린 것 모두 삭제" aria-label="모두 삭제"
        onClick={onClearAll}
        disabled={!hasDrawings} />
    </div>
  );
}
