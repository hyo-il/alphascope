import { useState } from 'react';
import { Copy, Eye, Plus, Trash2 } from 'lucide-react';
import { useTradingRules } from '../../hooks/useTradingRules';
import { usePaperAccounts } from '../../hooks/usePaperTrading';
import { isUsed, type TradingRule } from '../../types/tradingRule';
import { usageText } from './usage';
import { modal, toast } from '../../store/uiStore';
import { Button, IconButton, PageHeader, ShortNote } from '../ui';
import { LIST_TABLE_ROW, TABLE_NAME_COL, TABLE_ONE_LINE_TOUCH } from '../ui/tokens';
import { SkeletonText } from '../common/SkeletonLoader';
import RuleDialog from './RuleDialog';
import ScrollTable from '../ui/ScrollTable';

/** 화면 위 설명 — 1280 은 문단 그대로 · 폰 · 패드는 첫 문장 + [?](같은 글) */
const INTRO = [
  '매매 규칙은 매수·매도 조건을 담은 묶음입니다.',
  '매수 조건마다 점수를 정하고, 합계가 기준 점수 이상이면 매수합니다.',
  '매수 판단 · 계좌 자동매매 · 백테스트가 여기 규칙을 하나씩 골라 씁니다 — 같은 종목·같은 규칙이면 같은 판단입니다.',
] as const;

/**
 * 「퀀트 > 매매 규칙」 (퀀트 다시 만들기 1단계).
 * 규칙 목록 · 만들기/보기 팝업. ⚠️ 이 단계에서는 매수 판단·계좌·백테스트가 이 규칙을 쓰지 않는다(2·3단계에서 연결).
 */
export default function RulesView() {
  const r = useTradingRules();
  const { accounts } = usePaperAccounts();
  const accountName = (id: number) => accounts.find((a) => a.id === id)?.name ?? `계좌 ${id}`;
  /** 열린 팝업 — 'new' = 새 규칙(빈 규칙), 숫자 = 그 규칙 보기 */
  const [open, setOpen] = useState<'new' | number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const copy = async (rule: TradingRule) => {
    setBusyId(rule.id);
    try {
      await r.copy(rule.id);
    } catch (e) {
      toast.error('복사하지 못했습니다', (e as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const confirmRemove = (rule: TradingRule) => {
    const used = isUsed(rule.usedBy);
    const n = rule.usedBy.accounts.length;
    modal.confirm({
      title: '매매 규칙 삭제',
      message: used
        ? [
            `「${rule.name}」 — 이 규칙을 쓰는 곳: ${usageText(rule.usedBy, accountName)}.`,
            n ? `지우면 계좌 ${n}개의 자동매매가 꺼집니다.` : null,
            rule.usedBy.buyJudge ? '매수 판단도 이 규칙을 씁니다 — 지우면 매수 판단의 규칙이 비워집니다.' : null,
            '되돌릴 수 없습니다.',
          ]
            .filter(Boolean)
            .join('\n')
        : `「${rule.name}」 규칙을 삭제합니다. 되돌릴 수 없습니다.`,
      confirmText: '삭제',
      danger: true,
      onConfirm: async () => {
        try {
          await r.remove(rule.id);
        } catch (e) {
          toast.error('삭제하지 못했습니다', (e as Error).message);
        }
      },
    });
  };

  const openRule = typeof open === 'number' ? r.rules?.find((x) => x.id === open) ?? null : null;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader
        title="매매 규칙"
        primary={
          <Button variant="primary" icon={Plus} onClick={() => setOpen('new')} disabled={r.rules == null}>
            새 규칙 만들기
          </Button>
        }
      />
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pb-4 [scrollbar-gutter:stable]">
        {/* 폰 · 패드는 첫 문장 한 줄 + [?](R5 · `ui/ShortNote`) — 나머지 문장은 [?] 안에 그대로 */}
        <ShortNote
          className="text-xs text-text-secondary"
          label="매매 규칙 설명"
          lead={INTRO[0]}
          more={
            <>
              <p>{INTRO[1]}</p>
              <p>{INTRO[2]}</p>
            </>
          }
        >
          <p className="text-xs text-text-secondary">
            {INTRO[0]} {INTRO[1]}
            <br />
            <span className="text-text-muted">{INTRO[2]}</span>
          </p>
        </ShortNote>

        {r.rules == null && !r.error && <SkeletonText lines={3} />}
        {r.error && r.rules == null && (
          <div data-tone="error" className="flex items-center gap-3 rounded-lg bg-danger/10 px-3 py-2 text-xs text-danger">
            <span className="min-w-0">매매 규칙을 불러오지 못했습니다 — {r.error}</span>
            <Button size="sm" onClick={() => void r.reload()}>
              다시 시도
            </Button>
          </div>
        )}

        {r.rules?.length === 0 && (
          <div className="flex flex-col items-start gap-3 rounded-xl bg-bg-secondary p-4">
            <p className="text-xs text-text-secondary">매매 규칙이 없습니다. 규칙이 없으면 자동매매가 동작하지 않습니다.</p>
            <Button icon={Plus} onClick={() => setOpen('new')}>
              새 규칙 만들기
            </Button>
          </div>
        )}

        {!!r.rules?.length && (
          <ScrollTable className="rounded-xl bg-bg-secondary px-4 py-2">
            <table className="w-full text-left text-xs">
              <thead className="text-caption text-text-muted">
                <tr className="border-b border-border/50">
                  {/* 규칙 이름 = 내용 폭(최대 16rem, 넘으면 말줄임) · 적용된 곳 = 남는 폭, 줄바꿈 · 버튼 = 줄바꿈 금지 (계좌가 많으면 이름이 「기…」 로 잘리고 [삭제] 가 밀려났다) */}
                  <th className="whitespace-nowrap py-2 pr-6">규칙 이름</th>
                  <th className={`${TABLE_NAME_COL} py-2 pr-6`}>적용된 곳</th>
                  <th className="py-2" aria-label="동작" />
                </tr>
              </thead>
              <tbody>
                {r.rules.map((rule) => (
                  <tr key={rule.id} className={`border-b border-border/30 last:border-b-0 ${LIST_TABLE_ROW}`}>
                    <td className="py-1 pr-6">
                      <span className="block max-w-64 truncate whitespace-nowrap phone:max-w-none font-medium text-text-primary" data-tip-clip={rule.name}>
                        {rule.name}
                      </span>
                    </td>
                    <td className={`py-1 pr-6 text-text-secondary ${TABLE_ONE_LINE_TOUCH}`}>{usageText(rule.usedBy, accountName)}</td>
                    <td className="whitespace-nowrap py-1">
                      <div className="flex items-center justify-end gap-2">
                        {/* 창을 열기만 하는 도구 버튼 — 아이콘만(130차 · 같은 줄 Button sm 과 같은 28px) */}
                        <IconButton size="md" icon={Eye} label="조건 보기" onClick={() => setOpen(rule.id)} />
                        <Button busy={busyId === rule.id} size="sm" icon={Copy} onClick={() => void copy(rule)} disabled={busyId === rule.id}>
                          {busyId === rule.id ? '복사 중…' : '복사'}
                        </Button>
                        <Button size="sm" variant="ghost" icon={Trash2} onClick={() => confirmRemove(rule)}>
                          삭제
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollTable>
        )}
      </div>

      {open === 'new' && (
        <RuleDialog
          rule={null}
          onClose={() => setOpen(null)}
          onSave={async (name, body) => {
            const saved = await r.create(name, body);
            setOpen(saved.id);
          }}
          accountName={accountName}
        />
      )}
      {openRule && (
        <RuleDialog
          key={openRule.id}
          rule={openRule}
          onClose={() => setOpen(null)}
          onSave={async (name, body) => {
            await r.update(openRule.id, name, body);
          }}
          accountName={accountName}
        />
      )}
    </div>
  );
}
