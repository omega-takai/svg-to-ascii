import type { CharsetTable } from './charset.js';

export const ORTHO_N = 1;
export const ORTHO_E = 2;
export const ORTHO_S = 4;
export const ORTHO_W = 8;

export const DIAG_SLASH = 1;
export const DIAG_BACK = 2;

const AXES_RAD = [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4] as const;
const HYSTERESIS_BONUS = 0.18;
const MIN_ABS_WEIGHT = 0.14;
const MIN_PORT_RATIO = 0.22;
const EDGE_EPS = 0.06;
const NMS_CENTROID_DIST_THRESHOLD = 0.55;

export type YBand = 'top' | 'upper' | 'mid' | 'lower' | 'bottom';
export type ApexKind = 'none' | 'top' | 'bottom' | 'left' | 'right';

export interface CellRichMeta {
  yBand: YBand;
  meanU: number;
  meanV: number;
  slopeDeg: number;
  apex: ApexKind;
  isCurvedCorner: boolean;
}

export interface ResolvedCellState {
  mask: number; // bits 0..3: N,E,S,W; bit 4: SLASH (/); bit 5: BACK (\)
  isMicroLoop: boolean;
  isCurvedCorner: boolean;
  meta: CellRichMeta;
}

export class RasterGrid {
  readonly width: number;
  readonly height: number;
  // Exact orthogonal edge bits from pure axis-aligned segments
  readonly exactOrtho: Uint8Array;
  // Soft-voted energy per cell: 4 floats per cell [H, \, V, /]
  readonly axisEnergy: Float32Array;
  // Half-cell port weights per cell: 4 floats per cell [N, E, S, W]
  readonly portWeight: Float32Array;
  readonly totalWeight: Float32Array;
  readonly sumU: Float32Array;
  readonly sumV: Float32Array;
  readonly slopeSum: Float32Array;
  readonly entryTanX: Float32Array;
  readonly entryTanY: Float32Array;
  readonly exitTanX: Float32Array;
  readonly exitTanY: Float32Array;
  readonly turnAngleSum: Float32Array;
  readonly segmentCount: Uint16Array;
  readonly dot: Uint8Array;
  readonly srcIdx: Int32Array;
  readonly srcW: Float32Array;

  private lastAxis: 0 | 1 | 2 | 3 | -1 = -1;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    const len = width * height;
    this.exactOrtho = new Uint8Array(len);
    this.axisEnergy = new Float32Array(len * 4);
    this.portWeight = new Float32Array(len * 4);
    this.totalWeight = new Float32Array(len);
    this.sumU = new Float32Array(len);
    this.sumV = new Float32Array(len);
    this.slopeSum = new Float32Array(len);
    this.entryTanX = new Float32Array(len);
    this.entryTanY = new Float32Array(len);
    this.exitTanX = new Float32Array(len);
    this.exitTanY = new Float32Array(len);
    this.turnAngleSum = new Float32Array(len);
    this.segmentCount = new Uint16Array(len);
    this.dot = new Uint8Array(len);
    this.srcIdx = new Int32Array(len).fill(-1);
    this.srcW = new Float32Array(len);
  }

  resetSubpath(): void {
    this.lastAxis = -1;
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

  private accumulateCellSegment(
    cx: number,
    cy: number,
    u0: number,
    v0: number,
    u1: number,
    v1: number,
    aspectRatio: number,
    shapeIndex: number,
  ): void {
    if (cx < 0 || cx >= this.width || cy < 0 || cy >= this.height) return;
    const du = u1 - u0;
    const dv = v1 - v0;
    const visDy = dv / aspectRatio;
    const w = Math.hypot(du, visDy);
    if (w < 1e-6) return;

    const idx = cy * this.width + cx;
    const base4 = idx * 4;

    // Visual-space orientation angle in [0, PI): 0=H, PI/4=\, PI/2=V, 3PI/4=/
    let theta = Math.atan2(visDy, du);
    if (theta < 0) theta += Math.PI;

    let bestAxis: 0 | 1 | 2 | 3 = 0;
    let bestScore = -1;
    for (let k = 0; k < 4; k++) {
      let diff = Math.abs(theta - AXES_RAD[k]);
      if (diff > Math.PI * 0.5) diff = Math.PI - diff;
      if (diff < Math.PI * 0.25) {
        const cosVal = Math.cos(diff * 2);
        let score = cosVal * cosVal;
        if (k === this.lastAxis) {
          score *= 1 + HYSTERESIS_BONUS;
        }
        this.axisEnergy[base4 + k] += w * score;
        if (score > bestScore) {
          bestScore = score;
          bestAxis = k as 0 | 1 | 2 | 3;
        }
      }
    }
    this.lastAxis = bestAxis;

    // Signed visual slope in (-90, 90]: positive = upward-right '/', negative = downward-right '\'
    const signedSlopeDeg =
      du === 0 ? 90 : (Math.atan2(du >= 0 ? -visDy : visDy, Math.abs(du)) * 180) / Math.PI;

    this.totalWeight[idx] += w;
    this.sumU[idx] += (u0 + u1) * 0.5 * w;
    this.sumV[idx] += (v0 + v1) * 0.5 * w;
    this.slopeSum[idx] += signedSlopeDeg * w;

    // Half-cell port weights (N=0, E=1, S=2, W=3)
    const minU = Math.min(u0, u1);
    const maxU = Math.max(u0, u1);
    const minV = Math.min(v0, v1);
    const maxV = Math.max(v0, v1);

    const reachN = Math.max(0, 0.5 - minV) * 2;
    const reachS = Math.max(0, maxV - 0.5) * 2;
    const reachW = Math.max(0, 0.5 - minU) * 2;
    const reachE = Math.max(0, maxU - 0.5) * 2;

    const absDu = Math.abs(du);
    const absVisDy = Math.abs(visDy);
    const vFactor = absVisDy / (absDu + absVisDy + 1e-6);
    const hFactor = absDu / (absDu + absVisDy + 1e-6);

    if (minV <= EDGE_EPS || reachN > 0.35) {
      this.portWeight[base4 + 0] += w * reachN * (0.25 + 0.75 * vFactor);
    }
    if (maxU >= 1 - EDGE_EPS || reachE > 0.35) {
      this.portWeight[base4 + 1] += w * reachE * (0.25 + 0.75 * hFactor);
    }
    if (maxV >= 1 - EDGE_EPS || reachS > 0.35) {
      this.portWeight[base4 + 2] += w * reachS * (0.25 + 0.75 * vFactor);
    }
    if (minU <= EDGE_EPS || reachW > 0.35) {
      this.portWeight[base4 + 3] += w * reachW * (0.25 + 0.75 * hFactor);
    }

    // Visual tangent tracking for curved corners, apexes, and micro-loops
    const tx = du / w;
    const ty = visDy / w;
    if (this.segmentCount[idx] === 0) {
      this.entryTanX[idx] = tx;
      this.entryTanY[idx] = ty;
    } else {
      const prevTx = this.exitTanX[idx];
      const prevTy = this.exitTanY[idx];
      const cross = prevTx * ty - prevTy * tx;
      const dotVal = prevTx * tx + prevTy * ty;
      this.turnAngleSum[idx] += Math.atan2(cross, dotVal);
    }
    this.exitTanX[idx] = tx;
    this.exitTanY[idx] = ty;
    if (this.segmentCount[idx] < 65535) {
      this.segmentCount[idx]++;
    }

    this.addSourceWeight(idx, shapeIndex, w);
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

    const isPureHoriz = Math.abs(physDy) < 1e-6;
    const isPureVert = Math.abs(dx) < 1e-6;

    // Exact endpoint-cell DDA stepping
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

      if (tCross > t) {
        const u0 = Math.max(0, Math.min(1, x0 + t * dx - ix));
        const v0 = Math.max(0, Math.min(1, y0 + t * dy - iy));
        const u1 = Math.max(0, Math.min(1, x0 + tCross * dx - ix));
        const v1 = Math.max(0, Math.min(1, y0 + tCross * dy - iy));
        this.accumulateCellSegment(ix, iy, u0, v0, u1, v1, aspectRatio, shapeIndex);
      }

      if (axis === 'x') {
        const nextIx = ix + stepX;
        if (isPureHoriz && iy >= 0 && iy < this.height) {
          if (ix >= 0 && ix < this.width) {
            this.exactOrtho[iy * this.width + ix] |= stepX > 0 ? ORTHO_E : ORTHO_W;
          }
          if (nextIx >= 0 && nextIx < this.width) {
            this.exactOrtho[iy * this.width + nextIx] |= stepX > 0 ? ORTHO_W : ORTHO_E;
          }
        }
        ix = nextIx;
        tMaxX += tDeltaX;
      } else {
        const nextIy = iy + stepY;
        if (isPureVert && ix >= 0 && ix < this.width) {
          if (iy >= 0 && iy < this.height) {
            this.exactOrtho[iy * this.width + ix] |= stepY > 0 ? ORTHO_S : ORTHO_N;
          }
          if (nextIy >= 0 && nextIy < this.height) {
            this.exactOrtho[nextIy * this.width + ix] |= stepY > 0 ? ORTHO_N : ORTHO_S;
          }
        }
        iy = nextIy;
        tMaxY += tDeltaY;
      }

      t = tCross;
      steps--;
    }

    if (1 > t) {
      const u0 = Math.max(0, Math.min(1, x0 + t * dx - ix));
      const v0 = Math.max(0, Math.min(1, y0 + t * dy - iy));
      const u1 = Math.max(0, Math.min(1, x1 - ix));
      const v1 = Math.max(0, Math.min(1, y1 - iy));
      this.accumulateCellSegment(ix, iy, u0, v0, u1, v1, aspectRatio, shapeIndex);
    }
  }

  private getDominantAxis(idx: number): 0 | 1 | 2 | 3 {
    const base4 = idx * 4;
    let best: 0 | 1 | 2 | 3 = 0;
    let bestVal = this.axisEnergy[base4];
    for (let k = 1; k < 4; k++) {
      const v = this.axisEnergy[base4 + k];
      if (v > bestVal) {
        bestVal = v;
        best = k as 0 | 1 | 2 | 3;
      }
    }
    return best;
  }

  resolveAllCells(): ResolvedCellState[] {
    const len = this.width * this.height;
    const states: ResolvedCellState[] = new Array(len);

    for (let idx = 0; idx < len; idx++) {
      states[idx] = this.resolveSingleCell(idx);
    }

    this.suppressDoubleLines(states);
    this.linkAdjacentOrtho(states);
    return states;
  }

  private resolveSingleCell(idx: number): ResolvedCellState {
    const exact = this.exactOrtho[idx];
    const totalW = this.totalWeight[idx];
    const base4 = idx * 4;
    const eH = this.axisEnergy[base4 + 0];
    const eBs = this.axisEnergy[base4 + 1];
    const eV = this.axisEnergy[base4 + 2];
    const eSl = this.axisEnergy[base4 + 3];

    const meanU = totalW > 0 ? this.sumU[idx] / totalW : 0.5;
    const meanV = totalW > 0 ? this.sumV[idx] / totalW : 0.5;
    const slopeDeg = totalW > 0 ? this.slopeSum[idx] / totalW : 0;

    const yBand: YBand =
      meanV < 0.2
        ? 'top'
        : meanV < 0.4
          ? 'upper'
          : meanV <= 0.6
            ? 'mid'
            : meanV <= 0.8
              ? 'lower'
              : 'bottom';

    const emptyMeta: CellRichMeta = {
      yBand,
      meanU,
      meanV,
      slopeDeg,
      apex: 'none',
      isCurvedCorner: false,
    };

    if (totalW < MIN_ABS_WEIGHT && exact === 0) {
      return { mask: 0, isMicroLoop: false, isCurvedCorner: false, meta: emptyMeta };
    }

    // Protect small closed loops from collapsing into '+'
    if (Math.abs(this.turnAngleSum[idx]) >= Math.PI * 1.5 && exact === 0) {
      return {
        mask: 0,
        isMicroLoop: true,
        isCurvedCorner: true,
        meta: { ...emptyMeta, isCurvedCorner: true },
      };
    }

    const diagMax = Math.max(eBs, eSl);
    const orthoMax = Math.max(eH, eV);
    const maxAxis = Math.max(diagMax, orthoMax);

    let mask = exact;

    // Exact orthogonal corners/junctions take priority when orthogonal energy is competitive
    const exactPop = popcount4(exact);
    if (exactPop >= 2 && orthoMax >= diagMax * 0.85) {
      return {
        mask: exact,
        isMicroLoop: false,
        isCurvedCorner: false,
        meta: emptyMeta,
      };
    }

    // Diagonal classification
    if (diagMax >= MIN_ABS_WEIGHT && diagMax > orthoMax * 1.05) {
      if (eSl >= diagMax * 0.55) mask |= DIAG_SLASH << 4;
      if (eBs >= diagMax * 0.55) mask |= DIAG_BACK << 4;
    }

    // Orthogonal port projection (when not purely diagonal)
    const pN = this.portWeight[base4 + 0];
    const pE = this.portWeight[base4 + 1];
    const pS = this.portWeight[base4 + 2];
    const pW = this.portWeight[base4 + 3];
    const maxPort = Math.max(pN, pE, pS, pW);

    if (orthoMax >= diagMax * 0.9 || exact !== 0) {
      if (eH >= eV && eH >= MIN_ABS_WEIGHT && exact === 0) {
        const portCut = Math.max(MIN_ABS_WEIGHT * 0.5, maxPort * MIN_PORT_RATIO);
        if (pE >= portCut) mask |= ORTHO_E;
        if (pW >= portCut) mask |= ORTHO_W;
        if ((mask & (ORTHO_E | ORTHO_W)) === 0) mask |= ORTHO_E | ORTHO_W;
      } else if (eV > eH && eV >= MIN_ABS_WEIGHT && exact === 0) {
        const portCut = Math.max(MIN_ABS_WEIGHT * 0.5, maxPort * MIN_PORT_RATIO);
        if (pN >= portCut) mask |= ORTHO_N;
        if (pS >= portCut) mask |= ORTHO_S;
        if ((mask & (ORTHO_N | ORTHO_S)) === 0) mask |= ORTHO_N | ORTHO_S;
      }
      // Also capture orthogonal corners formed by curved/non-exact orthogonal segments
      if (eH >= MIN_ABS_WEIGHT && eV >= MIN_ABS_WEIGHT && Math.min(eH, eV) >= maxAxis * 0.35) {
        const portCut = Math.max(MIN_ABS_WEIGHT * 0.5, maxPort * MIN_PORT_RATIO);
        if (pN >= portCut) mask |= ORTHO_N;
        if (pE >= portCut) mask |= ORTHO_E;
        if (pS >= portCut) mask |= ORTHO_S;
        if (pW >= portCut) mask |= ORTHO_W;
      }
    }

    const orthoBits = mask & 0x0f;
    const isCorner =
      orthoBits === (ORTHO_N | ORTHO_E) ||
      orthoBits === (ORTHO_E | ORTHO_S) ||
      orthoBits === (ORTHO_S | ORTHO_W) ||
      orthoBits === (ORTHO_W | ORTHO_N);

    // Strip weak orthogonal noise if clearly a diagonal line and not a corner
    if ((mask & 0x30) !== 0 && !isCorner && exactPop < 2 && orthoMax < diagMax * 0.85) {
      mask &= 0x30;
    }

    const isCurvedCorner =
      isCorner &&
      exact === 0 &&
      ((this.segmentCount[idx] >= 2 && Math.abs(this.turnAngleSum[idx]) > 0.35) ||
        diagMax > maxAxis * 0.4);

    // Detect curve/polygon apex from entry/exit tangents
    let apex: ApexKind = 'none';
    if (this.segmentCount[idx] >= 2 && exact === 0) {
      const etx = this.entryTanX[idx];
      const ety = this.entryTanY[idx];
      const xtx = this.exitTanX[idx];
      const xty = this.exitTanY[idx];
      if (Math.abs(this.turnAngleSum[idx]) > 0.5) {
        if (ety < -0.25 && xty > 0.25 && etx * xtx > 0) {
          apex = 'top';
        } else if (ety > 0.25 && xty < -0.25 && etx * xtx > 0) {
          apex = 'bottom';
        } else if (etx < -0.25 && xtx > 0.25 && ety * xty > 0) {
          apex = 'left';
        } else if (etx > 0.25 && xtx < -0.25 && ety * xty > 0) {
          apex = 'right';
        }
      }
    }

    return {
      mask,
      isMicroLoop: false,
      isCurvedCorner,
      meta: {
        yBand,
        meanU,
        meanV,
        slopeDeg,
        apex,
        isCurvedCorner,
      },
    };
  }

  private suppressDoubleLines(states: ResolvedCellState[]): void {
    const cols = this.width;
    const rows = this.height;
    const suppress = new Uint8Array(cols * rows);

    const isSimple = (idx: number): boolean => {
      if (this.exactOrtho[idx] !== 0) return false;
      const m = states[idx].mask;
      if (m === 0) return false;
      const o = m & 0x0f;
      const d = (m >> 4) & 0x03;
      if (d === 3) return false; // X intersection
      const pop = popcount4(o);
      if (pop >= 3) return false;
      if (
        o === (ORTHO_N | ORTHO_E) ||
        o === (ORTHO_E | ORTHO_S) ||
        o === (ORTHO_S | ORTHO_W) ||
        o === (ORTHO_W | ORTHO_N)
      ) {
        return false;
      }
      return true;
    };

    // Check normal-direction neighbor AND horizontal neighbor for diagonal lines
    const checkPair = (i: number, j: number, cA: number, rA: number, cB: number, rB: number, axis: 0 | 1 | 2 | 3): void => {
      if (!isSimple(j)) return;
      if (this.getDominantAxis(j) !== axis) return;
      const wA = this.totalWeight[i];
      const wB = this.totalWeight[j];
      if (wA <= 0 || wB <= 0) return;

      const gUa = cA + this.sumU[i] / wA;
      const gVa = rA + this.sumV[i] / wA;
      const gUb = cB + this.sumU[j] / wB;
      const gVb = rB + this.sumV[j] / wB;

      const du = gUb - gUa;
      const dv = gVb - gVa;
      let perpDist: number;
      if (axis === 0) {
        perpDist = Math.abs(dv);
      } else if (axis === 2) {
        perpDist = Math.abs(du);
      } else if (axis === 1) {
        // '\' direction is (1, 1) -> normal is (1, -1)/sqrt(2)
        perpDist = Math.abs(du - dv) * Math.SQRT1_2;
      } else {
        // '/' direction is (1, -1) -> normal is (1, 1)/sqrt(2)
        perpDist = Math.abs(du + dv) * Math.SQRT1_2;
      }

      if (perpDist < NMS_CENTROID_DIST_THRESHOLD) {
        suppress[wA >= wB ? j : i] = 1;
      }
    };

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        if (!isSimple(i)) continue;
        const axis = this.getDominantAxis(i);

        if (axis === 0 && r + 1 < rows) {
          checkPair(i, (r + 1) * cols + c, c, r, c, r + 1, 0);
        } else if (axis === 2 && c + 1 < cols) {
          checkPair(i, r * cols + (c + 1), c, r, c + 1, r, 2);
        } else if (axis === 1) {
          if (c + 1 < cols && r - 1 >= 0) {
            checkPair(i, (r - 1) * cols + (c + 1), c, r, c + 1, r - 1, 1);
          }
          // Steep diagonals (|slope| > 46 deg) advance ~1 col/row, so horizontal neighbors with close centroids are double-strokes
          if (c + 1 < cols && Math.abs(states[i].meta.slopeDeg) > 46) {
            checkPair(i, r * cols + (c + 1), c, r, c + 1, r, 1);
          }
        } else if (axis === 3) {
          if (c + 1 < cols && r + 1 < rows) {
            checkPair(i, (r + 1) * cols + (c + 1), c, r, c + 1, r + 1, 3);
          }
          if (c + 1 < cols && Math.abs(states[i].meta.slopeDeg) > 46) {
            checkPair(i, r * cols + (c + 1), c, r, c + 1, r, 3);
          }
        }
      }
    }

    for (let idx = 0; idx < states.length; idx++) {
      if (suppress[idx]) {
        states[idx].mask = 0;
      }
    }
  }

  private linkAdjacentOrtho(states: ResolvedCellState[]): void {
    const cols = this.width;
    const rows = this.height;
    // Connect adjacent horizontal/vertical curve cells cleanly so box preset avoids stray half-stubs mid-line
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const m = states[i].mask;
        const o = m & 0x0f;
        if (o === 0) continue;

        if ((o & (ORTHO_E | ORTHO_W)) !== 0 && c + 1 < cols) {
          const rightO = states[i + 1].mask & 0x0f;
          if ((rightO & (ORTHO_E | ORTHO_W)) !== 0) {
            states[i].mask |= ORTHO_E;
            states[i + 1].mask |= ORTHO_W;
          }
        }
        if ((o & (ORTHO_N | ORTHO_S)) !== 0 && r + 1 < rows) {
          const downO = states[i + cols].mask & 0x0f;
          if ((downO & (ORTHO_N | ORTHO_S)) !== 0) {
            states[i].mask |= ORTHO_S;
            states[i + cols].mask |= ORTHO_N;
          }
        }
      }
    }
  }
}

function popcount4(n: number): number {
  return (n & 1) + ((n >> 1) & 1) + ((n >> 2) & 1) + ((n >> 3) & 1);
}

export function resolveCellFromState(
  state: ResolvedCellState,
  dotFlag: number,
  table: CharsetTable,
  spaceChar = ' ',
): string {
  if (state.isMicroLoop) {
    return table.dot;
  }
  const mask = state.mask;
  const o = mask & 0x0f;
  const d = (mask >> 4) & 0x03;

  if (o === 0 && d === 0) {
    return dotFlag !== 0 ? table.dot : spaceChar;
  }
  if (d === 0) {
    return table.ortho[o];
  }
  if (o === 0) {
    if (d === (DIAG_SLASH | DIAG_BACK)) return table.cross;
    return d & DIAG_SLASH ? table.slash : table.back;
  }
  // Mixed ortho + diag
  if (popcount4(o) >= 2) {
    return table.ortho[o];
  }
  if (d === (DIAG_SLASH | DIAG_BACK)) return table.cross;
  return d & DIAG_SLASH ? table.slash : table.back;
}

export function resolveCellRichFromState(
  state: ResolvedCellState,
  dotFlag: number,
  table: CharsetTable,
  spaceChar = ' ',
): string {
  if (state.isMicroLoop) {
    return 'o';
  }
  const mask = state.mask;
  if (mask === 0) {
    return dotFlag !== 0 ? table.dot : spaceChar;
  }

  const o = mask & 0x0f;
  const d = (mask >> 4) & 0x03;
  const orthoCount = popcount4(o);
  const { meta } = state;

  if (orthoCount >= 3) return '+';
  if (d === (DIAG_SLASH | DIAG_BACK)) {
    if (meta.apex === 'top' || meta.yBand === 'top') return '^';
    if (meta.apex === 'bottom' || meta.yBand === 'bottom') return 'v';
    return 'X';
  }

  // Curve/polygon apex and left/right arcs
  if (meta.apex === 'top') return '^';
  if (meta.apex === 'bottom') return meta.yBand === 'bottom' ? '_' : 'v';
  if (meta.apex === 'left') return '(';
  if (meta.apex === 'right') return ')';

  // 90-degree corners: curved vs sharp
  if (orthoCount === 2) {
    if (o === (ORTHO_E | ORTHO_S) || o === (ORTHO_S | ORTHO_W)) {
      return meta.isCurvedCorner ? '.' : '+';
    }
    if (o === (ORTHO_N | ORTHO_E)) {
      return meta.isCurvedCorner ? "'" : '+';
    }
    if (o === (ORTHO_N | ORTHO_W)) {
      return meta.isCurvedCorner ? '`' : '+';
    }
  }

  // Pure horizontal line (|slope| <= 12 deg): keep straight lines clean ('-' or '_' on bottom band)
  const absSlope = Math.abs(meta.slopeDeg);
  if (absSlope <= 12 && (o === (ORTHO_E | ORTHO_W) || o === ORTHO_E || o === ORTHO_W)) {
    if (d === 0) {
      return meta.yBand === 'bottom' ? '_' : '-';
    }
  }
  if (o === (ORTHO_N | ORTHO_S) || o === ORTHO_N || o === ORTHO_S) {
    if (d === 0) {
      return '|';
    }
  }

  // Slope x sub-cell yBand mapping for curves & diagonals
  if (absSlope <= 12) {
    return meta.yBand === 'bottom' ? '_' : '-';
  }
  if (absSlope <= 28) {
    if (meta.yBand === 'top') return meta.slopeDeg > 0 ? "'" : '`';
    if (meta.yBand === 'bottom') return '.';
    if (meta.yBand === 'lower') return ',';
    return '-';
  }
  if (absSlope <= 68) {
    return meta.slopeDeg > 0 ? '/' : '\\';
  }
  return '|';
}
