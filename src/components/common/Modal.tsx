import { useEffect, useState } from 'react';
import Dialog from '../ui/Dialog';
import { useUiStore, type ModalRow } from '../../store/uiStore';
import Button from '../ui/Button';

const TONE: Record<NonNullable<ModalRow['tone']>, string> = {
  default: 'text-text-primary',
  bullish: 'text-bullish',
  bearish: 'text-bearish',
  muted: 'text-text-muted',
};

/**
 * 앱 공통 확인창 (브라우저 confirm 대체).
 * 앱 루트에 한 번만 두고, 내용은 `modal.confirm(...)` 으로 넣는다.
 */
export default function ModalHost() {
  const request = useUiStore((s) => s.modal);
  const close = useUiStore((s) => s.closeModal);
  const [busy, setBusy] = useState(false);

  // 새 확인창이 뜨면 이전 진행 상태를 물려받지 않는다.
  useEffect(() => setBusy(false), [request]);

  if (!request) return null;

  const cancel = () => {
    request.onCancel?.();
    close();
  };

  // 전역 confirm 과 이름이 겹치지 않게 accept 로 둔다.
  const accept = async () => {
    setBusy(true);
    try {
      await request.onConfirm?.();
    } finally {
      close();
    }
  };

  // 공용 창 틀 — 확인 창은 맨 위(z 100). ESC·바깥 클릭·닫기 X = 취소.
  // 확인 뒤 기다리는 동안(삭제 등)은 창을 막는다(`busy` — 공통 7-2) — 그동안 Esc · × · 바깥 누름으로 닫히지 않는다
  return (
    <Dialog
      title={request.title}
      onClose={cancel}
      busy={busy}
      busyLabel="처리 중…"
      size="confirm"
      z={100}
      bodyClassName="p-0"
      footer={
        <>
          {!request.alertOnly && (
            <Button variant="ghost" onClick={cancel} disabled={busy} autoFocus={request.focusCancel}>
              {request.cancelText ?? '취소'}
            </Button>
          )}
          {/* 확인 버튼 하나만 색을 준다 — 지우기 · 로그아웃 같은 위험은 빨강(`danger` — 앱에서 빨간 바탕 단추는 여기 하나), 그 밖은 파랑 (공용 Button) */}
          <Button busy={busy} variant={request.danger ? 'danger' : 'primary'} onClick={() => void accept()} disabled={busy} autoFocus={!request.focusCancel}>
            {busy ? '처리 중…' : (request.confirmText ?? '확인')}
          </Button>
        </>
      }
    >
        <div className="space-y-3 px-4 py-3">
          {request.message && (
            <p className="text-xs leading-relaxed whitespace-pre-line text-text-secondary">
              {request.message}
            </p>
          )}

          {Boolean(request.rows?.length) && (
            <dl className="space-y-1 rounded-md bg-bg-tertiary/50 px-3 py-2.5">
              {request.rows!.map((row) => (
                <div key={row.label} className="flex justify-between text-caption">
                  <dt className="text-text-muted">{row.label}</dt>
                  <dd className={`tabular-nums ${TONE[row.tone ?? 'default']}`} data-tone={row.tone === 'bearish' ? 'down' : undefined}>{row.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>

    </Dialog>
  );
}
