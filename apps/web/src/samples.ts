export interface SvgSample {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly svg: string;
}

export const SVG_SAMPLES: readonly SvgSample[] = [
  {
    id: 'circle',
    label: '丸（円）',
    description: '単純な <circle> 単体',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none" stroke="currentColor">
  <circle cx="50" cy="50" r="40" />
</svg>`,
  },
  {
    id: 'rect',
    label: '四角（矩形）',
    description: '単純な <rect> 単体',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 60" fill="none" stroke="currentColor">
  <rect x="10" y="10" width="80" height="40" />
</svg>`,
  },
  {
    id: 'triangle',
    label: '三角',
    description: '単純な <polygon> 三角形単体',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none" stroke="currentColor">
  <polygon points="50,10 90,85 10,85" />
</svg>`,
  },
  {
    id: 'rect-rounded',
    label: '角丸四角',
    description: 'rx / ry 付き <rect>',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 60" fill="none" stroke="currentColor">
  <rect x="10" y="10" width="80" height="40" rx="16" ry="12" />
</svg>`,
  },
  {
    id: 'star',
    label: '星',
    description: '非凸 <polygon>（五芒星）',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none" stroke="currentColor">
  <polygon points="50,10 59.4,37.1 88,37.6 65.2,54.9 73.5,82.4 50,66 26.5,82.4 34.8,54.9 12,37.6 40.6,37.1" />
</svg>`,
  },
  {
    id: 'arrow-right',
    label: '右矢印',
    description: '水平軸＋斜線アイコン',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <path d="M5 12h14" />
  <path d="m12 5 7 7-7 7" />
</svg>`,
  },
  {
    id: 'lucide-house',
    label: '家（Lucide）',
    description: '線画アイコンの例（Lucide Icons / ISC License）',
    // @license lucide-static v1.91.0 - ISC
    svg: `<svg
  class="lucide lucide-house"
  xmlns="http://www.w3.org/2000/svg"
  width="24"
  height="24"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="2"
  stroke-linecap="round"
  stroke-linejoin="round"
>
  <path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" />
  <path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
</svg>`,
  },
  {
    id: 'search',
    label: '検索',
    description: '円と斜線のアイコン',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <circle cx="11" cy="11" r="8" />
  <line x1="21" y1="21" x2="16.65" y2="16.65" />
</svg>`,
  },
  {
    id: 'curves',
    label: '曲線と弧',
    description: 'ベジェ曲線と楕円弧を含むパス',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 24" fill="none" stroke="currentColor">
  <path d="M 3 18 C 8 2, 16 2, 21 18" />
  <path d="M 16 14 A 8 6 0 1 1 29 14" />
  <path d="M 4 21 Q 16 15 28 21" />
</svg>`,
  },
  {
    id: 'basic',
    label: '複合図形',
    description: 'rect / circle / line / polygon の組み合わせ',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 24" fill="none" stroke="currentColor">
  <rect x="2" y="2" width="16" height="12" />
  <circle cx="30" cy="8" r="6" />
  <line x1="2" y1="20" x2="38" y2="20" />
  <polygon points="20,4 24,14 16,14" />
</svg>`,
  },
  {
    id: 'unsupported',
    label: '非対応要素入り',
    description: 'diagnostics 確認用（defs / text / filter / fillのみ）',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 24">
  <defs>
    <linearGradient id="g1">
      <stop offset="0%" stop-color="#000" />
    </linearGradient>
  </defs>
  <rect x="2" y="2" width="14" height="12" fill="none" stroke="black" filter="url(#f1)" />
  <circle cx="24" cy="8" r="5" fill="black" />
  <path d="M 2 19 L 30 19" fill="none" stroke="black" />
  <text x="6" y="10">SVG</text>
</svg>`,
  },
];
