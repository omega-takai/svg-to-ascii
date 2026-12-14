import type { CharsetPreset } from '../types.js';

export interface CharsetTable {
  readonly ortho: string;
  readonly slash: string;
  readonly back: string;
  readonly cross: string;
  readonly hLine: string;
  readonly vLine: string;
  readonly dot: string;
}

// index = (W << 3) | (S << 2) | (E << 1) | N
// 0:' ', 1:N, 2:E, 3:N|E, 4:S, 5:N|S, 6:E|S, 7:N|E|S,
// 8:W, 9:N|W, 10:E|W, 11:N|E|W, 12:S|W, 13:N|S|W, 14:E|S|W, 15:N|E|S|W
const ASCII_ORTHO =
  ' ' + // 0: none
  '|' + // 1: N
  '-' + // 2: E
  '+' + // 3: N|E
  '|' + // 4: S
  '|' + // 5: N|S
  '+' + // 6: E|S
  '+' + // 7: N|E|S
  '-' + // 8: W
  '+' + // 9: N|W
  '-' + // 10: E|W
  '+' + // 11: N|E|W
  '+' + // 12: S|W
  '+' + // 13: N|S|W
  '+' + // 14: E|S|W
  '+';  // 15: N|E|S|W
const BOX_ORTHO = ' │─└││┌├─┘─┴┐┤┬┼';
const ROUNDED_ORTHO = ' │─╰││╭├─╯─┴╮┤┬┼';
const BOX_HEAVY_ORTHO = ' ┃━┗┃┃┏┣━┛━┻┓┫┳╋';
const BOX_DOUBLE_ORTHO = ' ║═╚║║╔╠═╝═╩╗╣╦╬';

const TABLES: Record<CharsetPreset, CharsetTable> = {
  ascii: {
    ortho: ASCII_ORTHO,
    slash: '/',
    back: '\\',
    cross: 'x',
    hLine: '-',
    vLine: '|',
    dot: '.',
  },
  box: {
    ortho: BOX_ORTHO,
    slash: '╱',
    back: '╲',
    cross: '╳',
    hLine: '─',
    vLine: '│',
    dot: '·',
  },
  rounded: {
    ortho: ROUNDED_ORTHO,
    slash: '╱',
    back: '╲',
    cross: '╳',
    hLine: '─',
    vLine: '│',
    dot: '·',
  },
  'box-heavy': {
    ortho: BOX_HEAVY_ORTHO,
    slash: '╱',
    back: '╲',
    cross: '╳',
    hLine: '━',
    vLine: '┃',
    dot: '·',
  },
  'box-double': {
    ortho: BOX_DOUBLE_ORTHO,
    slash: '╱',
    back: '╲',
    cross: '╳',
    hLine: '═',
    vLine: '║',
    dot: '·',
  },
};

export function getCharsetTable(preset: CharsetPreset): CharsetTable {
  return TABLES[preset];
}
