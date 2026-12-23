import { createContext, useContext, useEffect, useId, useRef, useState, type ComponentProps, type ReactNode, type TouchEvent as ReactTouchEvent } from 'react';
import { X } from 'lucide-react';
import IconButton from './IconButton';
import { SubmitTriedProvider, useFormScope } from './fieldReveal';
import { LoadingCover } from '../common/LoadingOverlay';
import Button from './Button';
import ScrollTopButton from './ScrollTopButton';
import { askDiscard } from '../../store/leaveGuard';
import { useLeaveGuard } from '../../hooks/useLeaveGuard';
import { useLayoutMode } from '../../hooks/useLayoutMode';
import { useBackClose } from '../../store/backClose';
import { DIALOG_SWIPE_CLOSE_PX, PHONE_DIALOG_MAX_H } from './tokens';

/**
 * 창(모달) 틀 하나 — 어두운 바탕 · 제목 줄 + 닫기 X · ESC 닫기 · 크기는 정해진 값만 · 테두리 없음(디자인 규칙 3).
 *
 * - 크기(v2.92.9 · 공통 9절 여섯 이름): `confirm` 400 · `small` 480 · `medium` 640 · `wide` 880 × 85vh · `large` 90vw × 90vh · `full` 화면 가득 — 아래 `SIZE`.
 *   고르는 법: 확인 · 삭제 = confirm · 입력 한두 칸 = small · 입력 여러 칸 · 짧은 목록 = medium · 설정 · 표 · 긴 목록 = wide · 미리보기 · 큰 표 = large ·
 *   한 화면처럼 쓰는 것 = full · 글이 잘리거나 줄이 자꾸 바뀌면 한 단계 큰 것(공통 6절). 높이가 정해진 크기(wide · large · full)와 넘치는 창은 본문만 스크롤된다.
 * - ⚠️ **겹침 순서(`z`)는 창마다 그대로 넘긴다** — 처음 켜기 85 · 설정 90 · 종목 추가 98 · 확인 창 100.
 * - ⚠️ **바깥 클릭으로 닫지 않는 창**이 있다(입력 중인 내용을 잃는 창) — `closeOnBackdrop={false}`.
 * - ESC 는 **맨 위 창 하나만** 닫는다(창 위에 창이 뜨면 둘 다 닫히지 않게 — 아래 스택).
 * - **초점 가두기**(맨 위 창만): Tab · Shift+Tab 은 창 안에서만 돈다(끝 다음 → 처음, 처음 이전 → 끝). 초점이 뒤 화면(`#root` 안 · 창 밖)으로
 *   나가면 창으로 되돌린다. 닫으면 창을 연 요소로 초점을 돌려준다(없어졌으면 그대로). 화면 읽기 프로그램은 `aria-modal` 로 뒤 화면을 읽지 않는다.
 *   창은 `#root` 안에 그려져 뒤 화면에 `inert` 를 걸면 창도 막히므로 이 방식으로 같은 효과를 낸다.
 *   `body` 로 따로 뜨는 것(`Popover` · `InfoTip` — 날짜 고르기 등)은 창 밖이어도 막지 않는다(그 안의 Tab 은 브라우저 그대로).
 * - **폼 묶음**(`fieldReveal`): 판 하나가 묶음 — 아래 버튼 줄의 `Button submit`([저장])을 누르면 그 뒤로 창 안의 틀린 칸이 빨갛게 보인다.
 * - **저장 중 막기**(`busy` · v2.72.2 · 공통 7-2): 창 안 저장 · 삭제처럼 기다리는 동안 다른 조작이 꼬이는 일이면 `busy` 를 준다 —
 *   창 전체(제목 줄 × 까지)를 막는 로딩(`common/LoadingOverlay`)이 덮고, 그동안 × · Esc · 바깥 누름으로 닫히지 않는다.
 * - **저장하지 않고 나갈 때 묻기**(`dirty` · v2.72.2 · 공통 3-3): 처음 값과 지금 값이 다르면 `dirty` 를 준다(되돌리면 false) —
 *   × · Esc · 아래 줄 [취소](`DialogCancel`) · 다른 메뉴 · 뒤로 가기에서 「저장하지 않고 닫을까요?」(`store/leaveGuard` 한 곳) ·
 *   바깥 누름은 닫지도 묻지도 않는다. 아래 줄 [취소] 는 `DialogCancel` 을 쓴다(창의 닫기 길 하나 — 직접 `onClose` 를 부르면 묻지 않는다).
 * - **화면 모양**(v2.74.0 · 테마 3-5 · 조건은 `hooks/useLayoutMode` 한 곳 — 1280 이상은 위 모양 그대로):
 *   - 폰 · 패드 덮개는 바깥 여백 0 — 창을 부른 화면의 쌓기 간격(`space-y`)이 덮개에도 붙어 아래에 뒤 화면이 8px 비치지 않게.
 *   - 폰 = **아래에서 올라오는 판** — 폭 화면 전체 · 위 모서리만 둥근 12 · 최대 높이 = 보이는 높이 − 64(키보드가 올라오면 키보드 위 자리로 — `services/visibleViewport.ts`) ·
 *     `size` 는 쓰지 않는다(정해진 높이도 없음 — 내용이 짧으면 판도 짧고, 넘치면 몸만 밀어 봄) · 위 가운데 손잡이 36 × 4 · 머리 52 ·
 *     아래 단추 줄은 판 아래에 붙고 아래 안전 여백만큼 띄움 · 단추 높이 44 · 아래에서 200ms 올라옴(움직임 줄이기면 바로 — `index.css` `.sheet-panel`).
 *     닫힘에 **손잡이 · 머리를 아래로 밀기**가 더해진다(몸에서 시작한 밀기는 몸 스크롤이라 닫지 않는다) — 다른 닫힘과 같은 길(`requestClose`)이라
 *     `busy` 면 판이 제자리로 돌아오고 · `dirty` 면 제자리로 돌아온 뒤 묻는다.
 *     폰 머리에는 **제목만 한 줄**(넘치면 말줄임 + 툴팁 — v2.83.0 · 테마 9-1 R8) · 옆 도움 글(`titleAside`)은 머리 아래 몸 맨 위 한 줄(13 · secondary).
 *   - 패드 = 가운데 창 · 1280 이상과 같은 크기 이름 · 폭 `min(크기, 화면 폭 − 48)` · 높이 `min(크기, 100dvh − 48)`(바깥 여백 p-6) · 넘치면 몸만 밀어 봄.
 *   - 폰 · 패드의 덮개 누름은 `click` 으로 판단한다(누르는 순간 닫으면 손을 뗄 때의 누름이 뒤 화면 단추로 샌다 — `ui/Sheet` 와 같음).
 *     누름이 판 안에서 시작해 덮개에서 끝난 것(글 고르기 등)은 덮개 누름이 아니다.
 */
export type DialogSize = 'confirm' | 'small' | 'medium' | 'wide' | 'large' | 'full';

/**
 * 패드 · 1280 이상 크기(v2.92.9 · 공통 9절 「팝업 크기」 · 테마 3-5) — 폭은 `index.css` `--size-popup-<이름>` 한 곳.
 * `100%` = 바깥 틀 안쪽(1280 이상 좌우 · 위아래 16 · 패드 24 — 패드는 폭 `min(…, 화면 − 48)` · 높이 `min(…, 100dvh − 48)`)이라 창이 좁으면 그만큼 줄어든다.
 * 높이: confirm 내용만큼 · 최대 70vh / small 내용만큼 / medium 내용만큼 · 최대 85vh / wide 85vh 고정 / large 90vh 고정 / full 화면 가득 — 넘치면 몸만 밀어 봄.
 */
const SIZE: Record<DialogSize, string> = {
  confirm: 'w-[min(var(--size-popup-confirm),100%)] max-h-[min(70vh,100%)]',
  small: 'w-[min(var(--size-popup-small),100%)] max-h-full',
  medium: 'w-[min(var(--size-popup-medium),100%)] max-h-[min(85vh,100%)]',
  wide: 'w-[min(var(--size-popup-wide),100%)] h-[min(85vh,100%)]',
  large: 'w-[min(var(--size-popup-large),100%)] h-[min(90vh,100%)]',
  full: 'w-[min(var(--size-popup-full),100%)] h-full',
};

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** 창의 닫기 길(× · Esc · [취소] 같은 함수) — `DialogCancel` 이 쓴다 */
const DialogCloseContext = createContext<() => void>(() => {});

/** 창 아래 줄 [취소] — 창의 닫기 길 그대로(바꾼 것이 있으면 묻는다 · 저장 중이면 닫히지 않는다) */
export function DialogCancel({ children = '취소', variant = 'ghost', ...rest }: Omit<ComponentProps<typeof Button>, 'onClick'>) {
  const close = useContext(DialogCloseContext);
  return (
    <Button variant={variant} onClick={close} {...rest}>
      {children}
    </Button>
  );
}

/** 열린 창 순서 — ESC 는 마지막(맨 위) 창만 */
const stack: string[] = [];
/** 열린 창의 판(panel) 순서 — 초점은 마지막(맨 위) 창에만 가둔다(ESC 를 쓰지 않는 창도 들어간다) */
const trapStack: HTMLElement[] = [];
const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
function focusablesIn(el: HTMLElement): HTMLElement[] {
  // 막는 로딩(`inert`) 아래 요소는 건너뛴다 — 막는 동안 Tab 이 덮인 곳에 닿지 않게
  return [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.getClientRects().length > 0 && !x.closest('[inert]'));
}
/** 뒤 화면(앱 루트 안)인가 — `body` 로 따로 뜨는 목록은 뒤 화면이 아니다 */
function inAppRoot(node: Node | null): boolean {
  const root = document.getElementById('root');
  return Boolean(root && node && root.contains(node));
}

/** 초점 가두기 — `Dialog` · `Sheet`(옆 판) 가 쓴다(같은 겹침 순서). 판(panel) ref 를 돌려준다 */
export function useFocusTrap() {
  const panelRef = useRef<HTMLDivElement>(null);
  /** 창을 연 요소 — 첫 그리기(자식의 autoFocus 보다 먼저)에서 잡는다 */
  const openerRef = useRef<Element | null | undefined>(undefined);
  if (openerRef.current === undefined) openerRef.current = typeof document === 'undefined' ? null : document.activeElement;

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    trapStack.push(panel);
    const isTop = () => trapStack[trapStack.length - 1] === panel;
    // 자식이 이미 초점을 가져갔으면(autoFocus) 그대로, 아니면 창 안 첫 요소(없으면 판)로
    if (!panel.contains(document.activeElement)) (focusablesIn(panel)[0] ?? panel).focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !isTop()) return;
      const active = document.activeElement;
      // 창 밖 · 앱 루트 밖(body 로 뜬 목록) — 그 안의 Tab 은 브라우저 그대로
      if (active && !panel.contains(active) && !inAppRoot(active)) return;
      const list = focusablesIn(panel);
      if (!list.length) {
        e.preventDefault();
        panel.focus();
        return;
      }
      const first = list[0];
      const last = list[list.length - 1];
      if (!active || !panel.contains(active)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && (active === first || active === panel)) {
        e.preventDefault();
        last.focus();
      }
    };
    // 초점이 뒤 화면으로 나가면(스크립트 · 화면 읽기 프로그램 이동 등) 창으로 되돌린다
    const onFocusIn = (e: FocusEvent) => {
      if (!isTop()) return;
      const target = e.target as Node | null;
      // 다른 창 안으로 가는 초점은 그대로 둔다 — 위에 새로 뜬 창의 autoFocus 는 그 창이 「맨 위」 로 등록되기(effect) 전에 일어난다
      const inOtherDialog = target instanceof Element && target.closest('[role="dialog"]') != null;
      if (target && !panel.contains(target) && inAppRoot(target) && !inOtherDialog) (focusablesIn(panel)[0] ?? panel).focus();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('focusin', onFocusIn);
      const i = trapStack.lastIndexOf(panel);
      if (i >= 0) trapStack.splice(i, 1);
      // 연 요소로 초점을 돌려준다 — 창이 정말 사라졌을 때만(개발 모드 StrictMode 는 effect 를 뗐다 다시 붙여, 그때 돌려주면 창 첫 요소로 초점이 튀었다),
      // 그 요소가 남아 있고, 아래 창이 있으면 그 창 안일 때만
      const opener = openerRef.current as HTMLElement | null;
      queueMicrotask(() => {
        if (panel.isConnected) return;
        const below = trapStack[trapStack.length - 1];
        if (opener && opener.isConnected && typeof opener.focus === 'function' && (!below || below.contains(opener))) opener.focus();
      });
    };
  }, []);
  return panelRef;
}

function isTopDialog(id: string): boolean {
  return stack[stack.length - 1] === id;
}

/** 창 틀 없이 ESC 만 맨 위 규칙을 따르게 할 때(확인 창 등) */
export function useDialogEsc(onEsc: (() => void) | null): void {
  const id = useId();
  const ref = useRef(onEsc);
  ref.current = onEsc;
  const active = onEsc != null;
  useEffect(() => {
    if (!active) return;
    stack.push(id);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !isTopDialog(id)) return;
      e.stopPropagation();
      ref.current?.();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      const i = stack.lastIndexOf(id);
      if (i >= 0) stack.splice(i, 1);
    };
  }, [id, active]);
}

export default function Dialog({
  title,
  titleAside,
  onClose,
  size = 'medium',
  z = 90,
  closeOnBackdrop = true,
  closeOnEsc = true,
  footer,
  children,
  bodyClassName = 'p-4',
  headerRight,
  busy = false,
  busyLabel = '저장 중…',
  onCancelBusy,
  dirty = false,
  dirtyNote,
}: {
  title: ReactNode;
  /** 제목 옆 짧은 회색 글자 */
  titleAside?: ReactNode;
  /** 없으면 닫기 X·ESC·바깥 클릭이 모두 없다 — 반드시 하나를 골라야 하는 창(관심 목록 맞추기) */
  onClose?: () => void;
  size?: DialogSize;
  /** 겹침 순서 — 창마다 지금 값 그대로 */
  z?: number;
  closeOnBackdrop?: boolean;
  closeOnEsc?: boolean;
  /** 아래 버튼 줄(오른쪽 정렬) */
  footer?: ReactNode;
  children: ReactNode;
  /** 본문 여백·배치 — 기본 p-4. 높이가 정해진 크기에서는 본문이 스크롤된다 */
  bodyClassName?: string;
  /** 제목 줄 오른쪽(닫기 X 앞)에 둘 것 */
  headerRight?: ReactNode;
  /** 저장 · 삭제 중 — 창 전체를 막고(0.3초 뒤 표시 · 10초 뒤 안내) 닫히지 않는다 */
  busy?: boolean;
  /** 막는 동안 0.3초 뒤 보이는 글 */
  busyLabel?: string;
  /** 멈출 수 있는 일이면 — 10초 뒤 [취소] 가 부른다 */
  onCancelBusy?: () => void;
  /** 바꾼 것이 있음(처음 값과 다름) — 닫는 길마다 묻고 바깥 누름은 무시 */
  dirty?: boolean;
  /** 묻는 확인 창 내용에 더할 한 줄(공통 3-3 — 앱마다 한 줄 더할 수 있음) */
  dirtyNote?: string;
}) {
  const titleId = useId();
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  /** 닫기 길(× · Esc · [취소])이 모두 부른다 — 막는 중이면 닫지 않고 · 바꾼 것이 있으면 묻는다 */
  const requestClose = () => {
    if (busyRef.current || !onClose) return;
    if (dirtyRef.current) return askDiscard(onClose, dirtyNote);
    onClose();
  };
  // 다른 메뉴 · 뒤로 가기도 같은 판단(창이 닫히는 길) — 버리면 창을 닫는다
  useLeaveGuard(dirty && onClose != null, { busy, discard: onClose, note: dirtyNote });
  useDialogEsc(closeOnEsc && onClose ? requestClose : null);
  // 「뒤로」 도 [닫기] 와 같은 길 — 닫을 수 없는 창(저장 중 · 꼭 골라야 함)이면 창이 그대로 있다
  useBackClose(requestClose);
  const panelRef = useFocusTrap();
  const form = useFormScope();
  const mode = useLayoutMode();

  // 폰 · 패드 — 덮개 누름은 click(누름이 덮개에서 시작했을 때만)
  const downOnBackdrop = useRef(false);
  // 폰 — 손잡이 · 머리를 아래로 밀기
  const [drag, setDrag] = useState<number | null>(null);
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  const dragProps = {
    onTouchStart: (e: ReactTouchEvent) => {
      const t = e.touches[0];
      dragStart.current = t ? { x: t.clientX, y: t.clientY } : null;
    },
    onTouchMove: (e: ReactTouchEvent) => {
      const s = dragStart.current;
      const t = e.touches[0];
      if (s && t) setDrag(Math.max(0, t.clientY - s.y));
    },
    onTouchEnd: (e: ReactTouchEvent) => {
      const s = dragStart.current;
      const t = e.changedTouches[0];
      dragStart.current = null;
      setDrag(null); // 제자리로(닫히면 판이 사라진다 · busy 면 제자리 · dirty 면 제자리에서 묻는다)
      if (!s || !t) return;
      const dy = t.clientY - s.y;
      if (dy >= DIALOG_SWIPE_CLOSE_PX && dy > Math.abs(t.clientX - s.x)) requestClose();
    },
    onTouchCancel: () => {
      dragStart.current = null;
      setDrag(null);
    },
  };

  if (mode === 'phone') {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        style={{ zIndex: z }}
        className="fixed inset-0 m-0! flex items-end justify-center bg-overlay pt-[var(--keyboard-top)] pb-[var(--keyboard-inset)]"
        onPointerDown={(e) => {
          downOnBackdrop.current = e.target === e.currentTarget;
        }}
        onClick={(e) => {
          const fromBackdrop = downOnBackdrop.current;
          downOnBackdrop.current = false;
          if (fromBackdrop && closeOnBackdrop && onClose && !dirty && e.target === e.currentTarget) requestClose();
        }}
      >
        <div
          ref={panelRef}
          tabIndex={-1}
          {...form.props}
          data-side="bottom"
          data-state="open"
          data-dialog-sheet
          style={{
            transform: drag ? `translateY(${drag}px)` : undefined,
            transition: drag != null || reducedMotion() ? 'none' : 'transform 200ms ease-out',
          }}
          className={`sheet-panel relative flex w-full flex-col overflow-hidden rounded-t-xl bg-bg-secondary shadow-2xl outline-none pl-[var(--safe-left)] pr-[var(--safe-right)] ${footer == null ? 'pb-[var(--safe-bottom)]' : ''} ${PHONE_DIALOG_MAX_H}`}
        >
          <SubmitTriedProvider value={form.tried}>
          <DialogCloseContext.Provider value={requestClose}>
          {/* [↑ 맨 위로] — 몸(스크롤 칸)이 한 화면보다 더 내려가면(v2.92.9 · 창마다 하나 · 폰 판 포함) · 판의 맨 앞 자식(absolute — 제목 줄 · 몸 · 단추 줄 차례는 그대로) */}
          <ScrollTopButton scope={panelRef} container={panelRef} />
          <div {...dragProps} data-dialog-handle className="flex shrink-0 touch-none justify-center pt-2" aria-hidden="true">
            <span className="h-1 w-9 rounded-xs bg-bg-elevated" />
          </div>
          <div {...dragProps} data-dialog-head className="flex h-[52px] shrink-0 touch-none items-center gap-2 border-b border-border/40 pl-4 pr-0.5">
            {/* [닫기] 그림의 오른쪽 끝 = 아래 단추 줄 오른쪽 끝 16(누르는 칸 44 안에서 그림은 14 안쪽) */}
            {/* 폰 머리 = 제목 한 줄(R8) — 옆 도움 글은 아래 몸 맨 위로 */}
            <h2 id={titleId} className="min-w-0 truncate text-sm font-semibold text-text-primary" data-tip-clip={typeof title === 'string' ? title : undefined}>
              {title}
            </h2>
            <div className="ml-auto flex shrink-0 items-center gap-2">
              {headerRight}
              {onClose && <IconButton icon={X} label="닫기" onClick={requestClose} />}
            </div>
          </div>
          {titleAside != null && (
            <div data-dialog-aside className="shrink-0 wrap-break-word px-4 pt-3 text-caption text-text-secondary keep-all">
              {titleAside}
            </div>
          )}
          {/* 규칙 · 계좌 이름처럼 끊을 자리가 없는 긴 낱말은 판 폭에서 끊는다(폰 가로 넘침 0) */}
          <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain wrap-break-word ${bodyClassName}`}>{children}</div>
          {footer != null && (
            <div data-dialog-foot className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border/40 px-4 pt-3 pb-[calc(12px+var(--safe-bottom))] [&_button]:h-11">
              {footer}
            </div>
          )}
          <LoadingCover busy={busy} label={busyLabel} onCancel={onCancelBusy} />
          </DialogCloseContext.Provider>
          </SubmitTriedProvider>
        </div>
      </div>
    );
  }

  const pad = mode === 'pad';
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      style={{ zIndex: z }}
      className={`fixed inset-0 flex items-center justify-center bg-overlay ${pad ? 'pad:m-0! p-6' : 'p-4'}`}
      onMouseDown={(e) => {
        // 바꾼 것이 있으면 바깥 누름은 닫지도 묻지도 않는다(공통 3-3)
        if (!pad && closeOnBackdrop && onClose && !dirty && e.target === e.currentTarget) requestClose();
      }}
      onPointerDown={pad ? (e) => (downOnBackdrop.current = e.target === e.currentTarget) : undefined}
      onClick={
        pad
          ? (e) => {
              const fromBackdrop = downOnBackdrop.current;
              downOnBackdrop.current = false;
              if (fromBackdrop && closeOnBackdrop && onClose && !dirty && e.target === e.currentTarget) requestClose();
            }
          : undefined
      }
    >
      <div ref={panelRef} tabIndex={-1} {...form.props} className={`relative flex flex-col overflow-hidden rounded-xl bg-bg-secondary shadow-2xl outline-none ${SIZE[size]}`}>
        <SubmitTriedProvider value={form.tried}>
        <DialogCloseContext.Provider value={requestClose}>
        <ScrollTopButton scope={panelRef} container={panelRef} />
        <div className="flex shrink-0 items-center gap-2 border-b border-border/40 px-4 py-3">
          <h2 id={titleId} className="min-w-0 text-sm font-semibold text-text-primary">
            {title}
          </h2>
          {titleAside != null && <span className="min-w-0 text-caption text-text-muted">{titleAside}</span>}
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {headerRight}
            {onClose && <IconButton icon={X} label="닫기" onClick={requestClose} />}
          </div>
        </div>
        <div className={`min-h-0 flex-1 overflow-y-auto ${bodyClassName}`}>{children}</div>
        {footer != null && (
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border/40 px-4 py-3">{footer}</div>
        )}
        {/* 저장 중 — 판의 마지막 자식으로 붙어 제목 줄 · 본문 · 아래 줄을 막는다(판의 자식 순서 · 배치는 그대로) */}
        <LoadingCover busy={busy} label={busyLabel} onCancel={onCancelBusy} />
        </DialogCloseContext.Provider>
        </SubmitTriedProvider>
      </div>
    </div>
  );
}
