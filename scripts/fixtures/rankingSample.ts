/**
 * 실시간 순위 가짜 응답 — 화면 점검(`design:check` · `tooltipui:test` · `desktop:test`)이 `page.route` 로 바꿔치기한다(토스를 건드리지 않는다).
 */
import type { LiveRankingKind, LiveRankingResponse } from '../../src/types/ranking';

/** 순위 100개 — 상승: LUDA 3위 · LGNM 7위 · TSLA 10위 · NWSD 11위 / 하락: LUDB 2위 · UNKE 10위 · OPNC 11위 · 나머지는 `R<순위>` */
export function rankingSample(kind: LiveRankingKind, now: number): LiveRankingResponse {
  const placed: Record<string, [string, number][]> = {
    gainers: [['LUDA', 3], ['LGNM', 7], ['TSLA', 10], ['NWSD', 11]],
    losers: [['LUDB', 2], ['UNKE', 10], ['OPNC', 11]],
  };
  const at = new Map((placed[kind] ?? []).map(([s, r]) => [r, s]));
  const sign = kind === 'losers' ? -1 : 1;
  const rows = Array.from({ length: 100 }, (_, i) => {
    const rank = i + 1;
    return { rank, symbol: at.get(rank) ?? `R${rank}`, name: null, currency: 'USD' as const, price: 10, changeRate: sign * (rank === 3 ? 45.2 : rank === 2 ? 38.1 : 60 - rank * 0.5), tradingVolume: 1000, tradingAmount: 10_000 };
  });
  return { market: 'us', kind, duration: '1d', rankedAt: new Date(now - 15_000).toISOString(), fetchedAt: new Date(now).toISOString(), rows };
}
