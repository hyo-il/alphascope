import { formatDateTime, formatTime } from '../../utils/dateFormat';
import Button from '../ui/Button';
import { Skeleton } from '../common/SkeletonLoader';
import WarnIcon from '../ui/WarnIcon';
import AutoTradeIcon from '../ui/AutoTradeIcon';
import { useState } from 'react';
import AutoTradeSettings from './AutoTradeSettings';
import ConditionCard from './ConditionCard';
import DisclosureButton from '../ui/DisclosureButton';
import Segmented from '../ui/Segmented';
import { TOUCH_WRAP_GAP } from '../ui/tokens';
import { useLayoutMode } from '../../hooks/useLayoutMode';
import { useAutoTrading } from '../../hooks/useAutoTrading';
import { useTradingRules } from '../../hooks/useTradingRules';
import { NO_STOP_WARNING } from '../../utils/ruleText';
import { toast } from '../../store/uiStore';
import { useStockNames } from '../../hooks/useStockNames';
import { AUTO_TRADING_OFF_WHAT, autoTradeView } from '../../utils/autoTradeStatus';
import FeatureOff from '../ui/FeatureOff';
import { explainNote, groupNotes, nextJudgeText, noteKind, nowSentence, NOTE_KIND_LABEL, type NoteKind } from '../../utils/autoTradeExplain';
import { withUsDateTag } from '../common/UsDateTag';

type NoteFilter = 'all' | 'trades' | 'skips';
/** 보기마다 보이는 줄 종류(`noteKind`) — 「매수·매도」 = 「그대로」 · 「못 삼」 을 숨김 · 「못 산 이유」 = 「못 삼」 만 */
const FILTER_KINDS: Record<NoteFilter, NoteKind[]> = { all: ['buy', 'sell', 'hold', 'skip'], trades: ['buy', 'sell'], skips: ['skip'] };
const FILTER_OPTIONS: { value: NoteFilter; label: string }[] = [
  { value: 'all', label: '전체' },
  { value: 'trades', label: '매수·매도' },
  { value: 'skips', label: '못 산 이유' },
];
const FILTER_EMPTY: Record<NoteFilter, string> = { all: '판단한 줄이 없습니다.', trades: '매수·매도한 줄이 없습니다.', skips: '못 산 줄이 없습니다.' };

/**
 * 계좌 대시보드 상단의 자동매매 바.
 *
 * 한 줄에 **지금 도는가 / 왜 안 도는가 / 켜고 끄기 / 설정**만 둔다.
 * 조건·종목은 설정 패널로 보낸다 — 계좌 화면은 잔고와 거래를 보는 자리이지
 * 전략을 편집하는 자리가 아니다.
 */
export default function AutoTradeBar({ accountId }: { accountId: number | null }) {
  const { strategy, status, error, save } = useAutoTrading(accountId);
  const { rules } = useTradingRules();
  /** 「최근 판단 보기」 펼침 — 기억하지 않는다(용어집 공통 동작) */
  const [notesOpen, setNotesOpen] = useState(false);
  /** 「최근 판단」 보기 — 화면에만 기억(새로고침하면 「전체」) */
  const [noteFilter, setNoteFilter] = useState<NoteFilter>('all');
  const [groupOpenMap, setGroupOpenMap] = useState<Map<string, boolean>>(new Map());
  /** 「최근 판단」 AI 이유를 펼친 줄(번호) — 기억하지 않는다 */
  const [openDetails, setOpenDetails] = useState<Set<number>>(new Set());
  const toggleDetail = (i: number) =>
    setOpenDetails((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  const [open, setOpen] = useState(false);
  const [toggling, setToggling] = useState(false);
  const nameOf = useStockNames(status?.lastNotes.map((n) => n.symbol) ?? []);
  /** 폰 — 판단 묶음 머리 단추는 「시각 시장 판단 · N종목」 만, 매수 · 매도 · 그대로 · 못 산 수는 단추 아래 글(단추 글이 폭을 넘어 잘렸다) */
  const phone = useLayoutMode() === 'phone';

  if (!accountId) return null;
  // 설정을 받기 전 — 빈칸으로 두지 않는다 · 첫 조회 실패는 오류 줄
  if (!strategy) {
    return (
      <div className="flex items-center gap-2 border-b border-border px-4 py-2">
        {error ? <span data-tone="error" className="text-caption text-text-primary">자동매매 설정을 불러오지 못했습니다: {error}</span> : <Skeleton className="h-7 w-72 phone:w-full phone:max-w-72" />}
      </div>
    );
  }

  const on = strategy.enabled;
  const rule = strategy.ruleId != null ? (rules?.find((r) => r.id === strategy.ruleId) ?? null) : null;

  const toggle = async () => {
    // 종목이 없으면 켜지지 않는다 — 서버도 같은 상태를 blockedReason 으로 알려 주지만,
    // 켜 놓고 아무 일도 일어나지 않는 것보다 켜는 순간 막고 이유를 말하는 편이 낫다.
    if (!on && strategy.symbols.length === 0) {
      toast.warning('대상 종목이 없습니다', '[자동매매 설정] 에서 종목을 먼저 추가해 주세요');
      setOpen(true);
      return;
    }
    // 규칙이 없으면 켜지지 않는다(서버도 막는다 — 400 「매매 규칙을 고르세요.」)
    if (!on && !rule) {
      toast.warning('매매 규칙을 고르세요.', '[자동매매 설정] 의 「① 매매 규칙」 에서 고릅니다');
      setOpen(true);
      return;
    }
    setToggling(true);
    try {
      await save({ enabled: !on });
      toast.success(on ? '자동매매를 껐습니다' : '자동매매를 켰습니다');
    } catch (e) {
      toast.error('바꾸지 못했습니다', (e as Error).message);
    } finally {
      setToggling(false);
    }
  };

  /** 바 맨 위의 "지금 상태" 한 문장 — 분류는 `autoTradeView` 한 곳, 문장은 `autoTradeExplain` 한 곳 */
  const view = autoTradeView(strategy, status);
  const sentence = nowSentence(strategy, status, view);
  // 「최근 판단」 하루치 — 판단 한 번씩 묶음(최근이 위). 줄 번호는 묶음을 이어 센다(AI 이유 펼침 상태)
  const groups = groupNotes(status?.lastNotes ?? []);
  const offsets = groups.reduce<number[]>((acc, _g, k) => [...acc, k === 0 ? 0 : acc[k - 1] + groups[k - 1].notes.length], []);
  // 보기 「전체 | 매수·매도 | 못 산 이유」(화면에만 기억, 새로고침하면 「전체」) — 줄 종류는 `noteKind` 한 곳, 남는 줄이 없는 묶음은 감춘다
  const shownGroups = groups
    .map((g, gi) => ({ g, gi, items: g.notes.map((n, j) => ({ n, i: offsets[gi] + j })).filter(({ n }) => FILTER_KINDS[noteFilter].includes(noteKind(n))) }))
    .filter((x) => x.items.length > 0)
    .map((x, si) => ({ ...x, si }));
  // 묶음 접기 — 처음엔 **보이는** 묶음 중 맨 위(가장 최근)만 펼친다(「매수·매도」 · 「못 산 이유」 로 맨 위 묶음이 숨어도 다음 묶음이 펼쳐진다). 사용자가 누른 묶음만 기억(화면에만)
  const isGroupOpen = (key: string, si: number) => groupOpenMap.get(key) ?? si === 0;
  const toggleGroup = (key: string, si: number) =>
    setGroupOpenMap((prev) => new Map(prev).set(key, !(prev.get(key) ?? si === 0)));

  return (
    <>
      {/*
        켜 놓고 "지금 무엇을 하는지" 를 한 문장으로. 아이콘(`ui/AutoTradeIcon`)은 카드와 같다 — 색만으로 구분하지 않는다.
      */}
      {sentence && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 border-b border-border bg-bg-tertiary/30 px-4 py-1.5 text-xs">
          <span className={view.state === 'running' ? 'text-bullish' : view.state === 'blocked' ? 'text-warning' : 'text-text-secondary'}>
            <AutoTradeIcon view={view} />
          </span>
          <span className="text-text-primary">{sentence.text}</span>
          {sentence.extra && <span className="text-text-muted">{sentence.extra}</span>}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2">
        <span className="text-xs font-medium text-text-primary">자동매매</span>

        <span
          className={`rounded px-1.5 py-0.5 text-caption font-medium ${
            on ? 'bg-bullish/15 text-bullish' : 'bg-bg-tertiary text-text-muted'
          }`}
        >
          {on ? '켜짐' : '꺼짐'}
        </span>

        <span className="rounded-lg bg-bg-tertiary/40 px-1.5 py-0.5 text-caption text-text-secondary phone:min-w-0 phone:wrap-anywhere">
          {rule ? `규칙 「${rule.name}」` : rules ? '매매 규칙 없음' : '…'}
        </span>

        <span className="text-caption text-text-muted">종목 {strategy.symbols.length}개</span>

        {/*
          켜져 있는데 못 도는 이유가 있으면 그것을 먼저 보여 준다.
          "켜짐" 만 떠 있고 아무 일도 일어나지 않으면 사용자는 고장으로 읽는다.
        */}
        {/* 서버 스위치로 꺼진 서버 — 설정이 꺼져 있어도 알린다 (켜 봐야 돌지 않는다) */}
        {!on && status?.serverEnabled === false && (
          <FeatureOff what={AUTO_TRADING_OFF_WHAT} className="px-2 py-0.5" />
        )}
        {/*
          ⚠️ 대기(장 닫힘)는 정상 상태라 경고색을 쓰지 않는다 — 맨 위 "지금 상태" 문장이 이미 설명한다.
          대기에 경고색을 쓰면 고장처럼 보인다. 멈춤(설정·하루 손실·서버 꺼짐)만 경고색.
        */}
        {on && status?.blockedReason && status.blockedKind === 'market_closed' && (
          <span className="rounded bg-bg-tertiary px-2 py-0.5 text-caption text-text-secondary">대기 — 대상 종목의 시장이 닫혀 있습니다</span>
        )}
        {on && status?.blockedReason && status.blockedKind !== 'market_closed' && (
          <span className="rounded bg-warning/15 px-2 py-0.5 text-caption text-warning">
            <WarnIcon />{status.blockedReason}
          </span>
        )}
        {on && !status?.blockedReason && status && (
          <span className="text-caption text-text-muted">
            오늘 판단 {status.judgedToday}/{strategy.symbols.length}종목
          </span>
        )}
        {error && <span data-tone="error" className="text-caption text-text-primary">상태 조회 실패: {error}</span>}

        <span className="ml-auto flex items-center gap-2">
          <Button variant="secondary" size="sm"
            onClick={() => setOpen(true)}>
            자동매매 설정
          </Button>
          <Button
            size="sm"
            busy={toggling}
            variant={on ? 'secondary' : 'primary'}
            onClick={() => void toggle()}
            disabled={toggling}
            /* 끄기 = 보조 단추(빨강은 하락 · 매도 · 틀린 칸에만 — 테마 9-1 R2) · 확인 창 없이 바로(지금 동작 그대로) */
          >
            {toggling ? (on ? '끄는 중…' : '켜는 중…') : on ? '끄기' : '켜기'}
          </Button>
        </span>
      </div>

      {/*
        마지막 한 바퀴의 판단 — 매수·매도와 **못 산 이유**(「못 삼」 — 실적 발표 직전·하루 손실 한도·한도 초과 등).
        거래내역은 체결만 보여서, 여기가 아니면 "왜 안 샀나" 를 확인할 곳이 없다.
      */}
      {/*
        켰는데 아직 한 번도 판단하지 않았으면 그 자리를 비워 두지 않는다 — 비어 있으면 고장인지 모른다.
        시각은 「지금 상태」 문장과 같은 `nextJudgeText`(서버가 휴장일까지 보고 계산한 시장별 개장 시각). 꺼져 있으면 아무것도 그리지 않는다.
        멈춤(서버 꺼짐·설정·하루 손실)이면 그 시각에도 판단하지 않으므로 그리지 않는다 — 멈춤 이유는 위 줄이 말한다.
      */}
      {/* 「지금 조건」 카드 — 같은 내용을 이 바에 두 번 보이지 않게 */}
      <ConditionCard strategy={strategy} rule={rule} rulesLoaded={rules != null} status={status} />
      {on && status && status.lastNotes.length === 0 && (!status.blockedKind || status.blockedKind === 'market_closed') && (
        <p className="border-b border-border px-4 py-1.5 text-caption text-text-muted">
          아직 판단한 적이 없습니다. 다음 판단: {nextJudgeText(status)}.
        </p>
      )}
      {status && status.lastNotes.length > 0 && (
        <div className="border-b border-border px-4 py-1.5 text-caption">
          <div className={`flex flex-wrap items-center gap-2 ${TOUCH_WRAP_GAP}`}>
            <DisclosureButton
              open={notesOpen}
              onToggle={() => setNotesOpen((v) => !v)}
              label={`최근 판단 보기 (${status.lastNotes.length}건)`}
              controls={`autotrade-notes-${strategy.accountId}`}
            />
            {status.lastNotesAt && <span className="text-text-muted">{formatDateTime(status.lastNotesAt)}</span>}
            {notesOpen && (
              <Segmented
                label="최근 판단 보기 범위"
                value={noteFilter}
                onChange={setNoteFilter}
                options={FILTER_OPTIONS}
              />
            )}
            {rule && !rule.sell.stopLoss.on && (
              <span className="text-warning">
                <WarnIcon />
                {NO_STOP_WARNING}
              </span>
            )}
          </div>
          {notesOpen && (
          // 최대 약 240px(6줄쯤) + 안에서 스크롤 — 높이 제한이 없으면 아래 보유 종목·거래내역 영역이 0까지 줄었다
          <div id={`autotrade-notes-${strategy.accountId}`} className="mt-1.5 max-h-[240px] overflow-y-auto border-t border-border/30 pt-1 [scrollbar-gutter:stable]">
          {/* 판단 한 번마다 머리 줄(「22:31 미국 판단 · 6종목」) · 쉬운 문장이 먼저, 원래 문장은 작은 회색으로 아래 — 사거나 판 줄이 위, 기다림 줄이 아래 */}
          <ul className="mt-1 space-y-2">
            {shownGroups.length === 0 && <li className="text-text-muted">{FILTER_EMPTY[noteFilter]}</li>}
            {shownGroups.map(({ g, gi, si, items }) => {
              const key = g.at ?? `g${gi}`;
              const groupOpen = isGroupOpen(key, si);
              // 묶음 머리 — 시각 · 시장 · 종목 수 · 매수 N · 매도 N · 그대로 N · 못 산 N(0 도 적는다 — 칸이 흔들리지 않게). 접기 버튼 글자 그대로(열고 닫아도 같은 글자)
              const headMain = `${g.at ? formatTime(g.at) : '—'} ${g.market} 판단 · ${g.symbols}종목`;
              const headCounts = `매수 ${g.buys} · 매도 ${g.sells} · 그대로 ${g.holds} · 못 산 ${g.skips}`;
              const head = phone ? headMain : `${headMain} · ${headCounts}`;
              return (
            <li key={`${key}-${gi}`} className={si > 0 ? 'border-t border-border/30 pt-2' : ''} data-notes-group>
              <DisclosureButton
                open={groupOpen}
                onToggle={() => toggleGroup(key, si)}
                label={head}
                openLabel={head}
                controls={`autotrade-group-${strategy.accountId}-${gi}`}
              />
              {phone && <p className="mt-1 text-text-secondary" data-testid="notes-group-counts">{headCounts}</p>}
          {groupOpen && (
          <ul id={`autotrade-group-${strategy.accountId}-${gi}`} className="mt-1 space-y-1">
            {items.map(({ n, i }) => {
              const easy = explainNote(n, nameOf(n.symbol) ?? n.symbol, strategy, rule);
              // AI 검증 — 위험 · 못 함 줄은 경고 색 + 아이콘, 이유(detail)는 줄마다 펼친다
              const aiWarn = n.code === 'ai_risk' || n.code === 'ai_unavailable';
              const hasDetail = (n.code === 'ai_pass' || aiWarn) && (n.detail?.length ?? 0) > 0;
              const detailOpen = openDetails.has(i);
              const kind = noteKind(n);
              return (
                <li key={i} className="flex gap-2" data-note-kind={kind}>
                  <span
                    data-tone={kind === 'sell' ? 'sell' : undefined}
                    className={`w-9 shrink-0 font-medium ${
                      kind === 'buy' ? 'text-bullish' : kind === 'sell' ? 'text-bearish' : 'text-text-muted'
                    }`}
                  >
                    {NOTE_KIND_LABEL[kind]}
                  </span>
                  <span className="min-w-0">
                    {easy ? (
                      <>
                        <span className={`block ${aiWarn ? 'text-warning' : 'text-text-primary'}`}>
                          {aiWarn && <WarnIcon />}
                          {easy}
                        </span>
                        <span className="block text-text-muted">
                          {n.symbol} · {withUsDateTag(n.reason)}
                        </span>
                        {hasDetail && (
                          <span className="mt-1 block">
                            <DisclosureButton
                              open={detailOpen}
                              onToggle={() => toggleDetail(i)}
                              label={n.code === 'ai_unavailable' ? '까닭 보기' : 'AI 이유 보기'}
                              controls={`autotrade-note-${strategy.accountId}-${i}`}
                            />
                            {detailOpen && (
                              <ul id={`autotrade-note-${strategy.accountId}-${i}`} className="mt-1 list-disc space-y-0.5 pl-5 text-text-secondary">
                                {n.detail!.map((d, k) => (
                                  <li key={k}>{d}</li>
                                ))}
                              </ul>
                            )}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-text-secondary">
                        <span className="mr-2 text-text-secondary">{n.symbol}</span>
                        {withUsDateTag(n.reason)}
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
          )}
            </li>
              );
            })}
          </ul>
          </div>
          )}
        </div>
      )}

      {open && (
        <AutoTradeSettings
          strategy={strategy}
          onSave={save}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
