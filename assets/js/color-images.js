import { IMAGES } from "../data/images.js";
import { PCCS } from "../data/pccs.js";
import { runQuiz, shuffle, esc } from "./engine.js";

const TONE_POS = {
  "p+": [146, 22], "lt+": [172, 22], b: [198, 30],
  ltg: [146, 46], sf: [172, 46],
  g: [146, 72], d: [172, 72], s: [198, 62], v: [224, 62],
  dkg: [146, 98], dk: [172, 98], dp: [198, 92],
};
const TONE_LABEL = (t) => t.replace("+", "⁺");
const ACHRO_IDS = PCCS.achromatic.map((a) => a.id);

const toneHex = (tone, hue) => PCCS.tones[tone][hue - 1];
const achroHex = (id) => PCCS.achromatic.find((a) => a.id === id).hex;

function inHue(img, n) {
  if (img.huePoints) return img.huePoints.includes(n);
  return img.hues.some(([s, e]) => (s <= e ? n >= s && n <= e : n >= s || n <= e));
}

function repHue(img) {
  if (img.rep) return img.rep;
  if (img.huePoints) return img.huePoints[0];
  const [s, e] = img.hues[0];
  const len = (e - s + 24) % 24;
  return ((s - 1 + Math.floor(len / 2)) % 24) + 1;
}

function isDark(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.299 * r + 0.587 * g + 0.114 * b < 140;
}

const CX = 58, CY = 60, R = 44;
const pt = (n, r) => {
  const t = ((n - 8) * 15 * Math.PI) / 180;
  return [CX + r * Math.sin(t), CY - r * Math.cos(t)];
};

function arcPath(s, e, r) {
  const len = ((e - s + 24) % 24) * 15;
  const [x1, y1] = pt(s, r);
  const [x2, y2] = pt(e, r);
  return `M${x1.toFixed(1)},${y1.toFixed(1)} A${r},${r} 0 ${len > 180 ? 1 : 0} 1 ${x2.toFixed(1)},${y2.toFixed(1)}`;
}

export function diagram(img) {
  const parts = [];
  // 色相環
  for (const h of PCCS.hues) {
    const on = inHue(img, h.n);
    const [x, y] = pt(h.n, R);
    parts.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${on ? 5.6 : 4.2}" fill="${h.hex}" opacity="${on ? 1 : 0.2}"/>`);
  }
  if (img.huePoints) {
    for (const n of img.huePoints) {
      const [x, y] = pt(n, R - 9);
      parts.push(`<line x1="${CX}" y1="${CY}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" class="dg-line"/>`);
    }
  } else {
    for (const [s, e] of img.hues) {
      if ((e - s + 24) % 24 === 23) parts.push(`<circle cx="${CX}" cy="${CY}" r="${R - 12}" class="dg-arc"/>`);
      else {
        const [x1, y1] = pt(s, R - 12);
        const [x2, y2] = pt(e, R - 12);
        parts.push(`<line x1="${CX}" y1="${CY}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" class="dg-guide"/>`);
        parts.push(`<line x1="${CX}" y1="${CY}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" class="dg-guide"/>`);
        parts.push(`<path d="${arcPath(s, e, R - 12)}" class="dg-arc"/>`);
      }
    }
  }
  parts.push(`<circle cx="${CX}" cy="${CY}" r="1.8" fill="var(--ink)"/>`);

  // トーン図
  parts.push(`<path d="M134,8 H200 Q238,8 238,60 Q238,112 200,112 H134 Z" class="dg-frame"/>`);
  ACHRO_IDS.forEach((id, i) => {
    const on = img.achro.includes(id);
    parts.push(`<rect x="118" y="${8 + i * 11.5}" width="14" height="11.5" fill="${achroHex(id)}" class="${on ? "dg-on" : "dg-achro"}"/>`);
  });
  const hue = repHue(img);
  for (const [t, [x, y]] of Object.entries(TONE_POS)) {
    const on = img.tones.includes(t);
    const fill = on ? toneHex(t, hue) : "#fff";
    const txt = on ? (isDark(fill) ? "#fff" : "#222") : "#9a9a9a";
    parts.push(`<circle cx="${x}" cy="${y}" r="11" fill="${fill}" class="${on ? "dg-on" : "dg-off"}"/>`);
    parts.push(`<text x="${x}" y="${y + 3.2}" fill="${txt}" class="dg-text">${TONE_LABEL(t)}</text>`);
  }
  return `<svg class="diagram" viewBox="0 0 242 120" role="img" aria-label="色相の範囲とトーンの範囲">${parts.join("")}</svg>`;
}

function sampleChips(img, cls = "chip") {
  return img.sample
    .map((s) => {
      const [hex, label] = s.length === 1 ? [achroHex(s[0]), s[0]] : [toneHex(s[0], s[1]), `${TONE_LABEL(s[0])}${s[1]}`];
      return `<span class="${cls}" style="background:${hex}" title="${esc(label)}"></span>`;
    })
    .join("");
}

function makeQuestion(img) {
  const others = IMAGES.filter((o) => o !== img);
  const names = shuffle([img, ...shuffle(others).slice(0, 3)]);
  const diags = shuffle([img, ...shuffle(others).slice(0, 3)]);
  const kw = img.keywords.map((k) => `「${esc(k)}」`).join("");

  return {
    item: img,
    stem: `${kw}イメージの配色は？`,
    a: { label: "配色イメージ", options: names.map((o) => ({ key: o.name, label: o.name })), answer: img.name },
    b: { label: "配色傾向(色相の範囲・トーンの範囲)", options: diags.map((o) => ({ key: o.name, html: diagram(o), caption: o.name })), answer: img.name },
    explain: `
      <p class="ex-name">${esc(img.name)}</p>
      <p class="ex-kw">${kw}</p>
      <p class="ex-hint">${esc(img.desc)}</p>
      <div class="ex-diagram">${diagram(img)}</div>
      <p class="ex-sub">配色例(イメージ)</p>
      <div class="palette">${sampleChips(img, "pal")}</div>
      ${img.provisional ? `<p class="ex-note">※この図は確認中です</p>` : ""}`,
    correctHtml: `<span>${esc(img.name)}</span><span class="mini-pal">${sampleChips(img)}</span>`,
    pickedHtml: (a, b) =>
      `<span class="${a === img.name ? "" : "miss"}">${esc(a)}</span><span class="sep">/</span><span class="${b === img.name ? "" : "miss"} small">${b === img.name ? "傾向は正解" : `(${esc(b)}の傾向)`}</span>`,
  };
}

runQuiz({
  startHtml: () => `
    <section class="start">
      <h2 class="start-title">配色イメージドリル</h2>
      <p class="lead">キーワードから、配色イメージ(名前)と配色傾向(色相とトーンの範囲の図)を両方選びます。両方合って正解です。</p>
      <p class="count-label">問題数を選んでスタート</p>
      <div class="counts">
        <button type="button" class="btn count" data-count="5">5問</button>
        <button type="button" class="btn count" data-count="all">全部(${IMAGES.length}問)</button>
      </div>
    </section>`,
  readOptions: () => ({}),
  pickItems: (_opts, count) => shuffle(IMAGES).slice(0, count),
  makeQuestion,
});
