// 慣用色名ドリルの正誤履歴。色名ごとに直近2回分を、この端末のブラウザ(localStorage)に保存する。
// 形式: { "<色名>": [直近, その前] }  値は true(正解) / false(不正解)

const KEY = "shikisai-quiz:color-names:history:v1"; // github.io は同じオリジンを共有するので接頭辞をつける
const KEEP = 2;

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? {};
  } catch {
    return {};
  }
}

let cache = load();

export function getHistory(name) {
  return cache[name] ?? [];
}

export function record(name, ok) {
  cache = load();
  cache[name] = [ok, ...(cache[name] ?? [])].slice(0, KEEP);
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    // プライベートモードなどで保存できないときは、その回の画面だけで動く
  }
}

export function clearHistory() {
  cache = {};
  try {
    localStorage.removeItem(KEY);
  } catch {}
}

// 出題モードの判定
export const isLastWrong = (name) => getHistory(name)[0] === false;
export const notTwiceCorrect = (name) => {
  const h = getHistory(name);
  return !(h[0] === true && h[1] === true);
};

export const markHtml = (v) => (v === true ? "○" : v === false ? "×" : "－");
