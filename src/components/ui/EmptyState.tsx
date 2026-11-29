import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import InfoTip from './InfoTip';

/**
 * 빈 상태 하나(v2.89.0 · 테마 9-3 P4) — 화면(또는 탭) 본문 전체가 비었을 때 **모든 크기 같은 모양**:
 * 가운데 아이콘 40 · 제목 16(600) · 한 줄 설명 13 + [?](긴 설명 · 선택) · 주 단추 하나(선택 — 그 자리에 이미 있던 단추만, 새로 만들지 않는다).
 * - 표 · 창 · 판 안의 작은 「없음」 줄(목록 한 칸)은 이 부품이 아니다 — 그 자리 글 그대로.
 * - **응답을 받기 전에는 그리지 않는다**(로딩 표시 규칙 — 부르는 쪽이 받은 뒤에만 그림 · 실패는 오류 + [다시 시도]).
 */
export default function EmptyState({
  icon: Icon,
  title,
  description,
  help,
  helpLabel,
  action,
  className = '',
}: {
  icon: LucideIcon;
  title: ReactNode;
  /** 한 줄 설명(13) */
  description?: ReactNode;
  /** [?] 안 긴 설명 */
  help?: ReactNode;
  /** [?] 이름(화면 읽기 · 툴팁 머리) — 없으면 「설명」 */
  helpLabel?: string;
  /** 주 단추 하나 */
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div data-empty-state className={`flex min-h-60 flex-col items-center justify-center gap-2 px-4 py-10 text-center ${className}`}>
      <Icon size={40} strokeWidth={1.5} aria-hidden className="mb-1 text-text-muted" />
      <p className="text-sm font-semibold text-text-primary">{title}</p>
      {(description != null || help != null) && (
        <p className="flex max-w-xl flex-wrap items-center justify-center gap-x-1.5 text-caption text-text-secondary">
          {description}
          {help != null && <InfoTip label={helpLabel}>{help}</InfoTip>}
        </p>
      )}
      {action != null && <div className="mt-2 flex items-center justify-center gap-2">{action}</div>}
    </div>
  );
}
