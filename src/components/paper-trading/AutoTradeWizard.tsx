import Button from '../ui/Button';
import Dialog, { DialogCancel } from '../ui/Dialog';
import { ICON_SM } from '../ui/icon';
import { Check } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AccountStrategy } from '../../types/autoTrading';
import type { AccountOverviewItem, StrategyOverviewItem } from '../../hooks/usePaperOverview';
import CreateAccountForm, { type CreateAccountInput } from './CreateAccountForm';
import RuleSelect from '../rules/RuleSelect';
import { useTradingRules } from '../../hooks/useTradingRules';
import { JUDGE_TIMING_TEXT, ruleBuyText, ruleSafetyText, ruleSellText } from '../../utils/ruleText';
import TargetSymbolsEditor from './TargetSymbolsEditor';
import AutoTradeSettings from './AutoTradeSettings';
import { toast } from '../../store/uiStore';
import Radio from '../ui/Radio';
import { TOUCH_LIST_ROW } from '../ui/tokens';
import { useLayoutMode } from '../../hooks/useLayoutMode';
import LoadError from '../ui/LoadError';

/** 4단계 고정 문구(지우지 않는다) — 1280 상자 둘 · 폰 · 패드 한 상자가 같은 글을 쓴다 */
const WIZARD_PAPER_NOTE = '모의투자입니다 — 실제 돈은 움직이지 않습니다.';
const WIZARD_PROFIT_NOTE = '어느 방법도 이 앱에서 돈을 번다고 확인된 적은 없습니다.';

/**
 * 자동매매 **처음 켜기** 4단계 안내 — 계좌 → **매매 규칙** → 종목 → 확인.
 *
 * ⚠️ 새 화면 부품을 만들지 않았다 — 계좌 생성 `CreateAccountForm`, 규칙 `RuleSelect`(설정 창 ①과 같다),
 * 종목 `TargetSymbolsEditor`, 숫자 `AutoTradeSettings` 를 그대로 쓴다(두 벌이면 갈라진다).
 * ⚠️ **새 기본값을 만들지 않는다** — 설정은 서버에서 그 계좌의 값(새 계좌면 `defaultStrategy()`)을 읽어 출발하고,
 * 확인 화면의 숫자도 **저장될 그 값**에서 읽는다(화면용 숫자를 따로 두지 않는다).
 * ⚠️ [켜기] 전에는 아무것도 저장하지 않는다(새 계좌를 만들었다면 계좌만 남는다 — 닫을 때 알린다).
 * [켜기] 는 설정 창·자동매매 바와 **같은 저장 경로·같은 가드**(종목 0개 · 규칙 없음이면 켜지 않는다)다.
 */

type Step = 1 | 2 | 3 | 4;
const STEP_LABEL: Record<Step, string> = { 1: '계좌', 2: '매매 규칙', 3: '종목', 4: '확인' };

async function json<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(body.error ?? `요청 실패 (${res.status})`);
  return body as T;
}

export default function AutoTradeWizard({
  accounts,
  strategies,
  onCreateAccount,
  onDone,
  onClose,
}: {
  accounts: AccountOverviewItem[];
  strategies: StrategyOverviewItem[];
  /** 계좌 생성 — 모아보기 헤더와 같은 `usePaperAccounts().create` */
  onCreateAccount: (input: CreateAccountInput) => Promise<unknown>;
  /** 켜기 성공 — 그 계좌 상세로 간다 */
  onDone: (accountId: number) => void;
  onClose: () => void;
}) {
  const [step, setStep] = useState<Step>(1);
  const [choice, setChoice] = useState<'new' | 'existing'>('new');
  /** 이 안내에서 새로 만든 계좌 — 닫을 때 "계좌는 남는다" 를 알리는 데 쓴다 */
  const [created, setCreated] = useState<{ id: number; name: string } | null>(null);
  const [existingId, setExistingId] = useState<number | null>(accounts[0]?.account.id ?? null);
  /** 이미 켜진 계좌를 골랐을 때 한 번 더 누른 것 */
  const [overrideOk, setOverrideOk] = useState(false);
  const [draft, setDraft] = useState<AccountStrategy | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const { rules } = useTradingRules();
  /** 폰 — 단계는 「1/4 · 계좌」 + 점(지금 · 지난 · 남은) · 제목 한 줄(넘치면 말줄임)은 폰 창(`ui/Dialog` 아래 판)이 맡는다 */
  const layout = useLayoutMode();
  const phone = layout === 'phone';
  const touch = layout !== 'desk';

  const accountId = choice === 'new' ? (created?.id ?? null) : existingId;
  const accountName =
    choice === 'new' ? created?.name : accounts.find((a) => a.account.id === existingId)?.account.name;
  const running = strategies.find((s) => s.strategy.accountId === accountId)?.strategy;
  const runningWarn = choice === 'existing' && running?.enabled ? running : null;

  // 계좌가 정해지면 그 계좌의 **저장된 설정**을 읽어 출발한다(새 계좌면 서버의 기본값)
  useEffect(() => {
    setDraft(null);
    setLoadError(null);
    setOverrideOk(false);
    if (!accountId) return;
    let alive = true;
    json<{ strategy: AccountStrategy }>(`/api/auto-trading/strategies/${accountId}`)
      .then((d) => alive && setDraft(d.strategy))
      .catch((e) => alive && setLoadError((e as Error).message));
    return () => {
      alive = false;
    };
  }, [accountId]);

  const patch = (change: Partial<AccountStrategy>) => setDraft((prev) => (prev ? { ...prev, ...change } : prev));
  const rule = draft?.ruleId != null ? (rules?.find((r) => r.id === draft.ruleId) ?? null) : null;
  const ruleName = (id: number | null | undefined) => (id != null ? rules?.find((r) => r.id === id)?.name : undefined);

  const canNext =
    step === 1
      ? Boolean(accountId && draft) && (!runningWarn || overrideOk)
      : step === 2
        ? Boolean(rule)
        : step === 3
          ? (draft?.symbols.length ?? 0) > 0
          : false;

  const turnOn = async () => {
    if (!draft || !accountId) return;
    // 자동매매 바·모아보기 카드와 같은 가드
    if (draft.symbols.length === 0) {
      toast.warning('대상 종목이 없습니다', '3단계에서 종목을 추가해 주세요');
      setStep(3);
      return;
    }
    if (!rule) {
      toast.warning('매매 규칙을 고르세요.', '2단계에서 고릅니다');
      setStep(2);
      return;
    }
    setBusy(true);
    try {
      await json(`/api/auto-trading/strategies/${accountId}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...draft, enabled: true }),
      });
      toast.success('자동매매를 켰습니다', accountName);
      onDone(accountId);
    } catch (e) {
      toast.error('켜지 못했습니다', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    // 바깥 클릭으로 닫지 않는다 — 바꾼 것이 있으면 닫는 길(× · Esc · [취소] · 다른 메뉴 · 뒤로 가기)마다 공용 확인 창(공통 3-3)
    <Dialog
      title="자동매매 처음 켜기"
      titleAside={
        phone ? (
          <span className="flex items-center gap-2 whitespace-nowrap" data-testid="wizard-steps">
            <span>
              {step}/4 · {STEP_LABEL[step]}
            </span>
            <span className="flex items-center gap-1" aria-hidden>
              {([1, 2, 3, 4] as Step[]).map((n) => (
                <span key={n} className={`size-1.5 rounded-full ${n === step ? 'bg-text-primary' : n < step ? 'bg-text-secondary' : 'bg-bg-elevated'}`} />
              ))}
            </span>
          </span>
        ) : (
        <span className="flex items-center gap-2">
          <span>
            {step}/4 · {STEP_LABEL[step]}
          </span>
          <ol className="flex items-center gap-1 text-caption">
            {([1, 2, 3, 4] as Step[]).map((n) => (
              <li
                key={n}
                className={`rounded px-1.5 py-0.5 ${
                  n === step ? 'bg-bg-elevated font-medium text-text-primary' : n < step ? 'text-text-secondary' : 'text-text-muted'
                }`}
              >
                {n < step ? <Check {...ICON_SM} className="inline-block align-[-2px]" /> : `${n}.`} {STEP_LABEL[n]}
              </li>
            ))}
          </ol>
        </span>
        )
      }
      onClose={onClose}
      size="wide"
      z={85}
      closeOnBackdrop={false}
      bodyClassName="flex flex-col"
      // 켜는 동안 막는다(공통 7-2) · 바꾼 것(1단계에서 고른 것 · 단계를 넘김 · 새 계좌를 만듦)이 있으면 닫을 때 묻는다(공통 3-3) —
      // 새 계좌를 만들었으면 「그 계좌는 남는다」 한 줄을 확인 창에 더한다
      busy={busy}
      dirty={created != null || step > 1 || choice !== 'new' || existingId !== (accounts[0]?.account.id ?? null)}
      dirtyNote={created ? `새 계좌 「${created.name}」 는 이미 만들어져 남아요` : undefined}
    >

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4 [scrollbar-gutter:stable]">
          {loadError && <LoadError>설정을 불러오지 못했습니다: {loadError}</LoadError>}

          {step === 1 && (
            <section className="space-y-3">
              <h3 className="text-xs font-semibold text-text-primary">어느 계좌로 돌릴까요?</h3>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['new', '새 모의 계좌 만들기', '지금 계좌와 나란히 비교하려면 새 계좌가 좋습니다'],
                    ['existing', '있는 계좌 고르기', '이미 만든 모의 계좌에서 돌립니다'],
                  ] as const
                ).map(([id, title, desc]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setChoice(id)}
                    aria-pressed={choice === id}
                    className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                      choice === id ? 'border-text-secondary/70 bg-bg-tertiary' : 'border-border/50 hover:border-text-muted'
                    }`}
                  >
                    <p className={`text-xs font-medium text-text-primary`}>{title}</p>
                    <p className="mt-0.5 text-caption text-text-muted">{desc}</p>
                  </button>
                ))}
              </div>

              {choice === 'new' &&
                (created ? (
                  <p className="rounded-lg bg-bullish/10 px-3 py-2 text-caption text-text-primary">
                    「{created.name}」 계좌를 만들었습니다. [다음] 으로 넘어가세요.
                  </p>
                ) : (
                  <CreateAccountForm
                    // 이 창의 주 단추는 단추 줄의 [다음] · [켜기] 하나(테마 3-5) — [만들기] 는 보조
                    submitVariant="secondary"
                    onCreate={onCreateAccount}
                    onDone={(account) => {
                      if (account) setCreated({ id: account.id, name: account.name });
                    }}
                  />
                ))}

              {choice === 'existing' && (
                <div className="space-y-2">
                  {accounts.length === 0 && <p className="text-caption text-text-muted">계좌가 없습니다 — 새 계좌를 만들어 주세요.</p>}
                  {accounts.map((a) => {
                    const st = strategies.find((s) => s.strategy.accountId === a.account.id)?.strategy;
                    return (
                      <label key={a.account.id} className={`flex w-fit items-center gap-2 text-xs text-text-secondary ${TOUCH_LIST_ROW}`}>
                        <Radio
                          name="wizard-account"
                          checked={existingId === a.account.id}
                          onChange={() => setExistingId(a.account.id)}
                        />
                        <span className="text-text-primary phone:min-w-0 phone:wrap-anywhere">{a.account.name}</span>
                        <span className="text-text-muted phone:min-w-0 phone:wrap-anywhere">
                          {st?.enabled ? `자동매매 켜짐 · 규칙 「${ruleName(st.ruleId) ?? '—'}」` : '자동매매 꺼짐'}
                        </span>
                      </label>
                    );
                  })}
                  {/* ⚠️ 돌고 있는 계좌를 실수로 바꾸지 않게 한 번 더 누르게 한다 */}
                  {runningWarn && (
                    <div className="space-y-1.5 rounded-lg bg-warning/10 px-3 py-2 text-caption text-warning">
                      <p>
                        이 계좌는 지금 규칙 <b>「{ruleName(runningWarn.ruleId) ?? '—'}」</b>로 돌고 있습니다. 바꾸면 다음 판단부터 새 설정을
                        씁니다.
                      </p>
                      {!overrideOk ? (
                        <Button variant="secondary" size="sm" onClick={() => setOverrideOk(true)}>
                          이 계좌로 계속
                        </Button>
                      ) : (
                        <p className="text-text-secondary">이 계좌로 계속합니다 — [켜기] 를 누르기 전까지는 바뀌지 않습니다.</p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {step === 2 && draft && (
            <section className="space-y-3">
              <h3 className="text-xs font-semibold text-text-primary">어떤 매매 규칙으로 판단할까요?</h3>
              <RuleSelect rules={rules} value={draft.ruleId} onChange={(ruleId) => patch({ ruleId })} warnNoStop />
              <p className="text-caption text-text-muted">
                매수·매도 조건과 손절·익절·트레일링은 규칙 안에 있습니다. 규칙은 「퀀트 &gt; 매매 규칙」 에서 만들고 고칩니다. {JUDGE_TIMING_TEXT}.
              </p>
            </section>
          )}

          {step === 3 && draft && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold text-text-primary">
                어떤 종목을 볼까요? <span className="font-normal text-text-muted">({draft.symbols.length}개)</span>
              </h3>
              <TargetSymbolsEditor
                symbols={draft.symbols}
                onChange={(symbols) => patch({ symbols })}
                maxPositions={draft.maxPositions}
              />
            </section>
          )}

          {step === 4 && draft && (
            <section className="space-y-3">
              <h3 className="text-xs font-semibold text-text-primary">이렇게 켭니다</h3>
              <ul className="space-y-1 rounded-lg bg-bg-tertiary/30 px-3 py-2 text-xs text-text-primary">
                <li>계좌: {accountName}</li>
                <li>
                  매매 규칙: 「{rule?.name ?? '—'}」 · 대상 {draft.symbols.length}종목
                </li>
                {rule && <li className="text-text-secondary">매수: {ruleBuyText(rule)}</li>}
                {rule && <li className="text-text-secondary">매도: {ruleSellText(rule)}</li>}
              </ul>
              {/* 숫자는 저장될 설정(draft — 서버가 준 값에서 출발)에서 그대로 읽는다 */}
              <p className="text-xs leading-relaxed text-text-secondary">
                한 종목에 계좌의 <b className="text-text-primary">{draft.positionSizePercent}%</b>까지만 매수합니다 · 동시에 최대{' '}
                <b className="text-text-primary">{draft.maxPositions}종목</b> · <b className="text-text-primary">{rule ? ruleSafetyText(rule) : '—'}</b> ·{' '}
                {draft.earningsBlackoutDays > 0 ? (
                  <>
                    실적 발표 <b className="text-text-primary">{draft.earningsBlackoutDays}거래일</b> 전부터는 새로 매수하지 않습니다 ·{' '}
                  </>
                ) : (
                  '실적 발표와 상관없이 매수합니다 · '
                )}
                {JUDGE_TIMING_TEXT}.
                {draft.dailyLossLimitPercent > 0 &&
                  ` 하루에 계좌가 ${draft.dailyLossLimitPercent}% 넘게 줄면 그날은 새로 매수하지 않습니다.`}
              </p>
              {/* ⚠️ 고정 문구 — 지우지 않는다. 폰 · 패드는 두 글을 한 상자에(줄만 나눔 · v2.88.0 · 테마 R6 — 주황 상자 둘이 쌓였다) · 1280 이상은 상자 둘 그대로 */}
              {touch ? (
                <div className="space-y-1 rounded-md bg-warning/10 px-3 py-1.5 text-caption text-warning">
                  <p>{WIZARD_PAPER_NOTE}</p>
                  <p>{WIZARD_PROFIT_NOTE}</p>
                </div>
              ) : (
                <>
                  <p className="rounded-md bg-warning/10 px-3 py-1.5 text-caption text-warning">{WIZARD_PAPER_NOTE}</p>
                  <p className="rounded-md bg-warning/10 px-3 py-1.5 text-caption text-warning">
                    {WIZARD_PROFIT_NOTE}
                  </p>
                </>
              )}
              <Button variant="secondary" size="sm"
                onClick={() => setDetailOpen(true)}>
                자세한 설정 열기
              </Button>
            </section>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2 border-t border-border px-4 py-3">
          <span className="min-w-0 text-caption text-text-muted">
            자동매매 설정은 [켜기] 를 눌러야 저장됩니다{created ? ' (새 계좌는 만들 때 바로 생겼습니다)' : ''}.
          </span>
          <DialogCancel variant="secondary" size="md" className="ml-auto" />
          {step > 1 && (
            <Button variant="secondary" size="md"
              onClick={() => setStep((s) => (s - 1) as Step)}>
              이전
            </Button>
          )}
          {step < 4 ? (
            <Button variant="primary" size="md"
              onClick={() => setStep((s) => (s + 1) as Step)}
              disabled={!canNext}>
              다음
            </Button>
          ) : (
            <Button busy={busy} variant="primary" size="md"
              onClick={() => void turnOn()}
              disabled={busy || !draft}>
              {busy ? '켜는 중…' : '켜기'}
            </Button>
          )}
        </div>

      {detailOpen && draft && (
        <AutoTradeSettings
          strategy={draft}
          onSave={async (next) => {
            const merged = { ...draft, ...next };
            setDraft(merged);
            return merged;
          }}
          onClose={() => setDetailOpen(false)}
          doneMessage="안내에 반영했습니다 — [켜기] 를 눌러야 저장됩니다"
          saveLabel="안내에 반영"
        />
      )}
    </Dialog>
  );
}
