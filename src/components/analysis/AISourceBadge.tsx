import type { ReactNode } from 'react';
import Badge from '../ui/Badge';
import { GEMINI_TRIGGER_LABEL } from '../../types/gemini';

export { GEMINI_TRIGGER_LABEL };

export type AISource = 'claude' | 'gemini';

/**
 * 분석 결과가 어느 AI 에서 나왔는지 표시한다.
 *
 * 두 AI 의 결과가 한 타임라인에 섞이므로, 출처가 없으면
 * 사용자가 "내가 붙여넣은 것" 과 "앱이 자동으로 만든 것" 을 구분할 수 없다.
 */
const LABEL: Record<AISource, string> = { claude: 'Claude', gemini: 'Gemini' };

export default function AISourceBadge({
  source,
  suffix,
}: {
  source: AISource;
  /** '수동' · '자동' 같은 꼬리표 */
  suffix?: ReactNode;
}) {
  return (
    <Badge>
      {LABEL[source]}
      {suffix ? <span className="font-normal">· {suffix}</span> : null}
    </Badge>
  );
}
