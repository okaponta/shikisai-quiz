// 出題の共通エンジン。各モードは次の形の問題オブジェクトを作る:
// {
//   item,                       // 元データ(やり直し用)
//   stem: html,                 // 問題文
//   a: { label, options: [{key, label}], answer },          // 名前の選択肢
//   b: { label, options: [{key, html, caption}], answer },  // 色/図の選択肢
//   explain: html,              // 回答後に出す解説
//   correctHtml: html,          // 結果画面の「正解」表示
//   pickedHtml(selA, selB): html
// }

export function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const $ = (sel, root = document) => root.querySelector(sel);

/**
 * mode = {
 *   startHtml(): html          // スタート画面(問題数ボタンは [data-count] を付ける)
 *   readOptions(root): object  // スタート画面の設定を読む
 *   pickItems(opts, count): items
 *   makeQuestion(item, opts): question
 * }
 */
export function runQuiz(mode) {
  const app = $("#app");
  const bar = $("#actionbar");
  const btn = $("#action");
  let opts = null;
  let lastCount = null;
  let questions = [];
  let idx = 0;
  let selA = null;
  let selB = null;
  let answered = false;
  let results = [];

  function hideBar() {
    bar.hidden = true;
    btn.onclick = null;
  }

  function showStart() {
    hideBar();
    app.innerHTML = mode.startHtml();
    mode.afterStart?.(app);
    app.querySelectorAll("[data-count]").forEach((b) =>
      b.addEventListener("click", () => {
        opts = mode.readOptions(app);
        lastCount = b.dataset.count === "all" ? Infinity : Number(b.dataset.count);
        const items = mode.pickItems(opts, lastCount);
        const msg = app.querySelector(".start-msg");
        if (!items.length) {
          if (msg) msg.textContent = "この条件で出題できる問題がありません。";
          return;
        }
        start(items);
      }),
    );
    window.scrollTo(0, 0);
  }

  function start(items) {
    questions = items.map((it) => mode.makeQuestion(it, opts));
    idx = 0;
    results = [];
    showQuestion();
  }

  function showQuestion() {
    const q = questions[idx];
    selA = selB = null;
    answered = false;
    app.innerHTML = `
      <div class="progress" aria-label="進み具合">
        <span>${idx + 1} / ${questions.length}</span>
        <div class="progress-track"><div class="progress-fill" style="width:${(idx / questions.length) * 100}%"></div></div>
      </div>
      <h2 class="stem">${q.stem}</h2>
      <section class="choice-block">
        <h3 class="choice-label">${esc(q.a.label)}</h3>
        <div class="choices-a" role="radiogroup">
          ${q.a.options
            .map((o) => `<button type="button" class="opt-a" role="radio" aria-checked="false" data-key="${esc(o.key)}"><span class="mark" aria-hidden="true"></span>${esc(o.label)}</button>`)
            .join("")}
        </div>
      </section>
      <section class="choice-block">
        <h3 class="choice-label">${esc(q.b.label)}</h3>
        <div class="choices-b" role="radiogroup">
          ${q.b.options
            .map((o, i) => `<button type="button" class="opt-b" role="radio" aria-checked="false" aria-label="${i + 1}番" data-key="${esc(o.key)}"><span class="mark" aria-hidden="true"></span>${o.html}<span class="caption" hidden>${esc(o.caption ?? "")}</span></button>`)
            .join("")}
        </div>
      </section>
      <section class="explain" hidden></section>`;

    app.querySelectorAll(".opt-a").forEach((b) => b.addEventListener("click", () => pick("a", b)));
    app.querySelectorAll(".opt-b").forEach((b) => b.addEventListener("click", () => pick("b", b)));

    bar.hidden = false;
    btn.textContent = "回答する";
    btn.disabled = true;
    btn.onclick = reveal;
    window.scrollTo(0, 0);
  }

  function pick(which, el) {
    if (answered) return;
    const cls = which === "a" ? ".opt-a" : ".opt-b";
    app.querySelectorAll(cls).forEach((b) => {
      b.classList.toggle("selected", b === el);
      b.setAttribute("aria-checked", String(b === el));
    });
    if (which === "a") selA = el.dataset.key;
    else selB = el.dataset.key;
    btn.disabled = !(selA !== null && selB !== null);
  }

  function reveal() {
    if (answered) return;
    answered = true;
    const q = questions[idx];
    const okA = selA === String(q.a.answer);
    const okB = selB === String(q.b.answer);
    results.push({ q, selA, selB, ok: okA && okB });
    mode.onAnswer?.(q.item, okA && okB);

    const markAll = (cls, answer, sel) =>
      app.querySelectorAll(cls).forEach((b) => {
        b.disabled = true;
        const m = b.querySelector(".mark");
        if (b.dataset.key === String(answer)) {
          b.classList.add("is-answer");
          m.textContent = "○";
        } else if (b.dataset.key === sel) {
          b.classList.add("is-wrong");
          m.textContent = "×";
        }
        const cap = b.querySelector(".caption");
        if (cap && cap.textContent) cap.hidden = false;
      });
    markAll(".opt-a", q.a.answer, selA);
    markAll(".opt-b", q.b.answer, selB);

    const ex = $(".explain", app);
    const verdict = okA && okB ? `<p class="verdict ok">○ 正解</p>` : `<p class="verdict ng">× 不正解${okA ? "(色が違います)" : okB ? "(名前が違います)" : ""}</p>`;
    ex.innerHTML = verdict + q.explain;
    ex.hidden = false;
    ex.scrollIntoView({ behavior: "smooth", block: "nearest" });

    const last = idx === questions.length - 1;
    btn.textContent = last ? "結果を見る" : "次へ";
    btn.disabled = false;
    btn.onclick = () => {
      if (last) showResult();
      else {
        idx++;
        showQuestion();
      }
    };
  }

  function showResult() {
    hideBar();
    const ok = results.filter((r) => r.ok).length;
    const wrong = results.filter((r) => !r.ok);
    app.innerHTML = `
      <section class="result">
        <p class="score"><span class="score-num">${ok}</span> / ${results.length} 問正解</p>
        <div class="result-actions">
          ${wrong.length ? `<button type="button" class="btn primary" id="retry-wrong">間違えた問題だけもう一度(${wrong.length}問)</button>` : ""}
          <button type="button" class="btn ${wrong.length ? "" : "primary"}" id="retry-same">同じ条件でもう一度</button>
          ${mode.resultLinksHtml ?? ""}
          <a class="btn" href="${mode.topHref ?? "../"}">トップへ</a>
        </div>
        ${
          wrong.length
            ? `<h3 class="wrong-title">間違えた問題</h3>
               <ol class="wrong-list">
                 ${wrong
                   .map(
                     (r) => `<li>
                       <p class="wrong-stem">${r.q.stem}</p>
                       <div class="wrong-row"><span class="tag">正解</span>${r.q.correctHtml}</div>
                       <div class="wrong-row"><span class="tag mute">あなた</span>${r.q.pickedHtml(r.selA, r.selB)}</div>
                     </li>`,
                   )
                   .join("")}
               </ol>`
            : `<p class="perfect">全問正解です。</p>`
        }
      </section>`;
    const rw = $("#retry-wrong", app);
    if (rw) rw.addEventListener("click", () => start(shuffle(wrong.map((r) => r.q.item))));
    $("#retry-same", app).addEventListener("click", () => {
      const items = mode.pickItems(opts, lastCount);
      if (items.length) start(items);
      else showStart();
    });
    window.scrollTo(0, 0);
  }

  showStart();
}
