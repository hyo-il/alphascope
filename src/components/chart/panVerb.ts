/**
 * 차트를 옆으로 옮기는 손짓 이름 한 곳(v2.86.0 · 테마 9-1 R9) — 마우스 = 「끌면」 · 손가락 화면(`useTouchScreen`) = 「밀면」.
 * 「왼쪽으로 ○○ 과거 봉」 처럼 차트 옆 이동 안내 글이 쓴다(지금: 실시간 순위 미리보기 아래 안내 · 조작법 [ⓘ]).
 */
export const panVerb = (touchScreen: boolean) => (touchScreen ? '밀면' : '끌면');
