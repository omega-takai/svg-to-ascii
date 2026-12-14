export interface SvgSample {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly svg: string;
}

export const SVG_SAMPLES: readonly SvgSample[] = [
  {
    id: 'basic',
    label: '基本図形',
    description: 'rect / circle / line / polygon の組み合わせ',
    svg: `<svg viewBox="0 0 40 24" xmlns="http://www.w3.org/2000/svg">
  <rect x="2" y="2" width="16" height="12" fill="none" stroke="black" />
  <circle cx="30" cy="8" r="6" fill="none" stroke="black" />
  <line x1="2" y1="20" x2="38" y2="20" stroke="black" />
  <polygon points="20,4 24,14 16,14" fill="none" stroke="black" />
</svg>`,
  },
  {
    id: 'lucide-house',
    label: 'Lucide: house',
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
    id: 'curves',
    label: '曲線と弧',
    description: 'ベジェ曲線と楕円弧を含むパス',
    svg: `<svg viewBox="0 0 32 24" xmlns="http://www.w3.org/2000/svg">
  <path d="M 3 18 C 8 2, 16 2, 21 18" fill="none" stroke="black" />
  <path d="M 16 14 A 8 6 0 1 1 29 14" fill="none" stroke="black" />
  <path d="M 4 21 Q 16 15 28 21" fill="none" stroke="black" />
</svg>`,
  },
  {
    id: 'unsupported',
    label: '非対応要素入り',
    description: 'diagnostics 確認用（defs / text / filter / fillのみ）',
    svg: `<svg viewBox="0 0 32 24" xmlns="http://www.w3.org/2000/svg">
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
