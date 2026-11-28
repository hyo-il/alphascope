import { useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import { COLLECT_ICON, DisclosureButton, ICON_SM, Panel } from '../ui';
import { formatNumber } from '../../utils/formatters';
import type { MarketBrief } from '../../types/marketBrief';
import { useLayoutMode } from '../../hooks/useLayoutMode';

/** 수집 상태 — 소스마다 받음/실패 · AI 호출 · 모델 · 토큰 · 프롬프트 버전(접어 둔다) */
export default function CollectStatus({ brief }: { brief: MarketBrief }) {
  const [open, setOpen] = useState(false);
  // 폰(v2.85.0 · 점검 77): 이름 칸 고정 폭 256 이 폰 본문을 거의 다 차지했다 — 폰은 위 이름 · 아래 값(폭 전체)
  const phone = useLayoutMode() === 'phone';
  // 서버 검사 줄(AI 문장 검사 · 대표 종목 거르기 — group 'check')은 받기 실패로 세지 않고 따로 알린다
  const failed = brief.sources.filter((s) => !s.ok && s.group !== 'check').length;
  const flagged = brief.sources.filter((s) => !s.ok && s.group === 'check');
  return (
    <div className="space-y-2" data-brief-sources>
      <div className="flex items-center gap-2">
        <DisclosureButton open={open} onToggle={() => setOpen((v) => !v)} label="수집 상태 보기" controls="brief-sources" />
        <span className={`text-caption ${failed ? 'text-warning' : 'text-text-muted'}`}>
          {failed ? `${failed}곳 실패` : '모두 받음'}
        </span>
        {flagged.map((s, i) => (
          <span key={i} className="text-caption text-warning" data-brief-check={s.label}>
            · {s.label}: {s.detail}
          </span>
        ))}
      </div>
      {open && (
        <Panel pad="sm" id="brief-sources" className="space-y-1">
          {brief.sources.map((s, i) => {
            const check = s.group === 'check';
            const Icon = s.ok ? COLLECT_ICON.ok : check ? TriangleAlert : COLLECT_ICON.fail;
            // 못 받음 · 확인 필요 = 경고 노랑 + 모양이 다른 아이콘(빨강은 하락 · 매도 · 틀린 칸에만 — 테마 9-1 R2)
            const tone = s.ok ? '' : 'text-warning';
            return (
              <div key={i} className="flex items-start gap-2 text-xs">
                <Icon {...ICON_SM} className={`mt-0.5 shrink-0 ${tone || 'text-text-muted'}`} />
                {phone ? (
                  <span className="min-w-0 flex-1" data-brief-source-stack>
                    <span className="block text-text-secondary">{s.label}</span>
                    <span className={`block break-keep ${tone || 'text-text-primary'}`}>
                      {check ? (s.ok ? '확인함' : '확인 필요') : s.ok ? '받음' : '실패'} · {s.detail}
                    </span>
                  </span>
                ) : (
                  <>
                    <span className="w-64 shrink-0 text-text-secondary">{s.label}</span>
                    <span className={`min-w-0 break-keep ${tone || 'text-text-primary'}`}>
                      {/* 검사 줄은 받기가 아니라 「확인함 · 확인 필요」 */}
                      {check ? (s.ok ? '확인함' : '확인 필요') : s.ok ? '받음' : '실패'} · {s.detail}
                    </span>
                  </>
                )}
              </div>
            );
          })}
          <div className="pt-1 text-caption text-text-muted tabular-nums">
            AI 호출 {brief.aiCalls}번{brief.model ? ` · 모델 ${brief.model}` : ''}{brief.tokens ? ` · 토큰 ${formatNumber(brief.tokens, 0)}` : ''} · 프롬프트 {brief.promptVersion}
          </div>
        </Panel>
      )}
    </div>
  );
}
