# 設計判断記録（Decisions）

本ドキュメントでは、ユーザーによる意思決定事項と、計画・実装段階で確定した設計判断を記録する。

## 1. ユーザーが確定した事項

1. **実装範囲**: ライブラリ MVP（設計書の Phase 0〜3: パーサー・幾何変換・文字マッピング・3層テスト）＋ Web プレイグラウンド MVP（Webアプリ計画の Phase 1 相当）。Markdown コピー、`.txt` 保存、ズーム、テーマ手動切替、URL ハッシュ共有、Web Worker 化は MVP 対象外。
2. **デフォルト文字セット**: 純 ASCII（`- | + / \`、交差は `X`）を既定とし、環境差による列ズレを回避する。プリセットは `ascii | ascii-rich | box | rounded | box-heavy | box-double` の全6種を提供する。`box` / `rounded` / `box-heavy` の1ビット端点は Unicode 半線端点（`╵╶╷╴` / `╹╺╻╸`）を使用する。
3. **Web フロントエンド構成**: Preact + Vite + CSS Modules。
4. **ホスティング / CI**: GitHub Pages 用の GitHub Actions ワークフロー（`.github/workflows/pages.yml`）および CI ワークフロー（`.github/workflows/ci.yml`）を作成する。
5. **ライブラリビルド**: `tsc` のみ（`tsdown` は使用しない）。
6. **ツール管理・タスク実行**: `mise` で `node` / `pnpm` を固定し、各種コマンドを `mise.toml` のタスクとして定義する。

## 2. 計画・設計側の判断事項

- **パッケージ名・Export Conditions**: コアライブラリは `svg-line-ascii`、プレイグラウンドは `@svg-line-ascii/web`（private）とする。モノレポ内のビルドレス HMR 用のカスタム条件名は `@svg-line-ascii/source` とする。
- **ランタイム互換**: `mise.toml` では Node `26`・pnpm `11` を使用し、`packages/core/package.json` の `engines.node` は `>=22.12.0` とする。ESM 専用構成（`require(esm)` 前提）。
- **`fill` のみの図形**: `stroke="none"` かつ `fill` が有効な図形は輪郭として描画し、`DEGRADED_FEATURE` 警告（target: `fill`）を出す。`stroke="none"` かつ `fill="none"` は何も言わずにスキップする。
- **不正なパスデータ（`d` 属性）**: W3C 仕様のエラー処理方針に倣い、不正セグメントの手前までを部分解析して描画し、`INVALID_DATA` 警告を出す。
- **`skewX`/`skewY` と `preserveAspectRatio`**: 6要素 2D アフィン行列パイプラインで自然に統一処理できるため、v1 から両方（`meet`/`slice`/`none` と 9 種の揃え位置）に対応する。
- **`class` と `style` 属性**: `class` 属性は黙って無視する（Lucide の全アイコンに含まれるため）。`style` 属性は `fill` / `stroke` / `display` / `visibility` / `opacity` の5属性のみ `;` と `:` で簡易パースし、他は黙って無視する。
- **要素・名前空間・メタデータの扱い**:
  - ネストした `<svg>` は非対応要素（`UNSUPPORTED_ELEMENT`）としてスキップする。
  - `svg:` 接頭辞は外して扱う。`svg:` 以外の接頭辞を持つ要素（`inkscape:`, `sodipodi:` 等）は黙ってスキップする。
  - `title` / `desc` / `metadata` も黙ってスキップする。
  - `<a>` は `<g>` と同様にグループとして子孫へ状態を継承する。
- **Git 運用**: `git init` のみ行い、コミットはユーザーに委ねる。

## 3. 幾何投影（Viewport & Projection）の定義

- セル幅を物理単位 `1` とし、文字縦横比を `r = aspectRatio`（既定 `0.5`）とする。
- 出力寸法 `(W, H)` は、`width` のみ指定時は `H = clamp(2..1000, round((W - 1) * (vh / vw) * r) + 1)`、`height` のみ指定時は `W = clamp(2..1000, round(((H - 1) / r) * (vw / vh)) + 1)` とする。
- 物理座標空間 `Wp = W - 1`, `Hp = (H - 1) / r` 上で `viewBox` と `preserveAspectRatio` からスケール `(sX, sY)` と揃えオフセット `(ox, oy)` を算出し、`px = (x - vx) * sX + ox`, `py = (y - vy) * sY + oy` を得る。
- **セル中心オフセット `+0.5`**: グリッド座標を `gx = px + 0.5`, `gy = py * r + 0.5` と定義する（セル `(i, j)` は半開区間 `[i, i+1) × [j, j+1)`）。これにより `viewBox` の外周が外側のセル中心に位置し、境界欠けを防ぐ。

## 4. DDA 境界処理およびセル解決ルール

- **点のセル帰属と DDA 停止条件**: 点の属するセルは進行方向に依存せず常に `Math.floor(coord)`（半開区間 `[k, k+1)`）とする。線分クリップ後は `t0 === 0` / `t1 === 1` の場合に元座標をそのまま使い再計算誤差を防ぐ。DDA ループは浮動小数点 `t ≈ 1` 判定ではなく、始点セルと終点セルのマンハッタン距離 `steps = |endX - ix| + |endY - iy|` 回だけ境界を越えて終了する。これにより同じ頂点を共有する隣接辺が回り方に関わらず必ず同一セルで接続する。
- **セル解決（`resolveCell`, `MIN_WEIGHT = 0.25`）**:
  1. 直交エッジ通過ビットが 2 つ以上（`popcount(ortho) >= 2`）かつ `wO >= wD` なら直交 LUT を採用する。
  2. そうでなく斜め通過長が `wD > wO` かつ `wD >= 0.25` なら斜め（両方向なら交差 `X`/`╳`、片側なら `/` または `\`）を採用する。
  3. そうでなく `ortho !== 0` なら直交 LUT を採用する。
  4. そうでなく `wO >= 0.25` なら `wH >= wV` に応じて水平線または垂直線を採用する。
  5. そうでなく微小サブパスフラグ `dot !== 0` ならドット文字を採用し、それ以外は空白とする。
- **`ascii-rich` 拡張ルール（`resolveCellRich`）**: `RasterGrid` に通過長重み付き Y 重心（`ySum / wTotal`）と符号付き物理傾き（`slopeSum / wTotal`）を保持し、Pure ASCII 範囲内で上/中/下段水平線（`~` / `-` / `_`）、緩斜線（`10° < |slope| < 35°` に対する `'` / `` ` `` / `.` / `,`）、斜め交差の上下端（`^` / `v` / `X`）へマッピングする。

## 5. テスト基盤・定量品質ゲート（2026-12-14 仕様反映）

- **22種フィクスチャ駆動テスト**: `packages/core/fixtures/cases/` に 4 カテゴリ 22 ケース（基本図形8・パス/変換3・アイコン5・非対応診断6）を配置し、`packages/core/test/fixtures.test.ts` で `ascii` / `box` / `ascii-rich` の LF・矩形寸法・スナップショット、`diagnostics` JSON、`strict: true` 例外を自動検証する。`.gitattributes` / `.editorconfig` で LF 改行と末尾空白保持を固定。
- **定量品質ゲート（`packages/core/test/metrics.test.ts`）**: 基本図形7種について占有 Dice 係数（`>= 0.75`）に加え、接線角度一致率（厳密一致率 `>= 0.80`、隣接ビン許容一致率 `>= 0.90`）を検証する。
- **Web プレイグラウンドのフォント方針**: Web フォント（JetBrains Mono WOFF2 等）は同梱せず、各環境にプリインストールされた最新標準等幅フォント（`ui-monospace, 'SF Mono', 'Cascadia Mono', Consolas, Menlo, monospace`）で表示する。
