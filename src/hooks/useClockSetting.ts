import { create } from 'zustand';

/**
 * 한국 시간 시계가 지금 그려진 상자(화면 좌표 px) — 시계는 모든 크기에서 시황 띠 안(`market/MarketStrip` 의 `StripClock` · v2.89.0).
 * 시계가 알리고 토스트 묶음(`ToastHost`)이 읽어 겹치면 시계 줄 아래로 내린다 — 둘이 서로 부르지 않게 이 한 곳으로만 알린다. 그리기 전에는 null. 저장하지 않는다.
 * (서버의 옛 시계 자리 저장 `GET|PUT /api/settings/clock` 은 화면이 더 쓰지 않는다 — 서버 코드는 이번 차수에서 손대지 않음.)
 */
interface ClockState {
  box: ClockBox | null;
}

export interface ClockBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export const useClockStore = create<ClockState>(() => ({ box: null }));
