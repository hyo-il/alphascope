/**
 * 그림 크기 · 출처 · 홈 화면 아이콘 시험(`npm run imagesize:test` · v2.95.0 · `공통_화면부품.md` 11절 · `공통_화면틀.md` 9절) — 빠른 검사에서 늘 돈다.
 *   1 `src` · `public` 의 그림 파일: 아이콘 SVG 2KB · 그림 SVG 30KB · PNG · WebP · JPG 100KB 까지
 *     아이콘 = 파일 이름이 `favicon` · `icon` · `apple-touch-icon` 으로 시작하거나 `icons/` 폴더 안 · 나머지는 그림(`docs/rules/design.md` 「그림 파일」)
 *   2 SVG 안에 사진을 통째로 넣지 않음(`<image href="data:`)
 *   3 파일마다 `docs/그림_출처.md` 에 한 줄
 *   4 아이콘 다섯 크기(16 · 32 · 180 · 192 · 512)가 있고 `index.html` · `manifest.webmanifest` 가 가리킴
 * 검사가 실제로 잡는지 임시 폴더의 가짜 파일로 함께 본다.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = '') {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? ` — ${detail}` : ''}`);
}

const KB = 1024;
const IMAGE = /\.(svg|png|webp|jpe?g|gif|avif)$/i;
function images(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? images(p) : IMAGE.test(e.name) ? [p] : [];
  });
}
function limitOf(file: string): number {
  if (!/\.svg$/i.test(file)) return 100 * KB;
  const icon = /^(favicon|icon|apple-touch-icon)/.test(path.basename(file)) || file.split(path.sep).includes('icons');
  return (icon ? 2 : 30) * KB;
}
function badImages(files: string[]): string[] {
  return files.flatMap((f) => {
    const size = fs.statSync(f).size;
    const out: string[] = [];
    if (size > limitOf(f)) out.push(`${path.basename(f)} ${size} > ${limitOf(f)}`);
    if (/\.svg$/i.test(f) && /<image[^>]+href\s*=\s*["']data:/i.test(fs.readFileSync(f, 'utf8'))) out.push(`${path.basename(f)} 안에 사진(data:)`);
    return out;
  });
}

const files = ['src', 'public'].flatMap((d) => images(path.join(root, d)));
const bad = badImages(files);
check(`그림 파일 ${files.length}개 — 크기 한도 안 · SVG 안 사진 0`, files.length > 0 && !bad.length, bad.join(' · '));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'alphascope-image-'));
try {
  fs.mkdirSync(path.join(tmp, 'icons'));
  const put = (name: string, text: string) => fs.writeFileSync(path.join(tmp, name), text);
  put('icon-big.svg', 'x'.repeat(2 * KB + 1));
  put('icons/star.svg', 'x'.repeat(2 * KB + 1));
  put('empty.svg', 'x'.repeat(30 * KB)); // 한도 꼭 맞음 — 걸리지 않음
  put('empty-big.svg', 'x'.repeat(30 * KB + 1));
  put('photo.png', 'x'.repeat(100 * KB + 1));
  put('hidden.svg', '<svg><image width="1" href="data:image/png;base64,AA"/></svg>');
  const got = badImages(images(tmp)).map((x) => x.split(' ')[0]).sort().join();
  check('가짜 파일 — 큰 아이콘 둘 · 큰 그림 · 큰 PNG · 안에 사진 든 SVG 를 잡고 한도 안은 통과', got === 'empty-big.svg,hidden.svg,icon-big.svg,photo.png,star.svg', got);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

const source = fs.readFileSync(path.join(root, 'docs/그림_출처.md'), 'utf8');
const missing = files.map((f) => path.relative(root, f)).filter((f) => !source.includes(`\`${f}\``));
check('그림 파일마다 `docs/그림_출처.md` 에 한 줄', !missing.length, missing.join(' · '));

/** PNG 머리의 폭 · 높이 */
const pngSize = (f: string) => {
  const b = fs.readFileSync(f);
  return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`;
};
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'public/manifest.webmanifest'), 'utf8')) as { name: string; short_name: string; display: string; start_url: string; icons: { src: string; sizes: string }[] };
const icons: [number, string, boolean][] = [
  [16, 'icon-16.png', html.includes('href="/icon-16.png"')],
  [32, 'favicon-32.png', html.includes('href="/favicon-32.png"')],
  [180, 'apple-touch-icon.png', html.includes('rel="apple-touch-icon" href="/apple-touch-icon.png"')],
  ...[192, 512].map((n): [number, string, boolean] => [n, `icon-${n}.png`, manifest.icons.some((i) => i.src === `/icon-${n}.png` && i.sizes === `${n}x${n}`)]),
];
const wrong = icons.filter(([n, f, linked]) => !linked || pngSize(path.join(root, 'public', f)) !== `${n}x${n}`).map(([n]) => n);
check('홈 화면 아이콘 다섯 크기(16 · 32 · 180 · 192 · 512) — 파일 · 연결', !wrong.length, wrong.join(' · '));
check(
  '홈 화면 앱 정보 — 이름 · 전체 화면 · 시작 주소 · 바탕색',
  !!manifest.name && !!manifest.short_name && manifest.display === 'standalone' && manifest.start_url === '/' && ['rel="manifest"', 'apple-mobile-web-app-title', 'apple-mobile-web-app-capable', 'name="theme-color"'].every((x) => html.includes(x)),
);

console.log(`\n그림 — 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
