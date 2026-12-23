import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { ICON_SM } from '../ui/icon';
import PageTitle from '../ui/PageTitle';
import Badge from '../ui/Badge';
import { CHANGELOG } from '../../data/changelog';
import { useLayoutMode } from '../../hooks/useLayoutMode';

/** 줄 겉 모양(단추 · 한 줄 같은 틀) — 손가락 화면은 누르는 높이 44 */
const ROW = 'flex w-full items-center gap-2 rounded-md px-3 py-2 text-left';

/**
 * 펼쳐서 더 보일 것이 있는가 — 판단 한 곳(v2.92.6).
 * 설명이 비어 있지 않고 제목과 다르거나, 바뀐 것 목록이 1개 이상이면 「있음」.
 * 「보이는 변화 없음 — …」 항목(제목 한 줄 · 설명 `''` · 목록 `[]`)은 펼침 단추 없이 한 줄로 그린다 — 펼치면 제목과 같은 글이 또 보였다.
 */
function hasDetail(entry: { title: string; description: string; changes: string[] }): boolean {
  const d = entry.description.trim();
  return (d !== '' && d !== entry.title.trim()) || entry.changes.length > 0;
}

/**
 * 설정 > 업데이트 내역.
 *
 * 어떤 패치가 적용됐는지 앱 안에서 확인하는 자리다. 데이터는 `src/data/changelog.ts` 에 있고,
 * 푸시할 때 맨 앞에 항목을 추가한다 (docs/rules/workflow.md 「푸시 전 문서 정리」).
 *
 * 모양(v2.93.0 · 공통 화면틀 8절 · 사용자 결정 2026-12-13 — 모든 크기 같음): **버전 목록**(버전 · 날짜 · 바뀐 것 개수) →
 * 누르면 그 자리에서 펼침(제목 · 설명 · 바뀐 것) · 다시 누르면 접힘. 맨 앞 = 「지금 버전」 딱지 + 처음부터 펼침.
 * 「보이는 변화 없음」 항목은 펼치지 않는 한 줄(버전 · 날짜 · 그 글). [더 보기] 없이 모두 보이고 목록은 설정 화면과 같이 스크롤한다.
 *
 * ⚠️ 항목을 **카드로 쌓지 않는다.** 버전이 늘수록 테두리가 반복돼 화면이 무거워진다 — 구분선으로만 나눈다.
 */
export default function Changelog() {
  const touch = useLayoutMode() !== 'desk';
  const rowCls = `${ROW} ${touch ? 'min-h-11' : 'min-h-9'}`;
  const [open, setOpen] = useState<Set<string>>(() => new Set(CHANGELOG[0] && hasDetail(CHANGELOG[0]) ? [CHANGELOG[0].version] : []));
  const toggle = (version: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(version)) next.delete(version);
      else next.add(version);
      return next;
    });
  return (
    <div className="h-full overflow-y-auto p-4">
      <PageTitle className="mb-1 text-base font-semibold">업데이트 내역</PageTitle>
      <p className="mb-4 text-caption text-text-muted">최신 버전이 맨 위입니다. 버전을 누르면 바뀐 내용이 펼쳐집니다.</p>

      {/* 화면 폭을 꽉 채운다 (사용자 결정). 지난 버전 글은 기록이라 숫자 표기 측정에서 뺀다(data-measure-skip) */}
      <div data-measure-skip className="phone:wrap-anywhere">
        {CHANGELOG.map((entry, index) => {
          const more = hasDetail(entry);
          const isOpen = more && open.has(entry.version);
          const id = `changelog-${entry.version}`;
          // 버전 · 날짜 · (맨 앞) 지금 버전 — 펼치는 줄은 끝에 바뀐 것 개수 · 한 줄짜리는 그 글
          const head = (
            <>
              <span data-testid={`changelog-version-${entry.version}`} className="shrink-0 text-xs font-semibold text-text-primary">{entry.version}</span>
              <time className="shrink-0 text-caption text-text-muted">· {entry.date}</time>
              {index === 0 && <Badge tone="accent">지금 버전</Badge>}
              {more ? (
                entry.changes.length > 0 && <span className="ml-auto shrink-0 text-caption text-text-muted">{entry.changes.length}개</span>
              ) : (
                <span className="min-w-0 flex-1 text-caption text-text-muted">{entry.title}</span>
              )}
            </>
          );
          return (
            <section
              key={entry.version}
              /* 마지막 항목 아래에는 선을 긋지 않는다 (끝이 잘린 것처럼 보인다) */
              className={index === CHANGELOG.length - 1 ? '' : 'border-b border-border'}
            >
              {/* 펼칠 것이 없는 항목(hasDetail)은 누를 수 없는 한 줄(div) — 화살표 자리는 숨긴 화살표(같은 폭 — 버전 글자 줄을 맞춤) */}
              {more ? (
                <button
                  type="button"
                  onClick={() => toggle(entry.version)}
                  aria-expanded={isOpen}
                  aria-controls={id}
                  className={`${rowCls} transition-colors ${isOpen ? 'bg-bg-tertiary/40' : 'hover:bg-bg-tertiary/40'}`}
                >
                  {isOpen ? <ChevronDown {...ICON_SM} className="shrink-0 text-text-muted" /> : <ChevronRight {...ICON_SM} className="shrink-0 text-text-muted" />}
                  {head}
                </button>
              ) : (
                <div className={rowCls}>
                  <ChevronRight {...ICON_SM} className="invisible shrink-0 text-text-muted" />
                  {head}
                </div>
              )}

              {isOpen && (
                <div id={id} data-indent="펼친 내용은 버전 글자 아래" className="space-y-2 px-3 pb-4 pt-2 pl-9">
                  <p className="text-xs font-medium text-text-primary">{entry.title}</p>
                  {entry.description.trim() !== '' && entry.description.trim() !== entry.title.trim() && (
                    <p className="text-caption leading-relaxed text-text-secondary">{entry.description}</p>
                  )}
                  {entry.changes.length > 0 && (
                    <ul className="space-y-1">
                      {entry.changes.map((change) => (
                        <li key={change} className="flex gap-1.5 text-caption leading-relaxed text-text-secondary">
                          <span aria-hidden className="shrink-0 text-text-muted">
                            •
                          </span>
                          <span className="min-w-0">{change}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* 앱에 넣은 글꼴의 라이선스 고지 — 라이선스 원문은 빌드에 넣지 않았다(패키지 @fontsource-variable/noto-sans-kr 의 LICENSE) */}
      <p className="mt-6 border-t border-border pt-3 text-caption text-text-muted">
        글꼴: Noto Sans KR (SIL Open Font License 1.1)
      </p>
    </div>
  );
}
