import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'vitest';
import {
  renderSvgToAscii,
  SvgAsciiUnsupportedError,
  type BaseOptions,
  type DiagnosticCode,
} from '../src/index.js';

const __dirname = resolve(fileURLToPath(import.meta.url), '..');
const CASES_ROOT = resolve(__dirname, '../fixtures/cases');
const CHARSETS = ['ascii', 'box', 'ascii-rich'] as const;

const EXPECTED_DIAG_CODES: Record<string, readonly DiagnosticCode[]> = {
  '04-unsupported/01-diag-unsupported-text': ['UNSUPPORTED_ELEMENT'],
  '04-unsupported/02-diag-unsupported-defs-use': ['UNSUPPORTED_ELEMENT'],
  '04-unsupported/03-diag-unsupported-filter-image': [
    'UNSUPPORTED_ELEMENT',
    'UNSUPPORTED_ATTRIBUTE',
  ],
  '04-unsupported/04-diag-unsupported-clip-mask': [
    'UNSUPPORTED_ELEMENT',
    'UNSUPPORTED_ATTRIBUTE',
  ],
  '04-unsupported/05-diag-degraded-fill-silhouette': ['DEGRADED_FEATURE'],
  '04-unsupported/06-diag-limit-exceeded-segments': ['LIMIT_EXCEEDED'],
};

const caseDirs = readdirSync(CASES_ROOT, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .sort((a, b) => a.name.localeCompare(b.name))
  .flatMap((cat) =>
    readdirSync(join(CASES_ROOT, cat.name), { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((c) => ({
        category: cat.name,
        name: `${cat.name}/${c.name}`,
        dir: join(CASES_ROOT, cat.name, c.name),
      })),
  );

describe.each(caseDirs)('fixture: $name', ({ category, name, dir }) => {
  const svg = readFileSync(join(dir, 'input.svg'), 'utf8');
  const optsPath = join(dir, 'options.json');
  const baseOpts: BaseOptions = existsSync(optsPath)
    ? (JSON.parse(readFileSync(optsPath, 'utf8')) as BaseOptions)
    : {};

  for (const charset of CHARSETS) {
    it(`renders ${charset} output with LF and rectangular dimensions`, async ({ expect }) => {
      const res = renderSvgToAscii(svg, { ...baseOpts, charset });

      expect(res.output).not.toContain('\r');
      const lines = res.output.split('\n');
      expect(lines).toHaveLength(res.height);
      for (const line of lines) {
        expect(line).toHaveLength(res.width);
      }

      await expect(res.output).toMatchFileSnapshot(join(dir, `expected.${charset}.txt`));
    });
  }

  it('matches diagnostics JSON and enforces strict mode', async ({ expect }) => {
    const res = renderSvgToAscii(svg, { ...baseOpts, strict: false });

    if (category === '03-icons') {
      expect(res.diagnostics).toEqual([]);
    }

    const expectedCodes = EXPECTED_DIAG_CODES[name];
    if (expectedCodes) {
      const actualCodes = new Set(res.diagnostics.map((d) => d.code));
      for (const code of expectedCodes) {
        expect(actualCodes.has(code)).toBe(true);
      }
    }

    const json = `${JSON.stringify(res.diagnostics, null, 2)}\n`;
    await expect(json).toMatchFileSnapshot(join(dir, 'expected.diagnostics.json'));

    if (res.diagnostics.length > 0) {
      expect(() =>
        renderSvgToAscii(svg, { ...baseOpts, strict: true }),
      ).toThrowError(SvgAsciiUnsupportedError);
    } else {
      expect(() =>
        renderSvgToAscii(svg, { ...baseOpts, strict: true }),
      ).not.toThrow();
    }
  });
});
