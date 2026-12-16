import NumberField from '../ui/NumberField';
import Input from '../ui/Input';
import Button from '../ui/Button';
import Chip from '../ui/Chip';
import { TOUCH_WRAP_GAP } from '../ui/tokens';
import { useState } from 'react';
import LoadingOverlay from '../common/LoadingOverlay';
import { useLeaveGuard } from '../../hooks/useLeaveGuard';
import { CASH_MAX, type PaperAccount } from '../../types/paper';
import { formatPrice } from '../../utils/formatters';
import { useLayoutMode } from '../../hooks/useLayoutMode';

export interface CreateAccountInput {
  name: string;
  initialBalance: number;
}

interface Props {
  onCreate: (input: CreateAccountInput) => Promise<unknown>;
  /** 생성 성공 후 — 폼 닫기·목록 새로고침·토스트는 호출부가 맡는다 */
  onDone?: (account: PaperAccount | undefined) => void;
  onCancel?: () => void;
  /**
   * [만들기] 단추 모양 — 기본은 주 단추. 단추 줄에 이미 앞으로 가는 주 단추가 있는 창(자동매매 처음 켜기 — [다음] · [켜기])은
   * 보조로(테마 3-5 「주 단추 하나」 · v2.91.0). 하는 일 · 글은 같다.
   */
  submitVariant?: 'primary' | 'secondary';
}

const PRESETS = [1_000_000, 10_000_000, 100_000_000];

/**
 * 계좌 생성 폼 — **한 벌만 둔다.**
 *
 * 계좌는 상세 화면(`AccountManager`)과 모아보기 헤더 두 곳에서 만들 수 있는데,
 * 폼을 두 벌로 두면 프리셋·기본값·검증이 갈라져 **어느 화면에서 만들었느냐에 따라
 * 계좌가 달라진다.** 그래서 두 자리가 이 컴포넌트를 공유한다.
 */
export default function CreateAccountForm({ onCreate, onDone, onCancel, submitVariant = 'primary' }: Props) {
  const [name, setName] = useState('');
  const [balance, setBalance] = useState(10_000_000);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** 폰 · 패드 — 단추 줄은 다음 줄 오른쪽에 [취소] → [만들기](공통 3-2 · 테마 3-5 · 9-2 32 — v2.88.0). 1280 이상은 같은 줄 끝에 [취소] → [만들기](v2.90.0) */
  const touch = useLayoutMode() !== 'desk';

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      // 이름을 비워 두면 '새 전략' 이다 (기존 동작 그대로).
      const account = await onCreate({ name: name.trim() || '새 전략', initialBalance: balance });
      setName('');
      onDone?.(account as PaperAccount | undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  // 넣은 이름 · 금액이 있으면 다른 메뉴 · 뒤로 가기에서 묻는다(공통 3-3) · 만드는 동안 이 줄을 막는다(공통 7-2)
  useLeaveGuard(name !== '' || balance !== 10_000_000, { busy });
  return (
    <LoadingOverlay busy={busy} label="만드는 중…" className="w-full">
    <div className={`flex w-full flex-wrap items-center gap-2 rounded-md bg-bg-tertiary/50 px-3 py-2 ${TOUCH_WRAP_GAP}`}>
      <Input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="계좌 이름 (예: 스윙 테스트)"
        // 폰 · 패드는 이름 칸이 한 줄 전체 — 「초기 자금」 이 이름 칸 옆에 떠 금액 칸과 떨어져 보였다(캡처 검토 v2.88.0)
        className={touch ? 'w-full' : 'w-56'} />
      <span className="text-xs text-text-muted">초기 자금</span>
      {PRESETS.map((value) => (
        <Chip key={value} selected={balance === value} onClick={() => setBalance(value)}>
          {(value / 10_000).toLocaleString('ko-KR')}만
        </Chip>
      ))}
      {/* 금액 칸 — 입력하는 동안에도 천 단위 쉼표(thousands). 값은 쉼표 없는 숫자로 */}
      {/* 상한 1조(쉼표 포함 17자)가 다 보이는 폭 — 기본 금액 칸(128px)은 앞이 잘렸다 */}
      <NumberField
        kind="long"
        className="w-40"
        thousands
        decimals={0}
        // 입출금과 같은 상한(서버도 같은 값으로 막는다)
        max={CASH_MAX.KRW}
        maxText={`최대 ${formatPrice(CASH_MAX.KRW, 'KRW')}`}
        unit="원"
        aria-label="초기 자금"
        value={String(balance)}
        onValue={(raw) => setBalance(raw === '' ? 0 : Number(raw))} />
      {touch ? (
        // 입력 칸(44)과 단추(32)가 한 줄에 섞이지 않게 다음 줄 · 사이 12(누르는 칸 44 겹침 0)
        <div className="flex basis-full justify-end gap-3">
          {onCancel && (
            <Button variant="secondary" size="md" onClick={onCancel}>
              취소
            </Button>
          )}
          <Button variant={submitVariant} size="md" onClick={() => void submit()} disabled={busy}>
            만들기
          </Button>
        </div>
      ) : (
        <>
          {/* 손가락 화면 — [만들기] · [취소] 는 다음 줄(높이 44 인 입력 칸과 32 단추가 한 줄에 섞이지 않게) · 마우스 화면은 그리지 않음 */}
          <span aria-hidden className="hidden touch:block touch:basis-full" />
          {onCancel && (
            <Button variant="secondary" size="md"
              onClick={onCancel}>
              취소
            </Button>
          )}
          <Button variant={submitVariant} size="md"
            onClick={() => void submit()}
            disabled={busy}>
            만들기
          </Button>
        </>
      )}
      {error && <span data-tone="error" className="text-xs text-text-primary">{error}</span>}
    </div>
    </LoadingOverlay>
  );
}
