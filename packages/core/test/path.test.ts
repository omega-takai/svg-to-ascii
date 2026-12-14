import { describe, expect, it } from 'vitest';
import { DiagnosticCollector } from '../src/diagnostics.js';
import { parsePathData } from '../src/path/parse-path.js';

describe('parsePathData', () => {
  it('parses concatenated numbers, exponents, and implicit lineto after M/m', () => {
    const diag = new DiagnosticCollector();
    const cmds = parsePathData('M-1.5.5 2e1-3.5m1 2 3-4Z', diag);
    expect(diag.toArray()).toHaveLength(0);
    expect(cmds).toEqual([
      { t: 'M', x: -1.5, y: 0.5 },
      { t: 'L', x: 20, y: -3.5 },
      { t: 'M', x: 21, y: -1.5 },
      { t: 'L', x: 24, y: -5.5 },
      { t: 'Z' },
    ]);
  });

  it('parses compact arc flags without separators', () => {
    const diag = new DiagnosticCollector();
    const cmds = parsePathData('M0 0 a10 10 0 0110 10 a5 5 0 10-5 5', diag);
    expect(diag.toArray()).toHaveLength(0);
    expect(cmds[0]).toEqual({ t: 'M', x: 0, y: 0 });
    expect(cmds.length).toBeGreaterThanOrEqual(3);
    const last = cmds[cmds.length - 1];
    expect(last.t).toBe('C');
    if (last.t === 'C') {
      expect(last.x).toBeCloseTo(5, 6);
      expect(last.y).toBeCloseTo(15, 6);
    }
  });

  it('reflects control points for S/s and T/t and converts H/V/Q', () => {
    const diag = new DiagnosticCollector();
    const cmds = parsePathData('M0 0 H10 V5 C12 5 14 7 14 10 S18 15 20 15 Q22 10 24 15 T28 15', diag);
    expect(diag.toArray()).toHaveLength(0);
    expect(cmds[0]).toEqual({ t: 'M', x: 0, y: 0 });
    expect(cmds[1]).toEqual({ t: 'L', x: 10, y: 0 });
    expect(cmds[2]).toEqual({ t: 'L', x: 10, y: 5 });
    // C -> S reflection: prev ctrl (14,7) reflected across (14,10) = (14,13)
    expect(cmds[4]).toMatchObject({ t: 'C', x1: 14, y1: 13, x2: 18, y2: 15, x: 20, y: 15 });
    // Q(22,10 -> 24,15) -> T reflection across (24,15) = (26,20)
    const last = cmds[6];
    expect(last.t).toBe('C');
    if (last.t === 'C') {
      expect(last.x1).toBeCloseTo(24 + (2 / 3) * (26 - 24), 6);
      expect(last.y1).toBeCloseTo(15 + (2 / 3) * (20 - 15), 6);
      expect(last.x).toBe(28);
      expect(last.y).toBe(15);
    }
  });

  it('returns partial commands and emits INVALID_DATA on malformed segment', () => {
    const diag = new DiagnosticCollector();
    const cmds = parsePathData('M1 2 L3 4 L5 bogus L9 9', diag);
    expect(cmds).toEqual([
      { t: 'M', x: 1, y: 2 },
      { t: 'L', x: 3, y: 4 },
    ]);
    const diags = diag.toArray();
    expect(diags).toHaveLength(1);
    expect(diags[0].code).toBe('INVALID_DATA');
    expect(diags[0].target).toBe('d');
  });
});
