import type { DiagnosticCollector } from '../diagnostics.js';
import type { Cmd } from '../path/types.js';
import { applyMatrix, type Matrix } from './matrix.js';

export type SegmentSink = (x0: number, y0: number, x1: number, y1: number) => void;

export interface FlattenState {
  segments: number;
  maxSegments: number;
  limitWarned: boolean;
  diag: DiagnosticCollector;
}

function flattenCubicRec(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
  tol16Sq: number,
  depth: number,
  maxDepth: number,
  state: FlattenState,
  emit: SegmentSink,
): void {
  if (state.segments >= state.maxSegments) {
    if (!state.limitWarned) {
      state.limitWarned = true;
      state.diag.add(
        'LIMIT_EXCEEDED',
        'error',
        'skipped',
        'segments',
        `Maximum flattened segment count (${state.maxSegments}) exceeded.`,
        'Reduce output dimensions or simplify curves.',
      );
    }
    return;
  }

  const ux = 3 * x1 - 2 * x0 - x3;
  const uy = 3 * y1 - 2 * y0 - y3;
  const vx = 3 * x2 - x0 - 2 * x3;
  const vy = 3 * y2 - y0 - 2 * y3;
  const err = Math.max(ux * ux, vx * vx) + Math.max(uy * uy, vy * vy);

  if (err <= tol16Sq || depth >= maxDepth) {
    state.segments++;
    emit(x0, y0, x3, y3);
    return;
  }

  // De Casteljau midpoint subdivision (t = 0.5)
  const x01 = (x0 + x1) * 0.5;
  const y01 = (y0 + y1) * 0.5;
  const x12 = (x1 + x2) * 0.5;
  const y12 = (y1 + y2) * 0.5;
  const x23 = (x2 + x3) * 0.5;
  const y23 = (y2 + y3) * 0.5;

  const x012 = (x01 + x12) * 0.5;
  const y012 = (y01 + y12) * 0.5;
  const x123 = (x12 + x23) * 0.5;
  const y123 = (y12 + y23) * 0.5;

  const x0123 = (x012 + x123) * 0.5;
  const y0123 = (y012 + y123) * 0.5;

  flattenCubicRec(
    x0,
    y0,
    x01,
    y01,
    x012,
    y012,
    x0123,
    y0123,
    tol16Sq,
    depth + 1,
    maxDepth,
    state,
    emit,
  );
  flattenCubicRec(
    x0123,
    y0123,
    x123,
    y123,
    x23,
    y23,
    x3,
    y3,
    tol16Sq,
    depth + 1,
    maxDepth,
    state,
    emit,
  );
}

export interface SubpathCallback {
  onPoint: (x: number, y: number) => void;
  onSegment: SegmentSink;
  onSubpathEnd: () => void;
}

export function flattenCmdsToGrid(
  cmds: readonly Cmd[],
  proj: Matrix,
  maxDepth: number,
  state: FlattenState,
  cb: SubpathCallback,
  eps = 0.2,
): void {
  const tol16Sq = 16 * eps * eps;
  let curX = 0;
  let curY = 0;
  let subX = 0;
  let subY = 0;
  let inSubpath = false;

  const emitSeg: SegmentSink = (x0, y0, x1, y1) => {
    cb.onPoint(x0, y0);
    cb.onPoint(x1, y1);
    cb.onSegment(x0, y0, x1, y1);
  };

  for (let i = 0; i < cmds.length; i++) {
    if (state.segments >= state.maxSegments) break;
    const cmd = cmds[i];

    if (cmd.t === 'M') {
      if (inSubpath) {
        cb.onSubpathEnd();
      }
      const [gx, gy] = applyMatrix(proj, cmd.x, cmd.y);
      curX = gx;
      curY = gy;
      subX = gx;
      subY = gy;
      inSubpath = true;
      cb.onPoint(gx, gy);
    } else if (cmd.t === 'L') {
      if (!inSubpath) {
        inSubpath = true;
        subX = curX;
        subY = curY;
      }
      const [gx, gy] = applyMatrix(proj, cmd.x, cmd.y);
      state.segments++;
      emitSeg(curX, curY, gx, gy);
      curX = gx;
      curY = gy;
    } else if (cmd.t === 'C') {
      if (!inSubpath) {
        inSubpath = true;
        subX = curX;
        subY = curY;
      }
      const [g1x, g1y] = applyMatrix(proj, cmd.x1, cmd.y1);
      const [g2x, g2y] = applyMatrix(proj, cmd.x2, cmd.y2);
      const [gx, gy] = applyMatrix(proj, cmd.x, cmd.y);
      flattenCubicRec(
        curX,
        curY,
        g1x,
        g1y,
        g2x,
        g2y,
        gx,
        gy,
        tol16Sq,
        0,
        maxDepth,
        state,
        emitSeg,
      );
      curX = gx;
      curY = gy;
    } else if (cmd.t === 'Z') {
      if (inSubpath) {
        if (curX !== subX || curY !== subY) {
          state.segments++;
          emitSeg(curX, curY, subX, subY);
        }
        curX = subX;
        curY = subY;
        cb.onSubpathEnd();
        inSubpath = false;
      }
    }
  }

  if (inSubpath) {
    cb.onSubpathEnd();
  }
}
