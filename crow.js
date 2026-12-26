/*
  クロウと灯り 1.2（2026-12-26）
  カーソルが小さな灯りになり、黒猫のクロウがそれを追いかける。灯りが絵の中へ消えると、絵の前に座って待つ。

  使い方   : <script src="crow.js" defer></script> を1行足す。data-when="#file" を付けると、その場所が見え始めてから動き出す。
             ページに [data-crow=state] のボタンがあれば、今の様子を書き、押すと眠る・起きる。
  守ること : 島（.island）が画面にある間は出さない。絵の上には1画素も描かない。クリックは全部ページへ通す。休む時は文字に重ならない場所を選ぶ。
             「動きを減らす」設定の人には、眠っている姿だけを見せる。WebGL2 が無い端末では何も出さない。
  素材     : 画像・3Dモデル・外部ライブラリは使っていない。形も毛並みも動きも、このファイルの中で作る。
*/
(() => {
'use strict';
const TAG = document.currentScript;
// ───────────────────────── 1. 計算の道具
const { sin, cos, abs, min, max, sqrt, hypot, atan2, acos, asin, exp, floor, round, pow, PI, sign } = Math;
const TAU = PI * 2, DEG = PI / 180;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
const ramp = (a, b, v) => smooth((v - a) / (b - a));
const damp = (v, to, half, dt) => to + (v - to) * pow(2, -dt / half);        // half 秒で差が半分になる
const wrapA = (a) => { a = (a + PI) % TAU; return a < 0 ? a + PI : a - PI; };
const toward = (v, to, step) => v + clamp(to - v, -step, step);
// ベクトル
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const mad = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mixV = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const dist = (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// 回転（四元数）
const qAxis = (x, y, z, a) => { const s = sin(a / 2); return [x * s, y * s, z * s, cos(a / 2)]; };
const qMul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qRot = (q, v) => {
  const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
};
const qYPR = (yaw, pitch, roll) => qMul(qMul(qAxis(0, 1, 0, yaw), qAxis(1, 0, 0, -pitch)), qAxis(0, 0, 1, roll)); // pitch は上向きが正
const qSlerp = (a, b, t) => {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1;
  if (d < 0) { d = -d; s = -1; }
  let u = 1 - t, v = t;
  if (d < 0.9995) { const o = acos(d), k = 1 / sin(o); u = sin(u * o) * k; v = sin(v * o) * k; }
  const q = [a[0] * u + b[0] * v * s, a[1] * u + b[1] * v * s, a[2] * u + b[2] * v * s, a[3] * u + b[3] * v * s];
  const l = hypot(...q); return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
};
const qMat = (q) => { const [x, y, z, w] = q; return [
  1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
  2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
  2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]; };
// 向き d と横向き s から作る座標軸（列ベクトル：横・向き・前）
const frame = (d, s) => { const x = norm(mad(s, d, -dot(s, d))), z = cross(x, d); return [x[0], d[0], z[0], x[1], d[1], z[1], x[2], d[2], z[2]]; };
const mulMT = (a, b) => { const o = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o.push(a[r * 3] * b[c * 3] + a[r * 3 + 1] * b[c * 3 + 1] + a[r * 3 + 2] * b[c * 3 + 2]); return o; }; // a × bの転置
// ばね（臨界減衰に近い2次の追従）。s = {v: 値, d: 速さ}
const spring = (s, to, freq, dt, zeta = 1) => {
  const w = TAU * freq, n = max(1, Math.ceil(dt * w * 1.2)), h = dt / n;
  for (let i = 0; i < n; i++) { s.d += (w * w * (to - s.v) - 2 * zeta * w * s.d) * h; s.v += s.d * h; }
  return s.v;
};
// 種つきの乱数（動作確認で同じ動きを再現するため）
const makeRandom = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// ───────────────────────── 2. 体の彫刻
// 単位は cm。+x＝クロウの左、+y＝上、+z＝前。素材ファイルは使わず、丸い塊をなめらかにつないだ形から面を起こす。
const BONES = ['pelvis', 's1', 's2', 's3', 'chest', 'n1', 'n2', 'head', 'jaw', 'earL', 'earR', 'scL', 'scR', 'uaL', 'uaR', 'faL', 'faR', 'pwL', 'pwR', 'fdL', 'fdR',
  'thL', 'thR', 'shL', 'shR', 'mtL', 'mtR', 'hdL', 'hdR', ...Array.from({ length: 14 }, (_, i) => 't' + i)];
const B = Object.fromEntries(BONES.map((n, i) => [n, i]));
// 立ち姿での関節の位置（左側。右は x を反転）
const J = {
  pelvis: [0, 20.0, -10.5], s1: [0, 20.7, -6.2], s2: [0, 20.6, -1.9], s3: [0, 20.0, 2.4], chest: [0, 19.7, 6.6], n1: [0, 20.6, 9.6], n2: [0, 23.6, 12.3], head: [0, 26.4, 14.0], jaw: [0, 25.6, 17.0],
  ear: [2.45, 30.1, 15.7], sc: [2.5, 21.6, 5.6], ua: [3.3, 16.4, 9.2], fa: [3.5, 11.4, 5.4], pw: [3.25, 3.7, 6.7], fd: [3.25, 1.35, 8.0],
  th: [2.9, 18.2, -11.0], sh: [3.7, 12.3, -6.9], mt: [3.4, 6.9, -13.6], hd: [3.4, 1.35, -12.2], tail: [0, 19.9, -14.6], tailDir: norm([0, -0.12, -1]), tailLen: 27.5,
};
const TAILN = 14, TSEG = J.tailLen / TAILN;
const mir = (p) => [-p[0], p[1], p[2]];

// 塊の一覧。左右対称なので左半分だけ書き、|x| で評価する。
// c: カプセル [a, b, 半径a, 半径b]  e: 楕円体 [中心, 半径, 前後の傾き(度)]  k: 前の塊とのなじみ幅
// b: 動きを決める骨 [始点の骨, 終点の骨]  f: 毛の流れ  l: 毛の長さ(cm)
const TORSO = 1, back = [0, -0.12, -1];
const CLAY = [
  { e: [[0, 17.5, 4.2], [4.35, 5.6, 7.6], 4], k: 0, g: TORSO, f: back, l: 0.75 },            // 胸郭
  { e: [[0, 16.9, 9.0], [3.7, 4.3, 3.6], 0], k: 3.0, g: TORSO, f: [0, -1, -0.2], l: 0.9 },     // 胸の前
  { c: [[0, 18.0, 0], [0, 18.6, -7.5], 4.55, 4.35], k: 3.0, g: TORSO, f: back, l: 0.75 },      // 胴
  { e: [[0, 16.2, -3.2], [3.9, 3.7, 6.4], -4], k: 3.0, g: TORSO, f: [0, -0.5, -1], l: 0.95 },  // 腹
  { e: [[0, 18.5, -10.8], [4.5, 4.7, 5.0], 0], k: 3.0, g: TORSO, f: back, l: 0.8 },            // 腰
  { c: [[0, 19.7, -13.0], [0, 19.6, -17.2], 2.6, 1.5], k: 2.2, b: ['pelvis', 't0'], f: back, l: 0.8 },    // 尾の付け根
  { e: [[2.2, 20.7, 6.2], [1.7, 3.0, 3.0], 12], k: 2.0, b: ['sc', 'sc'], f: [0, -0.8, -0.7], l: 0.65 }, // 肩甲骨
  { c: [[0, 19.0, 8.6], [0, 25.4, 13.6], 4.1, 3.35], k: 2.6, b: ['n1', 'n2'], f: [0, -0.8, -0.6], l: 0.9 }, // 首
  // 前足
  { c: [J.ua, J.fa, 2.55, 1.75], k: 2.2, b: ['ua', 'ua'], f: [0, -1, -0.4], l: 0.55 },
  { c: [J.fa, J.pw, 1.72, 1.12], k: 0.9, b: ['fa', 'fa'], f: [0, -1, 0], l: 0.35 },
  { c: [J.pw, J.fd, 1.15, 1.2], k: 0.7, b: ['pw', 'pw'], f: [0, -1, 0.3], l: 0.18 },
  { e: [[3.25, 1.25, 8.9], [1.5, 1.2, 1.75], 0], k: 0.7, b: ['fd', 'fd'], f: [0, -0.2, 1], l: 0.14 },
  // 後ろ足
  { e: [[2.75, 16.4, -10.4], [2.75, 5.4, 4.6], -24], k: 2.6, b: ['th', 'th'], f: [0, -1, -0.5], l: 0.7 },
  { c: [[3.2, 14.6, -9.0], J.sh, 3.0, 2.15], k: 1.8, b: ['th', 'th'], f: [0, -1, -0.3], l: 0.6 },
  { c: [J.sh, J.mt, 2.1, 1.12], k: 1.1, b: ['sh', 'sh'], f: [0, -1, -0.5], l: 0.45 },
  { c: [J.mt, J.hd, 1.12, 1.05], k: 0.6, b: ['mt', 'mt'], f: [0, -1, 0.1], l: 0.2 },
  { e: [[3.4, 1.2, -11.1], [1.4, 1.15, 1.95], 0], k: 0.7, b: ['hd', 'hd'], f: [0, -0.2, 1], l: 0.14 },
];
// 頭（別の細かい格子で起こす）。首の付け根は体と同じ塊を使い、重なりをなじませる
const HEAD = [
  { c: [[0, 19.0, 8.6], [0, 25.4, 13.6], 4.1, 3.35], k: 0, b: ['n1', 'n2'], f: [0, -0.8, -0.6], l: 0.9 },
  { e: [[0, 27.5, 16.2], [4.15, 3.75, 4.3], 0], k: 1.8, b: ['head', 'head'], f: [0, 0.1, -1], l: 0.34 },         // 頭蓋
  { e: [[2.35, 26.1, 17.2], [2.25, 2.25, 2.5], 0], k: 1.4, b: ['head', 'head'], f: [0.5, -0.4, -1], l: 0.42 },    // 頬
  { c: [[0, 28.3, 18.6], [0, 26.5, 20.9], 1.5, 0.82], k: 1.3, b: ['head', 'head'], f: [0, 0.6, -1], l: 0.12 },     // 鼻すじ
  { e: [[0.82, 25.5, 20.35], [1.12, 0.98, 1.12], 0], k: 0.8, b: ['head', 'head'], f: [0.7, -0.2, -0.7], l: 0.14 }, // 口もと
  { e: [[1.75, 28.75, 18.7], [1.5, 0.9, 1.25], 0], k: 1.0, b: ['head', 'head'], f: [0.2, 0.6, -1], l: 0.2 },       // 眉
];
const JAW = { e: [[0, 24.55, 19.0], [1.55, 0.95, 2.1], 0], k: 0.8, b: ['jaw', 'jaw'], f: [0, -0.3, -1], l: 0.22 };
const EYE = { p: [1.92, 27.35, 18.62], r: 1.5, yaw: 17 * DEG, pitch: 4 * DEG };

const primD = (q, x, y, z) => {
  if (q.c) {
    const [a, b, ra, rb] = q.c, bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
    const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)); q.t = t;
    return sqrt((px - bx * t) ** 2 + (py - by * t) ** 2 + (pz - bz * t) ** 2) - (ra + (rb - ra) * t);
  }
  const [c, r, tilt] = q.e; let px = x - c[0], py = y - c[1], pz = z - c[2]; q.t = 0;
  if (tilt) { const s = q.s ??= sin(tilt * DEG), o = q.o ??= cos(tilt * DEG), yy = py * o + pz * s; pz = pz * o - py * s; py = yy; }
  const a = px / r[0], b = py / r[1], d = pz / r[2], k0 = sqrt(a * a + b * b + d * d), k1 = sqrt((a / r[0]) ** 2 + (b / r[1]) ** 2 + (d / r[2]) ** 2);
  return k0 < 1e-6 ? -min(r[0], r[1], r[2]) : k0 * (k0 - 1) / k1;
};
const field = (list, cut) => (x, y, z) => {
  x = abs(x); let d = 1e9;
  for (const q of list) {
    const e = primD(q, x, y, z), k = q.k;
    if (!k || abs(d - e) >= k) d = min(d, e); else { const h = (k - abs(d - e)) / k; d = min(d, e) - h * h * k * 0.25; }
  }
  return cut ? cut(d, x, y, z) : d;
};
// 目のくぼみを浅く彫る
const headCut = (d, x, y, z) => { const e = hypot(x - EYE.p[0], y - EYE.p[1], z - EYE.p[2] - 0.95) - 1.40, k = 1.0, a = -e, h = max(k - abs(d - a), 0) / k; return max(d, a) + h * h * k * 0.25; };

// 面を起こす（surface nets）。左右対称の格子で、出来た点を形の表面へ寄せる
function* netMesh(f, lo, hi, cell, keep) {
  const nx = 2 * Math.ceil(hi[0] / cell) + 1, ny = Math.ceil((hi[1] - lo[1]) / cell) + 1, nz = Math.ceil((hi[2] - lo[2]) / cell) + 1;
  const x0 = -((nx - 1) / 2) * cell, F = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k), mid = (nx - 1) / 2;
  for (let k = 0; k < nz; k++) { for (let j = 0; j < ny; j++) for (let i = 0; i <= mid; i++) { const v = f(x0 + i * cell, lo[1] + j * cell, lo[2] + k * cell); F[id(i, j, k)] = v; F[id(nx - 1 - i, j, k)] = v; } if (k % 6 === 0) yield; }
  const idx = new Int32Array(nx * ny * nz).fill(-1), P = [], T = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = []; let neg = 0; for (let c = 0; c < 8; c++) { const w = F[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]; v.push(w); if (w < 0) neg++; }
    if (!neg || neg === 8) continue; let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of E) if ((v[a] < 0) !== (v[b] < 0)) { const t = v[a] / (v[a] - v[b]); sx += lerp(a & 1, b & 1, t); sy += lerp((a >> 1) & 1, (b >> 1) & 1, t); sz += lerp(a >> 2, b >> 2, t); n++; }
    idx[id(i, j, k)] = P.length / 3; P.push(x0 + (i + sx / n) * cell, lo[1] + (j + sy / n) * cell, lo[2] + (k + sz / n) * cell);
  }
  yield;
  const quad = (a, b, c, d, flip) => { if (min(a, b, c, d) < 0) return; if (keep && !(keep(P, a) || keep(P, b) || keep(P, c) || keep(P, d))) return; flip ? T.push(a, c, b, b, c, d) : T.push(a, b, c, b, d, c); };
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const s = F[id(i, j, k)] < 0;
    if (j && k && s !== F[id(i + 1, j, k)] < 0) quad(idx[id(i, j - 1, k - 1)], idx[id(i, j, k - 1)], idx[id(i, j - 1, k)], idx[id(i, j, k)], !s);
    if (i && k && s !== F[id(i, j + 1, k)] < 0) quad(idx[id(i - 1, j, k - 1)], idx[id(i, j, k - 1)], idx[id(i - 1, j, k)], idx[id(i, j, k)], s);
    if (i && j && s !== F[id(i, j, k + 1)] < 0) quad(idx[id(i - 1, j - 1, k)], idx[id(i, j - 1, k)], idx[id(i - 1, j, k)], idx[id(i, j, k)], !s);
  }
  yield;
  const N = new Float32Array(P.length), h = 0.06, n = P.length / 3;
  for (let i = 0; i < n; i++) {
    for (let it = 0; it < 2; it++) {
      const [x, y, z] = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], d = f(x, y, z);
      const g = norm([f(x + h, y, z) - f(x - h, y, z), f(x, y + h, z) - f(x, y - h, z), f(x, y, z + h) - f(x, y, z - h)]);
      if (it === 0) { const m = clamp(d, -cell * 0.6, cell * 0.6); P[i * 3] -= g[0] * m; P[i * 3 + 1] -= g[1] * m; P[i * 3 + 2] -= g[2] * m; } else N.set(g, i * 3);
    }
    if (i % 900 === 899) yield;
  }
  return { P, N, T };
}

// 出来た面に、骨の重み・毛の流れ・くぼみの暗さを付けて、1つの網にまとめる
function* sculpt() {
  const M = { pos: [], nor: [], bone: [], wei: [], fur: [], ao: [], tri: [] };
  const spine = ['pelvis', 's1', 's2', 's3', 'chest'];
  const put = (p, n, w, flow, l, ao) => {
    const top = Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, 4), s = top.reduce((a, b) => a + b[1], 0) || 1;
    M.pos.push(...p); M.nor.push(...n); for (let i = 0; i < 4; i++) { M.bone.push(top[i] ? +top[i][0] : 0); M.wei.push(top[i] ? top[i][1] / s : 0); }
    M.fur.push(...norm(flow), l); M.ao.push(ao);
  };
  const sideBone = (n, x) => B[n in B ? n : n + (x >= 0 ? 'L' : 'R')];
  const paint = (mesh, list, f, all) => {
    const base = M.pos.length / 3, { P, N, T } = mesh, used = new Int32Array(P.length / 3).fill(-1); let c = 0;
    for (const i of T) if (used[i] < 0) used[i] = c++;
    const order = []; used.forEach((u, i) => { if (u >= 0) order[u] = i; });
    for (const i of order) {
      const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], n = [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]], x = abs(p[0]), D = list.map((q) => [primD(q, x, p[1], p[2]), q, q.t]), m = min(...D.map((d) => d[0]));
      const w = {}, flow = [0, 0, 0]; let l = 0, sum = 0;
      for (const [d, q, t] of D) {
        const g = exp(-(d - m) / (q.g ? 1.0 : 0.75)); if (g < 0.02) continue; sum += g; l += q.l * g; const s = p[0] < 0 ? -1 : 1; flow[0] += q.f[0] * s * g; flow[1] += q.f[1] * g; flow[2] += q.f[2] * g;
        if (q.g) { // 胴は、背骨の上の位置でなめらかに受け持ちを分ける
          const zs = spine.map((b) => J[b][2]), z = p[2] - 2.1; let k = 0; while (k < 3 && z > zs[k + 1]) k++; const u = smooth((z - zs[k]) / (zs[k + 1] - zs[k]));
          w[B[spine[k]]] = (w[B[spine[k]]] || 0) + g * (1 - u); w[B[spine[k + 1]]] = (w[B[spine[k + 1]]] || 0) + g * u;
        } else { const a = sideBone(q.b[0], p[0]), b = sideBone(q.b[1], p[0]), u = ramp(0.3, 0.75, t); w[a] = (w[a] || 0) + g * (1 - u); w[b] = (w[b] || 0) + g * u; }
      }
      let ao = 1; for (const [s, k] of [[0.8, 0.5], [1.8, 0.3], [3.6, 0.2]]) ao -= k * clamp((s - all(...mad(p, n, s))) / s);
      put(p, n, w, flow, l / sum, clamp(ao, 0.12, 1));
    }
    for (const i of T) M.tri.push(base + used[i]);
  };
  const fb = field(CLAY), fh = field(HEAD, headCut), fj = field([JAW]), all = (x, y, z) => min(fb(x, y, z), fh(x, y, z), fj(x, y, z));
  // 体：首の途中まで。頭：首の途中から
  const neckCut = (P, i, s) => ((P[i * 3 + 1] - 22.6) * 0.8 + (P[i * 3 + 2] - 11.3) * 0.6) * s;
  const mb = yield* netMesh(fb, [0, -0.6, -18.6], [7.4, 27, 14], 0.62, (P, i) => neckCut(P, i, 1) < 0.5); paint(mb, CLAY, fb, all); yield;
  const mh = yield* netMesh(fh, [0, 20.6, 8.0], [5.4, 32.2, 22.6], 0.36, (P, i) => neckCut(P, i, 1) > -0.5); paint(mh, HEAD, fh, all); yield;
  const mj = yield* netMesh(fj, [0, 23, 16], [2.2, 26, 22], 0.34); paint(mj, [JAW], fj, all); yield;
  // 尾：輪を連ねた管
  { const base = M.pos.length / 3, R = 12, S = 30, d = J.tailDir, up = norm(cross(d, [1, 0, 0]));
    for (let s = 0; s <= S; s++) for (let r = 0; r < R; r++) {
      const v = s / S, a = r / R * TAU, tip = sqrt(clamp((1 - v) / 0.05)), rad = (1.42 - 0.5 * v + 0.16 * sin(v * PI)) * min(1, tip) + 0.02, n = add(mul([1, 0, 0], cos(a)), mul(up, sin(a)));
      const c = mad(J.tail, d, J.tailLen * v), q = v * TAILN - 0.5, k = clamp(floor(q), 0, TAILN - 1), u = clamp(q - k), w = { [B.t0 + k]: 1 - u }; if (k + 1 < TAILN) w[B.t0 + k + 1] = u; if (v < 0.06) w[B.pelvis] = 1 - v / 0.06;
      put(mad(c, n, rad), norm(mad(n, d, v > 0.95 ? (v - 0.95) * 30 : 0)), w, d, 0.85 - 0.2 * v, 0.95);
    }
    for (let s = 0; s < S; s++) for (let r = 0; r < R; r++) { const a = base + s * R + r, b = base + s * R + (r + 1) % R; M.tri.push(a, b, a + R, b, b + R, a + R); }
  }
  // 耳：根元が半円に巻いた、先のとがった筒（どの向きから見ても幅がある）
  for (const s of [1, -1]) {
    const A = norm([0.42, 1, -0.06]), Fw = norm([0.95, 0.05, 1]), S = norm(cross(A, Fw)), F2 = cross(S, A), H = 5.0, nu = 10, nv = 9, fix = (v) => [v[0] * s, v[1], v[2]], bone = { [s > 0 ? B.earL : B.earR]: 1 };
    const pt = (u, v, side) => { const w = 2.15 * pow(max(0, 1 - v), 0.80) * (1 + 0.55 * v) + 0.05, a = u * 1.72, th = (0.42 * (1 - u ** 4) + 0.06) * (1 - 0.6 * v) * (side ? 1 : 0); let p = mad(J.ear, A, H * v - 0.7 + 0.55 * u * u * (1 - v)); p = mad(p, S, (w + th) * sin(a)); return mad(p, F2, -(w * 0.80 + th) * cos(a) + 0.30 + 0.25 * v); };
    for (const side of [0, 1]) {
      const base = M.pos.length / 3;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const u = i / nu * 2 - 1, v = lerp(-0.12, 1, j / nv), e = 0.02, p = pt(u, v, side), du = sub(pt(u + e, v, side), pt(u - e, v, side)), dv = sub(pt(u, min(1, v + e), side), pt(u, v - e, side)), out = add(mul(S, sin(u * 1.72)), mul(F2, -cos(u * 1.72))); let n = norm(cross(du, dv)); if ((dot(n, out) < 0) !== !side) n = mul(n, -1);
        const w = v < 0.12 ? { ...bone, [B.head]: 1.2 * (1 - v / 0.12) } : bone; put(fix(p), fix(n), w, fix(A), side ? 0.20 : 0.12, side ? 0.95 : 0.30 + 0.45 * v + 0.25 * u * u);
      }
      const W = nu + 1; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * W + i; M.tri.push(a, a + 1, a + W, a + 1, a + W + 1, a + W); }
    }
  }
  return M;
}

// ───────────────────────── 3. 描く
// 毛は、体の面を少しずつ外へ重ねて生やす。色は島のクロウと同じ（体 #15151b、目 #f2e56a）。つやだけを濡羽色（青みの黒）にした。
const LOOK = {
  shells: 9,
  body: [0.0185, 0.0180, 0.0230],      // 体（#15151b を光の計算用の値にして、わずかに持ち上げたもの）
  sheen: [0.60, 0.66, 0.86],        // つや：濡羽色
  fuzz: [0.74, 0.78, 0.95],         // 毛先に透ける光
  ambient: [0.0050, 0.0051, 0.0070],// 灯りが無い時の、かすかな気配
  eye: [0.949, 0.898, 0.416],       // 目 #f2e56a
};
const VS_SKIN = `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec4 aBone; layout(location=3) in vec4 aWei;
uniform vec4 uB[${BONES.length * 3}]; uniform mat4 uVP;
mat3 rot; vec3 org;
void skin(){ ivec4 b=ivec4(aBone+.5)*3; vec4 r0=uB[b.x]*aWei.x+uB[b.y]*aWei.y+uB[b.z]*aWei.z+uB[b.w]*aWei.w, r1=uB[b.x+1]*aWei.x+uB[b.y+1]*aWei.y+uB[b.z+1]*aWei.z+uB[b.w+1]*aWei.w, r2=uB[b.x+2]*aWei.x+uB[b.y+2]*aWei.y+uB[b.z+2]*aWei.z+uB[b.w+2]*aWei.w;
  rot=transpose(mat3(r0.xyz,r1.xyz,r2.xyz)); org=vec3(r0.w,r1.w,r2.w); }`;
const LIGHTS = `
const int NL=5; uniform vec4 uLP[NL]; uniform vec4 uLC[NL]; uniform vec3 uV; uniform vec3 uAmb; uniform float uFade;
vec3 enc(vec3 c){ c=c/(1.+.22*max(c.r,max(c.g,c.b))); return pow(max(c,0.),vec3(1./2.2)); }`;
const SHADERS = {
  fur: [`#version 300 es
precision highp float;${VS_SKIN}
layout(location=4) in vec4 aFur; layout(location=5) in float aAO; uniform float uShells, uLen; uniform vec3 uWind;
out vec3 vP, vN, vT, vR, vF; out float vH, vAO, vL;
void main(){ skin(); float h=float(gl_InstanceID)/uShells; vec3 n=normalize(rot*aNor), t=normalize(rot*aFur.xyz); t=normalize(t-n*dot(t,n)*.85);
  vec3 g=vec3(0.,-1.,0.); vec3 p=rot*aPos+org; float L=aFur.w*uLen; p+=(n*(1.-.35*h)+(t*.62+g*.10+uWind)*h)*L*h; vP=p; vN=n; vT=t; vR=aPos; vF=aFur.xyz; vH=h; vAO=aAO; vL=aFur.w; gl_Position=uVP*vec4(p,1.); }`,
  `#version 300 es
precision highp float; precision highp sampler3D;${LIGHTS}
in vec3 vP, vN, vT, vR, vF; in float vH, vAO, vL; uniform sampler3D uNoise; uniform vec3 uBody, uSheen, uFuzz; uniform float uClay; out vec4 o;
void main(){
  vec3 N=normalize(vN), T=normalize(vT), V=uV; if(!gl_FrontFacing && vH<.001 && dot(N,V)<0.) N=-N;
  vec3 F=normalize(vF), q=vR-F*dot(vR,F)*.74; float n1=texture(uNoise,q*.20).r, n2=texture(uNoise,q*.066+.37).r, n3=texture(uNoise,q*.46+.11).r;
  float str=n1*.62+n3*.38, a=1.;
  if(vH>.001){ a=smoothstep(vH*.92-.02, vH*.92+.24, str*1.15-.02)*(1.-.55*vH); if(a<.03) discard; }
  vec3 X=cross(N,T); N=normalize(N+(n1-.5)*X*.42+(n2-.5)*(X*.30+T*.22));
  float nv=clamp(dot(N,V),0.,1.), edge=pow(1.-nv,3.);
  float root=mix(.42,1.,vH)*mix(.75,1.15,n3); vec3 c=uAmb*(.55+.45*N.y+2.6*edge)*mix(vAO,1.,.35);
  for(int i=0;i<NL;i++){ float I=uLC[i].a; if(I<=0.) continue; vec3 L=uLP[i].xyz-vP; float d=length(L); L/=d; float at=1./(1.+(d*d)/(uLP[i].w*uLP[i].w)); at*=at; at=1.36*at/(1.+.85*at);
    float nl=dot(N,L), wrap=clamp((nl+.30)/1.30,0.,1.); wrap*=wrap; vec3 H=normalize(L+V); float th=dot(normalize(T+N*((n1-.5)*.42+(n2-.5)*.30)),H), s=sqrt(max(0.,1.-th*th)), lit=smoothstep(-.15,.45,nl);
    float sp=pow(s,90.)*1.05+pow(s,20.)*.20, back=edge*(.22+.78*smoothstep(-.95,.2,nl)), shade=mix(vAO,1.,.20*lit); lit*=lit;
    c+=uLC[i].rgb*I*at*shade*( uBody*wrap*3.0*root + uSheen*sp*lit*.34*root*mix(.35,1.,wrap) + uFuzz*back*.36*mix(.6,1.1,n3) ); }
  if(uClay>0.){ float k=.25+.75*clamp(dot(N,normalize(vec3(.5,.8,.6))),0.,1.); c=vec3(k*k)*.6*vAO*root; }
  a*=uFade; o=vec4(enc(c)*a,a); }`],
  part: [`#version 300 es
precision highp float;${VS_SKIN}
layout(location=4) in vec4 aCol; out vec3 vP,vN; out vec4 vC; void main(){ skin(); vP=rot*aPos+org; vN=rot*aNor; vC=aCol; gl_Position=uVP*vec4(vP,1.); }`,
  `#version 300 es
precision highp float;${LIGHTS} in vec3 vP,vN; in vec4 vC; out vec4 o;
void main(){ vec3 N=normalize(vN); vec3 c=uAmb*vC.rgb*6.; for(int i=0;i<NL;i++){ float I=uLC[i].a; if(I<=0.) continue; vec3 L=uLP[i].xyz-vP; float d=length(L); L/=d; float at=1./(1.+(d*d)/(uLP[i].w*uLP[i].w)); at*=at; float nl=clamp((dot(N,L)+.4)/1.4,0.,1.);
  c+=uLC[i].rgb*I*at*(vC.rgb*nl*1.6+pow(clamp(dot(N,normalize(L+uV)),0.,1.),40.)*vC.a); } o=vec4(enc(c)*uFade,uFade); }`],
  eye: [`#version 300 es
precision highp float;${VS_SKIN}
layout(location=4) in vec4 aUV; out vec3 vP,vN; out vec4 vU; void main(){ skin(); vP=rot*aPos+org; vN=normalize(rot*aNor); vU=aUV; gl_Position=uVP*vec4(vP,1.); }`,
  `#version 300 es
precision highp float;${LIGHTS} in vec3 vP,vN; in vec4 vU; uniform vec4 uEye[2]; uniform vec2 uGaze[2]; uniform vec3 uEyeC, uBody, uSheen; uniform float uGlow, uPx; out vec4 o;
void main(){ int s=vU.z>0.?0:1; vec2 q=vU.xy; q.x*=vU.z; /* q.x: +が外側 */ float open=uEye[s].x, sq=uEye[s].y;
  /* まぶた：外側が少し上がった木の葉形 */ vec2 r=vec2(q.x*.985+q.y*.17,-q.x*.20+q.y*.98); float w=1.-pow(abs(r.x)/.86,2.2); float mid=sin(3.1416*clamp(open,0.,1.)); /* 半分ほど開いた目は、上下から細める（上だけ下げると悲しく見える） */ float up=(mix(-.36,.74,open)+.13*mid)*pow(max(w,0.),.62), lo=-(mix(.36,.60,min(1.,open*1.15)*(1.-sq*.75))-.24*mid)*pow(max(w,0.),.70); float aa=uPx*1.1;
  float m=smoothstep(-aa,aa,min(up-r.y,r.y-lo))*step(0.,w), full=smoothstep(-aa,aa,min(.80*pow(max(w,0.),.55)-r.y,r.y+.68*pow(max(w,0.),.7)))*step(0.,w); if(full<.01) discard;
  vec3 Nl=normalize(vN), lid=uAmb*(.55+.45*Nl.y); float shut=1.-smoothstep(.06,.34,open), ln=r.y-(up+lo)*.5, slit=smoothstep(.075+aa,.01,abs(ln))*pow(max(w,0.),.35), lip=smoothstep(.10+aa,.0,abs(ln+.11))*pow(max(w,0.),.8)*shut;
  for(int i=0;i<NL;i++){ float I=uLC[i].a; if(I<=0.) continue; vec3 L=uLP[i].xyz-vP; float d=length(L); L/=d; float at=1./(1.+(d*d)/(uLP[i].w*uLP[i].w)); at*=at; at=1.36*at/(1.+.85*at); float nl=clamp((dot(Nl,L)+.3)/1.3,0.,1.); lid+=uLC[i].rgb*I*at*(uBody*nl*nl*1.7+uSheen*(.010*nl+.13*lip*(.35+nl))); } lid*=(1.-.85*slit)*mix(.62,1.,smoothstep(.0,.30,full*w));
  if(m<.004){ float A=full*uFade; o=vec4(enc(lid)*A,A); return; }
  vec2 g=uGaze[s], e=q-g; float R=length(e), pw=uEye[s].z, k=length(vec2(e.x/max(pw,.02),e.y/mix(.62,.60,pw)));
  float a=atan(e.y,e.x), fib=.5+.5*sin(a*23.+sin(a*7.)*2.), iris=smoothstep(.93,.80,R);
  vec3 col=uEyeC*uEyeC*mix(.62,1.05,smoothstep(.85,.2,R))*mix(.86,1.08,fib); col=mix(col,col*vec3(.72,1.02,.55),smoothstep(.55,.15,R)*.45); col*=mix(.10,1.,iris);
  float pupil=smoothstep(1.-aa*1.6/max(pw,.08),1.+aa*1.6/max(pw,.08),k); float lidS=smoothstep(0.,.34,up-r.y);
  float lum=.40+uGlow; vec3 N=normalize(vN), c=vec3(0.); float gl=0.; for(int i=0;i<NL;i++){ float I=uLC[i].a; if(I<=0.) continue; vec3 L=uLP[i].xyz-vP; float d=length(L); L/=d; float at=1./(1.+(d*d)/(uLP[i].w*uLP[i].w)); at*=at; lum+=I*at*max(0.,dot(N,L))*.9*dot(uLC[i].rgb,vec3(.33)); gl+=I*at*pow(max(0.,dot(reflect(-L,N),uV)),90.); }
  float shine=uEye[s].w; c=col*lum*mix(.35,1.,lidS)*pupil; c+=mix(vec3(.012,.014,.01),uEyeC*uEyeC*mix(1.05,.80,smoothstep(.1,.7,R))*mix(.5,1.,lidS)*(.75+uGlow*.5),shine)*(1.-pupil); c=mix(c,max(c,uEyeC*uEyeC*.80*mix(.5,1.,lidS)*(1.-smoothstep(.80,.97,R))),shine*.6); vec2 hl=q-vec2(.20*-vU.z,.30); c+=vec3(1.)*( .55*smoothstep(.17,.09,length(hl))*(.35+min(lum,1.)*.65) + gl*1.4 );
  c=mix(lid,c,m); float A=full*uFade; o=vec4(enc(c)*A,A); }`],
  line: [`#version 300 es
precision highp float;${VS_SKIN} layout(location=4) in vec4 aCol; uniform float uAmp; out float vA; out vec3 vP; void main(){ skin(); vP=rot*aPos+org+vec3(0.,1.,0.)*uAmp*aCol.x*aCol.x; vA=aCol.y; gl_Position=uVP*vec4(vP,1.); }`,
  `#version 300 es
precision highp float;${LIGHTS} in float vA; in vec3 vP; out vec4 o; void main(){ vec3 c=uAmb*3.; for(int i=0;i<NL;i++){ float I=uLC[i].a; if(I<=0.) continue; float d=distance(uLP[i].xyz,vP); float at=1./(1.+(d*d)/(uLP[i].w*uLP[i].w)); c+=uLC[i].rgb*I*at*at*.34; } float a=vA*uFade; o=vec4(enc(c)*a,a); }`],
  floor: [`#version 300 es
precision highp float; layout(location=0) in vec2 aQ; uniform mat4 uVP; uniform vec4 uRect; out vec3 vF; void main(){ vF=vec3(mix(uRect.x,uRect.z,aQ.x),0.,mix(uRect.y,uRect.w,aQ.y)); gl_Position=uVP*vec4(vF,1.); }`,
  `#version 300 es
precision highp float; const int NS=16; in vec3 vF; uniform vec4 uS[NS]; uniform vec4 uKey; uniform vec2 uPool; uniform float uFade, uDark; uniform vec4 uRect; out vec4 o;
void main(){ float occ=0., sh=1.; vec3 L=uKey.xyz-vF; float ld=length(L); L/=ld; for(int i=0;i<NS;i++){ vec4 s=uS[i]; if(s.w<=0.) continue; vec3 c=s.xyz-vF; float d2=dot(c,c)+.4; occ+=clamp(c.y/sqrt(d2),0.,1.)*s.w*s.w*s.w*1.5/(d2*sqrt(d2)); float t=dot(c,L); if(t>0.&&t<ld){ float m=sqrt(max(0.,dot(c,c)-t*t)), w=.35+t*.34; sh*=mix(1.,smoothstep(s.w-w,s.w+w,m),.92); } }
  /* 影は、灯りが床を照らしている分だけを消す。だから灯りの輪の外へは伸びない */
  vec2 q=vec2(vF.x-uKey.x,(vF.z-uKey.z)*uPool.y+uKey.y*sqrt(1.-uPool.y*uPool.y)); float r=length(q)*uPool.x, g=r<1.?19.*(1.-r)*(1.-r)+22.*exp(-r*r*64.):0.;
  vec2 e=min(vF.xz-uRect.xy,uRect.zw-vF.xz); float rim=smoothstep(0.,14.,min(e.x,e.y*uPool.y));
  float a=1.-(1.-min(.85,max(0.,occ-.03)*.80)*uDark*rim)*(1.-(1.-sh)*uKey.w*rim*g/(11.+g)); float dz=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5; o=vec4(0.,0.,0.,clamp(a+dz*step(.0015,a)/255.*22.,0.,1.)*uFade); }`],
};

function makeDrawer(canvas, M) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, depth: true, powerPreference: 'low-power', preserveDrawingBuffer: !!canvas.dataset.keep });
  if (!gl) return null;
  // 画面用の回路が無く、計算だけで描くことになる機械では、ページ全体が重くなるので出さない
  { let who = String(gl.getParameter(gl.RENDERER)); const x = /^WebKit/.test(who) && gl.getExtension('WEBGL_debug_renderer_info'); if (x) who = String(gl.getParameter(x.UNMASKED_RENDERER_WEBGL)); if (!canvas.dataset.soft && /swiftshader|llvmpipe|softpipe|software|basic render/i.test(who)) return null; }
  const prog = {}, compile = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
  for (const k in SHADERS) { const p = gl.createProgram(); gl.attachShader(p, compile(gl.VERTEX_SHADER, SHADERS[k][0])); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, SHADERS[k][1])); gl.linkProgram(p); prog[k] = { p, u: {} }; }
  for (const k in prog) { const { p, u } = prog[k]; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('crow: ' + k + ' ' + gl.getProgramInfoLog(p) + gl.getShaderInfoLog(gl.getAttachedShaders(p)[0]) + gl.getShaderInfoLog(gl.getAttachedShaders(p)[1])); const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, ''); u[a] = gl.getUniformLocation(p, a); } }
  const vao = (attrs, tri, mode) => {
    const v = gl.createVertexArray(); gl.bindVertexArray(v);
    attrs.forEach(([data, n, type = gl.FLOAT, nrm = false], i) => { if (!data) return; gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, type, nrm, 0, 0); });
    let count = attrs[0][0].length / attrs[0][1], type = 0; if (tri) { const big = count > 65535; gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, big ? new Uint32Array(tri) : new Uint16Array(tri), gl.STATIC_DRAW); count = tri.length; type = big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT; }
    return { v, count, type, mode: mode ?? gl.TRIANGLES };
  };
  const f32 = (a) => new Float32Array(a), u8 = (a, k = 1) => new Uint8Array(a.map((v) => round(v * k))), i8 = (a) => new Int8Array(a.map((v) => round(clamp(v, -1, 1) * 127)));
  const fur = vao([[f32(M.pos), 3], [f32(M.nor), 3], [u8(M.bone), 4, gl.UNSIGNED_BYTE], [f32(M.wei), 4], [f32(M.fur), 4], [f32(M.ao), 1]], M.tri);
  // 口の中・舌・牙・鼻
  const X = { p: [], n: [], b: [], w: [], c: [], t: [] };
  const ball = (c, r, bone, col, spec, nu = 12, nv = 8) => { const o = X.p.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = i / nu * TAU, e = j / nv * PI, n = [sin(e) * cos(a), cos(e), sin(e) * sin(a)]; X.p.push(c[0] + n[0] * r[0], c[1] + n[1] * r[1], c[2] + n[2] * r[2]); X.n.push(...norm([n[0] / r[0], n[1] / r[1], n[2] / r[2]])); X.b.push(bone, 0, 0, 0); X.w.push(1, 0, 0, 0); X.c.push(...col, spec); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = o + j * (nu + 1) + i; X.t.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1); } };
  ball([0, 25.35, 18.7], [1.15, 0.62, 1.75], B.head, [0.16, 0.035, 0.04], 0.1); ball([0, 24.98, 19.1], [0.78, 0.30, 1.55], B.jaw, [0.62, 0.20, 0.22], 0.25);
  for (const s of [1, -1]) { ball([0.72 * s, 24.72, 20.62], [0.17, 0.62, 0.17], B.head, [0.9, 0.88, 0.8], 0.3, 6, 5); ball([0.60 * s, 25.15, 20.2], [0.13, 0.42, 0.13], B.jaw, [0.9, 0.88, 0.8], 0.3, 6, 5); }
  ball([0, 26.28, 21.22], [0.52, 0.34, 0.40], B.head, [0.045, 0.036, 0.040], 0.55);
  const part = vao([[f32(X.p), 3], [f32(X.n), 3], [u8(X.b), 4, gl.UNSIGNED_BYTE], [f32(X.w), 4], [f32(X.c), 4]], X.t);
  // 目
  const Y = { p: [], n: [], b: [], w: [], u: [], t: [] };
  for (const s of [1, -1]) { const o = Y.p.length / 3, q = qYPR(EYE.yaw * s, EYE.pitch, 0), n = 14; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = i / n * 2 - 1, y = j / n * 2 - 1, sx = x * 0.80, sy = y * 0.80, v = qRot(q, [sx, sy, sqrt(max(0.02, 1 - sx * sx - sy * sy))]); Y.p.push(EYE.p[0] * s + v[0] * EYE.r, EYE.p[1] + v[1] * EYE.r, EYE.p[2] + v[2] * EYE.r); Y.n.push(...v); Y.b.push(B.head, 0, 0, 0); Y.w.push(1, 0, 0, 0); Y.u.push(x, y, s, 0); } for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = o + j * (n + 1) + i; Y.t.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); } }
  const eye = vao([[f32(Y.p), 3], [f32(Y.n), 3], [u8(Y.b), 4, gl.UNSIGNED_BYTE], [f32(Y.w), 4], [f32(Y.u), 4]], Y.t);
  // ひげ
  const W = { p: [], n: [], b: [], w: [], c: [] };
  for (const s of [1, -1]) for (const [y, z, dy, dz, L, a0] of [[25.75, 20.9, 0.22, -0.10, 5.6, 0.5], [25.5, 20.75, 0.02, -0.16, 6.2, 0.6], [25.25, 20.6, -0.20, -0.20, 5.4, 0.5], [25.6, 20.35, -0.06, -0.42, 4.8, 0.35], [29.3, 19.2, 0.9, 0.25, 3.2, 0.35], [29.4, 18.9, 1.1, -0.05, 2.8, 0.25]]) { const brow = y > 28, d = norm([brow ? 0.55 : 1, dy, dz]), o = [(brow ? 1.9 : 1.35) * s, y, z]; let q = null; for (let i = 0; i <= 6; i++) { const t = i / 6, p = [o[0] + d[0] * L * t * s, o[1] + d[1] * L * t - 1.5 * t * t * (brow ? 0.2 : 0.8), o[2] + d[2] * L * t - 0.9 * t * t], c = [t, a0 * (1 - 0.75 * t), 0, 0]; if (q) { W.p.push(...q[0], ...p); W.c.push(...q[1], ...c); W.n.push(0, 1, 0, 0, 1, 0); W.b.push(B.head, 0, 0, 0, B.head, 0, 0, 0); W.w.push(1, 0, 0, 0, 1, 0, 0, 0); } q = [p, c]; } }
  const line = vao([[f32(W.p), 3], [f32(W.n), 3], [u8(W.b), 4, gl.UNSIGNED_BYTE], [f32(W.w), 4], [f32(W.c), 4]], null, gl.LINES);
  const quad = vao([[f32([0, 0, 1, 0, 0, 1, 1, 1]), 2]], null, gl.TRIANGLE_STRIP);
  gl.bindVertexArray(null);
  // 毛並みのむら
  { const n = 32, d = new Uint8Array(n * n * n), rnd = makeRandom(7); for (let i = 0; i < d.length; i++) d[i] = rnd() * 256; const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, n, n, n, 0, gl.RED, gl.UNSIGNED_BYTE, d); gl.generateMipmap(gl.TEXTURE_3D); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT], [gl.TEXTURE_WRAP_R, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_3D, k, v); }
  const LP = new Float32Array(20), LC = new Float32Array(20), SP = new Float32Array(64), VP = new Float32Array(16);
  // s: { bones, view:{w,h,dpr,scale,elev,ox,oy,at}, lights, eye, gaze, glow, spheres, key, clay, fade, dark }
  return { gl, draw(s) {
    const v = s.view, W2 = round(v.w * v.dpr), H2 = round(v.h * v.dpr); if (canvas.width !== W2 || canvas.height !== H2) { canvas.width = W2; canvas.height = H2; }
    const ce = cos(v.elev), se = sin(v.elev), kx = 2 * v.scale / v.w, ky = 2 * v.scale / v.h, kz = -1 / 90, [ax, ay, az] = v.at, V = [0, se, ce];
    VP.set([kx, 0, 0, 0, 0, ky * ce, kz * se, 0, 0, -ky * se, kz * ce, 0, -kx * ax + 2 * v.ox / v.w - 1, -ky * (ay * ce - az * se) + 1 - 2 * v.oy / v.h, -kz * (ay * se + az * ce), 1]);
    LP.fill(0); LC.fill(0); s.lights.slice(0, 5).forEach((l, i) => { LP.set([...l.p, l.r], i * 4); LC.set([...l.c, l.i], i * 4); });
    gl.viewport(0, 0, W2, H2); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.CULL_FACE);
    const use = (k) => { const { p, u } = prog[k]; gl.useProgram(p); gl.uniformMatrix4fv(u.uVP, false, VP); if (u.uB) gl.uniform4fv(u.uB, s.bones); if (u.uLP) gl.uniform4fv(u.uLP, LP); if (u.uLC) gl.uniform4fv(u.uLC, LC); if (u.uV) gl.uniform3fv(u.uV, V); if (u.uAmb) gl.uniform3fv(u.uAmb, s.ambient || LOOK.ambient); gl.uniform1f(u.uFade, s.fade ?? 1); return u; };
    const go = (m, inst) => { gl.bindVertexArray(m.v); if (inst) gl.drawElementsInstanced(m.mode, m.count, m.type, 0, inst); else if (m.type) gl.drawElements(m.mode, m.count, m.type, 0); else gl.drawArrays(m.mode, 0, m.count); };
    if (s.spheres && !s.clay) { gl.disable(gl.DEPTH_TEST); const u = use('floor'); SP.fill(0); s.spheres.slice(0, 16).forEach((q, i) => SP.set(q, i * 4)); gl.uniform4fv(u.uS, SP); gl.uniform4fv(u.uKey, s.key || [0, 50, 0, 0]); gl.uniform1f(u.uDark, s.dark ?? 0.5); gl.uniform2f(u.uPool, s.pool || 1 / 61, se); const rx = v.w / v.scale / 2 + 2, rz = v.h / v.scale / se / 2 + 8; gl.uniform4f(u.uRect, ax - rx, az - rz, ax + rx, az + rz); go(quad); }
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
    let u = use('fur'); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(u.uNoise, 0); gl.uniform3fv(u.uBody, LOOK.body); gl.uniform3fv(u.uSheen, LOOK.sheen); gl.uniform3fv(u.uFuzz, LOOK.fuzz); gl.uniform1f(u.uClay, s.clay ? 1 : 0); gl.uniform1f(u.uShells, LOOK.shells); gl.uniform1f(u.uLen, s.fur ?? 1); gl.uniform3fv(u.uWind, s.wind || [0, 0, 0]);
    go(fur, 1); use('part'); go(part);
    u = use('eye'); gl.uniform4fv(u.uEye, s.eye.flat()); gl.uniform2fv(u.uGaze, s.gaze.flat()); gl.uniform3fv(u.uEyeC, LOOK.eye); gl.uniform3fv(u.uBody, LOOK.body); gl.uniform3fv(u.uSheen, LOOK.sheen); gl.uniform1f(u.uGlow, s.glow ?? 0.6); gl.uniform1f(u.uPx, 1 / (v.scale * v.dpr * EYE.r * 0.8)); go(eye);
    u = use('fur'); gl.depthMask(false); gl.enable(gl.CULL_FACE); go(fur, LOOK.shells); gl.disable(gl.CULL_FACE); u = use('line'); gl.uniform1f(u.uAmp, s.whisk || 0); go(line); gl.depthMask(true); gl.bindVertexArray(null);
  } };
}

// ───────────────────────── 4. 骨組み
// 姿勢の数値から、全部の骨の位置と向きを決める。足は床の上の点に固定し、関節の曲がりは後から解く。
const R9 = (q, k = 1) => { const m = qMat(q); return k === 1 ? m : m.map((v) => v * k); };
const HEADK = 1.10;                       // 頭を少しだけ大きく（小さく映っても顔が読めるように）
const NECK = [dist(J.n1, J.n2), dist(J.n2, J.head)];
const LEG = { f: [dist(J.ua, J.fa), dist(J.fa, J.pw)], h: [dist(J.th, J.sh), dist(J.sh, J.mt)] };
const SPN = ['pelvis', 's1', 's2', 's3', 'chest'];

// 2つの骨で a から c へ届かせる。pole は曲がる向き。届かない時は少しだけ伸ばす
const reach = (a, c, l1, l2, pole, maxK = 1.22) => {
  let d = sub(c, a), D = len(d) || 1e-3, k = 1; const u = mul(d, 1 / D);
  if (D > (l1 + l2) * 0.995) { k = min(D / ((l1 + l2) * 0.995), maxK); l1 *= k; l2 *= k; D = min(D, (l1 + l2) * 0.995); }
  D = max(D, abs(l1 - l2) + 0.4);
  const x = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = sqrt(max(0, l1 * l1 - x * x)), n = norm(mad(pole, u, -dot(pole, u)));
  return { mid: mad(mad(a, u, x), n, h), end: mad(a, u, D), k };
};
const makeRig = () => {
  const bones = new Float32Array(BONES.length * 12), set = (b, R, pos, bind) => { const o = b * 12; for (let r = 0; r < 3; r++) { bones[o + r * 4] = R[r * 3]; bones[o + r * 4 + 1] = R[r * 3 + 1]; bones[o + r * 4 + 2] = R[r * 3 + 2]; bones[o + r * 4 + 3] = pos[r] - (R[r * 3] * bind[0] + R[r * 3 + 1] * bind[1] + R[r * 3 + 2] * bind[2]); } };
  const limb = (b, a, c, a0, c0, side, k = 1) => { const F = frame(norm(sub(c, a)), side); if (k !== 1) { F[1] *= k; F[4] *= k; F[7] *= k; } set(b, mulMT(F, frame(norm(sub(c0, a0)), [1, 0, 0])), a, a0); };
  const out = { bones, pos: {}, q: {} };
  // p: { root, yaw, hip:{x,y,z,pitch,roll,yaw}, spine:{pitch,yaw,roll}, head:位置, headQ, jaw, ears:[[前へ,外へ]×2], feet:[左前,右前,左後,右後]{p,yaw,pitch}, mt:[左,右], sc:[[上下,前後]×2], tail:点の列 }
  const wide = (R, k) => { R[0] *= k; R[3] *= k; R[6] *= k; return R; };                 // 横幅だけ広げる
  const SW = [0, .26, .26, .26, .22]; let cq, cp, side; const at = (j) => add(cp, qRot(cq, sub(j, J.chest)));
  out.spine = (p) => {
    const Y = qAxis(0, 1, 0, p.yaw); let q = qMul(Y, qYPR(p.hip.yaw, p.hip.pitch, p.hip.roll)), c = add(p.root, qRot(Y, [p.hip.x, p.hip.y, p.hip.z])); const P = out.pos, Q = out.q, bw = p.breadth || 1, sl = p.slack || 1;
    P.pelvis = c; Q.pelvis = q; set(0, wide(R9(q), bw), c, J.pelvis);
    for (let i = 1; i < 5; i++) { c = add(c, mul(qRot(q, sub(J[SPN[i]], J[SPN[i - 1]])), sl)); q = qMul(q, qYPR(p.spine.yaw * SW[i], p.spine.pitch * SW[i], p.spine.roll * SW[i])); P[SPN[i]] = c; Q[SPN[i]] = q; set(i, wide(R9(q, 1 + (p.breath || 0) * [0, .3, .7, 1, .8][i]), lerp(bw, 1, [0, .25, .7, 1, 1][i])), c, J[SPN[i]]); }
    cq = q; cp = c; side = qRot(cq, [1, 0, 0]); P.n1 = at(J.n1); const f = qRot(cq, [0, 0, 1]); out.chestYaw = atan2(f[0], f[2]); const g = qRot(Q.pelvis, [0, 0, 1]); out.hipYaw = atan2(g[0], g[2]); out.tailRoot = add(P.pelvis, qRot(Q.pelvis, sub(J.tail, J.pelvis)));
    return out;
  };
  out.rest = (p) => {
    const P = out.pos, Q = out.q;
    // 首と頭
     const hs = qRot(p.headQ, [1, 0, 0]), nk = reach(P.n1, p.head, NECK[0], NECK[1], add(qRot(cq, [0, .75, -1]), [0, .3, 0]), 1.3);
    P.n2 = nk.mid; P.head = nk.end; limb(B.n1, P.n1, P.n2, J.n1, J.n2, norm(mixV(side, hs, .3)), nk.k); limb(B.n2, P.n2, P.head, J.n2, J.head, norm(mixV(side, hs, .7)), nk.k);
    const HR = R9(p.headQ, HEADK), onHead = (v) => add(P.head, mul(qRot(p.headQ, sub(v, J.head)), HEADK)); set(B.head, HR, P.head, J.head); Q.head = p.headQ;
    set(B.jaw, R9(qMul(p.headQ, qAxis(1, 0, 0, p.jaw)), HEADK), onHead(J.jaw), J.jaw);
    [1, -1].forEach((s, i) => { const e = p.ears[i], v = [J.ear[0] * s, J.ear[1], J.ear[2]]; set(B.earL + i, R9(qMul(p.headQ, qMul(qAxis(0, 1, 0, e[1] * s), qMul(qAxis(0, 0, 1, -e[2] * s), qAxis(1, 0, 0, e[0])))), HEADK), onHead(v), v); });
    P.eyes = [onHead([0, EYE.p[1], EYE.p[2]])]; P.nose = onHead([0, 26.0, 21.6]); P.crown = onHead([0, 31, 16]);
    // 前足（肩甲骨は背中の上をすべる）
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, m = (v) => [v[0] * s, v[1], v[2]], ft = p.feet[i], sl = p.sc[i], sh = add(at(m(J.ua)), qRot(cq, [0, sl[0] * .6, sl[1]])), fq = qMul(qAxis(0, 1, 0, ft.yaw), qAxis(1, 0, 0, ft.pitch));
      set(B.scL + i, R9(qMul(cq, qAxis(1, 0, 0, -sl[1] * .10))), add(at(m(J.sc)), qRot(cq, [0, sl[0], sl[1] * .45])), m(J.sc));
      let wr = add(ft.p, qRot(fq, m(sub(J.pw, J.fd)).map((v, j) => (j ? v : 0)))); const fw = qRot(fq, [0, 0, 1]), sd = norm(qRot(fq, [1, 0, 0])), low = clamp((11 - (sh[1] - wr[1])) / 7), k = reach(sh, wr, LEG.f[0], LEG.f[1], add(add(qRot(cq, [.18 * s, .1, -1]), mul(fw, -.4)), [side[0] * .22 * s * low, 1.6 * low, side[2] * .22 * s * low])); // 低い姿勢では、ひじは後ろ上へ逃げる
      if (k.mid[1] < p.root[1] + 1.5) k.mid = [k.mid[0], p.root[1] + 1.5, k.mid[2]];
      const toe = add(ft.p, sub(k.end, wr)); P['sh' + i] = sh; P['paw' + i] = toe; P['el' + i] = k.mid; const ls = norm(mixV(side, sd, .4));
      limb(B.uaL + i, sh, k.mid, m(J.ua), m(J.fa), ls, k.k); limb(B.faL + i, k.mid, k.end, m(J.fa), m(J.pw), norm(mixV(side, sd, .75)), k.k); limb(B.pwL + i, k.end, toe, m(J.pw), m(J.fd), sd);
      set(B.fdL + i, R9(qMul(qAxis(0, 1, 0, ft.yaw), qAxis(1, 0, 0, ft.toe ?? ft.pitch * .35))), toe, m(J.fd));
    }
    // 後ろ足（かかとの角度は、腰からの距離に合わせて自動で直す）
    const pq = Q.pelvis, pp = P.pelvis, ps = qRot(pq, [1, 0, 0]);
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, m = (v) => [v[0] * s, v[1], v[2]], ft = p.feet[i + 2], hp = add(pp, qRot(pq, sub(m(J.th), J.pelvis))), yq = qAxis(0, 1, 0, ft.yaw), v0 = [0, J.mt[1] - J.hd[1], J.mt[2] - J.hd[2]]; let a = p.mt[i], hk;
      const lim = (LEG.h[0] + LEG.h[1]) * .985; for (let n = 0; n < 7; n++) { hk = add(ft.p, qRot(yq, qRot(qAxis(1, 0, 0, a), v0))); const D = dist(hp, hk); if (D > lim) a += .13; else if (D < 4.6) a -= .12; else break; }
      const sd = qRot(yq, [1, 0, 0]), fw = qRot(yq, [0, 0, 1]), k = reach(hp, hk, LEG.h[0], LEG.h[1], add(add(mul(fw, 1), mul(sd, .32 * s)), qRot(pq, [0, .15, .5]))), toe = add(ft.p, sub(k.end, hk)), ls = norm(mixV(ps, sd, .5));
      P['hp' + i] = hp; P['paw' + (i + 2)] = toe; P['kn' + i] = k.mid; P['hk' + i] = k.end;
      limb(B.thL + i, hp, k.mid, m(J.th), m(J.sh), ls, k.k); limb(B.shL + i, k.mid, k.end, m(J.sh), m(J.mt), norm(mixV(ps, sd, .8)), k.k); limb(B.mtL + i, k.end, toe, m(J.mt), m(J.hd), sd); set(B.hdL + i, R9(qMul(yq, qAxis(1, 0, 0, max(0, a) * .25 + (ft.toe || 0)))), toe, m(J.hd));
    }
    // 尾
    P.tail = p.tail; for (let i = 0; i < TAILN; i++) limb(B.t0 + i, p.tail[i], p.tail[i + 1], mad(J.tail, J.tailDir, TSEG * i), mad(J.tail, J.tailDir, TSEG * (i + 1)), ps);
    return out;
  };
  out.solve = (p) => { out.spine(p); return out.rest(p); };
  return out;
};

// ───────────────────────── 5. 姿勢の見本帳
// h: 腰（高さ・前後・上向き・傾き）  s: 背中の曲げ（上下・左右・ねじり）  n: 首（肩から見た頭の位置）
// f: 前足（胸の真下から見た横・前後）  b: 後ろ足（腰の真下から見た横・前後）  mt: かかと（0=立ち姿、負=べったり）
// t: 尾（根元の上げ、先への反り、横、横への巻き。反りと巻きは、尾の9分の1ごとの角度）  bw: 腰まわりの幅  sl: 胴の縮み
const POSE = {
  stand:  { hy: 19.4, hz: -10.4, hp: 0, hr: 0, sp: 0, sy: 0, sr: 0, nx: 0, ny: 4.9, nz: 4.7, fx: 2.7, fz: 1.4, bx: 3.0, bz: -1.5, mt: 0, tb: 38, tc: -3, ty: 0, tw: 0, bw: 1, sl: 1, fs: 0, bs: 0 },
  crouch: { hy: 14.0, hz: -9.6, hp: -3, hr: 0, sp: -4, sy: 0, sr: 0, nx: 0, ny: 1.0, nz: 6.6, fx: 3.1, fz: 1.9, bx: 3.6, bz: 1.0, mt: -26, tb: -22, tc: 3, ty: 0, tw: 0, bw: 1, sl: 1, fs: 0, bs: 0 },
  aim:    { hy: 13.8, hz: -8.4, hp: -6, hr: 0, sp: -5, sy: 0, sr: 0, nx: 0, ny: 0.6, nz: 6.4, fx: 2.9, fz: 2.6, bx: 3.4, bz: 1.2, mt: -34, tb: -24, tc: 3, ty: 0, tw: 0, bw: 1.02, sl: .95, fs: 0, bs: 0 },
  sit:    { hy: 7.0, hz: -7.6, hp: 63, hr: 0, sp: -44, sy: 0, sr: 0, nx: 0, ny: 5.6, nz: 3.3, fx: 1.9, fz: 2.6, bx: 4.7, bz: 6.4, mt: -72, tb: -46, tc: 8, ty: 34, tw: 23, bw: 1.20, sl: .84, fs: 0, bs: 0 },
  sphinx: { hy: 7.8, hz: -9.4, hp: 6, hr: 5, sp: 6, sy: 6, sr: -5, nx: 0, ny: 5.2, nz: 3.8, fx: 2.6, fz: 5.2, bx: 4.9, bz: 4.6, mt: -74, tb: -26, tc: 4, ty: 34, tw: 15, bw: 1.12, sl: .95, fs: 0, bs: 0 },
  bow:    { hy: 21.2, hz: -8.0, hp: -30, hr: 0, sp: 26, sy: 0, sr: 0, nx: 0, ny: 4.6, nz: 5.0, fx: 3.0, fz: 12.5, bx: 3.3, bz: -2.0, mt: 6, tb: 48, tc: -9, ty: 0, tw: 0, bw: 1, sl: 1.04, fs: 0, bs: 0 },
  pin:    { hy: 15.6, hz: -8.4, hp: -15, hr: 0, sp: -6, sy: 0, sr: 0, nx: 0, ny: 1.2, nz: 6.2, fx: 1.7, fz: 4.4, bx: 3.7, bz: 0.6, mt: -22, tb: 6, tc: 5, ty: 0, tw: 0, bw: 1, sl: .95, fs: 0, bs: 0 },
  curl:   { hy: 6.0, hz: -5.6, hp: 0, hr: 34, sp: -10, sy: 182, sr: 6, nx: 0, ny: -1.6, nz: 6.0, fx: 2.0, fz: 2.0, bx: 3.0, bz: 4.0, mt: -70, tb: -18, tc: 2, ty: 24, tw: 21, bw: 1.1, sl: .95, fs: 3.2, bs: 2.0 },
};

// ───────────────────────── 6. 動き
// 歩き方は速さから決まる。床についている足は、床の上の1点から動かさない（足が滑らない）。
// 足の順番：0 左前, 1 右前, 2 左後, 3 右後。値は、その足が床につく時刻（1歩の周期を1とする）
const GAIT = {
  walk: { off: [.25, .75, 0, .5], duty: (v) => lerp(.72, .60, clamp(v / 80)), hz: (v) => .95 + .0135 * v, lift: 1.9 },
  trot: { off: [.5, 0, 0, .5], duty: (v) => lerp(.50, .42, clamp((v - 75) / 120)), hz: (v) => 2.05 + (v - 75) * .0112, lift: 3.4 },
  gallop: { off: [.42, .52, 0, .08], duty: (v) => lerp(.36, .25, clamp((v - 190) / 300)), hz: (v) => 3.1 + (v - 190) * .0026, lift: 5.2 },
};
const GROUND = 1.35;                      // 足先の関節の高さ
const makeBody = (rig, rnd) => {
  const S = {}; for (const k in POSE.stand) S[k] = { v: POSE.stand[k], d: 0 };
  const b = {
    x: 0, z: 0, y: 0, yaw: 0, om: 0, v: 0, wantV: 0, wantYaw: null, quick: 1, base: 'stand', rate: 2.1, low: 0, free: false,
    phase: 0, gait: 'walk', off: [...GAIT.walk.off], moving: false, t: 0, act: null, breathT: 0, pant: 0, sleepy: 0,
    look: null, lookW: 1, head: { yaw: { v: 0, d: 0 }, pitch: { v: 0, d: 0 }, roll: { v: 0, d: 0 }, y: 24, gy: 0, gp: 0, hold: 0 }, eye: { lid: 1, wantLid: 1, blink: 0, next: 2, slow: 0, pupil: .5, wantPupil: .5, gx: 0, gy: 0, squint: 0 },
    ear: [[0, 0, 0], [0, 0, 0]].map((a) => a.map((v) => ({ v, d: 0 }))), earMood: 'calm', earTurn: [0, 0], flick: [0, 0], jaw: { v: 0, d: 0 }, tailMood: 'calm', tip: 0, still: 0,
  };
  b.S = S; const F = [0, 1, 2, 3].map((i) => ({ p: [0, GROUND, 0], yaw: 0, sw: 0, t: 0, dur: .2, from: [0, 0, 0], pitch: 0, toe: 0, lift: 2 })); b.feet = F;
  const tail = []; for (let i = 0; i <= TAILN; i++) tail.push({ p: [0, 20, -14 - i * TSEG], v: [0, 0, 0] });
  const param = { root: [0, 0, 0], yaw: 0, hip: {}, spine: {}, ears: [[0, 0, 0], [0, 0, 0]], feet: F, mt: [0, 0], sc: [[0, 0], [0, 0]], tail: tail.map((n) => n.p) }; b.param = param;
  const EARS = { calm: [0, .10, .06], alert: [.14, -.30, -.06], hunt: [.10, -.12, .10], back: [-.22, .85, .45], flat: [-.45, 1.1, .85], sleep: [-.10, .35, .30], pet: [-.18, .55, .40] };
  const dirOf = (yaw) => [sin(yaw), cos(yaw)];

  // 瞬時に置く（画面の外からの入場や、最初の置き場所）
  b.place = (x, z, yaw, base = 'stand') => {
    b.x = x; b.z = z; b.yaw = yaw; b.v = b.om = b.wantV = 0; b.wantYaw = null; b.y = 0; b.base = base; b.act = null; b.free = false; for (const k in S) { S[k].v = POSE[base][k]; S[k].d = 0; }
    b.head.yaw.v = yaw; b.head.yaw.d = 0; b.head.pitch.v = 0; b.head.gy = yaw; b.head.y = NaN; b.fresh = true;
  };

  b.step = (dt) => {
    if (dt <= 0) return; b.t += dt; const A = b.act; let ov = {};
    // --- 進む・曲がる
    const dy = b.wantYaw == null ? 0 : wrapA(b.wantYaw - b.yaw), wmax = (b.v < 25 ? 5.0 : b.v < 130 ? 6.0 : 5.0) * b.quick;
    b.om = toward(b.om, clamp(dy * 7, -wmax, wmax), 48 * dt); b.yaw = wrapA(b.yaw + b.om * dt);
    const face = max(0, cos(min(abs(dy), PI / 2))) ** 1.4, tv = b.wantV * face; b.v = toward(b.v, tv, (tv > b.v ? (b.wantV > 150 ? 900 : 260) : (b.v > 150 ? 1100 : 420)) * dt);
    const [fx, fz] = dirOf(b.yaw); if (!b.y && !(A && A.hold)) { b.x += fx * b.v * dt; b.z += fz * b.v * dt; }
    // --- 姿勢
    if (A) { A.t += dt; ov = A.fn(A, dt) || {}; if (A.done) { b.act = null; if (A.after) A.after(); } }
    const P0 = POSE[ov.base || b.base] || POSE.stand, run = ramp(150, 260, b.v), mv = clamp(b.v / 40), rate = ov.rate || b.rate; const v = {};
    for (const k in S) { let to = P0[k]; if (ov.add && k in ov.add) to += ov.add[k]; if (b.v > 6 && !A) { if (k === 'fx') to = lerp(to, 2.0, mv); if (k === 'bx') to = lerp(to, 2.3, mv); if (k === 'hy') to -= 1.2 * run; if (k === 'ny') to -= 1.6 * run; if (k === 'nz') to += 1.0 * run; if (k === 'tb') to = lerp(to, 4, run); } v[k] = spring(S[k], to, k === 'tb' || k === 'ty' ? min(rate, 1.6) : rate, dt, .86); }
    // --- 歩調
    const wasMoving = b.moving; b.moving = !b.y && !b.free && (b.v > 7 || (b.moving && b.v > 4)) && !(A && A.plant);
    const G = GAIT[b.gait = b.v > (b.gait === 'gallop' ? 165 : 205) ? 'gallop' : b.v > (b.gait === 'trot' || b.gait === 'gallop' ? 66 : 84) ? 'trot' : 'walk'], duty = clamp(G.duty(b.v), .2, .75), hz = G.hz(max(b.v, 8));
    if (b.moving && !wasMoving) { b.phase = rnd() < .5 ? .70 : .20; b.off = [...G.off]; }
    if (b.moving) { b.phase = (b.phase + hz * dt) % 1; for (let i = 0; i < 4; i++) { let d = G.off[i] - b.off[i]; d -= round(d); b.off[i] += d * min(1, dt * 9); } }
    const c1 = TAU * b.phase, amp = b.moving ? clamp(b.v / 45) : 0, wk = amp * (b.gait === 'walk' ? 1 : 0), tr = amp * (b.gait === 'trot' ? 1 : 0), ga = b.moving && b.gait === 'gallop' ? ramp(160, 280, b.v) * .55 + .45 : 0;
    const M = b.mix ??= { wk: 0, tr: 0, ga: 0 }; M.wk = damp(M.wk, wk, .08, dt); M.tr = damp(M.tr, tr, .07, dt); M.ga = damp(M.ga, ga, .07, dt);
    const stalk = b.low, turn = clamp(b.om / 5, -1, 1);
    const bob = M.wk * .38 * cos(2 * c1 + .6) + M.tr * .95 * cos(2 * c1 - .7) + M.ga * 1.7 * cos(2 * c1 - 5.0), sway = sin(c1 + .5) * M.wk;
    // --- 背骨
    param.root = [b.x, b.y, b.z]; param.yaw = b.yaw;
    param.hip.x = sway * .55 + (ov.hx || 0); param.hip.y = v.hy + bob + (ov.hy || 0); param.hip.z = v.hz + (ov.hz || 0);
    param.hip.pitch = (v.hp + M.wk * 1.2 * sin(2 * c1) + M.ga * 9 * sin(c1 - .5) + (ov.hp || 0)) * DEG; param.hip.roll = (v.hr + sway * 3.0 + M.tr * 2 * sin(c1) - turn * 7 * clamp(b.v / 150) + (ov.hr || 0)) * DEG; param.hip.yaw = (sin(c1) * (M.wk * 4.5 + M.tr * 2.5)) * DEG - turn * .24 * (1 - .4 * M.ga) + (ov.hyaw || 0) * DEG;
    param.spine.pitch = (v.sp - M.ga * 30 * cos(c1 + .3) + (ov.sp || 0)) * DEG; param.spine.yaw = (v.sy - sin(c1) * (M.wk * 7 + M.tr * 4) + (ov.sy || 0)) * DEG + turn * .52; param.spine.roll = (v.sr - sway * 4 + (ov.sr || 0)) * DEG;
    const slp = b.sleepy; b.breathT += dt * lerp(lerp(.42, 1 / 3.4, slp), 2.3, b.pant); b.pant = damp(b.pant, b.v > 160 ? 1 : 0, b.v > 160 ? 1.2 : 2.6, dt); param.breath = sin(TAU * b.breathT) * lerp(lerp(.012, .034, slp), .020, b.pant); param.breadth = v.bw; param.slack = v.sl;
    rig.spine(param); if (!b.free && b.base !== 'sphinx') { const lowY = b.y + 9.8 - rig.pos.chest[1]; if (lowY > 0) { param.hip.pitch += asin(min(.5, lowY / 16.5)); rig.spine(param); } } // 胸が床にめり込まないように
    const P = rig.pos, cy = rig.chestYaw, hy = rig.hipYaw;
    // --- 足
    const rest = (i, x0, z0, dYaw) => { const s = i % 2 ? -1 : 1, o = i < 2 ? P.chest : P.pelvis, y = (i < 2 ? cy : hy) + dYaw, lx = (i < 2 ? v.fx : v.bx) * s + (i < 2 ? v.fs : v.bs), lz = (i < 2 ? v.fz + (s > 0 ? .5 : -.5) * (1 - mv) : v.bz + (s > 0 ? -.4 : .4) * (1 - mv)); return [o[0] + x0 + cos(y) * lx + sin(y) * lz, GROUND + b.y, o[2] + z0 - sin(y) * lx + cos(y) * lz]; };
    let busy = 0; for (const f of F) if (f.sw) busy++;
    F.forEach((f, i) => {
      const o = ov.feet && ov.feet[i], to = rest(i, 0, 0, 0);
      if (b.fresh) { f.p = to; f.sw = 0; f.yaw = b.yaw; f.pitch = f.toe = 0; return; }
      if (o) { const k = o.k ?? 1; f.sw = 0; f.held = true; f.p = mixV(f.p, o.p, k); f.pitch = damp(f.pitch, o.pitch || 0, .03, dt); f.toe = damp(f.toe, o.toe || 0, .03, dt); f.yaw = f.yaw + wrapA((o.yaw ?? b.yaw) - f.yaw) * min(1, dt * 20); return; }
      if (b.free) { f.sw = 0; f.p = mixV(f.p, to, 1 - pow(2, -dt / .10)); f.pitch = damp(f.pitch, 0, .08, dt); f.toe = damp(f.toe, 0, .08, dt); f.yaw += wrapA((i < 2 ? cy : hy) - f.yaw) * min(1, dt * 8); return; }
      if (f.held) { f.held = false; if (f.p[1] > GROUND + .3 || dist(f.p, to) > 1.2) { f.sw = 2; f.t = 0; f.dur = .2; f.from = [...f.p]; f.lift = .6; } }
      if (b.moving) {
        const ps = (((b.phase - b.off[i]) % 1) + 1) % 1, s = (ps - duty) / (1 - duty), hipP = i < 2 ? P['n1'] : P.pelvis, far = hypot(f.p[0] - to[0], f.p[2] - to[2]);
        if (!f.sw && s > 0 && s < .8) { f.sw = 1; f.from = [...f.p]; f.s0 = s; f.lift = G.lift * (stalk ? .85 : 1); }
        if (!f.sw && far > 24 && s <= 0) { f.sw = 2; f.t = 0; f.dur = .13; f.from = [...f.p]; f.lift = 2.4; }
        if (f.sw === 1) {
          if (s <= 0) { f.sw = 0; f.p[1] = GROUND; f.pitch = 0; b.onStep && b.onStep(i, b.v); }
          else { const u = clamp((s - f.s0) / (1 - f.s0)), left = (1 - s) * (1 - duty) / hz, ahead = b.v * duty / hz * .5, yl = b.yaw + b.om * left * .8, T = rest(i, sin(yl) * (b.v * left + ahead), cos(yl) * (b.v * left + ahead), b.om * left * .8), e = u * u * (3 - 2 * u) * .75 + u * .25;
            f.p = [lerp(f.from[0], T[0], e), GROUND + f.lift * sin(PI * pow(u, .82)) + (f.from[1] - GROUND) * (1 - u), lerp(f.from[2], T[2], e)]; f.pitch = lerp(.95, -.28, smooth(u * 1.35)) * (i < 2 ? 1 : .8); f.toe = lerp(.9, -.2, smooth(u * 1.4)); f.yaw += wrapA(yl - f.yaw) * min(1, dt * 14); }
        } else if (!f.sw) { const back = ((P[i < 2 ? 'chest' : 'pelvis'][0] - f.p[0]) * fx + (P[i < 2 ? 'chest' : 'pelvis'][2] - f.p[2]) * fz) + (i < 2 ? v.fz : v.bz); f.pitch = ramp(3, 13, back) * .85; f.toe = f.pitch * .12; }
      } else if (f.sw === 1) { f.sw = 2; f.t = 0; f.dur = .15; f.from = [...f.p]; f.lift = .5; }
      if (!b.moving && !f.sw) { const e = hypot(f.p[0] - to[0], f.p[2] - to[2]); f.pitch = damp(f.pitch, 0, .05, dt); f.toe = damp(f.toe, 0, .05, dt); const pair = F[i ^ 1].sw || F[i ^ 2].sw; if (e > (b.still > .5 ? .9 : 1.8) && (!pair && busy < 2 || (i > 1 && e > 5 && b.base === 'sit'))) { f.sw = 2; f.t = 0; f.dur = clamp(.16 + e * .006, .16, .26) / b.quick; f.from = [...f.p]; f.lift = clamp(.9 + e * .16, 1, 3); busy++; } }
      if (f.sw === 2) { f.t += dt / f.dur; const u = clamp(f.t), e = smooth(u); f.p = [lerp(f.from[0], to[0], e), lerp(f.from[1], GROUND, e) + f.lift * sin(PI * u), lerp(f.from[2], to[2], e)]; f.pitch = damp(f.pitch, .5 * sin(PI * u), .03, dt); f.toe = f.pitch * .8; f.yaw += wrapA((i < 2 ? cy : hy) - f.yaw) * min(1, dt * 16); if (u >= 1) { f.sw = 0; f.p[1] = GROUND; } }
    });
    param.mt[0] = param.mt[1] = v.mt * DEG; for (let i = 2; i < 4; i++) param.mt[i - 2] += max(0, F[i].pitch) * .9 + (ov.mt || 0);
    for (let i = 0; i < 2; i++) { const f = F[i], rel = (f.p[0] - P.chest[0]) * sin(cy) + (f.p[2] - P.chest[2]) * cos(cy), load = f.p[1] < GROUND + .4 && !f.sw ? 1 : -.4, so = param.scS ??= [[0, 0], [0, 0]]; so[i][0] = damp(so[i][0], load * lerp(.35, 1.5, stalk) * clamp(b.v / 14 + (stalk ? .5 : 0)), .06, dt); so[i][1] = damp(so[i][1], clamp((rel - 1.4) * .20, -2.8, 3.2), .03, dt); param.sc[i] = so[i]; }
    // --- 頭：体が上下しても、頭の高さは保つ。視線は、目が先・頭が後
    const H = b.head, cyw = cy, hx = v.nx, tgt = add(P.n1, [cos(cyw) * hx + sin(cyw) * (v.nz + (ov.nz || 0)), v.ny + (ov.ny || 0), -sin(cyw) * hx + cos(cyw) * (v.nz + (ov.nz || 0))]); if (!(abs(H.y - tgt[1]) < 14)) H.y = tgt[1]; H.y = damp(H.y, tgt[1], ov.stiff ? .012 : lerp(.05, .10, clamp(b.v / 60)), dt); param.head = [tgt[0], H.y, tgt[2]];
    let wy = cyw, wp = (ov.lookP ?? (b.v > 6 ? -.10 : -.04)), gx = 0, gy = 0; const L = ov.look !== undefined ? ov.look : b.look;
    if (L) { const o = P.eyes ? P.eyes[0] : param.head, d = sub(L, o), hd = hypot(d[0], d[2]); wy = atan2(d[0], d[2]); wp = clamp(atan2(d[1], max(hd, 2)), -1.25, 1.05); const lim = lerp(1.35, .75, M.ga); let r = wrapA(wy - cyw); if (abs(r) > 2.5) r = sign(H.gy ? wrapA(H.yaw.v - cyw) || r : r) * lim; const rc = clamp(r, -lim, lim); gx = clamp((r - rc) * .5, -1, 1); wy = cyw + rc; }
    H.hold -= dt; if (H.hold <= 0 || abs(wrapA(wy - H.gy)) > .30 || abs(wp - H.gp) > .28) { if (abs(wrapA(wy - H.gy)) > .035 || abs(wp - H.gp) > .035) { H.gy = wy; H.gp = wp; H.hold = b.v > 30 ? .03 : .09; } }
    H.yaw.v = H.gy + wrapA(H.yaw.v - H.gy); spring(H.yaw, H.gy, ov.headHz || (b.sleepy > .5 ? 1.2 : 3.4), dt, .92); spring(H.pitch, H.gp + (ov.hpitch || 0), ov.headHz || (b.sleepy > .5 ? 1.2 : 3.2), dt, .95); spring(H.roll, (ov.hroll ?? (b.tilt || 0)) - turn * .10, 2.4, dt, .8);
    { let r = wrapA(H.yaw.v - cyw); if (abs(r) > 1.5) { H.yaw.v = cyw + clamp(r, -1.5, 1.5); } }
    param.headQ = qYPR(H.yaw.v, H.pitch.v, H.roll.v);
    const E = b.eye; E.gx = damp(E.gx, clamp((wrapA(wy - H.yaw.v)) * .55 + gx * .25, -.27, .27), .018, dt); E.gy = damp(E.gy, clamp((wp - H.pitch.v) * .45, -.22, .22), .018, dt);
    // まばたき
    E.next -= dt; if (E.next < 0 && E.wantLid > .5) { E.blink = 1; E.next = 2.2 + rnd() * 5; } let bl = 1; if (E.blink > 0) { E.blink -= dt / .17; bl = abs(clamp(E.blink) * 2 - 1); } if (E.slow > 0) { E.slow -= dt / 1.5; const u = 1 - clamp(E.slow); bl = min(bl, u < .3 ? 1 - smooth(u / .3) : u < .55 ? 0 : smooth((u - .55) / .45)); }
    E.lid = damp(E.lid, (ov.lid ?? E.wantLid), (ov.lid ?? E.wantLid) < E.lid ? .06 : .07, dt); E.open = min(E.lid, bl); E.pupil = damp(E.pupil, ov.pupil ?? E.wantPupil, .09, dt);
    param.jaw = spring(b.jaw, (ov.jaw || 0), 5, dt, .9);
    // 耳：左右が別々に音のするほうを向く
    const em = EARS[ov.ear || b.earMood]; for (let i = 0; i < 2; i++) { b.flick[i] = max(0, b.flick[i] - dt / .16); const fk = sin(PI * b.flick[i]); [em[0] - fk * .25, em[1] + (b.earTurn[i] || 0) + fk * .75, em[2] + fk * .25].forEach((to, j) => { param.ears[i][j] = spring(b.ear[i][j], to, 6, dt, .7); }); }
    if (rnd() < dt * (b.sleepy > .5 ? .10 : .16)) b.flick[rnd() < .5 ? 0 : 1] = 1;
    // --- 尾：根元から順に、少し遅れてついてくる
    const tm = b.tailMood, r0 = rig.tailRoot, n0 = tail[0], sp = [r0[0] - n0.p[0], r0[1] - n0.p[1], r0[2] - n0.p[2]]; n0.p = r0; let a = v.tb + (ov.tb || 0), y = v.ty, q = [...r0]; b.tip += dt * TAU * (tm === 'swish' ? 1.25 : tm === 'twitch' ? 2.6 : tm === 'calm' ? .28 : .16);
    for (let i = 1; i <= TAILN; i++) {
      const u = i / TAILN, wave = tm === 'swish' ? sin(b.tip - u * 2.2) * 30 * u : tm === 'twitch' ? pow(max(0, sin(b.tip * .5)), 3) * sin(b.tip * 2.3) * 46 * pow(u, 3) : tm === 'up' ? sin(b.tip * 5 - u * 2) * 5 : sin(b.tip - u * 1.6) * 13 * u, hook = tm === 'up' ? -max(0, u - .55) * 95 : 0;
      const yy = hy - (y + wave + (M.wk * 9 * sin(c1 - u * 2.4)) * u) * DEG - turn * .5 * u, aa = (a + hook + (M.ga * 16 * sin(c1 - 1 - u * 2.2)) * u) * DEG, d = [-sin(yy) * cos(aa), sin(aa), -cos(yy) * cos(aa)]; q = mad(q, d, TSEG); q[1] = max(q[1], 1.15 + b.y); a += v.tc * 9 / TAILN; y += v.tw * 9 / TAILN;
      const n = tail[i]; if (b.fresh) { n.p = [...q]; n.v = [0, 0, 0]; continue; } const k = lerp(520, 120, u), c = lerp(34, 13, u); for (let j = 0; j < 3; j++) { n.v[j] += (k * (q[j] - n.p[j]) - c * (n.v[j] - (i < 3 ? sp[j] / dt : 0) * .6)) * dt; n.p[j] += n.v[j] * dt; }
      const pr = tail[i - 1].p, dd = sub(n.p, pr), l = len(dd) || 1, np = mad(pr, dd, TSEG / l); if (np[1] < 1.1) { np[1] = 1.1; n.v[1] = max(0, n.v[1]); } n.p = np;
    }
    param.tail = tail.map((n) => n.p); b.still = b.v < 3 ? b.still + dt : 0; b.fresh = false; rig.rest(param);
  };
  b.pose = (n, rate = 2.1, free = false) => { b.base = n; b.rate = rate; b.free = free; };
  b.do = (name, fn, o = {}) => { b.act = { name, t: 0, fn, ...o }; return b.act; };
  b.cut = () => { b.act = null; };
  b.spheres = () => { const P = rig.pos, m = (p, r) => [p[0], max(p[1], r * .55), p[2], r]; return [m(P.pelvis, 5.2), m(P.s2, 5.2), m(P.chest, 5.4), m(P.head, 4.8), ...[0, 1, 2, 3].map((i) => m(P['paw' + i], 1.7)), m(P.el0, 2), m(P.el1, 2), m(P.kn0, 2.6), m(P.kn1, 2.6), m(P.tail[3], 1.5), m(P.tail[6], 1.4), m(P.tail[9], 1.3), m(P.tail[13], 1.2)]; };
  return b;
};

// ───────────────────────── 7. しぐさ
// どれも「構え → 動作 → 余韻」で書く。構えは大きく、動作は一気に、余韻は長めに。
const makeActs = (rig, b, rnd) => {
  const F = b.feet, W = (x, y, z) => [b.x + cos(b.yaw) * x + sin(b.yaw) * z, y + b.y, b.z - sin(b.yaw) * x + cos(b.yaw) * z];
  const key = (t, ks) => { if (t <= ks[0][0]) return ks[0][1]; for (let i = 1; i < ks.length; i++) if (t <= ks[i][0]) { const [a, x] = ks[i - 1], [c, y] = ks[i], u = smooth((t - a) / (c - a)); return typeof x === 'number' ? lerp(x, y, u) : mixV(x, y, u); } return ks[ks.length - 1][1]; };
  return {
    // お尻をふって狙う
    wiggle(sec, after) { b.pose('aim', 3.2); b.low = 1; let ph = 0; return b.do('wiggle', (A, dt) => { const u = clamp(A.t / sec), e = ramp(.12, .35, u) * (1 - ramp(.93, 1, u)), hz = lerp(2.6, 4.0, u); ph += dt * hz * TAU; if (A.t >= sec) A.done = true; const s = sin(ph); return { hx: 1.35 * s * e, hr: 0, hyaw: 5 * s * e, sy: -7 * s * e, hy: .35 * abs(s) * e, ear: 'hunt', pupil: .94, add: { hy: -.8 * u, hz: -.6 * u } }; }, { after }); },
    // 飛びつく（tx, tz は前足で押さえる場所）
    pounce(tx, tz, onLand) {
      const x0 = b.x, z0 = b.z, yaw = atan2(tx - x0, tz - z0), reachF = 12.0, dx = sin(yaw), dz = cos(yaw), D = max(0, hypot(tx - x0, tz - z0) - reachF), T = clamp(.25 + D * .0021, .27, .52), h = clamp(5 + D * .13, 6, 24), PRE = .10; let plant = null, landed = false;
      b.low = 0; b.v = 0; b.wantV = 0; b.wantYaw = yaw; b.quick = 2.2;
      return b.do('pounce', (A) => {
        const t = A.t, u = clamp((t - PRE) / T);
        if (t < PRE) return { base: 'aim', rate: 7, add: { hy: -2.0, hz: -1.9 }, ear: 'hunt', pupil: .95 };
        plant ||= F.map((f) => [...f.p]);
        if (u < 1) {
          b.yaw = b.yaw + wrapA(yaw - b.yaw) * min(1, u * 2); b.x = x0 + dx * D * u; b.z = z0 + dz * D * u; b.y = max(.001, 4 * h * u * (1 - u));
          const sx = cos(yaw), sz = -sin(yaw), fr = (i) => { const s = i ? -1 : 1, tuck = W(2.3 * s, 7.5 + i, 12.5), out = W(1.9 * s, 5.5, 20.0 - i), hit = [tx + sx * 1.5 * s, GROUND, tz + sz * 1.5 * s]; return u < .34 ? mixV(plant[i], tuck, smooth(u / .34)) : u < .72 ? mixV(tuck, out, smooth((u - .34) / .38)) : mixV(out, hit, pow((u - .72) / .28, 1.3)); };
          const bk = (i) => { const s = i ? -1 : 1, off = .17, trail = W(2.5 * s, 3.2, -24 + i * 1.5), land = W(3.3 * s, 2.6, -7 + i); return u < off ? plant[i + 2] : u < .55 ? mixV(plant[i + 2], trail, smooth((u - off) / (.55 - off))) : mixV(trail, land, smooth((u - .55) / .45)); };
          const pf = key(u, [[0, .4], [.3, .9], [.7, .1], [1, -.1]]), pb = key(u, [[0, .5], [.17, 1.1], [.5, 1.2], [1, .1]]);
          return { base: 'stand', rate: 6, stiff: true, hp: key(u, [[0, 6], [.16, 30], [.55, 4], [1, -24]]), sp: key(u, [[0, -14], [.22, 18], [.55, 8], [1, -20]]), hy: key(u, [[0, -3], [.2, 1], [1, 0]]), tb: key(u, [[0, -30], [.4, -46], [1, 26]]), ny: key(u, [[0, -2], [1, -3]]), nz: 1.4, headHz: 7, feet: [{ p: fr(0), pitch: pf }, { p: fr(1), pitch: pf }, { p: bk(0), pitch: pb }, { p: bk(1), pitch: pb }], ear: 'hunt', pupil: .95 };
        }
        if (!landed) { landed = true; b.x = x0 + dx * D; b.z = z0 + dz * D; b.y = 0; b.yaw = yaw; b.base = 'pin'; b.rate = 3.4; for (const k in b.S) b.S[k].d *= .3; b.S.hy.d = -95; b.S.ny.d = -50; b.quick = 1; F[0].p[1] = F[1].p[1] = GROUND; onLand && onLand(); }
        if (t > PRE + T + .17) A.done = true; const e = 1 - ramp(0, .16, t - PRE - T); // 着地の形から、押さえこむ形へ。1コマで飛ばさない
        return { base: 'pin', rate: 4, ear: 'hunt', pupil: .9, hp: -24 * e, sp: -20 * e, tb: 26 * e, ny: -3 * e, nz: 1.4 * e };
      }, { plant: true, hold: true });
    },
    // 前足でちょいちょい触る
    bat(i, p, onHit) { let a = null, hit = false; const s = i ? -1 : 1; return b.do('bat', (A) => { const t = A.t, C = rig.pos.chest; a ||= [...F[i].p]; let d = sub(p, C); d[1] = 0; const l = hypot(d[0], d[2]) || 1, q = l > 19 ? [C[0] + d[0] / l * 19, p[1], C[2] + d[2] / l * 19] : p; const up = add(mixV(a, q, .42), [0, 10.5, 0]), hitP = [q[0], q[1], q[2]], drag = add(mixV(hitP, a, .20), [0, -q[1] * .55, 0]);
      if (!hit && t > .22) { hit = true; onHit && onHit(); } if (t > .62) A.done = true; const pos = key(t, [[0, a], [.15, up], [.17, up], [.23, hitP], [.27, hitP], [.38, drag], [.62, [a[0], GROUND, a[2]]]]);
      return { feet: { [i]: { p: pos, pitch: key(t, [[0, 0], [.13, 1.1], [.18, -.5], [.24, .1], [.4, .3], [.62, 0]]) } }, look: q, sy: -s * 7 * ramp(0, .15, t) * (1 - ramp(.4, .62, t)), hr: s * 3 * ramp(0, .15, t) * (1 - ramp(.4, .62, t)), nz: 1.2 * ramp(0, .2, t) * (1 - ramp(.4, .62, t)), ny: -1.4 * ramp(0, .2, t) * (1 - ramp(.4, .62, t)), ear: 'alert', pupil: .88 }; }, { plant: true }); },
    // 押さえた前足の下をのぞく
    peek(i, onOpen) { let a = null, op = false; const s = i ? -1 : 1; return b.do('peek', (A) => { const t = A.t; a ||= [...F[i].p]; if (!op && t > .30) { op = true; onOpen && onOpen(); } if (t > 1.35) A.done = true; const e = ramp(0, .32, t) * (1 - ramp(1.0, 1.35, t)); const R = [cos(b.yaw) * s, 0, -sin(b.yaw) * s];
      return { feet: { [i]: { p: [a[0] + R[0] * 3.4 * e, GROUND + 5.0 * e, a[2] + R[2] * 3.4 * e], pitch: .9 * e } }, ny: -1.6 * e, nz: 1.2 * e, look: [a[0], 0, a[2]], hroll: -s * .30 * e, ear: 'alert', pupil: .9 }; }, { plant: true }); },
    // 毛づくろい（前足をなめて、顔をふく）
    groom(i = 0, licks = 5, wipes = 2) {
      const s = i ? -1 : 1, t1 = .42, t2 = t1 + licks * .34, t3 = t2 + wipes * .72, t4 = t3 + .4; let a = null;
      return b.do('groom', (A) => { const t = A.t; a ||= [...F[i].p]; const H = rig.pos.head, q = rig.q.head, at = (v) => add(H, qRot(q, v)), mouth = at([.9 * s, -2.6, 7.4]); let p, look, pit, roll = 0, lid = .35;
        if (t < t1) { p = mixV(a, mouth, smooth(t / t1)); pit = -.42 * smooth(t / t1); } else if (t < t2) { const w = sin((t - t1) / .34 * TAU); p = add(mouth, [0, .5 * w, 0]); pit = -.44 + .13 * w; lid = .22; } else if (t < t3) { const u = ((t - t2) / .72) % 1, k = u < .45 ? smooth(u / .45) : 1 - smooth((u - .45) / .55); p = mixV(at([1.6 * s, -1.9, 6.6]), at([3.3 * s, 4.4, 2.4]), k); pit = -.50 - .10 * k; roll = -s * .30 * k; lid = .04; } else { p = mixV(mouth, [a[0], GROUND, a[2]], smooth((t - t3) / .4)); pit = -.3 * (1 - smooth((t - t3) / .4)); }
        if (t > t4) A.done = true; const e = ramp(0, t1, t) * (1 - ramp(t3, t4, t));
        return { feet: { [i]: { p, pitch: .9 * e, k: .5 } }, look: null, lookP: pit, hroll: roll, lid, ny: -1.2 * e, ear: 'calm', headHz: 5, sy: -s * 5 * e }; }, { plant: true });
    },
    yawn() { return b.do('yawn', (A) => { const t = A.t, o = ramp(.15, .75, t) * (1 - ramp(1.15, 1.5, t)); if (t > 1.7) A.done = true; return { jaw: .78 * o, hpitch: .30 * o, lid: 1 - .97 * ramp(.1, .55, t) * (1 - ramp(1.35, 1.7, t)), ear: o > .3 ? 'back' : 'calm', headHz: 2.2 }; }, { plant: true }); },
    // 前足を伸ばして、のびをする
    stretch(after) { b.pose('bow', 1.5); return b.do('stretch', (A) => { const t = A.t, o = ramp(.45, 1.0, t) * (1 - ramp(1.45, 1.9, t)); if (t > 1.95) A.done = true; return { hpitch: .16 * o, jaw: .55 * o * ramp(.7, .95, t), lid: 1 - .95 * o, ear: o > .4 ? 'back' : 'calm', sp: 6 * o, tb: 14 * o }; }, { after }); },
  };
};

// ───────────────────────── 8. 気持ち
// 台本ではなく、灯りの動き・興味・元気・眠気から、その場で次の行動を選ぶ。
// env: { light:灯り, route(行き先):道順, clear(行き先):まっすぐ跳べるか, spot(姿勢, 近くの点, 広さ):文字と絵に重ならない場所, artSpot(絵), inView(), U:座標の換算, camera:見ている人の方向 }
const makeBrain = (env, rig, b, acts, rnd) => {
  const L = env.light, U = env.U, m = { st: 'dark', t: 0, energy: 1, fun: 0, wake: 0, path: null, goal: null, spd: 0, bats: 0, batT: 0, bored: 0, leaps: 0, pet: 0, seen: null, re: 0, met: false, art: null, tired: 0, plan: null, log: [] };
  const to = (st, o = {}) => { if (m.st === 'pet') { b.quick = 1; b.tilt = 0; } m.st = st; m.t = 0; m.n = 0; Object.assign(m, o); m.log.push(st); if (m.log.length > 60) m.log.shift(); };
  const awake = () => { b.sleepy = 0; b.eye.wantLid = 1; b.free = false; b.earTurn = [0, 0]; };
  const mood = (ear, tail) => { b.earMood = ear; b.tailMood = tail; };
  const halt = () => { m.path = null; b.wantV = 0; b.wantYaw = null; b.low = 0; };
  const lightP = () => [L.x, L.y * (L.caught > .5 ? .2 : 1), L.z], dL = () => hypot(L.x - b.x, L.z - b.z), faceTo = (x, z) => { b.wantYaw = atan2(x - b.x, z - b.z); };
  const off = (x, z) => abs(wrapA(atan2(x - b.x, z - b.z) - b.yaw));
  const sees = () => L.on && !L.art;                          // 灯りが見えているか
  const send = (x, z, spd) => { m.goal = [x, z]; m.spd = spd; m.path = env.route([b.x, b.z], [x, z]); m.re = .14; };
  // 道順に沿って進む。着いたら true
  const walk = (dt, stop = 2.5) => {
    const p = m.path; if (!p || !p.length) { b.wantV = 0; return true; }
    while (p.length > 1 && hypot(p[0][0] - b.x, p[0][1] - b.z) < 9 + b.v * .03) p.shift(); const [x, z] = p[0], d = hypot(x - b.x, z - b.z); let rem = d; for (let i = 1; i < p.length; i++) rem += hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    if (p.length === 1 && (d < stop || (d < 7 && off(x, z) > 1.5))) { b.wantV = 0; if (b.v < 30) { m.path = null; b.wantYaw = null; return true; } return false; }
    faceTo(x, z); b.wantV = min(m.spd, sqrt(2 * (m.spd > 200 ? 700 : 260) * rem) * .8 + 6); if (!env.inView(40)) b.wantV = max(b.wantV, 260); return false;
  };
  // 灯りのそばへ寄る場所。できるだけ顔がこちらに見える側から近づく
  const beside = (r = 25) => { if (L.link && env.linkSpot) { const q = env.linkSpot(); if (q) return q; } let x = b.x - L.x, z = b.z - L.z; const l = hypot(x, z) || 1; x /= l; z = z / l - .38; const k = hypot(x, z) || 1, q = [L.x + x / k * r, L.z + z / k * r]; return env.fit ? env.fit(q, r) : q; };

  const best = () => { if (L.link || !env.reach) return false; const q = env.reach(beside()); return hypot(q[0] - b.x, q[1] - b.z) < 12; }; // もう、これ以上そばへは行けない席に居る

  const think = () => {
    if (L.art && env.artSpot) { m.waited = 0; to('toArt', { art: L.art }); return; }
    if (!sees()) { to('lost'); return; }
    const d = dL(), play = m.fun > .45 && m.energy > .18;
    if (m.tired > 0) { to('lounge'); return; }
    if (L.link && d < 92 && !env.covers()) { to('near'); return; } // リンクの文字を隠していなければ、そこで待つ
    if (d < 30 && !L.link) { to('near'); return; }
    if (play && !L.link && d < 105 && L.speed < 90 && env.clear([L.x, L.z])) { to(d > 62 ? 'stalk' : 'aim'); return; }
    if ((d > 34 || L.link) && (m.bored <= 0 || m.fun > .3)) { to('follow'); return; }
    to('watch');
  };

  const ST = {
    // 暗がりで、目だけが開く
    dark() { mood('alert', 'calm'); b.eye.wantLid = m.t > 1.0 ? 1 : 0; b.eye.wantPupil = .9; b.look = L.on ? lightP() : null; if (m.t > 1.7 && L.on) { if (m.fun > .08 || dL() < 90 || m.t > 3.2 || L.artT > .8) { m.met = true; to('up'); } } if (m.t > 16 && !L.on) to('doze'); },
    // 出さない間
    away() { halt(); b.look = null; b.eye.wantLid = 0; mood('calm', 'still'); },
    // 起き上がる
    up() { awake(); b.look = L.on ? lightP() : null; mood('alert', 'calm'); if (!m.n) { m.n = 1; b.pose('crouch', 2.4); } if (m.t > .32 && m.n === 1) { m.n = 2; b.pose('stand', 2.2); } if (m.t > .62) { if (m.slow && m.fun < .5) { to('stretch', { slow: 0 }); acts.stretch(); } else think(); } },
    stretch() { b.look = null; if (!b.act) { b.pose('stand', 2); if (m.t > 2.2) think(); } },
    // 見ているだけ
    watch() { halt(); b.look = lightP(); mood('alert', m.fun > .3 ? 'twitch' : 'calm'); b.eye.wantPupil = lerp(.5, .85, m.fun); if (m.t > .5 && b.base !== 'sit' && b.v < 5) b.pose('sit', 1.3); if (!sees()) return to('lost'); if (off(L.x, L.z) > 1.0) faceTo(L.x, L.z); if (m.t > .7 && (m.fun > .3 || (m.bored <= 0 && dL() > 34))) return think(); if (m.t > 6 && m.fun < .1) to('rest'); },
    // ついていく
    follow(dt) {
      if (L.art) { if (L.artT > .3) return think(); } else if (!L.on) return think(); awake(); if (b.base !== 'stand') b.pose('stand', 2.6); b.low = 0; const d = dL(), P = lightP(); b.look = P; mood('alert', b.v > 150 ? 'calm' : m.fun > .5 ? 'swish' : 'up'); b.eye.wantPupil = lerp(.5, .9, m.fun);
      if ((m.re -= dt) < 0 || !m.path) { const q = beside(L.link ? 32 : 25), far = hypot(q[0] - b.x, q[1] - b.z), hot = m.fun > .4; send(q[0], q[1], far > 170 ? (hot ? 400 : 175) : far > 80 ? (hot ? 270 : 125) : far > 40 ? (hot ? 150 : 78) : 58); if (!m.met) m.spd = min(m.spd, 60); }
      const there = walk(dt); if (m.fun > .45 && m.energy > .18 && !L.link && L.still > .16 && d < 95 && d > 30 && env.clear([L.x, L.z])) { b.wantV = 0; return to(d > 66 ? 'stalk' : 'aim'); } if (there || (d < 26 && !L.link)) { m.met = true; b.wantV = 0; return to('near'); }
    },
    // 低い姿勢で忍び寄る。灯りが動くと、ぴたりと止まる
    stalk(dt) { awake(); const d = dL(); b.look = lightP(); mood('hunt', 'twitch'); b.eye.wantPupil = .92; b.low = 1; if (b.base !== 'crouch') b.pose('crouch', 2.8); if (!sees()) return think(); if (L.speed > 420 || d > 125) return to('follow'); faceTo(L.x, L.z); b.wantV = L.speed > 60 ? 0 : lerp(20, 34, clamp((d - 50) / 40)); if (d < 60 || m.t > 2.4) { b.wantV = 0; if (!env.clear([L.x, L.z]) || L.link) return to('follow'); return to('aim'); } },
    // お尻をふる
    aim() { awake(); b.wantV = 0; b.look = lightP(); mood('hunt', 'twitch'); if (off(L.x, L.z) > .22) faceTo(L.x, L.z); if (!m.n) { m.n = 1; acts.wiggle(.62 + rnd() * .55); } if (!sees() || L.link) { b.cut(); return think(); } if (dL() > 120 || L.speed > 700) { b.cut(); return to('follow'); } if (!b.act) { if (off(L.x, L.z) > .5) { m.n = 0; return; } const d = dL(), lead = min(.16, d / 900); if (!env.clear([L.x, L.z])) return to('follow'); to('leap'); m.energy -= .15; m.leaps++; const tx = L.x + clamp(L.vx * lead, -16, 16), tz = L.fz + clamp(L.vz * lead, -16, 16); m.hitAt = [tx, tz]; acts.pounce(tx, tz, () => { const hit = hypot(L.x - tx, L.fz - tz) < 12 && sees(); m.hit = hit; env.landed(hit, tx, tz); }); } },
    leap() { b.look = m.hitAt ? [m.hitAt[0], 1, m.hitAt[1]] : lightP(); if (!b.act) to(m.hit ? 'pin' : 'miss'); },
    // つかまえた：前足で押さえる
    pin() { mood('hunt', 'swish'); b.eye.wantPupil = .85; const [x, z] = m.hitAt; b.look = [x, .5, z]; const slip = hypot(L.x - x, L.fz - z); if (slip > 7 || !sees()) { env.release(); m.fun = min(1.2, m.fun + .25); if (!b.act || b.act.name === 'peek') { b.cut(); return to('oh'); } } if (m.t > 1.25 && !m.n && !b.act) { m.n = 1; acts.peek(rnd() < .5 ? 0 : 1, () => env.release()); } if (m.n && !b.act) { m.fun *= .55; to('oh'); } },
    miss() { mood('alert', 'swish'); b.look = lightP(); if (m.t > .28) { b.pose('stand', 2.6); think(); } },
    // 逃げられた：耳を立てて、見失った先を追う
    oh() { mood('alert', 'swish'); b.look = sees() ? lightP() : null; b.eye.wantPupil = .85; if (m.t > .30) { b.pose('stand', 2.8); think(); } },
    // そばに座って、ちょいちょい触る
    near(dt) {
      awake(); halt(); const d = dL(); if (!sees()) return think(); b.look = lightP(); mood('alert', m.fun > .3 ? 'twitch' : 'calm'); b.eye.wantPupil = lerp(.42, .85, m.fun); if (off(L.x, L.z) > .45 && !b.act) faceTo(L.x, L.z);
      if (b.v < 6 && b.base !== 'sit' && m.t > .15) { b.pose('sit', 1.5); m.batT = .8 + rnd() * .6; }
      if ((d > (L.link ? 96 : 39) || (L.link && m.t > .8 && L.still > .15 && env.covers())) && !b.act) { if (m.t > .35 && ((m.re -= dt) < 0) && (m.re = .3, !best())) { b.pose('stand', 2.4); return think(); } } if (d < 17 && m.pet < .2 && L.still > .4 && !b.act && m.t > .3) return to('scoot'); m.batT -= dt; if (m.fun > .62 && m.energy > .18 && d > 23 && L.still > .22 && !L.link && m.t > .5 && !b.act && env.clear([L.x, L.z])) { m.bats = 0; return to('aim'); }
      if (b.base === 'sit' && !b.act && m.batT < 0 && d < 37 && off(L.x, L.z) < .7 && !L.link && m.bats < 5) { const side = sin(wrapA(atan2(L.x - b.x, L.z - b.z) - b.yaw)); m.bats++; m.batT = 1.1 + rnd() * 2.4; acts.bat(side > 0 ? 0 : 1, [L.x, 7.5, L.z], () => env.tap()); }
      if (L.still > 5.5 && m.t > 5 && !b.act) { m.bats = 0; m.bored = 9; to('rest', { by: 1 }); }
    },
    // 灯りに近すぎたので、少しよけて向き直る
    scoot(dt) { awake(); if (!sees()) return think(); if (!m.n) { m.n = 1; b.pose('stand', 2.6); const q = beside(27); send(q[0], q[1], 46); } b.look = lightP(); mood('alert', 'calm'); if (walk(dt, 2.5) || m.t > 2.2) { halt(); to('near'); } },
    // 絵の前へ。灯りが絵の中へ消えたので、出てくるのを待つ
    toArt(dt) { awake(); if (!L.art) { if (sees() || !L.on) return think(); } if (L.art && L.art !== m.art) { m.art = L.art; m.n = 0; } if (!m.n) { m.n = 1; m.path = null; const s = env.artSpot(m.art); if (!s || hypot(s[0] - b.x, s[1] - b.z) < 14) return to('atArt'); send(s[0], s[1], hypot(s[0] - b.x, s[1] - b.z) > 110 ? 150 : 72); } b.look = env.onArt(m.art); mood('alert', 'up'); b.eye.wantPupil = .6; if (b.base !== 'stand') b.pose('stand', 2.4); if (walk(dt, 3)) to('atArt'); },
    atArt(dt) {
      halt(); if (!L.art) { b.look = L.on ? lightP() : null; mood('alert', 'swish'); if ((m.away = (m.away || 0) + dt) > .34) { m.away = 0; if (m.wait > 2.5 && L.on) m.fun = max(m.fun, .55); m.wait = 0; b.pose('stand', 2.4); return think(); } return; }
      m.away = 0; m.wait = (m.wait || 0) + dt; if (L.art !== m.art) return to('toArt', { art: L.art }); const P = env.onArt(m.art); b.look = P; mood('alert', 'calm'); b.eye.wantPupil = .55; if (off(P[0], P[2]) > .30) faceTo(P[0], P[2]);
      if (m.wait < 26) { if (b.base !== 'sit' && m.t > .12) b.pose('sit', 1.3); } else if (b.base !== 'sphinx') b.pose('sphinx', 1.1); if (m.t > 6 && rnd() < dt * .1) b.eye.slow = 1; if (m.wait > 48) { m.waited = 1; m.wait = 0; to('lie'); }
    },
    // 見失った
    lost() { halt(); mood('alert', 'calm'); b.look = m.seen; b.eye.wantPupil = .7; if (sees() || L.art) { if (m.t > .25) return think(); } if (m.t > .9 && b.base !== 'sit' && b.base !== 'sphinx') b.pose('sit', 1.6); if (m.t > 2.6) to('rest'); },
    // ひと休み：文字に重ならない場所へ行き、毛づくろいをして、眠る
    rest(dt) {
      if (m.hey()) return think(); mood('calm', 'calm'); b.eye.wantPupil = .45; b.low = 0;
      if (!m.n) { m.n = 1; const s = env.spot('curl', m.by ? [b.x, b.z] : null); if (s && hypot(s[0] - b.x, s[1] - b.z) > 9) { b.pose('stand', 2); send(s[0], s[1], 60); m.n = 2; } else m.n = 3; }
      if (m.n === 2) { b.look = null; if (walk(dt, 3)) m.n = 3; else return; }
      if (m.n === 3) { m.n = 4; m.t = 0; b.pose('sit', 1.25); b.wantYaw = clamp(wrapA(b.yaw), -.9, .9); }
      if (m.n === 4 && m.t > 1.2) { b.wantYaw = null; m.n = 5; if (rnd() < .8) acts.groom(rnd() < .5 ? 0 : 1, 4 + floor(rnd() * 3), 1 + floor(rnd() * 2)); } if (m.n === 5) { b.look = null; if (!b.act) { m.n = 6; m.t = 0; } }
      if (m.n === 6) { b.look = L.on && sees() ? lightP() : null; if (m.t > 1.6) { m.n = 7; acts.yawn(); } } if (m.n === 7 && !b.act) to('lie');
    },
    // 「眠らせる」を押された時：文字と絵に重ならない近くの場所まで行って丸くなる
    bed(dt) { b.look = null; mood('calm', 'calm'); b.eye.wantPupil = .45; if (!m.n) { halt(); m.n = 1; b.pose('stand', 2.4); const s = env.spot('curl', [b.x, b.z]); if (s && hypot(s[0] - b.x, s[1] - b.z) > 4) { send(s[0], s[1], 84); m.n = 2; } } if (m.n === 2 && m.t < 12 && !walk(dt)) return; to('lie'); },
    // くるりと丸くなって眠る
    lie(dt) { if (m.hey() && m.t < 1.2) { awake(); b.pose('stand', 2.4); return to('follow'); } b.look = null; if (!m.n) { halt(); m.n = 1; b.pose('crouch', 1.7); b.wantYaw = 3.55 + (rnd() - .5) * .3; } if (m.n === 1 && m.t > .75 && (abs(wrapA(b.wantYaw - b.yaw)) < .15 || m.t > 2.2)) { m.n = 2; m.t = 0; b.wantYaw = null; b.pose('curl', .72, true); mood('sleep', 'still'); } if (m.n === 2) { b.sleepy = damp(b.sleepy, 1, .5, dt); b.eye.wantLid = m.t > 1.0 ? 0 : .5; if (m.t > 2.6) to('sleep'); } },
    // 眠る。灯りが近づくと、まず耳だけが動く
    sleep(dt) { b.sleepy = 1; b.free = true; b.look = null; b.eye.wantLid = m.wake > .42 ? .34 : 0; mood('sleep', 'still'); const d = dL(); if (sees() && d < 95) { const a = wrapA(atan2(L.x - b.x, L.z - b.z) - b.head.yaw.v), k = ramp(95, 45, d); b.earTurn = [(a > 0 ? -.35 : .2) * k, (a < 0 ? -.35 : .2) * k]; } else b.earTurn = [0, 0]; if (m.rest) return; if (m.waited && sees()) { m.waited = 0; if (d < 160) { m.wake = 1.1; m.fun = max(m.fun, .5); } } if (m.wake > 1) { m.wake = 0; m.energy = max(m.energy, .7); m.tired = 0; to('up', { slow: 1 }); } },
    doze() { b.pose('sphinx', 1.2); b.sleepy = 1; b.eye.wantLid = 0; b.look = null; mood('calm', 'still'); if (m.wake > .5 || (L.on && m.fun > .25)) { m.wake = 0; m.met = true; to('up'); } },
    // 疲れたので、寝そべって目だけで追う
    lounge(dt) { halt(); if (b.base !== 'sphinx') b.pose('sphinx', 1.3); mood('alert', 'swish'); b.look = sees() ? lightP() : null; b.eye.wantPupil = .6; m.tired -= dt; if (sees() && off(L.x, L.z) > 1.2) faceTo(L.x, L.z); if (m.tired <= 0) { m.energy = max(m.energy, .6); if (L.art || m.fun > .3) { b.pose('stand', 2); think(); } else to('rest', { by: 1 }); } },
    // 触れられた：手を止めて、こちらを見る。それからゆっくり目を閉じる
    pet(dt) { halt(); if (!m.n) { m.n = 1; b.eye.wantLid = 1; b.quick = .55; } if (!b.free && abs(wrapA(b.yaw)) > 1.25) b.wantYaw = sign(wrapA(b.yaw)) * .75; mood(m.t < 1.0 ? 'alert' : 'pet', 'calm'); b.look = add(rig.pos.head, add(mul(env.camera, 120), [0, m.t > 2.4 ? -18 : 0, 0])); b.eye.wantPupil = .55; if (m.t > 1.3 && m.n === 1) { m.n = 2; b.eye.slow = 1; } if (m.t > 2.4) { b.eye.wantLid = .06; b.tilt = damp(b.tilt || 0, (L.x > rig.pos.head[0] ? 1 : -1) * .22, .25, dt); } if (m.pet <= 0 && m.t > 1.6) { b.eye.wantLid = 1; if (m.back === 'sleep') { b.eye.wantLid = 0; m.fun = 0; to('sleep'); } else to(b.base === 'sit' ? 'watch' : 'lounge', { tired: .5 }); } },
  };
  // 灯りに誘われたか
  m.hey = () => !m.rest && (L.art && L.artT > .5 && !m.waited ||  sees() && (m.fun > .5 || (m.fun > .2 && dL() < 70)));
  m.step = (dt) => {
    m.t += dt; m.bored = m.fun > .5 ? 0 : max(0, m.bored - dt); if (sees()) m.seen = lightP(); const d = dL();
    m.fun = clamp(m.fun + (sees() ? dt * (clamp((L.speed - 160) / 900, 0, 1.6) * .9 + (d < 65 && L.speed > 40 ? .45 : 0)) + L.jerk * .16 : 0) - dt * (L.speed > 160 ? .02 : .13), 0, 1.2); L.jerk = 0;
    m.energy = clamp(m.energy + dt * (b.v > 200 ? -.045 : b.v > 80 ? -.012 : m.st === 'sleep' ? .10 : .035)); if (m.energy < .16 && m.tired <= 0 && !b.y && ['near', 'watch', 'oh', 'miss', 'follow'].includes(m.st)) { m.tired = 6 + rnd() * 4; to('lounge'); }
    if (m.st !== 'sleep' && m.st !== 'doze') m.wake = 0; else m.wake = clamp(m.wake + (sees() && d < 95 && L.speed > 25 ? dt * (.12 + clamp(L.speed / 500, 0, 1.4)) * ramp(95, 30, d) * 1.5 : m.fun > .8 ? dt * .35 : -dt * .16), 0, 1.3); if (L.poke) { m.wake = max(m.wake, 1.1); L.poke = 0; }
    // 体の上でゆっくり動かすと、なでたことになる
    if (sees() && L.speed < 520 && L.speed > 8 && env.over()) m.pet = min(1.4, m.pet + dt * 2.2); else m.pet = max(0, m.pet - dt * 1.1); if (m.pet > .75 && ['near', 'watch', 'rest', 'lounge', 'sleep', 'atArt', 'lost'].includes(m.st) && (!b.act || b.act.name === 'groom')) { b.cut(); m.back = m.st; m.wake = 0; to('pet'); }
    (ST[m.st] || ST.watch)(dt);
  };
  m.to = to; m.think = think; return m;
};

// ───────────────────────── 9. ページに住まわせる
// 守ること：絵の上には1画素も描かない／クリックは全部うしろのページへ通す／休む時は文字に重ならない場所を選ぶ
//         動きを減らす設定の人には、眠っている姿だけを見せる／WebGL2 が無い端末では何も出さない
const LINKS = 'a[href],button,input,select,textarea,summary,label,[role=button]';
function mount(options = {}) {
  const o = { scale: 0, res: 3, elev: 32, art: 'img', avoid: '.island,[data-crow-avoid]', isle: '.island', touch: true, when: '', seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0, manual: false, onState: null, zIndex: 60, ...options };
  const W = window, D = document, root = D.documentElement, rnd = makeRandom(o.seed), api = { version: '1.2', state: 'loading', options: o };
  const store = { get() { try { return localStorage.getItem('crow'); } catch { return null; } }, set(v) { try { localStorage.setItem('crow', v); } catch { /* 保存できない環境では、その場限り */ } } };
  const reduce = W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)').matches; let resting = reduce || store.get() === 'rest';

  // --- 重ねる層。スクロールで揺れないように、ページの座標に置く
  const layer = D.createElement('div'), cv = D.createElement('canvas'), gv = D.createElement('canvas'), kv = D.createElement('canvas'); layer.className = 'crow-layer'; layer.setAttribute('aria-hidden', 'true');
  layer.style.cssText = `position:absolute;left:0;top:0;width:100%;height:0;overflow:hidden;pointer-events:none;z-index:${o.zIndex};contain:strict`;
  gv.style.cssText = cv.style.cssText = kv.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;will-change:transform'; cv.style.opacity = 0; if (o.keep) cv.dataset.keep = 1; if (o.soft) cv.dataset.soft = 1; layer.append(gv, cv, kv);
  const css = D.createElement('style'); css.textContent = '@media print{.crow-layer{display:none}}'; D.head.append(css); D.body.append(layer);

  // --- 座標：床は画面の奥へ倒れた面。画面の縦の動きは、床の上では長くなる
  const elev = o.elev * DEG, se = sin(elev), ce = cos(elev); let s = o.scale || (W.innerWidth < 700 ? 2.35 : 2.7);
  const U = { wx: (x) => x / s, wz: (y) => y / (s * se), px: (x) => x * s, py: (z) => z * s * se }, camera = [0, se, ce];
  const view = () => ({ x: W.scrollX, y: W.scrollY, w: root.clientWidth, h: W.innerHeight });

  // --- 絵・近づかない所・文字の場所
  let arts = [], walls = [], words = null, layoutAt = -1;
  const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left + W.scrollX, t: r.top + W.scrollY, r: r.right + W.scrollX, b: r.bottom + W.scrollY }; };
  const tint = (img) => { // 絵の左半分・右半分の色を取り、クロウを照らす光にする（data-crow-light があれば、その値を使う）
    if (img.dataset.crowLight) return img.dataset.crowLight.split(';').map((v) => v.split(',').map(Number)); const lin = (v) => pow(v / 255, 2.2); try { const c = D.createElement('canvas'); c.width = c.height = 6; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, 6, 6); const d = x.getImageData(0, 0, 6, 6).data, avg = (xs, ys) => { const a = [0, 0, 0]; let n = 0; for (const j of ys) for (const i of xs) { const k = (j * 6 + i) * 4; for (let q = 0; q < 3; q++) a[q] += lin(d[k + q]); n++; } return a.map((v) => v / n + .012); }; return [avg([0, 1, 2], [2, 3, 4, 5]), avg([3, 4, 5], [2, 3, 4, 5])]; } catch { return [[.35, .32, .28], [.35, .32, .28]]; }
  };
  const tints = new WeakMap();
  const measure = () => {
    const H = max(D.body.getBoundingClientRect().bottom + W.scrollY, root.clientHeight); if (abs(parseFloat(layer.style.height) - H) > .5) layer.style.height = H + 'px';
    const next = []; for (const e of D.querySelectorAll(o.art)) { if (layer.contains(e)) continue; const r = box(e); if (r.r - r.l < 90 || r.b - r.t < 70) continue; if (e.complete && e.naturalWidth && !tints.has(e)) tints.set(e, tint(e)); next.push({ e, ...r, c: tints.get(e) || [[.2, .19, .17], [.2, .19, .17]] }); }
    const sig = (a) => a.map((r) => [r.l, r.t, r.r, r.b].map(round).join()).join('|'); if (sig(next) !== sig(arts)) words = null; for (const n of next) { const old = arts.find((a) => a.e === n.e); if (old) Object.assign(old, n); } arts = next.map((n) => arts.find((a) => a.e === n.e) || n);
    { const e = o.isle && D.querySelector(o.isle); isle = e ? box(e).b : null; } // 島の下の端
    walls = [...arts, ...[...D.querySelectorAll(o.avoid)].map(box).filter((r) => r.b - r.t > 4)]; layoutAt = clock;
  };
  const text = () => { // 文字の行の場所（休む場所を選ぶ時だけ調べる）
    if (words) return words; words = []; const tw = D.createTreeWalker(D.body, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.nodeValue.trim() && !/^(SCRIPT|STYLE|NOSCRIPT)$/.test(n.parentNode.nodeName) ? 1 : 2) }), rg = D.createRange(); let n; while ((n = tw.nextNode()) && words.length < 1600) { rg.selectNodeContents(n); const link = n.parentNode.closest(LINKS), more = link && link.tagName === 'BUTTON' ? 40 : 0; for (const r of rg.getClientRects()) if (r.width > 3 && r.height > 3) words.push({ l: r.left + W.scrollX, t: r.top + W.scrollY, r: r.right + W.scrollX + more, b: r.bottom + W.scrollY, k: link ? 3 : 1 }); } return words;
  };
  api.refresh = () => { words = null; }; // 文字が書き変わったら、場所を調べ直す
  // クロウの足もとの点から見た、体の広がり（この分だけ絵から離れる）
  const pad = (jump = 0) => { const k = s; return { x: 30 * k, up: (46 + jump) * ce * k + 4, dn: 13 * k }; };
  // 狭い所では、体がちょうど入る分まで詰める：絵と画面の端の間は体の幅だけ、上下に並ぶ絵の間（題名の行）は座った高さだけ空ける
  const grown = (jump = 0) => {
    const p = pad(jump), n = 17 * s, V = root.clientWidth, side = (gap) => clamp(gap - n, n, p.x), R = walls.map((r) => ({ l: r.l - side(r.l), r: r.r + side(V - r.r), t: r.t - p.dn, b: r.b + p.up })), up = (44 + jump) * ce * s + 2, dn = 6 * s;
    walls.forEach((a, i) => walls.forEach((c, j) => { const gap = c.t - a.b, more = gap - 4 - up - dn; if (more >= 0 && gap < p.up + p.dn + 4 && min(a.r, c.r) > max(a.l, c.l)) { R[i].b = min(R[i].b, a.b + up + more * .4); R[j].t = max(R[j].t, c.t - dn - more * .6); } })); return R;
  };
  const inside = (r, x, y, e = 0) => x > r.l + e && x < r.r - e && y > r.t + e && y < r.b - e;
  const cuts = (r, a, b) => { let t0 = 0, t1 = 1; const d = [b[0] - a[0], b[1] - a[1]]; for (const [p, q] of [[-d[0], a[0] - r.l - 1], [d[0], r.r - 1 - a[0]], [-d[1], a[1] - r.t - 1], [d[1], r.b - 1 - a[1]]]) { if (abs(p) < 1e-9) { if (q < 0) return false; } else { const t = q / p; if (p < 0) { if (t > t1) return false; t0 = max(t0, t); } else { if (t < t0) return false; t1 = min(t1, t); } } } return t1 > t0; };
  const freeAt = (x, y, R) => { if (!R.some((r) => inside(r, x, y))) return [x, y]; const xs = [x], ys = [y]; for (const r of R) { xs.push(r.l - 3, r.r + 3); ys.push(r.t - 3, r.b + 3); } let best = null, bd = 1e9; for (const p of xs) for (const q of ys) { const d = hypot(p - x, (q - y) * 1.6); if (d < bd && !R.some((k) => inside(k, p, q))) { bd = d; best = [p, q]; } } return best || [x, y]; }; // 壁に重ならない、いちばん近い点
  const route = (from, to) => {
    const R = grown(), a0 = [U.px(from[0]), U.py(from[1])], z0 = [U.px(to[0]), U.py(to[1])], a = freeAt(...a0, R), z = freeAt(...z0, R), out = []; if (a[0] !== a0[0] || a[1] !== a0[1]) out.push(a);
    const N = [a, z]; for (const r of R) for (const q of [[r.l - 4, r.t - 4], [r.r + 4, r.t - 4], [r.l - 4, r.b + 4], [r.r + 4, r.b + 4]]) if (!R.some((k) => inside(k, q[0], q[1]))) N.push(q);
    const cost = N.map(() => 1e9), prev = [], done = new Set(); cost[0] = 0; for (;;) { let i = -1; N.forEach((_, k) => { if (!done.has(k) && cost[k] < 1e9 && (i < 0 || cost[k] < cost[i])) i = k; }); if (i < 0 || i === 1) break; done.add(i); N.forEach((q, k) => { if (done.has(k)) return; const c = cost[i] + hypot(q[0] - N[i][0], (q[1] - N[i][1]) / se); if (c < cost[k] && !R.some((r) => cuts(r, N[i], q))) { cost[k] = c; prev[k] = i; } }); }
    const way = []; for (let i = 1; i !== undefined && i !== 0; i = prev[i]) { way.unshift(N[i]); if (prev[i] === undefined) { way.length = 0; break; } } return [...out, ...(way.length ? way : [z])].map((q) => [U.wx(q[0]), U.wz(q[1])]);
  };

  // --- 灯り（カーソル。スマホでは指でふれた所）
  const L = { on: false, kind: '', cx: 0, cy: 0, px: 0, py: 0, x: 0, y: 9, z: 0, fz: 0, vx: 0, vz: 0, speed: 0, still: 9, jerk: 0, art: null, artT: 0, link: false, caught: 0, held: false, flare: 0, vis: 0, left: 0, poke: 0, dir: [0, 0], bump: [0, 0], motes: [] };
  const lift = 9; let mx = 0, my = 0, lastC = null, target = null;
  const place = (kind, x, y, t) => { if (!L.on || L.kind !== kind) lastC = null; L.kind = kind; L.on = true; L.cx = x; L.cy = y; L.left = kind === 'touch' ? 7 : 0; target = t; };
  const listeners = [], on = (t, e, f, q = { passive: true }) => { t.addEventListener(e, f, q); listeners.push(() => t.removeEventListener(e, f, q)); };
  on(W, 'pointermove', (e) => { if (e.pointerType !== 'touch') place('mouse', e.clientX, e.clientY, e.target); }); on(W, 'pointerdown', (e) => { if (e.pointerType !== 'touch') place('mouse', e.clientX, e.clientY, e.target); L.flare = 1; if (m) m.fun = min(1.2, m.fun + .3); L.ping = 1; });
  on(D, 'pointerover', (e) => { if (e.target.tagName === 'IFRAME' && L.kind === 'mouse') L.on = false; }); // 島の画面へ入ったら、灯りは消える
  on(root, 'pointerleave', (e) => { if (e.pointerType !== 'touch') L.on = false; }); on(W, 'blur', () => { if (L.kind === 'mouse') L.on = false; });
  if (o.touch) { const th = (e) => { const t = e.touches[0]; if (t) place('touch', t.clientX, t.clientY - 30, e.target); }; on(W, 'touchstart', th); on(W, 'touchmove', th); }
  const stepLight = (dt) => {
    if (L.kind === 'touch' && L.on && (L.left -= dt) <= 0) L.on = false;
    if (L.kind === 'mouse' || lastC === null || L.left > 6.9) { L.px = L.cx + W.scrollX; L.py = L.cy + W.scrollY; } // 指を離した後は、ページの上のその場所に残る
    if (lastC && L.on) { const dx = L.cx - lastC[0], dy = L.cy - lastC[1], v = hypot(dx, dy) / dt; L.speed = damp(L.speed, v, .045, dt); L.vx = damp(L.vx, dx / dt / s, .05, dt); L.vz = damp(L.vz, dy / dt / (s * se), .05, dt); if (v > 260) { const u = [dx / dt / v, dy / dt / v]; if (u[0] * L.dir[0] + u[1] * L.dir[1] < -.25) L.jerk++; L.dir = u; } } else { L.speed = damp(L.speed, 0, .1, dt); L.vx = L.vz = 0; } lastC = [L.cx, L.cy];
    L.still = L.speed < 45 ? L.still + dt : 0; const a = L.on ? arts.find((r) => inside(r, L.px, L.py)) || null : null; L.artT = a && a === L.art ? L.artT + dt : 0; if (L.art && !a && L.on) L.flare = 1; L.art = a; L.link = !a && !!(target && target.closest && target.closest(LINKS));
    L.x = U.wx(L.px); L.y = lift; L.z = U.wz(L.py + lift * ce * s); L.fz = U.wz(L.py); L.near = damp(L.near || 0, env.over() && L.caught < .3 ? 1 : 0, .05, dt); if (L.ping) { L.ping = 0; if (env.over()) L.poke = 1; } L.caught = damp(L.caught, L.held ? 1 : 0, L.held ? .02 : .06, dt); L.flare = max(0, L.flare - dt / .45); L.vis = damp(L.vis, L.on && !a && !resting ? 1 : 0, L.on && !a ? .07 : .09, dt); for (const i of [0, 1]) L.bump[i] = damp(L.bump[i], 0, .05, dt);
  };
  // 灯りの見た目。暗い所のなだらかな光は段々に見えやすいので、細かな粒でぼかす
  const RAD = 165; let halo = null, haloDpr = 0; const g2 = gv.getContext('2d'), gk = kv.getContext('2d');
  const hole = (g, x0, y0, n, dpr) => { for (const w of walls) if (w.r > x0 && w.l < x0 + n && w.b > y0 && w.t < y0 + n) g.clearRect(Math.floor((w.l - x0) * dpr) - 1, Math.floor((w.t - y0) * dpr) - 1, Math.ceil((w.r - w.l) * dpr) + 3, Math.ceil((w.b - w.t) * dpr) + 3); }; // 絵の所は抜く
  const makeHalo = (dpr) => { const n = round(RAD * 2 * dpr), c = D.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), im = x.createImageData(n, n), r2 = makeRandom(11); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const d = hypot(i - n / 2, j - n / 2) / (n / 2), k = (j * n + i) * 4, a = d < 1 ? (1 - d) ** 2 * .095 + exp(-((d * RAD) ** 2) / 420) * .11 : 0; im.data[k] = 205; im.data[k + 1] = 220; im.data[k + 2] = 255; im.data[k + 3] = floor(a * 255 + r2()); } x.putImageData(im, 0, 0); return c; };
  const drawLight = (dpr) => {
    const n = round(RAD * 2 * dpr); if (gv.width !== n) { gv.width = gv.height = n; gv.style.width = gv.style.height = n / dpr + 'px'; } if (haloDpr !== dpr) { halo = makeHalo(dpr); haloDpr = dpr; } if (L.vis < .004 && !L.motes.length) { if (gv.dataset.off !== '1') { g2.clearRect(0, 0, n, n); gk.clearRect(0, 0, kv.width, kv.height); gv.dataset.off = '1'; } return; } gv.dataset.off = '';
    const x0 = round((L.px - RAD) * dpr) / dpr, y0 = round((L.py - RAD) * dpr) / dpr, cx = (L.px - x0) * dpr, cy = (L.py - y0) * dpr, br = 1 + .05 * sin(clock * 1.7) + L.flare * .9, v = L.vis * (1 - .55 * L.caught); gv.style.transform = `translate3d(${x0}px,${y0}px,0)`; g2.setTransform(1, 0, 0, 1, 0, 0); g2.clearRect(0, 0, n, n);
    g2.globalAlpha = min(1, v * br * .72); g2.drawImage(halo, 0, 0); if (br > 1.3) { g2.globalAlpha = min(1, v * (br - 1.2)); g2.drawImage(halo, 0, 0); }
    if (L.caught > .02) { // 押さえた前足のすき間から、灯りがもれる
      const k = dpr * (27 + 3 * sin(clock * 9) + 2 * sin(clock * 23)), lk = g2.createRadialGradient(cx, cy, 0, cx, cy, k); lk.addColorStop(0, 'rgba(214,228,255,.42)'); lk.addColorStop(.35, 'rgba(200,216,255,.15)'); lk.addColorStop(1, 'rgba(190,210,255,0)'); g2.globalAlpha = L.vis * L.caught; g2.fillStyle = lk; g2.beginPath(); g2.arc(cx, cy, k, 0, TAU); g2.fill(); }
    // 灯りの芯。クロウの体より手前にある時は体の上に、奥にある時は体の下に描く
    { const N = 44, k = round(N * dpr), kx = round((L.px + L.bump[0] - N / 2) * dpr) / dpr, ky = round((L.py + L.bump[1] - N / 2) * dpr) / dpr; if (kv.width !== k) { kv.width = kv.height = k; kv.style.width = kv.style.height = k / dpr + 'px'; } const g = L.behind ? g2 : gk, ox = L.behind ? cx + L.bump[0] * dpr : (L.px + L.bump[0] - kx) * dpr, oy = L.behind ? cy + L.bump[1] * dpr : (L.py + L.bump[1] - ky) * dpr; gk.clearRect(0, 0, k, k); kv.style.transform = `translate3d(${kx}px,${ky}px,0)`;
      const r = dpr * lerp(2.1, 3.4, L.flare), gr = g.createRadialGradient(ox, oy, 0, ox, oy, r * 5.2); gr.addColorStop(0, 'rgba(255,255,255,.98)'); gr.addColorStop(.18, 'rgba(240,246,255,.92)'); gr.addColorStop(.34, 'rgba(205,222,255,.34)'); gr.addColorStop(1, 'rgba(190,210,255,0)'); g.globalAlpha = L.vis * (1 - L.caught); g.fillStyle = gr; g.beginPath(); g.arc(ox, oy, r * 5.2, 0, TAU); g.fill(); g.globalAlpha = 1; hole(gk, kx, ky, N, dpr); }
    for (const m of L.motes) { const a = (1 - m.t) ** 1.5; g2.globalAlpha = a * .9; g2.fillStyle = '#e6eeff'; g2.beginPath(); g2.arc((m.x - x0) * dpr, (m.y - y0) * dpr, dpr * m.r * (1 - .5 * m.t), 0, TAU); g2.fill(); }
    g2.globalAlpha = 1; hole(g2, x0, y0, RAD * 2, dpr);
  };

  // --- クロウ
  let rig, b, acts, m, drawer = null, freeze = 0, shake = 0, clock = 0, away = 0, scrollAt = -9, last = 0, raf = 0, dead = false, shown = 0, slow = 0, stuck = 0, shine = 1, seenY = W.scrollY, step = 1 / 60, crawl = 0, homeAt = -9, isle = null, present = true;
  const spotBox = { sit: [16, 40, 6], curl: [21, 17, 9] };
  const env = {
    light: L, U, camera, route,
    clear: (p) => { const R = grown(24), a = [U.px(b.x), U.py(b.z)], z = [U.px(p[0]), U.py(p[1])], v = view(); return !R.some((r) => inside(r, ...z) || cuts(r, a, z)) && z[0] > v.x + 30 && z[0] < v.x + v.w - 30; },
    inView: (e = 0) => { const v = view(), x = U.px(b.x), y = U.py(b.z); return x > v.x - e && x < v.x + v.w + e && y > v.y - e && y < v.y + v.h + e + 20; },
    over: () => { if (!b || !L.on || !present) return false; const p = rig.pos.s2; if (!p) return false; const x = U.px(p[0]), y = U.py(p[2]) - p[1] * ce * s, h = rig.pos.head, hx = U.px(h[0]), hy = U.py(h[2]) - h[1] * ce * s; return hypot((L.px - x) / 1.25, L.py - y) < 11 * s || hypot(L.px - hx, L.py - hy) < 7.5 * s; },
    onArt: (r) => { const X = L.art === r ? L.px : (r.l + r.r) / 2, Y = L.art === r ? L.py : (r.t + r.b) / 2; return [U.wx(X), 14 + (r.b - Y) / (s * ce) * .55, U.wz(r.b)]; },
    // 灯りの横の席が画面の外なら、体の幅だけ画面の内側へ寄せ、その分だけ奥か手前へずらす
    fit: ([x, z], r) => { const v = view(), q = clamp(x, U.wx(v.x) + 17, U.wx(v.x + v.w) - 17); return q === x ? [x, z] : [q, L.z + (z > L.z ? 1 : -1) * sqrt(max(0, r * r - (q - L.x) ** 2))]; },
    reach: ([x, z]) => { const q = freeAt(U.px(x), U.py(z), grown()); return [U.wx(q[0]), U.wz(q[1])]; }, // 絵に重ならずに行ける、いちばん近い所
    // 絵の前の、文字にできるだけ重ならない席
    artSpot: (r) => { const v = view(), R = grown(), T = text(), [hw, up, dn] = [spotBox.sit[0] * s, 44 * ce * s, spotBox.sit[2] * s]; let best = null, bc = 1e9; const w = r.r - r.l; for (let y = r.b + 96; y < r.b + 430; y += 14) for (let x = r.l - 170; x <= r.r + 170; x += 16) { if (x < v.x + hw + 4 || x > v.x + v.w - hw - 4 || y > v.y + v.h - 10 || y < v.y + 60 || R.some((k) => inside(k, x, y))) continue; let c = hypot((x - clamp(x, r.l + w * .2, r.r - w * .2)) * 1.0, y - r.b - 90) * .5 + hypot(x - U.px(b.x), y - U.py(b.z)) * .10; for (const t of T) { const ox = min(t.r, x + hw) - max(t.l, x - hw), oy = min(t.b, y + dn) - max(t.t, y - up); if (ox > 0 && oy > 0) c += 8 + ox * oy * .11 * t.k; } if (c < bc) { bc = c; best = [U.wx(x), U.wz(y)]; } } return best; },
    // 灯りがリンクの上にある時の席。リンクの文字を隠さず、灯りの近くで待つ
    linkSpot: () => { const v = view(), R = grown(), T = text(), hw = 17 * s, up = 45 * ce * s, dn = 7 * s; let best = null, bc = 1e9; for (const r of [30, 38, 46, 56, 68, 82]) for (let i = 0; i < 20; i++) { const a = i / 20 * TAU, x = L.px + sin(a) * r * s, y = U.py(L.fz + cos(a) * r); if (x < v.x + hw + 4 || x > v.x + v.w - hw - 4 || y < v.y + 70 || y > v.y + v.h - dn - 4 || R.some((k) => inside(k, x, y))) continue; let c = r * 1.6 + hypot(x - U.px(b.x), y - U.py(b.z)) * .12; for (const t of T) { const ox = min(t.r, x + hw) - max(t.l, x - hw), oy = min(t.b, y + dn) - max(t.t, y - up); if (ox > 0 && oy > 0) c += (t.k > 1 ? 900 : 20) + ox * oy * .03 * t.k; } if (c < bc) { bc = c; best = [U.wx(x), U.wz(y)]; } } return best; },
    covers: () => { const x = U.px(b.x), y = U.py(b.z), hw = 15 * s; return text().some((t) => t.k > 1 && min(t.r, x + hw) - max(t.l, x - hw) > 3 && min(t.b, y + 5 * s) - max(t.t, y - 42 * ce * s) > 3); },
    spot: (kind, near) => { const v = view(), R = grown(), T = text(), [w, h, d] = spotBox[kind], hw = w * s, up = h * s, dn = d * s; let best = null, bc = 1e9; const ax = near ? U.px(near[0]) : v.x + v.w - 90, ay = near ? U.py(near[1]) : v.y + v.h - 40; for (let y = v.y + 90; y <= v.y + v.h - dn - 6; y += 13) for (let x = v.x + hw + 8; x <= v.x + v.w - hw - 8; x += 17) { if (R.some((k) => inside(k, x, y))) continue; let c = hypot(x - ax, y - ay) * (near ? 1 : .55) + hypot(x - U.px(b.x), y - U.py(b.z)) * .2; for (const t of T) { const ox = min(t.r, x + hw) - max(t.l, x - hw), oy = min(t.b, y + dn) - max(t.t, y - up); if (ox > 0 && oy > 0) c += (t.k > 1 ? 400 : 60) + ox * oy * .2 * t.k; } if (c < bc) { bc = c; best = [U.wx(x), U.wz(y)]; } } return best; },
    landed: (hit, x, z) => { freeze = .07; shake = 1; if (hit) { L.held = true; for (let i = 0; i < 12; i++) { const a = rnd() * TAU, k = 70 + rnd() * 120; L.motes.push({ x: U.px(x), y: U.py(z) - 2, vx: cos(a) * k, vy: sin(a) * k * se - 26 * rnd(), t: 0, r: .9 + rnd() * 1.1 }); } } },
    release: () => { if (L.held) { L.held = false; L.flare = 1; } }, tap: () => { L.flare = max(L.flare, .55); const a = b.yaw; L.bump = [sin(a) * 7, cos(a) * 7 * se]; },
  };
  const hidden = () => { if (!b || L.near > .5) return false; const f = [L.x, L.y, L.z], dv = dot(f, camera), y = L.z * se - L.y * ce; for (const [X, Y, Z, r] of b.spheres()) { if (hypot(X - L.x, (Z * se - Y * ce) - y) < r * .95 && X * camera[0] + Y * camera[1] + Z * camera[2] > dv) return true; } return false; };
  const enter = () => { // 画面の外に取り残されたら、入ってくる。追いかけている途中なら、行き先までまっすぐ進める端から（同じ所を回り続けないように）
    const v = view(), R = grown(), x0 = v.x - 34 * s, x1 = v.x + v.w + 34 * s, y0 = v.y - 6 * s, y1 = v.y + v.h + 38 * s, x = clamp(U.px(b.x), x0, x1), y = clamp(U.py(b.z), y0, y1); let q = freeAt(x, y, R); const z = L.on ? [L.px, L.py] : [v.x + v.w / 2, v.y + v.h / 2];
    if (m.st === 'follow' && m.goal) { const g = freeAt(U.px(m.goal[0]), U.py(m.goal[1]), R), E = []; for (let i = v.x + 17 * s; i <= v.x + v.w - 17 * s; i += 9) E.push([i, y0], [i, y1]); for (let j = v.y + 40 * s; j <= v.y + v.h; j += 12) E.push([x0, j], [x1, j]); let best = 1e9; for (const e of E) { if (R.some((r) => inside(r, ...e) || cuts(r, e, g))) continue; const c = hypot(e[0] - g[0], e[1] - g[1]) + hypot(e[0] - x, e[1] - y) * .3; if (c < best) { best = c; q = e; } } } b.place(U.wx(q[0]), U.wz(q[1]), atan2(z[0] - q[0], (z[1] - q[1]) / se)); b.free = false; m.path = null; L.held = false;
  };
  const home = () => { const q = env.spot(resting ? 'curl' : 'sit'); if (!q) return; const c = resting || m && ['sleep', 'lie'].includes(m.st); b.place(q[0], q[1], c ? 3.55 : -.45, c ? 'curl' : 'sphinx'); b.free = !!c; };
  const blocked = () => { const x = U.px(b.x), y = U.py(b.z), e = m.st === 'dark' ? 1 : 8; return grown().some((r) => inside(r, x, y, e)); };
  // 島（.island）が画面にある間は出さない
  const atHome = () => isle === null || isle - W.scrollY <= 3;
  const arrive = () => { const c = resting; away = stuck = 0; b.cut(); L.held = false; m.path = null; m.met = false; b.eye.lid = b.eye.wantLid = 0; b.sleepy = c ? 1 : 0; b.earMood = c ? 'sleep' : 'alert'; b.tailMood = c ? 'still' : 'calm'; m.to(c ? 'sleep' : 'dark'); home(); homeAt = clock; };
  const leave = () => { b.cut(); L.held = false; b.y = b.v = b.wantV = 0; m.path = null; m.to('away'); };
  const say = () => { const st = !present ? 'away' : resting ? (reduce ? 'sleep' : ['sleep', 'pet'].includes(m.st) ? m.st : 'lie') : m.st; if (st !== api.state) { api.state = st; o.onState && o.onState(st, api); } };

  const sim = (dt) => {
    step = dt; clock += dt; stepLight(dt); if (abs(W.scrollY - seenY) > 1) { seenY = W.scrollY; scrollAt = clock; } if (clock - layoutAt > .6) measure(); present = atHome(); if (present && m.st === 'away') arrive();
    shown = reduce ? +present : clamp(shown + dt / (present ? .8 : -.45), 0, 1); if (!present) { shown = min(shown, max(0, 1 - (isle - W.scrollY) / 160)); if (shown <= 0) { if (m.st !== 'away') leave(); L.motes = []; freeze = shake = 0; L.behind = false; say(); return; } } // 島が見え始めたら、していた事を続けながら薄れて消える
    if (m.st === 'dark' && !resting && clock - scrollAt > .4 && clock - homeAt > .6 && (!env.inView(-20) || U.py(b.z) < W.scrollY + 100 || blocked())) { homeAt = clock; const z = b.z; home(); if (b.z !== z) { m.t = .6; b.eye.lid = 0; } } // まだ出会っていない間は、見ている画面の中の暗がりへ移る
    if (!b.y && blocked()) { if (m.st !== 'dark' && (stuck += dt) > .8 && !m.path && !b.act) { stuck = 0; if (['sleep', 'lie', 'atArt', 'near', 'watch', 'rest', 'lost', 'lounge'].includes(m.st)) { if (['sleep', 'lie'].includes(m.st)) home(); else m.to('rest', { by: 1 }); } } } else stuck = 0;
    for (const q of L.motes) { q.t += dt / (.38 + q.r * .16); q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 1 - 5 * dt; q.vy = q.vy * (1 - 5 * dt) + 30 * dt; } L.motes = L.motes.filter((q) => q.t < 1);
    if (freeze > 0) { freeze -= dt; return; } shake = max(0, shake - dt / .12);
    m.rest = resting; if (resting) { if (!['bed', 'lie', 'sleep', 'pet'].includes(m.st)) { b.cut(); L.held = false; m.to('bed'); m.fun = 0; } m.fun = m.wake = 0; }
    const here = env.inView(70); away = here ? 0 : away + dt; const napping = ['sleep', 'lie', 'doze', 'dark'].includes(m.st); if (!resting && !here && !b.y && clock - scrollAt > (napping ? 3.5 : .8) && away > (napping ? 4 : .9)) { away = 0; const was = napping; enter(); m.fun = max(m.fun, was ? .14 : .2); m.met = true; if (was) { b.sleepy = 0; b.eye.wantLid = 1; } if (L.on || L.art) m.think(); else m.to('rest'); }
    L.behind = hidden(); m.step(dt); const n = dt > .022 ? 2 : 1; for (let i = 0; i < n; i++) b.step(dt / n); say();
  };
  const render = () => {
    if (!drawer) return; const dp = W.devicePixelRatio || 1, res = slow > 90 ? min(dp, 2) : min(o.res, dp < 1.6 ? dp * 2 : dp); drawLight(min(dp, 2)); if (shown <= 0 || !env.inView(180)) { cv.style.visibility = 'hidden'; return; } cv.style.visibility = ''; // 粗い画面では2倍の細かさで描いて縮める（毛のちらつき防止）
    const w = round(116 * s), h = round(98 * s), X = U.px(b.x) + (freeze > 0 ? sin(clock * 190) * .7 : 0), Y = U.py(b.z), bx = w / 2, by = h * .70, x0 = round((X - bx) * dp) / dp, y0 = round((Y - by) * dp) / dp, dpr = res; cv.style.width = w + 'px'; cv.style.height = h + 'px'; cv.style.transform = `translate3d(${x0}px,${y0}px,0)`;
    // 光：灯り1つと、近くの絵2枚（それぞれ左右）
    let lp = [L.x + L.bump[0] / s, lerp(L.y, 1.6, L.caught), lerp(L.z, L.fz + 1.6 * ce / se, L.caught)]; if (L.near > .01) { const c = rig.pos.s3, f = [L.x, 0, U.wz(L.py)], k = max(0, dot(sub(c, f), camera) + 15 - lift / se); lp = mad(lp, camera, k * L.near); } // 体の上に来た灯りは、毛並みの手前に浮かべる
    const lights = [{ p: lp, r: lerp(30, 17, L.caught), c: [.84, .92, 1.0], i: L.vis * (lerp(4.6, 7.5 + sin(clock * 9) + .6 * sin(clock * 23), L.caught) + L.flare * 4) * lerp(1, .42, L.near) }]; // 体のすぐ手前にある時は弱める（黒い毛が白く見えないように）
    const near = arts.map((a) => ({ a, d: hypot(X - clamp(X, a.l, a.r), max(0, Y - a.b) + (Y < a.b ? 260 : 0)) })).sort((p, q) => p.d - q.d).slice(0, 2); for (const { a, d } of near) { a.glow = damp(a.glow ?? 1, L.art === a ? 2.5 : 1, .25, step); if (d > 520) { lights.push({ p: [0, 0, 0], r: 1, c: [0, 0, 0], i: 0 }, { p: [0, 0, 0], r: 1, c: [0, 0, 0], i: 0 }); continue; } const k = clamp((a.r - a.l) / 260, .5, 1.4) * a.glow * 6.5 * lerp(.38, 1, ramp(a.b - 30, a.b + 70, Y)), H = min(46, (a.b - a.t) / (s * ce) * .4); a.c.forEach((c, i) => lights.push({ p: [U.wx(lerp(a.l, a.r, i ? .82 : .18)), H, U.wz(a.b) - 4], r: 128, c, i: k })); }
    const E = b.eye, lit = L.vis * (1 - ramp(28, 88, hypot(L.x - b.x, L.z - b.z))), e = [max(.0, E.open), 0, lerp(E.pupil, E.pupil * .28, clamp(lit * 1.2 * (1 - ramp(.6, .9, E.pupil)))), shine = damp(shine, clamp(1 - lit * 1.6) * (m.st === 'atArt' || m.st === 'pet' ? .25 : .9), .16, step)]; // 灯りが近いと瞳は細く、暗がりでは目が光る
    drawer.draw({ bones: rig.bones, view: { w, h, dpr, scale: s, elev, ox: X - x0, oy: Y - y0, at: [b.x, 0, b.z] }, lights, eye: [e, e], gaze: [[E.gx, E.gy], [-E.gx, E.gy]], glow: lerp(.34, .55, E.pupil), spheres: b.spheres(), key: [...lights[0].p, .95 * L.vis * (1 - .5 * L.caught)], pool: s / RAD, fade: shown, wind: [sin(clock * .9) * .02, 0, 0] });
    // 絵に重なった分は消す（絵の上には1画素も残さない）
    const gl = drawer.gl; for (const r of walls) if (r.r > x0 && r.l < x0 + w && r.b > y0 && r.t < y0 + h) { gl.enable(gl.SCISSOR_TEST); const l = Math.floor((r.l - x0) * dpr) - 1, t = Math.floor((r.t - y0) * dpr) - 1, R = Math.ceil((r.r - x0) * dpr) + 1, B2 = Math.ceil((r.b - y0) * dpr) + 1; gl.scissor(l, cv.height - B2, R - l, B2 - t); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.SCISSOR_TEST); }
  };
  const frame = (now) => {
    if (dead) return; raf = W.requestAnimationFrame(frame); const dt = min(.05, (now - last) / 1000); const nap = (m.st === 'sleep' && !b.act || !present && shown <= 0) && L.vis < .01; if (nap && (now - last) < 60) return; if (dt < .004) return; crawl = now - last > 110 && !nap ? crawl + 1 : max(0, crawl - 2); if (crawl > 30 && !o.soft) return gone(); last = now; slow = dt > .040 && !nap ? min(200, slow + 1) : max(0, slow - .5); if (slow > 60) LOOK.shells = 5; // 重い機械では毛を減らし、それでも追いつかなければ引き上げる
    if (reduce && clock > 3 && atHome() === present && clock - layoutAt < 2) { clock += dt; return; } sim(dt); render();
  };
  const gone = () => { api.remove(); api.state = 'none'; o.onState && o.onState('none', api); };
  const ready = (M) => {
    if (dead) return; try { drawer = makeDrawer(cv, M); } catch (e) { console.warn(e); } if (!drawer) return gone();
    rig = makeRig(); b = makeBody(rig, rnd); acts = makeActs(rig, b, rnd); m = makeBrain(env, rig, b, acts, rnd); api.brain = m; api.env = env; api.body = b; api.light = L; api.rig = rig; measure();
    b.place(U.wx(view().x + view().w - 120), U.wz(view().y + view().h - 60), -.55, resting ? 'curl' : 'sphinx'); home(); if (resting) { b.free = true; b.sleepy = 1; b.eye.lid = b.eye.wantLid = 0; b.earMood = 'sleep'; b.tailMood = 'still'; m.st = 'sleep'; } else { b.eye.lid = b.eye.wantLid = 0; }
    if (!atHome()) { present = false; m.st = 'away'; } b.step(1 / 60); cv.style.opacity = 1; on(cv, 'webglcontextlost', (e) => { e.preventDefault(); drawer = null; }, false); on(cv, 'webglcontextrestored', () => { drawer = makeDrawer(cv, M); }, false); on(W, 'resize', () => { words = null; if (!o.scale) { const k = W.innerWidth < 700 ? 2.35 : 2.7; if (k !== s) { const x = U.px(b.x), y = U.py(b.z); s = k; b.place(U.wx(x), U.wz(y), b.yaw, b.base); } } layoutAt = -9; }); say();
    if (o.manual) { shown = +present; api.tick = (dt) => sim(dt); api.render = render; api.ready = true; o.onReady && o.onReady(api); } else { last = performance.now(); raf = W.requestAnimationFrame(frame); api.ready = true; o.onReady && o.onReady(api); }
  };
  // 体は、ページの表示を待たせないように少しずつ作る
  const g = sculpt(), chunk = () => { if (dead) return; const t = performance.now(); for (;;) { const r = g.next(); if (r.done) return ready(r.value); if (performance.now() - t > 7) break; } (W.requestIdleCallback ? W.requestIdleCallback(chunk, { timeout: 90 }) : setTimeout(chunk, 8)); };
  const begin = () => { const e = o.when && D.querySelector(o.when); if (!e || !W.IntersectionObserver) return chunk(); const io = new IntersectionObserver((q) => { if (q.some((v) => v.isIntersecting)) { io.disconnect(); chunk(); } }, { rootMargin: '-4% 0px' }); io.observe(e); listeners.push(() => io.disconnect()); }; // when：その場所が見え始めるまで待つ（島の読み込みを邪魔しない）
  if (o.manual) { let r = g.next(); while (!r.done) r = g.next(); ready(r.value); } else if (D.readyState === 'complete') begin(); else on(W, 'load', begin);
  api.rest = () => { if (reduce) return; resting = true; store.set('rest'); }; api.wake = () => { if (reduce) return; resting = false; store.set('play'); if (m) { m.wake = 1.1; m.fun = .5; } }; api.toggle = () => (resting ? api.wake() : api.rest()); Object.defineProperty(api, 'resting', { get: () => resting }); Object.defineProperty(api, 'reduced', { get: () => reduce });
  api.remove = () => { dead = true; W.cancelAnimationFrame(raf); listeners.forEach((f) => f()); layer.remove(); css.remove(); }; api.debug = () => ({ arts, walls, s, view: view(), U, text: text().length, grown: grown(), shown, present });
  return api;
}

window.Crow = { mount };
// ───────────────────────── 10. 起動
// <script src="crow.js" defer></script> の1行で動く。data-when="#file" を付けると、その場所が見え始めるまで何もしない。
// ページに [data-crow=state] のボタンがあれば、今の様子を書き、押すと眠る・起きる。
if (!TAG || TAG.dataset.manual === undefined) {
  const WORD = { dark: 'two eyes in the dark', up: 'getting up', stretch: 'stretching', watch: 'watching the light', follow: 'following the light', stalk: 'stalking', aim: 'about to jump', leap: 'in the air', pin: 'got it', miss: 'missed', oh: 'it got away', near: 'sitting by the light', scoot: 'making room for the light', toArt: 'on his way to a painting', atArt: 'looking at a painting', lost: 'looking for the light', rest: 'taking a break', lie: 'curling up', sleep: 'asleep', doze: 'dozing', lounge: 'catching his breath', pet: 'looking at you' };
  const find = (n) => document.querySelector('[data-crow=' + n + ']'), show = (st, c) => {
    const c1 = document.documentElement.classList; c1.toggle('crow-on', st !== 'none'); c1.toggle('crow-away', st === 'away'); const b = find('state'), t = find('tip'); if (!b || st === 'none' || st === 'away') return; let s = WORD[st] || st;
    if (st === 'atArt' && c.light.art) { const w = (window.WORKS || []).find((v) => c.light.art.e.src.endsWith(v.img)); if (w) s = 'looking at “' + w.title_en + '”'; } if (b.textContent !== s) { b.textContent = s; c.refresh(); } if (t) t.textContent = c.reduced ? '# reduced motion is on, so he sleeps' : c.resting ? '# press to wake him' : '# press to let him sleep';
  };
  window.crow = mount({ when: TAG ? TAG.dataset.when || '' : '', onState: (st, api) => { show(st, api); window.dispatchEvent(new CustomEvent('crow', { detail: { state: st, crow: api } })); } });
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-crow=state]'); if (b && window.crow.brain) { window.crow.toggle(); show(window.crow.state, window.crow); } });
}
})();
