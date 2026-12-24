/**
 * 툴팁 · 아이콘 버튼 찾기(128차 · v2.69.0) — `design:lint` 의 「툴팁용 title」 · 「아이콘 버튼 크기」 와 `tooltip:test` 가 함께 쓴다.
 *
 * - `titleAttrs`: 화면 코드의 `title=` 속성마다 **브라우저 기본 툴팁인지**를 TypeScript 형 정보로 가린다 —
 *   속성 선언이 React 의 HTML 속성(`@types/react` 의 `HTMLAttributes.title` 등)이면 브라우저 기본 툴팁(앱 툴팁 `data-tip` 으로 바꿀 곳),
 *   우리 부품의 속성(`Dialog` · `PageHeader` 의 `title` 등)이면 툴팁이 아니다. `iframe` 의 `title` 은 화면 읽기 이름이라 툴팁이 아니다.
 * - `iconButtonSizeHits`: `<IconButton>` 에 `size` 를 주거나(크기는 하나 — v2.94.0 공통 9-1) `className` 에 높이 · 폭 덧칠.
 * - `controlHeightHits`: 화면 코드(부품 폴더 `ui/` 밖)의 단추 · 입력 칸 태그에 적은 높이 숫자(v2.94.0 공통 9-1 「화면 코드에 높이 숫자 0」).
 * - `dangerToneHits`: 위험 동작(삭제 · 초기화 · 휴지통) 단추 · 확인 창이 위험 옵션(주황)을 쓰는지(v2.95.2 공통 12절).
 * - `iconTextButtons`: 아이콘 + 글자 버튼(`<Button icon={…}>글자</Button>` · 아이콘을 품은 맨 `<button>` + 글자 — 여러 줄로 쓴 것까지).
 */
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const ROOT = path.resolve(import.meta.dirname, '../..');

/** 디자인 검사 대상 — `src/components` 의 .tsx 전부 + `src/App.tsx` + `src/main.tsx` */
export function screenFiles(): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.tsx$/.test(e.name)) out.push(p);
    }
  };
  walk(path.join(ROOT, 'src/components'));
  out.push(path.join(ROOT, 'src/App.tsx'), path.join(ROOT, 'src/main.tsx'));
  return out;
}

/** 앱 tsconfig 로 만든 프로그램(+ 시험용 가짜 파일) */
export function appProgram(extra: string[] = []): ts.Program {
  const cfgPath = path.join(ROOT, 'tsconfig.app.json');
  const parsed = ts.getParsedCommandLineOfConfigFile(cfgPath, {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} })!;
  return ts.createProgram([...parsed.fileNames, ...extra], parsed.options);
}

export interface TitleAttr {
  file: string; // 저장소 기준 경로
  line: number;
  tag: string; // 요소 이름(span · Button · Dialog …)
  /** 브라우저 기본 툴팁(HTML title) */
  native: boolean;
  /** 이 줄의 글(140자) */
  text: string;
  /** 값 — 글자 그대로면 그 글, 식이면 식 소스 */
  value: string;
  /** 같은 요소의 className 에 truncate(말줄임)가 있나 */
  truncate: boolean;
  /** 글자 없는 버튼(아이콘만) */
  iconOnly: boolean;
}

const tagName = (el: ts.JsxOpeningLikeElement) => el.tagName.getText();
const isIntrinsic = (name: string) => /^[a-z]/.test(name) || name.includes('-');

export function titleAttrs(program: ts.Program, files: string[]): TitleAttr[] {
  const checker = program.getTypeChecker();
  const out: TitleAttr[] = [];
  for (const file of files) {
    const sf = program.getSourceFile(file);
    if (!sf) continue;
    const lines = sf.text.split('\n');
    const visit = (n: ts.Node) => {
      if (ts.isJsxAttribute(n) && n.name.getText() === 'title') {
        const el = n.parent.parent as ts.JsxOpeningLikeElement;
        const tag = tagName(el);
        let native: boolean;
        if (tag === 'iframe') native = false;
        else if (isIntrinsic(tag)) native = true;
        else {
          const sym = checker.getSymbolAtLocation(n.name);
          const decls = sym?.declarations ?? [];
          native = decls.some((d) => /[\\/]@types[\\/]react[\\/]/.test(d.getSourceFile().fileName));
        }
        const cls = el.attributes.properties.find((p): p is ts.JsxAttribute => ts.isJsxAttribute(p) && p.name.getText() === 'className');
        const init = n.initializer;
        const value = !init ? '' : ts.isStringLiteral(init) ? init.text : init.getText().replace(/^\{|\}$/g, '');
        const line = sf.getLineAndCharacterOfPosition(n.getStart()).line + 1;
        const kids = ts.isJsxOpeningElement(el) ? (el.parent as ts.JsxElement).children : null;
        const hasText = !!kids?.some((c) => (ts.isJsxText(c) && c.text.trim() !== '') || (ts.isJsxExpression(c) && c.expression && !ts.isJsxElement(c.expression) && !ts.isJsxSelfClosingElement(c.expression)));
        const iconOnly = /^(button|Button)$/.test(tag) && !hasText;
        out.push({ file: path.relative(ROOT, file), line, tag, native, text: lines[line - 1].trim().slice(0, 140), value, truncate: !!cls && /\btruncate\b/.test(cls.getText()), iconOnly });
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  return out;
}

export interface SizeHit {
  file: string;
  line: number;
  text: string;
  why: string;
}

/** `<IconButton>` 에 정해진 두 크기 밖 — 구문만 본다 */
export function iconButtonSizeHits(files: string[], program?: ts.Program): SizeHit[] {
  const out: SizeHit[] = [];
  for (const file of files) {
    const sf = program?.getSourceFile(file) ?? ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const lines = sf.text.split('\n');
    const visit = (n: ts.Node) => {
      if ((ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n)) && tagName(n) === 'IconButton') {
        const line = sf.getLineAndCharacterOfPosition(n.getStart()).line + 1;
        for (const p of n.attributes.properties) {
          if (!ts.isJsxAttribute(p)) continue;
          const name = p.name.getText();
          const init = p.initializer;
          if (name === 'size')
            out.push({ file: path.relative(ROOT, file), line, text: lines[line - 1].trim().slice(0, 140), why: `size=${init?.getText() ?? ''} — 아이콘 단추 크기는 하나(32 · 폰 44 — 공통 9-1)` });
          if (name === 'className' && init && /(^|[\s"'`{])!?(?:min-|max-)?(?:h|w|size)-[\w.[\]/]+/.test(init.getText()))
            out.push({ file: path.relative(ROOT, file), line, text: lines[line - 1].trim().slice(0, 140), why: 'className 에 높이 · 폭 — 크기는 하나(--size-icon-button)' });
        }
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  return out;
}

/**
 * 단추 · 입력 칸 높이 숫자(v2.94.0 · 공통 9-1) — 화면 코드(`src/components/ui/` 밖 · `App.tsx`)의 단추 · 입력 칸 태그에
 * 높이 숫자(`h-8` · `touch:h-11` · `min-h-9` · `h-[30px]` · `size-8` · `style={{ height }}`)를 적으면 실패. 높이는 부품의 종류 이름(`BUTTON_H` · `FIELD_H` …)만.
 * 판단 규칙: **대상 태그** = 단추 · 입력 칸(`button` · `input` · `select` · `Button` · `IconButton` · `Input` · `Select` · `NumberField` · `Segmented`).
 * 여러 줄 입력 칸(`textarea` — 공통 9절 `--size-textarea-min` 따로) · `h-0` · `min-h-0`(줄어들기 허용) · 줄 높이 · 카드 · 막대 · 스켈레톤 등 단추가 아닌 높이는 대상 밖이고, 메뉴 줄 · 탭 줄 · 달력 칸처럼 **줄 · 칸 모양의 단추**는 `ui/tokens.ts` 의 줄 높이 이름으로 쓴다(숫자를 화면에 적지 않음).
 * `className` · `boxClassName` 의 글자(템플릿 · 조건식 안 글자 포함)를 본다.
 */
const CONTROL_TAGS = ['button', 'input', 'select', 'Button', 'IconButton', 'Input', 'Select', 'NumberField', 'Segmented'];
const HEIGHT_NUM = /(?:^|[\s"'`{])!?(?:[a-z-]+:)*(?:min-|max-)?(?:h|size)-(?:(?!0\b)\d|\[|\()/;
export function controlHeightHits(files: string[], program?: ts.Program): SizeHit[] {
  const out: SizeHit[] = [];
  for (const file of files) {
    if (file.includes(`${path.sep}components${path.sep}ui${path.sep}`)) continue;
    const sf = program?.getSourceFile(file) ?? ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const lines = sf.text.split('\n');
    const visit = (n: ts.Node) => {
      if ((ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n)) && CONTROL_TAGS.includes(tagName(n))) {
        for (const p of n.attributes.properties) {
          if (!ts.isJsxAttribute(p) || !p.initializer) continue;
          const name = p.name.getText();
          const text = p.initializer.getText();
          const bad = ((name === 'className' || name === 'boxClassName') && HEIGHT_NUM.test(text)) || (name === 'style' && /\b(?:min|max)?[hH]eight\s*:/.test(text));
          if (!bad) continue;
          const line = sf.getLineAndCharacterOfPosition(p.getStart()).line + 1;
          const ignored = /design-lint-ignore/.test(lines.slice(Math.max(0, line - 2), line).join('\n'));
          if (!ignored) out.push({ file: path.relative(ROOT, file), line, text: lines[line - 1].trim().slice(0, 140), why: `<${tagName(n)}> 에 높이 숫자 — 단추 · 입력 칸 높이는 종류 이름(공통 9-1)만` });
        }
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  return out;
}

export interface IconTextButton {
  file: string;
  line: number;
  kind: 'Button' | 'button';
  icon: string;
  text: string;
}

/** 아이콘 + 글자 버튼 — `<Button icon={X}>글자</Button>` · 아이콘(`{...ICON…}` 펼친 요소)을 품은 맨 `<button>` + 글자 */
export function iconTextButtons(files: string[]): IconTextButton[] {
  const out: IconTextButton[] = [];
  const textOf = (children: ts.NodeArray<ts.JsxChild>): string =>
    children
      .map((c) => {
        if (ts.isJsxText(c)) return c.text.replace(/\s+/g, ' ');
        if (ts.isJsxExpression(c) && c.expression) {
          const e = c.expression;
          if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) return e.text;
          if (ts.isJsxElement(e) || ts.isJsxSelfClosingElement(e) || ts.isJsxFragment(e)) return '';
          return `{${e.getText().replace(/\s+/g, ' ').slice(0, 40)}}`;
        }
        if (ts.isJsxElement(c)) {
          const t = tagName(c.openingElement);
          if (/^[A-Z]/.test(t) && c.children.length === 0) return '';
          return textOf(c.children);
        }
        return '';
      })
      .join('')
      .replace(/\s+/g, ' ')
      .trim();
  const iconIn = (children: ts.NodeArray<ts.JsxChild>): string | null => {
    for (const c of children) {
      if (ts.isJsxSelfClosingElement(c) && /^[A-Z]/.test(tagName(c)) && c.attributes.properties.some((p) => ts.isJsxSpreadAttribute(p) && /ICON/.test(p.expression.getText()))) return tagName(c);
      if (ts.isJsxElement(c)) {
        const inner = iconIn(c.children);
        if (inner) return inner;
      }
      if (ts.isJsxExpression(c) && c.expression) {
        let found: string | null = null;
        const v = (n: ts.Node) => {
          if (found) return;
          if (ts.isJsxSelfClosingElement(n) && /^[A-Z]/.test(tagName(n)) && n.attributes.properties.some((p) => ts.isJsxSpreadAttribute(p) && /ICON/.test(p.expression.getText()))) found = tagName(n);
          else ts.forEachChild(n, v);
        };
        v(c.expression);
        if (found) return found;
      }
    }
    return null;
  };
  for (const file of files) {
    // 아이콘 단추 부품 자신(글 없는 단추 — busy 회전 아이콘 · 아이콘 하나를 고르는 식이 글처럼 보임)은 아이콘 + 글자 단추가 아니다(v2.94.0)
    if (file.endsWith(`${path.sep}ui${path.sep}IconButton.tsx`)) continue;
    const sf = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const visit = (n: ts.Node) => {
      if (ts.isJsxElement(n)) {
        const tag = tagName(n.openingElement);
        const line = sf.getLineAndCharacterOfPosition(n.getStart()).line + 1;
        if (tag === 'Button') {
          const icon = n.openingElement.attributes.properties.find((p): p is ts.JsxAttribute => ts.isJsxAttribute(p) && p.name.getText() === 'icon');
          const text = textOf(n.children);
          if (icon && text) out.push({ file: path.relative(ROOT, file), line, kind: 'Button', icon: icon.initializer?.getText().replace(/^\{|\}$/g, '') ?? '', text });
        } else if (tag === 'button') {
          const icon = iconIn(n.children);
          const text = textOf(n.children);
          if (icon && text) out.push({ file: path.relative(ROOT, file), line, kind: 'button', icon, text });
        }
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  return out;
}

// ───────── 위험 동작 색(v2.95.2 · 공통 12절 — 주황) ─────────
/** 되돌릴 수 없는 일의 낱말 — 이 글 · 이름이 든 단추 · 메뉴 항목 · 확인 창은 위험 옵션을 쓴다 */
const DANGER_WORD = /삭제|초기화|지우기|비우기|연결 끊기/;
/** 위험 동작이 아닌 낱말 — 이것만 있는 단추 · 확인 창이 위험 옵션을 쓰면 실패(「저장하지 않고 닫기」 는 바꾼 것을 버리는 일이라 뺀다) */
const SAFE_WORD = /로그아웃|취소|(?<!저장하지 않고 )닫기|끄기|연결 해제/;
const TRASH_ICON = /^(?:TrashIcon|Trash2?|Eraser)$/;
/** 단추로 보는 태그 — `ListRemoveButton`(×)은 목록에서만 빼는 부품이라 회색 · `RemoveAllButton` 은 부품 안에서 주황 */
const BUTTON_TAG = /^(?:button|Button|IconButton|LinkButton)$/;
/** 낱말은 위험이지만 되돌릴 수 있는 곳(이름 붙은 목록 · 까닭) — `has` = 그 단추 글에 든 글 */
export const DANGER_TONE_OK: { file: string; has: string; why: string }[] = [
  { file: 'src/App.tsx', has: 'starIconOf(', why: '관심 별 켜고 끄기 — 다시 누르면 담긴다' },
  { file: 'src/components/chart/ChartToolbar.tsx', has: 'onResetView', why: '차트 확대 · 위치만 처음으로 — 지우는 것 없음' },
  { file: 'src/components/chart/PhoneChartBar.tsx', has: 'onResetView', why: '차트 확대 · 위치만 처음으로 — 지우는 것 없음' },
  { file: 'src/components/layout/Settings.tsx', has: 'clearStorage(', why: '이 브라우저 캐시만 — 서버 목록에서 다시 받는다' },
  { file: 'src/components/backtest/ConditionForm.tsx', has: 'removeMethod(', why: '실행 전 고르는 줄 하나 빼기 — 저장한 것이 없고 다시 더할 수 있음' },
];

/** 요소 안(속성 포함)의 글자 — 화면에 보이는 글 · 이름만(식 안의 문자열은 className 을 뺀다) */
function wordsOf(el: ts.JsxElement | ts.JsxSelfClosingElement): string {
  const out: string[] = [];
  const visit = (n: ts.Node) => {
    if (ts.isJsxAttribute(n) && !/^(?:label|aria-label|children)$/.test(n.name.getText())) return;
    if (ts.isJsxText(n) || ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) out.push(n.text);
    ts.forEachChild(n, visit);
  };
  visit(el);
  return out.join(' ');
}
/** 요소에 휴지통 아이콘이 있나(`icon={Trash2}` · 안에 든 `<TrashIcon>`) */
function hasTrash(el: ts.Node): boolean {
  let found = false;
  const visit = (n: ts.Node) => {
    if (ts.isIdentifier(n) && TRASH_ICON.test(n.text)) found = true;
    if (!found) ts.forEachChild(n, visit);
  };
  visit(el);
  return found;
}

/**
 * 위험 동작이 위험 옵션(`Button` danger · danger-text · `IconButton` danger · `tokens.DANGER_*` · 확인 창 `danger: true`)을 쓰는지 — 구문만 본다.
 * 거꾸로 위험 아닌 낱말(로그아웃 · 취소 · 닫기 · 끄기)만 있는 곳이 위험 옵션을 쓰면 실패.
 */
export function dangerToneHits(files: string[], program?: ts.Program): SizeHit[] {
  const out: SizeHit[] = [];
  for (const file of files) {
    const rel = path.relative(ROOT, file);
    if (rel.startsWith('src/components/ui/')) continue;
    const sf = program?.getSourceFile(file) ?? ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const lines = sf.text.split('\n');
    const hit = (n: ts.Node, why: string) => {
      const line = sf.getLineAndCharacterOfPosition(n.getStart()).line + 1;
      out.push({ file: rel, line, text: lines[line - 1].trim().slice(0, 140), why });
    };
    const judge = (n: ts.Node, words: string, trash: boolean, danger: boolean, how: string) => {
      const risky = trash || DANGER_WORD.test(words);
      if (risky && !danger && !DANGER_TONE_OK.some((o) => o.file === rel && n.getText().includes(o.has))) hit(n, `위험 동작 「${words.trim().replace(/\s+/g, ' ').slice(0, 30)}」 — ${how}`);
      if (!risky && danger && SAFE_WORD.test(words)) hit(n, '로그아웃 · 취소 · 닫기 · 끄기는 위험 동작이 아님 — 보통 단추');
    };
    const visit = (n: ts.Node) => {
      if (ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n)) {
        const open = ts.isJsxElement(n) ? n.openingElement : n;
        if (BUTTON_TAG.test(tagName(open))) {
          const attrs = open.attributes.properties.filter(ts.isJsxAttribute);
          const text = (name: string) => attrs.find((a) => a.name.getText() === name)?.initializer?.getText() ?? '';
          const flag = attrs.some((a) => a.name.getText() === 'danger' && a.initializer?.getText() !== '{false}');
          const danger = flag || /['"]danger(?:-text)?['"]/.test(text('variant')) || /\bDANGER_\w+_COLOR\b/.test(text('className'));
          judge(n, wordsOf(n), hasTrash(n), danger, 'Button danger(하나뿐인 바탕 단추) · danger-text(줄마다 · 여럿) · IconButton danger 를 쓴다');
        }
      }
      if (ts.isCallExpression(n) && n.expression.getText() === 'modal.confirm' && n.arguments[0] && ts.isObjectLiteralExpression(n.arguments[0])) {
        const prop = (name: string) => (n.arguments[0] as ts.ObjectLiteralExpression).properties.find((p): p is ts.PropertyAssignment => ts.isPropertyAssignment(p) && p.name.getText() === name)?.initializer.getText() ?? '';
        judge(n, prop('confirmText'), false, prop('danger') === 'true', '확인 창에 danger: true 를 준다');
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  return out;
}
