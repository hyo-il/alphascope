import { useCallback, useState } from 'react';

const PREFIX = 'alphascope.tab.';

/** 이 기기에 적어 둔 마지막 탭 — 없거나 지금 없는 탭이면 null */
export function readLastTab<T extends string>(key: string, ids: readonly T[]): T | null {
  try {
    const v = localStorage.getItem(PREFIX + key);
    return ids.includes(v as T) ? (v as T) : null;
  } catch {
    return null;
  }
}

export function writeLastTab(key: string, id: string): void {
  try {
    localStorage.setItem(PREFIX + key, id);
  } catch {
    // 기억하지 못해도 이번 화면에서는 동작한다
  }
}

/**
 * 마지막에 본 탭(공통 13절 「다시 열면 마지막에 본 탭」) — 패널 · 창 안 탭의 상태를 기기에 기억한다.
 * 주소가 있는 화면 탭(`PAGE_TABS`)은 이 훅 대신 `appStore.setPage` 가 같은 저장 함수로 기억한다.
 */
export function useLastTab<T extends string>(key: string, ids: readonly T[], first: T): [T, (id: T) => void] {
  const [tab, setTab] = useState<T>(() => readLastTab(key, ids) ?? first);
  const pick = useCallback(
    (id: T) => {
      setTab(id);
      writeLastTab(key, id);
    },
    [key],
  );
  return [tab, pick];
}
