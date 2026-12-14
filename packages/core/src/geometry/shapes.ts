import type { DiagnosticCollector } from '../diagnostics.js';
import type { Cmd } from '../path/types.js';
import { appendArcAsCubics } from './arc.js';

const MAX_COORD = 1e7;
const KAPPA = 0.5522847498307936; // 4/3 * (sqrt(2) - 1)

function parseLengthAttr(val: string | undefined, defaultVal: number): number | null {
  if (val === undefined) return defaultVal;
  const trimmed = val.trim();
  if (trimmed.length === 0) return defaultVal;
  const numStr = trimmed.endsWith('px') ? trimmed.slice(0, -2).trim() : trimmed;
  const num = Number(numStr);
  if (!Number.isFinite(num) || Math.abs(num) > MAX_COORD) {
    return null;
  }
  return num;
}

function isPointsSep(c: number): boolean {
  return c === 32 || c === 9 || c === 10 || c === 13 || c === 44;
}

function parsePoints(str: string, diag: DiagnosticCollector): number[] | null {
  const nums: number[] = [];
  const len = str.length;
  let i = 0;

  while (i < len) {
    while (i < len && isPointsSep(str.charCodeAt(i))) {
      i++;
    }
    if (i >= len) break;
    const start = i;
    while (i < len && !isPointsSep(str.charCodeAt(i))) {
      i++;
    }
    const v = Number(str.slice(start, i));
    if (!Number.isFinite(v) || Math.abs(v) > MAX_COORD) {
      diag.add('INVALID_DATA', 'warning', 'skipped', 'points', 'Invalid points attribute.');
      return null;
    }
    nums.push(v);
  }

  if (nums.length % 2 === 1) {
    nums.pop();
    diag.add(
      'INVALID_DATA',
      'warning',
      'fallback',
      'points',
      'Odd number of coordinates in points attribute; trailing value ignored.',
    );
  }

  return nums;
}

export function rectToCmds(
  attrs: Record<string, string>,
  diag: DiagnosticCollector,
): Cmd[] {
  const x = parseLengthAttr(attrs.x, 0);
  const y = parseLengthAttr(attrs.y, 0);
  const w = parseLengthAttr(attrs.width, 0);
  const h = parseLengthAttr(attrs.height, 0);
  if (x === null || y === null || w === null || h === null || w < 0 || h < 0) {
    diag.add('INVALID_DATA', 'warning', 'skipped', '<rect>', 'Invalid rect dimensions.');
    return [];
  }
  if (w === 0 || h === 0) {
    return [];
  }

  const hasRx = attrs.rx !== undefined;
  const hasRy = attrs.ry !== undefined;
  let rx = hasRx ? parseLengthAttr(attrs.rx, 0) : null;
  let ry = hasRy ? parseLengthAttr(attrs.ry, 0) : null;

  if ((hasRx && (rx === null || rx < 0)) || (hasRy && (ry === null || ry < 0))) {
    diag.add('INVALID_DATA', 'warning', 'skipped', '<rect>', 'Invalid rect corner radius.');
    return [];
  }

  let rxVal: number;
  let ryVal: number;
  if (rx === null && ry === null) {
    rxVal = 0;
    ryVal = 0;
  } else if (rx === null) {
    rxVal = ry as number;
    ryVal = ry as number;
  } else if (ry === null) {
    rxVal = rx;
    ryVal = rx;
  } else {
    rxVal = rx;
    ryVal = ry;
  }

  rxVal = Math.min(rxVal, w * 0.5);
  ryVal = Math.min(ryVal, h * 0.5);

  if (rxVal === 0 || ryVal === 0) {
    return [
      { t: 'M', x, y },
      { t: 'L', x: x + w, y },
      { t: 'L', x: x + w, y: y + h },
      { t: 'L', x, y: y + h },
      { t: 'Z' },
    ];
  }

  const cmds: Cmd[] = [{ t: 'M', x: x + rxVal, y }];
  cmds.push({ t: 'L', x: x + w - rxVal, y });
  appendArcAsCubics(cmds, x + w - rxVal, y, rxVal, ryVal, 0, 0, 1, x + w, y + ryVal);
  cmds.push({ t: 'L', x: x + w, y: y + h - ryVal });
  appendArcAsCubics(cmds, x + w, y + h - ryVal, rxVal, ryVal, 0, 0, 1, x + w - rxVal, y + h);
  cmds.push({ t: 'L', x: x + rxVal, y: y + h });
  appendArcAsCubics(cmds, x + rxVal, y + h, rxVal, ryVal, 0, 0, 1, x, y + h - ryVal);
  cmds.push({ t: 'L', x, y: y + ryVal });
  appendArcAsCubics(cmds, x, y + ryVal, rxVal, ryVal, 0, 0, 1, x + rxVal, y);
  cmds.push({ t: 'Z' });
  return cmds;
}

export function ellipseToCmds(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
): Cmd[] {
  const ox = rx * KAPPA;
  const oy = ry * KAPPA;
  return [
    { t: 'M', x: cx + rx, y: cy },
    { t: 'C', x1: cx + rx, y1: cy + oy, x2: cx + ox, y2: cy + ry, x: cx, y: cy + ry },
    { t: 'C', x1: cx - ox, y1: cy + ry, x2: cx - rx, y2: cy + oy, x: cx - rx, y: cy },
    { t: 'C', x1: cx - rx, y1: cy - oy, x2: cx - ox, y2: cy - ry, x: cx, y: cy - ry },
    { t: 'C', x1: cx + ox, y1: cy - ry, x2: cx + rx, y2: cy - oy, x: cx + rx, y: cy },
    { t: 'Z' },
  ];
}

export function circleElemToCmds(
  attrs: Record<string, string>,
  diag: DiagnosticCollector,
): Cmd[] {
  const cx = parseLengthAttr(attrs.cx, 0);
  const cy = parseLengthAttr(attrs.cy, 0);
  const r = parseLengthAttr(attrs.r, 0);
  if (cx === null || cy === null || r === null || r < 0) {
    diag.add('INVALID_DATA', 'warning', 'skipped', '<circle>', 'Invalid circle attributes.');
    return [];
  }
  if (r === 0) return [];
  return ellipseToCmds(cx, cy, r, r);
}

export function ellipseElemToCmds(
  attrs: Record<string, string>,
  diag: DiagnosticCollector,
): Cmd[] {
  const cx = parseLengthAttr(attrs.cx, 0);
  const cy = parseLengthAttr(attrs.cy, 0);
  const rx = parseLengthAttr(attrs.rx, 0);
  const ry = parseLengthAttr(attrs.ry, 0);
  if (cx === null || cy === null || rx === null || ry === null || rx < 0 || ry < 0) {
    diag.add('INVALID_DATA', 'warning', 'skipped', '<ellipse>', 'Invalid ellipse attributes.');
    return [];
  }
  if (rx === 0 || ry === 0) return [];
  return ellipseToCmds(cx, cy, rx, ry);
}

export function lineToCmds(
  attrs: Record<string, string>,
  diag: DiagnosticCollector,
): Cmd[] {
  const x1 = parseLengthAttr(attrs.x1, 0);
  const y1 = parseLengthAttr(attrs.y1, 0);
  const x2 = parseLengthAttr(attrs.x2, 0);
  const y2 = parseLengthAttr(attrs.y2, 0);
  if (x1 === null || y1 === null || x2 === null || y2 === null) {
    diag.add('INVALID_DATA', 'warning', 'skipped', '<line>', 'Invalid line coordinates.');
    return [];
  }
  return [
    { t: 'M', x: x1, y: y1 },
    { t: 'L', x: x2, y: y2 },
  ];
}

export function polyToCmds(
  attrs: Record<string, string>,
  closed: boolean,
  diag: DiagnosticCollector,
): Cmd[] {
  if (attrs.points === undefined) return [];
  const nums = parsePoints(attrs.points, diag);
  if (nums === null || nums.length < 2) return [];
  const cmds: Cmd[] = [{ t: 'M', x: nums[0], y: nums[1] }];
  for (let i = 2; i < nums.length; i += 2) {
    cmds.push({ t: 'L', x: nums[i], y: nums[i + 1] });
  }
  if (closed) {
    cmds.push({ t: 'Z' });
  }
  return cmds;
}
