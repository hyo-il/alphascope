import { useEffect, useLayoutEffect, useState } from 'react';
import { CircleCheck, Info, TriangleAlert, X } from 'lucide-react';
import { useUiStore, type ToastItem, type ToastType } from '../../store/uiStore';
import { ICON } from '../ui/icon';
import IconButton from '../ui/IconButton';
import AlertMark from '../ui/AlertMark';

/** 자동으로 사라지기까지의 시간 — 오류는 사라지지 않고 [×] 로 닫을 때까지 남는다(테마 10절 틀 5) */
const AUTO_DISMISS_MS = 3000;

/**
 * 앞 표시 — 모양이 다른 선 아이콘(색만으로 알리지 않음). **오류는 빨강 없이 「!」 동그라미**(테마 10절 · R2 — 빨강은 하락 · 매도 · 틀린 칸만).
 */
const STYLE: Record<Exclude<ToastType, 'error'>, { icon: typeof Info; color: string }> = {
  success: { icon: CircleCheck, color: 'text-bullish' },
  warning: { icon: TriangleAlert, color: 'text-warning' },
  info: { icon: Info, color: 'text-text-secondary' },
};

/**
 * 알림 한 줄(v2.94.0 · 테마 10절 틀 5) — 높이 44 · 모서리 10 · 최대 폭 358 · 떠 있는 바탕 · 글 14 · 그림자 `shadow-float` · 오른쪽 [×].
 * 오류도 같은 바탕(빨강 없음) + 앞 「!」 · 닫을 때까지 남음.
 */
function Toast({ item }: { item: ToastItem }) {
  const dismiss = useUiStore((s) => s.dismissToast);
  const error = item.type === 'error';

  useEffect(() => {
    if (error) return;
    const timer = setTimeout(() => dismiss(item.id), AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [item.id, dismiss, error]);

  const lead = error ? (
    <AlertMark />
  ) : (
    (() => {
      const { icon: Icon, color } = STYLE[item.type as Exclude<ToastType, 'error'>];
      return (
        <span className={`inline-flex shrink-0 ${color}`}>
          <Icon {...ICON} />
        </span>
      );
    })()
  );

  return (
    <div
      role={error ? 'alert' : 'status'}
      data-toast={item.type}
      className="pointer-events-auto flex min-h-11 w-full max-w-[358px] items-center gap-2.5 rounded-[10px] bg-bg-elevated pl-3 pr-1.5 shadow-float"
    >
      {lead}
      <div className="min-w-0 flex-1 py-2">
        <p className="text-xs text-text-primary phone:wrap-anywhere">{item.message}</p>
        {item.detail && <p className="mt-0.5 text-caption leading-relaxed text-text-secondary">{item.detail}</p>}
      </div>
      <IconButton icon={X} label="닫기" onClick={() => dismiss(item.id)} />
    </div>
  );
}

/** 한 번에 보이는 알림 수 — 넘치면 가장 새 것만 */
const TOAST_MAX_SHOWN = 5;

/**
 * 앱 공통 알림 (브라우저 alert 대체) — **아래 가운데**(테마 10절 틀 5: PC 아래 32 · 폰 아래 안전 여백 위 16)에 쌓이고 새 것이 맨 아래.
 * 확인 클릭이 필요 없는 소식은 3초 뒤 스스로 사라지고, 오류는 [×] 로 닫을 때까지 남는다. 창 아래 단추 줄이 있으면 그 위로 비켜 선다.
 */
/** 창 아래 단추 줄(`ui/Dialog` 의 `data-dialog-foot`)과 알림 사이 틈 */
const FOOT_GAP = 8;

/**
 * 열린 창의 아래 단추 줄 윗변에서 화면 아래까지(px) — 알림이 [취소] · [저장] 을 덮지 않게 그 위로 비켜 선다(오류 알림은 닫을 때까지 남아서 · v2.94.0).
 * 창이 없으면 0(기본 자리).
 */
function useDialogFootLift(active: boolean): number {
  const [lift, setLift] = useState(0);
  useLayoutEffect(() => {
    if (!active) return;
    const measure = () => {
      let top = Infinity;
      for (const f of document.querySelectorAll<HTMLElement>('[data-dialog-foot]')) {
        const r = f.getBoundingClientRect();
        if (r.height > 0 && r.bottom > window.innerHeight / 2) top = Math.min(top, r.top);
      }
      const next = top === Infinity ? 0 : Math.max(0, Math.round(window.innerHeight - top + FOOT_GAP));
      setLift((v) => (v === next ? v : next));
    };
    measure();
    const mo = new MutationObserver(measure);
    mo.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('resize', measure);
    // 폰 아래 판은 아래에서 올라온다 — 움직임이 끝난 자리로 다시 잰다(DOM 바뀜 없이 자리만 바뀜)
    document.addEventListener('transitionend', measure, true);
    document.addEventListener('animationend', measure, true);
    return () => {
      mo.disconnect();
      window.removeEventListener('resize', measure);
      document.removeEventListener('transitionend', measure, true);
      document.removeEventListener('animationend', measure, true);
    };
  }, [active]);
  return active ? lift : 0;
}

export default function ToastHost() {
  const toasts = useUiStore((s) => s.toasts);
  const lift = useDialogFootLift(toasts.length > 0);
  if (!toasts.length) return null;
  const shown = toasts.slice(-TOAST_MAX_SHOWN);

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-8 z-[110] flex flex-col items-center gap-2 px-4 phone:bottom-[calc(var(--keyboard-inset)+var(--safe-bottom)+16px)] phone:pl-[calc(16px+var(--safe-left))] phone:pr-[calc(16px+var(--safe-right))]"
      style={lift ? { bottom: lift } : undefined}
      data-toast-host
    >
      {shown.map((item) => (
        <Toast key={item.id} item={item} />
      ))}
    </div>
  );
}
