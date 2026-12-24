import Badge from '../ui/Badge';
import { type BadgeTone } from '../ui/Badge';
import { TABLE_HEAD, LIST_TABLE_ROW } from '../ui/tokens';
import { formatDateTime } from '../../utils/dateFormat';
import { changeColor, displayMinus, formatSigned } from '../../utils/formatters';
import Select from '../ui/Select';
import Button from '../ui/Button';
import HelpBox from '../common/HelpBox';
import DisclosureButton from '../ui/DisclosureButton';
import WarnIcon from '../ui/WarnIcon';
import { SkeletonCards, SkeletonList } from '../common/SkeletonLoader';
import { VERDICT_ICON } from '../ui/statusIcons';
import { ICON_SM } from '../ui/icon';
import { useId, useState, type ReactNode } from 'react';
import { useDiagnose } from '../../hooks/useDiagnose';
import { useStockNames } from '../../hooks/useStockNames';
import { modal, toast } from '../../store/uiStore';
import type { DiagnoseDetail, DiagnoseSummary } from '../../types/diagnose';
import { GEMINI_TRIGGER_LABEL } from '../../types/gemini';
import StockName from '../common/StockName';
import { FileSearch, Trash2 } from 'lucide-react';
import IconButton from '../ui/IconButton';
import ScrollTable from '../ui/ScrollTable';
import ShortNote from '../ui/ShortNote';
import EmptyState from '../ui/EmptyState';
import LoadError from '../ui/LoadError';

/**
 * 진단 리포트 — 「퀀트 > 검증 기록 > 진단 리포트」 탭. 세 질문(목표 수익률·Gemini·뉴스 AI)에 숫자로 답한다.
 * (매수 판단의 성적은 「매수 판단 > 히스토리」. 옛 리포트의 swing 필드는 읽지 않는다.)
 *
 * `npm run diagnose` 와 **같은 함수**를 서버에서 돌린다. 요약 카드 세 장 → 상세 표(접이식).
 * 표는 JSON 에서 그린다 — 마크다운을 HTML 로 바꾸지 않는다.
 */

const signed = (v: number | null | undefined, suffix = '%') =>
  v == null ? '—' : `${formatSigned(v, 2)}${suffix}`;
const plain = (v: number | null | undefined, suffix = '%') => (v == null ? '—' : `${v}${suffix}`);
const tone = (v: number | null | undefined) => changeColor(v, 2, { none: 'text-text-muted' });
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** 적중률 vs 기준선 — 높으면 초록, 낮거나 같으면 빨강. 기준선이 없으면 색 없음 */
const vsBase = (rate: number | null | undefined, base: number | null | undefined) =>
  isNum(rate) && isNum(base) ? (rate > base ? 'text-bullish' : 'text-bearish') : '';

/**
 * 카드 판정 — **리포트에 이미 있는 숫자와 기준선만** 비교한다. 새 기준을 만들지 않는다.
 * 표본 부족(weak)이거나 값이 없으면(옛 리포트) 판단 보류.
 */
type Verdict = 'good' | 'bad' | 'hold';

/**
 * 판정 + 그 판정의 비교식 한 줄 (배지 툴팁). **같은 값**으로 판정과 문구를 함께 만든다 —
 * 문구를 따로 만들면 판정과 툴팁이 갈라진다.
 *   value / base: 비교한 두 숫자, valueLabel / baseLabel: 이름, unit: 단위, sample: 표본 설명("채점 12건" 등)
 */
interface Judgement {
  verdict: Verdict;
  why: string;
}
function judge(o: {
  weak: boolean | undefined;
  /** 표본이 모자랄 때의 문구 — 카드마다 표본 기준이 다르다 */
  weakWhy: string;
  value: unknown;
  base: unknown;
  valueLabel: string;
  baseLabel: string;
  unit: string;
  /** 부호를 붙이는 값(수익률·기대값) */
  signed?: boolean;
}): Judgement {
  if (o.weak) return { verdict: 'hold', why: o.weakWhy };
  if (!isNum(o.value) || !isNum(o.base)) return { verdict: 'hold', why: '비교할 숫자가 없는 리포트라 판단 보류' };
  const fmt = (v: number) => displayMinus(`${o.signed && v > 0 ? '+' : ''}${v}${o.unit}`);
  const good = o.value > o.base;
  return {
    verdict: good ? 'good' : 'bad',
    why: `${o.valueLabel} ${fmt(o.value)} ${good ? '>' : '≤'} ${o.baseLabel} ${fmt(o.base)}`,
  };
}

/**
 * 배지 — 색만으로 구분하지 않는다(모양이 다른 아이콘 + 글자). 아이콘은 `ui/statusIcons` 의 VERDICT_ICON.
 * 위 「이 화면은 무엇인가요?」 의 설명도 이 값을 쓴다.
 */
const VERDICT_STYLE: Record<Verdict, { label: string; badge: BadgeTone }> = {
  good: { label: '기준선보다 좋음', badge: 'bullish' },
  // 「기준 미달」 류 — 회색 글 + 아이콘(빨강은 하락 · 매도 · 틀린 칸에만 — 테마 9-1 R2 ③)
  bad: { label: '기준선 이하', badge: 'neutral' },
  hold: { label: '판단 보류', badge: 'neutral' },
};
function VerdictMark({ v }: { v: Verdict }) {
  const Icon = VERDICT_ICON[v];
  return <Icon {...ICON_SM} />;
}

// ── 쉬운 설명 ─────────────────────────────────────────────────────
// 숫자·판정·카드 구조는 바꾸지 않는다 — 읽는 법만 더한다. 접힘 상태는 이 기기의 화면 설정이라 localStorage.
function DiagnoseHelp() {
  const badge = (v: Verdict) => (
    <Badge tone={VERDICT_STYLE[v].badge}>
      <VerdictMark v={v} /> {VERDICT_STYLE[v].label}
    </Badge>
  );
  // 공용 설명 상자 — 처음엔 닫혀 있다. 기억 키는 새 키(옛 alphascope.diagnoseHelpCollapsed 는 읽지 않는다)
  return (
    <HelpBox id="diagnose" title="이 화면은 무엇인가요?" storageKey="alphascope.diagnoseHelp">
        <div className="space-y-2.5">
          <p>
            이 앱은 여러 가지 "신호"를 냅니다. Gemini 의 매수·매도 판단, 뉴스의 긍정·부정 판정 같은 것들입니다.
            <br />
            진단 리포트는 이 신호들이 <b className="text-text-primary">과거에 실제로 맞았는지 채점하는 성적표</b>입니다. 지금 무엇을 사라고 알려
            주는 화면이 아닙니다.
          </p>
          <p>
            <b className="text-text-primary">어떻게 채점하나요?</b> 신호가 나온 뒤 실제 주가가 어떻게 움직였는지 봅니다. 그리고{' '}
            <b className="text-text-primary">기준선</b>과 비교합니다 — "아무 생각 없이 매수했을 때" 나 "우연히 맞힐 확률", "본전(0)" 같은 비교
            대상이고, 카드마다 다르므로 각 카드 제목 아래에 적어 두었습니다. 기준선보다 나아야 그 신호가 쓸모 있다고 봅니다.
          </p>
          <div>
            <b className="text-text-primary">배지 읽는 법</b>
            <ul className="mt-1 space-y-1">
              <li>{badge('good')} — 기준선보다 결과가 좋았습니다. (수익이 났다는 뜻과 같지는 않습니다.)</li>
              <li>{badge('bad')} — 기준선보다 나을 게 없었습니다. 이 신호만 믿고 사면 안 됩니다.</li>
              <li>{badge('hold')} — 채점한 결과가 아직 적어 결론을 낼 수 없습니다. 결과가 쌓일 때까지 기다립니다.</li>
            </ul>
          </div>
          <p>
            <b className="text-text-primary">언제 보나요?</b> 한 달에 한 번쯤 [진단 실행]을 눌러 보세요. 같은 신호가 몇 달 계속{' '}
            「{VERDICT_STYLE.bad.label}」 이면 그 기능은 참고만 하세요.
          </p>
          <p className="text-warning"><WarnIcon />과거 성적이 좋아도 앞으로 맞는다는 보장은 없습니다.</p>
        </div>
    </HelpBox>
  );
}

/** 종목 칸 — 이름 먼저, 티커 뒤(이름을 모르면 티커만) */
const Sym = ({ symbol }: { symbol: string }) => <StockName symbol={symbol} size="sm" className="max-w-[180px]" />;

function Card({
  title,
  hint,
  weak,
  judgement,
  numbers,
  conclusion,
}: {
  title: string;
  /** 무엇을 묻나 · 어떻게 읽나 — 한 줄 */
  hint: string;
  weak: boolean;
  /** 판정과 그 비교식 — 배지 툴팁이 `why` 를 보인다 */
  judgement: Judgement;
  numbers: { label: string; value: ReactNode }[];
  conclusion: string;
}) {
  const { verdict, why } = judgement;
  const style = VERDICT_STYLE[verdict];
  const whyId = useId();
  return (
    // relative — 화면 읽기용 숨긴 글(sr-only = absolute)이 카드 안에 머물게(없으면 스크롤 상자를 빠져나가 문서가 길어져 화면이 두 겹으로 밀렸다)
    <div className="relative flex flex-col rounded-card bg-bg-secondary p-3">
      {/* 좁은 카드에서는 배지가 아래 줄로 내려간다 — 제목이 105px 폭에 세 줄로 접혔다 */}
      <div className="mb-2 flex flex-wrap items-start gap-x-2 gap-y-1">
        <p className="min-w-[12rem] flex-1 text-xs font-semibold text-text-primary">{title}</p>
        {/* 표본이 모자라면 판정 없이 회색(「표본 부족」 을 따로 두지 않는다) */}
        {/* 마우스를 올리면(키보드 포커스로도) 이 카드의 실제 비교식 — 판정과 같은 값에서 만든다 */}
        <Badge
          tabIndex={0}
          data-tip={why}
          aria-describedby={whyId}
          tone={style.badge}
          className="ml-auto cursor-help"
        >
          <VerdictMark v={verdict} /> {style.label}
          {verdict === 'hold' && weak ? ' · 표본 부족' : ''}
        </Badge>
        <span id={whyId} className="sr-only">
          {why}
        </span>
      </div>
      {/* 음수 여백(design:lint 허용 목록 — 제목 줄 간격을 4px 줄여 제목에 붙임) · 읽는 법 한 줄 — 배지 옆 좁은 칸에 두면 세로로 길어져 카드 전체 폭에 둔다 */}
      <p className="-mt-1 mb-2 text-caption leading-snug text-text-secondary">{hint}</p>
      <dl className="space-y-1 text-caption">
        {numbers.map((n) => (
          <div key={n.label} className="flex justify-between gap-2">
            <dt className="text-text-secondary">{n.label}</dt>
            <dd className="tabular-nums text-text-primary">{n.value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-auto border-t border-border pt-2 text-caption leading-relaxed text-text-secondary">
        <span className="text-text-muted">결론 · </span>
        {conclusion}
      </p>
    </div>
  );
}

function Cards({ s }: { s: DiagnoseSummary }) {
  return (
    <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(250px,1fr))]">
      <Card
        title="1. 목표를 3% 로 작게 잡으면 달라지나?"
        hint={'아무 날이나 종가에 사서 10거래일 안에 +3% / −1.5% 중 먼저 닿는 쪽으로 정리했다면 한 번에 평균 몇 %p 였는지 봅니다(수수료 포함, 둘 다 안 닿으면 0). 0 보다 크면 좋음, SPY 는 시장 비교용입니다.'}
        weak={s.target.weak}
        judgement={judge({
          weak: s.target.weak,
          weakWhy: '계산한 종목이 없어 판단 보류',
          value: s.target.avgExp,
          base: 0,
          valueLabel: '기대값(비용 반영)',
          baseLabel: '기준선',
          unit: '%p',
          signed: true,
        })}
        numbers={[
          { label: '+3%/−1.5%/10일 목표 먼저', value: plain(s.target.avgHit) },
          { label: '기대값 (비용 반영)', value: <span className={tone(s.target.avgExp)}>{signed(s.target.avgExp, '%p')}</span> },
          { label: 'SPY 기대값', value: <span className={tone(s.target.spyExp)}>{signed(s.target.spyExp, '%p')}</span> },
        ]}
        conclusion={s.target.conclusion}
      />
      <Card
        title="2. Gemini 분석은 정확한가? (Gemini 만)"
        hint={'Gemini 의 매수·매도 판단이 5거래일 뒤 맞은 비율을, 그냥 "오른다" 고 찍었을 때(5일 뒤 상승 비율)와 비교합니다.'}
        weak={s.ai.weak}
        judgement={judge({
          weak: s.ai.weak,
          weakWhy: `채점 ${s.ai.judged}건 — 30건 미만이라 판단 보류`,
          value: s.ai.rate,
          base: s.ai.baseline,
          valueLabel: '적중',
          baseLabel: '기준선(5일 뒤 상승 비율)',
          unit: '%',
        })}
        numbers={[
          { label: '적중률', value: `${s.ai.rate}% (채점 ${s.ai.judged}건)` },
          { label: '기준선 (5일 뒤 상승 비율)', value: `${s.ai.baseline}%` },
          { label: '분석 결과', value: `${s.ai.total}건 (원본 ${s.ai.raw}건)` },
          s.ai.claude
            ? { label: 'Claude 수동(별도·선택 편향)', value: `${s.ai.claude.rate}% (채점 ${s.ai.claude.judged}건)` }
            : { label: '출처', value: 'Claude 수동 분석이 섞인 옛 리포트' },
        ]}
        conclusion={s.ai.conclusion}
      />
      {s.news && (
        <Card
          title="3. 뉴스 AI 판정(긍정·부정)은 맞았나?"
          hint={'뉴스 긍정·부정 판정이 5거래일 뒤 주가 방향과 맞은 비율을, 그냥 "오른다" 고 찍었을 때와 비교합니다.'}
          weak={s.news.weak}
          judgement={judge({
            weak: s.news.weak,
            weakWhy: `5일 채점 ${s.news.d5?.judged ?? 0}건 — 30건 미만이라 판단 보류`,
            value: s.news.d5?.rate,
            base: s.news.d5?.baseline,
            valueLabel: '5거래일 뒤 적중',
            baseLabel: '기준선(무조건 상승)',
            unit: '%',
          })}
          numbers={[
            { label: '5거래일 뒤 적중', value: `${s.news.d5.rate}% (채점 ${s.news.d5.judged}건)` },
            { label: '기준선 (무조건 상승)', value: `${s.news.d5.baseline}%` },
            { label: '1거래일 뒤 적중 · 기준선', value: `${s.news.d1.rate}% · ${s.news.d1.baseline}% (${s.news.d1.judged}건)` },
            { label: '판정 결과', value: `${s.news.total}건 (원본 ${s.news.raw} · 판단 불가 ${s.news.undetermined})` },
          ]}
          conclusion={s.news.conclusion}
        />
      )}
    </div>
  );
}

/** 상세 섹션 — 접기는 DisclosureButton 「○○ 보기」 (공통 동작 규칙, 펼침은 기억하지 않는다) */
function Section({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="rounded-card bg-bg-secondary px-3 py-2">
      <DisclosureButton open={open} onToggle={() => setOpen((v) => !v)} label={`${title} 보기`} controls={id} />
      {open && (
        <div id={id} className="mt-2 space-y-3">
          {children}
        </div>
      )}
    </div>
  );
}

function Table({ headers, rows }: { headers: string[]; rows: ReactNode[][] }) {
  return (
    <ScrollTable deskScroll>
      <table className="w-full text-caption">
        <thead className={TABLE_HEAD}>
          <tr className="border-b border-bg-tertiary">
            {headers.map((h, i) => (
              <th key={h} className={`px-2 py-1 font-normal ${i === 0 ? 'text-left' : 'text-right'}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r} className={`border-b border-bg-tertiary ${LIST_TABLE_ROW}`}>
              {row.map((cell, i) => (
                <td key={i} className={`px-2 py-1 tabular-nums ${i === 0 ? 'text-left' : 'text-right'}`}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollTable>
  );
}

const TARGET_COLUMNS: [number, number][] = [
  [3, 1.5], [3, 3], [5, 2.5], [5, 5], [10, 5], [10, 10], [15, 7.5], [15, 15],
];

function Details({ d }: { d: DiagnoseDetail }) {
  // 종목명은 다른 화면과 같은 캐시에서 받는다 (모르는 것만 한 번에)
  useStockNames(Object.keys(d.freq));
  const geminiBase = d.gemini.baselineUp5;
  return (
    <div className="space-y-2">
      <Section title="목표 수익률 — 10거래일 안 목표 먼저 도달률 · 기대값">
        <p className="text-caption text-text-muted">
          매일 종가 매수 가정 · 같은 날 둘 다 닿으면 손절 · 왕복 비용 0.30%p 반영. 조건을 바꿔 보려면
          「퀀트 &gt; 매수 판단」 에서 종목 줄을 펼친 목표 수익 가능성 결과에서 과거 기준선을 볼 수 있습니다(히스토리는 이 화면의 「목표 수익 가능성」 탭).
        </p>
        <Table
          headers={['종목', 'ATR/일', ...TARGET_COLUMNS.map(([t, st]) => `+${t}/−${st}`)]}
          rows={Object.entries(d.freq).map(([symbol, f]) => [
            symbol === 'SPY' ? <b>SPY (시장)</b> : <Sym symbol={symbol} />,
            plain(f.atr),
            ...TARGET_COLUMNS.map(([t, st]) => {
              const row = f.rows.find((r) => r.target === t && r.stop === st && r.horizon === 10);
              if (!row) return '—';
              return (
                <span>
                  {row.hitTarget}%<br />
                  <span className={tone(row.expectancy)}>{signed(row.expectancy, '%p')}</span>
                </span>
              );
            }),
          ])}
        />
      </Section>

      <Section title="AI(Gemini) 정확도">
        <p className="text-caption text-text-secondary">
          원본 {d.gemini.raw ?? d.gemini.total}건 → 같은 종목·같은 날 1건으로 묶어 {d.gemini.total}건 · 채점 가능{' '}
          {d.gemini.judged}건 · 적중{' '}
          <span className={vsBase(d.gemini.rate, geminiBase)}>{d.gemini.rate}%</span> · 기준선(무조건 매수 5일 뒤 상승) {d.gemini.baselineUp5}%
        </p>
        <p className="text-caption text-text-muted">
          채점 규칙: {d.gemini.rule ?? '5봉 뒤 종가(v2.15.0 이전 규칙 — 장중 분석은 실제로 6거래일 뒤)'}
        </p>
        {d.gemini.claude ? (
          <p className="rounded-lg bg-warning/10 px-2 py-1 text-caption text-warning">
            위 숫자는 Gemini 만입니다. Claude 수동 분석(별도): {d.gemini.claude.total}건 · 채점{' '}
            {d.gemini.claude.judged}건 · 적중 {d.gemini.claude.rate}% — 사용자가 고른 종목만이라 선택 편향이 있어
            직접 비교하지 않습니다.
          </p>
        ) : (
          <p className="text-caption text-text-muted">이 리포트(v2.16.0 이전)는 Claude 수동 분석이 위 숫자에 섞여 있습니다.</p>
        )}
        {d.gemini.byVersion && d.gemini.byVersion.length > 0 && (
          <Table
            headers={['프롬프트 버전(Gemini)', '건수', '채점', '적중률']}
            rows={d.gemini.byVersion.map((v) => [v.version, v.total, v.judged, v.rate == null ? '—' : `${v.rate}%`])}
          />
        )}
        {/* 출처별 — 같은 종목·같은 날 묶기는 출처별로. 채점 30건 미만이면 「표본 부족」 */}
        {d.gemini.bySource && d.gemini.bySource.length > 0 && (
          <Table
            headers={['출처(Gemini)', '건수', '채점', '적중률']}
            rows={d.gemini.bySource.map((v) => [
              GEMINI_TRIGGER_LABEL[v.source],
              v.total,
              v.judged,
              v.rate == null ? '—' : `${v.rate}%${v.judged < 30 ? ' · 표본 부족' : ''}`,
            ])}
          />
        )}
        <Table
          headers={['신호', '건수', '적중', '적중률']}
          rows={d.gemini.bySignal.map((b) => [
            b.signal, b.n, b.correct, <span className={vsBase(b.rate, geminiBase)}>{b.rate}%</span>,
          ])}
        />
        <Table
          headers={['신뢰도', '건수', '적중률']}
          rows={d.gemini.byConfidence.map((b) => [
            b.band, b.n, <span className={vsBase(b.rate, geminiBase)}>{b.rate}%</span>,
          ])}
        />
      </Section>
    </div>
  );
}

/** "2026-10-01 09:12" — 확인창 문구용 */
function stamp(iso: string): string {
  return formatDateTime(iso);
}

export default function DiagnoseView() {
  const { reports, loading, listError, selected, select, detail, detailError, progress, runError, run, remove } =
    useDiagnose();
  const running = progress?.running ?? false;
  const s = selected?.summary ?? null;

  /** 리포트 삭제 — DB 행만 지운다. 서버의 파일(맥 docs/analysis · 오라클 reports)은 남는다 */
  const confirmDelete = () => {
    if (!selected) return;
    const target = selected;
    modal.confirm({
      title: '진단 리포트 삭제',
      message: `${stamp(target.createdAt)} 리포트를 삭제합니다. 되돌릴 수 없습니다(웹 목록에서만 삭제되고, 서버의 파일은 남습니다).`,
      confirmText: '삭제',
      danger: true,
      onConfirm: async () => {
        try {
          await remove(target.id);
          toast.success('리포트를 삭제했습니다');
        } catch (e) {
          toast.error('삭제 실패', (e as Error).message);
        }
      },
    });
  };

  return (
    // 「검증 기록」 의 탭 안에 들어간다. 스크롤·여백·제목은 바깥(RecordsView)이 맡는다(탭 이름이 곧 제목)
    <div>
      <div className="space-y-3">
        <header className="flex flex-wrap items-center gap-3">
          <p className="min-w-0 text-caption text-text-muted">
            목표 수익률·AI 가 실제로 쓸모 있는지 과거 데이터로 확인합니다 (기준선과 나란히).
          </p>
          <div className="ml-auto flex items-center gap-2 phone:w-full">
            {reports.length > 0 && (
              <Select
                value={selected?.id ?? ''}
                onChange={(e) => select(Number(e.target.value))}
                aria-label="과거 리포트"
                className="phone:flex-1">
                {reports.map((r) => (
                  <option key={r.id} value={r.id}>
                    {formatDateTime(r.createdAt)} · {r.server}
                    {r.summary.quick ? ' · quick' : ''}
                  </option>
                ))}
              </Select>
            )}
            {selected && (
              <IconButton danger icon={Trash2} label="이 리포트 삭제 (웹 목록에서만)" aria-label="이 리포트 삭제" onClick={confirmDelete} disabled={running} />
            )}
            <Button busy={running} variant="primary" size="sm"
              onClick={() => void run()}
              disabled={running}>
              {running ? '실행 중…' : '진단 실행'}
            </Button>
          </div>
        </header>

        {running && progress && (
          <div className="rounded-card bg-bg-secondary px-3 py-2">
            <div className="mb-1 flex justify-between text-caption text-text-secondary">
              <span>
                {progress.step}/{progress.total} {progress.label}
              </span>
              <span>1분 안팎 걸립니다 — 다른 화면으로 가도 계속 돕니다</span>
            </div>
            <div className="h-1.5 rounded bg-bg-tertiary">
              <div
                className="h-full rounded bg-accent transition-all"
                style={{ width: `${Math.max(5, (progress.step / progress.total) * 100)}%` }}
              />
            </div>
          </div>
        )}

        <DiagnoseHelp />

        {(runError || listError) && (
          <LoadError className="rounded-lg px-3 py-2">{runError ?? listError}</LoadError>
        )}

        {/* 목록을 받는 중 — 받을 때까지 비워 두지 않는다 */}
        {loading && !reports.length && <SkeletonCards count={4} />}

        {!loading && !reports.length && !running && !listError && (
          <EmptyState icon={FileSearch} title="아직 진단 리포트가 없습니다" description="[진단 실행] 을 누르면 관심 목록으로 진단합니다." />
        )}

        {s && (
          <>
            <p className="text-caption text-text-muted">
              대상 {s.symbols.length}종목 ({s.source}) · 실행 {s.elapsed}초 · {s.server}
              {s.quick && ' · quick'}
            </p>
            <Cards s={s} />
            {detailError && <LoadError>상세를 불러오지 못했습니다: {detailError}</LoadError>}
            {detail ? (
              <Details d={detail} />
            ) : (
              // 상세(100KB 안팎)를 받는 중 — 처음 · 리포트를 바꿀 때
              !detailError && <SkeletonList count={4} />
            )}
          </>
        )}

        {/* 폰 · 패드(R5): 주의 두 문장(예측이 아님 · 투자 조언이 아님)은 늘 보이고, 카드 배지 설명만 [?] 안으로(같은 글) */}
        <ShortNote
          className="text-caption text-text-muted"
          label="카드 배지 설명"
          lead={
            <>
              <WarnIcon />
              모든 숫자는 과거 데이터의 빈도이며 예측이 아닙니다. 이 분석은 투자 조언이 아닙니다.
            </>
          }
          more='카드 배지는 리포트의 숫자를 기준선과만 비교합니다 — 표본이 30건 미만이면 "판단 보류 · 표본 부족" 으로 표시합니다.'
        >
          <p className="text-caption text-text-muted">
            <WarnIcon />모든 숫자는 과거 데이터의 빈도이며 예측이 아닙니다. 카드 배지는 리포트의 숫자를 기준선과만
            비교합니다 — 표본이 30건 미만이면 "판단 보류 · 표본 부족" 으로 표시합니다. 이 분석은 투자 조언이 아닙니다.
          </p>
        </ShortNote>
      </div>
    </div>
  );
}
