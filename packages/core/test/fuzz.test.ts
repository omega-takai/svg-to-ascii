import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { renderSvgToAscii } from '../src/index.js';

describe('fuzz tests', () => {
  it('never throws in non-strict mode on arbitrary strings and returns valid dimensions', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 500 }), (input) => {
        const res = renderSvgToAscii(input, { width: 20, height: 10, format: 'grid' });
        if (res.width === 0) {
          expect(res.height).toBe(0);
          expect(res.output).toEqual([]);
        } else {
          expect(res.output).toHaveLength(res.height);
          for (const row of res.output) {
            expect(row).toHaveLength(res.width);
          }
        }
      }),
      { numRuns: 200 },
    );
  });

  it('never throws or hangs on arbitrary path d strings and extreme numbers', () => {
    const pathTokens = fc.array(
      fc.oneof(
        fc.constantFrom('M', 'm', 'L', 'l', 'H', 'h', 'V', 'v', 'C', 'c', 'S', 's', 'Q', 'q', 'T', 't', 'A', 'a', 'Z', 'z', ' ', ',', 'NaN', 'Infinity', '-0', '1e308', '-1.5.5', '01'),
        fc.double({ noNaN: false, noDefaultInfinity: false }).map((n) => String(n)),
      ),
      { maxLength: 80 },
    );

    fc.assert(
      fc.property(pathTokens, (tokens) => {
        const d = tokens.join(' ');
        const svg = `<svg viewBox="0 0 24 24"><path d="${d.replaceAll('"', '')}" stroke="black" fill="none"/></svg>`;
        const res = renderSvgToAscii(svg, { width: 24, height: 12, format: 'grid' });
        expect(res.width).toBe(24);
        expect(res.height).toBe(12);
        expect(res.output).toHaveLength(12);
        for (const row of res.output) {
          expect(row).toHaveLength(24);
        }
      }),
      { numRuns: 200 },
    );
  });

  it('handles huge vertex counts safely within limits', () => {
    const pts: string[] = [];
    for (let i = 0; i < 15000; i++) {
      pts.push(`${(i % 24).toFixed(1)},${((i * 7) % 24).toFixed(1)}`);
    }
    const svg = `<svg viewBox="0 0 24 24"><polyline points="${pts.join(' ')}" stroke="black" fill="none"/></svg>`;
    const start = performance.now();
    const res = renderSvgToAscii(svg, { width: 32, height: 16, format: 'grid' });
    expect(performance.now() - start).toBeLessThan(1000);
    expect(res.output).toHaveLength(16);
  });
});
