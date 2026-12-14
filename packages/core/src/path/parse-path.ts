import type { DiagnosticCollector } from '../diagnostics.js';
import { appendArcAsCubics } from '../geometry/arc.js';
import type { Cmd } from './types.js';

const MAX_COORD = 1e7;

function isSep(c: number): boolean {
  return c === 32 || c === 9 || c === 10 || c === 13 || c === 44;
}

function isDigit(c: number): boolean {
  return c >= 48 && c <= 57;
}

function isCommandChar(c: number): boolean {
  switch (c) {
    case 77: // M
    case 109: // m
    case 76: // L
    case 108: // l
    case 72: // H
    case 104: // h
    case 86: // V
    case 118: // v
    case 67: // C
    case 99: // c
    case 83: // S
    case 115: // s
    case 81: // Q
    case 113: // q
    case 84: // T
    case 116: // t
    case 65: // A
    case 97: // a
    case 90: // Z
    case 122: // z
      return true;
    default:
      return false;
  }
}

interface Cursor {
  i: number;
}

function skipSep(s: string, p: Cursor): void {
  const len = s.length;
  while (p.i < len && isSep(s.charCodeAt(p.i))) {
    p.i++;
  }
}

function readNum(s: string, p: Cursor): number | null {
  skipSep(s, p);
  const len = s.length;
  if (p.i >= len) return null;

  const start = p.i;
  let c = s.charCodeAt(p.i);
  if (c === 43 /* '+' */ || c === 45 /* '-' */) {
    p.i++;
  }

  let hasDigits = false;
  let hasDot = false;

  while (p.i < len) {
    c = s.charCodeAt(p.i);
    if (isDigit(c)) {
      hasDigits = true;
      p.i++;
    } else if (c === 46 /* '.' */ && !hasDot) {
      hasDot = true;
      p.i++;
    } else {
      break;
    }
  }

  if (!hasDigits) {
    return null;
  }

  // Optional exponent
  if (p.i < len) {
    const ec = s.charCodeAt(p.i);
    if (ec === 101 /* 'e' */ || ec === 69 /* 'E' */) {
      const expStart = p.i;
      p.i++;
      if (p.i < len) {
        const sign = s.charCodeAt(p.i);
        if (sign === 43 || sign === 45) {
          p.i++;
        }
      }
      let expDigits = false;
      while (p.i < len && isDigit(s.charCodeAt(p.i))) {
        expDigits = true;
        p.i++;
      }
      if (!expDigits) {
        // Backtrack exponent if malformed (no digits after e)
        p.i = expStart;
      }
    }
  }

  const val = Number(s.slice(start, p.i));
  if (!Number.isFinite(val) || Math.abs(val) > MAX_COORD) {
    return null;
  }
  return val;
}

function readFlag(s: string, p: Cursor): 0 | 1 | null {
  skipSep(s, p);
  if (p.i >= s.length) return null;
  const c = s.charCodeAt(p.i);
  if (c === 48 /* '0' */) {
    p.i++;
    return 0;
  }
  if (c === 49 /* '1' */) {
    p.i++;
    return 1;
  }
  return null;
}

export function parsePathData(
  d: string,
  diag: DiagnosticCollector,
  maxCommands = 10_000,
): Cmd[] {
  const cmds: Cmd[] = [];
  const p: Cursor = { i: 0 };
  const len = d.length;

  let curX = 0;
  let curY = 0;
  let subX = 0;
  let subY = 0;
  let prevCmd = '';
  let prevCtrlX = 0;
  let prevCtrlY = 0;
  let activeCmd = '';
  let warnedInvalid = false;

  const warnInvalid = (): void => {
    if (!warnedInvalid) {
      warnedInvalid = true;
      diag.add(
        'INVALID_DATA',
        'warning',
        'fallback',
        'd',
        'Invalid SVG path data; stopped at malformed segment.',
      );
    }
  };

  while (p.i < len) {
    skipSep(d, p);
    if (p.i >= len) break;

    const c = d.charCodeAt(p.i);
    if (isCommandChar(c)) {
      activeCmd = d[p.i];
      p.i++;
    } else if (activeCmd === '') {
      warnInvalid();
      break;
    } else if (activeCmd === 'M') {
      activeCmd = 'L';
    } else if (activeCmd === 'm') {
      activeCmd = 'l';
    }

    if (cmds.length >= maxCommands) {
      break;
    }

    if (activeCmd === 'Z' || activeCmd === 'z') {
      cmds.push({ t: 'Z' });
      curX = subX;
      curY = subY;
      prevCmd = activeCmd;
      activeCmd = '';
      continue;
    }

    if (activeCmd === 'M' || activeCmd === 'm') {
      const x = readNum(d, p);
      const y = readNum(d, p);
      if (x === null || y === null) {
        warnInvalid();
        break;
      }
      const nx = activeCmd === 'm' ? curX + x : x;
      const ny = activeCmd === 'm' ? curY + y : y;
      cmds.push({ t: 'M', x: nx, y: ny });
      curX = nx;
      curY = ny;
      subX = nx;
      subY = ny;
      prevCmd = activeCmd;
      // Subsequent coordinate pairs default to implicit L/l
      activeCmd = activeCmd === 'm' ? 'l' : 'L';
      continue;
    }

    if (activeCmd === 'L' || activeCmd === 'l') {
      const x = readNum(d, p);
      const y = readNum(d, p);
      if (x === null || y === null) {
        warnInvalid();
        break;
      }
      const nx = activeCmd === 'l' ? curX + x : x;
      const ny = activeCmd === 'l' ? curY + y : y;
      cmds.push({ t: 'L', x: nx, y: ny });
      curX = nx;
      curY = ny;
      prevCmd = activeCmd;
      continue;
    }

    if (activeCmd === 'H' || activeCmd === 'h') {
      const x = readNum(d, p);
      if (x === null) {
        warnInvalid();
        break;
      }
      const nx = activeCmd === 'h' ? curX + x : x;
      cmds.push({ t: 'L', x: nx, y: curY });
      curX = nx;
      prevCmd = activeCmd;
      continue;
    }

    if (activeCmd === 'V' || activeCmd === 'v') {
      const y = readNum(d, p);
      if (y === null) {
        warnInvalid();
        break;
      }
      const ny = activeCmd === 'v' ? curY + y : y;
      cmds.push({ t: 'L', x: curX, y: ny });
      curY = ny;
      prevCmd = activeCmd;
      continue;
    }

    if (activeCmd === 'C' || activeCmd === 'c') {
      const x1 = readNum(d, p);
      const y1 = readNum(d, p);
      const x2 = readNum(d, p);
      const y2 = readNum(d, p);
      const x = readNum(d, p);
      const y = readNum(d, p);
      if (x1 === null || y1 === null || x2 === null || y2 === null || x === null || y === null) {
        warnInvalid();
        break;
      }
      const rel = activeCmd === 'c';
      const ax1 = rel ? curX + x1 : x1;
      const ay1 = rel ? curY + y1 : y1;
      const ax2 = rel ? curX + x2 : x2;
      const ay2 = rel ? curY + y2 : y2;
      const ax = rel ? curX + x : x;
      const ay = rel ? curY + y : y;
      cmds.push({ t: 'C', x1: ax1, y1: ay1, x2: ax2, y2: ay2, x: ax, y: ay });
      prevCtrlX = ax2;
      prevCtrlY = ay2;
      curX = ax;
      curY = ay;
      prevCmd = activeCmd;
      continue;
    }

    if (activeCmd === 'S' || activeCmd === 's') {
      const x2 = readNum(d, p);
      const y2 = readNum(d, p);
      const x = readNum(d, p);
      const y = readNum(d, p);
      if (x2 === null || y2 === null || x === null || y === null) {
        warnInvalid();
        break;
      }
      const rel = activeCmd === 's';
      const isPrevCubic = prevCmd === 'C' || prevCmd === 'c' || prevCmd === 'S' || prevCmd === 's';
      const ax1 = isPrevCubic ? 2 * curX - prevCtrlX : curX;
      const ay1 = isPrevCubic ? 2 * curY - prevCtrlY : curY;
      const ax2 = rel ? curX + x2 : x2;
      const ay2 = rel ? curY + y2 : y2;
      const ax = rel ? curX + x : x;
      const ay = rel ? curY + y : y;
      cmds.push({ t: 'C', x1: ax1, y1: ay1, x2: ax2, y2: ay2, x: ax, y: ay });
      prevCtrlX = ax2;
      prevCtrlY = ay2;
      curX = ax;
      curY = ay;
      prevCmd = activeCmd;
      continue;
    }

    if (activeCmd === 'Q' || activeCmd === 'q') {
      const qx = readNum(d, p);
      const qy = readNum(d, p);
      const x = readNum(d, p);
      const y = readNum(d, p);
      if (qx === null || qy === null || x === null || y === null) {
        warnInvalid();
        break;
      }
      const rel = activeCmd === 'q';
      const aqx = rel ? curX + qx : qx;
      const aqy = rel ? curY + qy : qy;
      const ax = rel ? curX + x : x;
      const ay = rel ? curY + y : y;
      // Exact quadratic -> cubic elevation
      const c1x = curX + (2 / 3) * (aqx - curX);
      const c1y = curY + (2 / 3) * (aqy - curY);
      const c2x = ax + (2 / 3) * (aqx - ax);
      const c2y = ay + (2 / 3) * (aqy - ay);
      cmds.push({ t: 'C', x1: c1x, y1: c1y, x2: c2x, y2: c2y, x: ax, y: ay });
      prevCtrlX = aqx;
      prevCtrlY = aqy;
      curX = ax;
      curY = ay;
      prevCmd = activeCmd;
      continue;
    }

    if (activeCmd === 'T' || activeCmd === 't') {
      const x = readNum(d, p);
      const y = readNum(d, p);
      if (x === null || y === null) {
        warnInvalid();
        break;
      }
      const rel = activeCmd === 't';
      const isPrevQuad = prevCmd === 'Q' || prevCmd === 'q' || prevCmd === 'T' || prevCmd === 't';
      const aqx = isPrevQuad ? 2 * curX - prevCtrlX : curX;
      const aqy = isPrevQuad ? 2 * curY - prevCtrlY : curY;
      const ax = rel ? curX + x : x;
      const ay = rel ? curY + y : y;
      const c1x = curX + (2 / 3) * (aqx - curX);
      const c1y = curY + (2 / 3) * (aqy - curY);
      const c2x = ax + (2 / 3) * (aqx - ax);
      const c2y = ay + (2 / 3) * (aqy - ay);
      cmds.push({ t: 'C', x1: c1x, y1: c1y, x2: c2x, y2: c2y, x: ax, y: ay });
      prevCtrlX = aqx;
      prevCtrlY = aqy;
      curX = ax;
      curY = ay;
      prevCmd = activeCmd;
      continue;
    }

    if (activeCmd === 'A' || activeCmd === 'a') {
      const rx = readNum(d, p);
      const ry = readNum(d, p);
      const rot = readNum(d, p);
      const largeArc = readFlag(d, p);
      const sweep = readFlag(d, p);
      const x = readNum(d, p);
      const y = readNum(d, p);
      if (
        rx === null ||
        ry === null ||
        rot === null ||
        largeArc === null ||
        sweep === null ||
        x === null ||
        y === null
      ) {
        warnInvalid();
        break;
      }
      const rel = activeCmd === 'a';
      const ax = rel ? curX + x : x;
      const ay = rel ? curY + y : y;
      appendArcAsCubics(cmds, curX, curY, rx, ry, rot, largeArc, sweep, ax, ay);
      curX = ax;
      curY = ay;
      prevCmd = activeCmd;
      continue;
    }

    warnInvalid();
    break;
  }

  return cmds;
}
