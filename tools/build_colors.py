"""マンセル値 → sRGB を計算して assets/data/colors.js を生成する。

使い方: uv run --with colour-science python tools/build_colors.py
"""

import json
import pathlib
import warnings

import colour
import numpy as np

from colors_src import COLORS
from hints import HINTS
from pccs_names import PCCS, ESTIMATED

warnings.filterwarnings("ignore")
ROOT = pathlib.Path(__file__).resolve().parent.parent

C = colour.CCS_ILLUMINANTS["CIE 1931 2 Degree Standard Observer"]["C"]
D65 = colour.CCS_ILLUMINANTS["CIE 1931 2 Degree Standard Observer"]["D65"]


def munsell_to_hex(m: str) -> tuple[str, str]:
    """戻り値: (hex, 注記)。彩度がレノテーションの範囲外なら少しずつ下げて近似する。"""
    note = ""
    spec = m
    for _ in range(20):
        try:
            xyY = colour.munsell_colour_to_xyY(spec)
            break
        except Exception:
            hue, rest = spec.split(" ")
            v, c = rest.split("/")
            c = float(c) - 0.5
            spec = f"{hue} {v}/{c:g}"
            note = f"chroma clipped -> {spec}"
    else:
        raise ValueError(m)
    XYZ = colour.xyY_to_XYZ(xyY)
    XYZ = colour.adaptation.chromatic_adaptation_VonKries(
        XYZ, colour.xy_to_XYZ(C), colour.xy_to_XYZ(D65), transform="Bradford"
    )
    rgb = colour.XYZ_to_sRGB(XYZ, illuminant=D65)
    if np.any(rgb < -0.01) or np.any(rgb > 1.01):
        note = (note + " " if note else "") + "out of sRGB gamut (clipped)"
    rgb = np.clip(rgb, 0, 1)
    return "#" + "".join(f"{round(x * 255):02x}" for x in rgb), note


def main() -> None:
    out = []
    for i, (name, kana, sys_name, munsell, kind, level, group, hint) in enumerate(COLORS):
        hexv, note = munsell_to_hex(munsell.replace("N ", "N"))
        if note:
            print(f"{name} {munsell}: {note}")
        out.append(
            {
                "id": i,
                "name": name,
                "kana": kana,
                "sys": sys_name,
                "munsell": munsell.replace("N ", "N"),
                "kind": kind,
                "level": level,
                "group": group,
                "hint": HINTS[name],
                "pccs": PCCS.get(name) or ESTIMATED[name],
                "pccsEst": name in ESTIMATED,
                "hex": hexv,
            }
        )
    path = ROOT / "assets" / "data" / "colors.js"
    path.parent.mkdir(parents=True, exist_ok=True)
    body = json.dumps(out, ensure_ascii=False, indent=1)
    path.write_text(
        "// 自動生成: tools/build_colors.py\n"
        "// マンセル値は JIS Z 8102 の代表値。hex は sRGB への近似変換\n"
        f"export const COLORS = {body};\n"
    )
    print(f"wrote {len(out)} colors -> {path}")


if __name__ == "__main__":
    main()
