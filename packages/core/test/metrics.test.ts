import { describe, expect, it } from 'vitest';
import { DiagnosticCollector } from '../src/diagnostics.js';
import { flattenCmdsToGrid, type FlattenState } from '../src/geometry/flatten.js';
import { resolveViewport } from '../src/geometry/viewport.js';
import { renderSvgToAscii } from '../src/index.js';
import { collectShapes } from '../src/render/collect.js';
import { DEFAULT_LIMITS } from '../src/types.js';
import { parseXml } from '../src/xml/scanner.js';
import { BASIC_SHAPES } from './fixtures/basic-shapes.js';

const DEG_22_5 = Math.PI / 8;
const DEG_67_5 = (3 * Math.PI) / 8;

const CHAR_BINS: Record<string, readonly number[]> = {
  '-': [0],
  '\\': [1],
  '|': [2],
  '/': [3],
  '+': [0, 2],
  X: [1, 3],
};

function classifyBin(dx: number, dy: number, aspectRatio: number): number {
  const physDy = dy / aspectRatio;
  const angle = Math.atan2(Math.abs(physDy), Math.abs(dx));
  if (angle < DEG_22_5) return 0; // horizontal
  if (angle > DEG_67_5) return 2; // vertical
  return dx * dy > 0 ? 1 : 3; // 1: \, 3: /
}

function collectShapeMetrics(svg: string, width: number) {
  const aspectRatio = 0.5;
  const diag = new DiagnosticCollector();
  const root = parseXml(svg, DEFAULT_LIMITS, diag);
  if (!root) throw new Error('Invalid test SVG');
  const shapes = collectShapes(root, DEFAULT_LIMITS, diag);
  const viewport = resolveViewport(root.attrs, shapes, width, undefined, aspectRatio, diag);

  const vectorCells = new Set<string>();
  const cellBinWeights = new Map<string, [number, number, number, number]>();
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
          const dx = gx1 - gx0;
          const dy = gy1 - gy0;
          const dist = Math.hypot(dx, dy);
          if (dist < 1e-9) return;
          const bin = classifyBin(dx, dy, aspectRatio);
          const physStepLen = Math.hypot(dx, dy / aspectRatio);
          const steps = Math.max(4, Math.ceil(dist / 0.02));
          const stepWeight = physStepLen / steps;

          for (let k = 0; k <= steps; k++) {
            const t = k / steps;
            const ix = Math.floor(gx0 + t * dx);
            const iy = Math.floor(gy0 + t * dy);
            if (ix >= 0 && ix < viewport.width && iy >= 0 && iy < viewport.height) {
              const key = `${ix},${iy}`;
              vectorCells.add(key);
              let weights = cellBinWeights.get(key);
              if (!weights) {
                weights = [0, 0, 0, 0];
                cellBinWeights.set(key, weights);
              }
              weights[bin] += stepWeight;
            }
          }
        },
        onSubpathEnd() {},
      },
    );
  }

  const res = renderSvgToAscii(svg, { width, aspectRatio, charset: 'ascii', format: 'grid' });
  const asciiCells = new Set<string>();
  let totalEvaluated = 0;
  let exactMatches = 0;
  let adjacentMatches = 0;

  for (let y = 0; y < res.height; y++) {
    for (let x = 0; x < res.width; x++) {
      const ch = res.output[y][x];
      if (ch === ' ') continue;
      const key = `${x},${y}`;
      asciiCells.add(key);

      const bins = CHAR_BINS[ch];
      const weights = cellBinWeights.get(key);
      if (!bins) continue;

      totalEvaluated++;
      if (!weights) continue;

      let dominantBin = 0;
      let maxW = -1;
      for (let b = 0; b < 4; b++) {
        if (weights[b] > maxW) {
          maxW = weights[b];
          dominantBin = b;
        }
      }

      if (bins.includes(dominantBin)) {
        exactMatches++;
        adjacentMatches++;
      } else {
        const minDist = Math.min(
          ...bins.map((b) => {
            const d = Math.abs(b - dominantBin);
            return Math.min(d, 4 - d);
          }),
        );
        if (minDist <= 1) {
          adjacentMatches++;
        }
      }
    }
  }

  let intersection = 0;
  for (const key of vectorCells) {
    if (asciiCells.has(key)) intersection++;
  }
  const denom = vectorCells.size + asciiCells.size;
  const dice = denom === 0 ? 1 : (2 * intersection) / denom;
  const exactAngleRate = totalEvaluated === 0 ? 1 : exactMatches / totalEvaluated;
  const adjacentAngleRate = totalEvaluated === 0 ? 1 : adjacentMatches / totalEvaluated;

  return { dice, exactAngleRate, adjacentAngleRate };
}

describe('occupancy Dice & tangent angle metrics', () => {
  for (const shape of BASIC_SHAPES) {
    it(`${shape.name} achieves Dice >= 0.75 and tangent angle rates (>= 0.80 exact, >= 0.90 adjacent) at width 40`, () => {
      const { dice, exactAngleRate, adjacentAngleRate } = collectShapeMetrics(shape.svg, 40);
      expect(dice).toBeGreaterThanOrEqual(0.75);
      expect(exactAngleRate).toBeGreaterThanOrEqual(0.8);
      expect(adjacentAngleRate).toBeGreaterThanOrEqual(0.9);
    });
  }
});
