import type { DiagnosticCollector } from '../diagnostics.js';
import { applyMatrix, IDENTITY_MATRIX, multiplyMatrix, parseTransform, type Matrix } from '../geometry/matrix.js';
import {
  circleElemToCmds,
  ellipseElemToCmds,
  lineToCmds,
  polyToCmds,
  rectToCmds,
} from '../geometry/shapes.js';
import { parsePathData } from '../path/parse-path.js';
import type { Cmd } from '../path/types.js';
import type { Limits } from '../types.js';
import type { XmlElement } from '../xml/scanner.js';

export interface CollectedShape {
  cmds: Cmd[];
  sourceId?: string;
}

interface InheritedState {
  ctm: Matrix;
  fill: string;
  stroke: string;
  visibility: string;
}

interface StyleProps {
  fill?: string;
  stroke?: string;
  display?: string;
  visibility?: string;
  opacity?: string;
}

const SILENT_SKIP_ELEMENTS = new Set(['title', 'desc', 'metadata']);

const UNSUPPORTED_ELEMENTS = new Map<string, { msg: string; suggestion?: string }>([
  ['text', { msg: 'Text is not rendered.', suggestion: 'Convert text to paths before rendering.' }],
  ['tspan', { msg: 'Text is not rendered.', suggestion: 'Convert text to paths before rendering.' }],
  ['textPath', { msg: 'Text is not rendered.', suggestion: 'Convert text to paths before rendering.' }],
  [
    'defs',
    {
      msg: 'Referenced content in <defs> is not resolved.',
      suggestion: 'Inline or unlink referenced elements (e.g. disable SVGO reusePaths).',
    },
  ],
  [
    'use',
    {
      msg: 'Referenced <use> content is not resolved.',
      suggestion: 'Inline or unlink referenced elements.',
    },
  ],
  [
    'symbol',
    {
      msg: 'Referenced <symbol> content is not resolved.',
      suggestion: 'Inline or unlink referenced elements.',
    },
  ],
  [
    'style',
    {
      msg: 'CSS <style> is not applied.',
      suggestion: 'Use presentation attributes (stroke, fill) instead.',
    },
  ],
  ['image', { msg: 'Raster <image> elements are not supported.' }],
  ['foreignObject', { msg: 'Embedded <foreignObject> elements are not supported.' }],
  ['script', { msg: 'Script elements are ignored.' }],
  ['clipPath', { msg: 'Clipping paths are not supported.' }],
  ['mask', { msg: 'Masks are not supported.' }],
  ['filter', { msg: 'SVG filters are not supported.' }],
  ['linearGradient', { msg: 'Gradients are not supported; solid stroke/fill is used instead.' }],
  ['radialGradient', { msg: 'Gradients are not supported; solid stroke/fill is used instead.' }],
  ['pattern', { msg: 'Patterns are not supported.' }],
  ['marker', { msg: 'Markers are not supported.' }],
  ['switch', { msg: 'Conditional <switch> elements are not supported.' }],
  ['svg', { msg: 'Nested <svg> elements are not supported.' }],
]);

const UNSUPPORTED_ATTRIBUTES = ['clip-path', 'mask', 'filter', 'marker-start', 'marker-mid', 'marker-end'];

function parseInlineStyle(styleStr: string | undefined): StyleProps {
  const out: StyleProps = {};
  if (styleStr === undefined || styleStr.length === 0) return out;
  const parts = styleStr.split(';');
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const colon = part.indexOf(':');
    if (colon === -1) continue;
    const key = part.slice(0, colon).trim().toLowerCase();
    const val = part.slice(colon + 1).trim();
    if (val.length === 0) continue;
    if (key === 'fill') out.fill = val;
    else if (key === 'stroke') out.stroke = val;
    else if (key === 'display') out.display = val;
    else if (key === 'visibility') out.visibility = val;
    else if (key === 'opacity') out.opacity = val;
  }
  return out;
}

function isZeroOpacity(val: string | undefined): boolean {
  if (val === undefined) return false;
  const trimmed = val.trim();
  if (trimmed.length === 0) return false;
  const num = Number(trimmed);
  return Number.isFinite(num) && num <= 0;
}

function normalizePaint(val: string): string {
  return val.trim().toLowerCase();
}

function transformCmds(cmds: readonly Cmd[], ctm: Matrix): Cmd[] {
  const out: Cmd[] = new Array(cmds.length);
  for (let i = 0; i < cmds.length; i++) {
    const cmd = cmds[i];
    if (cmd.t === 'M') {
      const [x, y] = applyMatrix(ctm, cmd.x, cmd.y);
      out[i] = { t: 'M', x, y };
    } else if (cmd.t === 'L') {
      const [x, y] = applyMatrix(ctm, cmd.x, cmd.y);
      out[i] = { t: 'L', x, y };
    } else if (cmd.t === 'C') {
      const [x1, y1] = applyMatrix(ctm, cmd.x1, cmd.y1);
      const [x2, y2] = applyMatrix(ctm, cmd.x2, cmd.y2);
      const [x, y] = applyMatrix(ctm, cmd.x, cmd.y);
      out[i] = { t: 'C', x1, y1, x2, y2, x, y };
    } else {
      out[i] = { t: 'Z' };
    }
  }
  return out;
}

function checkElementAttrs(attrs: Record<string, string>, diag: DiagnosticCollector): void {
  for (let i = 0; i < UNSUPPORTED_ATTRIBUTES.length; i++) {
    const attr = UNSUPPORTED_ATTRIBUTES[i];
    const val = attrs[attr];
    if (val !== undefined && val.trim().toLowerCase() !== 'none') {
      diag.add(
        'UNSUPPORTED_ATTRIBUTE',
        'warning',
        'skipped',
        attr,
        `Attribute "${attr}" is not supported and was ignored.`,
      );
    }
  }
  const dash = attrs['stroke-dasharray'];
  if (dash !== undefined && dash.trim().toLowerCase() !== 'none') {
    diag.add(
      'DEGRADED_FEATURE',
      'warning',
      'fallback',
      'stroke-dasharray',
      'Dashed strokes are drawn as solid lines.',
    );
  }
}

export function collectShapes(
  root: XmlElement,
  limits: Limits,
  diag: DiagnosticCollector,
): CollectedShape[] {
  const shapes: CollectedShape[] = [];
  let commandCount = 0;
  let commandLimitWarned = false;

  const initialState: InheritedState = {
    ctm: IDENTITY_MATRIX,
    fill: 'black',
    stroke: 'none',
    visibility: 'visible',
  };

  const visit = (elem: XmlElement, inherited: InheritedState, isRoot: boolean): void => {
    if (commandCount >= limits.maxPathCommands) return;

    const name = elem.name;
    if (!isRoot) {
      if (SILENT_SKIP_ELEMENTS.has(name)) {
        return;
      }
      // Elements with non-svg namespace prefix (e.g. inkscape:, sodipodi:) are silently skipped
      if (name.includes(':')) {
        return;
      }
      if (
        name !== 'g' &&
        name !== 'a' &&
        name !== 'path' &&
        name !== 'rect' &&
        name !== 'circle' &&
        name !== 'ellipse' &&
        name !== 'line' &&
        name !== 'polyline' &&
        name !== 'polygon'
      ) {
        const info = UNSUPPORTED_ELEMENTS.get(name);
        diag.add(
          'UNSUPPORTED_ELEMENT',
          'warning',
          'skipped',
          `<${name}>`,
          info?.msg ?? `Element <${name}> is not supported and was skipped.`,
          info?.suggestion,
        );
        return;
      }
    }

    const attrs = elem.attrs;
    const style = parseInlineStyle(attrs.style);
    const display = (style.display ?? attrs.display ?? '').trim().toLowerCase();
    const opacity = style.opacity ?? attrs.opacity;
    if (display === 'none' || isZeroOpacity(opacity)) {
      return;
    }

    checkElementAttrs(attrs, diag);

    let ctm = inherited.ctm;
    if (attrs.transform !== undefined) {
      const local = parseTransform(attrs.transform, diag);
      ctm = multiplyMatrix(ctm, local);
    }

    const nextState: InheritedState = {
      ctm,
      fill: style.fill ?? attrs.fill ?? inherited.fill,
      stroke: style.stroke ?? attrs.stroke ?? inherited.stroke,
      visibility: (style.visibility ?? attrs.visibility ?? inherited.visibility).trim().toLowerCase(),
    };

    if (isRoot || name === 'g' || name === 'a') {
      for (let i = 0; i < elem.children.length; i++) {
        visit(elem.children[i], nextState, false);
        if (commandCount >= limits.maxPathCommands) break;
      }
      return;
    }

    if (nextState.visibility === 'hidden' || nextState.visibility === 'collapse') {
      return;
    }

    const strokePaint = normalizePaint(nextState.stroke);
    const fillPaint = normalizePaint(nextState.fill);
    const hasStroke = strokePaint !== 'none' && strokePaint !== 'transparent' && strokePaint !== '';
    const hasFill = fillPaint !== 'none' && fillPaint !== 'transparent' && fillPaint !== '';

    if (!hasStroke && !hasFill) {
      return;
    }
    if (!hasStroke && hasFill) {
      diag.add(
        'DEGRADED_FEATURE',
        'warning',
        'fallback',
        'fill',
        'Filled shapes without stroke are drawn as outlines.',
        'Prefer stroke-based (outline) icons.',
      );
    }

    let cmds: Cmd[];
    if (name === 'path') {
      const d = attrs.d;
      if (d === undefined || d.length === 0) return;
      cmds = parsePathData(d, diag, limits.maxPathCommands - commandCount + 1);
    } else if (name === 'rect') {
      cmds = rectToCmds(attrs, diag);
    } else if (name === 'circle') {
      cmds = circleElemToCmds(attrs, diag);
    } else if (name === 'ellipse') {
      cmds = ellipseElemToCmds(attrs, diag);
    } else if (name === 'line') {
      cmds = lineToCmds(attrs, diag);
    } else if (name === 'polyline') {
      cmds = polyToCmds(attrs, false, diag);
    } else {
      cmds = polyToCmds(attrs, true, diag);
    }

    if (cmds.length === 0) return;

    if (commandCount + cmds.length > limits.maxPathCommands) {
      if (!commandLimitWarned) {
        commandLimitWarned = true;
        diag.add(
          'LIMIT_EXCEEDED',
          'error',
          'skipped',
          'commands',
          `Maximum path command count (${limits.maxPathCommands}) exceeded.`,
          'Simplify paths or increase limits.maxPathCommands.',
        );
      }
      const allowed = limits.maxPathCommands - commandCount;
      if (allowed <= 0) return;
      cmds = cmds.slice(0, allowed);
    }

    commandCount += cmds.length;
    const transformed = transformCmds(cmds, ctm);
    const item: CollectedShape = { cmds: transformed };
    if (attrs.id !== undefined && attrs.id.length > 0) {
      item.sourceId = attrs.id;
    }
    shapes.push(item);
  };

  visit(root, initialState, true);
  return shapes;
}
