import type { ReactNode } from 'react';
import SymbolSearch from './SymbolSearch';
import { InlineSpinner } from './LoadingOverlay';
import { SkeletonCards } from './SkeletonLoader';
import { useLayoutMode } from '../../hooks/useLayoutMode';
import { Search } from 'lucide-react';
import EmptyState from '../ui/EmptyState';

/**
 * 한 종목 검색 화면의 틀 — 매수 판단 「종목 검색」 과 급등 탐지 「종목 검색」 이 같은 배치를 쓴다.
 * 설명 한 줄 → 검색칸(폭 고정) + 처리 중 표시 → 빈 화면 문구 / 오류 / 결과. 평가 계산·저장 여부는 각 화면 그대로다.
 */
export default function SingleSymbolSearch({
  intro,
  queried,
  loading,
  error,
  emptyTitle,
  emptyText,
  onSubmit,
  children,
  footer,
}: {
  intro: ReactNode;
  queried: string | null;
  loading: boolean;
  error: string | null;
  /** 고르기 전 빈 상태(공용 `EmptyState`) 제목 · 한 줄 설명 */
  emptyTitle: ReactNode;
  emptyText: ReactNode;
  onSubmit: (symbol: string) => void;
  /** 결과(받은 뒤에만 그린다) */
  children?: ReactNode;
  footer?: ReactNode;
}) {
  // 폰(v2.85.0 · 점검 85): 검색칸 384 가 폰 본문보다 넓었다 — 폰은 폭 전체 · 패드 · 1280 은 그대로
  const phone = useLayoutMode() === 'phone';
  return (
    <div className="space-y-3">
      <p className="text-caption text-text-secondary">{intro}</p>
      <div className="flex items-center gap-2">
        <div className={phone ? 'min-w-0 flex-1' : 'w-96 max-w-full'}>
          <SymbolSearch symbol={queried ?? ''} onSubmit={onSubmit} />
        </div>
        {loading && <InlineSpinner />}
      </div>

      {!queried && !loading && <EmptyState icon={Search} title={emptyTitle} description={emptyText} />}
      {/* 받기 전에는 결과 자리를 미리 그린다 — 「없음」 을 먼저 그리지 않는다(로딩 표시 규칙) */}
      {loading && queried && <SkeletonCards count={1} />}
      {error && !loading && <p data-tone="error" className="rounded-lg bg-danger/10 px-3 py-2 text-caption text-danger">{error}</p>}
      {!loading && children}
      {footer}
    </div>
  );
}
