import { describe, expect, it } from 'vitest';
import { DiagnosticCollector } from '../src/diagnostics.js';
import { appendArcAsCubics } from '../src/geometry/arc.js';
import { flattenCmdsToGrid, type FlattenState } from '../src/geometry/flatten.js';
import { applyMatrix, IDENTITY_MATRIX, parseTransform } from '../src/geometry/matrix.js';
import type { Cmd } from '../src/path/types.js';

describe('geometry', () => {
  it('handles rotate(theta, cx, cy), skewX, skewY, and composition order', () => {
    const diag = new DiagnosticCollector();
    const rot = parseTransform('rotate(90, 10, 10)', diag);
    const [rx, ry] = applyMatrix(rot, 15, 10);
    expect(rx).toBeCloseTo(10, 6);
    expect(ry).toBeCloseTo(15, 6);

    const comp = parseTransform('translate(5, 0) scale(2, 3)', diag);
    const [cx, cy] = applyMatrix(comp, 1, 2);
    expect(cx).toBeCloseTo(7, 6);
    expect(cy).toBeCloseTo(6, 6);

    const sk = parseTransform('skewX(45) skewY(45)', diag);
    const [sx, sy] = applyMatrix(sk, 0, 1);
    expect(sx).toBeCloseTo(1, 6);
    expect(sy).toBeCloseTo(1, 6);
    expect(diag.toArray()).toHaveLength(0);
  });

  it('produces cubic segments whose endpoints match arc start/end', () => {
    const cmds: Cmd[] = [];
    appendArcAsCubics(cmds, 10, 20, 30, 15, 25, 1, 0, 50, 40);
    expect(cmds.length).toBeGreaterThanOrEqual(2);
    const last = cmds[cmds.length - 1];
    expect(last.t).toBe('C');
    if (last.t === 'C') {
      expect(last.x).toBeCloseTo(50, 6);
      expect(last.y).toBeCloseTo(40, 6);
    }
  });

  it('flattens cubic Bezier within tolerance', () => {
    const diag = new DiagnosticCollector();
    const state: FlattenState = {
      segments: 0,
      maxSegments: 10_000,
      limitWarned: false,
      diag,
    };
    const segs: [number, number, number, number][] = [];
    const cmds: Cmd[] = [
      { t: 'M', x: 0, y: 0 },
      { t: 'C', x1: 0, y1: 10, x2: 10, y2: 10, x: 10, y: 0 },
    ];
    flattenCmdsToGrid(
      cmds,
      IDENTITY_MATRIX,
      8,
      state,
      {
        onPoint() {},
        onSegment(x0, y0, x1, y1) {
          segs.push([x0, y0, x1, y1]);
        },
        onSubpathEnd() {},
      },
      0.2,
    );
    expect(segs.length).toBeGreaterThan(2);
    expect(segs[0][0]).toBe(0);
    expect(segs[0][1]).toBe(0);
    const tail = segs[segs.length - 1];
    expect(tail[2]).toBe(10);
    expect(tail[3]).toBe(0);
  });
});
