import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import SymbolCollapse from './SymbolCollapse';
import { Check, ChevronDown, ChevronRight, Plus, Search } from 'lucide-react';
import StockName from './StockName';
import SymbolSearch from './SymbolSearch';
import { SkeletonList } from './SkeletonLoader';
import { Button, ListRemoveButton, RemoveAllButton, Tabs } from '../ui';
import Dialog, { DialogCancel } from '../ui/Dialog';
import { ICON_SM } from '../ui/icon';
import { CONTROL_H, LIST_ROW, TOUCH_FIELD_H, TOUCH_FIELD_TEXT, TOUCH_LIST_ROW, TOUCH_SIDE_GAP } from '../ui/tokens';
import { useBacktestUniverse } from '../../hooks/useBacktest';
import { useWatchlist } from '../../hooks/useWatchlist';
import { useStockNames } from '../../hooks/useStockNames';
import { DEFAULT_FOLDER_ID } from '../../types/watchlist';
import { isChoseongOnly, toChoseong, toJamo } from '../../utils/hangul';
import { stockNameOf } from '../../utils/stockNames';

/**
 * 여러 종목 추가 — 앱에 하나. 자동매매 대상 종목 · 백테스트 · 목표 수익 가능성 · AI 지정 종목이 같은 부품을 쓴다.
 * (한 종목만 고르는 검색은 `SymbolSearch`, 기업 비교는 칸에 놓는 방식이라 예외 — docs/rules/design.md 「공통 동작 규칙」)
 *
 * 화면에 놓이는 부분: 목록 **위** 도구 줄 [종목 추가] · (N/최대) · [모두 삭제] + 고른 종목 칩(× = 목록에서 삭제, 2줄 넘으면 「+N개 더 보기」).
 * 이름은 용어집 「목록에 종목 넣기 = 종목 추가」. 창 안의 탭 「목록에서 고르기」 는 창 안에서 고르는 동작이라 그대로 둔다.
 * [종목 추가] 창: 왼쪽 = 목록 안 검색 · 「종목 추가」 · 관심 목록 전부 선택 · 묶음(관심 목록(폴더 밖 종목 → 폴더별) → 분야 7개 → 직접 추가한 종목),
 * 오른쪽 = 고른 종목. 창을 열 때 지금 목록을 복사한 **「고르는 중」 목록**만 바꾸고, **[추가] 를 눌러야 `onChange` 를 한 번** 부른다
 * (누를 때마다 반영하면 빠르게 누를 때 화면마다 저장이 겹쳐 종목이 빠졌다 — 매수 판단). [취소] · ESC · × 는 고른 것을 버리고 닫는다(확인 창 없음),
 * 바깥(배경)을 눌러도 닫히지 않는다. 바뀐 것이 없으면 [추가] 를 잠그고, 옆에 「N종목 추가 · M종목 빼기」 를 보인다.
 *
 * 최대 개수는 화면마다 그대로 —
 * - `max`(목표 수익 가능성 5 · 지정 종목 10): 넘게 고를 수 없다(체크 꺼짐) + 창 안 한 줄 `maxReason`.
 * - `softLimit`(백테스트, 방법 2개 이상 20): 막지 않고 넘으면 빨간 글자 — 실행 버튼이 꺼지는 것은 화면 쪽 규칙.
 * 저장 흐름도 화면마다 그대로다 — 이 부품은 `selected` 를 받고 [추가] 때 `onChange(next)` 로 한 번 돌려줄 뿐이다(한도는 그 목록에 한 번에 적용).
 * 「직접 추가한 종목」(`added`)도 고르는 중에는 창 안에만 두고 [추가] 때 함께 넘긴다.
 */
export interface SymbolPickerProps {
  selected: string[];
  onChange: (next: string[]) => void;
  /** 넘게 고를 수 없는 최대 개수 */
  max?: number | null;
  /** `max` 에 닿았을 때의 이유(지금 화면에 있던 문구 그대로) */
  maxReason?: string;
  /** 막지 않는 한도 — 넘으면 빨간 글자(`softLimitText`) */
  softLimit?: number | null;
  softLimitText?: (n: number, limit: number) => string;
  /** 「직접 추가한 종목」 을 화면이 따로 기억할 때(백테스트 초안). 없으면 이 창이 고른 종목에서 묶음 밖 종목을 모은다 */
  added?: string[];
  onAddedChange?: (next: string[]) => void;
  /** 도구 줄 왼쪽 제목(없으면 그리지 않는다) */
  title?: ReactNode;
  /** 0개일 때 칩 자리에 보일 문장 */
  emptyText?: ReactNode;
  /** 창 제목 */
  dialogTitle?: string;
  /**
   * 접힌 한 줄 요약으로 열기 (`common/SymbolCollapse`, 사용자 결정: 종목을 넣어 시험하는 곳 모두 — 자동매매 설정 · 백테스트 ① · 지정 종목).
   * 종목이 1개 이상이면 접힌 채, 0개면 펼친 채. 매수 판단의 결과 표는 접지 않는다.
   */
  collapsible?: boolean;
  /**
   * 고르는 창의 목록 출처(v2.62.2 · 선택 — 자산 관리 위성 종목). 주면 창 왼쪽은 **이 목록 하나**(+ 목록 안 찾기)만 보인다 —
   * 관심 목록 · 분야 · 새 종목 검색 · 직접 추가한 종목은 없다. 줄 오른쪽 작은 글자는 `note`. 주지 않으면 지금 그대로(관심 목록 · 분야 · 검색).
   */
  source?: PickerSource;
}

/** 정해 준 고르기 목록 — 이름은 이 값을 그대로 쓴다(카탈로그에서 찾지 않는다) */
export interface PickerSource {
  rows: { symbol: string; name: string; note?: string }[];
  /** 목록 묶음 이름(창 왼쪽 머리) */
  title: string;
  /** 고를 것이 없을 때 */
  emptyText: string;
  /** 목록 밖 종목(이미 고른 것)의 이름 — 오른쪽 「고른 종목」 에 이름을 보인다 */
  nameOf?: (symbol: string) => string | null;
}

/** 정해 준 목록 한 줄 — 이름(말줄임) · 코드 · 작은 안내. 이름은 줄 폭에 맞춰 「…」 로 줄고 코드 · 안내는 자르지 않는다 */
function SourceRow({ symbol, name, note, on, onToggle }: { symbol: string; name: string; note?: string | null; on: boolean; onToggle: (s: string) => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onToggle(symbol)}
        aria-pressed={on}
        className={`flex ${LIST_ROW} w-full min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors ${on ? 'bg-bg-elevated text-text-primary' : 'hover:bg-bg-tertiary'}`}
      >
        <span className={`flex h-4 w-4 shrink-0 items-center justify-center ${on ? 'text-text-primary' : 'text-transparent'}`}>
          <Check {...ICON_SM} aria-hidden />
        </span>
        <span className="min-w-0 flex-1 truncate text-xs font-medium" data-tip-clip={name}>
          {name}
        </span>
        <span className="shrink-0 text-caption text-text-secondary">{symbol}</span>
        {note && <span className="shrink-0 whitespace-nowrap text-caption text-text-muted">{note}</span>}
      </button>
    </li>
  );
}

interface Row {
  symbol: string;
  name: string | null;
  sector: string | null;
}

function matches(row: Row, q: string): boolean {
  if (!q) return true;
  const name = row.name ?? stockNameOf(row.symbol) ?? '';
  const lower = q.toLowerCase();
  if (row.symbol.toLowerCase().includes(lower) || name.toLowerCase().includes(lower)) return true;
  if (isChoseongOnly(q)) return toChoseong(name).includes(q.replace(/\s/g, ''));
  return toJamo(name).includes(toJamo(q));
}

const uniq = (list: string[]) => [...new Set(list.map((s) => s.toUpperCase()))];

function RowButton({
  row,
  on,
  disabled,
  showSector,
  onToggle,
  onRemove,
}: {
  row: Row;
  on: boolean;
  disabled: boolean;
  showSector: boolean;
  onToggle: (s: string) => void;
  onRemove?: (s: string) => void;
}) {
  return (
    <li className={`flex items-center gap-1 ${TOUCH_SIDE_GAP}`}>
      <button
        type="button"
        onClick={() => onToggle(row.symbol)}
        aria-pressed={on}
        disabled={disabled}
        className={`flex ${LIST_ROW} min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors disabled:opacity-40 ${
          on ? 'bg-bg-elevated text-text-primary' : 'hover:bg-bg-tertiary'
        }`}
      >
        <span className={`flex h-4 w-4 shrink-0 items-center justify-center ${on ? 'text-text-primary' : 'text-transparent'}`}>
          <Check {...ICON_SM} aria-hidden />
        </span>
        <span className="min-w-0 flex-1 truncate">
          <StockName symbol={row.symbol} name={row.name} size="sm" />
        </span>
        {showSector && <span className="shrink-0 text-caption text-text-muted">{row.sector ?? '분야 미확인'}</span>}
      </button>
      {onRemove && <ListRemoveButton onClick={() => onRemove(row.symbol)} name={row.symbol} label="직접 추가한 종목에서 삭제" keeps="선택도 함께 해제" />}
    </li>
  );
}

function GroupHead({
  id,
  title,
  count,
  open,
  setOpen,
  all,
  onAll,
  onRemoveAll,
  indent = false,
}: {
  id: string;
  title: string;
  count: number;
  open: boolean;
  setOpen: (v: boolean) => void;
  all: boolean;
  onAll?: (add: boolean) => void;
  onRemoveAll?: () => void;
  indent?: boolean;
}) {
  return (
    <div className={`flex items-center gap-2 py-1 ${indent ? 'pl-4 pr-1' : 'px-1'}`}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls={`sp-group-${id}`}
        className={`flex min-w-0 flex-1 items-center gap-1 text-left text-xs font-medium text-text-secondary hover:text-text-primary ${TOUCH_LIST_ROW}`}
      >
        {open ? <ChevronDown {...ICON_SM} /> : <ChevronRight {...ICON_SM} />}
        <span className="truncate">{title}</span>
        <span className="shrink-0 text-text-muted">{count}</span>
      </button>
      {onRemoveAll && count > 0 && <RemoveAllButton onClick={onRemoveAll} />}
      {onAll && count > 0 && (
        <Button size="sm" variant="ghost" onClick={() => onAll(!all)}>
          {all ? '선택 해제' : '전부 선택'}
        </Button>
      )}
    </div>
  );
}

type PickerDialogProps = SymbolPickerProps & {
  added: string[];
  onAddedChange: (next: string[]) => void;
  onClose: () => void;
  /**
   * 바깥 화면이 바쁜 동안(매수 판단 [실행] 중) — 창은 열어 두고 고르는 중 목록도 그대로, **[추가] 만 잠근다**(저장이 실행과 겹치지 않게).
   * 끝나면 다시 눌린다. [취소] 는 그대로. 넘기지 않는 화면은 지금과 같다.
   */
  disabled?: boolean;
};

/** [종목 추가] 창 — `source` 를 주면 정해 준 목록 창, 아니면 지금 그대로(관심 목록 · 분야 · 검색) */
export function PickerDialog(props: PickerDialogProps) {
  return props.source ? <SourcePickerDialog {...props} source={props.source} /> : <CatalogPickerDialog {...props} />;
}

/** 바뀔 내용 한 줄 — 두 창이 같은 문구를 쓴다 */
const changeText = (adding: number, dropping: number, addedOnly: boolean) =>
  [adding ? `${adding}종목 추가` : '', dropping ? `${dropping}종목 빼기` : '', addedOnly && !adding && !dropping ? '직접 추가한 종목 바뀜' : ''].filter(Boolean).join(' · ');

/**
 * 정해 준 목록에서 고르는 창(`source` — v2.62.2) — 모양 · 흐름은 기본 창과 같다(왼쪽 목록 + 목록 안 찾기 · 오른쪽 고른 종목 · [추가] 때 `onChange` 한 번 ·
 * [취소] · ESC 는 버림 · 바깥을 눌러도 닫히지 않음). 관심 목록 · 분야 · 새 종목 검색 · 직접 추가한 종목은 없다.
 */
function SourcePickerDialog({ selected, onChange, dialogTitle, onClose, disabled = false, source }: PickerDialogProps & { source: PickerSource }) {
  const [draft, setDraft] = useState<string[]>(() => uniq(selected));
  const [query, setQuery] = useState('');
  const sel = useMemo(() => new Set(draft), [draft]);
  const before = useMemo(() => new Set(uniq(selected)), [selected]);
  const adding = draft.filter((s) => !before.has(s)).length;
  const dropping = [...before].filter((s) => !sel.has(s)).length;
  const changed = adding > 0 || dropping > 0;
  const info = useMemo(() => new Map(source.rows.map((r) => [r.symbol.toUpperCase(), r])), [source.rows]);
  const nameOf = (s: string) => info.get(s)?.name ?? source.nameOf?.(s) ?? s;
  const q = query.trim();
  const rows: Row[] = source.rows.map((r) => ({ symbol: r.symbol.toUpperCase(), name: r.name, sector: r.note ?? null })).filter((r) => matches(r, q));
  const toggle = (s: string) => setDraft((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));
  const commit = () => {
    if (!changed || disabled) return;
    onChange(draft);
    onClose();
  };
  return (
    <Dialog
      title={dialogTitle ?? '종목 추가'}
      titleAside="고른 뒤 [추가] 를 누르면 한 번에 반영됩니다"
      onClose={onClose}
      closeOnBackdrop={false}
      size="wide"
      z={98}
      // 폰은 위 목록 · 아래 고른 종목(v2.88.0 · 점검 127 — 목록 창 `CatalogPickerDialog` 와 같은 모양)
      bodyClassName="flex phone:flex-col"
      dirty={changed}
      footer={
        <>
          <span className="mr-auto text-caption text-text-muted tabular-nums" aria-live="polite">
            {changed ? changeText(adding, dropping, false) : '바뀐 것이 없습니다'}
          </span>
          <DialogCancel variant="secondary" />
          <Button variant="primary" onClick={commit} disabled={!changed || disabled}>
            추가
          </Button>
        </>
      }
    >
      <div className="flex min-w-0 flex-1 flex-col gap-2 border-r border-border/40 p-3 phone:min-h-0 phone:border-b phone:border-r-0" data-picker-source>
        <label className={`flex items-center gap-2 rounded-md bg-bg-tertiary px-2 ${CONTROL_H.md} ${TOUCH_FIELD_H}`}>
          <Search {...ICON_SM} className="shrink-0 text-text-muted" aria-hidden />
          {/* design-lint-ignore: 아이콘과 한 상자인 검색칸 — 바깥 상자가 입력칸 모양(높이·바탕)을 맡는다 */}
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="목록 안에서 찾기 (이름·코드·초성)"
            aria-label="목록 안에서 찾기"
            className={`h-full min-w-0 flex-1 bg-transparent text-xs outline-none ${TOUCH_FIELD_TEXT}`}
          />
        </label>
        {/* 음수 여백(design:lint 허용 목록): 스크롤 상자를 좌우 4px 밖으로 — 안쪽 여백 px-1 과 짝(포커스 테두리 · 줄 바탕이 잘리지 않게) */}
        <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1 [scrollbar-gutter:stable]">
          <p className="px-1 py-1 text-xs font-medium text-text-secondary">
            {source.title} <span className="text-text-muted">{rows.length}</span>
          </p>
          <ul data-list className="space-y-1">
            {rows.map((r) => (
              <SourceRow key={r.symbol} symbol={r.symbol} name={r.name ?? r.symbol} note={r.sector} on={sel.has(r.symbol)} onToggle={toggle} />
            ))}
          </ul>
          {rows.length === 0 && <p className="px-2 py-1.5 text-caption text-text-muted keep-all">{q ? '맞는 종목이 없습니다.' : source.emptyText}</p>}
        </div>
      </div>
      <div className="flex w-[300px] shrink-0 flex-col gap-2 p-3 phone:max-h-[40%] phone:w-full">
        <div className="flex items-center gap-2">
          <p className="text-xs font-semibold text-text-primary">고른 종목 {draft.length}개</p>
          {draft.length > 0 && <RemoveAllButton onClick={() => setDraft([])} className="ml-auto" />}
        </div>
        {/* 음수 여백(design:lint 허용 목록): 스크롤 상자를 좌우 4px 밖으로 — 안쪽 여백 px-1 과 짝(포커스 테두리 · 줄 바탕이 잘리지 않게) */}
        <ul data-list className="-mx-1 min-h-0 flex-1 space-y-1 overflow-y-auto px-1 [scrollbar-gutter:stable]">
          {draft.map((s) => (
            <li key={s} className={`flex ${LIST_ROW} items-center gap-2 rounded-md px-2 py-1 hover:bg-bg-tertiary/60`}>
              <span className="min-w-0 flex-1 truncate text-xs font-medium" data-tip-clip={nameOf(s)}>
                {nameOf(s)}
              </span>
              <span className="shrink-0 text-caption text-text-secondary">{s}</span>
              <ListRemoveButton onClick={() => setDraft((cur) => cur.filter((x) => x !== s))} name={nameOf(s)} label="고른 종목에서 삭제" />
            </li>
          ))}
          {draft.length === 0 && <li className="px-2 py-1.5 text-caption text-text-muted">왼쪽에서 종목을 누르면 여기에 보입니다.</li>}
        </ul>
      </div>
    </Dialog>
  );
}

function CatalogPickerDialog({
  selected,
  onChange,
  max,
  maxReason,
  softLimit,
  softLimitText,
  added,
  onAddedChange,
  dialogTitle,
  onClose,
  disabled = false,
}: PickerDialogProps) {
  const uni = useBacktestUniverse();
  const { folders } = useWatchlist();
  /** 고르는 중 — 열 때 지금 목록을 복사한다. [추가] 때만 밖으로 나간다 */
  const [draft, setDraft] = useState<string[]>(() => uniq(selected));
  const [draftAdded, setDraftAdded] = useState<string[]>(() => added);
  const [query, setQuery] = useState('');
  const [leftTab, setLeftTab] = useState<'list' | 'search'>('list');
  const [openMap, setOpenMap] = useState<Record<string, boolean>>({ watch: true, added: true });
  const sel = useMemo(() => new Set(draft), [draft]);
  const q = query.trim();
  const full = max != null && draft.length >= max;
  const soft = softLimit != null && draft.length > softLimit;
  // 바뀔 내용 — 처음 목록과 비교(순서만 바뀐 것은 바뀐 것으로 보지 않는다)
  const before = useMemo(() => new Set(uniq(selected)), [selected]);
  const adding = draft.filter((s) => !before.has(s)).length;
  const dropping = [...before].filter((s) => !sel.has(s)).length;
  // 「직접 추가한 종목」 만 지운 것도 바뀐 것이다(그 목록을 화면이 기억하는 곳 — 백테스트 초안)
  const addedChanged = draftAdded.length !== added.length || draftAdded.some((s) => !added.includes(s));
  const changed = adding > 0 || dropping > 0 || addedChanged;
  const commit = () => {
    if (!changed || disabled) return;
    onAddedChange(draftAdded);
    onChange(draft);
    onClose();
  };

  const sectorOf = useMemo(() => {
    const m = new Map<string, string>();
    for (const g of uni.data?.sectors ?? []) for (const s of g.symbols) m.set(s.symbol, g.sector);
    for (const w of uni.data?.watchlist ?? []) if (w.sector && !m.has(w.symbol)) m.set(w.symbol, w.sector);
    return m;
  }, [uni.data]);

  const toRow = (s: string): Row => ({ symbol: s, name: null, sector: sectorOf.get(s) ?? null });
  const bare = (folders.find((f) => f.id === DEFAULT_FOLDER_ID)?.symbols ?? []).map(toRow).filter((r) => matches(r, q));
  const folderGroups = folders
    .filter((f) => f.id !== DEFAULT_FOLDER_ID)
    .map((f) => ({ id: `folder-${f.id}`, title: f.name, rows: f.symbols.map(toRow).filter((r) => matches(r, q)) }));
  const sectorGroups = (uni.data?.sectors ?? []).map((g) => ({
    id: `sector-${g.sector}`,
    title: g.sector,
    rows: g.symbols.map((s) => ({ ...s, sector: g.sector })).filter((r) => matches(r, q)),
  }));
  const addedRows = draftAdded.map(toRow).filter((r) => matches(r, q));
  const watchAll = folders.flatMap((f) => f.symbols);
  const watchCount = bare.length + folderGroups.reduce((n, g) => n + g.rows.length, 0);
  useStockNames(watchAll);

  /** 고르기 — 최대 개수가 있으면 남은 자리만큼만(순서대로) */
  const add = (list: string[]) => {
    // 함수형 갱신 — 빠르게 여러 번 눌러도 앞의 고름이 사라지지 않는다
    setDraft((cur) => {
      const has = new Set(cur);
      const fresh = uniq(list).filter((s) => !has.has(s));
      const room = max != null ? Math.max(0, max - cur.length) : fresh.length;
      return fresh.length && room ? [...cur, ...fresh.slice(0, room)] : cur;
    });
  };
  const remove = (list: string[]) => {
    const drop = new Set(uniq(list));
    setDraft((cur) => cur.filter((s) => !drop.has(s)));
  };
  const toggle = (s: string) => (sel.has(s) ? remove([s]) : add([s]));
  const all = (rows: Row[]) => rows.length > 0 && rows.every((r) => sel.has(r.symbol));
  const isOpen = (id: string, rows: Row[]) => (q ? rows.length > 0 : (openMap[id] ?? false));
  const setOpen = (id: string) => (v: boolean) => setOpenMap((m) => ({ ...m, [id]: v }));
  const rowDisabled = (s: string) => full && !sel.has(s);

  const loadingSectors = uni.loading && !uni.data;

  return (
    <Dialog
      title={dialogTitle ?? '종목 추가'}
      titleAside="고른 뒤 [추가] 를 누르면 한 번에 반영됩니다"
      onClose={onClose}
      closeOnBackdrop={false}
      size="wide"
      z={98}
      bodyClassName="flex phone:flex-col"
      dirty={changed}
      footer={
        <>
          <span className="mr-auto text-caption text-text-muted tabular-nums" aria-live="polite">
            {disabled ? '실행이 끝나면 추가할 수 있습니다 · ' : ''}
            {changed ? changeText(adding, dropping, true) : '바뀐 것이 없습니다'}
          </span>
          <DialogCancel variant="secondary" />
          <Button variant="primary" onClick={commit} disabled={!changed || disabled}>
            추가
          </Button>
        </>
      }
    >
      {/* 왼쪽 — 맨 위 탭 둘: [목록에서 고르기] 목록 안 찾기 + 묶음 목록 / [새 종목 검색] 목록 밖 종목 추가 */}
      <div className="flex min-w-0 flex-1 flex-col gap-2 border-r border-border/40 p-3 phone:min-h-0 phone:border-b phone:border-r-0">
        <Tabs
          label="종목 고르는 방법"
          size="sm"
          value={leftTab}
          onChange={setLeftTab}
          items={[
            { id: 'list', label: '목록에서 고르기' },
            { id: 'search', label: '새 종목 검색' },
          ]}
        />
        {leftTab === 'search' && (
          <div className="space-y-2">
            <SymbolSearch
              symbol=""
              compact
              dropUp={false}
              clearOnSubmit
              placeholder="목록에 없는 종목 검색 (이름·티커)"
              submitLabel="종목 추가"
              isAdded={(s) => sel.has(s.toUpperCase())}
              onSubmit={(s) => {
                const sym = s.toUpperCase();
                setDraftAdded((cur) => (cur.includes(sym) ? cur : [...cur, sym]));
                add([sym]);
              }}
            />
            <p className="text-caption text-text-muted">추가한 종목은 「직접 추가한 종목」 에 들어가며 바로 선택됩니다.</p>
          </div>
        )}
        {leftTab === 'list' && (
          <>
        <label className={`flex items-center gap-2 rounded-md bg-bg-tertiary px-2 ${CONTROL_H.md} ${TOUCH_FIELD_H} phone:shrink-0`}>
          <Search {...ICON_SM} className="shrink-0 text-text-muted" aria-hidden />
          {/* design-lint-ignore: 아이콘과 한 상자인 검색칸 — 바깥 상자가 입력칸 모양(높이·바탕)을 맡는다 */}
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="목록 안에서 찾기 (이름·티커·초성)"
            aria-label="목록 안에서 찾기"
            className={`h-full min-w-0 flex-1 bg-transparent text-xs outline-none ${TOUCH_FIELD_TEXT}`}
          />
        </label>
        <Button size="sm" onClick={() => add(watchAll)} disabled={!watchAll.length || full || watchAll.every((s) => sel.has(s))} className="self-start">
          관심 목록 전부 선택
        </Button>
          </>
        )}
        {full && maxReason && <p className="text-caption text-warning">최대 {max}개입니다 — {maxReason}</p>}
        {/* 음수 여백(design:lint 허용 목록): 스크롤 상자를 좌우 4px 밖으로 — 안쪽 여백 px-1 과 짝(포커스 테두리 · 줄 바탕이 잘리지 않게) */}
        <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1 [scrollbar-gutter:stable]">
          {leftTab === 'list' && (
          <>
          {/* 관심 목록 — 폴더 밖 종목은 머리 바로 아래(패널과 같은 규칙), 그다음 폴더별 */}
          <section>
            <GroupHead id="watch" title="관심 목록" count={watchCount} open={isOpen('watch', [...bare, ...folderGroups.flatMap((g) => g.rows)])} setOpen={setOpen('watch')} all={false} />
            {isOpen('watch', [...bare, ...folderGroups.flatMap((g) => g.rows)]) && (
              <div id="sp-group-watch">
                <ul data-list className="space-y-1">
                  {bare.map((r) => (
                    <RowButton key={r.symbol} row={r} on={sel.has(r.symbol)} disabled={rowDisabled(r.symbol)} showSector onToggle={toggle} />
                  ))}
                </ul>
                {folderGroups.map((g) => (
                  <section key={g.id}>
                    <GroupHead
                      id={g.id}
                      title={g.title}
                      count={g.rows.length}
                      open={isOpen(g.id, g.rows) || (!q && openMap[g.id] === undefined)}
                      setOpen={setOpen(g.id)}
                      all={all(g.rows)}
                      onAll={(on) => (on ? add(g.rows.map((r) => r.symbol)) : remove(g.rows.map((r) => r.symbol)))}
                      indent
                    />
                    {(isOpen(g.id, g.rows) || (!q && openMap[g.id] === undefined)) && (
                      <ul id={`sp-group-${g.id}`} data-list className="space-y-1 pl-3">
                        {g.rows.map((r) => (
                          <RowButton key={r.symbol} row={r} on={sel.has(r.symbol)} disabled={rowDisabled(r.symbol)} showSector onToggle={toggle} />
                        ))}
                        {g.rows.length === 0 && <li className="px-2 py-1.5 text-caption text-text-muted">{q ? '맞는 종목이 없습니다.' : '빈 폴더입니다.'}</li>}
                      </ul>
                    )}
                  </section>
                ))}
                {watchCount === 0 && <p className="px-2 py-1.5 text-caption text-text-muted">{q ? '맞는 종목이 없습니다.' : '관심 목록이 비어 있습니다.'}</p>}
              </div>
            )}
          </section>

          {/* 분야 7개 — 미국 시가총액 상위 100 */}
          {loadingSectors ? (
            <div className="px-1 py-2">
              <p className="pb-1 text-caption text-text-muted">분야 목록을 불러오는 중…</p>
              <SkeletonList count={4} />
            </div>
          ) : uni.error && !uni.data ? (
            <div data-tone="error" className="space-y-2 p-2 text-caption text-danger">
              <p>분야 목록을 불러오지 못했습니다: {uni.error}</p>
              <Button size="sm" onClick={uni.reload}>
                다시 시도
              </Button>
            </div>
          ) : (
            sectorGroups.map((g) => (
              <section key={g.id}>
                <GroupHead
                  id={g.id}
                  title={g.title}
                  count={g.rows.length}
                  open={isOpen(g.id, g.rows)}
                  setOpen={setOpen(g.id)}
                  all={all(g.rows)}
                  onAll={(on) => (on ? add(g.rows.map((r) => r.symbol)) : remove(g.rows.map((r) => r.symbol)))}
                />
                {isOpen(g.id, g.rows) && (
                  <ul id={`sp-group-${g.id}`} data-list className="space-y-1">
                    {g.rows.map((r) => (
                      <RowButton key={r.symbol} row={r} on={sel.has(r.symbol)} disabled={rowDisabled(r.symbol)} showSector={false} onToggle={toggle} />
                    ))}
                  </ul>
                )}
              </section>
            ))
          )}

          </>
          )}
          {/* 직접 추가한 종목 — 두 탭 모두에 보인다(새 종목 검색으로 추가한 것이 바로 여기 들어간다) */}
          <section>
            <GroupHead
              id="added"
              title="직접 추가한 종목"
              count={addedRows.length}
              open={isOpen('added', addedRows) || (!q && openMap.added !== false)}
              setOpen={setOpen('added')}
              all={all(addedRows)}
              onRemoveAll={() => {
                remove(draftAdded);
                setDraftAdded([]);
              }}
            />
            {(isOpen('added', addedRows) || (!q && openMap.added !== false)) && (
              <ul id="sp-group-added" data-list className="space-y-1">
                {addedRows.map((r) => (
                  <RowButton
                    key={r.symbol}
                    row={r}
                    on={sel.has(r.symbol)}
                    disabled={rowDisabled(r.symbol)}
                    showSector
                    onToggle={toggle}
                    onRemove={(s) => {
                      remove([s]);
                      setDraftAdded((cur) => cur.filter((x) => x !== s));
                    }}
                  />
                ))}
                {addedRows.length === 0 && (
                  <li className="px-2 py-1.5 text-caption text-text-muted">{q ? '맞는 종목이 없습니다.' : '위 「종목 추가」 로 넣은 종목이 여기에 보입니다.'}</li>
                )}
              </ul>
            )}
          </section>
          {uni.data && <p className="px-1 pt-2 text-caption text-text-muted">분야 묶음 = 미국 시가총액 상위 100 기준 {uni.data.asOf.slice(0, 10)}</p>}
        </div>
      </div>

      {/* 오른쪽 — 고른 종목 */}
      <div className="flex w-[300px] shrink-0 flex-col gap-2 p-3 phone:max-h-[40%] phone:w-full">
        <div className="flex items-center gap-2">
          <p className="text-xs font-semibold text-text-primary">
            고른 종목 {draft.length}
            {max != null ? `/${max}` : ''}개
          </p>
          {draft.length > 0 && <RemoveAllButton onClick={() => setDraft([])} className="ml-auto" />}
        </div>
        {softLimit != null && (
          <p data-tone={soft ? 'invalid' : undefined} className={`text-caption ${soft ? 'text-danger' : 'text-text-muted'}`}>
            {softLimitText ? softLimitText(draft.length, softLimit) : `${softLimit}개까지 — 지금 ${draft.length}개`}
          </p>
        )}
        {/* 음수 여백(design:lint 허용 목록): 스크롤 상자를 좌우 4px 밖으로 — 안쪽 여백 px-1 과 짝(포커스 테두리 · 줄 바탕이 잘리지 않게) */}
        <ul data-list className="-mx-1 min-h-0 flex-1 space-y-1 overflow-y-auto px-1 [scrollbar-gutter:stable]">
          {draft.map((s) => (
            <li key={s} className={`flex ${LIST_ROW} items-center gap-2 rounded-md px-2 py-1 hover:bg-bg-tertiary/60`}>
              <span className="min-w-0 flex-1 truncate">
                <StockName symbol={s} size="sm" />
              </span>
              <span className="shrink-0 text-caption text-text-muted">{sectorOf.get(s) ?? ''}</span>
              <ListRemoveButton onClick={() => remove([s])} name={s} label="고른 종목에서 삭제" />
            </li>
          ))}
          {draft.length === 0 && <li className="px-2 py-1.5 text-caption text-text-muted">왼쪽에서 종목을 누르면 여기에 보입니다.</li>}
        </ul>
      </div>
    </Dialog>
  );
}

/**
 * 「직접 추가한 종목」 — 화면이 넘긴 목록, 아니면 「종목 추가」 로 넣은 것 + 관심 목록·분야 어디에도 없는 고른 종목.
 * 칩 모양(`SymbolPicker`)과 표 모양(`SymbolTable`)이 같은 함수를 쓴다.
 */
export function usePickerAdded(
  selected: string[],
  given: string[] | undefined,
  onGiven: ((next: string[]) => void) | undefined,
  own: string[],
  setOwn: (next: string[]) => void,
): { added: string[]; onAddedChange: (next: string[]) => void } {
  const { watchlist } = useWatchlist();
  const uni = useBacktestUniverse();
  const inGroups = useMemo(() => {
    const s = new Set(watchlist);
    for (const g of uni.data?.sectors ?? []) for (const x of g.symbols) s.add(x.symbol);
    return s;
  }, [watchlist, uni.data]);
  return {
    added: given ?? uniq([...own, ...selected.filter((s) => !inGroups.has(s))]),
    onAddedChange: onGiven ?? setOwn,
  };
}

export default function SymbolPicker(props: SymbolPickerProps) {
  const { selected, onChange, max, softLimit, softLimitText, title, emptyText } = props;
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [hidden, setHidden] = useState(0);
  /** 화면이 따로 기억하지 않을 때 — 이 화면에서 「종목 추가」 로 넣은 종목 */
  const [ownAdded, setOwnAdded] = useState<string[]>([]);
  const boxRef = useRef<HTMLDivElement>(null);
  useStockNames(selected);
  const { added, onAddedChange } = usePickerAdded(selected, props.added, props.onAddedChange, ownAdded, setOwnAdded);

  // 접힌 상태에서 2줄 밖으로 밀린 칩 수를 센다(+N개 더 보기)
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box || expanded) {
      setHidden(0);
      return;
    }
    const chips = [...box.children] as HTMLElement[];
    if (!chips.length) {
      setHidden(0);
      return;
    }
    const tops = [...new Set(chips.map((c) => c.offsetTop))].sort((a, b) => a - b);
    const limitTop = tops[1] ?? tops[0];
    setHidden(chips.filter((c) => c.offsetTop > limitTop).length);
  }, [selected, expanded]);

  const soft = softLimit != null && selected.length > softLimit;

  return (
    <div className="space-y-2">
    <SymbolCollapse symbols={selected} collapsible={props.collapsible}>
    <div className="space-y-2">
      {/* 제목은 따로 한 줄 — [종목 추가] 줄은 어느 화면에서나 같은 자리·모양(목록 바로 위) */}
      {title != null && <h3 className="text-sm font-semibold text-text-primary">{title}</h3>}
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" icon={Plus} onClick={() => setOpen(true)} className="shrink-0 whitespace-nowrap">
          종목 추가
        </Button>
        {/* 고른 개수 + 모두 삭제는 줄 오른쪽 끝에 한 묶음 「3개 · 모두 삭제」 — 버튼 묶음 사이에 끼지 않게 */}
        <span className="ml-auto flex shrink-0 items-center gap-2">
          <span className="text-caption text-text-muted tabular-nums">
            {selected.length}종목{max != null ? ` / 최대 ${max}종목` : ''}
          </span>
          {selected.length > 0 && <RemoveAllButton onClick={() => onChange([])} />}
        </span>
      </div>
      {selected.length === 0 ? (
        <p className="text-caption text-text-muted">{emptyText ?? '[종목 추가] 에서 관심 목록·분야별 종목을 고르거나 다른 종목을 검색해 추가하세요.'}</p>
      ) : (
        <>
          <div ref={boxRef} className={`flex flex-wrap gap-1.5 overflow-hidden ${expanded ? '' : 'max-h-[3.75rem]'}`}>
            {selected.map((s) => (
              <span key={s} className="inline-flex items-center gap-0.5 rounded-md bg-bg-tertiary py-0.5 pl-2 pr-0.5 text-caption">
                <StockName symbol={s} size="sm" />
                <ListRemoveButton onClick={() => onChange(selected.filter((x) => x !== s))} name={s} label="목록에서 삭제" />
              </span>
            ))}
          </div>
          {(hidden > 0 || expanded) && (
            <Button variant="ghost" size="sm" onClick={() => setExpanded((v) => !v)}>
              {expanded ? '접기' : `+${hidden}개 더 보기`}
            </Button>
          )}
        </>
      )}
      {open && <PickerDialog {...props} added={added} onAddedChange={onAddedChange} onClose={() => setOpen(false)} />}
    </div>
    </SymbolCollapse>
    {/* 한도 안내는 접혀 있어도 보인다(접기 밖) */}
    {soft && softLimit != null && (
      <p data-tone="error" className="text-caption text-danger">
        {softLimitText ? softLimitText(selected.length, softLimit) : `${softLimit}개까지 — 지금 ${selected.length}개`}
      </p>
    )}
    </div>
  );
}
