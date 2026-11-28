import { createContext, useContext, type ReactNode } from 'react';
import WarnIcon from '../ui/WarnIcon';
import StackRow, { StackValue } from '../ui/StackRow';
import { useLayoutMode } from '../../hooks/useLayoutMode';
import { changeColor, formatNumber, formatPercent, formatSigned } from '../../utils/formatters';
import { ASSET_LABEL, isIntradayBar, vixZone } from '../../utils/marketBrief';
import type { BriefAsset, BriefAssetKey, MarketBrief } from '../../types/marketBrief';
import { BriefCard } from './BriefCard';
import { dayLabel } from './briefText';
import { kstClockText } from '../../utils/marketDate';

/** ⑤ 시장 데이터(참고) — AI 와 상관없이 늘 보인다(수집한 값 그대로) */
export default function MarketDataCard({ brief }: { brief: MarketBrief }) {
  return (
    <BriefCard
      id="market"
      title="시장 데이터"
      aside="참고"
      info="5일 · 20일 = 마지막 값 ÷ 5 · 20거래일 전 종가 − 1(평균이 아닙니다 · 장중이면 장중 값). 미국 지수 선물 = 정규장 밖에도 거래되는 S&P500 · 나스닥100 지수 계약 — 직전 세션 종가 대비. 한국 아침에 받은 선물은 미국 정규장 마감 직후 값이라 미국 지수 등락과 거의 같고, 오후에 받은 값이 밤사이 흐름입니다."
    >
      <MarketData brief={brief} />
    </BriefCard>
  );
}

const prevOf = (a: BriefAsset) => a.current - a.change;
/**
 * 폰(v2.85.0 · 테마 9-1 R10 · 9-2 58) — 묶음을 한 줄에 하나씩 두고, 줄은 「위 이름 · 아래 값」(`ui/StackRow`)으로 쌓는다.
 * 두 칸 격자 안 다섯 · 여섯 칸 줄이 폰 폭에 들지 않아 이름 · 숫자가 겹쳤다. 패드 · 1280 은 격자 그대로.
 */
const PhoneStack = createContext(false);
/** 바깥 격자 — 폰은 한 칸 */
const groupsGrid = (phone: boolean) => (phone ? 'grid grid-cols-1 gap-y-4' : 'grid grid-cols-2 gap-x-6 gap-y-4');
/** 묶음 안 지수 가운데 하나라도 흐름이 있으면 흐름 두 칸을 둔다(그 전 브리핑은 칸 없이 예전 모양) */
const hasTrend = (...list: (BriefAsset | undefined)[]) => list.some((a) => a?.trend);
/**
 * 바뀐 만큼 — 부호 숫자(▲▼ 대신 · 디자인 규칙 「시황 등락은 +/− 부호」). 주식 지수가 아닌 값(금리 · 달러 · 금 · 에너지 · 환율 · VIX)은
 * 오르내림이 좋고 나쁨과 상관없어 색을 칠하지 않는다(VIX 가 오르면 초록으로 보이던 것).
 */
const Move = ({ value, digits, suffix = '' }: { value: number; digits: number; suffix?: string }) => (
  <span className="text-text-secondary">({formatSigned(value, digits, suffix)})</span>
);

/**
 * 묶음 — 상자 없이 제목 + 줄(카드 안에 상자를 두지 않는다). index: 지수 = 종가/장중 · 그 밖 = 기준.
 * 줄은 칸(이름 | 앞 값 | → | 뒤 값 | 바뀐 만큼)으로 나눠 묶음 안에서 세로로 맞춘다 — 한 덩어리로 오른쪽 맞춤하면 자릿수가 다른 줄마다 화살표가 어긋났다.
 */
function Group({
  title,
  date,
  intraday = false,
  index = false,
  note,
  trendCols = false,
  four = false,
  children,
}: {
  title: string;
  date?: string | null;
  intraday?: boolean;
  index?: boolean;
  /** 날짜 대신 오른쪽 글(선물 — 받은 시각) */
  note?: string;
  /** 지수 흐름 칸(5일 · 20일)을 둘 더 둔다 — 줄마다 같은 열에 서게(v2.60.0) */
  trendCols?: boolean;
  /** 「바뀐 만큼」 칸이 없는 네 칸 묶음 */
  four?: boolean;
  children: ReactNode;
}) {
  const phone = useContext(PhoneStack);
  return (
    <div className="space-y-1" data-brief-group={title}>
      <div className="flex items-baseline justify-between gap-2 border-b border-border/60 pb-1 text-caption">
        <span className="font-medium text-text-secondary">{title}</span>
        {/* 정규장 중에 받은 지수는 끝나지 않은 봉 — 「종가」 라 적지 않는다. 선물 · 환율 · 금리는 거의 하루 내내 움직여 「기준」 */}
        {note ? (
          <span className="tabular-nums text-text-muted">{note}</span>
        ) : (
          date && (
            <span className={`tabular-nums ${intraday ? 'text-warning' : 'text-text-muted'}`}>
              {dayLabel(date)} {!index ? '기준' : intraday ? '장중(마감 전)' : '종가'}
            </span>
          )
        )}
      </div>
      {phone ? (
        <div data-brief-stack>{children}</div>
      ) : (
        <div className={`grid ${trendCols ? 'grid-cols-[minmax(0,1fr)_auto_auto_auto_auto_auto]' : four ? 'grid-cols-[minmax(0,1fr)_auto_auto_auto]' : 'grid-cols-[minmax(0,1fr)_auto_auto_auto_auto]'} items-baseline gap-x-1.5 gap-y-1 text-xs tabular-nums`}>{children}</div>
      )}
    </div>
  );
}

/** 한 줄 = 다섯 칸(묶음 grid 의 열) */
/** 한 줄 = 다섯 칸(묶음 grid 의 열) · four = 「바뀐 만큼」 칸이 없는 네 칸 묶음(선물 — 빈 칸 간격만큼 안쪽으로 밀리지 않게) */
function Row({ label, first, second, move, four = false }: { label: string; first: ReactNode; second: ReactNode; move?: ReactNode; four?: boolean }) {
  return (
    <>
      {/* 이름은 짧아 말줄임하지 않는다 — 브라우저 기본 툴팁(title)이 캡처에 찍혀 제목을 가리던 것(v2.59.6)을 없앴다 */}
      <span className="min-w-0 break-keep text-text-secondary">{label}</span>
      <span className="text-right">{first}</span>
      <span className="text-text-muted">→</span>
      <span className="text-right text-text-primary">{second}</span>
      {!four && <span className="text-right">{move}</span>}
    </>
  );
}

/** 최근 흐름 한 칸(5 · 20거래일, v2.60.0) — 작은 글자. 이름은 왼쪽 · 값은 오른쪽(값이 「—」 여도 이름이 같은 x) */
const TrendCell = ({ n, v }: { n: number; v: number | null | undefined }) => (
  <span className="flex justify-between gap-1 whitespace-nowrap text-caption text-text-muted" data-brief-trend>
    <span>{n}일</span>
    <span>{v == null ? '—' : formatPercent(v)}</span>
  </span>
);

/** 지수 — 원본처럼 「등락률% → 현재값」 + (trend 묶음이면) 5일 · 20일 두 칸 */
function IndexRow({ label, a, trend = false, four = false }: { label: string; a?: BriefAsset; trend?: boolean; four?: boolean }) {
  const phone = useContext(PhoneStack);
  if (!a) return null;
  if (phone)
    return (
      <StackRow head={label}>
        <StackValue name="등락률 → 값">
          <span className={changeColor(a.change_pct)}>{formatPercent(a.change_pct)}</span> <span className="text-text-muted">→</span> <span className="text-text-primary">{formatNumber(a.current, 2)}</span>
        </StackValue>
        {trend && (
          <StackValue name="5일 · 20일" muted>
            {a.trend?.d5 == null ? '—' : formatPercent(a.trend.d5)} · {a.trend?.d20 == null ? '—' : formatPercent(a.trend.d20)}
          </StackValue>
        )}
      </StackRow>
    );
  return (
    <>
      <Row label={label} first={<span className={changeColor(a.change_pct)}>{formatPercent(a.change_pct)}</span>} second={formatNumber(a.current, 2)} move={trend ? <TrendCell n={5} v={a.trend?.d5} /> : undefined} four={four} />
      {trend && <TrendCell n={20} v={a.trend?.d20} />}
    </>
  );
}

/** 미국 지수 선물(밤사이) — 「직전 세션 종가 대비% → 지금 값」. 지수 선물이라 지수처럼 색을 칠한다 */
function FuturesGroup({ brief }: { brief: MarketBrief }) {
  const a = brief.data.assets;
  if (!a.ES && !a.NQ) return null;
  const at = Date.parse(brief.data.collectedAt ?? brief.createdAt);
  return (
    // 한국 아침(오전판)에 받은 선물은 미국 정규장 마감 직후 값이다 — 「밤사이」 라 적지 않는다(④ 경제 검토)
    <Group title={brief.edition === 'morning' ? '미국 지수 선물(미국 마감 직후)' : '미국 지수 선물(밤사이)'} note={`받은 시각 한국 ${kstClockText(at).slice(0, 5)}`} four>
      <IndexRow label="S&P500 선물" a={a.ES} four />
      <IndexRow label="나스닥100 선물" a={a.NQ} four />
    </Group>
  );
}

/** 금리 · 달러 · 금 · 에너지 · 환율 · VIX — 원본처럼 「전일 → 현재」 + 바뀐 만큼(금리는 %p). 묶음 날짜와 다르면 줄에 날짜 */
function MoveRow({
  label,
  a,
  digits,
  suffix = '',
  moveSuffix,
  groupDate,
  pct = false,
}: {
  label: string;
  a?: BriefAsset;
  digits: number;
  suffix?: string;
  moveSuffix?: string;
  groupDate?: string | null;
  /** 바뀐 만큼을 등락률로(원/달러 — 원본과 같음) */
  pct?: boolean;
}) {
  const phone = useContext(PhoneStack);
  if (!a) return null;
  const ownDate = a.data_date && groupDate && a.data_date !== groupDate ? ` · ${dayLabel(a.data_date)}` : '';
  const move = pct ? <Move value={a.change_pct} digits={2} suffix="%" /> : <Move value={a.change} digits={digits} suffix={moveSuffix ?? suffix} />;
  if (phone)
    return (
      <StackRow head={`${label}${ownDate}`}>
        <StackValue name="전 → 지금">
          <span className="text-text-primary">{formatNumber(prevOf(a), digits, suffix)}</span> <span className="text-text-muted">→</span>{' '}
          <span className="text-text-primary">{formatNumber(a.current, digits, suffix)}</span> {move}
        </StackValue>
      </StackRow>
    );
  return (
    <Row
      label={`${label}${ownDate}`}
      first={<span className="text-text-primary">{formatNumber(prevOf(a), digits, suffix)}</span>}
      second={formatNumber(a.current, digits, suffix)}
      move={move}
    />
  );
}

function MarketData({ brief }: { brief: MarketBrief }) {
  const phone = useLayoutMode() === 'phone';
  return (
    <PhoneStack.Provider value={phone}>
      <MarketDataBody brief={brief} phone={phone} />
    </PhoneStack.Provider>
  );
}

function MarketDataBody({ brief, phone }: { brief: MarketBrief; phone: boolean }) {
  const a = brief.data.assets;
  const at = Date.parse(brief.data.collectedAt ?? brief.createdAt);
  const live = (k: BriefAssetKey) => isIntradayBar(k, a[k]?.data_date ?? null, at);
  const missing = (keys: BriefAssetKey[]) => keys.filter((k) => !a[k]).map((k) => ASSET_LABEL[k]);
  if (brief.edition === 'afternoon') {
    // 그 전 브리핑(v2.60.0 전)은 오후판에 미국 지수 · 선물이 없다 — 받지 못한 값으로 적지 않는다
    const newer = !!(a.SP500 || a.ES || a.NQ);
    const lost = missing(newer ? ['KOSPI', 'KOSDAQ', 'SP500', 'NASDAQ', 'VIX', 'ES', 'NQ'] : ['KOSPI', 'KOSDAQ', 'VIX']);
    return (
      <div className="space-y-2">
        <div className={groupsGrid(phone)}>
          <Group title="국내 지수" date={a.KOSPI?.data_date} intraday={live('KOSPI')} index trendCols={hasTrend(a.KOSPI, a.KOSDAQ)}>
            <IndexRow label="코스피" a={a.KOSPI} trend={hasTrend(a.KOSPI, a.KOSDAQ)} />
            <IndexRow label="코스닥" a={a.KOSDAQ} trend={hasTrend(a.KOSPI, a.KOSDAQ)} />
          </Group>
          <Group title="공포지수(미국)" date={a.VIX?.data_date} intraday={live('VIX')} index>
            {a.VIX && <MoveRow label={`VIX (${vixZone(a.VIX.current)} 구간)`} a={a.VIX} digits={2} />}
          </Group>
          {(a.SP500 || a.NASDAQ) && (
            <Group title="미국 증시" date={a.SP500?.data_date} intraday={live('SP500')} index trendCols={hasTrend(a.SP500, a.NASDAQ)}>
              <IndexRow label="S&P500" a={a.SP500} trend={hasTrend(a.SP500, a.NASDAQ)} />
              <IndexRow label="나스닥" a={a.NASDAQ} trend={hasTrend(a.SP500, a.NASDAQ)} />
            </Group>
          )}
          <FuturesGroup brief={brief} />
        </div>
        <Missing names={lost} />
      </div>
    );
  }
  const lost = missing(['SP500', 'NASDAQ', 'DOW', 'RUSSELL2000', 'US2Y', 'US10Y', 'DXY', 'GOLD', 'WTI', 'NATGAS', 'USDKRW', 'KOSPI', 'KOSDAQ', ...(a.ES || a.NQ || a.SP500?.trend ? (['ES', 'NQ'] as BriefAssetKey[]) : [])]);
  const rateDate = a.US10Y?.data_date ?? a.US2Y?.data_date;
  return (
    <div className="space-y-2">
      <div className={groupsGrid(phone)}>
        <Group title="미국 증시" date={a.SP500?.data_date} intraday={live('SP500')} index trendCols={hasTrend(a.SP500, a.NASDAQ, a.DOW, a.RUSSELL2000)}>
          <IndexRow label="S&P500" a={a.SP500} trend={hasTrend(a.SP500, a.NASDAQ, a.DOW, a.RUSSELL2000)} />
          <IndexRow label="나스닥" a={a.NASDAQ} trend={hasTrend(a.SP500, a.NASDAQ, a.DOW, a.RUSSELL2000)} />
          <IndexRow label="다우" a={a.DOW} trend={hasTrend(a.SP500, a.NASDAQ, a.DOW, a.RUSSELL2000)} />
          <IndexRow label="러셀2000" a={a.RUSSELL2000} trend={hasTrend(a.SP500, a.NASDAQ, a.DOW, a.RUSSELL2000)} />
        </Group>
        <Group title="미국 국채 수익률" date={rateDate}>
          <MoveRow label="2년" a={a.US2Y} digits={3} suffix="%" moveSuffix="%p" groupDate={rateDate} />
          <MoveRow label="10년" a={a.US10Y} digits={3} suffix="%" moveSuffix="%p" groupDate={rateDate} />
        </Group>
        <Group title="달러 인덱스" date={a.DXY?.data_date}>
          <MoveRow label="DXY" a={a.DXY} digits={3} />
        </Group>
        <Group title="골드(달러/온스)" date={a.GOLD?.data_date}>
          <MoveRow label="금" a={a.GOLD} digits={2} />
        </Group>
        {/* 원본 소수 자릿수(WTI 2 · 천연가스 3)를 지키려고 묶음을 나눈다 — 같은 열은 자릿수가 같아야 한다 */}
        <Group title="원유(달러/배럴)" date={a.WTI?.data_date}>
          <MoveRow label="WTI" a={a.WTI} digits={2} />
        </Group>
        <Group title="천연가스(달러/MMBtu)" date={a.NATGAS?.data_date}>
          <MoveRow label="천연가스" a={a.NATGAS} digits={3} />
        </Group>
        <Group title="원/달러(원)" date={a.USDKRW?.data_date}>
          <MoveRow label="환율" a={a.USDKRW} digits={2} pct />
        </Group>
        <Group title="국내 지수" date={a.KOSPI?.data_date} intraday={live('KOSPI')} index trendCols={hasTrend(a.KOSPI, a.KOSDAQ)}>
          <IndexRow label="코스피" a={a.KOSPI} trend={hasTrend(a.KOSPI, a.KOSDAQ)} />
          <IndexRow label="코스닥" a={a.KOSDAQ} trend={hasTrend(a.KOSPI, a.KOSDAQ)} />
        </Group>
        <FuturesGroup brief={brief} />
      </div>
      <Missing names={lost} />
    </div>
  );
}

function Missing({ names }: { names: string[] }) {
  if (!names.length) return null;
  return (
    <p className="text-caption text-warning">
      <WarnIcon />
      받지 못한 값: {names.join(' · ')}
    </p>
  );
}
