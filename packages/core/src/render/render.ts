import { DiagnosticCollector } from '../diagnostics.js';
import { SvgAsciiUnsupportedError } from '../errors.js';
import { flattenCmdsToGrid, type FlattenState } from '../geometry/flatten.js';
import { resolveViewport } from '../geometry/viewport.js';
import {
  CHARSET_PRESETS,
  DEFAULT_LIMITS,
  type BaseOptions,
  type Cell,
  type CharsetPreset,
  type Limits,
  type OutputByFormat,
  type OutputFormat,
  type RenderResult,
} from '../types.js';
import { parseXml } from '../xml/scanner.js';
import { getCharsetTable, type CharsetTable } from './charset.js';
import { collectShapes } from './collect.js';
import {
  RasterGrid,
  resolveCellFromState,
  resolveCellRichFromState,
  type ResolvedCellState,
} from './raster.js';

function resolveGridChar(
  state: ResolvedCellState,
  dotFlag: number,
  charset: CharsetPreset,
  table: CharsetTable,
  spaceChar: string,
): string {
  if (charset === 'ascii-rich') {
    return resolveCellRichFromState(state, dotFlag, table, spaceChar);
  }
  return resolveCellFromState(state, dotFlag, table, spaceChar);
}

function validateDimension(value: number | undefined, name: string): void {
  if (value === undefined) return;
  if (!Number.isInteger(value) || value < 2 || value > 1000) {
    throw new RangeError(`Option "${name}" must be an integer between 2 and 1000.`);
  }
}

function validateAspectRatio(value: number | undefined): number {
  if (value === undefined) return 0.5;
  if (!Number.isFinite(value) || value < 0.1 || value > 4) {
    throw new RangeError('Option "aspectRatio" must be a finite number between 0.1 and 4.');
  }
  return value;
}

function validateCharset(value: CharsetPreset | undefined): CharsetPreset {
  if (value === undefined) return 'ascii';
  if (!CHARSET_PRESETS.includes(value)) {
    throw new RangeError(`Unsupported charset preset: ${String(value)}`);
  }
  return value;
}

function validateSpaceChar(value: string | undefined): string {
  if (value === undefined) return ' ';
  if (typeof value !== 'string' || value.length === 0) {
    throw new RangeError('Option "spaceChar" must be a non-empty string.');
  }
  return value;
}

function resolveLimits(partial: Partial<Limits> | undefined): Limits {
  const merged: Limits = {
    maxInputLength: partial?.maxInputLength ?? DEFAULT_LIMITS.maxInputLength,
    maxElements: partial?.maxElements ?? DEFAULT_LIMITS.maxElements,
    maxDepth: partial?.maxDepth ?? DEFAULT_LIMITS.maxDepth,
    maxPathCommands: partial?.maxPathCommands ?? DEFAULT_LIMITS.maxPathCommands,
    maxFlatSegments: partial?.maxFlatSegments ?? DEFAULT_LIMITS.maxFlatSegments,
    maxBezierDepth: partial?.maxBezierDepth ?? DEFAULT_LIMITS.maxBezierDepth,
  };
  return merged;
}

function emptyOutput<F extends OutputFormat>(format: F): OutputByFormat<F> {
  if (format === 'grid' || format === 'cells') {
    return [] as unknown as OutputByFormat<F>;
  }
  return '' as OutputByFormat<F>;
}

export function renderSvgToAscii<F extends OutputFormat = 'string'>(
  svg: string,
  options?: BaseOptions & { format?: F },
): RenderResult<F> {
  validateDimension(options?.width, 'width');
  validateDimension(options?.height, 'height');
  const aspectRatio = validateAspectRatio(options?.aspectRatio);
  const charset = validateCharset(options?.charset);
  const spaceChar = validateSpaceChar(options?.spaceChar);
  const strict = options?.strict ?? false;
  const format = (options?.format ?? 'string') as F;
  if (format !== 'string' && format !== 'grid' && format !== 'cells') {
    throw new RangeError(`Unsupported output format: ${String(format)}`);
  }
  const limits = resolveLimits(options?.limits);

  const diag = new DiagnosticCollector();

  if (typeof svg !== 'string') {
    diag.add('INVALID_DATA', 'error', 'skipped', '<svg>', 'SVG input must be a string.');
    const diagnostics = diag.toArray(options?.onWarning);
    if (strict && diagnostics.length > 0) {
      throw new SvgAsciiUnsupportedError(diagnostics);
    }
    return {
      output: emptyOutput(format),
      diagnostics,
      hasUnsupported: diagnostics.length > 0,
      width: 0,
      height: 0,
    };
  }

  if (svg.length > limits.maxInputLength) {
    diag.add(
      'LIMIT_EXCEEDED',
      'error',
      'skipped',
      'input',
      `SVG input length (${svg.length}) exceeds limit (${limits.maxInputLength}).`,
      'Minify or simplify the SVG input.',
    );
    const diagnostics = diag.toArray(options?.onWarning);
    if (strict && diagnostics.length > 0) {
      throw new SvgAsciiUnsupportedError(diagnostics);
    }
    return {
      output: emptyOutput(format),
      diagnostics,
      hasUnsupported: diagnostics.length > 0,
      width: 0,
      height: 0,
    };
  }

  const root = parseXml(svg, limits, diag);
  if (root === null) {
    diag.add(
      'INVALID_DATA',
      'error',
      'skipped',
      '<svg>',
      'Root <svg> element not found.',
      'Ensure the input starts with a valid <svg> element.',
    );
    const diagnostics = diag.toArray(options?.onWarning);
    if (strict && diagnostics.length > 0) {
      throw new SvgAsciiUnsupportedError(diagnostics);
    }
    return {
      output: emptyOutput(format),
      diagnostics,
      hasUnsupported: diagnostics.length > 0,
      width: 0,
      height: 0,
    };
  }

  const shapes = collectShapes(root, limits, diag);
  const viewport = resolveViewport(
    root.attrs,
    shapes,
    options?.width,
    options?.height,
    aspectRatio,
    diag,
  );

  const grid = new RasterGrid(viewport.width, viewport.height);
  const flattenState: FlattenState = {
    segments: 0,
    maxSegments: limits.maxFlatSegments,
    limitWarned: false,
    diag,
  };

  for (let i = 0; i < shapes.length; i++) {
    if (flattenState.segments >= flattenState.maxSegments) break;
    const shapeIdx = i;
    let subMinX = Infinity;
    let subMinY = Infinity;
    let subMaxX = -Infinity;
    let subMaxY = -Infinity;
    let hasPoint = false;

    flattenCmdsToGrid(
      shapes[i].cmds,
      viewport.matrix,
      limits.maxBezierDepth,
      flattenState,
      {
        onPoint(gx, gy) {
          hasPoint = true;
          if (gx < subMinX) subMinX = gx;
          if (gy < subMinY) subMinY = gy;
          if (gx > subMaxX) subMaxX = gx;
          if (gy > subMaxY) subMaxY = gy;
        },
        onSegment(gx0, gy0, gx1, gy1) {
          grid.rasterizeSegment(gx0, gy0, gx1, gy1, aspectRatio, shapeIdx);
        },
        onSubpathEnd() {
          if (hasPoint && subMaxX - subMinX < 0.5 && subMaxY - subMinY < 0.5) {
            grid.markDot((subMinX + subMaxX) * 0.5, (subMinY + subMaxY) * 0.5, shapeIdx);
          }
          grid.resetSubpath();
          subMinX = Infinity;
          subMinY = Infinity;
          subMaxX = -Infinity;
          subMaxY = -Infinity;
          hasPoint = false;
        },
      },
    );
  }

  const table = getCharsetTable(charset);
  const states = grid.resolveAllCells();
  const w = grid.width;
  const h = grid.height;

  let output: OutputByFormat<F>;
  if (format === 'grid') {
    const rows: string[][] = new Array(h);
    for (let y = 0; y < h; y++) {
      const row: string[] = new Array(w);
      const base = y * w;
      for (let x = 0; x < w; x++) {
        const idx = base + x;
        row[x] = resolveGridChar(states[idx], grid.dot[idx], charset, table, spaceChar);
      }
      rows[y] = row;
    }
    output = rows as OutputByFormat<F>;
  } else if (format === 'cells') {
    const rows: Cell[][] = new Array(h);
    for (let y = 0; y < h; y++) {
      const row: Cell[] = new Array(w);
      const base = y * w;
      for (let x = 0; x < w; x++) {
        const idx = base + x;
        const char = resolveGridChar(states[idx], grid.dot[idx], charset, table, spaceChar);
        const sIdx = grid.srcIdx[idx];
        const cell: Cell = { char, x, y };
        if (sIdx >= 0 && shapes[sIdx]?.sourceId !== undefined) {
          cell.sourceId = shapes[sIdx].sourceId;
        }
        row[x] = cell;
      }
      rows[y] = row;
    }
    output = rows as OutputByFormat<F>;
  } else {
    const lines: string[] = new Array(h);
    for (let y = 0; y < h; y++) {
      let line = '';
      const base = y * w;
      for (let x = 0; x < w; x++) {
        const idx = base + x;
        line += resolveGridChar(states[idx], grid.dot[idx], charset, table, spaceChar);
      }
      lines[y] = line;
    }
    output = lines.join('\n') as OutputByFormat<F>;
  }

  const diagnostics = diag.toArray(options?.onWarning);
  if (strict && diagnostics.length > 0) {
    throw new SvgAsciiUnsupportedError(diagnostics);
  }

  return {
    output,
    diagnostics,
    hasUnsupported: diagnostics.length > 0,
    width: w,
    height: h,
  };
}

export function svgToAscii(svg: string, options?: BaseOptions): string {
  return renderSvgToAscii(svg, { ...options, format: 'string' }).output;
}
