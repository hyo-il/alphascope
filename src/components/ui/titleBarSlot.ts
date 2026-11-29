import { createContext, useContext } from 'react';

/**
 * 1280 이상 제목 줄(`layout/DeskTitleBar`)의 「주 단추」 자리 — 화면(`PageHeader primary`)이 자기 주 단추 하나를 여기로 보낸다(포털 · v2.89.0 테마 9-3 P3).
 * 제목 줄이 그려지기 전 · 폰 · 패드는 null(그때 `PageHeader` 는 지금 자리에 그린다).
 */
export const TitleBarSlotContext = createContext<HTMLElement | null>(null);

export function useTitleBarSlot(): HTMLElement | null {
  return useContext(TitleBarSlotContext);
}
