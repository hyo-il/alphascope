/**
 * `popupscroll:test`(v2.92.9) 시험 틀 — 시험이 띄운 Vite 화면 안에서 `import()` 로 불러 공용 창(`ui/Dialog` · `ui/SideNavDialog`)을 바로 띄운다.
 * 앱과 같은 모듈을 쓴다. 앱 코드는 이 파일을 쓰지 않는다.
 * (.js 인 까닭: `scripts/` 는 서버 타입 검사(tsconfig.node.json — DOM · JSX 없음)에 들어간다)
 */
import { createElement as h, useState } from 'react';
import { createRoot } from 'react-dom/client';
import Dialog from '/src/components/ui/Dialog.tsx';
import SideNavDialog from '/src/components/ui/SideNavDialog.tsx';
import { useUiStore } from '/src/store/uiStore.ts';

let root = null;
let host = null;

function mount(node) {
  unmount();
  host = document.createElement('div');
  document.getElementById('root').append(host);
  root = createRoot(host);
  root.render(node);
}

export function unmount() {
  root?.unmount();
  host?.remove();
  root = null;
  host = null;
}

const lines = (n) => Array.from({ length: n }, (_, i) => h('p', { key: i, className: 'py-2 text-xs' }, `시험 줄 ${i + 1}`));

/** 크기 하나 · 긴 몸(long)이면 줄 120 */
export function mountDialog({ size, long = false }) {
  mount(h(Dialog, { title: `시험 창 ${size}`, size, onClose: unmount, bodyClassName: 'p-4' }, h('div', { 'data-testid': 'harness-body' }, long ? lines(120) : lines(2))));
}

/** 설정 모양(왼쪽 묶음 · 오른쪽 따로 스크롤) — 묶음마다 내용 길이가 다르다 */
function SettingsLike() {
  const [value, setValue] = useState('short');
  return h(SideNavDialog, {
    title: '시험 설정',
    navLabel: '시험 설정 묶음',
    value,
    onChange: setValue,
    onClose: unmount,
    items: [
      { id: 'short', label: '짧은 묶음', content: h('div', { className: 'p-4' }, lines(2)) },
      { id: 'long', label: '긴 묶음', content: h('div', { className: 'p-4' }, lines(120)) },
    ],
  });
}
export function mountSettings() {
  mount(h(SettingsLike));
}

/** 앱 확인 창(`modal.confirm` 과 같은 길 — 앱 루트의 `ModalHost`) */
export function openConfirm() {
  useUiStore.getState().openModal({ title: '시험 확인', message: '확인 창 폭을 잽니다', onConfirm: () => {} });
}

/** 알림 한 줄(토스트) */
export function pushToasts(n) {
  for (let i = 0; i < n; i++) useUiStore.getState().pushToast({ type: 'info', message: `시험 알림 ${i + 1}` });
}
