/**
 * 휴대폰 시험(`phonewidth:test` · v2.94.9)의 목록 견본 — 기록한 응답이 빈 목록인 화면(목표 기록 · 진단 리포트)을 실제 같은 줄 수로 채운다(만든 값).
 */
import type { DiagnoseDetail, DiagnoseListItem, DiagnoseSummary } from '../../../src/types/diagnose';
import type { TargetAnalysisRecord, TargetStats } from '../../../src/types/targetAnalysis';
import { LONG_NOTE } from './longValues';

const SYMBOLS = ['AAPL', '005930', 'NVDA', '000660', 'QQQ', 'TSLA'];
const day = (i: number) => `2026-${String(11 - Math.floor(i / 25)).padStart(2, '0')}-${String(25 - (i % 25)).padStart(2, '0')}`;

export const targetRecords: TargetAnalysisRecord[] = Array.from({ length: 20 }, (_, i) => ({
  id: 9100 - i, symbol: SYMBOLS[i % SYMBOLS.length], createdAt: `${day(i)}T07:00:00.000Z`, baseDate: day(i), entryPrice: i % 2 ? 1_234_500 : 412.35,
  targetPct: 10, stopPct: 5, days: 20, pTarget: 42, pStop: 35, pNeither: 23, normalized: i % 5 === 0,
  summary: LONG_NOTE, reasons: ['20일선 위에서 움직입니다', LONG_NOTE], risks: ['실적 발표가 기간 안에 있습니다'], agents: [],
  base: { target: 31, stop: 38, neither: 31, expectancy: -0.12, samples: 250 },
  promptVersion: 't1', model: 'gemini-test', tokens: 0, outcome: null, outcomeDate: null, dueDate: '2026-12-24',
}));
export const targetStats: TargetStats = { scored: 0, aiHit: 0, baseHit: 0, aiRate: null, baseRate: null, weak: true, rawScored: 0 };

const summary = (i: number): DiagnoseSummary => ({
  server: i % 2 ? 'oracle' : 'mac', stamp: `${day(i)}-0700`, createdAt: `${day(i)}T07:00:00.000Z`, elapsed: 184, quick: i % 3 === 0, symbols: SYMBOLS, source: '관심 목록',
  target: { avgHit: 31.4, avgExp: -0.12, spyHit: 28.2, spyExp: 0.04, n: 1250, weak: false, conclusion: LONG_NOTE },
  ai: { claude: { total: 12, judged: 9, rate: 55.6 }, raw: 1480, total: 1204, judged: 1102, rate: 51.3, baseline: 54.8, weak: false, conclusion: LONG_NOTE },
  news: { raw: 2210, total: 1804, undetermined: 312, d1: { judged: 1204, correct: 602, rate: 50, baseline: 52.1 }, d5: { judged: 1100, correct: 561, rate: 51, baseline: 54.4 }, need: 0, weak: false, conclusion: LONG_NOTE },
});
export const diagnoseList: DiagnoseListItem[] = Array.from({ length: 12 }, (_, i) => ({ id: 500 - i, createdAt: summary(i).createdAt, server: summary(i).server, summary: summary(i) }));
export const diagnoseDetail: DiagnoseDetail = {
  freq: Object.fromEntries(SYMBOLS.map((s) => [s, { atr: 2.41, rows: [5, 10, 15].map((target) => ({ target, stop: 5, horizon: 20, samples: 1250, hitTarget: 31.4, hitStop: 38.2, neither: 30.4, expectancy: -0.12 })) }])),
  gemini: {
    rule: LONG_NOTE, claude: { raw: 14, total: 12, judged: 9, correct: 5, rate: 55.6 }, byVersion: [{ version: 'v12', total: 804, judged: 760, rate: 51.2 }], bySource: [],
    raw: 1480, total: 1204, judged: 1102, correct: 565, rate: 51.3, baselineUp5: 54.8,
    bySignal: ['BUY', 'HOLD', 'SELL'].map((signal) => ({ signal, n: 367, correct: 188, rate: 51.2 })),
    byConfidence: ['50~59', '60~69', '70~79'].map((band) => ({ band, n: 367, rate: 51.2 })),
  },
};
