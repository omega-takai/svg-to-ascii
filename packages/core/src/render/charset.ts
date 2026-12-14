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

const BOX_ORTHO =
  ' ' +      // 0: none
  '\u2575' + // 1: N (╵)
  '\u2576' + // 2: E (╶)
  '\u2514' + // 3: N|E (└)
  '\u2577' + // 4: S (╷)
  '\u2502' + // 5: N|S (│)
  '\u250C' + // 6: E|S (┌)
  '\u251C' + // 7: N|E|S (├)
  '\u2574' + // 8: W (╴)
  '\u2518' + // 9: N|W (┘)
  '\u2500' + // 10: E|W (─)
  '\u2534' + // 11: N|E|W (┴)
  '\u2510' + // 12: S|W (┐)
  '\u2524' + // 13: N|S|W (┤)
  '\u252C' + // 14: E|S|W (┬)
  '\u253C';  // 15: N|E|S|W (┼)

const ROUNDED_ORTHO =
  ' ' +      // 0: none
  '\u2575' + // 1: N (╵)
  '\u2576' + // 2: E (╶)
  '\u2570' + // 3: N|E (╰)
  '\u2577' + // 4: S (╷)
  '\u2502' + // 5: N|S (│)
  '\u256D' + // 6: E|S (╭)
  '\u251C' + // 7: N|E|S (├)
  '\u2574' + // 8: W (╴)
  '\u256F' + // 9: N|W (╯)
  '\u2500' + // 10: E|W (─)
  '\u2534' + // 11: N|E|W (┴)
  '\u256E' + // 12: S|W (╮)
  '\u2524' + // 13: N|S|W (┤)
  '\u252C' + // 14: E|S|W (┬)
  '\u253C';  // 15: N|E|S|W (┼)

const BOX_HEAVY_ORTHO =
  ' ' +      // 0: none
  '\u2579' + // 1: N (╹)
  '\u257A' + // 2: E (╺)
  '\u2517' + // 3: N|E (┗)
  '\u257B' + // 4: S (╻)
  '\u2503' + // 5: N|S (┃)
  '\u250F' + // 6: E|S (┏)
  '\u2523' + // 7: N|E|S (┣)
  '\u2578' + // 8: W (╸)
  '\u251B' + // 9: N|W (┛)
  '\u2501' + // 10: E|W (━)
  '\u253B' + // 11: N|E|W (┻)
  '\u2513' + // 12: S|W (┓)
  '\u252B' + // 13: N|S|W (┫)
  '\u2533' + // 14: E|S|W (┳)
  '\u254B';  // 15: N|E|S|W (╋)

const BOX_DOUBLE_ORTHO =
  ' ' +      // 0: none
  '\u2551' + // 1: N (║)
  '\u2550' + // 2: E (═)
  '\u255A' + // 3: N|E (╚)
  '\u2551' + // 4: S (║)
  '\u2551' + // 5: N|S (║)
  '\u2554' + // 6: E|S (╔)
  '\u2560' + // 7: N|E|S (╠)
  '\u2550' + // 8: W (═)
  '\u255D' + // 9: N|W (╝)
  '\u2550' + // 10: E|W (═)
  '\u2569' + // 11: N|E|W (╩)
  '\u2557' + // 12: S|W (╗)
  '\u2563' + // 13: N|S|W (╣)
  '\u2566' + // 14: E|S|W (╦)
  '\u256C';  // 15: N|E|S|W (╬)

const TABLES: Record<CharsetPreset, CharsetTable> = {
  ascii: {
    ortho: ASCII_ORTHO,
    slash: '/',
    back: '\\',
    cross: 'X',
    hLine: '-',
    vLine: '|',
    dot: '.',
  },
  'ascii-rich': {
    ortho: ASCII_ORTHO,
    slash: '/',
    back: '\\',
    cross: 'X',
    hLine: '-',
    vLine: '|',
    dot: '.',
  },
  box: {
    ortho: BOX_ORTHO,
    slash: '\u2571', // ╱
    back: '\u2572',  // ╲
    cross: '\u2573', // ╳
    hLine: '\u2500', // ─
    vLine: '\u2502', // │
    dot: '\u00B7',   // ·
  },
  rounded: {
    ortho: ROUNDED_ORTHO,
    slash: '\u2571',
    back: '\u2572',
    cross: '\u2573',
    hLine: '\u2500',
    vLine: '\u2502',
    dot: '\u00B7',
  },
  'box-heavy': {
    ortho: BOX_HEAVY_ORTHO,
    slash: '\u2571',
    back: '\u2572',
    cross: '\u2573',
    hLine: '\u2501', // ━
    vLine: '\u2503', // ┃
    dot: '\u2022',   // •
  },
  'box-double': {
    ortho: BOX_DOUBLE_ORTHO,
    slash: '\u2571',
    back: '\u2572',
    cross: '\u2573',
    hLine: '\u2550', // ═
    vLine: '\u2551', // ║
    dot: '\u00B7',
  },
};

export function getCharsetTable(preset: CharsetPreset): CharsetTable {
  return TABLES[preset];
}
