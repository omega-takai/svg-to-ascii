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
  readonly srcIdx: Int32Array;
  readonly srcW: Float32Array;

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
    this.srcIdx = new Int32Array(len).fill(-1);
    this.srcW = new Float32Array(len);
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

    // Amanatides-Woo DDA with exact endpoint cell count
    let ix = Math.floor(x0);
    let iy = Math.floor(y0);
    const endX = Math.floor(x1);
    const endY = Math.floor(y1);

    const stepX = endX > ix ? 1 : endX < ix ? -1 : 0;
    const stepY = endY > iy ? 1 : endY < iy ? -1 : 0;

    const tDeltaX = dx !== 0 ? Math.abs(1 / dx) : Infinity;
    const tDeltaY = dy !== 0 ? Math.abs(1 / dy) : Infinity;

    let tMaxX =
      stepX > 0 ? (ix + 1 - x0) / dx : stepX < 0 ? (ix - x0) / dx : Infinity;
    let tMaxY =
      stepY > 0 ? (iy + 1 - y0) / dy : stepY < 0 ? (iy - y0) / dy : Infinity;

    if (tMaxX < 0) tMaxX = 0;
    if (tMaxY < 0) tMaxY = 0;

    const addWeight = (cx: number, cy: number, dt: number): void => {
      if (dt <= 0 || cx < 0 || cx >= this.width || cy < 0 || cy >= this.height) {
        return;
      }
      const idx = cy * this.width + cx;
      const w = dt * physLen;
      if (kind === 'h') {
        this.wH[idx] += w;
      } else if (kind === 'v') {
        this.wV[idx] += w;
      } else {
        this.wD[idx] += w;
        this.diag[idx] |= diagBit;
      }
      this.addSourceWeight(idx, shapeIndex, w);
    };

    let t = 0;
    let steps = Math.abs(endX - ix) + Math.abs(endY - iy);

    while (steps > 0) {
      let axis: 'x' | 'y';
      if (ix === endX) {
        axis = 'y';
      } else if (iy === endY) {
        axis = 'x';
      } else {
        axis = tMaxX <= tMaxY ? 'x' : 'y';
      }

      let tCross = axis === 'x' ? tMaxX : tMaxY;
      if (tCross < t) tCross = t;
      if (tCross > 1) tCross = 1;

      addWeight(ix, iy, tCross - t);

      if (axis === 'x') {
        const nextIx = ix + stepX;
        if (kind === 'h' && iy >= 0 && iy < this.height) {
          if (ix >= 0 && ix < this.width) {
            this.ortho[iy * this.width + ix] |= stepX > 0 ? ORTHO_E : ORTHO_W;
          }
          if (nextIx >= 0 && nextIx < this.width) {
            this.ortho[iy * this.width + nextIx] |= stepX > 0 ? ORTHO_W : ORTHO_E;
          }
        }
        ix = nextIx;
        tMaxX += tDeltaX;
      } else {
        const nextIy = iy + stepY;
        if (kind === 'v' && ix >= 0 && ix < this.width) {
          if (iy >= 0 && iy < this.height) {
            this.ortho[iy * this.width + ix] |= stepY > 0 ? ORTHO_S : ORTHO_N;
          }
          if (nextIy >= 0 && nextIy < this.height) {
            this.ortho[nextIy * this.width + ix] |= stepY > 0 ? ORTHO_N : ORTHO_S;
          }
        }
        iy = nextIy;
        tMaxY += tDeltaY;
      }

      t = tCross;
      steps--;
    }

    addWeight(ix, iy, 1 - t);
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
