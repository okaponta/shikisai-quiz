import { COLORS } from "../data/colors.js";
import { esc } from "./engine.js";
import { getHistory, clearHistory, isLastWrong, notTwiceCorrect, markHtml } from "./history.js";

const GROUPS = ["赤", "黄赤", "黄", "黄緑", "緑", "青緑", "青", "青紫", "紫", "赤紫", "無彩色"];
const LEVELS = [["all", "両方"], ["3", "3級"], ["2", "2級"]];
const SHOWS = [
  ["all", "全部", () => true],
  ["lastWrong", "直近で不正解", (c) => isLastWrong(c.name)],
  ["notTwice", "2連続正解していない", (c) => notTwiceCorrect(c.name)],
];

const app = document.querySelector("#app");
const state = { level: "all", show: "all" };

function seg(name, items, current) {
  return `<fieldset class="seg"><legend>${name === "level" ? "範囲" : "表示"}</legend>${items
    .map(([v, l]) => `<label><input type="radio" name="${name}" value="${v}" ${v === current ? "checked" : ""}><span>${l}</span></label>`)
    .join("")}</fieldset>`;
}

const histCell = (v, label) => `<span class="hist ${v === false ? "ng" : v === true ? "ok" : ""}" title="${label}">${markHtml(v)}</span>`;

function render() {
  const show = SHOWS.find(([v]) => v === state.show)[2];
  const list = COLORS.filter((c) => (state.level === "all" || String(c.level) === state.level) && show(c));
  const answered = COLORS.filter((c) => getHistory(c.name).length).length;

  app.innerHTML = `
    <section class="review">
      <h2 class="start-title">慣用色名の復習</h2>
      <p class="lead">ドリルで解いた結果を、色ごとに直近2回分まで記録しています(この端末のブラウザにだけ保存)。解いたことのある色: ${answered} / ${COLORS.length}</p>
      ${seg("level", LEVELS, state.level)}
      ${seg("show", SHOWS, state.show)}
      <p class="review-count">${list.length}色<span class="legend">前回・前々回の正誤(－は記録なし)</span></p>
      ${
        list.length
          ? GROUPS.map((g) => {
              const items = list.filter((c) => c.group === g);
              if (!items.length) return "";
              return `<h3 class="group-title">${g}系</h3><ul class="review-list">${items
                .map((c) => {
                  const [h1, h2] = getHistory(c.name);
                  return `<li>
                    <span class="review-swatch" style="background:${c.hex}"></span>
                    <div class="review-body">
                      <p class="review-name">${esc(c.name)}${c.kana ? `<small>${esc(c.kana)}</small>` : ""}</p>
                      <p class="review-meta">${esc(c.sys)}・${esc(c.munsell)}${c.pccs ? `・PCCS ${esc(c.pccs)}${c.pccsEst ? "(推定)" : ""}` : ""}・${c.level}級</p>
                      <p class="review-hint">${esc(c.hint)}</p>
                    </div>
                    <div class="review-hist">${histCell(h1, "前回")}${histCell(h2, "前々回")}</div>
                  </li>`;
                })
                .join("")}</ul>`;
            }).join("")
          : `<p class="perfect">該当する色はありません。</p>`
      }
      <div class="review-actions">
        <a class="btn primary" href="../">ドリルへ</a>
        <button type="button" class="btn" id="clear">記録を消す</button>
      </div>
    </section>`;

  app.querySelectorAll("input[name=level]").forEach((i) => i.addEventListener("change", () => ((state.level = i.value), render())));
  app.querySelectorAll("input[name=show]").forEach((i) => i.addEventListener("change", () => ((state.show = i.value), render())));
  app.querySelector("#clear").addEventListener("click", () => {
    if (confirm("この端末に保存した正誤の記録をすべて消します。元に戻せません。よろしいですか？")) {
      clearHistory();
      render();
    }
  });
}

render();
