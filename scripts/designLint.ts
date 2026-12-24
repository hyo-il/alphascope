/**
 * 디자인 규칙 검사 (`npm run design:lint`) — 디자인 점검 세 겹의 첫째(docs/rules/design.md 「디자인 점검 세 겹」).
 * 컴포넌트에서 아래가 **0개**인지 본다. 예외는 그 줄 바로 위(또는 같은 줄)에 `design-lint-ignore: <이유>` 주석을 단다.
 *   1. px 숫자로 적은 글자 크기(`text-[NNpx]`) — 글자 크기는 `index.css` @theme 4단계(text-base·sm·xs·caption)만
 *   2. 직접 적은 색 — Tailwind 기본 팔레트(`text-blue-500` 등)·className 안의 `#hex`
 *   3. 공용 부품을 쓰지 않은 `<input>`(체크박스·라디오·range·hidden·file 제외)·`<select>` — `ui/Input`·`ui/Select`·`ui/NumberField`
 *   4. 화면 루트를 가운데로 좁히는 `mx-auto max-w-*` — 모든 화면은 폭을 꽉 채운다
 *   5. lg·2xl 글자(`text-lg`·`text-2xl`) — 기준표에 없는 크기
 *   6. 툴팁용 `title=`(브라우저 기본 툴팁) — 앱 툴팁 `data-tip`(설명) · `data-tip-clip`(잘렸을 때만)을 쓴다. **하나라도 있으면 실패.**
 *      툴팁인지는 형 정보로 가린다(`scripts/lib/tooltipTitles.ts` — 우리 부품의 `title` 속성 · `iframe` 은 툴팁이 아님).
 *   7. `IconButton` 에 크기를 줌(`size` · `className` 에 높이 · 폭 — 크기는 하나 · v2.94.0)
 *  7-1. 단추 · 입력 칸 태그의 높이 숫자(v2.94.0 · 공통 9-1 — 판단 규칙은 `scripts/lib/tooltipTitles.ts` `controlHeightHits`)
 *   8. 음수 여백(`-m-` · `-mt-` · `-mx-` …) — 부모 간격(`space-y` 등)을 덮어 모양이 어긋난다(127차 「첫 카드 위 테두리 가림」).
 *      지금 있는 곳은 아래 `NEGATIVE_MARGIN_OK`(이름 붙은 허용 목록 — 파일 · 그 줄 클래스 · 까닭)와 그 줄 위 한 줄 주석으로만 둔다.
 *   9. `scripts/` 의 시험 · 점검이 툴팁 글로 요소를 찾음(`[title=` · `[data-tip=` · `[data-tip-clip=` · `getByTitle(`) — 툴팁 글이 바뀌면
 *      시험이 대상을 못 찾는다(129차 `design:check` 장면 2개). 역할 + 이름(`getByRole`) 또는 `data-testid` 로 찾는다(허용: `SCRIPT_FIND_OK`).
 *  10. 화면 코드의 맨 `border-invalid`(입력 칸 빨간 테두리) — 빨간 테두리는 공용 입력 부품(`ui/Input` · `ui/NumberField`)만 그린다.
 *      보이는 때(칸을 떠난 뒤 · [저장] 을 누른 뒤)는 `ui/fieldReveal` 한 곳 — 화면은 `invalid` · `rejected` 만 넘긴다(v2.71.2).
 *      옅은 테두리(`border-invalid/40` 등 알림 상자) · `hover:` 같은 상태 접두는 입력 칸이 아니라 대상 밖.
 *  11. 화면 코드에서 직접 만든 덮개(v2.72.2 · 공통 화면 부품 7-2) — 막는 로딩은 `common/LoadingOverlay` 하나 · 창은 `ui/Dialog` 하나.
 *      `fixed inset-0` · `absolute inset-0` + 반투명 바탕(`bg-…/NN` · `backdrop-`) · 기다리는 동안 `pointer-events-none` 으로 막기(같은 줄에 busy · loading · saving …)는
 *      실패(허용: 부품 세 파일 · 아래 `OVERLAY_OK`). 읽기만 하는 기다림은 막지 않고 표시만(불투명 판 · 흐림 · 도는 원).
 *  12. 맨 검정 덮개(`bg-black/NN`) — 창 · 판 뒤 덮개 색은 `index.css` `--color-overlay`(`bg-overlay`) 하나(v2.73.0).
 *  13. 넓은 표는 `ui/ScrollTable` 하나(v2.75.0 · 테마 4-2) — 표(`<table`)를 감싸는 맨 `overflow-x-auto` 는 실패(폰 · 패드에서 본문 전체가 밀리거나
 *      표마다 넘칠 때의 규칙이 갈라진다 · 1280 이상의 넘치면 밀기는 `<ScrollTable deskScroll>`). `<table` 바로 위 태그가 `<ScrollTable` 이 아니어도 실패
 *      (배치용 표처럼 미는 표가 아닌 것은 그 줄 위에 `design-lint-ignore: <이유>`). 부품 파일(`ui/ScrollTable.tsx`)은 예외.
 *  14. 밝은 파랑 단추 바탕(v2.81.0 · 테마 9-1 R1) — 맨 `bg-accent` 와 `text-white` · `hover:bg-accent-hover` 가 같은 줄이면 실패. 주 단추 바탕은
 *      `tokens.PRIMARY_BUTTON_COLOR`(`bg-accent-button`) 하나 — `ui/Button` `primary` 를 쓴다(진행 막대 · 점 · 끌기 선은 대상 밖).
 *  15. 위험 동작 색(v2.95.2 · 공통 12절 — 주황) — 「삭제 · 초기화」 글 · 이름이나 휴지통 아이콘이 든 단추 · 메뉴 항목과 확인 창이 위험 옵션을 쓰는지
 *      (`Button` danger · danger-text · `IconButton` danger · `tokens.DANGER_*` · `danger: true`). 로그아웃 · 취소 · 닫기 · 끄기가 위험 옵션을 써도 실패.
 *      낱말만 같고 되돌릴 수 있는 곳은 `scripts/lib/tooltipTitles.ts` `DANGER_TONE_OK`(까닭과 함께). 화면 코드에 색 이름(`text-danger` · `bg-danger` …)을 직접 쓰면 실패(부품 `ui/` 안은 됨).
 *  16. 화면 글 안의 설정 이름 `*_ENABLED`(v2.81.0 · 테마 9-1 R4) — 주석 밖에 있으면 실패. 꺼진 기능 안내는 `ui/FeatureOff`.
 *  17. 간격 숫자 직접 쓰기(v2.95.0 · 공통 0절 「칸 가장자리 줄 맞춤」) — 화면 코드의 `p-[13px]` · `gap-[…]` · `mt-[…]` 등. 간격은 정한 이름(`p-3` · `gap-2` …)으로,
 *      안전 영역 · 키보드 여백은 `var(--safe-*)` · `var(--keyboard-*)` 로. 공용 부품(`ui/`)이 자기 칸을 맞추는 값은 대상 밖.
 *  18. 공통 13절 부품(v2.95.4) — 탭 · 딱지 · 칩 · 표 머리 줄 · 표 숫자 오른쪽 · 검색 칸 · 스크롤 막대를 화면마다 따로 그리면 실패. 규칙 · 뺀 곳은 `scripts/lib/parts13.ts`.
 * 끝나면 어긴 곳 수를 출력하고, 하나라도 있으면 exit 1.
 * 시험용: `DESIGN_LINT_EXTRA=<파일,…>` 를 주면 그 파일도 검사한다(`tooltip:test` · `toolbutton:test` 의 가짜 파일 — 커밋하지 않는다).
 *   `DESIGN_LINT_SCRIPTS_EXTRA=<파일,…>` = 9 번 검사에 더할 가짜 시험 파일.
 */
import fs from 'node:fs';
import path from 'node:path';
import { parts13Hits } from './lib/parts13';
import { appProgram, controlHeightHits, dangerToneHits, iconButtonSizeHits, titleAttrs } from './lib/tooltipTitles';

const ROOT = path.resolve(import.meta.dirname, '..');
const FILES: string[] = [];
const walk = (dir: string) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.tsx$/.test(e.name)) FILES.push(p);
  }
};
walk(path.join(ROOT, 'src/components'));
FILES.push(path.join(ROOT, 'src/App.tsx'));
const EXTRA = (process.env.DESIGN_LINT_EXTRA ?? '').split(',').map((f) => f.trim()).filter(Boolean).map((f) => path.resolve(f));
FILES.push(...EXTRA);

const PALETTE = /\b(?:text|bg|border|ring|from|to|via|fill|stroke|outline|decoration|divide)-(?:red|blue|green|yellow|gray|slate|zinc|neutral|stone|orange|amber|lime|emerald|teal|cyan|sky|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/;
/** 17 — 간격 자리의 직접 쓴 값(`var(--…)` 가 든 것은 이름을 쓴 것) */
const SPACING_RAW = /(?<![\w-])-?(?:[pm][xytrblse]?|gap(?:-[xy])?|space-[xy])-\[(?![^\]]*var\(--)[^\]]+\]/;
const RULES: { id: string; test: (line: string, file: string) => boolean; why: string }[] = [
  { id: 'px-글자', test: (l) => /\btext-\[\d+(?:\.\d+)?px\]/.test(l), why: 'text-[NNpx] — 기준표의 text-base·sm·xs·caption 을 쓴다' },
  { id: '기본 팔레트 색', test: (l) => PALETTE.test(l), why: 'Tailwind 기본 팔레트 — 앱 색 토큰(text-primary·accent…)을 쓴다' },
  { id: 'className #hex', test: (l) => /className=.*#[0-9a-fA-F]{3,8}\b/.test(l), why: 'className 안 #hex — 토큰을 쓴다' },
  {
    id: '맨 input',
    test: (l, f) => !f.includes('/ui/') && /<input\b/.test(l) && !/type="(checkbox|radio|range|hidden|file)"/.test(l),
    why: '<input> — ui/Input · ui/NumberField 를 쓴다(체크박스·라디오 제외). 여러 줄 태그면 type 이 다음 줄에 있을 수 있다 — 그때는 아래 검사가 다시 본다',
  },
  { id: '맨 select', test: (l, f) => !f.includes('/ui/') && /<select\b/.test(l), why: '<select> — ui/Select 를 쓴다' },
  { id: '가운데 좁힘', test: (l) => /\bmx-auto\b/.test(l) && /\bmax-w-/.test(l), why: 'mx-auto max-w-* — 화면은 폭을 꽉 채운다(읽기 폭 상한이 필요한 작은 상자는 예외 주석)' },
  {
    id: '입력 칸 빨간 테두리',
    test: (l, f) => !f.includes('/ui/') && /(?<![\w:/-])border-invalid(?![\w/-])/.test(l),
    why: '맨 border-invalid — 입력 칸 빨간 테두리는 공용 부품(ui/Input · ui/NumberField)의 invalid · rejected 로(보이는 때는 ui/fieldReveal 한 곳)',
  },
  // 12 — 덮개 색은 `--color-overlay`(`bg-overlay`) 하나(v2.73.0 · 테마 1-2). 맨 검정 반투명은 창 · 판마다 값이 갈라진다
  { id: '맨 검정 덮개', test: (l) => /\bbg-black\/\d+/.test(l), why: 'bg-black/NN — 덮개는 bg-overlay(--color-overlay) 하나' },
  { id: '간격 숫자', test: (l, f) => !f.includes('/ui/') && SPACING_RAW.test(l), why: '간격 [NNpx] 직접 쓰기 — 정한 간격 이름(p-3 · gap-2 …)을 쓴다(안전 영역 · 키보드는 var(--safe-*))' },
  { id: '기준표 밖 크기', test: (l) => /\btext-(?:lg|2xl|3xl)\b/.test(l), why: 'text-lg·2xl — 기준표 4단계(+로그인 앱 제목 text-xl)만' },
  // 14 — 주 단추 바탕은 진한 파랑 하나(v2.81.0 · 테마 9-1 R1)
  {
    id: '밝은 파랑 단추',
    test: (l) => (/(?<![\w:-])bg-accent(?![\w/-])/.test(l) && /\btext-white\b/.test(l)) || /\bhover:bg-accent-hover\b/.test(l),
    why: '맨 bg-accent 단추 바탕 — 주 단추는 ui/Button primary(tokens.PRIMARY_BUTTON_COLOR · bg-accent-button) 하나',
  },
  // 15 — 위험 색 이름 직접 쓰기(v2.95.2 · 공통 12절). 단추가 위험 옵션을 쓰는지는 아래 `dangerToneHits`
  {
    id: '위험 색 직접',
    test: (l, f) => !f.includes('/ui/') && /(?<![\w-])(?:text|bg|border|ring|fill|stroke|outline|decoration)-(?:on-)?danger(?:-soft)?\b/.test(l),
    why: '화면 코드의 text-danger · bg-danger — Button danger · danger-text · IconButton danger(또는 tokens.DANGER_*)를 쓴다. 틀린 칸 · 오류 글은 invalid',
  },
  // 16 — 화면 글 안의 설정 이름(v2.81.0 · 테마 9-1 R4). 같은 줄 끝 주석(// · {/* */})은 뺀다
  {
    id: '화면 글 설정 이름',
    test: (l) => /\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*_ENABLED\b/.test(l.replace(/\{\/\*.*?\*\/\}/g, '').replace(/\/\*.*?\*\//g, '').replace(/(^|\s)\/\/.*$/, '$1')),
    why: '*_ENABLED — 화면에 설정 이름을 내지 않는다. 꺼진 기능 안내는 ui/FeatureOff(「이 기능은 꺼져 있습니다」 + [ⓘ])',
  },
];

/**
 * 8 — 음수 여백 허용 목록(이름 붙은 목록 · 지금 있는 곳만 · 새로 더하지 않는다). `has` = 그 줄에 있는 클래스 글.
 * 빼면 그 요소가 움직인다(부모 안쪽 여백 · 스크롤 막대 자리 · 버튼 글자 끝을 맞추는 자리라 0 으로 같은 모양이 안 됨) — 까닭은 코드 그 줄 위 주석에도.
 */
const NEGATIVE_MARGIN_OK: { file: string; has: string; why: string }[] = [
  { file: 'src/components/layout/Settings.tsx', has: '-mr-2.5', why: '글자 버튼의 안쪽 여백만큼 밀어 글자 끝을 줄 오른쪽 끝에 맞춤' },
  { file: 'src/components/layout/Settings.tsx', has: '-ml-3', why: '글자 버튼의 안쪽 여백만큼 당겨 글자 시작을 위 글과 맞춤' },
  { file: 'src/components/diagnose/DiagnoseView.tsx', has: '-mt-1 mb-2', why: '카드 제목 바로 밑 안내 — 제목 줄 간격을 4px 줄여 제목에 붙임' },
  { file: 'src/components/common/SymbolPicker.tsx', has: '-mx-1 min-h-0 flex-1 overflow-y-auto px-1', why: '스크롤 상자가 좌우 4px 밖으로 — 안쪽 여백 4px 와 짝' },
  { file: 'src/components/common/SymbolPicker.tsx', has: '-mx-1 min-h-0 flex-1 space-y-1 overflow-y-auto px-1', why: '스크롤 목록 — 위와 같은 짝' },
  { file: 'src/components/compare/CompareSlot.tsx', has: '-mt-6', why: '끌어 놓는 동안 안내를 차트 아래 끝에 겹쳐 올림 — 칸 높이가 늘지 않게' },
  { file: 'src/components/paper-trading/AccountsOverview.tsx', has: '-ml-1', why: '끌기 손잡이 아이콘의 빈 가장자리만큼 당겨 줄 왼쪽 끝에 맞춤' },
  { file: 'src/components/ui/Tabs.tsx', has: 'relative -mb-px', why: '고른 탭 밑줄을 탭 줄 아래 테두리(1px) 위에 겹침' },
];
const NEGATIVE_MARGIN = /(?:^|[\s"'`{:])-m[trblxyse]?-(?:\d|\[|px\b)/;

/** 9 — 시험이 툴팁 글로 찾는 곳 허용 목록(이름 붙은 목록) */
const SCRIPT_FIND_OK: { file: string; has: string; why: string }[] = [
  { file: 'scripts/tooltipSelfTest.ts', has: "locator('[data-tip=\"$1\"]')", why: '[129-6] 129차 diff 의 바뀐 줄 모양을 견주는 글(찾기 아님 · v2.69.0 · v2.69.1 에서만 돎)' },
];
const SCRIPT_FIND = /\[(?:title|data-tip|data-tip-clip)[\^$*~|]?=|getByTitle\(/;

/** 11 — 직접 덮개 허용(부품 세 파일 — 막는 로딩 · 창 · 옆 판(v2.73.0) + 이름 붙은 목록 · 새로 더하지 않는다) */
const OVERLAY_PARTS = ['src/components/common/LoadingOverlay.tsx', 'src/components/ui/Dialog.tsx', 'src/components/ui/Sheet.tsx'];
const OVERLAY_OK: { file: string; has: string; why: string }[] = [
  { file: 'src/components/analysis/ChartCaptureModal.tsx', has: 'fixed inset-0 z-50', why: '차트 캡처 창 — 화면 밖 캡처 판과 한 몸이라 공용 창 틀로 옮기지 않았다(막는 로딩 아님)' },
];
/** 직접 덮개인가 — 한 줄의 클래스 글로 본다 */
function isOverlayLine(line: string): boolean {
  if (/\bfixed\b/.test(line) && /\binset-0\b/.test(line)) return true;
  if (/\babsolute\b/.test(line) && /\binset-0\b/.test(line) && /(?:\bbg-[\w-]+\/\d+|\bbackdrop-)/.test(line)) return true;
  return /\bpointer-events-none\b/.test(line) && /\b(?:busy|loading|saving|pending|reloading|running|working)\b/i.test(line);
}

const hits: { file: string; line: number; id: string; text: string; why: string }[] = [];
for (const file of FILES) {
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (/^\s*(\*|\/\/|\/\*)/.test(line)) return; // 주석 줄
    const ignored = /design-lint-ignore/.test(line) || /design-lint-ignore/.test(lines[i - 1] ?? '');
    for (const r of RULES) {
      if (!r.test(line, file)) continue;
      // 여러 줄 <input — 다음 6줄 안에 체크박스류 type 이 있으면 통과
      if (r.id === '맨 input' && lines.slice(i, i + 7).join(' ').match(/type="(checkbox|radio|range|hidden|file)"/)) continue;
      if (ignored) continue;
      hits.push({ file: path.relative(ROOT, file), line: i + 1, id: r.id, text: line.trim().slice(0, 140), why: r.why });
    }
  });
}

// 8 — 음수 여백(허용 목록 밖은 실패)
for (const file of FILES) {
  const rel = path.relative(ROOT, file);
  fs.readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
    if (/^\s*(\*|\/\/|\/\*)/.test(line) || !NEGATIVE_MARGIN.test(line)) return;
    if (NEGATIVE_MARGIN_OK.some((o) => o.file === rel && line.includes(o.has))) return;
    hits.push({ file: rel, line: i + 1, id: '음수 여백', text: line.trim().slice(0, 140), why: '음수 여백 — 부모 간격을 덮는다. 간격 · 안쪽 여백으로 맞춘다(허용 목록 NEGATIVE_MARGIN_OK 는 지금 있는 곳만)' });
  });
}

// 11 — 직접 덮개(부품 두 파일 · 허용 목록 밖은 실패)
for (const file of FILES) {
  const rel = path.relative(ROOT, file);
  if (OVERLAY_PARTS.includes(rel)) continue;
  fs.readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
    if (/^\s*(\*|\/\/|\/\*)/.test(line) || !isOverlayLine(line)) return;
    if (OVERLAY_OK.some((o) => o.file === rel && line.includes(o.has))) return;
    hits.push({ file: rel, line: i + 1, id: '직접 덮개', text: line.trim().slice(0, 140), why: '화면 코드의 덮개 — 막는 로딩은 common/LoadingOverlay(busy) · 창은 ui/Dialog · 읽기만이면 막지 않고 표시만(공통 7-2)' });
  });
}

/** 13b — i 번째 줄 `<table` 의 부모 JSX 태그 이름(앞쪽으로 읽으며 닫힌 형제 요소는 짝을 맞춰 건너뛴다 · 주석 줄 제외) */
function parentTag(lines: string[], i: number): string {
  const text = lines
    .slice(Math.max(0, i - 80), i)
    .filter((l) => !/^\s*(\*|\/\/|\/\*|\{\/\*)/.test(l))
    .join('\n')
    .concat('\n', lines[i].slice(0, lines[i].search(/<table\b/)));
  const tokens = [...text.matchAll(/<\/([A-Za-z][\w.]*)\s*>|<([A-Za-z][\w.]*)|\/>/g)];
  const closed: string[] = [];
  let selfClose = false;
  for (let k = tokens.length - 1; k >= 0; k--) {
    const [all, close, open] = tokens[k];
    if (all === '/>') selfClose = true;
    else if (close) closed.push(close);
    else if (open) {
      if (selfClose) selfClose = false;
      else if (closed.length && closed[closed.length - 1] === open) closed.pop();
      else return open;
    }
  }
  return '';
}

// 13 — 넓은 표는 ui/ScrollTable 하나(맨 overflow-x-auto 감싸기 · 감싸지 않은 표는 실패)
for (const file of FILES) {
  const rel = path.relative(ROOT, file);
  if (rel === 'src/components/ui/ScrollTable.tsx') continue;
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  const isComment = (l: string) => /^\s*(\*|\/\/|\/\*|\{\/\*)/.test(l) || /^\s*$/.test(l);
  lines.forEach((line, i) => {
    if (isComment(line)) return;
    const ignored = /design-lint-ignore/.test(line) || /design-lint-ignore/.test(lines[i - 1] ?? '');
    // 13a — 맨 overflow-x-auto 가 표를 감쌈(그 줄 다음의 첫 태그가 <table) · ScrollTable 에 직접 적은 overflow-x-auto
    if (/(?<![\w:-])overflow-x-auto(?![\w-])/.test(line)) {
      let next = '';
      for (let k = i + 1; k < Math.min(lines.length, i + 8); k++) {
        if (isComment(lines[k])) continue;
        if (/<[A-Za-z]/.test(lines[k])) {
          next = lines[k];
          break;
        }
      }
      if ((/<table\b/.test(next) || /<ScrollTable\b/.test(line)) && !ignored)
        hits.push({ file: rel, line: i + 1, id: '맨 overflow-x-auto 표', text: line.trim().slice(0, 140), why: '표마다 overflow-x-auto 금지 — ui/ScrollTable 로 감싼다(1280 이상의 넘치면 밀기는 deskScroll)' });
    }
    // 13b — <table 의 부모 태그가 <ScrollTable 이 아님(앞의 형제 요소 · 조건문 갈래는 짝을 맞춰 건너뜀)
    if (/<table\b/.test(line) && !ignored && parentTag(lines, i) !== 'ScrollTable')
      hits.push({ file: rel, line: i + 1, id: '미는 표 아님', text: line.trim().slice(0, 140), why: '<table> 은 ui/ScrollTable 바로 안에 둔다(폰 · 패드에서 표만 옆으로 밀림) — 배치용 표면 그 줄 위에 design-lint-ignore: <이유>' });
  });
}

// 18 — 공통 13절 부품
for (const file of FILES) {
  const rel = path.relative(ROOT, file);
  for (const h of parts13Hits(rel, fs.readFileSync(file, 'utf8'))) hits.push({ file: rel, ...h });
}

// 9 — 시험 · 점검이 툴팁 글로 찾음
{
  const SCRIPT_FILES: string[] = [];
  const walkTs = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walkTs(p);
      else if (/\.(ts|mts|mjs|js)$/.test(e.name)) SCRIPT_FILES.push(p);
    }
  };
  walkTs(path.join(ROOT, 'scripts'));
  SCRIPT_FILES.push(...(process.env.DESIGN_LINT_SCRIPTS_EXTRA ?? '').split(',').map((f) => f.trim()).filter(Boolean).map((f) => path.resolve(f)));
  for (const file of SCRIPT_FILES) {
    const rel = path.relative(ROOT, file);
    if (rel === 'scripts/designLint.ts') continue; // 이 검사의 글 자체
    fs.readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
      if (/^\s*(\*|\/\/|\/\*)/.test(line) || !SCRIPT_FIND.test(line)) return;
      if (SCRIPT_FIND_OK.some((o) => o.file === rel && line.includes(o.has))) return;
      hits.push({ file: rel, line: i + 1, id: '툴팁 글로 찾기', text: line.trim().slice(0, 140), why: '시험이 툴팁 글(title · data-tip)로 찾음 — getByRole(역할, { name }) 또는 data-testid 로 찾는다' });
    });
  }
}

// 6 · 7 — 형 정보가 필요한 규칙(앱 tsconfig 프로그램 하나)
{
  const program = appProgram(EXTRA);
  const scan = [...FILES, path.join(ROOT, 'src/main.tsx')];
  for (const a of titleAttrs(program, scan)) {
    if (!a.native || /design-lint-ignore/.test(a.text)) continue;
    hits.push({ file: a.file, line: a.line, id: '툴팁용 title', text: a.text, why: '브라우저 기본 툴팁 — data-tip(설명) · data-tip-clip(잘렸을 때만)을 쓴다' });
  }
  for (const h of iconButtonSizeHits(scan, program)) hits.push({ file: h.file, line: h.line, id: '아이콘 버튼 크기', text: h.text, why: h.why });
  // 확인 창은 .ts(훅 · store)에서도 띄운다 — src 전체를 본다
  const all = [...new Set([...scan, ...program.getSourceFiles().map((f) => f.fileName).filter((f) => f.startsWith(path.join(ROOT, 'src') + path.sep) && !f.endsWith('.d.ts'))])];
  for (const h of dangerToneHits(all, program)) hits.push({ file: h.file, line: h.line, id: '위험 동작 색', text: h.text, why: h.why });
  for (const h of controlHeightHits(scan, program)) hits.push({ file: h.file, line: h.line, id: '단추 높이 숫자', text: h.text, why: h.why });
}

const by = new Map<string, number>();
for (const h of hits) by.set(h.id, (by.get(h.id) ?? 0) + 1);
for (const h of hits) console.log(`${h.file}:${h.line}  [${h.id}]  ${h.text}`);
console.log(`\n디자인 규칙 검사 — 어긴 곳 ${hits.length}개${hits.length ? ` (${[...by].map(([k, v]) => `${k} ${v}`).join(' · ')})` : ''}`);
process.exit(hits.length ? 1 : 0);
