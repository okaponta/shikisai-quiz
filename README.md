# 色彩検定 練習ドリル(非公式)

色彩検定の3級・2級で学ぶ慣用色名と配色イメージを、選択式で練習できる静的サイト。ビルドは不要。

- `/color-names/` 慣用色名ドリル: 由来のヒントから色名と色を選ぶ(127色)
- `/color-names/review/` 慣用色名の復習: 色ごとに直近2回の正誤を一覧(この端末の localStorage に保存)
- `/color-images/` 配色イメージドリル: キーワードから配色イメージと配色傾向(色相・トーンの範囲)を選ぶ(10種)

## ローカルで動かす

```bash
python3 -m http.server 8765
```

## データの更新

色はマンセル値から sRGB に変換して埋め込んでいる。`tools/colors_src.py` を直したら再生成する。

```bash
cd tools && uv run --with colour-science python build_colors.py && uv run --with colour-science python build_pccs.py
```

色見本は JIS Z 8102 のマンセル値からの近似色。個人が作った非公式の練習ページで、色彩検定の主催団体とは関係ない。
