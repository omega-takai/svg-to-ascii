# svg-line-ascii

ラスタライズ（Canvas / WASM / ネイティブバイナリ）を行わず、SVG のベクターデータ（座標・パス・幾何学形状）を直接解析して線画アスキーアート（ASCII / Unicode 罫線）へ変換する、完全ゼロ依存・軽量 TypeScript ライブラリとブラウザプレイグラウンドのモノレポです。

## 位置付けと特徴

- **線画アイコン・基本図形向け特化**: Lucide Icons のようなアウトライン（線画）アイコンや構成図・基本図形を、CLI / Edge / ブラウザ / ドキュメント向けに決定論的かつ高速にテキスト化します。
- **完全ゼロ依存・DOM 不使用**: `packages/core`（`svg-line-ascii`）は外部依存・`node:*` API・ブラウザ DOM API・正規表現バックトラック（ReDoS リスク）を一切使用しません。
- **「制限あり」の診断設計**: 非対応要素（`<text>`, `<defs>`, `<use>` 等）は既定で安全にスキップしつつ構造化診断（`diagnostics`）で理由と改善ヒントを返し、`strict: true` で例外送出へ切り替えられます。

## 対応する SVG 部分集合

| 区分 | 対応対象 | 非対応（スキップまたはフォールバック＋診断） |
| :--- | :--- | :--- |
| 要素 | `<svg>`, `<g>`, `<a>`, `<path>`, `<line>`, `<rect>`, `<circle>`, `<ellipse>`, `<polyline>`, `<polygon>` | `<defs>`, `<use>`, `<symbol>`, `<text>`, `<tspan>`, `<textPath>`, `<image>`, `<foreignObject>`, `<style>`, `<script>`, `<clipPath>`, `<mask>`, `<filter>`, グラデーション/パターン/マーカー, ネスト `<svg>`（※`title`/`desc`/`metadata` と非 `svg:` 接頭辞要素は黙ってスキップ） |
| パスコマンド | `M/m`, `L/l`, `H/h`, `V/v`, `C/c`, `S/s`, `Q/q`, `T/t`, `A/a`, `Z/z`（連結数値・暗黙 `L`・Arc フラグ省略に対応） | 不正なセグメント以降は部分解析して `INVALID_DATA` 警告 |
| 座標・変換 | `viewBox`, `preserveAspectRatio`（`meet`/`slice`/`none` + 揃え位置）, `width`/`height`（無単位/`px`）, `transform`（`matrix`/`translate`/`scale`/`rotate`/`skewX`/`skewY`） | 相対単位（`%`/`em`/`rem`）, CSS `transform` |
| 描画属性 | `stroke`, `fill`（`stroke="none"` かつ `fill` ありは輪郭抽出＋`DEGRADED_FEATURE`）, `display`, `visibility`, `opacity`, インライン `style` の上記5属性 | CSS `<style>` ルール（`class` は無視）, `clip-path`, `mask`, `filter`, `marker-*`, `stroke-dasharray`（実線フォールバック） |

## 使い方（ライブラリ API）

```ts
import {
  svgToAscii,
  renderSvgToAscii,
  SvgAsciiUnsupportedError,
} from 'svg-line-ascii';

const svg = `<svg viewBox="0 0 24 24">
  <rect x="3" y="4" width="18" height="16" stroke="black" fill="none" />
</svg>`;

// 1. 簡易 API（既定は純 ASCII, width: 40, aspectRatio: 0.5）
const ascii = svgToAscii(svg, { width: 32, charset: 'box' });
console.log(ascii);

// 2. 診断情報付き API（通常環境・SNS 向けに spaceChar で点字空白 U+2800 等も指定可能）
const result = renderSvgToAscii(svg, {
  width: 32,
  aspectRatio: 0.5,
  charset: 'rounded',
  spaceChar: ' ', // 既定 ' '（SNS 等幅でない環境向けには '\u2800' と aspectRatio: 0.36 等を指定）
  format: 'string', // 'string' | 'grid' | 'cells'
});

if (result.hasUnsupported) {
  console.warn(result.diagnostics);
}

// 3. strict モード（非対応要素・フォールバックがあれば例外）
try {
  renderSvgToAscii(svg, { strict: true });
} catch (err) {
  if (err instanceof SvgAsciiUnsupportedError) {
    console.error(err.diagnostics);
  }
}
```

### 文字セットプリセット（`CHARSET_PRESETS`）

| プリセット名 | 代表文字 | 用途・特徴 |
| :--- | :--- | :--- |
| `ascii`（既定） | `- \| + / \ X .` | 環境非依存。端末やフォント差による列ズレが起きません |
| `ascii-rich` | `~ - _ ' ` , ^ v` 等 | Pure ASCII のまま Y 重心・緩斜線による表現を強化 |
| `box` | `─ │ ┌ ┐ └ ┘ ╵ ╶ ╷ ╴ ├ ┤ ┬ ┴ ┼ ╱ ╲ ╳ ·` | Unicode 罫線＋半線端点による滑らかな接続 |
| `rounded` | `box` の角を `╭ ╮ ╰ ╯` に置換 | 丸みのある角表現 |
| `box-heavy` | `━ ┃ ┏ ┓ ┗ ┛ ╹ ╺ ╻ ╸ ┣ ┫ ┳ ┻ ╋ •` | 太線 Unicode 罫線（斜めは細線流用） |
| `box-double` | `═ ║ ╔ ╗ ╚ ╝ ╠ ╣ ╦ ╩ ╬` | 二重線 Unicode 罫線（1ビット端点は全線使用） |

### Unicode 罫線の文字幅に関する注意

Unicode 罫線素片（`U+2500–U+257F`）は East Asian Ambiguous Width に該当するため、日本語フォントへのフォールバックが起きると半角2文字分の幅になり縦軸がズレる場合があります。貼り付け先・端末でも **欧文等幅フォント** を設定してご利用ください。Web プレイグラウンドでは Web フォントを同梱せず、OS 標準のプリインストール等幅フォント（`ui-monospace`, `SF Mono`, `Cascadia Mono`, `Consolas`, `Menlo`, `monospace`）と `line-height: 1`・`font-variant-ligatures: none` を使用しています。

## mise での開発・タスク一覧

Node.js・pnpm のバージョン固定およびタスク実行には [mise](https://mise.jdx.dev/) を使用します。

```bash
# 初回セットアップ
mise trust
mise install
mise run install

# プレイグラウンドの開発サーバー起動（http://localhost:5173）
mise run dev
```

| タスク | 内容 |
| :--- | :--- |
| `mise run install` | ワークスペース全体の依存関係をインストール |
| `mise run dev` | Web プレイグラウンドの開発サーバーを起動（`packages/core` の変更が即時 HMR 反映） |
| `mise run typecheck` | 全パッケージの TypeScript 型チェック |
| `mise run test` | 全テスト（単体・22種フィクスチャ・ゴールデン・占有 Dice＆接線角度メトリクス・ファジング）を実行 |
| `mise run test:update` | ゴールデンスナップショットを更新 |
| `mise run build:core` | `packages/core` を `tsc` でビルド（`dist/` 出力） |
| `mise run build:web` | `build:core` 後に `apps/web` を Vite ビルド |
| `mise run build` | 全ビルドを実行 |
| `mise run preview` | ビルド済み Web アプリをローカルプレビュー |
| `mise run check` | CI と同一の全体検証（`typecheck` + `test` + `build`） |

## ライセンスと帰属表示

- 本リポジトリのサンプルアイコン（`Lucide: house`）およびテストフィクスチャは [lucide-static](https://github.com/lucide-icons/lucide)（ISC License）を含みます。
