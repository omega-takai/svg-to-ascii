import type { DiagnosticCollector } from '../diagnostics.js';

export type Matrix = [number, number, number, number, number, number];

export const IDENTITY_MATRIX: Matrix = [1, 0, 0, 1, 0, 0];

const MAX_COORD = 1e7;

export function multiplyMatrix(m1: Matrix, m2: Matrix): Matrix {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

export function applyMatrix(m: Matrix, x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

function isWsOrComma(c: number): boolean {
  return c === 32 || c === 9 || c === 10 || c === 13 || c === 44;
}

function isWs(c: number): boolean {
  return c === 32 || c === 9 || c === 10 || c === 13;
}

function parseNumberList(inside: string): number[] | null {
  const nums: number[] = [];
  const len = inside.length;
  let i = 0;

  while (i < len) {
    while (i < len && isWsOrComma(inside.charCodeAt(i))) {
      i++;
    }
    if (i >= len) break;

    const start = i;
    while (i < len && !isWsOrComma(inside.charCodeAt(i))) {
      i++;
    }
    const token = inside.slice(start, i);
    const val = Number(token);
    if (!Number.isFinite(val) || Math.abs(val) > MAX_COORD) {
      return null;
    }
    nums.push(val);
  }

  return nums;
}

export function parseTransform(str: string, diag: DiagnosticCollector): Matrix {
  const len = str.length;
  let pos = 0;
  let current: Matrix = IDENTITY_MATRIX;

  const fail = (): Matrix => {
    diag.add(
      'INVALID_DATA',
      'warning',
      'fallback',
      'transform',
      'Invalid transform attribute; ignored.',
    );
    return IDENTITY_MATRIX;
  };

  while (pos < len) {
    while (pos < len && isWsOrComma(str.charCodeAt(pos))) {
      pos++;
    }
    if (pos >= len) break;

    const nameStart = pos;
    while (pos < len) {
      const c = str.charCodeAt(pos);
      if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122)) {
        pos++;
      } else {
        break;
      }
    }
    if (pos === nameStart) {
      return fail();
    }
    const fn = str.slice(nameStart, pos);

    while (pos < len && isWs(str.charCodeAt(pos))) {
      pos++;
    }
    if (pos >= len || str.charCodeAt(pos) !== 40 /* '(' */) {
      return fail();
    }
    pos++;

    const closeParen = str.indexOf(')', pos);
    if (closeParen === -1) {
      return fail();
    }
    const inside = str.slice(pos, closeParen);
    pos = closeParen + 1;

    const args = parseNumberList(inside);
    if (args === null) {
      return fail();
    }

    let local: Matrix;
    if (fn === 'matrix') {
      if (args.length !== 6) return fail();
      local = [args[0], args[1], args[2], args[3], args[4], args[5]];
    } else if (fn === 'translate') {
      if (args.length !== 1 && args.length !== 2) return fail();
      local = [1, 0, 0, 1, args[0], args[1] ?? 0];
    } else if (fn === 'scale') {
      if (args.length !== 1 && args.length !== 2) return fail();
      const sx = args[0];
      const sy = args[1] ?? sx;
      local = [sx, 0, 0, sy, 0, 0];
    } else if (fn === 'rotate') {
      if (args.length !== 1 && args.length !== 3) return fail();
      const rad = (args[0] * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      if (args.length === 1) {
        local = [cos, sin, -sin, cos, 0, 0];
      } else {
        const cx = args[1];
        const cy = args[2];
        // T(cx, cy) * R(rad) * T(-cx, -cy)
        local = [
          cos,
          sin,
          -sin,
          cos,
          cx - cos * cx + sin * cy,
          cy - sin * cx - cos * cy,
        ];
      }
    } else if (fn === 'skewX') {
      if (args.length !== 1) return fail();
      const t = Math.tan((args[0] * Math.PI) / 180);
      if (!Number.isFinite(t) || Math.abs(t) > MAX_COORD) return fail();
      local = [1, 0, t, 1, 0, 0];
    } else if (fn === 'skewY') {
      if (args.length !== 1) return fail();
      const t = Math.tan((args[0] * Math.PI) / 180);
      if (!Number.isFinite(t) || Math.abs(t) > MAX_COORD) return fail();
      local = [1, t, 0, 1, 0, 0];
    } else {
      return fail();
    }

    current = multiplyMatrix(current, local);
  }

  return current;
}
