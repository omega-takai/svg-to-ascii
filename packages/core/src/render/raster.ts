import type { CharsetTable } from './charset.js';

export const ORTHO_N = 1;
export const ORTHO_E = 2;
export const ORTHO_S = 4;
export const ORTHO_W = 8;

export const DIAG_SLASH = 1;
export const DIAG_BACK = 2;

const MIN_WEIGHT = 0.25;
const DEG_22_5 = Math.PI / 8;
const DEG_67_5 = (3 * Math.PI) / 8;

export class RasterGrid {
  readonly width: number;
  readonly height: number;
  readonly ortho: Uint8Array;
  readonly diag: Uint8Array;
  readonly wH: Float32Array;
  readonly wV: Float32Array;
  readonly wD: Float32Array;
  readonly dot: Uint8Array;
  readonly ySum: Float32Array;
  readonly wTotal: Float32Array;
  readonly slopeSum: Float32Array;
  readonly srcIdx: Int32Array;
  readonly srcW: Float32Array;
  private prevKind: 'h' | 'v' | 'd' | '' = '';
  private prevCx = -1;
  private prevCy = -1;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    const len = width * height;
    this.ortho = new Uint8Array(len);
    this.diag = new Uint8Array(len);
    this.wH = new Float32Array(len);
    this.wV = new Float32Array(len);
    this.wD = new Float32Array(len);
    this.dot = new Uint8Array(len);
    this.ySum = new Float32Array(len);
    this.wTotal = new Float32Array(len);
    this.slopeSum = new Float32Array(len);
    this.srcIdx = new Int32Array(len).fill(-1);
    this.srcW = new Float32Array(len);
  }

  resetSubpath(): void {
    this.prevKind = '';
    this.prevCx = -1;
    this.prevCy = -1;
  }

  private addSourceWeight(cellIdx: number, shapeIndex: number, weight: number): void {
    if (weight > this.srcW[cellIdx]) {
      this.srcW[cellIdx] = weight;
      this.srcIdx[cellIdx] = shapeIndex;
    }
  }

  markDot(gx: number, gy: number, shapeIndex: number): void {
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) return;
    const idx = iy * this.width + ix;
    this.dot[idx] = 1;
    if (this.srcIdx[idx] === -1) {
      this.srcIdx[idx] = shapeIndex;
    }
  }

  rasterizeSegment(
    ax0: number,
    ay0: number,
    ax1: number,
    ay1: number,
    aspectRatio: number,
    shapeIndex: number,
  ): void {
    // Liang-Barsky clip against [-1, width+1] x [-1, height+1]
    const minX = -1;
    const maxX = this.width + 1;
    const minY = -1;
    const maxY = this.height + 1;
    const dxFull = ax1 - ax0;
    const dyFull = ay1 - ay0;

    let t0 = 0;
    let t1 = 1;

    const clip = (p: number, q: number): boolean => {
      if (p === 0) return q >= 0;
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
      return true;
    };

    if (
      !clip(-dxFull, ax0 - minX) ||
      !clip(dxFull, maxX - ax0) ||
      !clip(-dyFull, ay0 - minY) ||
      !clip(dyFull, maxY - ay0)
    ) {
      return;
    }

    const x0 = t0 === 0 ? ax0 : ax0 + t0 * dxFull;
    const y0 = t0 === 0 ? ay0 : ay0 + t0 * dyFull;
    const x1 = t1 === 1 ? ax1 : ax0 + t1 * dxFull;
    const y1 = t1 === 1 ? ay1 : ay0 + t1 * dyFull;

    const dx = x1 - x0;
    const dy = y1 - y0;
    if (dx === 0 && dy === 0) return;

    const physDy = dy / aspectRatio;
    const physLen = Math.hypot(dx, physDy);
    if (physLen < 1e-9) return;

    const signedSlopeDeg =
      dx === 0 ? 90 : (Math.atan2(dx >= 0 ? -physDy : physDy, Math.abs(dx)) * 180) / Math.PI;

    const angle = Math.atan2(Math.abs(physDy), Math.abs(dx));
    let kind: 'h' | 'v' | 'd';
    let diagBit = 0;
    if (angle < DEG_22_5) {
      kind = 'h';
    } else if (angle > DEG_67_5) {
      kind = 'v';
    } else {
      kind = 'd';
      diagBit = dx * dy > 0 ? DIAG_BACK : DIAG_SLASH;
    }

    const deposit = (cx: number, cy: number, w: number, localY: number): void => {
      if (w <= 0 || cx < 0 || cx >= this.width || cy < 0 || cy >= this.height) {
        return;
      }
      const idx = cy * this.width + cx;
      if (kind === 'h') {
        this.wH[idx] += w;
      } else if (kind === 'v') {
        this.wV[idx] += w;
      } else {
        this.wD[idx] += w;
        this.diag[idx] |= diagBit;
      }
      this.ySum[idx] += localY * w;
      this.wTotal[idx] += w;
      this.slopeSum[idx] += signedSlopeDeg * w;
      this.addSourceWeight(idx, shapeIndex, w);
    };

    const linkHoriz = (cx1: number, cx2: number, cy: number): void => {
      if (cy < 0 || cy >= this.height) return;
      const right = cx2 > cx1;
      if (cx1 >= 0 && cx1 < this.width) {
        this.ortho[cy * this.width + cx1] |= right ? ORTHO_E : ORTHO_W;
      }
      if (cx2 >= 0 && cx2 < this.width) {
        this.ortho[cy * this.width + cx2] |= right ? ORTHO_W : ORTHO_E;
      }
    };

    const linkVert = (cx: number, cy1: number, cy2: number): void => {
      if (cx < 0 || cx >= this.width) return;
      const down = cy2 > cy1;
      if (cy1 >= 0 && cy1 < this.height) {
        this.ortho[cy1 * this.width + cx] |= down ? ORTHO_S : ORTHO_N;
      }
      if (cy2 >= 0 && cy2 < this.height) {
        this.ortho[cy2 * this.width + cx] |= down ? ORTHO_N : ORTHO_S;
      }
    };

    // Pure axis-aligned segments: exact cell-count stepping preserves corner connectivity
    if (dy === 0 || dx === 0) {
      let ix = Math.floor(x0);
      let iy = Math.floor(y0);
      const endX = Math.floor(x1);
      const endY = Math.floor(y1);
      const stepX = endX > ix ? 1 : endX < ix ? -1 : 0;
      const stepY = endY > iy ? 1 : endY < iy ? -1 : 0;
      const tDeltaX = dx !== 0 ? Math.abs(1 / dx) : Infinity;
      const tDeltaY = dy !== 0 ? Math.abs(1 / dy) : Infinity;
      let tMaxX = stepX > 0 ? (ix + 1 - x0) / dx : stepX < 0 ? (ix - x0) / dx : Infinity;
      let tMaxY = stepY > 0 ? (iy + 1 - y0) / dy : stepY < 0 ? (iy - y0) / dy : Infinity;
      if (tMaxX < 0) tMaxX = 0;
      if (tMaxY < 0) tMaxY = 0;

      let t = 0;
      let steps = Math.abs(endX - ix) + Math.abs(endY - iy);
      while (steps > 0) {
        const axis: 'x' | 'y' = ix === endX ? 'y' : 'x';
        let tCross = axis === 'x' ? tMaxX : tMaxY;
        if (tCross < t) tCross = t;
        if (tCross > 1) tCross = 1;
        const dt = tCross - t;
        const tMid = (t + tCross) * 0.5;
        deposit(ix, iy, dt * physLen, Math.max(0, Math.min(1, y0 + tMid * dy - iy)));

        if (axis === 'x') {
          const nextIx = ix + stepX;
          linkHoriz(ix, nextIx, iy);
          ix = nextIx;
          tMaxX += tDeltaX;
        } else {
          const nextIy = iy + stepY;
          linkVert(ix, iy, nextIy);
          iy = nextIy;
          tMaxY += tDeltaY;
        }
        t = tCross;
        steps--;
      }
      const dtRem = 1 - t;
      const tMidRem = (t + 1) * 0.5;
      deposit(ix, iy, dtRem * physLen, Math.max(0, Math.min(1, y0 + tMidRem * dy - iy)));
      this.prevKind = kind;
      this.prevCx = ix;
      this.prevCy = iy;
      return;
    }

    // Diagonal / curved segments: half-integer center crossing along physical driving axis (|dx| >= |dy / r|)
    if (Math.abs(dx) >= Math.abs(physDy)) {
      const minXSeg = Math.min(x0, x1);
      const maxXSeg = Math.max(x0, x1);
      const kStart = Math.ceil(minXSeg - 0.5);
      const kEnd = Math.floor(maxXSeg - 0.5);

      if (kStart <= kEnd) {
        const stepW = Math.min(physLen, physLen / Math.abs(dx));
        const forward = dx > 0;
        let prevCx = this.prevKind === 'h' ? this.prevCx : -1;
        let prevCy = this.prevKind === 'h' ? this.prevCy : -1;
        for (let cx = forward ? kStart : kEnd; forward ? cx <= kEnd : cx >= kStart; cx += forward ? 1 : -1) {
          const t = (cx + 0.5 - x0) / dx;
          const y = y0 + t * dy;
          const cy = Math.floor(y);
          deposit(cx, cy, stepW, Math.max(0, Math.min(1, y - cy)));
          if (kind === 'h' && prevCx !== -1 && prevCy === cy && Math.abs(cx - prevCx) === 1) {
            linkHoriz(prevCx, cx, cy);
          }
          prevCx = cx;
          prevCy = cy;
        }
        this.prevKind = kind;
        this.prevCx = prevCx;
        this.prevCy = prevCy;
      } else {
        const mx = (x0 + x1) * 0.5;
        const my = (y0 + y1) * 0.5;
        const cx = Math.floor(mx);
        const cy = Math.floor(my);
        deposit(cx, cy, physLen, Math.max(0, Math.min(1, my - cy)));
        if (kind === 'h' && this.prevKind === 'h' && this.prevCy === cy && Math.abs(cx - this.prevCx) === 1) {
          linkHoriz(this.prevCx, cx, cy);
        }
        this.prevKind = kind;
        this.prevCx = cx;
        this.prevCy = cy;
      }
    } else {
      const minYSeg = Math.min(y0, y1);
      const maxYSeg = Math.max(y0, y1);
      const kStart = Math.ceil(minYSeg - 0.5);
      const kEnd = Math.floor(maxYSeg - 0.5);

      if (kStart <= kEnd) {
        const stepW = Math.min(physLen, physLen / Math.abs(dy));
        const forward = dy > 0;
        let prevCx = this.prevKind === 'v' ? this.prevCx : -1;
        let prevCy = this.prevKind === 'v' ? this.prevCy : -1;
        for (let cy = forward ? kStart : kEnd; forward ? cy <= kEnd : cy >= kStart; cy += forward ? 1 : -1) {
          const t = (cy + 0.5 - y0) / dy;
          const x = x0 + t * dx;
          const cx = Math.floor(x);
          deposit(cx, cy, stepW, 0.5);
          if (kind === 'v' && prevCy !== -1 && prevCx === cx && Math.abs(cy - prevCy) === 1) {
            linkVert(cx, prevCy, cy);
          }
          prevCx = cx;
          prevCy = cy;
        }
        this.prevKind = kind;
        this.prevCx = prevCx;
        this.prevCy = prevCy;
      } else {
        const mx = (x0 + x1) * 0.5;
        const my = (y0 + y1) * 0.5;
        const cx = Math.floor(mx);
        const cy = Math.floor(my);
        deposit(cx, cy, physLen, Math.max(0, Math.min(1, my - cy)));
        if (kind === 'v' && this.prevKind === 'v' && this.prevCx === cx && Math.abs(cy - this.prevCy) === 1) {
          linkVert(cx, this.prevCy, cy);
        }
        this.prevKind = kind;
        this.prevCx = cx;
        this.prevCy = cy;
      }
    }
  }
}

function popcount4(n: number): number {
  return (n & 1) + ((n >> 1) & 1) + ((n >> 2) & 1) + ((n >> 3) & 1);
}

export function resolveCell(
  ortho: number,
  diag: number,
  wH: number,
  wV: number,
  wD: number,
  dot: number,
  table: CharsetTable,
): string {
  const wO = wH + wV;
  const oBits = popcount4(ortho);

  if (oBits >= 2 && wO >= wD) {
    return table.ortho[ortho];
  }
  if (wD > wO && wD >= MIN_WEIGHT) {
    if (diag === (DIAG_SLASH | DIAG_BACK)) return table.cross;
    return diag & DIAG_SLASH ? table.slash : table.back;
  }
  if (ortho !== 0) {
    return table.ortho[ortho];
  }
  if (wO >= MIN_WEIGHT) {
    return wH >= wV ? table.hLine : table.vLine;
  }
  if (dot !== 0) {
    return table.dot;
  }
  return ' ';
}

export function resolveCellRich(
  ortho: number,
  diag: number,
  wH: number,
  wV: number,
  wD: number,
  dot: number,
  yAvg: number,
  slopeDeg: number,
  table: CharsetTable,
): string {
  const yBand = yAvg < 0.33 ? 'top' : yAvg > 0.67 ? 'bot' : 'mid';
  const wO = wH + wV;
  const oBits = popcount4(ortho);

  // Upward/downward convex apex where both diagonal directions meet
  if (diag === (DIAG_SLASH | DIAG_BACK) && wD > wO && wD >= MIN_WEIGHT) {
    return yBand === 'top' ? '^' : yBand === 'bot' ? 'v' : 'X';
  }

  // Orthogonal junction, corner, or horizontal/vertical segment
  if (oBits >= 2 && wO >= wD) {
    if (ortho === (ORTHO_E | ORTHO_W)) {
      return yBand === 'top' ? '~' : yBand === 'bot' ? '_' : '-';
    }
    return table.ortho[ortho];
  }

  // Gentle slope (10..35 deg or -35..-10 deg) when not a corner/junction
  if (
    ((slopeDeg > 10 && slopeDeg < 35) || (slopeDeg > -35 && slopeDeg < -10)) &&
    wH + wD >= MIN_WEIGHT &&
    oBits <= 1
  ) {
    if (slopeDeg > 0) {
      return yBand === 'top' ? "'" : yBand === 'bot' ? ',' : '.';
    }
    return yBand === 'top' ? '`' : yBand === 'bot' ? ',' : '.';
  }

  // Steep diagonal
  if (wD > wO && wD >= MIN_WEIGHT) {
    return diag & DIAG_SLASH ? table.slash : table.back;
  }

  // Single-bit orthogonal horizontal endpoint
  if (ortho === ORTHO_E || ortho === ORTHO_W) {
    return yBand === 'top' ? "'" : yBand === 'bot' ? '_' : '-';
  }

  if (ortho !== 0) {
    return table.ortho[ortho];
  }

  if (wO >= MIN_WEIGHT) {
    if (wH >= wV) {
      return yBand === 'top' ? '~' : yBand === 'bot' ? '_' : '-';
    }
    return table.vLine;
  }

  if (dot !== 0) {
    return table.dot;
  }
  return ' ';
}
