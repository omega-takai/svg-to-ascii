import type { Cmd } from '../path/types.js';

function vectorAngle(ux: number, uy: number, vx: number, vy: number): number {
  const sign = ux * vy - uy * vx < 0 ? -1 : 1;
  const dot = ux * vx + uy * vy;
  const mag = Math.hypot(ux, uy) * Math.hypot(vx, vy);
  if (mag === 0) return 0;
  const ratio = Math.max(-1, Math.min(1, dot / mag));
  return sign * Math.acos(ratio);
}

export function appendArcAsCubics(
  out: Cmd[],
  x1: number,
  y1: number,
  rxIn: number,
  ryIn: number,
  phiDeg: number,
  largeArc: 0 | 1,
  sweep: 0 | 1,
  x2: number,
  y2: number,
): void {
  if (x1 === x2 && y1 === y2) {
    return;
  }

  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  if (rx === 0 || ry === 0) {
    out.push({ t: 'L', x: x2, y: y2 });
    return;
  }

  const phi = (phiDeg * Math.PI) / 180;
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);

  const dx2 = (x1 - x2) * 0.5;
  const dy2 = (y1 - y2) * 0.5;
  const x1p = cosPhi * dx2 + sinPhi * dy2;
  const y1p = -sinPhi * dx2 + cosPhi * dy2;

  // Step 1/F.6.6: Ensure radii are large enough
  const rxSq = rx * rx;
  const rySq = ry * ry;
  const x1pSq = x1p * x1p;
  const y1pSq = y1p * y1p;

  const lambda = x1pSq / rxSq + y1pSq / rySq;
  if (lambda > 1) {
    const scale = Math.sqrt(lambda);
    rx *= scale;
    ry *= scale;
  }

  // Step 2: Compute (cx', cy')
  const rx2 = rx * rx;
  const ry2 = ry * ry;
  const num = Math.max(0, rx2 * ry2 - rx2 * y1pSq - ry2 * x1pSq);
  const den = rx2 * y1pSq + ry2 * x1pSq;
  const factor = den === 0 ? 0 : Math.sqrt(num / den) * (largeArc === sweep ? -1 : 1);

  const cxp = (factor * rx * y1p) / ry;
  const cyp = (-factor * ry * x1p) / rx;

  // Step 3: Compute (cx, cy) from (cx', cy')
  const cx = cosPhi * cxp - sinPhi * cyp + (x1 + x2) * 0.5;
  const cy = sinPhi * cxp + cosPhi * cyp + (y1 + y2) * 0.5;

  // Step 4: Compute theta1 and dTheta
  const ux = (x1p - cxp) / rx;
  const uy = (y1p - cyp) / ry;
  const vx = (-x1p - cxp) / rx;
  const vy = (-y1p - cyp) / ry;

  const theta1 = vectorAngle(1, 0, ux, uy);
  let dTheta = vectorAngle(ux, uy, vx, vy);

  if (sweep === 0 && dTheta > 0) {
    dTheta -= 2 * Math.PI;
  } else if (sweep === 1 && dTheta < 0) {
    dTheta += 2 * Math.PI;
  }

  const segs = Math.max(1, Math.ceil(Math.abs(dTheta) / (Math.PI * 0.5)));
  const delta = dTheta / segs;
  const k = (4 / 3) * Math.tan(delta * 0.25);

  for (let i = 0; i < segs; i++) {
    const t1 = theta1 + i * delta;
    const t2 = theta1 + (i + 1) * delta;
    const cosT1 = Math.cos(t1);
    const sinT1 = Math.sin(t1);
    const cosT2 = Math.cos(t2);
    const sinT2 = Math.sin(t2);

    // Unit circle control points
    const p1x = cosT1 - k * sinT1;
    const p1y = sinT1 + k * cosT1;
    const p2x = cosT2 + k * sinT2;
    const p2y = sinT2 - k * cosT2;

    const mapX = (px: number, py: number): number =>
      cosPhi * rx * px - sinPhi * ry * py + cx;
    const mapY = (px: number, py: number): number =>
      sinPhi * rx * px + cosPhi * ry * py + cy;

    const ex = i === segs - 1 ? x2 : mapX(cosT2, sinT2);
    const ey = i === segs - 1 ? y2 : mapY(cosT2, sinT2);

    out.push({
      t: 'C',
      x1: mapX(p1x, p1y),
      y1: mapY(p1x, p1y),
      x2: mapX(p2x, p2y),
      y2: mapY(p2x, p2y),
      x: ex,
      y: ey,
    });
  }
}
