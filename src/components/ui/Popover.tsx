import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useDialogEsc } from './Dialog';
import { useBackClose } from '../../store/backClose';
import { readLayoutMode } from '../../hooks/useLayoutMode';
import { safeInsets } from '../../services/visibleViewport';

/**
 * 버튼 바로 아래 뜨는 창 — 가운데 창은 `ui/Dialog`, **버튼에 붙어 뜨는 창**은 이 부품.
 * - 크기 고정(`width`) — 안 내용이 바뀌어도 창 크기가 흔들리지 않게(날짜 고르기는 늘 6주).
 * - 아래로 열고, 화면 아래가 모자라면 **위로 뒤집는다**. 왼쪽·오른쪽은 화면 안으로 밀어 넣는다.
 * - ESC(맨 위 창만 — Dialog 와 같은 스택) · 「뒤로」 · 바깥 클릭으로 닫힌다. body 로 포털이라 부모의 overflow 에 잘리지 않는다.
 */
export default function Popover({
  anchorRef,
  onClose,
  width,
  label,
  children,
  z = 92,
}: {
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  /** 고정 폭(px) — 화면이 더 좁으면(폭 320 폰) 화면 폭 − 양옆 8 까지 */
  width: number;
  /** 화면 읽기용 이름 */
  label: string;
  children: ReactNode;
  z?: number;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  useDialogEsc(onClose);
  useBackClose(onClose);

  useLayoutEffect(() => {
    const place = () => {
      const a = anchorRef.current?.getBoundingClientRect();
      const box = boxRef.current;
      if (!a || !box) return;
      const h = box.offsetHeight;
      const gap = 4;
      const below = a.bottom + gap;
      let top = below + h > window.innerHeight - 8 && a.top - gap - h > 8 ? a.top - gap - h : below;
      if (readLayoutMode() === 'phone') {
        // 위아래 어느 쪽도 모자란 낮은 화면(가로 폰) — 안전 영역 안으로 밀어 넣는다(그래도 길면 창 안을 민다)
        const safe = safeInsets();
        top = Math.max(safe.top + 8, Math.min(top, window.innerHeight - safe.bottom - 8 - h));
      }
      const left = Math.min(Math.max(8, a.left), window.innerWidth - Math.min(width, window.innerWidth - 16) - 8);
      setPos({ top, left });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [anchorRef, width]);

  useLayoutEffect(() => {
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (boxRef.current?.contains(t) || anchorRef.current?.contains(t)) return;
      onClose();
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [anchorRef, onClose]);

  return createPortal(
    <div
      ref={boxRef}
      role="dialog"
      data-popover
      aria-label={label}
      style={{ zIndex: z, width, maxWidth: 'calc(100vw - 16px)', top: pos?.top ?? -9999, left: pos?.left ?? -9999 }}
      className="fixed rounded-xl bg-bg-elevated p-3 shadow-2xl phone:max-h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-16px)] phone:overflow-y-auto"
    >
      {children}
    </div>,
    document.body,
  );
}
