# 完全ゼロ依存・ベクター直接解析型 SVG→線画アスキーアート変換ライブラリ 統合設計・調査レポート

作成日: 2026年12月14日  
対象: ラスタライズ（Canvas / WASM / ネイティブバイナリ）を行わず、SVGベクターデータ（座標・パス・幾何学形状）を直接解析して線画アスキーアート（ASCII / Unicode罫線）へ変換する、完全ゼロ依存・軽量TypeScript製npmライブラリ

## 1. エグゼクティブサマリー

ラスタライズを廃した「ベクター直接解析×完全ゼロ依存×マルチランタイム対応」の汎用SVG→線画ASCII/Unicode罫線変換TypeScriptライブラリには、2026年12月時点でnpm上に確立された定番が存在せず、明確な市場の空白がある。一方で、`fill`主体のシルエットアイコンや効果依存SVGの視覚再現ではラスタライズ型に構造的に劣るため、汎用SVG変換器を目指すのではなく、**「線画ベースの図形・ダイアグラム・アウトラインアイコンをCLI / Edge / Docs / LLMプロンプト向けに決定論的・超軽量にテキスト化する特化ライブラリ」**として明確にスコープを絞ることが成功の絶対条件となる。

技術設計の核となる結論は以下の5点に集約される。

1. **SVGサブセット境界の固定**: SVG 2の基本7図形（`<path>`, `<line>`, `<rect>`, `<circle>`, `<ellipse>`, `<polyline>`, `<polygon>`）＋`<g>`・`viewBox`・基本2Dアフィン`transform`のみを輪郭抽出対象とし、CSS適用・`<use>`/`<defs>`・`<text>`・面塗り隠面消去・`clip-path`/`mask`/`filter`を明示的に非対応とする。この仕様でLucideは仕様上100%、Heroicons OutlineおよびFeatherの主要構造もほぼ網羅できる（確認済み仕様）。
2. **完全ゼロ依存・線形時間パイプライン**: DOM/外部パーサーや正規表現バックトラック（ReDoSリスク）を避け、文字単位の1-passステートマシン（XMLスキャナ＋文脈依存パスパーサー）を純粋TypeScriptで自前実装する（目安1.5〜2.5 KB gzipped、推測）。全座標変換は6要素2Dアフィン行列へ合成し、等幅フォント縦横比補正を含むグリッド空間へ投影してから適応的平坦化を行い、`Float64Array`/`Uint8Array`と厳格な上限ガードで安全かつ高速に処理する。
3. **6ビット構造＋角度量子化による線画マッピング**: 1セルに直交4方向エッジ通過ビット（N/E/S/W）＋斜め2方向ビット（`/`・`\`）を持たせ、22.5°境界の4方位量子化とセル内通過長（重み）優先ルールで交差点・角・斜め線を解決する。
4. **「制限あり」を強みに変えるDXとモダン構成**: 簡易API（`svgToAscii`）と診断メタデータ付き詳細API（`renderSvgToAscii`）の2層構成とし、非対応要素は既定で安全スキップ＋構造化診断（`diagnostics`）＋`onWarning`通知、`strict: true`で例外送出とする。パッケージはNode 22+ LTSの`require(esm)`安定化を前提としたESM専用構成（`tsdown`ビルド・CLI別パッケージ分離）を推奨する。
5. **定量品質ゲート付きテスト基盤**: ランタイムゼロ依存を維持しつつ、`devDependencies`限定の3層テスト（基本図形＋`lucide-static`の`.txt`ゴールデンテスト、ベクター直接算出の占有Dice係数・接線角度一致率、`fast-check`ファジング）を初期からCIに組み込む。

## 2. 統合レポート

### 2.1 市場ポジショニング・先行OSS・学術的知見

#### 既存OSSの比較と空白領域（確認済み事実）
npmおよびGitHub上の主要ツールを調査した結果、多くは「Canvas/外部バイナリによるラスタライズ＋輝度マッピング」または「特定DSL（Mermaid等）専用」に偏っている。

| 対象OSS / ライブラリ | 変換方式 | 依存・実行環境 | 制約・特徴 |
| :--- | :--- | :--- | :--- |
| [Laurence-042/mini-ascii-art](https://www.google.com/search?q=https%3A%2F%2Fgithub.com%2FLaurence-042%2Fmini-ascii-art%2F) | パス方向解析（非ラスタ・2026年3月公開） | ブラウザツール（詳細構成未確認） | 最も近い先行事例だが、汎用npmライブラリ化・マルチランタイム対応は未確認 |
| [tghoffdev/ascii-svg-gen](https://www.google.com/search?q=https%3A%2F%2Fgithub.com%2Ftghoffdev%2Fascii-svg-gen) | Canvasラスタライズ＋輝度 | Svelte 5 / HTML Canvas依存 | Webアプリ専用。低解像度で線画構造が崩れやすい |
| [Monstertov/monster-ascii](https://www.google.com/search?q=https%3A%2F%2Fgithub.com%2FMonstertov%2Fmonster-ascii) | 輝度/3D＋外部ラスタ | JSゼロ依存だが`rsvg-convert`必須 | SVG入力にはネイティブバイナリが必要でBrowser/Edge不可 |
| [gaycodegal/svg-to-ascii](https://www.google.com/search?q=https%3A%2F%2Fgithub.com%2Fgaycodegal%2Fsvg-to-ascii) | C++ / `nanosvg` | ネイティブCLI | 6年間更新停止 |
| [ts-ascii-engine](https://www.google.com/search?q=https%3A%2F%2Fgithub.com%2Fmofirojean%2Fts-ascii-engine) / [asciify-image](https://www.google.com/search?q=https%3A%2F%2Fwww.npmjs.com%2Fpackage%2Fasciify-image) | ピクセル輝度（トーン） | ゼロ依存TS（Canvas入力） / 6依存 | SVG直接解析非対応。視認に高解像度が必要 |
| [lukilabs/beautiful-mermaid](https://www.google.com/search?q=https%3A%2F%2Fwww.npmjs.com%2Fpackage%2Fbeautiful-mermaid) | グラフ配置→Unicode罫線 | 2依存（ELK等）・DOM不要TS | Mermaid構文限定で汎用SVG不可 |
| **本ライブラリ（設計案）** | **ベクター接線・接続直接解析** | **完全ゼロ依存・DOM不要TS** | **単純図形・線画アイコン特化。Node/Browser/Edge共通動作** |

#### 学術論文から得られる設計示唆（確認済み事実）
- **構造ベースAAの優位性**: Xu, Zhang & Wong (2010) "[Structure-based ASCII Art](https://www.google.com/search?q=https%3A%2F%2Fttwong12.github.io%2Fpapers%2Fasciiart%2Fasciiart.pdf)"（ACM SIGGRAPH 2010, DOI: `10.1145/1778765.1778789`）は、輝度一致ではなく線構造と字形の一致（AISS指標）と微小変形を用いることで、低解像度でも線画の視認性を大幅に高められることを実証した。
- **図形種別と方向特徴・隣接連続性**: Miyake et al. (2010) "[An interactive system for structure-based ASCII art creation](https://www.google.com/search?q=http%3A%2F%2Fnishita.sakura.ne.jp%2Fuser%2Fnis%2Fcdrom%2Ficcg%2Fmiyake_nico.pdf)"（NICOGRAPH）は図形種別による最適一致指標の違いを示し、Chung & Kwon (2022) "[Fast Text Placement Scheme for ASCII Art Synthesis](https://www.google.com/search?q=https%3A%2F%2Fwww.researchgate.net%2Fpublication%2F359968108_Fast_Text_Placement_Scheme_for_ASCII_Art_Synthesis)"（IEEE Access）は細線化＋方向特徴＋局所最適化の高速性を、Xu et al. (2017) "[ASCII Art Synthesis from Natural Photographs](https://www.google.com/search?q=https%3A%2F%2Fwww.computer.org%2Fcsdl%2Fjournal%2Ftg%2F2017%2F08%2F07491376%2F13rRUxBa5nr)"（IEEE TVCG）は隣接セル間の連続性最適化の重要性を示している。
- **本設計への応用**: ラスタ画像から細線化・エッジ抽出を行う従来研究と異なり、SVGでは接線方向と接続トポロジを解析的に直接得られるため、焼きなまし法（SA）等の重い最適化を排した決定論的・高速な変換で差別化できる。

#### 命名の方向性（提案・npm空き状況は未確認）
- 変換直感軸（検索性重視）: `svg-line-ascii`, `svg-to-line-ascii`, `svg2ascii`
- ベクター/構造軸（非ラスタ差別化）: `vec2ascii`, `svg-wire-ascii`, `svg-boxdraw`
- 短縮・ブランド軸（CLI/AI親和）: `svgaa`, `glyphsvg`

### 2.2 敵対的検証：構造的弱点と勝ち筋ユースケース

ベクター直接解析は万能ではなく、ラスタライズ型に対する明確な劣位点を先に受け入れる必要がある。

#### 破綻しやすいケース（明示的に捨てる領域）
1. **`fill`主体・シルエットアイコン**: 多くのアイコンは`fill`や`evenodd`（穴抜き）で形を構成する。輪郭線のみを抽出すると、重なりや塗り潰し領域の視覚的意味が消失し判別不能・二重線化しやすい（確認済み仕様上の制約）。
2. **視覚効果・合成依存SVG**: `clip-path`, `mask`, `filter`, グラデーション, `opacity`重ね合わせを含むイラストやFigma/Illustratorの複雑な書き出しデータでは、Canvas/WASM等のラスタライズ型が圧倒的に有利である（推測）。
3. **狭小グリッドと線幅限界**: 文字グリッドは低解像度かつ縦長（一般に幅:高さ≒1:2）であり、`stroke-width`の太さ差や微小曲線・斜線の忠実な表現には物理的限界がある。幅20文字未満での複雑形状はほぼ破綻する。
4. **Unicode罫線の環境ズレ**: Box Drawing文字は東アジア文字幅の曖昧性（East Asian Ambiguous Width）により、日本語環境や一部端末・フォント設定次第で列ズレ・文字欠落が生じる（確認済み仕様）。

#### 本ライブラリが明確に勝てるユースケース
- **CLI / Edgeランタイムでのゼロ依存テキスト描画**: Cloudflare Workersや軽量CLIツールで、WASM・Canvas・ネイティブバイナリを一切入れずにバナー・UI枠線・簡易構成図を生成する用途。
- **Docs / README / コードコメント向け図表生成**: Git差分が人間にも追跡しやすい決定論的テキスト出力。
- **LLMプロンプトへの空間構造入力**: テキストトークンとして軽量な線画構造を注入する用途（ただし生SVGに対する精度優位性はモデル依存で未確認）。

### 2.3 SVGサブセット仕様とアイコンカバー率

#### 主要アイコンセットの調査結果（確認済み事実＋一部推測）
- **Lucide（確認済み）**: 公式規約（[Lucide SVG conventions](https://www.google.com/search?q=https%3A%2F%2Flucide.dev%2Fcontribute%2Ficons%2Fcode-conventions)）により、許容要素は基本7図形（`<path>`, `<line>`, `<rect>`, `<circle>`, `<ellipse>`, `<polyline>`, `<polygon>`）と位置・寸法属性にLint制限され、`viewBox="0 0 24 24"`, `fill="none"`, `stroke="currentColor"`が標準、`transform`/`filter`/塗り/`<use>`は禁止されている。したがって設計サブセットで**仕様上100%カバー可能**。
- **Heroicons（確認済み）**: [tailwindlabs/heroicons](https://www.google.com/search?q=https%3A%2F%2Fgithub.com%2Ftailwindlabs%2Fheroicons) の`24/outline`は`viewBox="0 0 24 24"`, `fill="none"`, `stroke="currentColor"`の`<path>`で構成され高適合だが、`24/20/16 solid`は`fill="currentColor"`＋`fill-rule="evenodd"`の塗りベースであるため輪郭抽出では品質劣化リスクが高い。
- **Feather（確認済み＋一部推測）**: [feathericons/feather](https://www.google.com/search?q=https%3A%2F%2Fgithub.com%2Ffeathericons%2Ffeather) は全287種が`24×24`の`stroke`ベース線画で基本図形中心だが、`feather-sprite.svg`は`<use>`参照を用いる（全287ファイルの個別例外走査は未実施）。

#### サポート／非サポート境界表

| 区分 | サポート対象（v1基本仕様） | 非サポート（スキップ／フォールバック＋警告） |
| :--- | :--- | :--- |
| 要素 | `<svg>`, `<g>`, `<path>`, `<line>`, `<rect>`, `<circle>`, `<ellipse>`, `<polyline>`, `<polygon>` | `<defs>`, `<use>`, `<symbol>`, `<text>`, `<tspan>`, `<image>`, `<foreignObject>`, `<style>` |
| 座標・寸法 | `viewBox`（最優先）、`width`/`height`（`viewBox`欠落時の無単位/`px`のみ） | 相対単位（`%`/`em`/`rem`）、アニメーション系 |
| 変換 | `<g>`・各図形の`transform`（`translate`, `scale`, `rotate`, `matrix`）※`skewX`/`skewY`は下記両論参照 | CSS `transform`、3D変換 |
| 描画属性 | 輪郭抽出のみ。`stroke="none"`かつ`fill="none"`、または`display="none"`/`visibility="hidden"`/`opacity="0"`は描画除外 | `fill`の面塗り・隠面消去、`fill-rule`/`clip-rule`、`clip-path`, `mask`, `filter`, `gradient`, `pattern`, `marker`, `class`/`style`のCSS適用、`stroke-dasharray`・線幅表現 |

**両論併記ポイント A（`skewX`/`skewY`・`preserveAspectRatio`・`fill`専用図形の扱い）**:
- **厳格ミニマリズム案（サブセット仕様担当・敵対的レビュー担当）**: `skewX`/`skewY`を非対応、`preserveAspectRatio`は`xMidYMid meet`固定とし、仕様面とテスト範囲を最小化する。`fill`のみ指定（Heroicons Solid等）は警告付きで輪郭抽出するか、オプションで無視可能にする。
- **行列統一対応案（曲線・座標変換担当）**: 6要素2Dアフィン行列を採用する以上、`skewX`/`skewY`と`preserveAspectRatio`（`meet`/`slice`/`none`＋揃え位置）は数行の追加計算で自然にサポートでき、バンドル肥大化を招かず互換性を高められる。

### 2.4 軽量SVG/XML＆パス（`d`属性）パーサー設計

#### 外部依存 vs 自前実装のトレードオフ（確認済み事実＋推測）
W3C [SVG 2 Paths](https://www.google.com/search?q=https%3A%2F%2Fwww.w3.org%2FTR%2FSVG2%2Fpaths.html) / [SVG 1.1 Paths](https://www.google.com/search?q=https%3A%2F%2Fwww.w3.org%2FTR%2FSVG11%2Fpaths.html) 仕様では、`M`/`m`以降の複数座標ペアは暗黙の`L`/`l`となり、`A`/`a`（楕円弧）の`flag`（`0`|`1`）前後の空白・カンマは省略可能（例: `a10 10 0 0110 10`）、数値も`-1.5.5`のように連結表記される。正規表現ベースの簡易分割はこれらのSVGO最適化出力で破綻しやすい（`svg-path-properties` #234等）。
既存軽量パッケージは [svg-parse-path-normalized](https://www.google.com/search?q=https%3A%2F%2Fgithub.com%2Fherrstrietzel%2Fsvg-parse-path-normalized) が約3 KB gzipped、[txml](https://www.google.com/search?q=https%3A%2F%2Fbundlephobia.com%2Fpackage%2Ftxml%406.0.3) v6.0.3が3.2 KB gzippedであり、組み合わせると約6 KB+ gzippedかつゼロ依存要件に反する。対象タグと属性を絞った純粋TSの1-passステートマシンを自前実装すれば、250〜400行・**約1.5〜2.5 KB gzipped（推測・要実測）**に収まる見込みである。

#### 2層構成＋正規化パイプライン
1. **軽量XML/SVGスキャナ**: `<`〜`>`を文字単位で1-pass線形走査するステートマシン。コメント（`<!-- -->`）・CDATA・XML宣言をスキップし、明示スタックで要素階層と対象属性（`d`, `points`, 幾何属性, `transform`, 描画可視属性）のみ抽出する。
2. **文脈依存パスパーサー（`d`属性）**: カーソル`pos`を単調増加させ、現在コマンドの引数スロット型（`num` vs `flag`）に応じて読み分ける。`flag`は`0`/`1`を1文字消費して即次トークンへ遷移し、`num`は「2個目の`.`」「指数部以外の`+`/`-`」で区切る。
3. **統一IRへの正規化**: 相対→絶対座標変換、暗黙`L`/`l`展開、`H`/`V`→`L`、`S`/`T`→先行制御点反射による`C`/`Q`展開、基本図形（`<rect>`/`<circle>`等）のパス変換を行い、下流へ統一IR（`M | L | C | Q | A | Z`の絶対座標列）を渡す。

```ts
// 文脈依存トークン読取コア（Arcフラグ省略・連結数値対応）
function readFlag(s: string, p: { i: number }): 0 | 1 {
  skipSep(s, p);
  const c = s[p.i++];
  if (c !== '0' && c !== '1') throw new SyntaxError('Invalid arc flag');
  return c === '1' ? 1 : 0;
}
function readNum(s: string, p: { i: number }): number {
  skipSep(s, p);
  const start = p.i;
  if (s[p.i] === '+' || s[p.i] === '-') p.i++;
  let dot = false;
  while (p.i < s.length) {
    const c = s[p.i];
    if (c >= '0' && c <= '9') p.i++;
    else if (c === '.' && !dot) { dot = true; p.i++; }
    else if ((c === 'e' || c === 'E') && p.i > start) {
      p.i++; if (s[p.i] === '+' || s[p.i] === '-') p.i++;
    } else break;
  }
  return Number(s.slice(start, p.i));
}
```

### 2.5 幾何学計算：座標変換と適応的曲線サンプリング

W3C [SVG 2 Coordinate Systems](https://www.google.com/search?q=https%3A%2F%2Fwww.w3.org%2FTR%2FSVG%2Fcoords.html)、[CSS Transforms Level 1](https://www.google.com/search?q=https%3A%2F%2Fwww.w3.org%2FTR%2Fcss-transforms-1%2F)、[SVG 1.1 Appendix F.6.5/F.6.6](https://www.google.com/search?q=https%3A%2F%2Fwww.w3.org%2FTR%2FSVG11%2Fimplnote.html) に準拠した4段階パイプラインを設計する。

1. **CTM合成（6要素アフィン行列）**: `[a, b, c, d, e, f]`で2D変換を表現し、親から子へ右乗算（`CTM_child = CTM_parent · M_local`）する。`rotate(θ, cx, cy)`は`T(cx, cy) · R(θ) · T(-cx, -cy)`へ展開する。
2. **等幅フォント縦横比補正を含むグリッド投影行列 $M_{\text{proj}}$**: `viewBox(vx, vy, vw, vh)`、出力セル数$(W, H)$、フォント幅高さ比$r$（既定0.5、推測値・要検証）に対し、等方空間スケール$s_x = W/v_w,\ s_y = (H/r)/v_h$を算出する。`preserveAspectRatio`（`meet`: $\min(s_x, s_y)$、`slice`: $\max(s_x, s_y)$、`none`: 独立）と揃えオフセット$(o_x, o_y)$を適用し、最後にY座標へ$r$を乗算して$M_{\text{total}} = M_{\text{proj}} \cdot \text{CTM}$を単一行列化する。
3. **楕円弧の正規化と3次ベジェ近似**: ローカル空間でF.6.6（$r_x=0 \lor r_y=0$の直線退化、負半径の絶対値化、$\Lambda > 1$時の$\sqrt{\Lambda}$半径補正）とF.6.5（中心$(c_x, c_y)$、開始角$\theta_1$、掃引角$\Delta\theta$算出。$\arccos$引数は$[-1, 1]$へ必須クランプ）を適用し、$|\Delta\theta|$を$\le \pi/2$単位で3次ベジェ曲線へ変換する。これにより非一様スケールやシアーを含む全変換を統一処理できる。
4. **変換後・適応的平坦化**: ベジェ曲線のアフィン不変性を活かし、制御点へ$M_{\text{total}}$を適用してから最終グリッド空間でDe Casteljau中点分割（$t=0.5$）を行う（[AGG Adaptive Subdivision](https://www.google.com/search?q=https%3A%2F%2Fagg.sourceforge.net%2Fantigrain.com%2Fresearch%2Fadaptive_bezier%2F)）。停止条件は3次で$\max(\|3P_1 - 2P_0 - P_3\|, \|3P_2 - P_0 - 2P_3\|) \le 4\epsilon$、2次で$\|P_1 - (P_0+P_2)/2\| \le \epsilon$（許容誤差$\epsilon = 0.25\text{〜}0.5$セル、推測）。非再帰高速化が必要な場合はWangの公式（[Levien \& Uguray 2024](https://www.google.com/search?q=https%3A%2F%2Farxiv.org%2Fhtml%2F2405.00127v1)）による事前分割数算出へ置換可能。

### 2.6 線画文字マッピングと衝突解決アルゴリズム

[Unicode 18.0 Box Drawing](https://www.google.com/search?q=https%3A%2F%2Fwww.unicode.org%2FPublic%2F18.0.0%2Fcharts%2Fnameslist%2F2500%2F)（`U+2500–U+257F`、[PDF](https://www.google.com/search?q=http%3A%2F%2Fwww.unicode.org%2FPublic%2F18.0.0%2Fcharts%2FPDF%2FU2500.pdf)）は直交結合（`─│┌┐└┘├┤┬┴┼`）、半線端点（`╴╵╶╷`）、丸角（`╭╮╯╰`）、対角線・斜め交差（`╱╲╳`）を持つが、直交と斜めを1字で同時表現する字形は持たない（確認済み事実）。

#### 6ビット構造＋4方位量子化＋重み優先解決
- **角度量子化（SVG Y下向き座標、$\theta = \text{atan2}(dy, dx)$を$[0^\circ, 180^\circ)$へ正規化、アスペクト比補正済みの見かけ角度で評価）**:
  - 水平 $[0^\circ, 22.5^\circ) \cup [157.5^\circ, 180^\circ)$: `─` / `-`（ASCII時はY重心で上端`¯`・下端`_`に分岐可）
  - 右下がり $[22.5^\circ, 67.5^\circ)$: `╲` / `\`
  - 垂直 $[67.5^\circ, 112.5^\circ)$: `│` / `|`
  - 右上がり $[112.5^\circ, 157.5^\circ)$: `╱` / `/`
- **6ビットマスク＋通過長重み**: 各セルに直交エッジ通過ビット（`N=1, E=2, S=4, W=8`）と斜め方向ビット（`SLASH=16, BACK=32`）、および直交/斜めのセル内通過長`wOrtho`/`wDiag`を蓄積し、O(1)テーブル参照で解決する。

```ts
// 4bit直交LUT: index = (W<<3)|(S<<2)|(E<<1)|N
const BOX = " ╵╶└╷│┌├╴┘─┴┐┤┬┼"; // 丸角モードの2bit角は╭╮╯╰へ置換
function resolveCell(ortho: number, diag: number, wOrtho: number, wDiag: number, ascii: boolean): string {
  const oBits = popcount(ortho);
  if (oBits >= 2 && wOrtho >= wDiag) return ascii ? (ortho === 5 ? "|" : ortho === 10 ? "-" : "+") : BOX[ortho];
  if (diag === 3 && wDiag > wOrtho) return ascii ? "x" : "╳";
  if (wDiag > wOrtho) return diag & 1 ? (ascii ? "/" : "╱") : (ascii ? "\\" : "╲");
  return ascii ? (ortho & 5 ? "|" : ortho & 10 ? "-" : " ") : BOX[ortho];
}
```

**両論併記ポイント B（デフォルト文字セット: 純ASCII vs Unicode罫線）**:
- **純ASCIIデフォルト推奨（敵対的レビュー担当）**: Unicode罫線は日本語環境等のAmbiguous Width設定やWGL4非収録フォント（`╱╲╳`, `╭╮╯╰`）で列ズレ・文字化けが起きやすいため、デフォルトは環境非依存の純ASCII（`- | + / \`）とし、Unicode罫線は明示オプションとすべき。
- **Unicode罫線主軸＋ASCIIフォールバック（文字マッピング担当）**: 4bit直交LUTによる角・T字・十字の接続視認性はUnicode Box Drawingが圧倒的に高く、本ライブラリの差別化要素でもある。プリセットとして`ascii`と`box`/`rounded`を対等に用意し、ドキュメントで端末幅の注意点を明記する。

### 2.7 パフォーマンス最適化とセキュリティ・エッジケース耐性

OWASPのReDoS対策指針（正規表現バックトラック回避・線形時間処理）およびV8/JSエンジンのTypedArray最適化知見（確認済み事実）に基づき、以下の防御層を初期設計から組み込む。

| 脅威・エッジケース | 防御策・実装指針 |
| :--- | :--- |
| ReDoS・未閉鎖コメント/CDATA・無限ループ | 正規表現を排した$O(N)$文字走査、EOF到達時の安全終了、カーソル`pos`の単調増加アサーション |
| 巨大SVG・深い`<g>`ネスト（スタックオーバーフロー） | 上限ガード（仮設定・要ベンチマーク：入力256KB、最大ノード2,000、最大セグメント10,000、最大`<g>`深度32）と明示スタック化 |
| 極端座標・`NaN`/`Infinity`伝播 | 全数値の`Number.isFinite()`検証と`|v| > 1e7`排除、楕円弧`acos`引数の$[-1, 1]$クランプ |
| ゼロ長線分・縮退曲線・自己交差 | $\Delta^2 < \varepsilon^2$の破棄、SVG 2 C.4.2に基づく縮退弧の正規化、自己交差は厳密交点計算せずセル方向ビットOR合成（$O(S)$）で吸収 |
| メモリ・GC負荷 | 線分列を`Float64Array`（`[x1, y1, x2, y2, ...]`）、グリッドを`Uint8Array`で平坦化し一時バッファを再利用 |

**両論併記ポイント C（ベジェ平坦化の最大再帰深度上限）**:
- 曲線担当は許容誤差重視で**最大深度10**（最大1,024分割/曲線）を、性能担当はDoS耐性重視で**最大深度8**（最大256分割/曲線）を仮設定している。グリッド解像度（幅20〜100文字）に対しては深度8でも1セル未満の精度に収まるケースが多いため、既定8（またはセグメント総数上限との併用で最大10）とし実測で確定する。

### 2.8 TypeScript API設計と「制限あり」DX

[TypeScript公式ガイドライン](https://www.google.com/search?q=https%3A%2F%2Fwww.typescriptlang.org%2Fdocs%2Fhandbook%2Fdeclaration-files%2Fdo-s-and-don-ts.html)（ユニオン型優先）、[PostCSS API設計](https://www.google.com/search?q=https%3A%2F%2Fpostcss.org%2Fdocs%2Fpostcss-plugin-guidelines)（`console.warn`直接出力の禁止と結果オブジェクトへの警告集約）、[vfile-message](https://www.google.com/search?q=https%3A%2F%2Fwww.npmjs.com%2Fpackage%2Fvfile-message%3FactiveTab%3Dversions)（識別コード・理由・修正ヒントの構造化）、[Rollup onwarn](https://www.google.com/search?q=https%3A%2F%2Frollupjs.org%2Fplugin-development%2F) の設計知見（確認済み事実）を統合し、2層APIを採用する。

```ts
export type CharsetPreset = 'ascii' | 'box' | 'box-heavy' | 'box-double' | 'rounded';
export type OutputFormat = 'string' | 'grid' | 'cells';
export type DiagnosticCode =
  | 'UNSUPPORTED_ELEMENT'    // <text>, <filter>, <image> 等
  | 'UNSUPPORTED_ATTRIBUTE'  // clip-path, mask 等
  | 'DEGRADED_FEATURE'       // fill専用輪郭抽出・近似フォールバック等
  | 'LIMIT_EXCEEDED';        // 上限ガード到達

export interface Diagnostic {
  code: DiagnosticCode;
  severity: 'warning' | 'error';
  action: 'skipped' | 'fallback';
  target: string;            // 例: "<text>", "clip-path"
  count?: number;            // 同一警告の集約件数（大量警告抑制）
  message: string;
  suggestion?: string;       // 例: "Convert <text> to <path> before rendering."
  docUrl?: string;
}

export interface Cell {
  char: string;
  x: number;
  y: number;
  sourceId?: string;
}

export interface BaseOptions {
  width?: number;            // 出力幅（文字数）
  height?: number;
  aspectRatio?: number;      // 文字幅:高さ比（既定: 0.5）
  charset?: CharsetPreset | Readonly<Record<string, string>>;
  strict?: boolean;          // 既定: false（trueでSvgAsciiUnsupportedError送出）
  onWarning?: (diagnostic: Diagnostic) => void;
}

export type OutputByFormat<F extends OutputFormat> =
  F extends 'grid' ? string[][] :
  F extends 'cells' ? Cell[][] : string;

export interface RenderResult<F extends OutputFormat = 'string'> {
  output: OutputByFormat<F>;
  diagnostics: readonly Diagnostic[];
  hasUnsupported: boolean;
}

export declare function svgToAscii(svg: string, options?: BaseOptions): string;
export declare function renderSvgToAscii<F extends OutputFormat = 'string'>(
  svg: string,
  options?: BaseOptions & { format?: F },
): RenderResult<F>;

export declare class SvgAsciiUnsupportedError extends Error {
  readonly diagnostics: readonly Diagnostic[];
}
```

### 2.9 パッケージ構成・マルチランタイム対応

2026年4月にNode.js v20がEOLとなり、現行サポート対象はv22/v24/v26の3系列となった（[一創](https://www.google.com/search?q=https%3A%2F%2Fwww.issoh.co.jp%2Ftech%2Fdetails%2F17906%2F)）。全系列でTop-level await（TLA）を含まない同期ESMをCJSから直接`require()`できるため（[Node.js Docs](https://www.google.com/search?q=https%3A%2F%2Fnodejs.org%2Fapi%2Fmodules.html) / [OpenReplay](https://www.google.com/search?q=https%3A%2F%2Fblog.openreplay.com%2Fend-dual-cjs-esm-builds-nodejs%2F)）、CJSデュアルビルドは原則不要である。また2026年10月にはDenoチームのCloudflare合流とDenoランタイム開発終了予定が発表されており（[一創](https://www.google.com/search?q=https%3A%2F%2Fwww.issoh.co.jp%2Ftech%2Fdetails%2F18318%2F)）、Edge環境はCloudflare Workers（`workerd`）＋ブラウザ標準Web API前提へ集約しつつある。

ビルドツールは、`tsup`でTypeScript 6の`baseUrl`非推奨エラー（[egoist/tsup#1388](https://www.google.com/search?q=https%3A%2F%2Fgithub.com%2Fegoist%2Ftsup%2Fissues%2F1388)）など保守懸念があることから、Rolldown基盤で`.d.ts`バンドル・`publint`・`attw`検証を標準搭載する**[tsdown](https://www.google.com/search?q=https%3A%2F%2Ftsdown.dev%2Fguide%2F)** を第一候補とする（代替は`unbuild`または純粋`tsc`）。

**推奨モノレポ構成（`node:*`依存の完全隔離）**:
- `packages/core`: npm公開本体（`"type": "module"`, `"sideEffects": false`, `"engines": { "node": ">=22.12.0" }`, `exports`単一エントリ、DOM/`node:*`完全不使用）
- `packages/cli`: 任意の別パッケージ（`node:fs`/`process`依存を隔離）

**両論併記ポイント D（ESM専用 vs CJSデュアル、CLI分離 vs 同梱）**:
- **ESM専用＋CLI別パッケージ案（パッケージ設計担当）**: バンドル最小化・`exports`単純化・Edge互換保証の観点で最もクリーン。
- **互換性・手軽さ重視の代替案**: レガシーなNode 20以前や独自CJSツールチェーンをターゲットに含める場合はデュアルビルドが必要。また`npx <pkg> icon.svg`での単発利用体験を最優先する場合、コアの`bin`エントリのみ分離同梱（`exports`非公開）とする選択肢もある。

### 2.10 品質評価と自動テスト戦略

ランタイムゼロ依存を維持しつつ、`devDependencies`限定の3層テストと定量品質ゲートをCI（GitHub Actions）に組み込む。

1. **単体・定量メトリクス層（ベクター直接算出・ラスタライズ不要）**:
   - 基本図形7種（円・矩形・三角形・星・矢印・対角線・曲線）を複数解像度（例: 16×8〜64×32）で評価。
   - **占有Dice係数**: ベクター線分通過セル集合$V$と出力非空白セル集合$A$の一致度 $\text{Dice} = 2|V \cap A| / (|V| + |A|)$。
   - **接線角度一致率**: セル内ベクター平均接線角と割当文字の代表角の余弦類似度平均。
   - **トポロジ・健全性**: 8近傍連結成分数の差分、空出力率0%、指定寸法逸脱0件。
2. **ゴールデンテスト層**:
   - 基本図形＋`lucide-static`（ISCライセンス、NodeへSVG文字列を直接インポート可能）厳選30〜50種をVitestの`toMatchFileSnapshot('*.txt')`で管理し、PR上でAA差分をエスケープなしで直接視認可能にする。
3. **ファジング層**:
   - `fast-check`（Shrinking・`seed`/`path`再現機能付き）で不正パス文字列・極端座標・巨大頂点数を自動投入し、クラッシュ・無限ループ・ハングを検知。
4. **CI運用**:
   - **PR時**: 単体＋定量閾値ゲート＋ゴールデン差分＋軽量PBT（`numRuns: 100`）。
   - **Nightly**: `lucide-static`全アイコン一括計測（崩壊率・平均Dice推移）＋高負荷ファジング（`numRuns: 2000`）。

## 3. 優先度付きの実装プラン（MVP〜拡張フェーズ）

個人開発（1名・パートタイム〜フルタイム想定）における目安工数と依存関係を示す。※工数は設計規模からの見積もり（推測）である。

| フェーズ | 優先度 | 対象タスク・成果物 | 依存関係 | 工数目安（推測） |
| :--- | :--- | :--- | :--- | :--- |
| **Phase 0: 基盤・契約固定** | 最優先 | モノレポ構成・`tsdown`・Vitest・`fast-check`セットアップ、公開API型定義（`svgToAscii`/`renderSvgToAscii`/`Diagnostic`）およびサブセット境界仕様の確定 | なし | 1〜2日 |
| **Phase 1: パーサー＋正規化IR** | 高 | 1-pass XML/SVGスキャナ（上限ガード・明示スタック付き）、文脈依存`d`属性パーサー（Arc省略・連結数値対応）、基本7図形→統一IR変換、パーサー単体＆ファジングテスト | Phase 0 | 3〜5日 |
| **Phase 2: 幾何変換＋適応的平坦化** | 高 | 6要素アフィン行列CTM合成、`viewBox`＋縦横比補正投影行列、楕円弧F.6.5/F.6.6→3次ベジェ変換、De Casteljau適応的平坦化、`Float64Array`出力 | Phase 1 | 3〜4日 |
| **Phase 3: 文字マッピング＋MVP完成** | 高 | 6ビット構造（直交4bit＋斜め2bit）＋通過長重み衝突解決、純ASCII＆Unicode Box Drawing LUT、基本7図形＋`lucide-static` 30種ゴールデンテスト＆定量メトリクス基盤構築（**MVPリリース可能ライン**） | Phase 2 | 3〜4日 |
| **Phase 4: DX強化・実測チューニング** | 中 | 警告重複集約、`strict`例外、カスタム`charset`厳密型、`lucide-static`/Feather/Heroicons Outline全量ベンチマークによる$\epsilon$・量子化角・上限値のキャリブレーション、バンドルサイズ実測（gzipped） | Phase 3 | 2〜3日 |
| **Phase 5: 拡張（任意）** | 低 | Rounded/Heavy/Doubleプリセット追加、隣接セル連続性改善（ジャギー抑制）、`packages/cli`別パッケージ公開、ドキュメントサイト・インタラクティブデモ作成 | Phase 4 | 3〜5日 |

合計目安: **MVP（Phase 0〜3）で約10〜15人日**、チューニング・拡張込みで**約15〜23人日**（推測）。

## 4. リスク・未確認事項の一覧

| カテゴリ | リスク / 未確認事項 | 影響度 | 緩和策・確認アクション |
| :--- | :--- | :--- | :--- |
| 視認性・市場 | 線画アイコン群に対し幅30〜60文字で人間が識別できる実用閾値と、定量メトリクス（Dice等）の相関が未検証 | 高 | Phase 3試作直後に`lucide-static` 30〜50種で目視評価＋数値キャリブレーションを実施 |
| 互換性 | Unicode罫線（Box Drawing、特に`╱╲╳`・`╭╮╯╰`）のAmbiguous Widthによる日本語環境・主要端末（macOS/Windows/VS Code）での列ズレ | 高 | デフォルト文字セットの慎重な選定＋主要端末での実機表示検証＋ASCIIフォールバック明記 |
| 仕様境界 | Heroicons Solid等の`fill`専用アイコン、およびFigma/Illustrator出力（`<defs>`/`<use>`/`clip-path`混入）で期待外れ・二重線化が起きるリスク | 高 | 非対応機能をREADME冒頭で明示し、`diagnostics`に具体的な変換ヒント（`suggestion`）を返す |
| 競合・命名 | 先行事例`mini-ascii-art`の詳細実装・ライセンス・npm公開有無、および命名候補のnpmレジストリ空き状況が未確認 | 中 | 実装着手前に`mini-ascii-art`のコード確認とnpmレジストリでのパッケージ名空き確認を実施 |
| 性能・数値 | 上限ガード値（256KB・1万セグメント等）、平坦化$\epsilon$・最大深度（8 vs 10）、極小`viewBox`（`1e-6`等）での桁落ち挙動が未実測 | 中 | Phase 4で実アイコン群＋極端ケースのベンチマークとファジングで閾値を確定 |
| バンドル | 自前パーサー1.5〜2.5 KB gzipped見積もりは推測値であり未実測。`tsdown`（0.23.x系）のv1未達による設定破壊リスク | 中 | Phase 1完了時点でesbuild/tsdownの実測値を取得。`tsdown`不安定時は`unbuild`/`tsc`へ切替 |
| パーサー・テスト | XML実体参照（`&quot;`等）・名前空間接頭辞（`svg:path`）の許容範囲、および`viewBox`欠落SVGの基準サイズ規約が未確定 | 低 | Phase 0の仕様策定で「基本非対応・必要最小限のみ対応」のルールを明文化 |
| テスト運用 | 描画ロジック改善時にゴールデンテスト差分が大量発生し、盲目的な`-u`更新で品質劣化を見逃すリスク | 中 | ゴールデンテスト単独に頼らず、占有Dice係数・角度一致率の定量閾値ゲートをCI必須化 |
| ユースケース | LLMの空間理解で「線画ASCII」が「生SVG」を上回るかはモデル依存で未確認 | 低 | 主力訴求をCLI/Docs/Edgeプレビューに置き、LLM用途は検証後に訴求する |

## 5. 次に人間が判断すべき事項

実装（Phase 0）へ進む前に、以下の6点について意思決定を行うことで手戻りを防げる。

1. **デフォルト文字セットの選定**: 既定出力を「環境非依存でズレない**純ASCII**（`- | + / \`）」にするか、視覚的差別化を優先して「**Unicode Box Drawing**（`─ │ ┌ ┐`等）」にするか。
2. **パッケージ名と公開範囲**: 検索性重視（`svg-line-ascii`等）・非ラスタ強調（`vec2ascii`等）・短縮系（`svgaa`等）のどの軸でnpm名を取得するか。あわせて`mini-ascii-art`の実装詳細を確認し差別化メッセージを確定する。
3. **非対応SVG（特に`fill`専用アイコン）の既定挙動**: `stroke="none"`かつ`fill`指定ありの図形を「警告付きで輪郭抽出」するか、「スキップして警告のみ返す」か。また不正パスデータ時は「W3C準拠の部分解析＋警告」か「即例外」か。
4. **`skewX`/`skewY`および`preserveAspectRatio`のv1採否**: 6要素行列の利点を活かしてv1から対応するか、サブセット仕様を極小化するため非対応（`xMidYMid meet`固定）とするか。
5. **Node/CJS互換ラインとCLI提供形態**: 「ESM専用（Node 22.12+）＋CLI別パッケージ分離」で割り切るか、旧環境向けCJSデュアルビルドや`npx`単発実行用の`bin`同梱を含めるか。
6. **ビルドツールの選定**: モダンな`tsdown`（0.23.x系・Rolldown基盤）を採用するか、安定性を優先して`unbuild`または純粋`tsc`で開始するか。
