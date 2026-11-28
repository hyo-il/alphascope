/**
 * 종목 지도 화면 견본(v2.86.0 · `mobileheatmap:test` · `desktop:test` 「종목 지도」 장면) — `/api/heatmap` 응답을 바꿔치기해 채워진 지도를 잰다
 * (DB · 토스 · 네트워크를 쓰지 않는다). 시가총액 · 가격 · 등락률은 **만든 값**이다(실제 시세가 아니다).
 * 이름은 폰 점검 목록 82 · 87 · 88 · 95 에 나온 꼴(붙여 쓴 긴 한글 이름 · 영문 덩어리 · 띄어 쓴 이름 · 긴 업종 이름)을 고루 넣었다.
 */
import type { HeatmapCell, HeatmapResponse, HeatmapSector } from '../../../src/types/heatmap';

const KR: [string, string, string][] = [
  ['005930', '삼성전자', '기술'],
  ['000660', 'SK하이닉스', '기술'],
  ['373220', 'LG에너지솔루션', '산업재'],
  ['207940', '삼성바이오로직스', '헬스케어'],
  ['005380', '현대차', '경기소비재'],
  ['000270', '기아', '경기소비재'],
  ['068270', '셀트리온', '헬스케어'],
  ['105560', 'KB금융', '금융'],
  ['055550', '신한지주', '금융'],
  ['005490', 'POSCO홀딩스', '소재'],
  ['035420', 'NAVER', '커뮤니케이션'],
  ['006400', '삼성SDI', '기술'],
  ['051910', 'LG화학', '소재'],
  ['028260', '삼성물산', '산업재'],
  ['012330', '현대모비스', '경기소비재'],
  ['035720', '카카오', '커뮤니케이션'],
  ['086790', '하나금융지주', '금융'],
  ['032830', '삼성생명', '금융'],
  ['009150', '삼성전기', '기술'],
  ['042700', '한미반도체', '기술'],
  ['017670', 'SK텔레콤', '커뮤니케이션'],
  ['030200', 'KT', '커뮤니케이션'],
  ['066570', 'LG전자', '기술'],
  ['024110', '기업은행', '금융'],
  ['079550', 'LIG디펜스앤에어로스페이스', '산업재'],
  ['015760', '한국전력', '유틸리티'],
  ['329180', 'HD현대중공업', '산업재'],
  ['012450', '한화에어로스페이스', '산업재'],
  ['003670', '포스코퓨처엠', '소재'],
  ['000810', '삼성화재', '금융'],
  ['033780', 'KT&G', '필수소비재'],
  ['090430', '아모레퍼시픽', '필수소비재'],
  ['139480', '이마트', '필수소비재'],
  ['097950', 'CJ제일제당', '필수소비재'],
  ['010950', 'S-Oil', '에너지'],
  ['096770', 'SK이노베이션', '에너지'],
  ['036460', '한국가스공사', '유틸리티'],
  ['010130', '고려아연', '소재'],
  ['034020', '두산에너빌리티', '산업재'],
  ['259960', '크래프톤', '커뮤니케이션'],
  ['000100', '유한양행', '헬스케어'],
  ['009830', '한화 솔루션', '소재'],
  ['032640', 'LG 유플러스', '커뮤니케이션'],
  ['271560', '오리온', '필수소비재'],
  ['011200', 'HMM', '산업재'],
  ['018260', '삼성에스디에스', '기술'],
  ['128940', '한미약품', '헬스케어'],
  ['011170', '롯데케미칼', '소재'],
  ['010140', '삼성중공업', '산업재'],
  ['365550', 'ESR켄달스퀘어리츠', '부동산'],
];

const US: [string, string, string][] = [
  ['AAPL', '애플', '기술'],
  ['NVDA', '엔비디아', '기술'],
  ['MSFT', '마이크로소프트', '기술'],
  ['AMZN', '아마존', '경기소비재'],
  ['GOOGL', '알파벳 A', '커뮤니케이션'],
  ['META', '메타', '커뮤니케이션'],
  ['TSLA', '테슬라', '경기소비재'],
  ['AVGO', '브로드컴', '기술'],
  ['JPM', 'JP모건 체이스', '금융'],
  ['LLY', '일라이 릴리', '헬스케어'],
  ['V', '비자', '금융'],
  ['XOM', '엑슨모빌', '에너지'],
  ['WMT', '월마트', '필수소비재'],
  ['UNH', '유나이티드헬스', '헬스케어'],
  ['MA', '마스터카드', '금융'],
  ['PG', 'P&G', '필수소비재'],
  ['JNJ', '존슨앤드존슨', '헬스케어'],
  ['HD', '홈디포', '경기소비재'],
  ['COST', '코스트코', '필수소비재'],
  ['ORCL', '오라클', '기술'],
  ['CVX', '셰브론', '에너지'],
  ['KO', '코카콜라', '필수소비재'],
  ['NEE', '넥스트에라 에너지', '유틸리티'],
  ['CAT', '캐터필러', '산업재'],
  ['LIN', '린데', '소재'],
  ['PLD', '프로로지스', '부동산'],
];

/** 등락률 — 이름 순서로 정한 만든 값(−3.4 ~ +3.4 · 0.00 하나 · 값 없음 하나) */
const rateAt = (i: number) => (i === 7 ? 0 : i === 13 ? null : Math.round((((i * 37) % 69) - 34) * 10) / 100);

function cellsOf(list: [string, string, string][], currency: 'KRW' | 'USD'): HeatmapCell[] {
  const base = currency === 'KRW' ? 5e14 : 4e12;
  return list.map(([symbol, name, sector], i) => ({
    symbol,
    name,
    sector,
    marketCap: Math.round(base / (1 + i * 0.55)),
    price: currency === 'KRW' ? 10_000 + i * 3_250 : 50 + i * 17.5,
    changeRate: rateAt(i),
    currency,
    watch: i === 2 || i === 11,
  }));
}

function sectorsOf(cells: HeatmapCell[]): { sectors: HeatmapSector[]; marketReturn: number } {
  const counted = cells.filter((c) => c.changeRate != null);
  const total = counted.reduce((a, c) => a + c.marketCap, 0);
  const marketReturn = counted.reduce((a, c) => a + (c.changeRate! * c.marketCap) / total, 0);
  const by = new Map<string, HeatmapCell[]>();
  for (const c of counted) (by.get(c.sector) ?? by.set(c.sector, []).get(c.sector)!).push(c);
  const sectors = [...by.entries()].map(([sector, list]) => {
    const cap = list.reduce((a, c) => a + c.marketCap, 0);
    const capReturn = list.reduce((a, c) => a + (c.changeRate! * c.marketCap) / cap, 0);
    const equalReturn = list.reduce((a, c) => a + c.changeRate!, 0) / list.length;
    const top = [...list]
      .map((c) => ({ symbol: c.symbol, name: c.name, returnPct: c.changeRate!, contribution: (c.changeRate! * c.marketCap) / cap }))
      .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))
      .slice(0, 3);
    const r2 = (v: number) => Math.round(v * 100) / 100;
    return {
      sector,
      capReturn: r2(capReturn),
      equalReturn: r2(equalReturn),
      up: list.filter((c) => c.changeRate! > 0).length,
      counted: list.length,
      excluded: 0,
      vsMarket: r2(capReturn - marketReturn),
      top: top.map((t) => ({ ...t, returnPct: r2(t.returnPct), contribution: r2(t.contribution) })),
    };
  });
  sectors.sort((a, b) => b.capReturn - a.capReturn);
  return { sectors, marketReturn: Math.round(marketReturn * 100) / 100 };
}

/** `/api/heatmap?market=…` 응답 — 1일 · 장 마감(다시 받기 없음 · 「N초 전」 글이 시계에 따라 바뀌지 않게) */
export function heatmapSample(market: 'kr' | 'us', view: 'market' | 'watch' = 'market'): HeatmapResponse {
  const all = market === 'kr' ? cellsOf(KR, 'KRW') : cellsOf(US, 'USD');
  const cells = view === 'watch' ? all.filter((c) => c.watch) : all;
  const { sectors, marketReturn } = sectorsOf(cells);
  return {
    market,
    period: '1d',
    view,
    top: view === 'watch' ? null : 50,
    cells,
    sectors,
    marketReturn,
    counted: cells.filter((c) => c.changeRate != null).length,
    excluded: 0,
    asOf: '2026-11-28T06:30:00.000Z',
    marketOpen: false,
    session: null,
    sessionLabel: null,
    basis: 'prev',
    basisLabel: '전일 종가 대비',
    nextOpen: '2026-11-30T23:00:00.000Z',
    missingSectors: 0,
    missingCap: [],
  };
}
