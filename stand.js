// 画廊の「treasures:」の一覧に、今の島の台を映す。
// 台にある物は今までの明るさのまま、まだの物は暗くする。数字も文字も足さない。
// 使い方：<script type="module">import { follow } from './stand.js'; follow();</script>
// 記録が読めない時は何もしない（6つとも明るい、今までの一覧のまま）。

const ISLAND = '/ray-island-view/';
const names = () => [...document.querySelectorAll('[data-treasure]')];

// ids：台にある宝物の番号（t001〜t006）。仕込み品（d001 など）は一覧に無いので、数えない
export function show(ids) {
  for (const name of names()) name.classList.toggle('unlit', !ids.includes(name.dataset.treasure));
}

// 島の画面と同じ部品（playback.js）で同じ記録を読むので、約11分遅れの時刻もそろう
export async function follow(island = ISLAND) {
  const first = names()[0];
  if (!first) return;
  await near(first);
  let playback, samples = [], asked = -Infinity;
  try { playback = await import(island + 'playback.js'); } catch (_) { return; }

  async function load() {
    asked = performance.now();
    const response = await fetch(`${island}track.json?at=${Date.now()}`, { cache: 'no-store' });
    if (!response.ok) return;
    const next = playback.expandTrack(await response.json());
    if (next.length) samples = next;
  }
  async function tick() {
    if (document.hidden) return;
    try {
      let now = playback.stateAt(samples, Date.now() / 1000);
      // 手元の記録が尽きた時だけ読み直す（多くても1分に1回）
      if (now.status && performance.now() - asked > 60000) { await load(); now = playback.stateAt(samples, Date.now() / 1000); }
      if (now.sample) show(now.sample.dt.map(([id]) => id));
    } catch (_) { /* 読めない間は、今の見た目のまま */ }
  }
  await tick();
  setInterval(tick, 10000);
}

// 一覧が近づくまで待つ（島の読み込みを遅らせない）
const near = (element) => new Promise((go) => {
  if (!window.IntersectionObserver) return go();
  const io = new IntersectionObserver((seen) => { if (seen.some((s) => s.isIntersecting)) { io.disconnect(); go(); } }, { rootMargin: '50% 0px' });
  io.observe(element);
});
