"""PCCS の色相・トーンの近似色を計算して assets/data/pccs.js を生成する。

配色傾向の図と配色例に使う「イメージ用」の近似色。正確な PCCS 色票の値ではない。
使い方: uv run --with colour-science python tools/build_pccs.py
"""

import json
import pathlib

from build_colors import munsell_to_hex

ROOT = pathlib.Path(__file__).resolve().parent.parent

# PCCS 24色相: (番号, 記号, 対応するマンセル色相の近似, v トーンの明度の近似)
HUES = [
    (1, "pR", "10RP", 4.5), (2, "R", "4R", 4.5), (3, "yR", "7R", 5), (4, "rO", "10R", 5.5),
    (5, "O", "4YR", 6), (6, "yO", "8YR", 7), (7, "rY", "2Y", 7.5), (8, "Y", "5Y", 8),
    (9, "gY", "8Y", 7.5), (10, "YG", "3GY", 7), (11, "yG", "8GY", 6), (12, "G", "3G", 5.5),
    (13, "bG", "9G", 5), (14, "BG", "5BG", 5), (15, "BG", "10BG", 4.5), (16, "gB", "5B", 4.5),
    (17, "B", "10B", 4), (18, "B", "3PB", 4), (19, "pB", "6PB", 3.5), (20, "V", "9PB", 3.5),
    (21, "bP", "3P", 3.5), (22, "P", "7P", 4), (23, "rP", "1RP", 4), (24, "RP", "6RP", 4.5),
]

# トーン: (明度, 彩度)。None は v トーンの明度を使う。彩度は出せる範囲に自動で丸める
TONES = {
    "v": (None, 14), "b": (7, 9), "s": (5, 10), "dp": (3, 8),
    "lt+": (7.5, 6), "sf": (6.5, 4.5), "d": (5, 4.5), "dk": (3, 4.5),
    "p+": (8.5, 3), "ltg": (7, 2), "g": (5, 2), "dkg": (2.5, 1.5),
}

ACHROMATIC = [("W", 9.5), ("Gy-8.5", 8.5), ("Gy-7.5", 7.5), ("Gy-6.5", 6.5), ("Gy-5.5", 5.5),
              ("Gy-4.5", 4.5), ("Gy-3.5", 3.5), ("Gy-2.5", 2.5), ("Bk", 1.5)]


def main() -> None:
    hues = []
    tones = {t: [] for t in TONES}
    for n, sym, mh, vval in HUES:
        for t, (v, c) in TONES.items():
            value = vval if v is None else v
            hexv, _ = munsell_to_hex(f"{mh} {value:g}/{c:g}")
            tones[t].append(hexv)
        hues.append({"n": n, "sym": sym, "hex": tones["v"][-1]})
    achro = [{"id": a, "hex": munsell_to_hex(f"N{v:g}")[0]} for a, v in ACHROMATIC]
    data = {"hues": hues, "tones": tones, "achromatic": achro}
    path = ROOT / "assets" / "data" / "pccs.js"
    path.write_text(
        "// 自動生成: tools/build_pccs.py(イメージ用の近似色)\n"
        f"export const PCCS = {json.dumps(data, ensure_ascii=False)};\n"
    )
    print("wrote", path)


if __name__ == "__main__":
    main()
