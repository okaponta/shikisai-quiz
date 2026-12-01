import { COLORS } from "../data/colors.js";
import { runQuiz, shuffle, esc } from "./engine.js";
import { record, isLastWrong, notTwiceCorrect } from "./history.js";

// 同じ問題の選択肢に並べると正解が2つになりうる組(同じ色・同じ由来)
const RELATED = [
  ["朱色", "バーミリオン"],
  ["空色", "スカイブルー"],
  ["群青色", "ウルトラマリンブルー", "瑠璃色"],
  ["琥珀色", "アンバー"],
  ["銀鼠", "シルバーグレイ"],
  ["藤色", "ウイスタリア"],
  ["オリーブ", "オリーブグリーン"],
  ["ワインレッド", "ボルドー", "バーガンディー"],
];
const GROUPS = ["赤", "黄赤", "黄", "黄緑", "緑", "青緑", "青", "青紫", "紫", "赤紫"];
const MIN_DE = 12; // 色の選択肢で、これより近い色はダミーにしない
const N = 8; // 選択肢の数

function related(c) {
  const set = new Set([c.name]);
  for (const g of RELATED) if (g.includes(c.name)) g.forEach((n) => set.add(n));
  for (const o of COLORS) if (o.munsell === c.munsell) set.add(o.name);
  return set;
}

// ---- 色差(CIELAB ΔE76) ----
function hexToLab(hex) {
  const n = parseInt(hex.slice(1), 16);
  const lin = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    v /= 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const [r, g, b] = lin;
  const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const Y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}
const labCache = new Map();
const lab = (c) => labCache.get(c.id) ?? (labCache.set(c.id, hexToLab(c.hex)), labCache.get(c.id));
const dE = (a, b) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]));

function isNearGroup(a, b) {
  if (a.group === "無彩色" || b.group === "無彩色") return a.group === b.group;
  const d = Math.abs(GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group));
  return Math.min(d, GROUPS.length - d) <= 1;
}

// ---- PCCSで似すぎる色(類似トーンで色相差2以内、無彩色は明度差1以内) ----
const TONE_ADJ = {
  p: ["lt", "ltg", "sf"], lt: ["p", "b", "sf"], b: ["lt", "v", "s"], v: ["b", "s", "dp"],
  s: ["v", "b", "dp", "sf", "d"], dp: ["v", "s", "dk"], sf: ["p", "lt", "s", "ltg", "d"],
  d: ["sf", "s", "g", "dk"], dk: ["d", "dp", "dkg"], ltg: ["p", "sf", "g"], g: ["ltg", "d", "dkg"], dkg: ["g", "dk"],
};
function parsePccs(s) {
  if (s === "W") return { v: 9.5 };
  if (s === "Bk") return { v: 1.5 };
  if (s.startsWith("Gy-")) return { v: Number(s.slice(3)) };
  const m = s.match(/^([a-z]+)\+?(\d+)$/);
  return { tone: m[1], hue: Number(m[2]) };
}
const pccsCache = new Map();
const pc = (c) => pccsCache.get(c.id) ?? (pccsCache.set(c.id, parsePccs(c.pccs)), pccsCache.get(c.id));
function tooSimilar(a, b) {
  const x = pc(a), y = pc(b);
  if (x.v != null && y.v != null) return Math.abs(x.v - y.v) <= 1;
  if (x.v != null || y.v != null) return false; // 有彩色と無彩色は色差(ΔE)で判定
  const toneNear = x.tone === y.tone || TONE_ADJ[x.tone].includes(y.tone);
  const d = Math.abs(x.hue - y.hue);
  return toneNear && Math.min(d, 24 - d) <= 2;
}
const confusable = (a, b) => tooSimilar(a, b) || dE(a, b) < MIN_DE;

function poolFor(opts) {
  return COLORS.filter((c) => opts.level === "all" || String(c.level) === opts.level);
}

// 選択肢は正解と同じ区分(和名なら和名、外来名なら外来名)だけで作る。出題範囲で足りなければ他の級から補う
function sources(c, pool) {
  const same = (src) => src.filter((o) => o.kind === c.kind);
  return [same(pool), same(COLORS)];
}

function pickNames(c, pool) {
  const ng = related(c);
  const picked = [];
  const add = (o) => {
    if (picked.length < N - 1 && !ng.has(o.name) && !picked.includes(o) && !picked.some((p) => related(p).has(o.name))) picked.push(o);
  };
  for (const src of sources(c, pool)) {
    const cands = shuffle(src);
    cands.filter((o) => isNearGroup(c, o)).slice(0, 3).forEach(add);
    cands.forEach(add);
  }
  return picked;
}

function pickSwatches(c, pool) {
  const ng = related(c);
  const picked = [];
  for (const src of [...sources(c, pool), pool, COLORS]) {
    for (const o of shuffle(src)) {
      if (picked.length >= N - 1) break;
      if (ng.has(o.name) || picked.includes(o)) continue;
      if (confusable(o, c) || picked.some((p) => confusable(p, o))) continue;
      picked.push(o);
    }
  }
  return picked;
}

const chip = (c, cls = "chip") => `<span class="${cls}" style="background:${c.hex}" aria-hidden="true"></span>`;
const nameHtml = (c) => `${esc(c.name)}${c.kana ? `<small>(${esc(c.kana)})</small>` : ""}`;

function makeQuestion(c, opts) {
  const pool = poolFor(opts);
  const names = shuffle([c, ...pickNames(c, pool)]);
  const sw = shuffle([c, ...pickSwatches(c, pool)]);
  const synonyms = COLORS.filter((o) => o !== c && o.munsell === c.munsell);

  const explain = `
    <div class="ex-main">
      ${chip(c, "swatch-big")}
      <div>
        <p class="ex-name">${nameHtml(c)}</p>
        <dl class="ex-meta">
          <dt>系統色名</dt><dd>${esc(c.sys)}</dd>
          <dt>マンセル値</dt><dd>${esc(c.munsell)}</dd>
          ${c.pccs ? `<dt>PCCS</dt><dd>${esc(c.pccs)}</dd>` : ""}
          <dt>区分</dt><dd>${c.kind === "和" ? "和名" : "外来名"}・${c.level}級</dd>
        </dl>
      </div>
    </div>
    <p class="ex-hint">${esc(c.hint)}</p>
    ${synonyms.length ? `<p class="ex-note">同じマンセル値の色名: ${synonyms.map((s) => esc(s.name)).join("、")}</p>` : ""}
    <div class="ex-others">
      <p class="ex-sub">選択肢の色名</p>
      <ul>${names.map((o) => `<li>${chip(o)}${esc(o.name)}<small>${esc(o.sys)}</small></li>`).join("")}</ul>
    </div>`;

  return {
    item: c,
    stem: `<span class="stem-hint">${esc(c.hint)}</span><span class="stem-q">この説明に当てはまる色名と、その色は？</span>`,
    a: { label: "色名", options: names.map((o) => ({ key: String(o.id), label: o.name })), answer: c.id },
    b: {
      label: "色",
      options: sw.map((o) => ({ key: String(o.id), html: `<span class="swatch" style="background:${o.hex}"></span>`, caption: o.name })),
      answer: c.id,
    },
    explain,
    correctHtml: `${chip(c)}<span>${esc(c.name)}</span>`,
    pickedHtml: (a, b) => {
      const ca = COLORS[Number(a)];
      const cb = COLORS[Number(b)];
      return `<span class="${ca === c ? "" : "miss"}">${esc(ca.name)}</span><span class="sep">/</span>${chip(cb)}<span class="${cb === c ? "" : "miss"} small">${cb === c ? "色は正解" : `(${esc(cb.name)}の色)`}</span>`;
    },
  };
}

const LEVELS = [
  ["all", "両方(127色)"],
  ["3", "3級(64色)"],
  ["2", "2級(63色)"],
];
const MODES = [
  ["random", "ランダム", () => true],
  ["lastWrong", "直近で不正解", (c) => isLastWrong(c.name)],
  ["notTwice", "2連続正解していない", (c) => notTwiceCorrect(c.name)],
];

const filtered = (opts) => {
  const f = MODES.find(([v]) => v === opts.mode)[2];
  return poolFor(opts).filter(f);
};

function readOptions(root) {
  return {
    level: root.querySelector("input[name=level]:checked").value,
    mode: root.querySelector("input[name=mode]:checked").value,
  };
}

runQuiz({
  startHtml: () => `
    <section class="start">
      <h2 class="start-title">慣用色名ドリル</h2>
      <p class="lead">由来のヒントから、色名(名前)とその色(色見本)を両方選びます。両方合って正解です。</p>
      <fieldset class="seg">
        <legend>出題範囲</legend>
        ${LEVELS.map(([v, l], i) => `<label><input type="radio" name="level" value="${v}" ${i === 0 ? "checked" : ""}><span>${l}</span></label>`).join("")}
      </fieldset>
      <fieldset class="seg seg-col">
        <legend>出題モード</legend>
        ${MODES.map(([v, l], i) => `<label><input type="radio" name="mode" value="${v}" ${i === 0 ? "checked" : ""}><span>${l}<em data-mode-count="${v}"></em></span></label>`).join("")}
      </fieldset>
      <p class="count-label">問題数を選んでスタート</p>
      <div class="counts">
        ${[5, 10, 20].map((n) => `<button type="button" class="btn count" data-count="${n}">${n}問</button>`).join("")}
        <button type="button" class="btn count" data-count="all">全部</button>
      </div>
      <p class="start-msg" role="status"></p>
      <a class="review-link" href="review/">復習ページで過去2回の正誤を見る →</a>
    </section>`,
  afterStart: (root) => {
    const update = () => {
      const opts = readOptions(root);
      for (const [v] of MODES) {
        root.querySelector(`[data-mode-count="${v}"]`).textContent = `${filtered({ ...opts, mode: v }).length}色`;
      }
      root.querySelector(".start-msg").textContent = "";
    };
    root.querySelectorAll("input").forEach((i) => i.addEventListener("change", update));
    update();
  },
  readOptions,
  pickItems: (opts, count) => shuffle(filtered(opts)).slice(0, count),
  makeQuestion,
  onAnswer: (c, ok) => record(c.name, ok),
  resultLinksHtml: `<a class="btn" href="review/">復習ページを見る</a>`,
});
