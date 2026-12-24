import { useEffect, useState } from 'react';
import {
  getLastError,
  getSyncState,
  retrySave,
  subscribeSyncState,
  type SyncState,
} from '../../services/watchlistSync';
import { useLayoutMode } from '../../hooks/useLayoutMode';
import AlertMark from '../ui/AlertMark';

/**
 * 관심 목록의 **서버 저장 상태** — 화면 왼쪽 아래 구석에.
 *
 * ⚠️ 조용히 두지 않는다. 서버에 올라가지 않은 채로 다른 기기를 열면 목록이 어긋나는데,
 * 아무 표시가 없으면 그 사실을 모른다 — 실패를 조용히 버리면
 * **다른 기기에서 관심 목록이 비어 보인다**.
 * 저장이 끝난 평소에는 아무것도 그리지 않는다 — 늘 떠 있으면 배경이 된다.
 *
 * ⚠️ 왼쪽 여백(`left-[168px]`)은 **펼친 사이드 메뉴(156px)를 피하려는 것**이다.
 * `left-3` 에 두었더니 맨 아래 「설정」 메뉴를 덮었다. 폰 모양(왼쪽 메뉴 없음)은 `left-4` · 패드(접힌 메뉴 52)는 `left-[64px]`(v2.73.0).
 *
 * 1280 이상의 「저장 중…」 은 **저장이 `DESK_SAVING_DELAY_MS` 넘게 걸릴 때만** 보인다(v2.90.0) — 저장은 보통 그보다 빨리 끝나는데,
 * 잠깐 떴다 사라지는 알림이 본문 왼쪽 아래 글 위에 겹쳤다. 오래 걸리면(느린 서버) 그때는 보인다 · 실패 · 대기 알림은 그대로 바로.
 * 폰 · 패드는 그대로(바로 보임).
 */
const DESK_SAVING_DELAY_MS = 1000;
export default function SyncIndicator() {
  const [state, setState] = useState<SyncState>(getSyncState);
  const [busy, setBusy] = useState(false);
  const layout = useLayoutMode();
  const left = layout === 'desk' ? 'left-[168px]' : layout === 'pad' ? 'left-[64px]' : 'left-4';

  useEffect(() => subscribeSyncState(setState), []);
  /** 1280 이상 — 「저장 중」 이 이만큼 이어졌는가 */
  const [savingLong, setSavingLong] = useState(false);
  useEffect(() => {
    setSavingLong(false);
    if (state !== 'saving' || layout !== 'desk') return;
    const timer = setTimeout(() => setSavingLong(true), DESK_SAVING_DELAY_MS);
    return () => clearTimeout(timer);
  }, [state, layout]);

  if (state === 'idle') return null;

  if (state === 'saving') {
    if (layout === 'desk' && !savingLong) return null;
    return (
      <div
        role="status"
        className={`pointer-events-none fixed bottom-3 ${left} z-40 phone:mb-[var(--safe-bottom)] phone:ml-[var(--safe-left)] rounded-card bg-bg-secondary px-2 py-1 text-caption text-text-muted`}
      >
        관심 목록 저장 중…
      </div>
    );
  }

  const failed = state === 'failed';
  return (
    // 저장 실패 · 대기 — 테마 10절 틀 4 「연결 끊김」 과 같은 모양 값(바탕 bg-tertiary · 앞 「!」 · 글 14 · 빨강 · 주황 없음 — R2) · 자리는 그대로(왼쪽 아래)
    <div
      role="status"
      className={`fixed bottom-3 ${left} z-40 phone:mb-[var(--safe-bottom)] phone:ml-[var(--safe-left)] flex max-w-[320px] items-start gap-2 rounded-md bg-bg-tertiary px-2.5 py-1.5 text-xs leading-snug text-text-primary`}
    >
      <AlertMark className="mt-px" />
      <div className="min-w-0">
      <p>
        {failed ? '관심 목록 서버 저장 실패' : '관심 목록 서버 저장 대기'}
        {/* 서버가 준 문구를 그대로 보여 준다 — 짐작한 말로 바꾸면 원인을 못 찾는다 */}
        {failed && getLastError() && (
          <span className="block text-caption text-text-secondary">{getLastError()}</span>
        )}
      </p>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void retrySave().finally(() => setBusy(false));
        }}
        className="mt-1 rounded border border-current px-1.5 py-0.5 transition-opacity hover:opacity-70 disabled:opacity-blocked"
      >
        {busy ? '보내는 중…' : '다시 시도'}
      </button>
      </div>
    </div>
  );
}
