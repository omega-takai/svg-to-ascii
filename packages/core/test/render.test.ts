import { describe, expect, it } from 'vitest';
import {
  renderSvgToAscii,
  SvgAsciiUnsupportedError,
  svgToAscii,
} from '../src/index.js';
import { getCharsetTable } from '../src/render/charset.js';

describe('renderSvgToAscii / svgToAscii', () => {
  it('verifies LUT indices for ascii, box, box-heavy, box-double, and rounded presets', () => {
    const asciiTable = getCharsetTable('ascii');
    const ascii = asciiTable.ortho;
    expect(ascii[1]).toBe('|');
    expect(ascii[2]).toBe('-');
    expect(ascii[3]).toBe('+');
    expect(ascii[5]).toBe('|');
    expect(ascii[8]).toBe('-');
    expect(ascii[10]).toBe('-');
    expect(ascii[15]).toBe('+');
    expect(asciiTable.cross).toBe('X');

    const box = getCharsetTable('box').ortho;
    expect(box[1]).toBe('╵'); // N
    expect(box[2]).toBe('╶'); // E
    expect(box[3]).toBe('└'); // N|E
    expect(box[4]).toBe('╷'); // S
    expect(box[5]).toBe('│'); // N|S
    expect(box[6]).toBe('┌'); // E|S
    expect(box[7]).toBe('├'); // N|E|S
    expect(box[8]).toBe('╴'); // W
    expect(box[9]).toBe('┘'); // N|W
    expect(box[10]).toBe('─'); // E|W
    expect(box[11]).toBe('┴'); // N|E|W
    expect(box[12]).toBe('┐'); // S|W
    expect(box[13]).toBe('┤'); // N|S|W
    expect(box[14]).toBe('┬'); // E|S|W
    expect(box[15]).toBe('┼'); // N|E|S|W

    const heavyTable = getCharsetTable('box-heavy');
    expect(heavyTable.ortho[1]).toBe('╹');
    expect(heavyTable.ortho[2]).toBe('╺');
    expect(heavyTable.ortho[4]).toBe('╻');
    expect(heavyTable.ortho[8]).toBe('╸');
    expect(heavyTable.dot).toBe('•');

    const doubleTable = getCharsetTable('box-double');
    expect(doubleTable.ortho[1]).toBe('║');
    expect(doubleTable.ortho[2]).toBe('═');

    const rounded = getCharsetTable('rounded').ortho;
    expect(rounded[1]).toBe('╵');
    expect(rounded[3]).toBe('╰');
    expect(rounded[6]).toBe('╭');
    expect(rounded[9]).toBe('╯');
    expect(rounded[12]).toBe('╮');
  });

  it('draws horizontal and vertical lines', () => {
    const h = svgToAscii(
      '<svg viewBox="0 0 10 2"><line x1="0" y1="1" x2="10" y2="1" stroke="black"/></svg>',
      { width: 20, height: 3 },
    );
    expect(h).toContain('----------');

    const v = svgToAscii(
      '<svg viewBox="0 0 2 10"><line x1="1" y1="0" x2="1" y2="10" stroke="black"/></svg>',
      { width: 5, height: 10 },
    );
    const vCount = v.split('\n').filter((line) => line.includes('|')).length;
    expect(vCount).toBeGreaterThanOrEqual(8);
  });

  it('draws rectangles with proper corners in ascii, box, and rounded presets', () => {
    const rectSvg =
      '<svg viewBox="0 0 10 10"><rect x="1" y="1" width="8" height="8" stroke="black" fill="none"/></svg>';
    const asciiOut = svgToAscii(rectSvg, { width: 20, charset: 'ascii' });
    expect(asciiOut.match(/\+/g)?.length).toBe(4);

    const boxOut = svgToAscii(rectSvg, { width: 20, charset: 'box' });
    expect(boxOut).toContain('┌');
    expect(boxOut).toContain('┐');
    expect(boxOut).toContain('└');
    expect(boxOut).toContain('┘');

    const roundedOut = svgToAscii(rectSvg, { width: 20, charset: 'rounded' });
    expect(roundedOut).toContain('╭');
    expect(roundedOut).toContain('╮');
    expect(roundedOut).toContain('╰');
    expect(roundedOut).toContain('╯');
  });

  it('keeps exactly 4 clean corners for basic-rect and reverse-wound rectangles', () => {
    const basicRect =
      '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" stroke="black" fill="none"/></svg>';
    const asciiOut = svgToAscii(basicRect, { width: 40, charset: 'ascii' });
    expect(asciiOut.match(/\+/g)?.length).toBe(4);
    const lines = asciiOut.split('\n');
    const firstCornerRow = lines.findIndex((l) => l.includes('+'));
    expect(firstCornerRow).toBeGreaterThan(-1);
    for (let r = 0; r < firstCornerRow; r++) {
      expect(lines[r]).not.toContain('|');
    }

    const boxOut = svgToAscii(basicRect, { width: 40, charset: 'box' });
    expect(boxOut).not.toContain('├');
    expect(boxOut.match(/┌/g)?.length).toBe(1);
    expect(boxOut.match(/┐/g)?.length).toBe(1);
    expect(boxOut.match(/└/g)?.length).toBe(1);
    expect(boxOut.match(/┘/g)?.length).toBe(1);

    const rev1 = '<svg viewBox="0 0 24 24"><path d="M3 4 V20 H21 V4 Z" stroke="black" fill="none"/></svg>';
    const rev2 = '<svg viewBox="0 0 24 24"><path d="M3 20 V4 H21 V20 Z" stroke="black" fill="none"/></svg>';
    expect(svgToAscii(rev1, { width: 40, charset: 'ascii' }).match(/\+/g)?.length).toBe(4);
    expect(svgToAscii(rev2, { width: 40, charset: 'ascii' }).match(/\+/g)?.length).toBe(4);

    for (const w of [20, 32, 40, 48, 49, 64, 80]) {
      expect(svgToAscii(basicRect, { width: w, charset: 'ascii' }).match(/\+/g)?.length).toBe(4);
    }

    const polyFwd =
      '<svg viewBox="0 0 24 24"><polyline points="4,4 20,4 20,20" stroke="black" fill="none"/></svg>';
    const polyRev =
      '<svg viewBox="0 0 24 24"><polyline points="20,20 20,4 4,4" stroke="black" fill="none"/></svg>';
    expect(svgToAscii(polyFwd, { width: 32, charset: 'ascii' }).match(/\+/g)?.length).toBe(1);
    expect(svgToAscii(polyRev, { width: 32, charset: 'ascii' }).match(/\+/g)?.length).toBe(1);
  });

  it('draws a roughly symmetric non-empty circle', () => {
    const circleSvg =
      '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" stroke="black" fill="none"/></svg>';
    const res = renderSvgToAscii(circleSvg, { width: 24, height: 12, format: 'grid' });
    const nonEmpty = res.output.flat().filter((c) => c !== ' ').length;
    expect(nonEmpty).toBeGreaterThan(20);
    // Check horizontal symmetry of non-space occupancy
    let mismatches = 0;
    for (let y = 0; y < res.height; y++) {
      for (let x = 0; x < res.width / 2; x++) {
        const left = res.output[y][x] !== ' ';
        const right = res.output[y][res.width - 1 - x] !== ' ';
        if (left !== right) mismatches++;
      }
    }
    expect(mismatches).toBeLessThanOrEqual(6);
  });

  it('aggregates diagnostics for unsupported elements and throws in strict mode', () => {
    const svg = `<svg viewBox="0 0 20 20">
      <rect x="2" y="2" width="16" height="16" stroke="black" fill="none"/>
      <text x="5" y="10">A</text>
      <text x="5" y="15">B</text>
    </svg>`;
    const warnings: string[] = [];
    const res = renderSvgToAscii(svg, {
      width: 20,
      onWarning: (d) => warnings.push(`${d.target}:${d.count}`),
    });
    expect(res.hasUnsupported).toBe(true);
    expect(res.diagnostics).toHaveLength(1);
    expect(res.diagnostics[0].code).toBe('UNSUPPORTED_ELEMENT');
    expect(res.diagnostics[0].target).toBe('<text>');
    expect(res.diagnostics[0].count).toBe(2);
    expect(warnings).toEqual(['<text>:2']);

    expect(() => renderSvgToAscii(svg, { width: 20, strict: true })).toThrowError(
      SvgAsciiUnsupportedError,
    );
    try {
      renderSvgToAscii(svg, { width: 20, strict: true });
    } catch (err) {
      expect(err).toBeInstanceOf(SvgAsciiUnsupportedError);
      expect((err as SvgAsciiUnsupportedError).diagnostics).toHaveLength(1);
    }
  });

  it('returns empty output with LIMIT_EXCEEDED error when maxInputLength is exceeded', () => {
    const res = renderSvgToAscii('<svg viewBox="0 0 10 10"><rect width="5" height="5"/></svg>', {
      limits: { maxInputLength: 10 },
    });
    expect(res.output).toBe('');
    expect(res.width).toBe(0);
    expect(res.height).toBe(0);
    expect(res.diagnostics[0].code).toBe('LIMIT_EXCEEDED');
    expect(res.diagnostics[0].severity).toBe('error');
  });

  it('validates options with RangeError', () => {
    expect(() => svgToAscii('<svg/>', { width: 1 })).toThrow(RangeError);
    expect(() => svgToAscii('<svg/>', { height: 1001 })).toThrow(RangeError);
    expect(() => svgToAscii('<svg/>', { aspectRatio: 0 })).toThrow(RangeError);
    expect(() => svgToAscii('<svg/>', { aspectRatio: 1.5 })).not.toThrow();
  });

  it('falls back to width/height attributes then bbox when viewBox is absent', () => {
    const withWH = renderSvgToAscii(
      '<svg width="40" height="20"><rect x="2" y="2" width="36" height="16" stroke="black" fill="none"/></svg>',
      { width: 20 },
    );
    expect(withWH.output).toContain('+');

    const withBbox = renderSvgToAscii(
      '<svg><rect x="10" y="10" width="20" height="20" stroke="black" fill="none"/></svg>',
      { width: 20 },
    );
    expect(withBbox.output).toContain('+');
  });

  it('supports grid and cells output formats with sourceId', () => {
    const res = renderSvgToAscii(
      '<svg viewBox="0 0 10 10"><line id="top-bar" x1="0" y1="2" x2="10" y2="2" stroke="black"/></svg>',
      { width: 10, height: 5, format: 'cells' },
    );
    expect(res.output).toHaveLength(5);
    expect(res.output[0]).toHaveLength(10);
    const tagged = res.output.flat().filter((c) => c.sourceId === 'top-bar');
    expect(tagged.length).toBeGreaterThan(0);
  });

  it('renders 2,000 elements under 1 second', () => {
    const lines = Array.from({ length: 1999 }, (_, i) => {
      const y = (i % 100) + 1;
      return `<line x1="1" y1="${y}" x2="99" y2="${y}" stroke="black"/>`;
    }).join('');
    const svg = `<svg viewBox="0 0 100 100">${lines}</svg>`;
    const start = performance.now();
    const out = svgToAscii(svg, { width: 40 });
    const elapsed = performance.now() - start;
    expect(out.length).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(1000);
  });

  it('supports ascii-rich preset with clean horizontal lines, gentle slopes, and apexes', () => {
    // Straight horizontal lines: mid (-) and bottom (_) without wavy '~'
    const horizSvg = `<svg viewBox="0 0 20 10">
      <line x1="1" y1="2" x2="19" y2="2" stroke="black"/>
      <line x1="1" y1="9" x2="19" y2="9" stroke="black"/>
    </svg>`;
    const horizOut = svgToAscii(horizSvg, { width: 20, height: 6, charset: 'ascii-rich' });
    expect(horizOut).toContain('-');
    expect(horizOut).toContain('_');
    expect(horizOut).not.toContain('~');

    // Gentle slopes (~20 deg upward and downward)
    const slopeSvg = `<svg viewBox="0 0 40 20">
      <line x1="2" y1="12" x2="38" y2="4" stroke="black"/>
      <line x1="2" y1="4" x2="38" y2="12" stroke="black"/>
    </svg>`;
    const slopeOut = svgToAscii(slopeSvg, { width: 40, height: 10, charset: 'ascii-rich' });
    expect(slopeOut).toMatch(/['`,.]/);

    // Rectangle corners remain '+'
    const rectSvg =
      '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" stroke="black" fill="none"/></svg>';
    const rectOut = svgToAscii(rectSvg, { width: 40, charset: 'ascii-rich' });
    expect(rectOut.match(/\+/g)?.length).toBe(4);
  });

  it('produces crisp thin lines without double-stroke artifacts for reference shapes at width 18', () => {
    const tri = svgToAscii(
      '<svg viewBox="0 0 100 100"><polygon points="50,5 95,95 5,95" fill="none" stroke="black"/></svg>',
      { width: 18, aspectRatio: 0.5, charset: 'ascii' },
    );
    expect(tri).toContain('/\\');
    expect(tri).not.toContain('//');
    expect(tri).not.toContain('\\\\');

    const circle = svgToAscii(
      '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="45" fill="none" stroke="black"/></svg>',
      { width: 18, aspectRatio: 0.5, charset: 'ascii' },
    );
    expect(circle).not.toContain('||');
    expect(circle).not.toContain('///');

    const arrow = svgToAscii(
      '<svg viewBox="0 0 100 100"><path d="M11 50 H89 M67 15 L89 50 L67 85" fill="none" stroke="black"/></svg>',
      { width: 18, aspectRatio: 0.5, charset: 'ascii' },
    );
    expect(arrow).not.toContain('\\\\');
    expect(arrow).not.toContain('//');
  });

  it('supports custom spaceChar for non-monospace SNS output and validates empty spaceChar', () => {
    const svg = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" stroke="black" fill="none"/></svg>';
    const braille = svgToAscii(svg, { width: 20, aspectRatio: 0.36, spaceChar: '\u2800' });
    expect(braille).toContain('\u2800');
    expect(braille).not.toContain(' ');

    const richBraille = svgToAscii(svg, {
      width: 20,
      aspectRatio: 0.36,
      charset: 'ascii-rich',
      spaceChar: '\u2800',
    });
    expect(richBraille).toContain('\u2800');
    expect(richBraille).not.toContain(' ');

    expect(() => svgToAscii(svg, { spaceChar: '' })).toThrow(RangeError);
  });
});
