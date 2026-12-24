import { useCallback, useEffect, useState } from 'react';

/** 검색 칸(공통 13절) — 치다가 이만큼(0.3초) 멈추면 찾는다 */
export const SEARCH_WAIT_MS = 300;

/** 친 글이 `SEARCH_WAIT_MS` 멈춘 뒤의 글 — 지우면 바로 · Enter 는 둘째 값(`flush`)으로 바로 */
export function useSearchWait(text: string): [string, () => void] {
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    if (!text.trim()) {
      setSettled(text);
      return;
    }
    const t = setTimeout(() => setSettled(text), SEARCH_WAIT_MS);
    return () => clearTimeout(t);
  }, [text]);
  return [settled, useCallback(() => setSettled(text), [text])];
}
