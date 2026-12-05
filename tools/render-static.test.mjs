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
    if (!t.includes(`alt="${esc(w.title_en)}"`)) { console.log(`FAIL ${file}: missing alt for ${w.id}`); failures++; }
  }
}
if (failures) { console.log(`render-static test: ${failures} FAILURES`); process.exit(1); }
console.log('render-static test: PASS (all titles, mediums, interviews and alts present in index.html, oils/index.html, work.html)');
