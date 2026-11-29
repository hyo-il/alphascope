import { formatDateTime } from '../../utils/dateFormat';
import Button from '../ui/Button';
import WarnIcon from '../ui/WarnIcon';
import EmptyState from '../ui/EmptyState';
import { Activity } from 'lucide-react';
import type { SurgeDetection, SurgeProgress } from '../../types/surge';
import { SkeletonList } from '../common/SkeletonLoader';
import SurgeCard from './SurgeCard';
import { RECENT_OVERDUE_DAYS } from './NextSurgeDate';

/** 급등 임박으로 보는 기준 — 예상일까지 남은 일수 */
const IMMINENT_DAYS = 3;

/**
 * 주기적 급등 종목 목록.
 *
 * '임박' 과 '그 이후' 를 나눈 이유: 목록이 점수 순으로만 늘어서면 오늘 봐야 할
 * 종목과 2주 뒤에 봐도 되는 종목이 섞인다.
 */
export default function PeriodicSurgeList({
  results,
  detectedAt,
  progress,
  loading,
  error,
  watchlist,
  onDetect,
  onSelectSymbol,
  onWatch,
  onPaperBuy,
  onAnalyze,
}: {
  results: SurgeDetection[];
  detectedAt: string | null;
  progress: SurgeProgress | null;
  loading: boolean;
  error: string | null;
  watchlist: string[];
  onDetect: () => void;
  onSelectSymbol: (symbol: string) => void;
  onWatch: (symbol: string) => void;
  onPaperBuy: (symbol: string, price: number | null) => void;
  onAnalyze: (symbol: string) => void;
}) {
  const running = progress?.running ?? false;
  /*
   * 세 무리(`daysUntilNext <= 3` 만 보면 **40일 지난 종목도 '임박'** 에 들어간다).
   * - 임박: 예상일 ±3일 (점수의 근접 규칙과 같은 폭)
   * - 이후: 예상일이 3일 넘게 남음 / 예상일 없음
   * - 지남: 예상일이 3일 넘게 지남 — 주기가 깨졌을 수 있어 **맨 뒤**로 보낸다
   */
  const imminent = results.filter(
    (r) => r.daysUntilNext != null && r.daysUntilNext <= IMMINENT_DAYS && (r.overdueDays ?? 0) <= RECENT_OVERDUE_DAYS,
  );
  const later = results.filter((r) => r.daysUntilNext == null || r.daysUntilNext > IMMINENT_DAYS);
  const overdue = results.filter((r) => (r.overdueDays ?? 0) > RECENT_OVERDUE_DAYS);

  /* 카드는 최소 320px 를 유지하며 화면이 넓으면 여러 열로 늘어선다 · 폰은 한 열 폭 전체(v2.87.0 — 카드 최소 폭 없음) */
  const gridClass = 'grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(320px,1fr))] phone:[grid-template-columns:minmax(0,1fr)]';

  const card = (detection: SurgeDetection) => (
    <SurgeCard
      key={detection.id}
      detection={detection}
      watched={watchlist.includes(detection.symbol)}
      onSelectSymbol={onSelectSymbol}
      onWatch={onWatch}
      onPaperBuy={onPaperBuy}
      onAnalyze={onAnalyze}
    />
  );

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center gap-3 rounded-xl bg-bg-secondary px-3 py-2 text-caption text-text-secondary">
        {/* 받기 전에는 「없음 · 0개」 를 그리지 않는다 */}
        <span>
          마지막 분석:{' '}
          <span className="text-text-primary">
            {detectedAt ? formatDateTime(detectedAt) : loading ? '확인 중…' : '없음'}
          </span>
        </span>
        {progress && progress.total > 0 && (
          <span>
            분석 종목: <span className="text-text-primary">{progress.total}개</span>
          </span>
        )}
        <span>
          발견: <span className="text-text-primary">{loading ? '확인 중…' : `${results.length}개`}</span>
        </span>

        <Button busy={running} variant="primary" size="sm"
          onClick={onDetect}
          disabled={running}
          className="ml-auto">
          {running ? '분석 중…' : '다시 실행'}
        </Button>
      </header>

      {running && progress && (
        <div className="rounded-lg bg-bg-tertiary/60 px-3 py-2 text-caption text-text-secondary">
          분석 중… {progress.done}/{progress.total}
          {progress.current && ` (${progress.current})`}
          <div className="mt-1.5 h-1 overflow-hidden rounded bg-bg-tertiary">
            <div
              className="h-full bg-accent transition-all"
              style={{
                width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%`,
              }}
            />
          </div>
          <p className="mt-1 text-text-muted">
            과거 시세 자료는 종목당 1초씩 간격을 두고 받습니다. 캐시된 종목은 즉시 지나갑니다.
          </p>
        </div>
      )}

      {progress?.error && !running && (
        <p className="rounded-lg bg-warning/10 px-3 py-2 text-caption text-warning">
          {progress.error}
        </p>
      )}

      {error && (
        <p data-tone="error" className="rounded-lg bg-danger/10 px-3 py-2 text-caption text-danger">
          {error}
        </p>
      )}

      {loading ? (
        <SkeletonList count={3} />
      ) : !results.length ? (
        running ? (
          <p className="rounded-xl bg-bg-secondary px-3 py-6 text-center text-xs text-text-muted">분석이 끝나면 여기에 표시됩니다.</p>
        ) : (
          <EmptyState icon={Activity} title="아직 탐지된 주기적 급등 종목이 없습니다" description="[다시 실행] 을 눌러 보세요." />
        )
      ) : (
        <>
          <section className="space-y-4">
            <h3 className="text-xs font-semibold text-text-secondary">
              급등 임박 ({IMMINENT_DAYS}일 이내) · {imminent.length}개
            </h3>
            {imminent.length ? (
              <div className={gridClass}>{imminent.map(card)}</div>
            ) : (
              <p className="text-caption text-text-muted">임박한 종목이 없습니다.</p>
            )}
          </section>

          <section className="space-y-4">
            <h3 className="text-xs font-semibold text-text-secondary">
              급등 패턴 발견 ({IMMINENT_DAYS}일 이후) · {later.length}개
            </h3>
            {later.length ? (
              <div className={gridClass}>{later.map(card)}</div>
            ) : (
              <p className="text-caption text-text-muted">해당하는 종목이 없습니다.</p>
            )}
          </section>

          {overdue.length > 0 && (
            <section className="space-y-4">
              <h3 className="text-xs font-semibold text-text-muted">
                예상일이 지난 종목 ({RECENT_OVERDUE_DAYS}일 넘게 경과 — 주기가 깨졌을 수 있음) · {overdue.length}개
              </h3>
              <div className={`${gridClass} opacity-80`}>{overdue.map(card)}</div>
            </section>
          )}
        </>
      )}

      <p className="text-caption text-text-muted">
        <WarnIcon />과거 급등이 반복됐다는 사실이 다음 급등을 보장하지 않습니다. 이 화면은 탐지·평가만
        하며 투자 조언이 아닙니다.
      </p>
    </div>
  );
}
