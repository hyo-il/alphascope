/**
 * 「!」 동그라미(v2.94.0 · 테마 10절 틀 4 · 틀 5) — 불러오기 실패 · 연결 끊김 띠 · 오류 알림 한 줄의 앞 표시 하나.
 * 지름 20 · 테두리 1.5 흐린 글 색(`text-secondary`) · 빨강을 쓰지 않는다(테마 R2 — 오류도 색만으로 알리지 않고 이 표시 + 글).
 */
export default function AlertMark({ className = '' }: { className?: string }) {
  return (
    <span
      aria-hidden
      data-alert-mark
      className={`inline-flex size-5 shrink-0 items-center justify-center rounded-full border-[1.5px] border-text-secondary text-caption font-semibold leading-none text-text-secondary ${className}`}
    >
      !
    </span>
  );
}
