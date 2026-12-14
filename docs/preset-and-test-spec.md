# プリセット文字セット・サンプルSVG・ゴールデンテスト仕様書（要約・決定事項）

本ドキュメントは、ユーザー提供の仕様書（プリセット文字セット・サンプルSVG・ゴールデンテスト仕様書）のうち、実装・テスト基盤に反映した仕様の参照用サマリーです。

## 1. 基本プリセット文字セットと6ビットLUT

- 既定プリセット: Pure ASCII（`ascii`）。East Asian Width がすべて `Narrow (Na)` のため日本語端末でも列ズレしない。
- 全プリセット: `ascii`, `ascii-rich`, `box`, `rounded`, `box-heavy`, `box-double`。
- `ascii` の斜め交差は `X` (`U+0058`)。
- `box` / `rounded` / `box-heavy` の1ビット端点（N/E/S/W）は Unicode 半線端点（`╵╶╷╴` / `╹╺╻╸`）を使用する。
- `box-double` は半線端点が Unicode に無いため全線（`═` / `║`）を使用する。
- `box-heavy` の孤立点 `dot` は `•` (`U+2022`)、他の Unicode 系は `·` (`U+00B7`)、`ascii` / `ascii-rich` は `.` (`U+002E`)。

## 2. 拡張プリセット `ascii-rich`

Pure ASCII（`U+0020`–`U+007E`）のみを使い、セル内の通過長加重平均 Y 位置（`yBand`: `top` < 0.33 / `mid` / `bot` > 0.67）と物理空間の符号付き傾き（`slopeDeg`）を用いて表現力を拡張する。

- 純水平（`E|W`）: `top` → `~`、`mid` → `-`、`bot` → `_`
- 緩斜線（`10° < |slopeDeg| < 35°` かつ `oBits <= 1`）:
  - 右上がり（`+`）: `top` → `'`、`mid` → `.`、`bot` → `,`
  - 右下がり（`-`）: `top` → `` ` ``、`mid` → `.`、`bot` → `,`
- 上凸・下凸の交差頂点（`SLASH|BACK`）: `top` → `^`、`bot` → `v`、`mid` → `X`

## 3. フィクスチャ駆動テスト（22種）

`packages/core/fixtures/cases/` 配下に 4 カテゴリ 22 ケースを配置し、`packages/core/test/fixtures.test.ts` で自動検証する。

- `01-primitives/`: 8種（基本図形）
- `02-paths-and-transforms/`: 3種（曲線・弧・ネスト変換）
- `03-icons/`: 5種（Lucide 風アイコン、`diagnostics: []` 期待）
- `04-unsupported/`: 6種（全診断コード `UNSUPPORTED_ELEMENT`, `UNSUPPORTED_ATTRIBUTE`, `DEGRADED_FEATURE`, `LIMIT_EXCEEDED` 網羅＋`strict: true` 例外検証）

## 4. 定量品質ゲート

- **占有 Dice 係数**: 基本図形7種で `Dice >= 0.75`
- **接線角度一致率**: 基本図形7種で厳密一致率・隣接ビン許容一致率を算出・検証
