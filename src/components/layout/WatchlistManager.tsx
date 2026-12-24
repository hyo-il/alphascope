import Input from '../ui/Input';
import { DANGER_BUTTON_COLOR, PHONE_CHIP_GAP, PHONE_CHIP_ROW_H, ROW_BUTTON_H } from '../ui/tokens';
import Button from '../ui/Button';
import Checkbox from '../ui/Checkbox';
import Chip from '../ui/Chip';
import ScrollRow from '../ui/ScrollRow';
import Dialog, { useDialogEsc } from '../ui/Dialog';
import { ICON_SM } from '../ui/icon';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import TrashIcon from '../common/TrashIcon';
import IconButton from '../ui/IconButton';
import { useDragReorder } from '../../hooks/useDragReorder';
import { useLayoutMode, useTouchScreen } from '../../hooks/useLayoutMode';
import SyncStatusLine from './SyncStatusLine';
import type { WatchFolder } from '../../types/watchlist';
import type { useWatchlist } from '../../hooks/useWatchlist';
import { DEFAULT_FOLDER_ID } from '../../types/watchlist';
import SymbolSearch from '../common/SymbolSearch';
import { modal } from '../../store/uiStore';
import { useQuotes } from '../../hooks/useQuotes';
import { useStockNames } from '../../hooks/useStockNames';
import { changeColor, formatPercent } from '../../utils/formatters';

/**
 * 관심 종목 편집 팝업 — 토스증권 스타일 2단 레이아웃.
 *
 * 좌: 그룹 목록 / 우: 선택한 그룹의 종목. 모든 폴더를 세로로 펼쳐 놓고
 * 행마다 [이름변경][삭제][▲][▼]와 폴더 드롭다운까지 붙이면 종목이 조금만 늘어도
 * 무엇이 어느 폴더인지 읽히지 않는다. 조작은 **선택 후 툴바**로 모은다 —
 * 행에는 이름과 티커만 남는다.
 *
 * **저장/취소를 두지 않았다.** 모든 변경은 즉시 localStorage 에 반영된다.
 *
 * **폰은 위에서 아래로 한 줄씩**(v2.95.1 · 사용자 결정 2026-12-23): 폴더 칩 줄 → 고른 폴더 줄(이름 바꾸기 · 삭제) → 도구 두 줄 → 찾기 칸 → 종목 줄 44 → 안내 · 동기화.
 * 하는 일은 같은 함수다 — 폴더 순서는 칩을 길게 눌러 옆으로, 종목을 폴더로 옮기기는 칩 위에 놓기. 낮은 화면은 종목 칸 네 줄을 남기고 창 몸을 민다.
 */

/** 정렬 방식. '수익률순' 은 시세가 필요해 그때만 폴링한다. */
type SortMode = 'manual' | 'name' | 'change';
const SORT_LABEL: Record<SortMode, string> = {
  manual: '직접 설정한 순',
  name: '이름순',
  change: '등락률순',
};
const SORT_ORDER: SortMode[] = ['manual', 'name', 'change'];

/**
 * 왼쪽 목록 맨 위는 **「폴더 없음」** — 저장 형식의 기본 폴더(`DEFAULT_FOLDER_ID`) 안의 종목만 보인다.
 * 사용자에게 그것은 폴더가 아니라 "폴더에 없음" 이라는 상태라 이름 바꾸기·삭제·순서 바꾸기가 없고, 모양도 그룹 행과 구분한다.
 * 종목을 여기에 놓으면 「폴더에서 빼기」 다. 저장 형식은 그대로다.
 */
const LOOSE = DEFAULT_FOLDER_ID;

export default function WatchlistManager({
  watch,
  onClose,
}: {
  watch: ReturnType<typeof useWatchlist>;
  onClose: () => void;
}) {
  const { folders } = watch;
  const phone = useLayoutMode() === 'phone';
  const touchScreen = useTouchScreen();

  const [selectedFolderId, setSelectedFolderId] = useState<string>(LOOSE);
  const isLoose = selectedFolderId === LOOSE;
  const folder = folders.find((f) => f.id === selectedFolderId) ?? null;
  const looseCount = folders.find((f) => f.id === LOOSE)?.symbols.length ?? 0;
  /** 화면에 그룹으로 보이는 폴더 — 기본 폴더(폴더 없음)는 그룹이 아니다 */
  const movable = folders.filter((f) => f.id !== DEFAULT_FOLDER_ID);

  const [checked, setChecked] = useState<string[]>([]);
  const [sort, setSort] = useState<SortMode>('manual');
  const [adding, setAdding] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [newFolder, setNewFolder] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  /*
    끌어서 순서 바꾸기 — 앱 공통 훅 한 곳(`useDragReorder` · 공통 6절 모양). 줄 전체를 잡는다(아이콘 없음 · 잡는 손).
    폴더: 놓은 칸이 새 순서(저장 함수 `reorderFolder` 그대로 — 놓은 칸에 있던 폴더 자리로).
  */
  const folderDrag = useDragReorder({
    ids: movable.map((f) => f.id),
    onMove: (id, to) => {
      const target = movable[to];
      if (target) watch.reorderFolder(id, target.id);
    },
  });
  const moveRef = useRef<HTMLDivElement>(null);

  // 폴더가 바뀌면 선택·열려 있던 조작을 정리한다 — 다른 그룹 종목이 선택된 채로 남으면
  // [삭제]가 화면에 없는 종목을 지운다.
  useEffect(() => {
    setChecked([]);
    setMoveOpen(false);
    setAdding(false);
  }, [selectedFolderId]);

  // ESC 로 닫는다 — 팝업의 기본 기대다. 검색·이름 입력이 열려 있으면 그것부터 닫는다.
  // 맨 위 창일 때만(공용 창 틀의 순서 규칙). 종목 추가·확인 창이 위에 떠 있으면 그 창이 먼저 닫힌다
  useDialogEsc(() => {
    if (adding) setAdding(false);
    else if (moveOpen) setMoveOpen(false);
    else if (newFolder !== null) setNewFolder(null);
    else if (renaming) setRenaming(null);
    else onClose();
  });

  // [군 이동] 드롭다운은 바깥을 누르면 닫는다.
  useEffect(() => {
    if (!moveOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!moveRef.current?.contains(e.target as Node)) setMoveOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [moveOpen]);

  const symbols = folder?.symbols ?? [];
  const names = useStockNames(symbols);
  // 수익률순일 때만 시세를 받는다 — 편집 화면이 열려 있는 내내 1초 폴링을 돌릴 이유가 없다.
  const quotes = useQuotes(sort === 'change' ? symbols : []);

  const sorted = useMemo(() => {
    if (sort === 'name') {
      return [...symbols].sort((a, b) =>
        (names(a) || a).localeCompare(names(b) || b, 'ko'),
      );
    }
    if (sort === 'change') {
      return [...symbols].sort(
        (a, b) => (quotes[b]?.changeRate ?? -Infinity) - (quotes[a]?.changeRate ?? -Infinity),
      );
    }
    return symbols;
    // names 는 캐시가 갱신될 때마다 새 값을 돌려주는 조회 함수다 (참조는 그대로).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbols, sort, quotes, names]);

  /*
    종목: 정렬이 이름순 · 수익률순이면 끌 수 없다 — 정렬된 화면의 위치를 저장 순서로 옮기면 엉뚱한 자리에 꽂힌다.
    왼쪽 폴더 줄(「폴더 없음」 포함 — `data-drop-target`) 위에 놓으면 그 폴더로 옮긴다(체크된 종목이 여럿이고 끄는 종목이 그 안이면 함께).
    「폴더 없음」 안의 순서도 바꿀 수 있다(저장 형식상 기본 폴더 — 패널 맨 위의 순서다).
  */
  const symbolDrag = useDragReorder({
    ids: sorted,
    enabled: sort === 'manual',
    onMove: (symbol, to) => {
      if (folder) watch.moveSymbol(symbol, folder.id, to);
    },
    onDropTarget: (symbol, target) => {
      const moving = checked.includes(symbol) ? checked : [symbol];
      moving.forEach((s) => watch.moveSymbol(s, target === LOOSE ? DEFAULT_FOLDER_ID : target));
      setChecked([]);
    },
  });
  const dropFolderId = symbolDrag.overTarget;

  const allChecked = symbols.length > 0 && checked.length === symbols.length;
  const toggleAll = () => setChecked(allChecked ? [] : [...symbols]);
  const toggleOne = (symbol: string) =>
    setChecked((prev) =>
      prev.includes(symbol) ? prev.filter((s) => s !== symbol) : [...prev, symbol],
    );

  const confirmDeleteSymbols = () =>
    modal.confirm({
      title: '관심 종목 삭제',
      message: `${checked.length}개 종목을 관심 목록에서 삭제합니다. 되돌릴 수 없습니다.`,
      confirmText: '삭제',
      danger: true,
      onConfirm: () => {
        checked.forEach((symbol) => watch.remove(symbol));
        setChecked([]);
      },
    });

  const confirmDeleteFolder = (id: string, name: string, count: number) =>
    modal.confirm({
      title: `'${name}' 폴더 삭제`,
      message:
        count > 0
          ? `안에 있는 ${count}개 종목은 폴더 밖으로 나옵니다. 종목이 삭제되지는 않습니다.`
          : '빈 폴더를 삭제합니다.',
      confirmText: '삭제',
      danger: true,
      onConfirm: () => {
        watch.deleteFolder(id);
        if (selectedFolderId === id) setSelectedFolderId(LOOSE);
      },
    });

  const moveChecked = (targetId: string) => {
    checked.forEach((symbol) => watch.moveSymbol(symbol, targetId));
    setChecked([]);
    setMoveOpen(false);
  };

  const nextSort = () => setSort((prev) => SORT_ORDER[(SORT_ORDER.indexOf(prev) + 1) % SORT_ORDER.length]);
  const startRename = (f: WatchFolder) => {
    setDraft(f.name);
    setRenaming(f.id);
  };
  const renameInput = (f: WatchFolder, className: string) => (
    <Input
      autoFocus
      aria-label="폴더 이름"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        watch.renameFolder(f.id, draft);
        setRenaming(null);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          watch.renameFolder(f.id, draft);
          setRenaming(null);
        }
      }}
      className={className} />
  );
  /** 이름 바꾸기(더블클릭과 같은 동작 — 더블클릭은 알려 주지 않으면 모른다) · 폴더 삭제. 「폴더 없음」 에는 없다 */
  // 휴지통은 흐리게 두지 않는다 — 흐린 주황은 「막힘」 으로 읽힌다
  const folderButtons = (f: WatchFolder, className = '') => (
    <>
      <IconButton icon={Pencil} label="이름 바꾸기" onClick={() => startRename(f)} className={className} />
      <IconButton
        danger
        icon={Trash2}
        label="폴더 삭제 (종목은 폴더 밖으로)"
        aria-label={`${f.name} 폴더 삭제`}
        onClick={() => confirmDeleteFolder(f.id, f.name, f.symbols.length)}
      />
    </>
  );
  /** 끌기만 있으면 키보드로 순서를 못 바꾼다 — Alt + ↑/↓ 를 함께 둔다 */
  const onFolderKey = (id: string) => (e: ReactKeyboardEvent) => {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    watch.moveFolder(id, e.key === 'ArrowUp' ? -1 : 1);
  };
  const newFolderForm = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        watch.createFolder(newFolder ?? '');
        setNewFolder(null);
      }}
    >
      <Input
        autoFocus
        value={newFolder ?? ''}
        onChange={(e) => setNewFolder(e.target.value)}
        onBlur={() => {
          watch.createFolder(newFolder ?? '');
          setNewFolder(null);
        }}
        placeholder="폴더 이름"
        className="w-full" />
    </form>
  );
  const chipDrop = (id: string) => `shrink-0 rounded ${dropFolderId === id ? 'bg-accent/15 ring-1 ring-accent' : ''}`;

  return (
    <Dialog title="관심 종목 편집" onClose={onClose} size="wide" z={50} closeOnEsc={false} bodyClassName="flex flex-col">

        <div className={`flex min-h-0 flex-1 ${phone ? 'flex-col' : ''}`}>
          {/* ── 폰: 폴더 칩 줄(옆으로 밀기) + 고른 폴더 줄 ── */}
          {phone && (
            <nav className="shrink-0 border-b border-border py-1">
              <ScrollRow testId="phone-folder-chips" className={PHONE_CHIP_ROW_H} innerClassName={`flex h-full items-center px-4 ${PHONE_CHIP_GAP}`}>
                <div data-drop-target={LOOSE} className={chipDrop(LOOSE)}>
                  <Chip size="lg" selected={isLoose} onClick={() => setSelectedFolderId(LOOSE)}>
                    폴더 없음 ({looseCount})
                  </Chip>
                </div>
                {movable.map((f) => (
                  // 종목을 끌어 칩 위에 놓으면 그 폴더로 · 칩을 길게 눌러 옆으로 끌면 폴더 순서
                  <div key={f.id} {...folderDrag.item(f.id)} data-drop-target={f.id} onKeyDown={onFolderKey(f.id)} onDoubleClick={() => startRename(f)} className={chipDrop(f.id)}>
                    <Chip size="lg" selected={f.id === folder?.id} onClick={() => setSelectedFolderId(f.id)}>
                      {f.name} ({f.symbols.length})
                    </Chip>
                  </div>
                ))}
                <Chip size="lg" selected={false} onClick={() => setNewFolder('')}>
                  + 폴더 추가
                </Chip>
              </ScrollRow>
              {/* 고른 폴더 — 높이가 늘 같아 폴더를 바꾸거나 이름을 적어도 아래가 움직이지 않는다 */}
              {/* 오른쪽 여백 2 — 휴지통 그림 끝이 아래 단추들 끝(16)과 같은 줄(누르는 칸 44 안에서 그림은 14 안쪽 · 창 머리 [닫기] 와 같음) */}
              <div className={`flex h-11 items-center pl-4 ${folder && !isLoose && newFolder === null && renaming !== folder.id ? 'pr-0.5' : 'pr-4'}`}>
                {newFolder !== null ? (
                  <div className="min-w-0 flex-1">{newFolderForm}</div>
                ) : folder && renaming === folder.id ? (
                  renameInput(folder, 'flex-1')
                ) : (
                  <>
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-text-primary" data-tip-clip={isLoose ? undefined : folder?.name}>
                      {isLoose ? '폴더 없음' : folder?.name}
                    </span>
                    {folder && !isLoose && folderButtons(folder)}
                  </>
                )}
              </div>
            </nav>
          )}
          {/* ── 좌: 그룹 목록 ───────────────────────────── */}
          {!phone && (
          <nav className="flex w-[30%] min-w-[160px] shrink-0 flex-col border-r border-border">
            <ul data-list data-indent="좁은 두 칸 — 줄 상자를 칸 끝까지" className="min-h-0 flex-1 space-y-1 overflow-y-auto p-1">
              {/*
                「폴더 없음」 — 이름변경·삭제·순서변경이 없다.
                그래서 아이콘(손잡이·▲▼·✕) 없이 굵은 글씨 + 아래 구분선으로 그룹 행과 구분한다.
                종목을 여기에 떨어뜨리면 **폴더에서 빼기**가 된다.
              */}
              <li className="border-b-2 border-border">
                <div
                  data-drop-target={LOOSE}
                  className={`border-l-2 transition-colors ${
                    isLoose ? 'border-transparent bg-bg-elevated' : 'border-transparent hover:bg-bg-tertiary/50'
                  } ${dropFolderId === LOOSE ? 'bg-accent/15 ring-1 ring-accent' : ''}`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedFolderId(LOOSE)}
                    className={`flex ${ROW_BUTTON_H.manager} w-full items-center gap-2 px-3 text-left`}
                  >
                    <span
                      className={`min-w-0 flex-1 truncate text-sm font-semibold ${
                        isLoose ? 'text-text-primary' : 'text-text-secondary'
                      }`}
                    >
                      폴더 없음
                    </span>
                    <span className="shrink-0 text-sm tabular-nums text-text-muted">
                      ({looseCount})
                    </span>
                    {/* 그룹 줄의 연필·휴지통 자리만큼 비운다 — 개수 「(N)」 이 그룹 줄과 같은 x 에 서도록 */}
                    <span aria-hidden className="w-11 shrink-0" />
                  </button>
                </div>
              </li>

              {movable.map((f) => {
                const active = f.id === folder?.id;

                return (
                  <li
                    key={f.id}
                    {...folderDrag.item(f.id)}
                    // 종목을 끌어 이 폴더 위에 놓으면 이 폴더로 옮긴다(종목 끌기의 받는 곳)
                    data-drop-target={f.id}
                    className={`border-b border-border/70 ${dropFolderId === f.id ? 'bg-accent/15 ring-1 ring-accent' : ''}`}
                  >
                    {renaming === f.id ? (
                      renameInput(f, 'm-2 w-[calc(100%-1rem)]')
                    ) : (
                      <div
                        /*
                          ⚠️ **행 전체를 잡아 끈다**(2026-09-23 요청 · 끌기 아이콘 없음 — 공통 6절). 짧은 클릭은
                          끌기로 보지 않으므로(4px 안) 그룹을 눌러 여는 동작은 그대로다. 마우스를 올리면 잡는 손.
                        */
                        tabIndex={0}
                        onKeyDown={onFolderKey(f.id)}
                        className={`group flex h-12 cursor-grab items-center gap-1.5 border-l-2 pl-3 pr-2 transition-colors active:cursor-grabbing ${
                          active
                            ? // 고른 그룹 = 밝은 바탕 + 흰 글자(파란 세로줄 없음 — 디자인 규칙 2)
                              'border-transparent bg-bg-elevated'
                            : 'border-transparent hover:bg-bg-tertiary/50'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedFolderId(f.id)}
                          onDoubleClick={() => startRename(f)}
                          className="flex min-w-0 flex-1 items-center gap-2 py-3 text-left"
                        >
                          <span
                            className={`min-w-0 flex-1 truncate text-sm ${
                              active ? 'text-text-primary' : 'text-text-secondary'
                            }`}
                          >
                            {f.name}
                          </span>
                          {/* 개수는 「폴더 없음 (N)」 과 같은 괄호 표기 */}
                          <span className="shrink-0 text-sm tabular-nums text-text-muted">
                            ({f.symbols.length})
                          </span>
                        </button>

                        {/* 연필 · 휴지통을 늘 옅게 보인다 */}
                        {folderButtons(f, 'opacity-50 hover:opacity-100 focus:opacity-100')}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>

            {/*
              ⚠️ '+ 그룹 추가' 는 목록 **아래**다. 맨 위에 두면 입력창처럼 보여 검색창으로
              읽히고, 바로 아래 그룹 행들과 구분되지 않았다. 목록(`flex-1`)이 남은 높이를
              가져가므로 그룹이 적어도 이 버튼은 컬럼 바닥에 붙는다.
            */}
            <div className="mt-auto shrink-0 border-t border-border p-3 phone:px-4 pad:px-4">
              {newFolder === null ? (
                <Button variant="secondary" size="md"
                  onClick={() => setNewFolder('')}
                  className="w-full">
                  + 폴더 추가
                </Button>
              ) : (
                newFolderForm
              )}
            </div>

          </nav>
          )}

          {/* ── 우: 선택한 그룹의 종목 ───────────────────── */}
          <section className={`flex min-w-0 flex-1 flex-col ${phone ? 'min-h-0' : ''}`}>
            <div className={`flex shrink-0 flex-wrap items-center border-b border-border px-4 py-2.5 ${phone ? 'gap-x-3 gap-y-3' : 'gap-1.5'}`}>
              {phone ? (
                <label className="inline-flex min-h-11 items-center gap-4 pr-2 text-xs text-text-secondary">
                  <Checkbox checked={allChecked} onChange={toggleAll} disabled={symbols.length === 0} />
                  전체
                </label>
              ) : (
                <label className="inline-flex w-fit items-center gap-1.5 text-xs text-text-secondary">
                  <input
                    type="checkbox"
                    checked={allChecked}
                    onChange={toggleAll}
                    disabled={symbols.length === 0}
                  />
                  전체
                </label>
              )}

              <div ref={moveRef} className="relative">
                {phone ? (
                  <Button onClick={() => setMoveOpen((v) => !v)} disabled={checked.length === 0}>
                    군 이동
                  </Button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setMoveOpen((v) => !v)}
                    disabled={checked.length === 0}
                    className={ACTION}
                  >
                    군 이동
                  </button>
                )}
                {moveOpen && (
                  <ul className="absolute left-0 top-full z-40 mt-1 max-h-56 w-40 overflow-y-auto rounded-lg bg-bg-elevated py-1 shadow-xl">
                    {/*
                      기본 폴더는 이름('미분류')이 아니라 **'폴더에서 빼기'** 라는 동작으로 적는다 —
                      사용자에게 그것은 옮겨 갈 폴더가 아니라 폴더를 벗어나는 일이다.
                    */}
                    {!isLoose && (<li>
                      <button
                        type="button"
                        onClick={() => moveChecked(DEFAULT_FOLDER_ID)}
                        className={`w-full px-3 py-1.5 text-left text-xs text-text-secondary transition-colors hover:bg-bg-tertiary hover:text-text-primary ${phone ? `${ROW_BUTTON_H.touchMin} truncate` : ''}`}
                      >
                        폴더에서 빼기
                      </button>
                    </li>)}
                    {movable
                      .filter((f) => f.id !== folder?.id)
                      .map((f) => (
                        <li key={f.id}>
                          <button
                            type="button"
                            onClick={() => moveChecked(f.id)}
                            className={`w-full px-3 py-1.5 text-left text-xs text-text-secondary transition-colors hover:bg-bg-tertiary hover:text-text-primary ${phone ? `${ROW_BUTTON_H.touchMin} truncate` : ''}`}
                          >
                            {f.name}
                          </button>
                        </li>
                      ))}
                  </ul>
                )}
              </div>

              {phone ? (
                <>
                  <Button variant="danger" icon={Trash2} onClick={confirmDeleteSymbols} disabled={checked.length === 0}>
                    삭제
                  </Button>
                  {/* 둘째 줄 — 늘 두 줄이라 정렬 이름 길이가 바뀌어도 단추가 줄을 옮기지 않는다 */}
                  <div className="flex w-full gap-3">
                    <Button icon={Plus} onClick={() => setAdding((v) => !v)} className="flex-1">
                      종목 추가
                    </Button>
                    <Button onClick={nextSort} data-tip="정렬 방식 전환" className="flex-1">
                      {SORT_LABEL[sort]}
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={confirmDeleteSymbols}
                    disabled={checked.length === 0}
                    data-tone="danger"
                    className={`${ACTION_SHAPE} ${DANGER_BUTTON_COLOR} inline-flex items-center gap-1 font-semibold`}
                  >
                    <TrashIcon className="h-3.5 w-3.5" />
                    삭제
                  </button>

                  {/* 앱 전체 [종목 추가] 와 같은 모양(Button sm + Plus) */}
                  <Button size="sm" icon={Plus} onClick={() => setAdding((v) => !v)} className="ml-auto">
                    종목 추가
                  </Button>

                  <button
                    type="button"
                    onClick={nextSort}
                    data-tip="정렬 방식 전환"
                    className={ACTION}
                  >
                    {SORT_LABEL[sort]}
                  </button>
                </>
              )}
            </div>

            {adding && (
              <div className={`shrink-0 border-b border-border px-4 ${phone ? 'py-3' : 'py-2'}`}>
                <div className="flex items-center gap-2">
                  {!phone && <Search {...ICON_SM} className="shrink-0 text-text-muted" />}
                  <div className="min-w-0 flex-1">
                    <SymbolSearch
                      symbol=""
                      onSubmit={(symbol) => {
                        // 「폴더 없음」 에서 추가하면 폴더 없이 추가한다.
                        watch.add(symbol, folder?.id ?? DEFAULT_FOLDER_ID);
                        watch.rememberFolder(folder?.id ?? DEFAULT_FOLDER_ID);
                      }}
                      placeholder={
                        folder && !isLoose ? `'${folder.name}' 에 추가 (구글, 애플, AAPL…)` : '폴더 없이 추가 (구글, 애플, AAPL…)'
                      }
                      submitLabel="종목 추가"
                      compact
                      clearOnSubmit
                      /*
                       * ⚠️ 이 입력창은 팝업 **위쪽**에 있다 — 아래로 펼쳐야 한다.
                       * `compact` 의 기본값은 '위로' 인데(관심 목록 패널의 맨 아래 입력창 기준),
                       * 여기서 위로 열면 팝업 헤더에 가리고 팝업의 `overflow-hidden` 에 잘려
                       * 첫 결과를 누를 수 없다. 비교 화면의 빈 칸 검색도 같은 이유로 false 다.
                       */
                      dropUp={false}
                      isAdded={(candidate) => watch.watchlist.includes(candidate)}
                      // 폰은 찾기 칸이 폭 전체 · 단추는 아래 줄
                      below={phone ? <Button onClick={() => setAdding(false)}>취소</Button> : undefined}
                    />
                  </div>
                  {!phone && (
                    <button type="button" onClick={() => setAdding(false)} className={ACTION}>
                      취소
                    </button>
                  )}
                </div>
              </div>
            )}

            <div
              data-list
              data-indent={phone ? undefined : '좁은 두 칸 — 줄 상자를 칸 끝까지'}
              className={`flex-1 space-y-1 overflow-y-auto ${phone ? 'min-h-48 px-1 py-2' : 'min-h-0 p-1'}`}
            >
              {symbols.length === 0 ? (
                <p className="px-4 py-8 text-center text-xs text-text-muted">
                  {isLoose
                    ? '폴더에 넣지 않은 종목이 없습니다. [종목 추가] 로 추가하거나, 폴더의 종목을 여기에 끌어 놓으면 폴더에서 빠집니다.'
                    : '이 폴더에 추가한 종목이 없습니다. [종목 추가] 로 시작해 보세요.'}
                </p>
              ) : (
                sorted.map((symbol, index) => {
                  const isChecked = checked.includes(symbol);
                  const rate = quotes[symbol]?.changeRate ?? null;

                  return (
                    <div
                      key={symbol}
                      {...symbolDrag.item(symbol)}
                      /*
                        ⚠️ **행 전체를 잡아 끈다**(2026-09-23 요청 · 끌기 아이콘 없음 — 공통 6절) — 짧은 클릭은 끌기로 보지 않으므로
                        체크 토글은 그대로 동작한다. 정렬이 이름순 · 수익률순이면 끌 수 없다(`symbolDrag` 위 주석).
                      */
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
                        if (sort !== 'manual' || !folder) return;
                        e.preventDefault();
                        const to = index + (e.key === 'ArrowUp' ? -1 : 1);
                        if (to < 0 || to >= symbols.length) return;
                        watch.moveSymbol(symbol, folder.id, to);
                      }}
                      className={`flex items-center transition-colors hover:bg-bg-tertiary ${phone ? 'h-11 gap-4 rounded-md px-3' : 'h-14 gap-3 border-b border-border/70 px-4'} ${
                        sort === 'manual' ? 'cursor-grab active:cursor-grabbing' : ''
                      } ${isChecked ? 'bg-bg-tertiary/60' : ''}`}
                    >
                      <Checkbox
                        checked={isChecked}
                        onChange={() => toggleOne(symbol)}
                        aria-label={`${symbol} 선택`}
                        className="shrink-0"
                      />

                      <button
                        type="button"
                        onClick={() => toggleOne(symbol)}
                        className={`flex min-w-0 flex-1 items-center gap-3 text-left ${phone ? 'self-stretch' : ''}`}
                      >
                        <span className="min-w-0 flex-1 truncate text-sm font-medium text-text-primary">
                          {names(symbol) || symbol}
                        </span>
                        {names(symbol) && (
                          <span className="shrink-0 text-xs tabular-nums text-text-secondary">
                            {symbol}
                          </span>
                        )}
                      </button>

                      {sort === 'change' && (
                        <span
                          className={`w-16 shrink-0 text-right text-xs tabular-nums ${changeColor(rate, 2, { none: 'text-text-muted' })}`}
                        >
                          {rate == null ? '—' : formatPercent(rate)}
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <p className="shrink-0 border-t border-border px-4 py-2 text-caption text-text-muted">
              변경은 바로 저장됩니다 · 끌어서 순서·폴더를 바꿉니다{touchScreen ? '' : ' (Alt + ↑↓ 로도 이동)'} ·
              폴더에 넣지 않은 종목은 목록 맨 위에 그대로 보입니다.
            </p>

            {/* 서버 동기화 상태 — 콘솔 없이 상태를 보고 다시 맞출 수 있게 한다 */}
            <SyncStatusLine />
          </section>
        </div>
    </Dialog>
  );
}

/** 큰 화면 도구 줄 단추 모양(색 빼고) — 보통 단추 `ACTION` 과 위험 단추 [삭제] 가 함께 쓴다 */
const ACTION_SHAPE = 'shrink-0 rounded px-2 py-1 text-xs transition-colors disabled:opacity-blocked';
const ACTION = `${ACTION_SHAPE} bg-bg-tertiary text-text-secondary hover:bg-bg-elevated hover:text-text-primary disabled:hover:bg-bg-tertiary disabled:hover:text-text-secondary`;
