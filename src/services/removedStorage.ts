/**
 * 지운 기능이 이 기기에 남긴 저장값(localStorage)을 앱이 켜질 때 한 번 지운다 — 목록에 있는 키만(다른 키는 건드리지 않음).
 *
 * - v2.93.0: 자산 관리 화면(AssetNote 앱으로 옮김)의 기기 기억 7개 — 켬/끔 · 탭 이름만 담던 값.
 */
export const REMOVED_STORAGE_KEYS: readonly string[] = [
  'alphascope.asset.includePension',
  'alphascope.asset.tab',
  'alphascope.asset.statusView',
  'alphascope.asset.planClosed',
  'alphascope.asset.settingsMenu',
  'alphascope.asset.classOnlyUnassigned',
  'alphascope.asset.closedAccounts',
];

/** 목록의 키 가운데 있는 것만 지운다 — 지운 개수를 돌려준다(저장소를 못 쓰면 0) */
export function clearRemovedStorage(store: Pick<Storage, 'getItem' | 'removeItem'> | null = typeof localStorage === 'undefined' ? null : localStorage): number {
  if (!store) return 0;
  let n = 0;
  for (const key of REMOVED_STORAGE_KEYS) {
    try {
      if (store.getItem(key) === null) continue;
      store.removeItem(key);
      n += 1;
    } catch {
      /* 저장소를 못 쓰는 브라우저(사생활 모드 등) — 그대로 둔다 */
    }
  }
  return n;
}
