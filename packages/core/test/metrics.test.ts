import { describe, expect, it } from 'vitest';
import { DiagnosticCollector } from '../src/diagnostics.js';
import { flattenCmdsToGrid, type FlattenState } from '../src/geometry/flatten.js';
import { resolveViewport } from '../src/geometry/viewport.js';
import { renderSvgToAscii } from '../src/index.js';
import { collectShapes } from '../src/render/collect.js';
import { DEFAULT_LIMITS } from '../src/types.js';
import { parseXml } from '../src/xml/scanner.js';
import { BASIC_SHAPES } from './fixtures/basic-shapes.js';

function computeOccupancyDice(svg: string, width: number): number {
  const diag = new DiagnosticCollector();
  const root = parseXml(svg, DEFAULT_LIMITS, diag);
  if (!root) throw new Error('Invalid test SVG');
  const shapes = collectShapes(root, DEFAULT_LIMITS, diag);
  const viewport = resolveViewport(root.attrs, shapes, width, undefined, 0.5, diag);

  const vectorCells = new Set<string>();
  const state: FlattenState = {
    segments: 0,
    maxSegments: DEFAULT_LIMITS.maxFlatSegments,
    limitWarned: false,
    diag,
  };

  for (const shape of shapes) {
    flattenCmdsToGrid(
      shape.cmds,
      viewport.matrix,
      DEFAULT_LIMITS.maxBezierDepth,
      state,
      {
        onPoint() {},
        onSegment(gx0, gy0, gx1, gy1) {
          const dist = Math.hypot(gx1 - gx0, gy1 - gy0);
          const steps = Math.max(1, Math.ceil(dist / 0.1));
          for (let k = 0; k <= steps; k++) {
            const t = k / steps;
            const ix = Math.floor(gx0 + t * (gx1 - gx0));
            const iy = Math.floor(gy0 + t * (gy1 - gy0));
            if (ix >= 0 && ix < viewport.width && iy >= 0 && iy < viewport.height) {
              vectorCells.add(`${ix},${iy}`);
            }
          }
        },
        onSubpathEnd() {},
      },
    );
  }

  const res = renderSvgToAscii(svg, { width, format: 'grid' });
  const asciiCells = new Set<string>();
  for (let y = 0; y < res.height; y++) {
    for (let x = 0; x < res.width; x++) {
      if (res.output[y][x] !== ' ') {
        asciiCells.add(`${x},${y}`);
      }
    }
  }

  let intersection = 0;
  for (const key of vectorCells) {
    if (asciiCells.has(key)) intersection++;
  }
  const denom = vectorCells.size + asciiCells.size;
  return denom === 0 ? 1 : (2 * intersection) / denom;
}

describe('occupancy Dice metrics', () => {
  for (const shape of BASIC_SHAPES) {
    it(`${shape.name} achieves Dice >= 0.75 at width 40`, () => {
      const dice = computeOccupancyDice(shape.svg, 40);
      expect(dice).toBeGreaterThanOrEqual(0.75);
    });
  }
});
