import type { ReactNode } from 'react';
import AlertMark from './AlertMark';
import Button from './Button';

/**
 * 불러오기 실패 한 줄(v2.94.0 · 테마 10절 틀 4) — 그 카드 · 칸 안 한 줄: 「!」 동그라미 20 · 글 14 `text-primary` · 오른쪽 [다시 시도] 보통 단추.
 * **빨강을 쓰지 않는다**(테마 R2 — 빨강은 하락 · 매도 · 틀린 칸만). 받기 전에는 그리지 않고(부르는 쪽이 판단) 빈 목록 · 「없음」 으로 바꾸지 않는다(`CLAUDE.md` 2-3).
 * 화면마다 따로 그리지 않는다 — 모양을 바꿀 때는 이 파일 하나.
 */
export default function LoadError({
  children,
  onRetry,
  busy = false,
  className = '',
}: {
  /** 무엇을 못 받았는지 한 줄(서버 오류 글을 붙여도 됨) */
  children: ReactNode;
  /** [다시 시도] — 없으면 단추 없이 글만 */
  onRetry?: () => void;
  busy?: boolean;
  className?: string;
}) {
  return (
    <div data-load-error data-testid="load-error" className={`flex items-center gap-2.5 text-xs text-text-primary ${className}`}>
      <AlertMark />
      <span className="min-w-0 flex-1 leading-relaxed">{children}</span>
      {onRetry && (
        <Button size="md" busy={busy} onClick={onRetry}>
          다시 시도
        </Button>
      )}
    </div>
  );
}
