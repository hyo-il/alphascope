import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { ICON_SM } from '../ui/icon';
import PageTitle from '../ui/PageTitle';
import Button from '../ui/Button';
import { CHANGELOG } from '../../data/changelog';
import { useLayoutMode } from '../../hooks/useLayoutMode';

/** 폰 · 패드 처음에 보이는 버전 수 · [이전 버전 더 보기] 한 번에 더 보이는 수(테마 9-2 27 · P9 — 사용자 결정 2026-11-27) */
const TOUCH_PAGE = 10;

/**
 * 설정 > 업데이트 내역.
 *
 * 어떤 패치가 적용됐는지 앱 안에서 확인하는 자리다. 데이터는 `src/data/changelog.ts` 에 있고,
 * 푸시할 때 맨 앞에 항목을 추가한다 (docs/rules/workflow.md 「푸시 전 문서 정리」).
 *
 * ⚠️ 항목을 **카드로 쌓지 않는다.** 버전이 늘수록 테두리가 반복돼 화면이 무거워지고,
 * 정작 읽어야 할 변경 내용보다 상자가 먼저 눈에 들어온다. 구분선으로만 나눈다.
 *
 * 폰 · 패드(v2.88.0 · 테마 9-2 27): 줄 1 「버전 · 날짜」 · 줄 2 제목 전체 너비(세 칸이면 제목이 7 ~ 9줄로 접혔다) ·
 * 처음 10개 + [이전 버전 더 보기](누를 때마다 10개씩 — 화면 안에서만 · 서버 요청 없음). 1280 이상은 세 칸 · 모든 버전 그대로.
 */
export default function Changelog() {
  const touch = useLayoutMode() !== 'desk';
  const [limit, setLimit] = useState(TOUCH_PAGE);
  const shown = touch ? CHANGELOG.slice(0, limit) : CHANGELOG;
  const [open, setOpen] = useState<Set<string>>(() => new Set());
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
      <p className="mb-4 text-caption text-text-muted">
        최신 버전이 맨 위입니다. 줄을 누르면 바뀐 내용이 펼쳐집니다.
      </p>

      {/* 화면 폭을 꽉 채운다 (사용자 결정). 지난 버전 글은 기록이라 숫자 표기 측정에서 뺀다(data-measure-skip) */}
      <div data-measure-skip>
        {shown.map((entry, index) => {
          const isOpen = open.has(entry.version);
          const id = `changelog-${entry.version}`;
          return (
            <section
              key={entry.version}
              /* 마지막 항목 아래에는 선을 긋지 않는다 (끝이 잘린 것처럼 보인다) */
              className={index === shown.length - 1 ? '' : 'border-b border-border'}
            >
              {/* 줄 전체가 버튼 — 버전 · 제목 · 날짜. 처음엔 모두 접혀 있고 펼침은 기억하지 않는다 */}
              {touch ? (
                <button
                  type="button"
                  onClick={() => toggle(entry.version)}
                  aria-expanded={isOpen}
                  aria-controls={id}
                  className="flex w-full items-start gap-2 rounded-md px-3 py-3 text-left"
                >
                  <span className="flex h-5 shrink-0 items-center text-text-muted">
                    {isOpen ? <ChevronDown {...ICON_SM} /> : <ChevronRight {...ICON_SM} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-xs font-semibold text-text-primary">{entry.version}</span>
                      {index === 0 && (
                        <span className="rounded bg-bg-tertiary px-1.5 py-0.5 text-caption font-semibold text-text-secondary">NEW</span>
                      )}
                      <time className="text-caption text-text-secondary">{entry.date}</time>
                    </span>
                    <span className="mt-1 block text-xs text-text-primary">{entry.title}</span>
                  </span>
                </button>
              ) : (
              <button
                type="button"
                onClick={() => toggle(entry.version)}
                aria-expanded={isOpen}
                aria-controls={id}
                className="flex w-full items-center gap-2 rounded-md px-3 py-3 text-left transition-colors hover:bg-bg-tertiary/40"
              >
                {isOpen ? <ChevronDown {...ICON_SM} className="shrink-0 text-text-muted" /> : <ChevronRight {...ICON_SM} className="shrink-0 text-text-muted" />}
                <span className="shrink-0 text-sm font-semibold text-text-primary">{entry.version}</span>
                {/* 가장 최신 항목에만 — 무엇이 새로 들어왔는지 한눈에 */}
                {index === 0 && (
                  <span className="shrink-0 rounded bg-bg-tertiary px-1.5 py-0.5 text-caption font-semibold text-text-secondary">NEW</span>
                )}
                <span className="min-w-0 flex-1 text-xs text-text-primary">{entry.title}</span>
                <time className="shrink-0 text-caption text-text-muted">{entry.date}</time>
              </button>
              )}

              {isOpen && (
                <div id={id} className="px-3 pb-4 pl-9">
                  <p className="text-caption leading-relaxed text-text-secondary">{entry.description}</p>
                  <ul className="mt-2 space-y-1">
                    {entry.changes.map((change) => (
                      <li key={change} className="flex gap-1.5 text-caption leading-relaxed text-text-secondary">
                        <span aria-hidden className="shrink-0 text-text-muted">
                          •
                        </span>
                        <span className="min-w-0">{change}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          );
        })}
      </div>
      {touch && limit < CHANGELOG.length && (
        <Button variant="secondary" size="md" className="mt-3 w-full" data-testid="changelog-more" onClick={() => setLimit((n) => n + TOUCH_PAGE)}>
          이전 버전 더 보기
        </Button>
      )}

      {/* 앱에 넣은 글꼴의 라이선스 고지 — 라이선스 원문은 빌드에 넣지 않았다(패키지 @fontsource-variable/noto-sans-kr 의 LICENSE) */}
      <p className="mt-6 border-t border-border pt-3 text-caption text-text-muted">
        글꼴: Noto Sans KR (SIL Open Font License 1.1)
      </p>
    </div>
  );
}
