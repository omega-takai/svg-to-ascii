import type { DiagnosticCollector } from '../diagnostics.js';
import type { Cmd } from '../path/types.js';
import type { Matrix } from './matrix.js';

export interface ViewBox {
  vx: number;
  vy: number;
  vw: number;
  vh: number;
}

export interface PreserveAspectRatio {
  alignX: 0 | 0.5 | 1;
  alignY: 0 | 0.5 | 1;
  mode: 'meet' | 'slice' | 'none';
}

export interface ViewportResult {
  width: number;
  height: number;
  matrix: Matrix;
}

function isSep(c: number): boolean {
  return c === 32 || c === 9 || c === 10 || c === 13 || c === 44;
}

function isWs(c: number): boolean {
  return c === 32 || c === 9 || c === 10 || c === 13;
}

function splitTokens(s: string, allowComma: boolean): string[] {
  const out: string[] = [];
  const len = s.length;
  let i = 0;
  while (i < len) {
    while (i < len && (allowComma ? isSep(s.charCodeAt(i)) : isWs(s.charCodeAt(i)))) {
      i++;
    }
    if (i >= len) break;
    const start = i;
    while (i < len && !(allowComma ? isSep(s.charCodeAt(i)) : isWs(s.charCodeAt(i)))) {
      i++;
    }
    out.push(s.slice(start, i));
  }
  return out;
}

function parsePositivePx(val: string | undefined): number | null {
  if (val === undefined) return null;
  const trimmed = val.trim();
  if (trimmed.length === 0) return null;
  const numStr = trimmed.endsWith('px') ? trimmed.slice(0, -2).trim() : trimmed;
  const n = Number(numStr);
  if (!Number.isFinite(n) || n <= 0 || n > 1e7) return null;
  return n;
}

export function parseViewBox(
  str: string | undefined,
  diag: DiagnosticCollector,
): ViewBox | null {
  if (str === undefined) return null;
  const tokens = splitTokens(str, true);
  if (tokens.length !== 4) {
    diag.add('INVALID_DATA', 'warning', 'fallback', 'viewBox', 'Invalid viewBox attribute.');
    return null;
  }
  const vx = Number(tokens[0]);
  const vy = Number(tokens[1]);
  const vw = Number(tokens[2]);
  const vh = Number(tokens[3]);
  if (
    !Number.isFinite(vx) ||
    !Number.isFinite(vy) ||
    !Number.isFinite(vw) ||
    !Number.isFinite(vh) ||
    vw <= 0 ||
    vh <= 0
  ) {
    diag.add('INVALID_DATA', 'warning', 'fallback', 'viewBox', 'Invalid viewBox dimensions.');
    return null;
  }
  return { vx, vy, vw, vh };
}

export function parsePreserveAspectRatio(
  str: string | undefined,
  diag: DiagnosticCollector,
): PreserveAspectRatio {
  const def: PreserveAspectRatio = { alignX: 0.5, alignY: 0.5, mode: 'meet' };
  if (str === undefined) return def;

  const tokens = splitTokens(str, false);
  let idx = 0;
  if (tokens[idx] === 'defer') {
    idx++;
  }
  const alignTok = tokens[idx];
  if (alignTok === undefined) {
    diag.add(
      'INVALID_DATA',
      'warning',
      'fallback',
      'preserveAspectRatio',
      'Invalid preserveAspectRatio attribute.',
    );
    return def;
  }

  if (alignTok === 'none') {
    if (idx + 1 < tokens.length) {
      diag.add(
        'INVALID_DATA',
        'warning',
        'fallback',
        'preserveAspectRatio',
        'Unexpected token after preserveAspectRatio="none".',
      );
      return def;
    }
    return { alignX: 0.5, alignY: 0.5, mode: 'none' };
  }

  if (alignTok.length !== 9 || !alignTok.startsWith('x') || alignTok[4] !== 'Y') {
    diag.add(
      'INVALID_DATA',
      'warning',
      'fallback',
      'preserveAspectRatio',
      'Invalid preserveAspectRatio alignment.',
    );
    return def;
  }

  const xPart = alignTok.slice(1, 4);
  const yPart = alignTok.slice(5, 8);
  const alignX = xPart === 'Min' ? 0 : xPart === 'Mid' ? 0.5 : xPart === 'Max' ? 1 : null;
  const alignY = yPart === 'Min' ? 0 : yPart === 'Mid' ? 0.5 : yPart === 'Max' ? 1 : null;
  if (alignX === null || alignY === null) {
    diag.add(
      'INVALID_DATA',
      'warning',
      'fallback',
      'preserveAspectRatio',
      'Invalid preserveAspectRatio alignment.',
    );
    return def;
  }

  let mode: 'meet' | 'slice' = 'meet';
  const modeTok = tokens[idx + 1];
  if (modeTok !== undefined) {
    if (modeTok === 'meet' || modeTok === 'slice') {
      mode = modeTok;
    } else {
      diag.add(
        'INVALID_DATA',
        'warning',
        'fallback',
        'preserveAspectRatio',
        'Invalid preserveAspectRatio meet/slice mode.',
      );
      return def;
    }
  }
  if (idx + 2 < tokens.length) {
    diag.add(
      'INVALID_DATA',
      'warning',
      'fallback',
      'preserveAspectRatio',
      'Extra tokens in preserveAspectRatio.',
    );
    return def;
  }

  return { alignX, alignY, mode };
}

function computeShapesBbox(shapes: readonly { cmds: readonly Cmd[] }[]): ViewBox {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const update = (x: number, y: number): void => {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };

  for (let i = 0; i < shapes.length; i++) {
    const cmds = shapes[i].cmds;
    for (let j = 0; j < cmds.length; j++) {
      const cmd = cmds[j];
      if (cmd.t === 'M' || cmd.t === 'L') {
        update(cmd.x, cmd.y);
      } else if (cmd.t === 'C') {
        update(cmd.x1, cmd.y1);
        update(cmd.x2, cmd.y2);
        update(cmd.x, cmd.y);
      }
    }
  }

  if (!Number.isFinite(minX)) {
    return { vx: 0, vy: 0, vw: 1, vh: 1 };
  }

  let vw = maxX - minX;
  let vh = maxY - minY;
  if (vw <= 1e-6) vw = 1;
  if (vh <= 1e-6) vh = 1;
  return { vx: minX, vy: minY, vw, vh };
}

export function resolveViewport(
  svgAttrs: Record<string, string>,
  shapes: readonly { cmds: readonly Cmd[] }[],
  optWidth: number | undefined,
  optHeight: number | undefined,
  aspectRatio: number,
  diag: DiagnosticCollector,
): ViewportResult {
  let vb = parseViewBox(svgAttrs.viewBox, diag);
  if (vb === null) {
    const attrW = parsePositivePx(svgAttrs.width);
    const attrH = parsePositivePx(svgAttrs.height);
    if (attrW !== null && attrH !== null) {
      vb = { vx: 0, vy: 0, vw: attrW, vh: attrH };
    } else {
      vb = computeShapesBbox(shapes);
    }
  }

  const par = parsePreserveAspectRatio(svgAttrs.preserveAspectRatio, diag);

  let W: number;
  let H: number;
  if (optWidth !== undefined && optHeight !== undefined) {
    W = optWidth;
    H = optHeight;
  } else if (optWidth !== undefined) {
    W = optWidth;
    H = Math.max(2, Math.min(1000, Math.round((W - 1) * (vb.vh / vb.vw) * aspectRatio) + 1));
  } else if (optHeight !== undefined) {
    H = optHeight;
    W = Math.max(2, Math.min(1000, Math.round(((H - 1) / aspectRatio) * (vb.vw / vb.vh)) + 1));
  } else {
    W = 40;
    H = Math.max(2, Math.min(1000, Math.round((W - 1) * (vb.vh / vb.vw) * aspectRatio) + 1));
  }

  const Wp = W - 1;
  const Hp = (H - 1) / aspectRatio;
  const sx = Wp / vb.vw;
  const sy = Hp / vb.vh;

  let sX: number;
  let sY: number;
  if (par.mode === 'meet') {
    const s = Math.min(sx, sy);
    sX = s;
    sY = s;
  } else if (par.mode === 'slice') {
    const s = Math.max(sx, sy);
    sX = s;
    sY = s;
  } else {
    sX = sx;
    sY = sy;
  }

  const ox = (Wp - vb.vw * sX) * par.alignX;
  const oy = (Hp - vb.vh * sY) * par.alignY;

  const matrix: Matrix = [
    sX,
    0,
    0,
    sY * aspectRatio,
    -vb.vx * sX + ox + 0.5,
    (-vb.vy * sY + oy) * aspectRatio + 0.5,
  ];

  return { width: W, height: H, matrix };
}
