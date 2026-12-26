// 静的な本文のテスト: works.js の全作品の題名と作品解説が、書き出した HTML に入っていること。
// 使い方: node tools/render-static.test.mjs （render-static.mjs の実行後に行う）
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const sandbox = { window: {} };
vm.createContext(sandbox);
vm.runInContext(readFileSync(join(root, 'works.js'), 'utf8'), sandbox);
const WORKS = sandbox.window.WORKS;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

let failures = 0;
for (const file of ['index.html', 'oils/index.html', 'work.html']) {
  const t = readFileSync(join(root, file), 'utf8');
  for (const w of WORKS.filter((x) => x.room === 'oils')) {
    for (const needle of [w.title_en, w.title_ja, w.medium_en, w.medium_ja]) {
      if (!t.includes(esc(needle))) { console.log(`FAIL ${file}: missing ${needle}`); failures++; }
    }
    for (const lang of ['en', 'ja']) {
      for (const [q, a] of w[`interview_${lang}`] || []) {
        if (!t.includes(esc(q))) { console.log(`FAIL ${file}: missing Q ${q}`); failures++; }
        if (!t.includes(esc(a))) { console.log(`FAIL ${file}: missing A ${a.slice(0, 40)}...`); failures++; }
      }
    }
    if (!t.includes(`alt="${esc(w.alt_en || w.title_en)}"`)) { console.log(`FAIL ${file}: missing alt for ${w.id}`); failures++; }
  }
}

// 作品ごとのページ: 自分の作品だけが載り、固有の title・canonical・構造化データを持つこと
const SITE = 'https://hiroceno-lab.github.io';
const oils = WORKS.filter((x) => x.room === 'oils');
for (const w of oils) {
  const file = `works/${w.id}/index.html`;
  const t = readFileSync(join(root, file), 'utf8');
  const must = [`<title>${esc(w.title_en)} — Oil Painting by Hiroceno</title>`, `<link rel="canonical" href="${SITE}/works/${w.id}/">`,
    '"@type":"VisualArtwork"', `window.WORK_ID="${w.id}"`, '<base href="/">', esc(w.medium_ja), `alt="${esc(w.alt_en || w.title_en)}"`];
  for (const [q, a] of [...(w.interview_en || []), ...(w.interview_ja || [])]) must.push(esc(q), esc(a));
  for (const m of must) if (!t.includes(m)) { console.log(`FAIL ${file}: missing ${m.slice(0, 50)}`); failures++; }
  for (const o of oils) if (o.id !== w.id && t.includes(esc(o.title_ja))) { console.log(`FAIL ${file}: contains other work ${o.id}`); failures++; }
  if (t.includes('noindex') || t.includes('redirect:works')) { console.log(`FAIL ${file}: has noindex/redirect`); failures++; }
  if (w.video_url && !t.includes(esc(w.video_url))) { console.log(`FAIL ${file}: missing video_url`); failures++; }
  if (!w.video_url && t.includes('youtu.be')) { console.log(`FAIL ${file}: unexpected youtu.be`); failures++; }
}
// 絵の説明ページとの行き来（way.js）が、3種類のページで読まれていること。説明ページの戻るリンクに印（data-back）があること
for (const [file, src] of [['index.html', 'way.js'], ['oils/index.html', '../way.js'], ['work.html', 'way.js'], ...oils.map((w) => [`works/${w.id}/index.html`, 'way.js'])]) {
  const t = readFileSync(join(root, file), 'utf8');
  if (!t.includes(`<script src="${src}"></script>`)) { console.log(`FAIL ${file}: missing ${src}`); failures++; }
  if (file.startsWith('work') && t.split('<a data-back href="./">').length !== 3) { console.log(`FAIL ${file}: data-back links`); failures++; }
  if (!file.startsWith('work') && !t.includes('Way.place()')) { console.log(`FAIL ${file}: missing Way.place()`); failures++; }
}
const wh = readFileSync(join(root, 'work.html'), 'utf8');
if (!wh.includes('noindex') || !wh.includes('redirect:works')) { console.log('FAIL work.html: missing noindex/redirect'); failures++; }
const sm = readFileSync(join(root, 'sitemap.xml'), 'utf8');
for (const w of oils) if (!sm.includes(`${SITE}/works/${w.id}/`)) { console.log(`FAIL sitemap: missing ${w.id}`); failures++; }
for (const p of ['moji-no-shima/', 'moji-no-shima/en/']) if (!sm.includes(`<loc>${SITE}/${p}</loc>`)) { console.log(`FAIL sitemap: missing ${p}`); failures++; }
if (!readFileSync(join(root, 'robots.txt'), 'utf8').includes(`Sitemap: ${SITE}/sitemap.xml`)) { console.log('FAIL robots.txt'); failures++; }
if (failures) { console.log(`render-static test: ${failures} FAILURES`); process.exit(1); }
console.log('render-static test: PASS (index, oils, work.html, works/<id>/, sitemap.xml, robots.txt)');
