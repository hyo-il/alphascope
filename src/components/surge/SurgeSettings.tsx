import FormRow from '../ui/FormRow';
import { NumberUnitGroup } from '../ui/NumberField';
import { formatDateTime } from '../../utils/dateFormat';
import Select from '../ui/Select';
import NumberField from '../ui/NumberField';
import Button from '../ui/Button';
import { useEffect, useState } from 'react';
import type { AnalysisPeriod, SurgeSettings as Settings } from '../../types/surge';
import { MARKET_CAP_TIERS } from '../../types/surge';
import { toast } from '../../store/uiStore';
import { useSurgeSettings } from '../../hooks/useSurge';
import { useLeaveGuard } from '../../hooks/useLeaveGuard';
import LoadingOverlay from '../common/LoadingOverlay';
import Radio from '../ui/Radio';
import Checkbox from '../ui/Checkbox';
import ShortNote from '../ui/ShortNote';

/** 고르기 한 줄(동그라미 · 체크 + 글) — 1280 이상 그대로 · 손가락 화면은 줄 높이 44(누르는 칸 44 가 위아래로 겹치지 않게 · 테마 6절) · 폰은 글이 칸 안에서 줄바꿈(v2.87.0) */
const CHOICE = 'inline-flex w-fit items-center gap-2 touch:min-h-11 phone:w-auto';

const PERIODS: { id: AnalysisPeriod; label: string }[] = [
  { id: '3mo', label: '3개월' },
  { id: '6mo', label: '6개월' },
  { id: '1y', label: '1년' },
];

/**
 * 탐지 조건 설정.
 *
 * 값은 서버에서도 한 번 더 조인다(surgeStore.saveSettings) — 화면 입력만 믿으면
 * 거래량 0% 같은 값이 그대로 들어가 모든 종목이 급등으로 잡힌다.
 */
export default function SurgeSettings({ watchlistCount }: { watchlistCount: number }) {
  const { settings, rankingUpdatedAt, error, save } = useSurgeSettings();
  const [draft, setDraft] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settings) setDraft(settings);
  }, [settings]);

  // 저장하지 않은 바꾼 것이 있으면 다른 메뉴 · 탭 · 뒤로 가기에서 묻는다(공통 3-3 — 처음 값과 같아지면 묻지 않음) · 저장 중이면 떠나지 않는다
  const dirty = draft != null && settings != null && JSON.stringify(draft) !== JSON.stringify(settings);
  useLeaveGuard(dirty, { busy: saving, discard: () => settings && setDraft(settings) });

  if (error) {
    return (
      <p data-tone="error" className="rounded-lg bg-danger/10 px-3 py-2 text-caption text-danger">
        {error}
      </p>
    );
  }
  if (!draft) return <p className="text-xs text-text-muted">설정을 불러오는 중…</p>;

  const patch = (change: Partial<Settings>) => setDraft({ ...draft, ...change });

  const submit = async () => {
    setSaving(true);
    try {
      const saved = await save(draft);
      setDraft(saved);
      toast.success('설정을 저장했습니다', '다음 분석부터 적용됩니다.');
    } catch (e) {
      toast.error('저장 실패', (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    // 숫자 칸 묶음 — 단위 열(%·회) 폭이 같아 설명 시작점이 한 줄. 폭은 이름+칸+단위+설명이 한 줄에 들어가는 읽기 폭.
    // 저장하는 동안 이 칸 묶음을 막는다(공통 7-2 — 0.3초 뒤 표시)
    // 패드(v2.87.0 · 테마 9-2)는 폭 전체 2칸(왼쪽 판정 기준 · 주기성 / 오른쪽 분석 대상 · 데이터 소스) · 폰은 한 칸 폭 전체 · 1280 이상 그대로
    <LoadingOverlay busy={saving} label="저장 중…" className="w-fit phone:w-full pad:w-full">
    <NumberUnitGroup w="sm">
    <div className="max-w-2xl space-y-4 text-xs pad:grid pad:max-w-none pad:grid-cols-2 pad:items-start pad:gap-x-8 pad:gap-y-4 pad:space-y-0">
      <section className="space-y-2">
        <h3 className="font-semibold text-text-secondary">급등 판정 기준</h3>

        <label className={CHOICE}>
          <Radio
            checked={draft.thresholdMode === 'auto'}
            onChange={() => patch({ thresholdMode: 'auto' })}
          />
          <span>
            시가총액별 자동 (
            {MARKET_CAP_TIERS.map((t) => `${t.label} ${t.threshold}%`).join(' / ')}) — 권장
          </span>
        </label>
        <br />
        <label className={CHOICE}>
          <Radio
            checked={draft.thresholdMode === 'manual'}
            onChange={() => patch({ thresholdMode: 'manual' })}
          />
          <span>수동 설정</span>
        </label>

        <Field label="가격 변동" hint="전일 종가 대비 하루 변동 · 이 값 이상">
          <NumberField
            kind="fill"
            step={0.5}
            min={0.5}
            max={50}
            disabled={draft.thresholdMode === 'auto'}
            unit="%"
            value={draft.priceThreshold}
            onChange={(e) => patch({ priceThreshold: Number(e.target.value) })} />
        </Field>
        <ShortNote
          className="text-caption text-text-muted"
          lead="대형주는 하루 3%도 드물고 소형주는 5%가 예사입니다."
          more="하나의 기준으로 재면 대형주는 급등이 아예 안 잡히고 소형주는 잡음이 쏟아집니다. 시가총액은 재무 자료에서 가져옵니다."
        >
          <p className="text-caption text-text-muted">
            대형주는 하루 3%도 드물고 소형주는 5%가 예사입니다. 하나의 기준으로 재면 대형주는 급등이
            아예 안 잡히고 소형주는 잡음이 쏟아집니다. 시가총액은 재무 자료에서 가져옵니다.
          </p>
        </ShortNote>
        <Field label="거래량" hint="20일 평균 대비 · 이 값 이상">
          <NumberField
            kind="fill"
            step={10}
            min={100}
            max={2000}
            unit="%"
            value={draft.volumeThreshold}
            onChange={(e) => patch({ volumeThreshold: Number(e.target.value) })} />
        </Field>
      </section>

      <section className="space-y-2">
        <h3 className="font-semibold text-text-secondary">주기성 판정</h3>
        <Field label="최소 급등 횟수" hint="분석 기간 안 급등일 수">
          <NumberField
            kind="fill"
            min={2}
            max={20}
            unit="회"
            value={draft.minSurgeCount}
            onChange={(e) => patch({ minSurgeCount: Number(e.target.value) })} />
        </Field>
        <Field label="분석 기간">
          <Select
            className="w-full"
            value={draft.analysisPeriod}
            onChange={(e) => patch({ analysisPeriod: e.target.value as AnalysisPeriod })}>
            {PERIODS.map((period) => (
              <option key={period.id} value={period.id}>
                {period.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="규칙성 기준" hint="이 값 이상이면 주기적">
          <NumberField
            kind="fill"
            min={0}
            max={100}
            step={5}
            unit="%"
            value={draft.regularityThreshold}
            onChange={(e) => patch({ regularityThreshold: Number(e.target.value) })} />
        </Field>
        <ShortNote
          className="text-caption text-text-muted"
          lead="규칙성 = 100 × (1 − 표준편차/평균)."
          more={'50% 는 "표준편차가 평균의 절반 이하" 와 같은 선입니다.'}
        >
          <p className="text-caption text-text-muted">
            규칙성 = 100 × (1 − 표준편차/평균). 50% 는 "표준편차가 평균의 절반 이하" 와 같은 선입니다.
          </p>
        </ShortNote>
      </section>

      <section className="space-y-1.5">
        <h3 className="font-semibold text-text-secondary">분석 대상</h3>
        <label className={CHOICE}>
          <Checkbox
            nudge={false}
            checked={draft.useRanking}
            onChange={(e) => patch({ useRanking: e.target.checked })}
          />
          <span>토스 랭킹 상위 (거래량 50 + 등락률 50)</span>
        </label>
        <br />
        <label className={CHOICE}>
          <Checkbox
            nudge={false}
            checked={draft.useWatchlist}
            onChange={(e) => patch({ useWatchlist: e.target.checked })}
          />
          <span>내 관심 목록 ({watchlistCount}개)</span>
        </label>
        <br />
        <label className={CHOICE}>
          <Checkbox
            nudge={false}
            checked={draft.usePreset}
            onChange={(e) => patch({ usePreset: e.target.checked })}
          />
          <span>S&P 500 대형주 50</span>
        </label>
        <ShortNote
          className="text-caption text-text-muted"
          lead="랭킹(최근 실제로 움직인 종목)이 기본입니다."
          more={
            <>
              대기업은 하루 3~5% 급등이 드물어 주기적 급등이 거의 잡히지 않습니다 (51종목을 돌려 3건). 진짜 급등은 중소형주에서
              나오므로, 최근 실제로 움직인 종목인 랭킹을 기본으로 둡니다.
              {rankingUpdatedAt && <> 랭킹 갱신: {formatDateTime(rankingUpdatedAt)} (8시간 캐시)</>}
            </>
          }
        >
          <p className="text-caption leading-relaxed text-text-muted">
            대기업은 하루 3~5% 급등이 드물어 주기적 급등이 거의 잡히지 않습니다 (51종목을 돌려 3건).
            진짜 급등은 중소형주에서 나오므로, <span className="text-text-secondary">최근 실제로
            움직인 종목</span>인 랭킹을 기본으로 둡니다.
            {rankingUpdatedAt && (
              <>
                {' '}랭킹 갱신: {formatDateTime(rankingUpdatedAt)} (8시간 캐시)
              </>
            )}
          </p>
        </ShortNote>
      </section>

      <section className="space-y-1">
        <h3 className="font-semibold text-text-secondary">데이터 소스</h3>
        <ShortNote
          className="text-caption text-text-muted"
          lead="과거 일봉은 하루 한 번 받아 둡니다 (24시간 보관)."
          more="증권사 시세는 한 번에 200봉씩만 받아 수십 종목 × 6개월을 받으려면 수백 번 오가야 합니다. 현재가·호가 등 실시간 데이터는 그대로 토스 시세입니다."
        >
          <p className="text-caption text-text-muted">
            과거 일봉은 하루 한 번 받아 두는 과거 시세 자료를 씁니다 (24시간 보관).
            증권사 시세는 한 번에 200봉씩만 받아 수십 종목 × 6개월을 받으려면
            수백 번 오가야 합니다. 현재가·호가 등 실시간 데이터는 그대로 토스 시세입니다.
          </p>
        </ShortNote>
      </section>

      <Button busy={saving} variant="primary" size="md"
        onClick={submit}
        disabled={saving}
        className="pad:col-span-2 pad:justify-self-start">
        {saving ? '저장 중…' : '설정 저장'}
      </Button>
    </div>
    </NumberUnitGroup>
    </LoadingOverlay>
  );
}

/** 이 화면의 폼 줄 — 공용 `FormRow`(이름 md · 값 md, 단위 열 sm) — 칸 오른쪽 끝 · 단위 · 설명 시작점이 한 줄 */
function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <FormRow label={label} hint={hint} labelW="md" valueW="md">
      {children}
    </FormRow>
  );
}
