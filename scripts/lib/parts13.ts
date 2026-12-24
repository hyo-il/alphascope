/**
 * 공통 13절 부품 여섯(탭 · 딱지와 칩 · 카드 · 표 · 검색 칸 · 스크롤 막대)의 기계 검사 규칙 한 곳 — `design:lint` 18번과 `parts13:test` 가 함께 쓴다.
 * 부품은 하나씩이다: `ui/Tabs` · `ui/Badge` · `ui/Chip`(지우기 = `RemoveChip`) · `tokens.CARD`/`ui/Panel`/`ui/DataCard` · `ui/ScrollTable` + `tokens.TABLE_HEAD` ·
 * `ui/SearchField` · 스크롤 막대 = `src/index.css`. 화면 코드가 같은 일을 따로 그리면 어긴 것 — 뺀 곳은 아래 목록에 까닭과 함께.
 */
export interface PartHit { line: number; id: string; text: string; why: string }

/** 뺀 곳 — 파일 · 그 줄에 있는 글 · 까닭(새로 더하려면 까닭을 적는다) */
export const PARTS13_OK: { file: string; id: string; has: string; why: string }[] = [
  { file: 'src/components/ui/SideNavDialog.tsx', id: '탭 직접', has: 'role="tab"', why: '창 왼쪽의 세로 메뉴 — 가로 탭이 아니고 화살표 키를 따로 가짐' },
  { file: 'src/components/market/MarketStrip.tsx', id: '스크롤 막대 직접', has: '[scrollbar-width:none]', why: '시황 띠 — 한 줄 옆 밀기라 막대를 감춤' },
  { file: 'src/components/chart/CandleChart.tsx', id: '칩 직접', has: 'absolute z-20', why: '차트 그림 위에 뜨는 선 지우기 단추 — 칩 줄이 아님' },
  { file: 'src/components/ui/Tooltip.tsx', id: '탭 직접', has: 'PRESS_ACTION', why: '누를 수 있는 요소를 고르는 선택자 글 — 탭을 그리지 않음' },
  { file: 'src/components/calendar/CalendarView.tsx', id: '딱지 직접', has: 'isToday', why: '달력의 오늘 날짜 숫자 표시 — 딱지가 아님' },
  { file: 'src/components/chart/LiteCandleChart.tsx', id: '딱지 직접', has: 'lite-cross-price', why: '차트 십자선 가격 눈금표 — 딱지가 아님' },
];

/** 이름이 부품 꼴이지만 부품을 감싸 쓰거나 다른 일인 것 — 파일 이름(확장자 없이) : 까닭 */
export const PARTS13_NAMES_OK: Record<string, string> = {
  StepBadge: '순서 번호 동그라미(①②③) — 딱지가 아님',
};

const COMMENT = /^\s*(\*|\/\/|\/\*|\{\/\*)/;
const words = (s: string) => new Set(s.split(/[\s"'`{}()?:,]+/));
/** `i` 줄에서 여는 태그가 끝나는 곳까지(여러 줄 태그) — `=>` 의 `>` 는 끝이 아니다 */
function tagText(lines: string[], i: number, from: number): string {
  let out = '';
  let depth = 0;
  for (let k = i; k < Math.min(lines.length, i + 30); k++) {
    const l = k === i ? lines[k].slice(from) : lines[k];
    for (let c = 0; c < l.length; c++) {
      const ch = l[c];
      if (ch === '{') depth++;
      else if (ch === '}') depth--;
      else if (ch === '>' && depth === 0 && l[c - 1] !== '=') return out + ch;
      out += ch;
    }
    out += '\n';
  }
  return out;
}

export function parts13Hits(rel: string, text: string): PartHit[] {
  const hits: PartHit[] = [];
  const lines = text.split('\n');
  const inUi = rel.includes('/ui/');
  lines.forEach((line, i) => {
    if (COMMENT.test(line) || /design-lint-ignore/.test(line) || /design-lint-ignore/.test(lines[i - 1] ?? '')) return;
    const add = (id: string, why: string, src = line) => {
      if (PARTS13_OK.some((o) => o.file === rel && o.id === id && src.includes(o.has))) return;
      hits.push({ line: i + 1, id, text: line.trim().slice(0, 140), why });
    };
    if (/role=(?:"tab"|\{'tab'\})/.test(line) && !rel.endsWith('/ui/Tabs.tsx')) add('탭 직접', '탭은 ui/Tabs 하나(화살표 키 · 밑줄 · 넘침)');
    if (/::-webkit-scrollbar|\[scrollbar-(?:width|color):|scrollbar(?:Width|Color)\s*:/.test(line)) add('스크롤 막대 직접', '막대 모양은 src/index.css 한 곳');
    if (!inUi && /\brounded-card\b/.test(line) && /\bbg-bg-secondary\b/.test(line) && /(?:^|[\s"'`])p-4(?=$|[\s"'`])/.test(line)) add('카드 여백 직접', '카드 안 여백은 tokens.CARD(위아래 12 / 좌우 16)');
    for (const m of line.matchAll(/<(thead|td|span|button|input|Input)\b/g)) {
      const tag = tagText(lines, i, m.index);
      const w = words(tag);
      const has = (re: RegExp) => [...w].some((x) => re.test(x));
      if (m[1] === 'thead' && !/\bTABLE_HEAD\b/.test(tag)) add('표 머리 줄', '<thead> 는 className={TABLE_HEAD}(고정 · 바탕 · 13 600)', tag);
      if (m[1] === 'td' && w.has('tabular-nums') && !w.has('text-right') && !/\b(?:TABLE_NUM_COL|(?:[A-Z]+_)?NUM)\b/.test(tag)) add('표 숫자 왼쪽', '표 숫자 칸은 오른쪽(text-right · TABLE_NUM_COL)', tag);
      if (inUi) continue;
      if (m[1] === 'span' && has(/^rounded(?:-sm|-badge)?$/) && has(/^px-(?:1|1\.5|2)$/) && has(/^bg-/) && has(/^(?:text-caption|text-xs)$/)) add('딱지 직접', '딱지는 ui/Badge 하나(색은 tone)', tag);
      if (m[1] === 'button' && has(/^rounded-(?:full|chip|2xl)$/) && has(/^px-/)) add('칩 직접', '칩은 ui/Chip · RemoveChip 하나', tag);
      if (/^input$/i.test(m[1]) && (/type="search"/.test(tag) || /placeholder=(?:"[^"]*(?:검색|찾기)|\{[^}]*(?:검색|찾기))/.test(tag))) add('검색 칸 직접', '검색 칸은 ui/SearchField 하나(돋보기 · 지우기 × · Esc)', tag);
    }
  });
  if (rel.endsWith('/ui/SearchField.tsx') && !/aria-label="지우기"/.test(text)) hits.push({ line: 1, id: '검색 지우기 이름', text: 'SearchField', why: '지우기 × 에 aria-label="지우기"' });
  // 같은 일 부품 둘 — ui/ 밖에서 탭 · 딱지 · 칩 · 검색 칸 이름의 부품을 새로 만들었는데 공용 부품을 쓰지 않음
  if (!inUi) for (const m of text.matchAll(/(?:function|const)\s+([A-Z]\w*?(Tabs|Badge|Chip|SearchField))\b/g)) {
    const part = m[2];
    if (new RegExp(`<${part}\\b`).test(text) || (part === 'Chip' && /<RemoveChip\b/.test(text)) || PARTS13_NAMES_OK[m[1]]) continue;
    hits.push({ line: text.slice(0, m.index).split('\n').length, id: '같은 일 부품 둘', text: m[0], why: `${part} 은 ui/${part} 하나 — 새로 만들지 않고 감싸 쓴다` });
  }
  return hits;
}
